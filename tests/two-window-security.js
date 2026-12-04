'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { app, BrowserWindow, dialog, safeStorage, session, shell, webContents } = require('electron');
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

async function checkPasskey(guest) {
  guest.debugger.attach('1.3');
  try {
    await guest.debugger.sendCommand('WebAuthn.enable');
    await guest.debugger.sendCommand('WebAuthn.addVirtualAuthenticator', { options: {
      protocol: 'ctap2', transport: 'usb', hasResidentKey: true, hasUserVerification: true,
      isUserVerified: true, automaticPresenceSimulation: true
    } });
    const signedIn = await guest.executeJavaScript(`(async () => {
      const challenge = () => crypto.getRandomValues(new Uint8Array(32));
      const allowed = await navigator.credentials.create({ publicKey: {
        challenge: challenge(), rp: { id: 'localhost', name: 'Local test site' },
        user: { id: new Uint8Array([1]), name: 'local-user', displayName: 'Local User' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }], timeout: 5000,
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
      } });
      const assertion = await navigator.credentials.get({ publicKey: {
        challenge: challenge(), rpId: 'localhost', timeout: 5000, userVerification: 'required',
        allowCredentials: [{ type: 'public-key', id: allowed.rawId }]
      } });
      return assertion.id === allowed.id && assertion.response.signature.byteLength > 0;
    })()`, true);
    assert.equal(signedIn, true, 'An enrolled passkey must sign the site’s authentication challenge');
  } finally {
    guest.debugger.detach();
  }
}

