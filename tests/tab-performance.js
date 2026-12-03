'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const electron = require('electron');
const { FiltersEngine } = require('@ghostery/adblocker');

const fixture = '<!doctype html><meta charset="utf-8"><title>Performance fixture</title><h1>Performance fixture</h1>';
const tabCount = 30;
const resultMarker = 'NEXIO_TAB_PERFORMANCE ';

// Serialized into the existing Electron tour runner. Only local fixture tabs are used.
async function checkTabs(lazyRestore, fixtureUrl, tabCount, pinnedUrls, launchedAt) {
  const check = (passed, message) => { if (!passed) throw new Error(message); };
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const waitFor = async (ready, message) => {
    const deadline = performance.now() + 15000;
    while (performance.now() < deadline) {
      if (await ready()) return;
      await pause(50);
    }
    throw new Error(message);
  };
  await waitFor(() => tabs.length === tabCount, 'All restored tabs should appear');
  check(tabs.filter(t => t.pinned).map(t => t.url).join() === pinnedUrls.join(), 'Pinned tabs should restore once in strip order');
  check(tabs[0].el === document.querySelector('#tabs .tab'), 'The pinned tabs should appear first in the tab strip');
  await waitFor(() => active?.ready && !active.loading, 'The first restored tab should finish loading');
  const firstTabReadyMs = Math.round(performance.now());
  const launchToFirstTabMs = Date.now() - launchedAt;
  await waitFor(() => tabs.every(t => t.sleeping || (t.ready && !t.loading)), 'Awake tabs should finish loading');
  const awakeAtRestore = document.querySelectorAll('#views webview').length;
  check(awakeAtRestore === (lazyRestore ? 1 : tabCount), 'Unexpected number of restored webviews');
  check(tabs.filter(t => t.sleeping).length === tabCount - awakeAtRestore, 'All deferred tabs should be marked sleeping');
  await pause(1500);
  const metrics = await emi.metrics([]);
  const workingSetMiB = Math.round(metrics.procs.reduce((sum, process) => sum + process.mem, 0) / 1024);
  let backgroundGuestsAtLimit;

  if (lazyRestore) {
    const original = active;
    const pinned = tabs[0];
    check(pinned.sleeping && !pinned.view, 'A saved pin outside the session should have no webview until selected');
    activate(pinned);
    await waitFor(() => pinned.ready && !pinned.loading, 'Selecting a deferred pin should load it');
    const local = tabs[1];
    check(local.sleeping && local.url.startsWith('file:'), 'A background local file should defer');
    local.el.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    await waitFor(() => local.ready && !local.loading, 'Selecting a deferred local file should load it');
    check(active === local && !local.sleeping && local.view.classList.contains('active'), 'The selected tab should be visible and awake');
    check(!pinned.el.classList.contains('active'), 'The previous tab should lose its active highlight');

    const background = createTab(fixtureUrl + '/background', { background: true });
    check(background.view && !background.sleeping, 'An ordinary background tab should start loading immediately');
    await waitFor(() => background.ready && !background.loading, 'The background fixture should finish loading');
    nxSplitWith(original);
    check(!sleepTab(original) && original.view, 'Sleep should leave the other split pane awake');
    check(!sleepTab(local), 'Sleep should leave the selected tab awake');

    const preview = document.querySelector('#tab-preview img');
    showPreview(original);
    await waitFor(() => preview.hasAttribute('src'), 'Hover preview should show a thumbnail');
    hidePreview();
    check(!preview.hasAttribute('src'), 'Dismissing a preview should release its image');
    S.settings.memorySaver = 1;
    nxMemorySaver();
    S.settings.memorySaver = 0;
    check(background.sleeping && !background.view && original.view && local.view && pinned.view, 'Memory saver should release background guests while preserving pinned tabs and both split panes');
    nxEndSplit();
    sleepBackgroundTabs();
    check(background.sleeping && !background.view && original.sleeping && !original.view, 'Sleep should remove eligible background guests');
    check(local.view && !local.sleeping, 'Sleep should keep the active guest');
    activate(original);
    await waitFor(() => original.ready && !original.loading, 'A slept web tab should reload when selected');

    S.settings.memorySaver = tabs.filter(t => t.view && !t.internal).length;
    const queued = Array.from({ length: 10 }, (_, i) =>
      createTab(fixtureUrl + '/queued/' + i, { background: true }));
    backgroundGuestsAtLimit = queued.filter(t => t.view).length;
    check(backgroundGuestsAtLimit === 0 && queued.every(t => t.sleeping), 'Memory saver should defer new background guests at the limit');
    activate(queued[0]);
    await waitFor(() => queued[0].ready && !queued[0].loading, 'Selecting a deferred background tab should load it');
    check(queued.slice(1).every(t => !t.view), 'Selecting a deferred background tab should only wake that tab');
    S.settings.memorySaver = 0;
    queued.forEach(t => closeTab(t, { immediate: true }));
    activate(original);

    const fetchAd = () => original.view.executeJavaScript(`fetch('/ad-fixture').then(r => r.ok, () => false)`);
    check(await fetchAd(), 'The disabled ad blocker should allow the request');
    S.settings.adblock = true;
    saveSettings();
    await waitFor(async () => !(await fetchAd()), 'Enabling the ad blocker should load the cached rules');
  }
  return { awakeAtRestore, firstTabReadyMs, launchToFirstTabMs, workingSetMiB, backgroundGuestsAtLimit };
}

