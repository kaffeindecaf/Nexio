'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const electron = require('electron');

async function eventually(check, message) {
  for (let attempt = 0; attempt < 140; attempt++) {
    if (await check()) return;
    await wait(50);
  }
  assert.fail(message);
}

async function runFixture() {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'nexio-window-session-'));
  const server = http.createServer((request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html' });
    response.end('<!doctype html><title>Session fixture</title><style>body{height:4000px}</style><input name="draft">');
  }).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    await fs.writeFile(path.join(profile, 'emibroswer-data.json'), JSON.stringify({
      settings: { splash: false, adblock: false, malwareBlock: false, sleepMinutes: 0, lazyRestore: true }
    }));
    for (const stage of ['save', 'restore', 'off']) {
      const child = spawn(electron, [__filename, stage, String(server.address().port)], {
        stdio: 'inherit', env: { ...process.env, EMI_PROFILE: profile, EMI_SHOTS: '' }
      });
      const watchdog = setTimeout(() => child.kill(), 30000);
      try {
        const [code] = await once(child, 'exit');
        assert.equal(code, 0, 'Session stage failed: ' + stage);
      } finally { clearTimeout(watchdog); }
      const disk = JSON.parse(await fs.readFile(path.join(profile, 'emibroswer-data.json'), 'utf8'));
      if (stage === 'save') {
        assert.equal(disk.windowSessions.length, 2);
        assert.ok(!JSON.stringify(disk.windowSessions).includes('/private'));
        const session = disk.windowSessions[0];
        assert.equal(session.canvas.enabled, true);
        assert.equal(session.groups.length, 1);
        assert.equal(session.tabs.find(t => t.id === session.active).history.entries.length, 2);
      } else {
        assert.equal(disk.settings.restoreTabs, false);
        assert.deepEqual(disk.windowSessions, []);
      }
    }
    console.log('WINDOW-SESSION-PASS');
  } finally {
    server.close();
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}

