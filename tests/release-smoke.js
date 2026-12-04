'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const { createServer } = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const executable = path.resolve(process.argv[2]);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-release-'));
const expectReporting = process.env.NEXIO_EXPECT_ERROR_REPORTING === 'true';
// An explicit user-data-dir opts out of uploads. Isolate the normal Linux profile via XDG instead.
const configHome = expectReporting && process.platform === 'linux' ? path.join(temp, 'config') : null;
const profile = configHome ? path.join(configHome, 'Nexio') : path.join(temp, 'profile');
const testProfile = path.join(temp, 'ignored-profile');
const shots = path.join(temp, 'ignored-shots');

async function availablePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function probe(existing) {
  const port = await availablePort();
  const profileArgs = configHome ? [] : ['--user-data-dir=' + profile];
  const child = spawn(executable, [...process.argv.slice(3), ...profileArgs,
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=' + port], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      ...(configHome ? { XDG_CONFIG_HOME: configHome } : {}),
      EMI_PROFILE: testProfile,
      EMI_DEBUG: '1',
      EMI_SHOTS: shots,
      EMI_SHOT_DELAY: '1',
      EMI_STEPS: JSON.stringify([['automation', 'window.releaseSmokeAutomationRan = true', 1]])
    }
  });
  const exited = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
  void exited.catch(() => {});
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', chunk => { output = (output + chunk).slice(-6000); });
  }

  let socket;
  try {
    let target;
    for (let attempt = 0; attempt < 100 && !target; attempt++) {
      if (child.exitCode !== null || child.signalCode !== null) throw new Error('Nexio exited before startup finished');
      try {
        const response = await fetch('http://127.0.0.1:' + port + '/json/list', {
          signal: AbortSignal.timeout(700)
        });
        target = (await response.json()).find(item => item.type === 'page' && item.url.endsWith('/src/index.html'));
      } catch {}
      if (!target) await delay(250);
    }
    assert.ok(target, 'Nexio chrome must appear in DevTools');

    socket = new WebSocket(target.webSocketDebuggerUrl);
    await once(socket, 'open', { signal: AbortSignal.timeout(5000) });
    let nextId = 0;
    async function evaluate(expression, timeoutMs = 5000) {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          socket.removeEventListener('message', receive);
          reject(new Error('Nexio chrome did not answer the smoke test'));
        }, timeoutMs);
        function receive(event) {
          const message = JSON.parse(event.data);
          if (message.id !== id) return;
          clearTimeout(timeout);
          socket.removeEventListener('message', receive);
          const failure = message.error?.message || message.result?.exceptionDetails?.exception?.description;
          if (failure) reject(new Error(failure));
          else resolve(message.result?.result?.value);
        }
        socket.addEventListener('message', receive);
        socket.send(JSON.stringify({
          id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true }
        }));
      });
    }

    let ready;
    for (let attempt = 0; attempt < 80 && !ready; attempt++) {
      ready = await evaluate("typeof S !== 'undefined' && !!S.settings && typeof tabs !== 'undefined' && tabs.length > 0 && !document.querySelector('#splash')");
      if (!ready) await delay(200);
    }
    assert.ok(ready, 'Nexio chrome must finish startup');
    assert.equal(await evaluate('Boolean(window.releaseSmokeAutomationRan)'), false, 'Packaged Nexio must ignore test automation');
    if (expectReporting) {
      assert.equal(await evaluate('(async () => (await api.info()).errorReportingAvailable)()'), true,
        'The packaged build must include an error-report receiver');
    }
    const expectedUpdate = process.env.NEXIO_EXPECT_UPDATE;
    if (!existing && expectedUpdate) {
      const update = await evaluate('api.checkUpdate()', 20000);
      if (expectedUpdate === 'up-to-date') {
        assert.equal(update.phase, 'current', JSON.stringify(update));
      } else {
        assert.equal(update.version, expectedUpdate, JSON.stringify(update));
        assert.equal(update.prerelease, true);
        assert.equal(update.verification, 'github');
        assert.equal(update.phase, 'available');
        assert.ok(update.target, 'GitHub must offer an installer for this platform');
        assert.equal(update.install, false, 'Digest-only packages must use the manual installer');
        assert.equal(await evaluate("document.getElementById('app-update').hidden"), false, 'The title bar should announce available updates');
      }
      console.log('Packaged updater checked the live Nexio GitHub releases.');
    }
    if (process.platform === 'darwin') {
      const glass = await evaluate(`(async () => {
        const appearance = { matWindow: 'mica', blur: 'light', perfMode: 'balanced' };
        const native = await api.windowMaterial(appearance);
        const extreme = await api.windowMaterial({ ...appearance, perfMode: 'extreme' });
        await api.windowMaterial(appearance);
        const search = document.getElementById('omnibox');
        return { material: native.material, extreme: extreme.material,
          glass: document.body.classList.contains('mac-glass'),
          radius: getComputedStyle(search).borderTopLeftRadius };
      })()`);
      assert.deepEqual(glass, { material: 'vibrancy', extreme: 'solid', glass: true, radius: '999px' });
    }
    const result = await evaluate('(async () => {' +
      'const marker = (b) => b.url === "https://example.test/";' +
      'const data = await api.storeGet();' +
      'const persisted = (data.bookmarks?.entries ?? data.bookmarks ?? []).some(marker);' +
      'const loaded = S.bookmarks.some(marker);' +
      'document.querySelector("#onb")?.remove();' +
      'openBookmarkLibrary();' +
      'const library = !!document.querySelector(".library-search");' +
      'await nxOpenSiteGraph("bm:");' +
      'for (let attempt = 0; siteGraphPanel.view?.kind !== "bookmarks" && attempt < 30; attempt++) {' +
        'await new Promise(resolve => setTimeout(resolve, 25)); }' +
      'const graph = !!siteGraphPanel.view && siteGraphPanel.view.kind === "bookmarks";' +
      'await toggleStickyNotes();' +
      'const notes = !stickyNotes.root.hidden && !!stickyNotes.selected;' +
      'const noteRestored = stickyNotes.title.value === "Release smoke" && $("strong", stickyNotes.editor)?.textContent === "Check release";' +
      'if (!' + existing + ') { stickyNotes.title.value = "Release smoke";' +
        'renderNoteRuns(stickyNotes.editor, [{ text:"Check release", bold:true, href:"https://example.test/" }]); stickyNotes.queueSave(); await stickyNotes.save(); }' +
      'if (!' + existing + ') api.storeSet("bookmarks", {entries: [{id:"smoke", parentId:"", url:"https://example.test/", title:"Release smoke"}], folders:[]});' +
      'return { persisted, loaded, library, graph, notes, noteRestored };' +
    '})()');
    assert.deepEqual(result, { persisted: existing, loaded: existing, library: true, graph: true, notes: true, noteRestored: existing });
    const reporting = await evaluate(`(async () => {
      openPage('settings', 'data');
      const toggle = document.querySelector('#sec-data [data-error-reporting]');
      if (!toggle) throw new Error('Privacy settings did not render the error reporting toggle');
      const initial = toggle.checked;
      const initialPreference = (await api.info()).errorReportingEnabled;
      if (!${existing}) {
        toggle.click();
        for (let attempt = 0; toggle.disabled && attempt < 50; attempt++) {
          await new Promise(resolve => setTimeout(resolve, 20));
        }
      }
      return { initial, initialPreference, checked: toggle.checked, enabled: (await api.info()).errorReportingEnabled };
    })()`);
    assert.deepEqual(reporting, { initial: !existing, initialPreference: !existing, checked: false, enabled: false },
      'Error reporting starts on and the opt-out survives restarting the packaged browser');
    await evaluate("setTimeout(() => api.win('close'), 0); true");
    const resultExit = await Promise.race([exited, delay(7000, null, { ref: false })]);
    assert.deepEqual(resultExit, { code: 0, signal: null }, 'Nexio must close cleanly');
    assert.ok(fs.existsSync(path.join(profile, 'emibroswer-data.json')), 'Nexio must use the requested profile');
    assert.equal(fs.existsSync(testProfile), false, 'Packaged Nexio must ignore the development profile');
    assert.equal(fs.existsSync(shots), false, 'Packaged Nexio must ignore screenshot automation');
  } catch (error) {
    if (output) process.stderr.write(output + '\n');
    throw error;
  } finally {
    socket?.close();
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exited.catch(() => {});
  }
}

(async () => {
  try {
    fs.mkdirSync(profile, { recursive: true });
    await probe(false);
    await probe(true);
    console.log('Nexio started with a clean and an existing profile. Library, Site Graph, Notepad, and error reporting preference passed.');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