async function runElectron(root, session, fixtureUrl, lazyRestore) {
  const profile = path.join(root, lazyRestore ? 'deferred' : 'eager');
  await fs.mkdir(profile);
  const settings = { startup: 'restore', lazyRestore, sleepMinutes: 0, memorySaver: 0, splash: false, animSpeed: 0, adblock: false, malwareBlock: false };
  const pinned = [fixtureUrl + '/pinned', session[1]];
  await fs.writeFile(path.join(profile, 'emibroswer-data.json'), JSON.stringify({ settings, session, pinned }));
  const filters = FiltersEngine.parse(`|${fixtureUrl}/ad-fixture|`);
  await fs.writeFile(path.join(profile, 'adblock-uassets.bin'), filters.serialize());
  const check = `(${checkTabs})(${lazyRestore}, ${JSON.stringify(fixtureUrl)}, ${session.length + 1}, ${JSON.stringify(pinned)}, ${Date.now()})`;
  const step = `async () => console.log(${JSON.stringify(resultMarker)} + JSON.stringify(await ${check}))`;
  const child = spawn(electron, ['.'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, EMI_PROFILE: profile, EMI_DEBUG: '1', EMI_SHOTS: profile, EMI_SIZE: '1280x800', EMI_SHOT_DELAY: '50',
      EMI_STEPS: JSON.stringify([['tab-performance', `(${step})()`, 10]]) }
  });
  let output = '';
  child.stdout.on('data', data => { output += data; });
  child.stderr.on('data', data => { output += data; });
  const deadline = setTimeout(() => child.kill(), 45000);
  try {
    const exitCode = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
    assert.equal(exitCode, 0, output);
    const result = output.match(/NEXIO_TAB_PERFORMANCE (\{[^\r\n]+?\})/);
    assert.ok(result, output);
    return JSON.parse(result[1]);
  } finally { clearTimeout(deadline); }
}

async function main() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'nexio-tab-performance-'));
  const server = http.createServer((_req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(fixture); });
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const fixtureUrl = `http://127.0.0.1:${server.address().port}`;
    const file = path.join(root, 'fixture.html');
    await fs.writeFile(file, fixture);
    const fileUrl = pathToFileURL(file).href;
    const session = Array.from({ length: tabCount }, (_, i) => i % 2 ? `${fileUrl}?tab=${i}` : `${fixtureUrl}/tab/${i}`);
    console.log('Eager restore', await runElectron(root, session, fixtureUrl, false));
    console.log('Deferred restore', await runElectron(root, session, fixtureUrl, true));
  } finally {
    server.close();
    await fs.rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