async function browserFixture() {
  const { app, BrowserWindow } = electron;
  assert.ok(path.basename(process.env.EMI_PROFILE || '').startsWith('nexio-window-session-'));
  const [, , stage, port] = process.argv;
  const base = `http://127.0.0.1:${port}`;
  require('../main');
  const windows = () => BrowserWindow.getAllWindows().filter(w => w.webContents.getURL().endsWith('/src/index.html'));
  const shell = async () => {
    for (const w of windows()) {
      if (!w.webContents.isLoading() && await w.webContents.executeJavaScript(
        "typeof S !== 'undefined' && S.win && !S.win.secondary && typeof active !== 'undefined' && !!active")) return w;
    }
    return null;
  };
  await eventually(async () => !!await shell(), 'Primary shell did not initialize');
  const win = await shell();
  const run = script => win.webContents.executeJavaScript(script);

  if (stage === 'save') {
    await run(`
      openPage('settings');
      window.defaultRestore = document.querySelector('[data-key="restoreTabs"]').checked;
      window.first = createTab(${JSON.stringify(base + '/start')});
      window.second = createTab(${JSON.stringify(base + '/duplicate')}, { background: true });
      window.third = createTab(${JSON.stringify(base + '/duplicate')}, { background: true });
      window.pin = createTab(${JSON.stringify(base + '/pinned')}, { background: true });
      createTab(${JSON.stringify(base + '/private')}, { background: true, incognito: true });
      nxPin(pin, true);
      void 0;
    `);
    assert.equal(await run('defaultRestore'), true);
    await eventually(() => run('first.ready && !first.loading'), 'Page did not load');
    await run(`navigate(first, ${JSON.stringify(base + '/history')}); void 0;`);
    await eventually(() => run('first.ready && !first.loading && first.view.canGoBack()'), 'First tab has no back stack');
    assert.deepEqual(await run(`(() => {
      const drop = (from, to, target) => {
        const transfer = new DataTransfer();
        const r = to.getBoundingClientRect();
        const options = { bubbles: true, cancelable: true, dataTransfer: transfer,
          clientX: r.left + r.width * target, clientY: r.top + r.height * target };
        from.el.dispatchEvent(new DragEvent('dragstart', options));
        to.dispatchEvent(new DragEvent('dragover', options));
        const marked = to.classList.contains('tab-drop-group');
        to.dispatchEvent(new DragEvent('drop', options));
        // The native drag-end also checks the OS cursor for tab tear-off.
        from.el.dispatchEvent(new DragEvent('dragend', { dataTransfer: transfer }));
        return marked;
      };
      drop(third, second.el, .1);
      const reordered = !third.group && !second.group && tabs.indexOf(third) < tabs.indexOf(second);
      const grouped = drop(second, first.el, .5);
      const group = nxGroupOf(first);
      group.name = 'Research';
      group.color = 'purple';
      nxRenderGroups();
      const added = drop(third, document.querySelector('.tg-chip'), .5);
      const sameGroup = third.group === first.group;
      const outside = createTab('emi://newtab', { afterActive: true, background: true });
      return { reordered, grouped, added, sameGroup, manual: !outside.group };
    })()`), { reordered: true, grouped: true, added: true, sameGroup: true, manual: true });
    await run(`
      activate(first); toggleMute(first); setZoom(1.25);
      nxSetViewport(first, 'phone');
      void 0;
    `);
    const guest = electron.webContents.fromId(await run('first.view.getWebContentsId()'));
    await guest.executeJavaScript("document.querySelector('input').focus()");
    await guest.insertText('Saved draft');
    await guest.executeJavaScript('window.scrollTo(0, 900)');
    await run(`
      document.querySelector('#btn-tab-canvas').click();
    `);
    await eventually(() => run("document.querySelector('.tab-canvas-card')"), 'Canvas cards did not appear');
    await run("document.querySelector('[data-zoom-in]').click()");
    await run(`api.newWindow({ urls: [${JSON.stringify(base + '/secondary')}] })`);
    await eventually(() => windows().length === 2, 'Second window did not appear');
    const secondary = windows().find(w => w !== win);
    await eventually(() => secondary.webContents.executeJavaScript("typeof active !== 'undefined' && active?.ready && !active.loading"),
      'Second window did not finish loading');
    await wait(800);
    app.quit();
    return;
  }

  if (stage === 'restore') {
    await eventually(() => run("active?.ready && !active.loading && document.querySelector('.tab-canvas-card')"),
      'Saved Canvas did not open');
    assert.deepEqual(await run(`(() => ({
      url: active.url, back: active.view.canGoBack(), muted: active.muted, zoom: active.zoom,
      preset: active.devVp?.key, group: nxGroupOf(active)?.name, color: nxGroupOf(active)?.color,
      members: tabs.filter(t => t.group === active.group).length,
      duplicates: tabs.filter(t => t.url.endsWith('/duplicate')).length,
      pinned: tabs[0].pinned, private: tabs.some(t => t.url.endsWith('/private')),
      canvas: document.querySelector('#content').classList.contains('tab-canvas-overview')
    }))()`), {
      url: base + '/history', back: true, muted: true, zoom: 1.25, preset: 'phone', group: 'Research',
      color: 'purple', members: 3, duplicates: 2, pinned: true, private: false, canvas: true
    });
    const saved = JSON.parse(await fs.readFile(path.join(process.env.EMI_PROFILE, 'emibroswer-data.json'), 'utf8')).windowSessions[0];
    assert.deepEqual(await run('tabCanvas.snapshot(tabs)'), saved.canvas, 'Canvas camera and card geometry should survive restart');
    const guest = electron.webContents.fromId(await run('active.view.getWebContentsId()'));
    assert.deepEqual(await guest.executeJavaScript("[document.querySelector('input').value, window.scrollY]"), ['Saved draft', 900]);
    await run("active.view.goBack()");
    await eventually(() => run(`active?.url === ${JSON.stringify(base + '/start')}`), 'The restored back button should open the preceding page')
      .catch(async error => {
        const page = electron.webContents.fromId(await run('active.view.getWebContentsId()'));
        throw new Error(JSON.stringify({ url: page.getURL(), index: page.navigationHistory.getActiveIndex(),
          urls: page.navigationHistory.getAllEntries().map(entry => entry.url) }), { cause: error });
      });
    await run("active.view.goForward()");
    await eventually(() => run(`active?.url === ${JSON.stringify(base + '/history')}`), 'The forward button should open the restored page');
    await eventually(() => windows().length === 2, 'Second window was not restored');
    const secondary = windows().find(w => w !== win);
    await eventually(() => secondary.webContents.executeJavaScript(`typeof active !== 'undefined' && active?.url === ${JSON.stringify(base + '/secondary')}`),
      'Second window lost its tab');
    await run("document.querySelector('#btn-tab-canvas').click(); openPage('settings'); document.querySelector('[data-key=restoreTabs]').click()");
    assert.equal(await run('S.settings.restoreTabs'), false);
    app.quit();
    return;
  }
  assert.equal(await run("tabs.length === 1 && active.internal === 'newtab' && !document.querySelector('.tab-canvas-overview')"), true);
  assert.equal(windows().length, 1);
  app.quit();
}

if (typeof electron === 'string') runFixture().catch(error => { console.error(error); process.exitCode = 1; });
else browserFixture().catch(error => { console.error(error); electron.app.exit(1); });
