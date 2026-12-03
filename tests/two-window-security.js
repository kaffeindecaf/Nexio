'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { app, BrowserWindow, dialog, safeStorage, session, shell } = require('electron');
const { setTimeout: wait } = require('node:timers/promises');
const os = require('node:os');
const path = require('node:path');
const { createProfileBackups } = require('../lib/profile-backups');

const profile = process.env.EMI_PROFILE && path.resolve(process.env.EMI_PROFILE);
if (!profile || path.dirname(profile) !== path.resolve(os.tmpdir()) || !path.basename(profile).startsWith('nexio-two-window-')) {
  throw new Error('Run this fixture with tests/run-window-security.ps1');
}
require('../main');

async function eventually(probe) {
  for (let i = 0; i < 100; i++) {
    const result = await probe();
    if (result) return result;
    await wait(100);
  }
  throw new Error('Browser fixture timed out');
}

function inShell(window, action, ...args) {
  return window.webContents.executeJavaScript(`(${action})(...${JSON.stringify(args)})`);
}

function shellWindow(other) {
  return BrowserWindow.getAllWindows().find(window => window !== other &&
    window.webContents.getURL().endsWith('/src/index.html') && !window.webContents.isLoading());
}

app.whenReady().then(async () => {
  const first = await eventually(() => shellWindow());
  await eventually(() => inShell(first, () => typeof S !== 'undefined' && !!S.settings && !!active));
  const origin = 'http://127.0.0.1:47123';
  await inShell(first, url => { window.fixtureGoogle = createTab(url, { google: true }); }, origin + '/login');
  const guest = await eventually(() => inShell(first, () =>
    window.fixtureGoogle?.ready && window.fixtureGoogle.view.getWebContentsId()));
  await inShell(first, () => window.fixtureGoogle.view.executeJavaScript("document.cookie = 'window_private_fixture=1'"));
  assert.equal((await inShell(first, (url, id) => api.siteInfo(url, id), origin, guest)).cookies, 1);

  await inShell(first, url => api.newWindow({ urls: [url] }), origin + '/article');
  const second = await eventually(() => shellWindow(first));
  const other = await eventually(() => inShell(second, () =>
    typeof active !== 'undefined' && active?.ready && active.view.getWebContentsId()));
  assert.equal(await inShell(second, id => api.capture(id).then(result => !!result.error), guest), true);
  assert.equal(await inShell(first, id => api.capture(id).then(result => !!result.url), guest), true);
  assert.equal(await inShell(second, id => api.reader(id), guest), 'none');
  assert.equal(await inShell(second, (url, id) => api.siteInfo(url, id), origin, guest), null);
  assert.equal(await inShell(second, (url, id) => api.siteClear(url, id), origin, guest), false);
  const { tabs: metrics } = await inShell(second, ids => api.metrics(ids), [guest, other]);
  assert.equal(Object.hasOwn(metrics, guest), false);
  assert.equal(Object.hasOwn(metrics, other), true);

  await inShell(first, url => { window.fixtureGoogle.view.downloadURL(url); }, origin + '/file');
  const [id, started] = await eventually(() => inShell(first, () => {
    const download = S.downloads.find(d => d.googleSession);
    return download && [download.id, download.started];
  }));
  assert.equal(await inShell(second, (key, time) => api.dl('cancel', key, time), id, started), false);
  await inShell(first, (key, time) => api.dl('cancel', key, time), id, started);
  await eventually(() => inShell(first, key => S.downloads.find(d => d.id === key)?.state === 'cancelled', id));
  await inShell(first, () => { activate(tabs.find(t => !t.google)); });
  assert.equal(await inShell(first, (key, time) => api.dl('retry', key, time), id, started), true);
  const retry = await eventually(() => inShell(first, key => {
    const download = S.downloads.find(d => d.googleSession && d.id !== key);
    return download && [download.id, download.started];
  }, id));
  assert.equal(await inShell(second, () => S.downloads.filter(d => d.googleSession).length), 0);
  const stored = await inShell(first, () => api.storeGet());
  assert.equal((stored.downloads || []).some(d => d.googleSession || d.url?.endsWith('/file')), false);
  await inShell(first, (key, time) => api.dl('cancel', key, time), ...retry);

  await inShell(second, url => { active.view.downloadURL(url); }, origin + '/private-download');
  await eventually(() => inShell(second, () => api.storeGet().then(snapshot =>
    snapshot.downloads?.some(d => d.state === 'completed' && !d.privateSession))));

  await inShell(second, url => { active.view.downloadURL(url); }, origin + '/active-download');
  const activeFile = await eventually(() => inShell(second, () => S.downloads.find(d => d.risky && d.state === 'completed')));
  const openAction = () => inShell(second, (key, time) => api.dl('open', key, time), activeFile.id, activeFile.started);
  const showMessageBox = dialog.showMessageBox, openPath = shell.openPath;
  let response = 0, confirms = 0, opens = 0;
  try {
    dialog.showMessageBox = async (window, options) => {
      assert.equal(window, second);
      assert.equal(options.defaultId, 0);
      assert.equal(options.cancelId, 0);
      confirms++;
      return { response };
    };
    shell.openPath = async file => { assert.equal(file, activeFile.path); opens++; return ''; };
    assert.equal(await openAction(), false);
    assert.equal(opens, 0);
    response = 1;
    assert.equal(await openAction(), '');
    assert.equal(confirms, 2);
    assert.equal(opens, 1);
  } finally {
    dialog.showMessageBox = showMessageBox;
    shell.openPath = openPath;
  }

  await inShell(second, () => api.dl('clear'));
  assert.equal(await inShell(first, () => S.downloads.some(d => d.googleSession)), true);
  assert.equal(await inShell(second, () => api.storeGet().then(snapshot => snapshot.downloads.length)), 0);

  await inShell(second, () => {
    S.settings.permissions.notifications = 'ask';
    api.storeSet('settings', S.settings);
  });
  await inShell(second, () => active.view.executeJavaScript('void Notification.requestPermission()', true));
  await eventually(() => inShell(second, () => nxPermQueue.some(p => p.permission === 'notifications')));
  await inShell(second, url => { navigate(active, url); }, origin + '/login');
  await eventually(() => inShell(second, () => !nxPermQueue.some(p => p.permission === 'notifications')));

  await inShell(second, () => active.view.executeJavaScript("localStorage.setItem('regular-account', 'signed-in')"));
  await inShell(first, () => fixtureGoogle.view.executeJavaScript("localStorage.setItem('google-account', 'signed-in')"));
  try {
    dialog.showMessageBox = async window => {
      assert.equal(window, first);
      return { response: 1 };
    };
    assert.deepEqual(await inShell(first, () => api.clearGoogleSession()), { ok: true });
  } finally {
    dialog.showMessageBox = showMessageBox;
  }
  await eventually(() => inShell(first, () => !tabs.some(t => t.google) && !S.downloads.some(d => d.googleSession)));
  assert.equal(await inShell(second, () => active.view.executeJavaScript("localStorage.getItem('regular-account')")), 'signed-in');
  await inShell(first, url => { window.fixtureGoogle = createTab(url, { google: true }); }, origin + '/login');
  await eventually(() => inShell(first, () => fixtureGoogle.ready && !fixtureGoogle.loading));
  assert.deepEqual(await inShell(first, () => fixtureGoogle.view.executeJavaScript(
    "[localStorage.getItem('google-account'), document.cookie]")), [null, '']);

  const privateUrl = origin + '/article?private-isolation-marker';
  const privateTitle = 'Private isolation fixture title';
  await inShell(first, () => api.newWindow({ incognito: true }));
  const privateWindow = await eventually(() => BrowserWindow.getAllWindows().find(window =>
    window !== first && window !== second && window.webContents.getURL().endsWith('/src/index.html')));
  await eventually(() => inShell(privateWindow, () => typeof S !== 'undefined' && S.win?.incognito && !!active));
  await inShell(privateWindow, url => {
    runShortcut('ctrl+t');
    navigate(active, url);
  }, privateUrl);
  await eventually(() => inShell(privateWindow, url => active.ready && !active.loading && active.view.getURL() === url, privateUrl));
  assert.equal(await inShell(privateWindow, () => active.view.getAttribute('partition')), 'emi-incognito');
  assert.equal(await inShell(privateWindow, () => api.googleOpen('signin')), false);
  await inShell(privateWindow, title => active.view.executeJavaScript(
    `document.title = ${JSON.stringify(title)}; localStorage.setItem('private-account', 'signed-in'); document.cookie = 'private_account=signed-in'`), privateTitle);
  await eventually(() => inShell(privateWindow, title => active.title === title, privateTitle));
  assert.equal(await inShell(second, () => active.view.executeJavaScript("localStorage.getItem('private-account')")), null);
  const privateSession = session.fromPartition('emi-incognito');
  let pendingDownload;
  privateSession.once('will-download', (_event, item) => {
    item.pause();
    pendingDownload = item;
  });
  await inShell(privateWindow, url => { active.view.downloadURL(url); }, origin + '/file?private-isolation-marker');
  await eventually(() => pendingDownload?.isPaused());
  assert.equal(await inShell(privateWindow, url => {
    closeTab(active, { immediate: true });
    return S.closed.some(tab => tab.url === url);
  }, privateUrl), false);

  const backup = await inShell(first, () => api.backupNow());
  assert.ok(backup.file, backup.error);
  const backups = createProfileBackups(path.join(profile, 'backups'), safeStorage);
  for (const data of [await inShell(first, () => api.storeGet()), backups.read(backup.file)]) {
    const saved = JSON.stringify(data);
    assert.ok(!saved.includes(privateUrl) && !saved.includes(privateTitle), 'Private tab metadata was saved to the profile');
  }

  await inShell(privateWindow, () => api.win('close'));
  await eventually(() => privateWindow.isDestroyed());
  assert.equal(pendingDownload.isPaused(), true);
  const privateCookies = { url: privateUrl, name: 'private_account' };
  assert.equal((await privateSession.cookies.get(privateCookies)).length, 1, 'Closing a private window kept the pending download session');
  const downloadDone = once(pendingDownload, 'done');
  pendingDownload.cancel();
  const [, downloadState] = await downloadDone;
  assert.equal(downloadState, 'cancelled');
  await inShell(first, url => { window.fixturePrivate = createTab(url, { incognito: true }); }, privateUrl);
  await eventually(() => inShell(first, () => fixturePrivate.ready && !fixturePrivate.loading));
  assert.equal(await inShell(first, () => fixturePrivate.view.executeJavaScript("localStorage.getItem('private-account')")), null);
  assert.deepEqual(await privateSession.cookies.get(privateCookies), []);

  console.log('TWO-WINDOW-SECURITY-PASS');
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