app.whenReady().then(async () => {
  const first = await eventually(() => shellWindow());
  await eventually(() => inShell(first, () => typeof S !== 'undefined' && !!S.settings && !!active));
  const savedExternalOpen = shell.openExternal;
  const savedDefaultCheck = app.isDefaultProtocolClient;
  const savedProtocolName = app.getApplicationNameForProtocol;
  const savedSend = first.webContents.send;
  const openedGooglePages = [];
  const openedGoogleTabs = [];
  try {
    app.isDefaultProtocolClient = () => false;
    app.getApplicationNameForProtocol = () => 'Chrome';
    shell.openExternal = async url => { openedGooglePages.push(url); };
    first.webContents.send = function (channel, ...args) {
      if (channel === 'open-tab') openedGoogleTabs.push(...args);
      else savedSend.call(this, channel, ...args);
    };
    assert.equal(await inShell(first, () => api.googleOpen('signin')), true);
    assert.equal(await inShell(first, () => api.googleOpen('gmail')), true);
    assert.equal(await inShell(first, () => api.googleOpen('youtube')), true);
    assert.equal(await inShell(first, () => api.googleOpen('youtube-external')), true);
    assert.equal(await inShell(first, () => api.googleOpen('https://example.invalid/')), false);
    try {
      await inShell(first, () => api.setProxy({ enabled: true, mode: 'http', host: '127.0.0.1', port: 9 }));
      assert.match((await inShell(first, () => api.googleOpen('signin'))).error, /Nexio proxy/);
    } finally {
      await inShell(first, () => api.setProxy({ enabled: false }));
    }
    assert.deepEqual(openedGooglePages, ['https://accounts.google.com/ServiceLogin', 'https://mail.google.com/', 'https://www.youtube.com/']);
    assert.deepEqual(openedGoogleTabs, [{ url: 'https://www.youtube.com/' }]);
    assert.equal(await inShell(first, () => tabs.some(tab => tab.google)), false);
    shell.openExternal = async () => { throw new Error('No external browser'); };
    assert.match((await inShell(first, () => api.googleOpen('signin'))).error, /supported browser/);
  } finally {
    shell.openExternal = savedExternalOpen;
    app.isDefaultProtocolClient = savedDefaultCheck;
    app.getApplicationNameForProtocol = savedProtocolName;
    first.webContents.send = savedSend;
  }
  const origin = 'http://127.0.0.1:47123';
  const identityProvider = 'http://localhost:47123';
  await inShell(first, url => { window.fixtureLogin = createTab(url); }, origin + '/login');
  await eventually(() => inShell(first, () => fixtureLogin.ready && !fixtureLogin.loading));
  const popupOpened = await inShell(first, callbackOrigin => fixtureLogin.view.executeJavaScript(`(() => {
    window.addEventListener('message', event => {
      if (event.origin === ${JSON.stringify(callbackOrigin)} && event.data === 'login-complete') document.title = 'Login popup completed';
    });
    return !!window.open('', 'account-login');
  })()`, true), identityProvider);
  assert.equal(popupOpened, true, 'The login page needs a window handle for the popup');
  await inShell(first, callbackUrl => fixtureLogin.view.executeJavaScript(
    `void window.open(${JSON.stringify(callbackUrl)}, 'account-login')`, true), identityProvider + '/login-popup-callback');
  await eventually(() => inShell(first, () => fixtureLogin.title === 'Login popup completed'));
  await inShell(first, () => fixtureLogin.view.executeJavaScript(`(() => {
    document.body.insertAdjacentHTML('beforeend', '<form id="popup-form" action="/login-form-callback" method="post" target="_blank"><input name="ticket" value="test-ticket"></form>');
    document.getElementById('popup-form').submit();
  })()`, true));
  const loginResult = await eventually(() => BrowserWindow.getAllWindows().find(w => w.webContents.getTitle() === 'Login submitted'));
  loginResult.close();
  assert.equal(await inShell(first, () => fixtureLogin.view.executeJavaScript(
    "fetch('/http-login/subresource').then(response => response.status)")), 401);
  assert.equal(await inShell(first, () => !!httpLoginDialog), false);
  const passkeyUrl = identityProvider + '/login';
  await inShell(first, url => { navigate(fixtureLogin, url); }, passkeyUrl);
  const passkeyGuestId = await eventually(() => inShell(first, url =>
    fixtureLogin.ready && !fixtureLogin.loading && fixtureLogin.view.getURL() === url && fixtureLogin.view.getWebContentsId(), passkeyUrl));
  await checkPasskey(webContents.fromId(passkeyGuestId));
  await inShell(first, () => { closeTab(fixtureLogin); });

  await inShell(first, url => { window.httpLoginTab = createTab(url); }, origin + '/http-login/account');
  await eventually(() => inShell(first, () => !!$('dialog.http-login[open]')));
  assert.equal(await inShell(first, () => $('.http-login-origin').textContent), origin);
  await inShell(first, () => {
    $('#http-login-user').value = 'local-user';
    $('#http-login-password').value = 'wrong-password';
    $('.http-login form').requestSubmit();
  });
  await eventually(() => inShell(first, () => $('.http-login')?.textContent.includes('previous credentials')));
  await inShell(first, () => {
    $('#http-login-user').value = 'local-user';
    $('#http-login-password').value = 'local-password';
    $('.http-login form').requestSubmit();
  });
  await eventually(() => inShell(first, () => httpLoginTab.title === 'HTTP login complete' && !$('.http-login')));
  assert.equal(await inShell(first, () => api.clearData('logins')), true);
  await inShell(first, () => { httpLoginTab.view.reload(); });
  await eventually(() => inShell(first, () => !!$('dialog.http-login[open]')));
  await inShell(first, () => $('.http-login button[type=button]').click());
  await eventually(() => inShell(first, () => httpLoginTab.title === 'HTTP login required' && !$('.http-login')));
  await inShell(first, () => { closeTab(httpLoginTab); });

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
  await inShell(privateWindow, url => { window.privateLoginTab = createTab(url); }, origin + '/http-login/account');
  const privateLoginId = await eventually(() => inShell(privateWindow, () => httpLoginDialog?.id));
  assert.equal(await inShell(first, id => api.answerHttpLogin(id, 'local-user', 'local-password'), privateLoginId), false);
  await inShell(privateWindow, url => { navigate(privateLoginTab, url); }, origin + '/done');
  await eventually(() => inShell(privateWindow, () => privateLoginTab.title === 'Welcome' && !httpLoginDialog));
  assert.equal(await inShell(privateWindow, id => api.answerHttpLogin(id, 'local-user', 'local-password'), privateLoginId), false);
  await inShell(privateWindow, () => { closeTab(privateLoginTab); });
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
