'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio — main process
   ===================================================================== */
const { app, BrowserWindow, ipcMain, session, net, clipboard, dialog, shell, webContents, Menu, safeStorage, screen, nativeImage, nativeTheme } = require('electron');
const crypto = require('crypto');
const { createVault } = require('./lib/passwords');
const { createProfileBackups, parseProfile, writeAtomic } = require('./lib/profile-backups');
const { fetchBounded } = require('./lib/bounded-fetch');
const { parseUntrustedJson, DEFAULT_LIMITS: SAFE_JSON_LIMITS } = require('./lib/safe-json');
const path = require('path');
const fs = require('fs');
const os = require('node:os');
const readline = require('node:readline');
const { pathToFileURL } = require('url');
const { urlsFromArgv } = require('./lib/open-arguments');
const { readTorStatus } = require('./lib/tor-control');
const { trimReferrer, isDetailedUAHint } = require('./lib/browsing-privacy');
const { spawn } = require('child_process');
const { PLUGINS, settingsCss } = require('./lib/plugins');
const { createAdblock } = require('./lib/adblock');
const { createMalwareGuard } = require('./lib/malware');
const { consentVerdict } = require('./lib/cookie-consent');
const { weatherCity, fetchWeather } = require('./lib/slop-weather');
const { memoryStatus } = require('./lib/system-memory');
const { windowOptions, applyMaterial, preferredMaterial, resolveMaterial, materialSupported, lightGlassSupported, wallpaperGlassSupported } = require('./lib/window-material');
const { createExtensions } = require('./lib/extensions');
const { downloadStorePackage } = require('./lib/store-download');
const { mediaPermissionNames, isOneTimePermission, savedPermissionDecision, migrateMediaPermissions } = require('./lib/site-permissions');
const { proxyEndpoint, matchesProxyChallenge, setFixedProxy } = require('./lib/proxy-settings');
const { torAttempts, bootstrapBudget } = require('./lib/tor-bridges');
const { privateSessionLifetime } = require('./lib/private-session');
const { createErrorReporting } = require('./lib/error-reporting');
const { errorReportEndpoint, isCrashReason } = require('./lib/error-report-schema');
const { watchWindowsCrash } = require('./lib/windows-crash');
const { createCertExceptions, canBypassCertificate } = require('./lib/cert-exceptions');
const { isAllowedWebviewUrl, isAllowedTabUrl, isAllowedExternalUrl } = require('./lib/url-security');
const { createEaglerLan, checkJoinCompatibility } = require('./lib/eagler-lan');
const { createEaglerMods } = require('./lib/eagler-mods');
const { createEaglerProfiles, DEFAULT_VERSION, normalizeVersionId, resolveCompatibleProfile } = require('./lib/eagler-profiles');
const { createGamingFriends } = require('./lib/gaming-friends');
const { isEaglerGameHostUrl, isEaglerPlayUrl, buildPlayerProfileScript, buildRelayListScript, detectEaglerVersionFromUrl } = require('./lib/eagler-skyblock');
const { prepareSkyBlockWorld, generateConfiguredWorld, generateOneBlockWorld, generatePvpArenaWorld, generateBridgePvpWorld, buildIndexedDbInstallScript } = require('./lib/eagler-world-converter');
const { createRobloxFriends } = require('./lib/roblox-friends');
const { createModrinthClient } = require('./lib/modrinth');

const APP_NAME = 'Nexio';
const IS_WIN = process.platform === 'win32';
const IS_LINUX = process.platform === 'linux';
const IS_MAC = process.platform === 'darwin';
if (!IS_MAC) Menu.setApplicationMenu(null);
app.setName(APP_NAME);
// dev/test runs use a throwaway profile so they never touch the real one
const DEV_PROFILE = !app.isPackaged && process.env.EMI_PROFILE;
const SHOT_DIR = DEV_PROFILE && process.env.EMI_SHOTS;
const CUSTOM_PROFILE = DEV_PROFILE || app.commandLine.getSwitchValue('user-data-dir');
if (CUSTOM_PROFILE) {
  const dir = path.resolve(CUSTOM_PROFILE);
  app.setPath('userData', dir);
  app.setPath('downloads', path.join(dir, 'downloads'));
}
if (IS_WIN) app.setAppUserModelId('com.emi.broswer'); // keep the Windows installer identity
app.enableSandbox();                       // every renderer runs sandboxed
const DEBUG = !app.isPackaged && !!process.env.EMI_DEBUG;
const log = (...a) => { if (DEBUG) console.log(...a); };

/* ------------------------------------------------------------------ */
/*  Persistent store — atomic writes + automatic daily backups          */
/* ------------------------------------------------------------------ */
const DATA_FILE = () => path.join(app.getPath('userData'), 'emibroswer-data.json');
const BACKUP_DIR = () => path.join(app.getPath('userData'), 'backups');
let store = {};
let saveTimer = null;
let profileLoaded = false;
let profileWritable = false;
const profileBackups = createProfileBackups(BACKUP_DIR(), safeStorage);

function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

function loadStore() {
  try {
    store = parseProfile(fs.readFileSync(DATA_FILE(), 'utf8'));
    profileLoaded = true;
  } catch {
    // Encrypted recovery needs Electron to be ready and the OS keyring to be available.
  }
}

function saveStore(now) {
  if (!profileWritable) return false;
  clearTimeout(saveTimer);
  const write = () => {
    try {
      fs.mkdirSync(app.getPath('userData'), { recursive: true });
      writeAtomic(DATA_FILE(), JSON.stringify(store));
      return true;
    } catch (error) {
      log('Could not save profile', error.code || error.name);
      return false;
    }
  };
  if (now) return write();
  saveTimer = setTimeout(write, 400);
}

function backupNow(tag) {
  if (!profileWritable) return { error: 'The browsing profile is unavailable.' };
  try {
    return { file: profileBackups.snapshot(store, tag) };
  } catch (error) {
    log('Profile backup failed', error.code || error.name);
    return { error: profileBackups.available()
      ? 'Could not save the encrypted profile backup.'
      : 'Secure backup storage is unavailable. Unlock your operating-system keyring and try again.' };
  }
}
const settings = () => store.settings || {};
const shellBg = () => (settings().colors && settings().colors.bg) || '#0b0b0c';

// Older names of this app: bring their profile (bookmarks, history, settings, sign-ins) along once.
function migrateFromOldNames() {
  if (CUSTOM_PROFILE) return;
  try {
    if (fs.existsSync(DATA_FILE()) || profileBackups.list().length) return;
    for (const oldName of ['EBrowser', 'EMIBroswer']) {
      const old = path.join(app.getPath('appData'), oldName);
      if (!fs.existsSync(path.join(old, 'emibroswer-data.json'))) continue;
      fs.mkdirSync(app.getPath('userData'), { recursive: true });
      fs.cpSync(old, app.getPath('userData'), {
        recursive: true, force: false, errorOnExist: false,
        filter: src => !/(\\|\/)(Cache|Code Cache|GPUCache|DawnCache|DawnGraphiteCache|DawnWebGPUCache|Crashpad|tor-data|Singleton\w*)(\\|\/|$)/i.test(src) &&
          !/(\\|\/)Partitions(\\|\/)emi-google(\\|\/|$)/i.test(src) && !/(lockfile|LOCK)$/i.test(src)
      });
      return;
    }
  } catch (e) { console.error('migration failed', e); }
}

const gotLock = app.requestSingleInstanceLock();
if (gotLock) {
  migrateFromOldNames();
  loadStore();
}

const reportDirectory = path.join(app.getPath('userData'), 'anonymous-diagnostics');
const reportPreference = path.join(reportDirectory, 'enabled.json');
let reportingEnabled = true;
let reportEndpoint;
try { reportingEnabled = readJson(reportPreference) === true; } catch (error) { reportingEnabled = error.code === 'ENOENT'; }
if (gotLock && app.isPackaged && !CUSTOM_PROFILE) {
  try { reportEndpoint = errorReportEndpoint(require('./lib/error-reporting-endpoint.json').url); } catch { }
}
const errorReporting = createErrorReporting({
  directory: reportDirectory,
  endpoint: reportEndpoint,
  enabled: () => reportingEnabled,
  maySend: () => app.isReady() && profileWritable && !proxyEnabled && !proxyBlocked && !settings().vpn?.enabled,
  metadata: () => ({
    platform: process.platform,
    arch: process.arch,
    version: app.getVersion().split('-')[0],
    osVersion: IS_WIN ? (Number(os.release().split('.')[2]) >= 22000 ? '11' : '10')
      : (IS_MAC ? process.getSystemVersion() : os.release()).match(/^\d{1,3}(?:\.\d{1,3})?/)?.[0] || '0',
    backend: IS_LINUX ? diagnosticDisplayBackend() : 'default'
  })
});
let clearWindowsCrashWatch;
let browserShellLoaded = false;
function startWindowsCrashWatch() {
  if (reportEndpoint && IS_WIN && reportingEnabled && !clearWindowsCrashWatch) {
    clearWindowsCrashWatch = watchWindowsCrash(reportDirectory, app.getPath('exe'), () => errorReporting.record('main-crash', 'native-crash'));
  }
}
function stopWindowsCrashWatch() {
  clearWindowsCrashWatch?.();
  clearWindowsCrashWatch = undefined;
}
if (gotLock) {
  errorReporting.load();
  startWindowsCrashWatch();
  if (reportEndpoint) process.on('uncaughtExceptionMonitor', () => {
    stopWindowsCrashWatch();
    errorReporting.record('main-crash', 'uncaught-exception', { scheduleUpload: false });
  });
  process.on('unhandledRejection', reason => {
    console.error('[nexio] Unhandled rejection:', reason instanceof Error ? reason.message : String(reason));
  });
  process.on('uncaughtException', error => {
    console.error('[nexio] Uncaught exception:', error?.stack || error?.message || String(error));
  });
}

/* ------------------------------------------------------------------ */
/*  Engine switches (must be set before the app is ready)              */
/* ------------------------------------------------------------------ */
const wantedMaterial = () => preferredMaterial(settings());
const liveMaterials = new WeakMap();
const PERF = settings().perfMode || 'balanced';
const SOFTWARE_RENDERING = IS_LINUX && settings().softwareRendering === true;
function diagnosticDisplayBackend() {
  if (settings().softwareRendering === true || app.commandLine.hasSwitch('disable-gpu')) return 'software';
  const selected = app.commandLine.getSwitchValue('ozone-platform');
  return ['x11', 'wayland'].includes(selected) ? selected : 'auto';
}
if (SOFTWARE_RENDERING) app.disableHardwareAcceleration();
const linuxDisplays = { x11: !!process.env.DISPLAY, wayland: !!process.env.WAYLAND_DISPLAY };
if (IS_LINUX && !app.commandLine.hasSwitch('ozone-platform')) {
  const backend = settings().linuxDisplayBackend;
  if (Object.hasOwn(linuxDisplays, backend) && linuxDisplays[backend]) app.commandLine.appendSwitch('ozone-platform', backend);
}
let gpuInfoReady = false;
app.on('gpu-info-update', () => { gpuInfoReady = true; });
// WebRTC UDP sockets do not use Chromium's HTTP/SOCKS proxy.
app.commandLine.appendSwitch('force-webrtc-ip-handling-policy', 'disable_non_proxied_udp');
if (PERF === 'extreme') {
  app.commandLine.appendSwitch('renderer-process-limit', '4');          // far fewer processes = far less RAM
  app.commandLine.appendSwitch('disable-smooth-scrolling');
  app.commandLine.appendSwitch('disable-features', 'BackForwardCache,Prerender2');
}

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */
const PART_MAIN = 'persist:emi';
const PART_INCOG = 'emi-incognito';
const privateLifetime = privateSessionLifetime(async () => {
  const privateSession = session.fromPartition(PART_INCOG);
  await privateSession.closeAllConnections();
  await privateSession.clearData();
  await privateSession.clearAuthCache();
}, () => log('Could not clear the private browsing session'));
const PART_GOOGLE = 'persist:emi-google';
const PAGE_PARTITIONS = [PART_MAIN, PART_INCOG, PART_GOOGLE];
const GOOGLE_PAGES = new Map([
  ['signin', 'https://accounts.google.com/ServiceLogin'],
  ['gmail', 'https://mail.google.com/'],
  ['youtube', 'https://www.youtube.com/'],
  ['drive', 'https://drive.google.com/'],
  ['account', 'https://myaccount.google.com/'],
  ['signout', 'https://accounts.google.com/Logout']
]);
let clearingGoogle = false;
let googleClearPending = false;
const googleDownloads = new Set();
const googleDownloadIds = new Set();
const clearedGoogleDownloads = new WeakSet();
function allowedGoogleNavigation(url, subframe = false) {
  const target = URL.parse(url || '');
  return !!target && (target.protocol === 'https:' || target.href === 'about:blank' ||
    (subframe && (target.href === 'about:srcdoc' || target.protocol === 'data:')) ||
    (target.protocol === 'blob:' && target.origin.startsWith('https://')) ||
    (DEV_PROFILE && target.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname)));
}
const SHELL_URL = pathToFileURL(path.join(__dirname, 'src', 'index.html')).href;
let proxyEnabled = false;
let torPrivacy = false;
let proxyBlocked = true;
let proxyQueue = Promise.resolve({ ok: true });
let proxyWork;
const ENGINES = {
  google: 'https://www.google.com/search?q=%s', duckduckgo: 'https://duckduckgo.com/?q=%s', bing: 'https://www.bing.com/search?q=%s',
  duckduckgoLite: 'https://lite.duckduckgo.com/lite/?q=%s',
  brave: 'https://search.brave.com/search?q=%s', startpage: 'https://www.startpage.com/do/search?q=%s', ecosia: 'https://www.ecosia.org/search?q=%s',
  youtube: 'https://www.youtube.com/results?search_query=%s'
};
const searchUrl = q => (ENGINES[settings().searchEngine] || ENGINES.google).replace('%s', encodeURIComponent(q));

const SHORTCUTS = new Set([
  'ctrl+o', 'ctrl+t', 'ctrl+w', 'ctrl+shift+t', 'ctrl+shift+n', 'ctrl+l', 'ctrl+k', 'ctrl+r', 'f5', 'ctrl+shift+r',
  'ctrl+tab', 'ctrl+shift+tab', 'ctrl+f', 'ctrl+h', 'ctrl+j', 'ctrl+d', 'ctrl+shift+b', 'ctrl+=',
  'ctrl+shift+=', 'ctrl+-', 'ctrl+0', 'f11', 'f12', 'alt+left', 'alt+right', 'ctrl+p', 'ctrl+,',
  'alt+home', 'ctrl+shift+delete', 'ctrl+u', 'ctrl+shift+i', 'ctrl+shift+o', 'ctrl+shift+p', 'ctrl+shift+s', 'f9', 'ctrl+shift+x', 'ctrl+shift+e', 'f7', 'ctrl+/',
  'shift+escape', 'ctrl+shift+a', 'alt+r', 'ctrl+shift+g', 'ctrl+n', 'ctrl+shift+f', 'ctrl+shift+l', 'ctrl+shift+m', 'ctrl+alt+g', 'ctrl+alt+a', 'ctrl+alt+e', 'alt+f', 'ctrl+shift+d', 'ctrl+shift+f5', 'ctrl+shift+left', 'ctrl+shift+right', 'ctrl+shift+y', 'f3', 'shift+f3'
]);
function comboFromInput(i) {
  const parts = [];
  if (i.control || i.meta) parts.push('ctrl');
  if (i.alt) parts.push('alt');
  if (i.shift) parts.push('shift');
  let k = i.key || '';
  if (k === '+') k = '=';
  if (k === '_') k = '-';
  if (k === 'ArrowLeft') k = 'left';
  if (k === 'ArrowRight') k = 'right';
  parts.push(k.toLowerCase());
  return parts.join('+');
}

/* ------------------------------------------------------------------ */
/*  Window                                                             */
/* ------------------------------------------------------------------ */
let win = null;
let allowClose = false;
let closeRequested = false;
let htmlFsPrev = null;
const alive = () => win && !win.isDestroyed();
// extra windows made by dragging a tab out ("tear-off"); `win` stays the primary one that owns the saved session
const extraWins = new Set();
const winInit = new Map(); // webContents id -> what a new window should open
const shellWins = () => [win, ...extraWins].filter(w => w && !w.isDestroyed());
const isShell = wc => shellWins().some(w => w.webContents === wc);
const popupOwners = new WeakMap();
function guestOwner(wc) {
  if (!wc || wc.isDestroyed()) return null;
  const host = wc.getType() === 'webview' ? wc.hostWebContents : popupOwners.get(wc);
  return shellWins().find(w => w.webContents === host) || null;
}
function ownedGuest(sender, id) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const wc = webContents.fromId(id);
  return wc && !wc.isDestroyed() && wc.getType() === 'webview' && wc.hostWebContents === sender ? wc : null;
}
const sendTo = (w, ch, ...a) => { if (w && !w.isDestroyed()) w.webContents.send(ch, ...a); };
/** The Nexio window that hosts a page (webview) — events about that page go only there. */
const ownerOf = wc => { return guestOwner(wc) || (BrowserWindow.getFocusedWindow() && isShell(BrowserWindow.getFocusedWindow().webContents) ? BrowserWindow.getFocusedWindow() : win); };
const send = (ch, ...a) => { for (const w of shellWins()) sendTo(w, ch, ...a); };
const ICON = path.join(__dirname, 'build', 'icon.png');

function finishClose(fade = false) {
  if (allowClose || !alive()) return;
  allowClose = true;
  const closingWindow = win;
  if (!fade || !IS_WIN) { closingWindow.close(); return; }
  let frames = 5;
  const t = setInterval(() => {
    if (closingWindow.isDestroyed()) { clearInterval(t); return; }
    frames--;
    if (frames === 0) { clearInterval(t); closingWindow.close(); }
    else closingWindow.setOpacity(frames / 5);
  }, 16);
}

function shutdown() {
  if (privateLifetime.downloading) return;
  for (const w of BrowserWindow.getAllWindows()) { try { w.destroy(); } catch { } }
  torShuttingDown = true;
  eaglerLan?.close();
  stopTor();
  saveStore(true);
  app.quit();
  setTimeout(() => app.exit(0), 2500).unref();
}

function showShell(w, focus = false) {
  const show = () => {
    if (w.isDestroyed() || w.isVisible()) return;
    w.show();
    if (focus) w.focus();
  };
  const ozone = app.commandLine.getSwitchValue('ozone-platform');
  const wayland = IS_LINUX && (ozone === 'wayland' ||
    ((!ozone || ozone === 'auto') && process.env.XDG_SESSION_TYPE === 'wayland'));
  w.once('ready-to-show', show);
  // A Wayland compositor may wait for a mapped surface before sending its first frame.
  if (wayland) w.webContents.once('did-finish-load', show);
}

function createWindow() {
  allowClose = false; closeRequested = false;
  const b = store.bounds || { width: 1400, height: 880 };
  win = new BrowserWindow({
    ...b,
    minWidth: 760, minHeight: 480,
    frame: false, show: false,
    ...windowOptions(wantedMaterial(), shellBg()),
    icon: ICON, title: APP_NAME,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true, contextIsolation: true, nodeIntegration: false, sandbox: true,
      spellcheck: PERF !== 'extreme', backgroundThrottling: true
    }
  });
  if (store.maximized) win.maximize();
  showShell(win);
  const shellWindow = win;
  shellWindow.webContents.once('did-finish-load', () => { browserShellLoaded = true; });
  shellWindow.loadFile(path.join(__dirname, 'src', 'index.html')).catch(error => {
    if (shellWindow.isDestroyed() || error.code === 'ERR_ABORTED') return;
    if (!browserShellLoaded) errorReporting.record('startup-failure', 'shell-unavailable');
    else errorReporting.record('shell-crash', 'launch-failed');
    log('Could not load browser shell');
  });
  if (DEBUG) win.webContents.on('console-message', e => console.log('[renderer]', e.level, e.message, e.lineNumber));
  if (SHOT_DIR) require('./tests/run-shots')(win, SHOT_DIR, {
    extraWindow: () => [...extraWins].find(w => !w.isDestroyed()),
    processMemory
  });

  hardenShell(win);
  const me = win;
  me.on('close', e => {
    if (me !== win) return; // a promoted window closes like any extra window
    store.maximized = me.isMaximized();
    if (!me.isMaximized() && !me.isFullScreen()) store.bounds = me.getBounds();
    saveStore(true);
    // with other windows still open, the primary just closes and the next one takes over
    if (!allowClose && !SHOT_DIR && !extraWins.size) {
      e.preventDefault();
      if (closeRequested) return;
      closeRequested = true;
      sendTo(me, 'app-closing');
      setTimeout(() => finishClose(), 6000); // safety net
    }
  });
  me.on('closed', () => onShellClosed(me));
}

/** Shared by every Nexio window: window-state events and the webview/navigation lockdown. */
function hardenShell(w) {
  const state = () => { if (!w.isDestroyed()) sendTo(w, 'win-state', { maximized: w.isMaximized(), fullscreen: w.isFullScreen() }); };
  ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen'].forEach(ev => w.on(ev, state));
  // Frameless windows can lose their acrylic/mica after maximize or restore (electron#46753); set it again.
  if (IS_WIN) {
    ['maximize', 'unmaximize', 'restore', 'leave-full-screen'].forEach(ev => w.on(ev, () => {
      if (!w.isDestroyed()) applyMaterial(w, liveMaterials.get(w) || wantedMaterial(), shellBg());
    }));
  }
  w.webContents.on('did-finish-load', state); // so the maximize/restore icon is right from the start
  const ownerId = w.webContents.id;
  const releasePrivateTabs = () => {
    privateLifetime.reportTabs(ownerId, false);
    cancelPermissions(null, w);
  };
  w.webContents.once('destroyed', releasePrivateTabs);
  w.webContents.on('render-process-gone', releasePrivateTabs);
  w.webContents.on('will-attach-webview', (event, wp, params) => {
    if (!PAGE_PARTITIONS.includes(params.partition) ||
        (params.partition === PART_INCOG && privateLifetime.blocked)) return event.preventDefault();
    if (!isAllowedWebviewUrl(params.src, { allowExtension: params.partition === PART_MAIN })) return event.preventDefault();
    if (params.partition === PART_GOOGLE && (clearingGoogle || !allowedGoogleNavigation(params.src))) return event.preventDefault();
    const aiSidebar = wp.nexioAiSidebar === true;
    if (aiSidebar && (params.partition !== PART_MAIN || privateShells.has(w.webContents))) return event.preventDefault();
    delete wp.nexioAiSidebar;
    delete wp.preload;
    if (params.partition === PART_MAIN && !aiSidebar) wp.preload = path.join(__dirname, 'lib', 'password-preload.js');
    wp.nodeIntegration = false; wp.nodeIntegrationInSubFrames = false;
    wp.contextIsolation = true; wp.sandbox = true; wp.webSecurity = true;
    wp.plugins = true; // Chromium's built-in PDF viewer
  });
  w.webContents.on('will-navigate', e => e.preventDefault());
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  if (DEBUG && w !== win) w.webContents.on('console-message', e => console.log('[window2]', e.level, e.message));
}

function onShellClosed(w) {
  for (const [id, record] of downloads) {
    if (record.owner !== w) continue;
    downloads.delete(id);
    googleDownloadIds.delete(id);
  }
  if (w === win) {
    const next = [...extraWins].find(x => !x.isDestroyed());
    if (next) { extraWins.delete(next); win = next; allowClose = false; closeRequested = false; return; }
    win = null; shutdown();
  } else extraWins.delete(w);
}

/** A new Nexio window, e.g. for a tab dragged out of the tab strip. */
function createExtraWindow({ urls = [], incognito = false, x, y, width, height } = {}) {
  const b = (alive() && win.getBounds()) || { width: 1200, height: 800 };
  const w = new BrowserWindow({
    width: width || Math.max(900, Math.round(b.width * .8)), height: height || Math.max(600, Math.round(b.height * .8)),
    ...(Number.isFinite(x) && Number.isFinite(y) ? { x: Math.round(x), y: Math.round(y) } : {}),
    minWidth: 760, minHeight: 480, frame: false, show: false,
    ...windowOptions(wantedMaterial(), shellBg()), icon: ICON, title: APP_NAME,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true, contextIsolation: true, nodeIntegration: false, sandbox: true,
      spellcheck: PERF !== 'extreme', backgroundThrottling: true
    }
  });
  extraWins.add(w);
  if (incognito) privateShells.add(w.webContents);
  winInit.set(w.webContents.id, { urls: urls.filter(u => isAllowedTabUrl(u)).slice(0, 50), incognito: !!incognito });
  hardenShell(w);
  showShell(w, true);
  w.loadFile(path.join(__dirname, 'src', 'index.html')).catch(error => {
    if (w.isDestroyed() || error?.code === 'ERR_ABORTED') return;
    log('Could not load extra browser shell', error?.code || error?.name);
  });
  w.on('closed', () => onShellClosed(w));
  return w;
}

// Test harness only: memory per process, labelled with what each renderer hosts.
// privateKB is Windows' private bytes; on Linux it's Private_Clean + Private_Dirty from smaps_rollup.
function processMemory() {
  const hosts = new Map();
  for (const wc of webContents.getAllWebContents()) {
    if (wc.isDestroyed()) continue;
    const pid = wc.getOSProcessId();
    const u = wc.getURL();
    const label = isShell(wc) ? 'shell' : wc.getType() + ':' + (u.startsWith('file:') ? path.basename(u) : (URL.parse(u)?.host || u.slice(0, 40)));
    hosts.set(pid, [...(hosts.get(pid) || []), label]);
  }
  const linuxPrivate = pid => {
    try {
      const t = fs.readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8');
      return ['Private_Clean', 'Private_Dirty'].reduce((a, k) => a + +(t.match(new RegExp(k + ':\\s+(\\d+)')) || [0, 0])[1], 0);
    } catch { return 0; }
  };
  return app.getAppMetrics().map(m => ({
    pid: m.pid, type: m.type, name: m.serviceName || m.name || '',
    privateKB: process.platform === 'linux' ? linuxPrivate(m.pid) : m.memory.privateBytes || 0,
    workingSetKB: m.memory.workingSetSize,
    hosts: hosts.get(m.pid) || []
  }));
}


/* ------------------------------------------------------------------ */
/*  Ad blocking, HTTPS-only, plugins                                   */
/* ------------------------------------------------------------------ */
const adblock = createAdblock({ cacheFile: path.join(app.getPath('userData'), 'adblock-uassets.bin'), log });
const malware = createMalwareGuard({ cacheFile: path.join(app.getPath('userData'), 'malware-lists.json'), log });
let blockedCount = 0, blockedTimer = null;
const pageBlocked = new Map(); // guest webContents id -> ads blocked since its last page load
const AD_MILESTONES = [10, 25, 50, 100, 250, 500];
const TOTAL_MILESTONES = [100, 1000, 5000, 10000, 50000, 100000];
const httpAllowed = new WeakMap();
const certExceptions = createCertExceptions();
const isLocalHost = h => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(h) || /\.(local|lan|internal|test|localhost)$/.test(h);
const adblockOn = srcUrl => {
  const s = settings();
  if (s.adblock === false) return false;
  try { const h = new URL(srcUrl).hostname.replace(/^www\./, ''); return !(s.adblockAllow || []).includes(h); } catch { return true; }
};

function isGoogleLogin(u) {
  try { return ['accounts.google.com', 'accounts.youtube.com'].includes(new URL(u).hostname); } catch { return false; }
}
const isGoogleTab = wc => wc.session === session.fromPartition(PART_GOOGLE);
const cleanUA = ua => ua.replace(/\sElectron\/\S+/i, '').replace(/\s(emibroswer|EBrowser|Nexio)\/\S+/ig, '');

/* ------------------------------------------------------------------ */
/*  Password manager                                                   */
/* ------------------------------------------------------------------ */
let vault = null;
let pwSeq = 0;
const pendingSaves = new Map();
const pendingFills = new Map();
function finishPasswordPrompt(prompts, id, result = null) {
  const pending = prompts.get(id);
  if (!pending) return;
  prompts.delete(id);
  clearTimeout(pending.timer);
  pending.reply?.(result);
  sendTo(pending.owner, 'pw-cancel', id);
}
function clearPasswordPrompts(wc, nextUrl) {
  for (const [id, pending] of pendingFills) {
    if (!wc || pending.wc === wc) finishPasswordPrompt(pendingFills, id);
  }
  const next = nextUrl && URL.parse(nextUrl);
  for (const [id, pending] of pendingSaves) {
    if ((!wc || pending.wc === wc) && (next?.protocol !== 'https:' || next.origin !== pending.origin)) {
      finishPasswordPrompt(pendingSaves, id);
    }
  }
}
let clipTimer = null;
function copySecret(text) {
  clipboard.writeText(text);
  clearTimeout(clipTimer);
  clipTimer = setTimeout(() => { if (clipboard.readText() === text) clipboard.clear(); }, 30000); // auto-clear after 30 s
}
function passwordOrigin(event, expected) {
  const wc = event.sender;
  const frame = event.senderFrame;
  if (torPrivacy || proxyBlocked || typeof expected !== 'string' || !vault?.available() || vault.broken || vault.locked() ||
      settings().passwordManager === false || wc.isDestroyed() || wc.getType() !== 'webview' ||
      !frame || frame !== wc.mainFrame || wc.session !== session.fromPartition(PART_MAIN) ||
      !isShell(wc.hostWebContents) || !frame.url.startsWith('https:') || isGoogleLogin(frame.url) || isPdfUrl(frame.url)) return null;
  const origin = new URL(frame.url).origin;
  return origin === expected && frame.origin === origin ? origin : null;
}

ipcMain.handle('guest-password:choose', (event, expected, sequence, generate, singleClick) => {
  const origin = passwordOrigin(event, expected);
  if (!origin || !Number.isSafeInteger(sequence) || typeof generate !== 'boolean' ||
      typeof singleClick !== 'boolean') return null;
  const wc = event.sender;
  const owner = guestOwner(wc);
  if (!owner) return null;
  for (const [id, pending] of pendingFills) {
    if (pending.wc === wc) finishPasswordPrompt(pendingFills, id);
  }
  const saved = generate ? [] : vault.forOrigin(origin);
  if (singleClick && saved.length === 1 && settings().passwordAutoFill === true &&
      owner.isFocused() && wc.isFocused()) {
    const item = saved[0];
    try { vault.markUsed(item.id); } catch { }
    return { username: item.username, password: item.password, automatic: true };
  }
  const accounts = saved.slice(0, 30).map(item => ({ id: item.id, username: item.username }));
  if (!generate && !accounts.length) return null;
  const id = ++pwSeq;
  return new Promise(reply => {
    const timer = setTimeout(() => finishPasswordPrompt(pendingFills, id), 20000);
    pendingFills.set(id, { wc, owner, origin, frame: event.senderFrame, sequence, accounts, generate, reply, timer });
    sendTo(owner, 'pw-fill', { id, wcId: wc.id, origin, accounts, generate });
  });
});

ipcMain.on('guest-password:cancel-choose', (event, sequence) => {
  for (const [id, pending] of pendingFills) {
    if (pending.wc === event.sender && pending.frame === event.senderFrame && pending.sequence === sequence) {
      finishPasswordPrompt(pendingFills, id);
    }
  }
});

ipcMain.on('guest-password:save', (event, expected, username, password) => {
  const origin = passwordOrigin(event, expected);
  if (!origin || typeof username !== 'string' || username.length > 300 ||
      typeof password !== 'string' || password.length < 1 || password.length > 1024 ||
      vault.isNever(origin) || vault.same(origin, username, password)) return;
  const wc = event.sender;
  const owner = guestOwner(wc);
  if (!owner) return;
  for (const [id, pending] of pendingSaves) {
    if (pending.wc !== wc) continue;
    if (pending.origin === origin && pending.username === username && pending.password === password) return;
    finishPasswordPrompt(pendingSaves, id);
  }
  const id = ++pwSeq;
  const timer = setTimeout(() => finishPasswordPrompt(pendingSaves, id), 60000);
  pendingSaves.set(id, { wc, origin, username, password, owner, timer });
  sendTo(owner, 'pw-save', { id, wcId: wc.id, origin, username, update: vault.exists(origin, username) });
});

function pluginOn(p) { const m = settings().plugins || {}; return p.id in m ? !!m[p.id] : !!p.defaultOn; }

async function injectIntoPage(wc) {
  if (wc.isDestroyed() || isGoogleTab(wc)) return;
  const url = wc.getURL();
  if (!/^https?:/i.test(url) || isGoogleLogin(url) || isPdfUrl(url)) return;
  const s = settings();
  let css = settingsCss(s);
  const scripts = [];
  for (const p of PLUGINS) {
    if (!pluginOn(p) || !p.match(url)) continue;
    if (p.css) css += p.css(url, s) || '';
    if (p.js) scripts.push(p.js(url, s));
  }
  if (adblockOn(url)) {
    const c = adblock.cosmetics(url);
    if (c) css += c.styles; // element-hiding only; the list's scriptlets target a different JS world and can break pages
  }
  try { if (css) await wc.insertCSS(css, { cssOrigin: 'user' }); } catch { }
  for (const code of scripts) { try { await wc.executeJavaScriptInIsolatedWorld(1999, [{ code }]); } catch { } }
}

const pendingWorldInstalls = new WeakMap();
let hostingClientId = null;

function releaseEaglerHost(id, code) {
  if (hostingClientId !== id || !eaglerLan) return;
  const presence = eaglerLan.status().presence;
  if (code && presence.joinCode !== code) return;
  hostingClientId = null;
  if (presence.status === 'hosting') eaglerLan.setPresence({ status: 'online' });
}
// Relay the next joined Shared World lives on (from a friend's NEXIO-MC1 invite).
let pendingJoinRelay = '';

function isEaglerClientPage(url) {
  if (!url || !eaglerLan) return false;
  const st = eaglerLan.status();
  if (!st.installed || !st.enabled) return false;
  const targets = [st.localClientFile, st.clientUrl, ...(st.clientMirrors || [])].filter(Boolean);
  if (eaglerProfiles) {
    const ps = eaglerProfiles.getState();
    for (const v of Object.values(ps.versions || {})) {
      if (v.defaultUrl) targets.push(v.defaultUrl);
      if (Array.isArray(v.mirrors)) targets.push(...v.mirrors);
    }
    for (const custom of Object.values(ps.customUrls || {})) if (custom) targets.push(custom);
  }
  return isEaglerPlayUrl(url, targets);
}

function eaglerTargetFrames(wc) {
  if (!wc || wc.isDestroyed() || !wc.mainFrame) return { gameHostFrames: [], otherFrames: [], all: [] };
  const seen = new Set();
  const gameHostFrames = [];
  const otherFrames = [];
  const all = [wc.mainFrame, ...(Array.isArray(wc.mainFrame.framesInSubtree) ? wc.mainFrame.framesInSubtree : [])];
  for (const frame of all) {
    if (!frame || seen.has(frame) || frame.detached) continue;
    seen.add(frame);
    if (isEaglerGameHostUrl(frame.url)) gameHostFrames.push(frame);
    else if (frame === wc.mainFrame || isEaglerClientPage(frame.url)) otherFrames.push(frame);
  }
  return { gameHostFrames, otherFrames, all: [...gameHostFrames, ...otherFrames] };
}

async function syncEaglerPlayerProfile(wc) {
  if (!wc || wc.isDestroyed() || !eaglerLan) return;
  const playerName = currentGamingUsername();
  const script = buildPlayerProfileScript(playerName);
  if (!script) return;
  const { all } = eaglerTargetFrames(wc);
  for (const frame of all) {
    if (wc.isDestroyed() || frame.detached) continue;
    try { await frame.executeJavaScript(script, false); } catch { }
  }
}

async function installWorldIntoWebContents(wc, opts = {}) {
  if (!wc || wc.isDestroyed()) return { ok: false, error: 'Eaglercraft tab closed' };
  const url = wc.getURL();
  const fallbackVersion = eaglerProfiles?.getState?.()?.selectedVersion || DEFAULT_VERSION;
  const version = normalizeVersionId(opts.version, '') || detectEaglerVersionFromUrl(url, fallbackVersion);
  // World Type is always the single source of truth — never let skyblock-pack silently hijack Survival/Flat worlds.
  const explicitType = typeof opts.worldType === 'string' && opts.worldType.trim() ? opts.worldType.trim() : (opts.skyblock === true ? 'skyblock' : 'default');
  const resolvedType = explicitType;
  const cleanName = typeof opts.worldName === 'string' ? opts.worldName.trim() : '';
  if (!cleanName) return { ok: false, error: 'World name is required' };
  const rawPlayers = opts.players ?? opts.playerCount;
  const worldOpts = {
    version,
    worldName: cleanName,
    gamemode: opts.gamemode || 'survival',
    difficulty: opts.difficulty || 'normal',
    worldType: resolvedType,
    allowCheats: Boolean(opts.allowCheats),
    keepInventory: Boolean(opts.keepInventory),
    seed: opts.seed || '',
    playerName: currentGamingUsername(),
    ...(Number.isFinite(Number(rawPlayers)) && Number(rawPlayers) > 0 ? { players: Math.floor(Number(rawPlayers)), playerCount: Math.floor(Number(rawPlayers)) } : {}),
    ...(Number.isFinite(Number(opts.maxPlayers)) && Number(opts.maxPlayers) > 0 ? { maxPlayers: Math.floor(Number(opts.maxPlayers)) } : {}),
    ...(typeof opts.mapId === 'string' && opts.mapId.trim() ? { mapId: opts.mapId.trim() } : {}),
    ...(typeof opts.mapName === 'string' && opts.mapName.trim() ? { mapName: opts.mapName.trim() } : {})
  };
  // On eaglercraft.com wrapper pages, IndexedDB MUST be written inside support.eaglercraft.net/game-host.
  // If that iframe isn't mounted yet, queue pendingWorldInstall instead of writing to the wrong origin!
  const { gameHostFrames, otherFrames } = eaglerTargetFrames(wc);
  const isComWrapper = /^https?:\/\/(?:www\.)?eaglercraft\.com\//i.test(url);
  if (isComWrapper && !gameHostFrames.length) {
    pendingWorldInstalls.set(wc.hostWebContents, { ...worldOpts, overwrite: Boolean(opts.overwrite) });
    return { ok: true, pending: true, worldName: worldOpts.worldName, worldType: resolvedType };
  }
  const mapsCacheDir = path.join(app.getPath('userData'), 'eaglercraft', 'maps');
  let bundle;
  if (resolvedType === 'skyblock') bundle = await prepareSkyBlockWorld(mapsCacheDir, worldOpts);
  else if (resolvedType === 'oneblock') bundle = generateOneBlockWorld(worldOpts);
  else if (resolvedType === 'pvp-arena') bundle = generatePvpArenaWorld(worldOpts);
  else if (resolvedType === 'bridge-pvp' || resolvedType === 'bridge-duos') bundle = generateBridgePvpWorld(worldOpts);
  else bundle = generateConfiguredWorld(worldOpts);
  const script = buildIndexedDbInstallScript(bundle, { overwrite: Boolean(opts.overwrite) });
  const preferred = gameHostFrames.length ? gameHostFrames : otherFrames;
  let lastResult = { ok: false, error: 'No Eaglercraft frame available' };
  for (const frame of preferred) {
    if (wc.isDestroyed() || frame.detached) continue;
    try {
      const res = await frame.executeJavaScript(script, false);
      if (res && res.ok) return {
        ...res,
        version: bundle.version,
        source: bundle.source,
        chunkCount: bundle.chunkCount || 0,
        worldType: bundle.worldType || resolvedType,
        ...(bundle.players !== undefined ? { players: bundle.players } : {}),
        ...(bundle.maxPlayers !== undefined ? { maxPlayers: bundle.maxPlayers } : {}),
        ...(bundle.mode !== undefined ? { mode: bundle.mode } : {}),
        ...(bundle.balanced !== undefined ? { balanced: bundle.balanced } : {}),
        ...(bundle.teamSizes !== undefined ? { teamSizes: bundle.teamSizes } : {}),
        ...(bundle.teams !== undefined ? { teams: bundle.teams } : {}),
        ...(bundle.spectatorSpawn !== undefined ? { spectatorSpawn: bundle.spectatorSpawn } : {}),
        ...(bundle.automated !== undefined ? { automated: bundle.automated } : {}),
        ...(bundle.coopSpawns !== undefined ? { coopSpawns: bundle.coopSpawns } : {})
      };
      if (res) lastResult = res;
    } catch (err) {
      lastResult = { ok: false, error: err?.message || String(err) };
    }
  }
  return lastResult;
}

const EAGLER_BRIDGE_PREFIX = '[nexio-eagler-bridge] ';
const EAGLER_CLIENT_BRIDGE_CODE = `(() => {
  if (window.__nexioEaglerBridge) return;
  window.__nexioEaglerBridge = true;
  const emit = payload => { try { console.info(${JSON.stringify(EAGLER_BRIDGE_PREFIX)} + JSON.stringify(payload)); } catch {} };
  window.addEventListener('gameScreenChanged', ev => {
    const screen = String(ev?.detail?.screen || ev?.detail || '').slice(0, 80);
    if (screen) emit({ type: 'screen', screen });
  });
  let lastCode = '';
  // Eaglercraft draws its GUI on a canvas, so the Open-to-LAN code never shows up
  // in the DOM. Watch the Shared World relay WebSocket instead: the host sends a
  // handshake (packet 0x00, type 1 = server) and the relay answers with the code.
  const toBytes = data => {
    try {
      if (data instanceof ArrayBuffer) return new Uint8Array(data);
      if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    } catch {}
    return null;
  };
  const isCodeChar = c => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 45 || c === 95;
  const readCodeAt = (b, o) => {
    const len = b[o];
    if (len < 3 || len > 24 || o + 1 + len > b.length) return '';
    let s = '';
    for (let i = 0; i < len; i++) {
      const c = b[o + 1 + i];
      if (!isCodeChar(c)) return '';
      s += String.fromCharCode(c);
    }
    return s;
  };
  const parseRelayCode = b => {
    if (!b || b.length < 4 || b[0] !== 0) return '';
    const strict = readCodeAt(b, 3);
    if (strict) return strict;
    for (let o = 1; o < Math.min(10, b.length); o++) {
      const len = b[o];
      if (o + 1 + len === b.length) {
        const s = readCodeAt(b, o);
        if (s) return s;
      }
    }
    return '';
  };
  const emitCode = (code, relayUrl, source) => {
    if (!code || code === lastCode) return;
    lastCode = code;
    emit({ type: 'join-code', code, relayUrl: String(relayUrl || '').slice(0, 256), source });
  };
  try {
    const seen = new WeakSet();
    const origSend = WebSocket.prototype.send;
    WebSocket.prototype.send = function (data) {
      try {
        if (!seen.has(this)) {
          seen.add(this);
          const b = toBytes(data);
          if (b && b.length >= 4 && b[0] === 0 && b[1] === 1) {
            const sock = this;
            let tries = 0;
            const onMsg = ev => {
              if (++tries > 3) { sock.removeEventListener('message', onMsg); return; }
              const handle = bytes => {
                const code = parseRelayCode(bytes);
                if (code) {
                  sock.removeEventListener('message', onMsg);
                  emitCode(code, sock.url, 'relay');
                  sock.addEventListener('close', () => {
                    if (lastCode !== code) return;
                    lastCode = '';
                    emit({ type: 'relay-closed', code });
                  }, { once: true });
                }
              };
              const d = ev && ev.data;
              if (typeof Blob !== 'undefined' && d instanceof Blob) d.arrayBuffer().then(x => handle(new Uint8Array(x))).catch(() => {});
              else handle(toBytes(d));
            };
            sock.addEventListener('message', onMsg);
          }
        }
      } catch {}
      return origSend.apply(this, arguments);
    };
  } catch {}
  const scanForJoinCode = () => {
    try {
      const text = (document.body?.innerText || '').slice(0, 4000);
      const m = text.match(/(?:join code|invite code|shared world code)[:# ]*([a-z0-9]{5})/i);
      if (m && m[1]) emitCode(m[1].toLowerCase(), '', 'dom');
    } catch {}
  };
  setInterval(scanForJoinCode, 2500);
})();`;

const eaglerInjectBusy = new WeakSet();
const eaglerInjectAgain = new WeakSet();
async function injectEaglerMods(wc) {
  if (!eaglerMods || wc.isDestroyed() || wc.session !== session.fromPartition(PART_MAIN)) return;
  const url = wc.getURL();
  if (!isEaglerClientPage(url)) return;
  if (eaglerInjectBusy.has(wc)) {
    eaglerInjectAgain.add(wc);
    return;
  }
  eaglerInjectBusy.add(wc);
  try {
    await syncEaglerPlayerProfile(wc);
    const { gameHostFrames, otherFrames } = eaglerTargetFrames(wc);
    const isComWrapper = /^https?:\/\/(?:www\.)?eaglercraft\.com\//i.test(url);
    // On eaglercraft.com, wait until support.eaglercraft.net/game-host frame is mounted before installing world & mods
    if (isComWrapper && !gameHostFrames.length) return;
    const targetFrames = gameHostFrames.length ? gameHostFrames : otherFrames;

    // Inject the relay bridge first so the Open-to-LAN handshake is never missed.
    for (const frame of targetFrames) {
      if (wc.isDestroyed() || frame.detached) continue;
      try { await frame.executeJavaScript(EAGLER_CLIENT_BRIDGE_CODE, false); } catch { }
    }
    if (pendingJoinRelay) {
      const relayScript = buildRelayListScript(pendingJoinRelay);
      for (const frame of targetFrames) {
        if (!relayScript || wc.isDestroyed() || frame.detached) continue;
        try { await frame.executeJavaScript(relayScript, false); } catch { }
      }
    }

    const version = detectEaglerVersionFromUrl(url, eaglerProfiles?.getState()?.selectedVersion || DEFAULT_VERSION);
    // Older installed scripts can still create badges while providing hotkeys or mod metadata.
    const hideBadges = `(() => {
      if (window.__nexioEaglerBadgesHidden) return;
      const style = new CSSStyleSheet();
      style.replaceSync('#__nexio_toggle_sprint__, #__nexio_modrinth_hud__ { display: none !important }');
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, style];
      window.__nexioEaglerBadgesHidden = true;
    })();`;
    for (const frame of targetFrames) {
      if (wc.isDestroyed() || frame.detached) continue;
      try { await frame.executeJavaScript(hideBadges, false); } catch { }
    }
    const scripts = eaglerMods.enabledScripts(version);
    const shell = wc.hostWebContents;
    const installOpts = pendingWorldInstalls.get(shell);
    const installVer = installOpts?.version ? normalizeVersionId(installOpts.version, installOpts.version) : '';
    const activeVer = version ? normalizeVersionId(version, version) : '';
    if (installOpts && (!installVer || installVer === activeVer)) {
      pendingWorldInstalls.delete(shell);
      let result;
      try { result = await installWorldIntoWebContents(wc, installOpts); }
      catch (err) { result = { ok: false, error: err.message }; }
      if (!shell.isDestroyed() && !result.pending) {
        shell.send('eagler:client-event', { type: 'world-install', worldName: installOpts.worldName, result });
      }
    }
    for (const mod of scripts) {
      if (wc.isDestroyed()) return;
      for (const frame of targetFrames) {
        if (wc.isDestroyed() || frame.detached) continue;
        // A mod waiting for its client API must not hold up the world or other scripts.
        const reportFailure = error => {
          if (!error || !shell || shell.isDestroyed() || wc.isDestroyed() || frame.detached) return;
          shell.send('eagler:client-event', {
            type: 'mod-error', id: mod.id, version, error: String(error).slice(0, 180)
          });
        };
        frame.executeJavaScript(mod.code, false).then(reportFailure, err => reportFailure(err.message));
      }
    }
  } finally {
    eaglerInjectBusy.delete(wc);
    if (eaglerInjectAgain.delete(wc)) void injectEaglerMods(wc);
  }
}

/* ------------------------------------------------------------------ */
/*  Sessions                                                           */
/* ------------------------------------------------------------------ */
const PERM_LABEL = {
  media: 'use your camera and microphone', geolocation: 'know your location', notifications: 'show notifications',
  midi: 'use MIDI devices', midiSysex: 'use MIDI devices', 'clipboard-read': 'read your clipboard', openExternal: 'open an app on your PC',
  hid: 'use HID devices', serial: 'use serial ports', usb: 'use USB devices', 'idle-detection': 'know when you are idle',
  'display-capture': 'share your screen', 'storage-access': 'use cookies on other sites', 'top-level-storage-access': 'use cookies on other sites',
  'speaker-selection': 'choose an audio output device'
};
// sensible defaults so sites stop nagging: things nobody wants are blocked silently
const PERM_DEFAULTS = { media: 'ask', geolocation: 'block', notifications: 'block', 'clipboard-read': 'ask', midi: 'block', midiSysex: 'block', openExternal: 'ask', 'display-capture': 'ask', 'storage-access': 'block', 'top-level-storage-access': 'block', other: 'ask' };
const SAFE_PERMS = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock']);
const DEVICE_PERMS = new Set(['hid', 'usb', 'serial', 'bluetooth', 'window-management', 'keyboardLock', 'keyboard-lock']);
const TOR_BLOCKED_PERMS = new Set(['geolocation', 'media', 'display-capture', 'speaker-selection',
  'local-fonts', 'idle-detection', 'clipboard-read', 'storage-access', 'top-level-storage-access']);
let permSeq = 0;
const pendingPerms = new Map();
function permissionDocument(wc, details, permission) {
  if (!wc || wc.isDestroyed() || wc.getType() !== 'webview' ||
      details?.isMainFrame !== true || wc.isLoadingMainFrame()) return null;
  const owner = shellWins().find(w => w.webContents === wc.hostWebContents);
  const frame = wc.mainFrame;
  const origin = siteOrigin(details.requestingUrl);
  if (!owner || !origin || !frame || frame.origin !== origin) return null;
  // Chromium reports only the initiating origin on some external protocol requests.
  const originOnly = permission === 'openExternal' && details.requestingUrl === origin + '/';
  if (frame.url !== details.requestingUrl && !originOnly) return null;
  if (details.securityOrigin !== undefined && siteOrigin(details.securityOrigin) !== origin) return null;
  return { wc, owner, frame, url: frame.url, origin };
}

function finishPermission(id, allow, canceled = false) {
  const request = pendingPerms.get(id);
  if (!request) return;
  pendingPerms.delete(id);
  clearTimeout(request.timer);
  if (canceled) sendTo(request.owner, 'perm-cancel', id);
  request.callback(allow);
}

function cancelPermissions(wc, owner) {
  for (const [id, request] of pendingPerms) {
    if (request.wc === wc || request.owner === owner) finishPermission(id, false, true);
  }
}

const permPolicy = p => {
  const pol = settings().permissions || {};
  const related = p === 'top-level-storage-access' ? pol['storage-access'] : undefined;
  return pol[p] || related || PERM_DEFAULTS[p] || pol.other || PERM_DEFAULTS.other;
};

const slopLastReaction = new WeakMap();
const consentSeen = new Set(); // host|answer pairs slop already reacted to this run
// every blocked ad gets the quick shield; a page that racks up 10, 25, 50... and the
// all-time totals get slop to say something
function slopAdBlocked(wc, src) {
  const owner = ownerOf(wc);
  const n = (pageBlocked.get(wc.id) || 0) + 1;
  pageBlocked.set(wc.id, n);
  if (TOTAL_MILESTONES.includes(blockedCount)) return slopReact(owner, 'ads-total', { count: blockedCount }, true);
  if (AD_MILESTONES.includes(n)) return slopReact(owner, 'ads-page', { count: n, host: (URL.parse(wc.getURL() || src) || {}).hostname || '' }, true);
  slopReact(owner, 'ads');
}
const isCookiePermission = perm => perm === 'storage-access' || perm === 'top-level-storage-access';
// detail goes along to the renderer (a host, a count, a file name). Milestones and threats skip the throttle.
function slopReact(w, reaction, detail = null, always = false) {
  if (settings().slop !== true || !w || w.isDestroyed() || !isShell(w.webContents)) return;
  const last = slopLastReaction.get(w) || {};
  const now = Date.now();
  if (!always && now - (last[reaction] || 0) < (reaction === 'vault' ? 1000 : 5000)) return;
  last[reaction] = now;
  slopLastReaction.set(w, last);
  sendTo(w, 'slop:reaction', reaction, detail);
}
// a page hit the malware/phishing lists: tell the window (for the warning page) and slop
function reportThreat(wc, kind, url, resourceType) {
  const owner = ownerOf(wc);
  const host = (URL.parse(url) || {}).hostname || '';
  const page = resourceType === 'mainFrame' || resourceType === 'subFrame';
  if (resourceType === 'mainFrame' && owner && !owner.isDestroyed()) sendTo(owner, 'threat', { wcId: wc?.id, url, host, kind });
  slopReact(owner, page ? kind : 'threat-part', { host, kind }, true);
}

function setupSession(ses, { privateSession = false, google = false } = {}) {
  const incognito = privateSession && !google;
  if (!google) ses.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'lib', 'gesture-preload.js') });
  // slop reacts to your answer on a cookie banner (the consent platform's own cookie), not to every cookie
  if (!privateSession) ses.cookies.on('changed', (_event, { domain, name, value }, cause, removed) => {
    if (settings().slop !== true || removed || cause !== 'inserted' || !domain) return;
    const answer = consentVerdict(name, value);
    if (!answer) return;
    const wc = webContents.getFocusedWebContents();
    if (!wc || wc.getType() !== 'webview' || wc.session !== ses) return;
    const host = URL.parse(wc.getURL())?.hostname;
    if (!host || !domainMatches(host, domain.replace(/^\./, ''))) return;
    const key = `${host}|${answer}`;
    if (consentSeen.has(key)) return; // banners rewrite their cookie on every page
    consentSeen.add(key);
    slopReact(ownerOf(wc), 'cookies-' + answer, { host }, true);
  });
  ses.setUserAgent(cleanUA(ses.getUserAgent()));
  try { ses.setSpellCheckerEnabled(PERF !== 'extreme'); } catch { }

  ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (d, cb) => {
    if (proxyBlocked || (google && clearingGoogle) || (incognito && privateLifetime.blocked)) return cb({ cancel: true });
    if (d.resourceType === 'ping' && (torPrivacy || settings().blockTrackingPings !== false)) return cb({ cancel: true });
    if (google && (d.resourceType === 'mainFrame' || d.resourceType === 'subFrame') &&
        d.url.startsWith('http:') && !allowedGoogleNavigation(d.url)) {
      const target = new URL(d.url);
      target.protocol = 'https:';
      return cb({ redirectURL: target.href });
    }
    if ((d.resourceType === 'mainFrame' || d.resourceType === 'subFrame') && settings().httpsOnly !== false && d.url.startsWith('http://')) {
      try {
        const u = new URL(d.url);
        const exception = d.resourceType === 'mainFrame' && d.webContents && httpAllowed.get(d.webContents);
        if (!isLocalHost(u.hostname) && !(exception?.origin === u.origin && Date.now() < exception.expires)) {
          u.protocol = 'https:';
          return cb({ redirectURL: u.href });
        }
      } catch { }
    }
    // known malware and phishing hosts: whole pages too, not just page parts
    if (settings().malwareBlock !== false) {
      const threat = malware.check(d.url);
      if (threat) {
        log(`blocked ${threat} host ${(URL.parse(d.url) || {}).hostname} (${d.resourceType})`);
        if (d.webContents?.hostWebContents) {
          if (privateSession) { if (d.resourceType === 'mainFrame') sendTo(ownerOf(d.webContents), 'threat', { wcId: d.webContents.id, url: d.url, host: (URL.parse(d.url) || {}).hostname, kind: threat }); }
          else reportThreat(d.webContents, threat, d.url, d.resourceType);
        }
        return cb({ cancel: true });
      }
    }
    if (d.resourceType === 'mainFrame' && d.webContentsId) pageBlocked.delete(d.webContentsId);
    const src = (d.frame && d.frame.url) || d.referrer || '';
    if (d.resourceType !== 'mainFrame' && adblockOn(src || d.url)) {
      const r = adblock.check(d);
      if (r) {
        blockedCount++;
        if (!privateSession && settings().slop === true && d.webContents?.hostWebContents) slopAdBlocked(d.webContents, src);
        if (!blockedTimer) blockedTimer = setTimeout(() => { blockedTimer = null; send('adblock', blockedCount); }, 500);
        return cb(r);
      }
    }
    cb({});
  });

  ses.webRequest.onBeforeSendHeaders((d, cb) => {
    const h = d.requestHeaders;
    for (const name of Object.keys(h)) {
      if (torPrivacy && isDetailedUAHint(name)) {
        delete h[name];
        continue;
      }
      if (name.toLowerCase() !== 'referer') continue;
      const referrer = trimReferrer(h[name], d.url, torPrivacy);
      if (referrer) h[name] = referrer;
      else delete h[name];
    }
    if (settings().dnt !== false) { h.DNT = '1'; h['Sec-GPC'] = '1'; }
    cb({ requestHeaders: h });
  });

  ses.on('will-download', (event, item, owner) => {
    if (proxyBlocked || (google && clearingGoogle) || (incognito && privateLifetime.blocked)) return event.preventDefault();
    const threat = settings().malwareBlock !== false && (malware.check(item.getURL()) || malware.check(item.getURLChain?.()[0] || ''));
    if (threat) {
      event.preventDefault();
      if (!privateSession) slopReact(ownerOf(owner), 'threat-download', { name: item.getFilename(), kind: threat }, true);
      return;
    }
    if (incognito) {
      privateLifetime.startDownload();
      item.once('done', () => privateLifetime.finishDownload());
    }
    if (google) {
      googleDownloads.add(item);
      item.once('done', () => googleDownloads.delete(item));
    }
    onDownload(item, privateSession, owner, google);
  });

  function permissionDecision(permission, document, names) {
    if (SAFE_PERMS.has(permission)) return true;
    if (DEVICE_PERMS.has(permission) ||
        (torPrivacy && TOR_BLOCKED_PERMS.has(permission)) ||
        (permission === 'openExternal' && (proxyEnabled || proxyBlocked)) ||
        (google && permission === 'clipboard-read')) return false;

    // Storage Access also runs in embedded frames. Only the global cookie policy applies there.
    if (!document && !isCookiePermission(permission)) return false;
    const rules = !privateSession && document ? store.perms : undefined;
    const decision = savedPermissionDecision(rules, document ? document.origin + '|' : '', names, permPolicy(permission));
    return !document && decision === null ? false : decision;
  }

  ses.setPermissionRequestHandler((wc, permission, cb, details) => {
    if ((google && (clearingGoogle || permission === 'openExternal')) ||
        (incognito && privateLifetime.blocked)) return cb(false);
    const document = permissionDocument(wc, details, permission);
    const names = permission === 'media' ? mediaPermissionNames(details?.mediaTypes) : [permission];
    const allowed = permissionDecision(permission, document, names);
    if (allowed !== null) {
      if (!allowed && !privateSession && isCookiePermission(permission)) slopReact(ownerOf(wc), 'treat');
      return cb(allowed);
    }
    const id = ++permSeq;
    const timer = setTimeout(() => finishPermission(id, false, true), 60000);
    timer.unref();
    pendingPerms.set(id, { ...document, callback: cb, names, permission, privateSession, timer });
    sendTo(document.owner, 'perm-request', {
      id, origin: document.origin, permission, label: PERM_LABEL[permission] || permission.replace(/-/g, ' '),
      media: details.mediaTypes || [], external: details.externalURL || null, wcId: wc.id,
      canRemember: !privateSession && !isOneTimePermission(permission)
    });
  });
  ses.setPermissionCheckHandler((wc, permission, origin, details) => {
    if ((google && (clearingGoogle || permission === 'openExternal')) ||
        (incognito && privateLifetime.blocked)) return false;
    const document = permissionDocument(wc, details);
    const requester = document?.origin === siteOrigin(origin) ? document : null;
    const names = permission === 'media' ? mediaPermissionNames([details?.mediaType]) : [permission];
    return permissionDecision(permission, requester, names) === true;
  });
}

/* ------------------------------------------------------------------ */
/*  Downloads                                                          */
/* ------------------------------------------------------------------ */
const downloads = new Map();
// Imported history cannot authorize opening a file.
const downloadPathFile = () => path.join(app.getPath('userData'), 'completed-downloads.json');
const completedDownloadPaths = new Set();
try {
  const paths = readJson(downloadPathFile());
  if (Array.isArray(paths)) for (const file of paths.slice(-2000)) {
    if (typeof file === 'string' && path.isAbsolute(file)) completedDownloadPaths.add(file);
  }
} catch { }
function rememberDownloadPath(file) {
  completedDownloadPaths.delete(file);
  completedDownloadPaths.add(file);
  if (completedDownloadPaths.size > 2000) completedDownloadPaths.delete(completedDownloadPaths.values().next().value);
  try { writeAtomic(downloadPathFile(), JSON.stringify([...completedDownloadPaths])); } catch (err) {
    log('could not record completed download:', err.code || err.name);
  }
}
const RISKY = /\.(exe|msi|msp|bat|cmd|com|scr|ps1|vbs|vbe|js|jse|wsf|wsh|jar|hta|lnk|url|reg|dll|cpl|appimage|desktop|sh|run|deb|rpm)$/i;
const MAC_INSTALLER = /\.(app|pkg|mpkg|dmg|command)$/i;
function uniquePath(p) {
  if (!fs.existsSync(p)) return p;
  const ext = path.extname(p), base = p.slice(0, p.length - ext.length);
  for (let i = 1; i < 10000; i++) { const c = `${base} (${i})${ext}`; if (!fs.existsSync(c)) return c; }
  return p;
}
function onDownload(item, privateSession, wc, googleSession = false) {
  const id = crypto.randomUUID();
  const owner = privateSession ? guestOwner(wc) : null;
  if (privateSession && !owner) { item.cancel(); return; }
  const record = { owner, source: wc, item, data: null };
  const report = data => {
    if (downloads.get(id) !== record || (googleSession && clearedGoogleDownloads.has(item))) return;
    record.data = data;
    if (!privateSession && (data.done || !Array.isArray(store.downloads) || !store.downloads.some(d => d?.id === id))) {
      const history = Array.isArray(store.downloads) ? store.downloads : [];
      const previous = history.findIndex(d => d?.id === id);
      if (previous < 0) history.unshift(data);
      else history[previous] = data;
      store.downloads = history.slice(0, 300);
      saveStore();
    }
    if (privateSession) sendTo(owner, 'download', data);
    else send('download', data);
  };
  downloads.set(id, record);
  if (googleSession) googleDownloadIds.add(id);
  if (!settings().askDownload) item.setSavePath(uniquePath(path.join(app.getPath('downloads'), item.getFilename())));
  const started = Date.now();
  const info = state => ({
    id, state, started, privateSession, googleSession, risky: RISKY.test(item.getFilename()),
    name: path.basename(item.getSavePath() || item.getFilename()),
    url: item.getURL(), path: item.getSavePath(),
    received: item.getReceivedBytes(), total: item.getTotalBytes(), paused: item.isPaused()
  });
  report(info('progressing'));
  item.on('updated', (_ev, st) => report(info(st === 'interrupted' ? 'interrupted' : 'progressing')));
  item.once('done', (_ev, st) => {
    if (!privateSession && st === 'completed' && path.isAbsolute(item.getSavePath())) rememberDownloadPath(item.getSavePath());
    report({ ...info(st), done: true });
    record.item = null;
    if (!privateSession) downloads.delete(id);
  });
}

/* ------------------------------------------------------------------ */
/*  Browser proxy                                                       */
/* ------------------------------------------------------------------ */
let torProc = null, torPorts = null, torRoute = null, torStatus = null, torConfig = '';
let torStopped = Promise.resolve();
let torShuttingDown = false;
const cancelledProxy = () => ({ error: 'Connection cancelled. Web requests are blocked.' });

function reportTor(status) {
  torStatus = status;
  send('tor', status);
}

function bundledTor() {
  const exe = IS_WIN ? 'tor.exe' : 'tor';
  const c = [
    path.join(process.resourcesPath || '', 'tor', exe), path.join(process.resourcesPath || '', 'tor', 'tor', exe),
    path.join(__dirname, 'tor', exe), path.join(__dirname, 'tor', 'tor', exe)
  ];
  if (IS_LINUX) c.push('/usr/bin/tor', '/usr/local/bin/tor', '/usr/sbin/tor'); // use the system Tor package on Linux
  if (IS_MAC) c.push('/opt/homebrew/bin/tor', '/usr/local/bin/tor');
  return c.find(p => { try { return fs.statSync(p, { throwIfNoEntry: false })?.isFile(); } catch { return false; } });
}
function lyrebird() {
  const exe = IS_WIN ? 'lyrebird.exe' : 'lyrebird';
  const candidates = [
    path.join(process.resourcesPath || __dirname, 'tor', 'pluggable_transports', exe),
    path.join(__dirname, 'tor', 'pluggable_transports', exe)
  ];
  if (IS_LINUX) candidates.push('/usr/bin/lyrebird', '/usr/local/bin/lyrebird');
  if (IS_MAC) candidates.push('/opt/homebrew/bin/lyrebird', '/usr/local/bin/lyrebird');
  return candidates.find(file => fs.existsSync(file));
}

async function startTor(mode, bridges, signal) {
  if (torShuttingDown || signal.aborted) return cancelledProxy();
  let attempts;
  try { attempts = torAttempts(mode, bridges, store.torLastRoute); }
  catch (error) { return { error: error.message + ' Web requests are blocked.' }; }
  const config = JSON.stringify([mode, bridges]);
  if (torProc && torPorts && !torProc.killed && torProc.exitCode === null
    && torProc.signalCode === null && config === torConfig) {
    return { ports: torPorts, child: torProc, route: torRoute };
  }
  await stopTor();
  if (torShuttingDown || signal.aborted) return cancelledProxy();
  torConfig = config;
  const exe = bundledTor();
  if (!exe) {
    return { error: IS_LINUX || IS_MAC ? 'Install Tor with your package manager and try again. Web requests are blocked.' :
      'The Nexio Tor client is missing. Reinstall Nexio or configure a custom proxy. Web requests are blocked.' };
  }

  const transport = lyrebird();
  const failures = [];
  for (const attempt of attempts) {
    if (attempt.bridges && !transport) {
      failures.push('Bridge transports require Lyrebird.');
      break;
    }
    const fallbackReason = failures.at(-1);
    reportTor({ route: attempt.label, progress: 0, text: 'Starting Tor…', fallbackReason });
    const hasNext = !!transport && attempt !== attempts.at(-1);
    const result = await launchTor(exe, attempt.bridges ? transport : null, attempt, fallbackReason, signal, hasNext)
      .catch(() => ({ failure: 'could not start' }));
    if (torShuttingDown || signal.aborted) return cancelledProxy();
    if (result.ports) return result;
    failures.push(`${attempt.label} ${result.failure}.`);
  }
  return { error: failures.join(' ') + ' Web requests are blocked.' };
}

async function launchTor(exe, transport, attempt, fallbackReason, signal, hasNext) {
  const route = attempt.label;
  const dataDir = path.join(app.getPath('userData'), 'tor-data',
    ...(transport ? [attempt.key] : []));
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const controlDir = fs.mkdtempSync(path.join(dataDir, 'control-'));
  const config = path.join(controlDir, 'torrc');
  const bridgeConfig = attempt.bridges?.map(bridge => 'Bridge ' + bridge + '\n').join('') || '';
  fs.writeFileSync(config, bridgeConfig, { mode: 0o600 });
  const portFile = path.join(controlDir, 'port');
  const cookieFile = path.join(controlDir, 'cookie');
  const args = ['-f', config, 'DataDirectory', dataDir,
    'ControlPort', 'auto', 'ControlPortWriteToFile', portFile,
    'CookieAuthentication', '1', 'CookieAuthFile', cookieFile,
    'Log', 'notice stdout', 'ClientOnly', '1', 'SafeSocks', '1'];
  const listenerCount = PAGE_PARTITIONS.length + 1;
  for (let i = 0; i < listenerCount; i++) {
    args.push('SocksPort', `auto IsolateDestAddr SessionGroup=${i + 1}`);
  }
  if (transport) {
    args.push('UseBridges', '1', 'ClientTransportPlugin', `${attempt.id} exec ./${path.basename(transport)}`);
  }
  const geo = path.join(path.dirname(exe), '..', 'data');
  if (fs.existsSync(path.join(geo, 'geoip'))) {
    args.push('GeoIPFile', path.join(geo, 'geoip'), 'GeoIPv6File', path.join(geo, 'geoip6'));
  }

  const child = spawn(exe, args, {
    windowsHide: true, cwd: path.dirname(transport || exe), stdio: ['ignore', 'pipe', 'ignore']
  });
  const cancel = () => child.kill();
  signal.addEventListener('abort', cancel, { once: true });
  torProc = child;
  child.once('close', () => {
    try { fs.rmSync(controlDir, { recursive: true, force: true }); } catch { }
  });
  torStopped = new Promise(resolve => child.once('close', resolve));
  return new Promise(resolve => {
    const output = readline.createInterface({ input: child.stdout });
    let checking = false, settled = false, timedOut = false, failure = 'stopped before connecting';
    const finish = result => {
      if (settled) return;
      settled = true;
      clearInterval(timer);
      clearInterval(poll);
      signal.removeEventListener('abort', cancel);
      output.close();
      child.stdout.resume();
      resolve(result);
    };
    child.once('error', () => { failure = 'could not start'; });
    child.once('exit', () => {
      if (torProc === child && torPorts) {
        proxyBlocked = true;
        const error = `${route} stopped. Web requests are blocked.`;
        reportTor({ route, progress: 0, error });
        void invalidateProxyConnections().catch(() => {});
      }
    });
    child.once('close', () => {
      if (torProc === child) {
        torProc = null;
        torPorts = null;
        torRoute = null;
      }
      finish({ failure });
    });
    const started = Date.now();
    let highest = 0;
    const timer = setInterval(() => {
      if (timedOut || signal.aborted || torProc !== child) return;
      const { remaining, hint } = bootstrapBudget(attempt, hasNext, highest, Date.now() - started);
      if (remaining > 0) {
        if (hint) reportTor({ route, progress: highest, text: hint, fallbackReason });
        return;
      }
      timedOut = true;
      failure = 'timed out at ' + Math.min(highest, 99) + '%';
      output.close();
      child.kill('SIGKILL');
    }, 1000);
    const verify = async () => {
      if (checking || settled || timedOut || signal.aborted || torProc !== child ||
          child.exitCode !== null || child.signalCode !== null) return;
      checking = true;
      try {
        const status = await readTorStatus(portFile, cookieFile);
        if (settled || timedOut || signal.aborted || torProc !== child ||
            child.exitCode !== null || child.signalCode !== null) return;
        highest = Math.max(highest, status.progress);
        if (status.progress !== 100 || status.socksPorts.length !== listenerCount) return;
        torPorts = status.socksPorts;
        torRoute = route;
        reportTor({ route, progress: 100, text: 'Connected', fallbackReason });
        finish({ ports: torPorts, child, route, key: attempt.key });
      } catch {
        // The control socket and cookie can appear before they are ready.
      } finally {
        checking = false;
      }
    };
    const poll = setInterval(verify, 2500);
    output.on('line', line => {
      if (torProc !== child || child.exitCode !== null || child.signalCode !== null) return;
      // stdout supplies progress text. Only the authenticated controller can mark it ready.
      const bootstrap = /Bootstrapped (\d+)%.*?: (.*)$/.exec(line);
      if (!bootstrap) return;
      const progress = Number(bootstrap[1]);
      if (progress > 100 || progress < highest) return;
      highest = progress;
      reportTor({ route, progress: Math.min(progress, 99), text: progress < 100 ? bootstrap[2] : 'Verifying Tor…', fallbackReason });
      if (progress === 100) void verify();
    });
  });
}

function stopTor() {
  const child = torProc;
  torProc = null;
  torPorts = null;
  torRoute = null;
  torStatus = null;
  child?.kill();
  return torStopped;
}

const proxySessions = () => [...PAGE_PARTITIONS.map(p => session.fromPartition(p)), session.defaultSession];
const invalidateProxyConnections = () => Promise.all(proxySessions().map(s => s.closeAllConnections()));
let customProxyEndpoint = null;
let customProxyCredentials = null;
let customProxyCredentialRequest;

function configureProxy(cfg) {
  proxyWork?.abort();
  const work = new AbortController();
  proxyWork = work;
  proxyEnabled = !!cfg?.enabled;
  torPrivacy = proxyEnabled && cfg.mode === 'tor';
  proxyBlocked = true;
  const previousEndpoint = customProxyEndpoint;
  customProxyEndpoint = null;
  customProxyCredentials = null;
  customProxyCredentialRequest = null;
  errorReporting.refreshPreference();
  eaglerLan?.refreshNetwork();
  if (torPrivacy) {
    certExceptions.clear();
    clearPasswordPrompts();
    for (const [id, request] of pendingPerms) {
      if (TOR_BLOCKED_PERMS.has(request.permission)) finishPermission(id, false, true);
    }
  }
  const next = proxyQueue.then(async () => {
    try {
      await invalidateProxyConnections();
      if (previousEndpoint) await Promise.all(proxySessions().map(s => s.clearAuthCache()));
      return work.signal.aborted ? cancelledProxy() : await applyProxy(cfg, work.signal);
    }
    catch { return { error: 'Could not apply proxy settings. Web requests are blocked.' }; }
  });
  proxyQueue = next;
  next.then(result => {
    if (next !== proxyQueue) return;
    proxyWork = null;
    proxyBlocked = !!result.error || (!!result.torRoute && (!torProc || torProc.exitCode !== null || torProc.signalCode !== null));
    if (!proxyBlocked) initProtection();
    errorReporting.refreshPreference();
    eaglerLan?.refreshNetwork();
  });
  return next;
}

function initProtection(previous) {
  const current = settings();
  const fetchList = timeout => {
    if (proxyBlocked) return undefined;
    return (url, init = {}) => {
      const ses = torPrivacy ? session.defaultSession : session.fromPartition(PART_MAIN);
      return ses.fetch(url, { ...init, credentials: 'omit', signal: init.signal || AbortSignal.timeout(timeout) });
    };
  };
  if (current.malwareBlock !== false && (!previous || previous.malwareBlock === false)) {
    void malware.init(fetchList(15000));
  }
  if (current.adblock !== false && (!previous || previous.adblock === false)) {
    void adblock.init(fetchList(10000));
  }
}

async function applyProxy(cfg, signal) {
  const sessions = proxySessions();
  if (cfg && cfg.enabled) {
    // Close connections using the old route before starting Tor.
    const closed = await Promise.allSettled(sessions.map(s => s.closeAllConnections()));
    if (closed.some(result => result.status === 'rejected')) {
      return { error: 'Could not close existing connections. New web requests are blocked.' };
    }
    if (cfg.mode === 'tor') {
      const r = await startTor(cfg.torConnection, cfg.torBridges, signal);
      if (r.error) return { error: r.error };
      for (const [index, ses] of sessions.entries()) {
        if (signal.aborted) break;
        const torEndpoint = proxyEndpoint('socks5', '127.0.0.1', r.ports[index]);
        await setFixedProxy([ses], torEndpoint);
      }
      if (signal.aborted) {
        await stopTor();
        return cancelledProxy();
      }
      if (torProc !== r.child || r.child.exitCode !== null || r.child.signalCode !== null) {
        return { error: 'Tor stopped. Web requests are blocked.' };
      }
      if (r.key && store.torLastRoute !== r.key) {
        store.torLastRoute = r.key;
        saveStore();
      }
      return { ok: true, torRoute: r.route, torFallbackReason: torStatus?.fallbackReason };
    }
    await stopTor();
    if (!cfg.host || !cfg.port) return { error: 'Enter a proxy host and port first.' };
    const type = cfg.type ?? 'http';
    const endpoint = proxyEndpoint(type, cfg.host, cfg.port);
    if (!endpoint) return { error: 'That proxy protocol or address does not look right.' };
    const bypass = typeof cfg.bypass === 'string' ? cfg.bypass.trim() : '';
    await setFixedProxy(sessions, endpoint, bypass);
    if (signal.aborted) return cancelledProxy();
    if (type === 'http' || type === 'https') customProxyEndpoint = endpoint;
    return { ok: true, rules: endpoint.rules };
  }
  await stopTor();
  for (const s of sessions) {
    await s.setProxy({ mode: 'direct' });
    await s.closeAllConnections();
  }
  return { ok: true, rules: 'direct' };
}

app.on('login', (event, wc, details, challenge, reply) => {
  if (proxyBlocked || !customProxyCredentials || details.firstAuthAttempt === false ||
      !matchesProxyChallenge(customProxyEndpoint, challenge)) return;
  if (wc && (wc.isDestroyed() || !proxySessions().includes(wc.session))) return;
  event.preventDefault();
  reply(customProxyCredentials.username, customProxyCredentials.password);
});

app.on('certificate-error', (event, wc, url, error, certificate, callback) => {
  event.preventDefault();
  if (!wc || wc.isDestroyed()) return callback(false);
  const privateSession = wc.session === session.fromPartition(PART_INCOG);
  const google = isGoogleTab(wc);
  const mainSession = wc.session === session.fromPartition(PART_MAIN);
  const canBypass = mainSession && canBypassCertificate({ privateSession, google, tor: torPrivacy }) && !proxyBlocked;
  const fingerprint = certificate?.fingerprint || '';
  if (canBypass && certExceptions.isAllowed(url, fingerprint, error)) {
    return callback(true);
  }
  callback(false);
  if (wc.getType() === 'webview') {
    const owner = guestOwner(wc);
    const host = (URL.parse(url) || {}).hostname || '';
    sendTo(owner, 'cert-error', {
      wcId: wc.id, url, host, error: String(error || 'ERR_CERT_INVALID'),
      issuer: certificate?.issuerName || '', subject: certificate?.subjectName || '',
      validExpiry: certificate?.validExpiry || 0, fingerprint, canBypass
    });
    if (!privateSession && !google) slopReact(owner, 'cert', { host });
  }
});

app.on('select-client-certificate', (event, _wc, _url, _certificateList, callback) => {
  event.preventDefault();
  callback();
});

/* ------------------------------------------------------------------ */
/*  Page webviews                                                      */
/* ------------------------------------------------------------------ */
function openTab(url, opts = {}, wc = null) { sendTo(wc ? guestOwner(wc) : win, 'open-tab', { url, ...opts }); }
function isPdfUrl(url) {
  try { return /\.pdf$/i.test(new URL(url).pathname); } catch { return false; }
}
const GESTURE_STROKES = new Set(['L', 'R', 'U', 'D', 'UD', 'DU', 'DR', 'DL', 'UR', 'UL', 'RL']);
function gestureOwner(event) {
  const wc = event.sender;
  if (wc.isDestroyed() || wc.getType() !== 'webview' || !event.senderFrame ||
      event.senderFrame !== wc.mainFrame || settings().gestures === false ||
      isGoogleTab(wc) || isPdfUrl(wc.getURL())) return null;
  return shellWins().find(w => w.webContents === wc.hostWebContents) ?? null;
}
const gesturePresses = new WeakMap();
function clearGesturePress(wc) {
  const press = gesturePresses.get(wc);
  if (press) clearTimeout(press.timer);
  gesturePresses.delete(wc);
  return press;
}

ipcMain.on('guest-gesture:begin', event => {
  const owner = gestureOwner(event);
  event.returnValue = !!owner;
  if (!owner) return;
  const wc = event.sender;
  clearGesturePress(wc);
  const timer = setTimeout(() => clearGesturePress(wc), 15_000);
  timer.unref();
  gesturePresses.set(wc, { frame: event.senderFrame, timer });
});

ipcMain.on('guest-gesture:end', (event, stroke) => {
  const wc = event.sender;
  const press = gesturePresses.get(wc);
  if (!press || press.frame !== event.senderFrame) return;
  clearGesturePress(wc);
  const owner = gestureOwner(event);
  if (!owner) return;
  if (GESTURE_STROKES.has(stroke)) sendTo(owner, 'guest-gesture', { id: wc.id, stroke });
  else press.showMenu?.();
});

ipcMain.on('guest-gesture:cancel', event => {
  if (gesturePresses.get(event.sender)?.frame === event.senderFrame) clearGesturePress(event.sender);
});

app.on('web-contents-created', (_e, wc) => {
  const type = wc.getType();
  if (app.isReady() && wc.session === session.fromPartition(PART_INCOG)) privateLifetime.trackPage(wc);
  if (app.isReady() && isGoogleTab(wc)) {
    const protect = event => {
      if (clearingGoogle || !allowedGoogleNavigation(event.url, event.isMainFrame === false)) event.preventDefault();
    };
    wc.on('will-frame-navigate', protect);
    wc.on('will-redirect', protect);
    if (type !== 'webview') wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  }
  if (type !== 'webview') return;
  const checkPasswordNavigation = event => {
    if (event.isMainFrame && !event.isSameDocument) clearPasswordPrompts(wc, event.url);
  };
  wc.on('did-start-navigation', checkPasswordNavigation);
  wc.on('will-redirect', checkPasswordNavigation);
  wc.on('render-process-gone', () => clearPasswordPrompts(wc));
  wc.once('destroyed', () => clearPasswordPrompts(wc));
  const incog = () => wc.session === session.fromPartition(PART_INCOG);
  wc.on('did-create-window', child => {
    const owner = guestOwner(wc);
    if (owner) popupOwners.set(child.webContents, owner.webContents);
  });
  wc.setWindowOpenHandler(({ url, disposition, frameName, postBody }) => {
    if (!/^(https?|about|blob|data):/i.test(url)) return { action: 'deny' };
    if (isGoogleTab(wc) && (clearingGoogle || !allowedGoogleNavigation(url))) return { action: 'deny' };
    // Sign-in SDKs can open a blank window and navigate it after receiving the WindowProxy.
    // Keep Chromium's opener and request intact instead of replaying the URL in a new tab.
    const opensNamedWindow = frameName && !frameName.startsWith('_');
    const needsNativeWindow = (disposition === 'default' || disposition === 'foreground-tab') &&
      (url === 'about:blank' || (url.startsWith('https:') && (opensNamedWindow || postBody || isGoogleLogin(url))));
    if (disposition === 'new-window' || needsNativeWindow) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 560, height: 720, autoHideMenuBar: true, backgroundColor: '#111114', icon: ICON,
          webPreferences: { session: wc.session, contextIsolation: true, nodeIntegration: false, sandbox: true, plugins: true }
        }
      };
    }
    openTab(url, { background: disposition === 'background-tab', incognito: incog(), google: isGoogleTab(wc) }, wc);
    return { action: 'deny' };
  });
  // themed right-click menu: hand the details to the shell, which draws it
  wc.on('context-menu', (_ev, p) => {
    if (wc.isDestroyed()) return;
    const menu = {
      wcId: wc.id, x: p.x, y: p.y, linkURL: p.linkURL, linkText: p.linkText, srcURL: p.srcURL, mediaType: p.mediaType,
      isEditable: p.isEditable, editFlags: p.editFlags, selectionText: p.selectionText, misspelledWord: p.misspelledWord,
      suggestions: (p.dictionarySuggestions || []).slice(0, 4), pageURL: wc.getURL(), incognito: incog(), google: isGoogleTab(wc),
      canBack: wc.navigationHistory.canGoBack(), canFwd: wc.navigationHistory.canGoForward()
    };
    const show = () => sendTo(ownerOf(wc), 'ctx', menu);
    const press = gesturePresses.get(wc);
    // Linux can request the menu before mouse-up.
    if (press && p.menuSourceType === 'mouse') press.showMenu = show;
    else show();
  });
  wc.on('blur', () => clearGesturePress(wc));
  wc.on('did-start-navigation', details => {
    if (!details.isMainFrame) return;
    clearGesturePress(wc);
    cancelPermissions(wc);
  });
  wc.on('did-navigate-in-page', details => {
    if (details.isMainFrame) cancelPermissions(wc);
  });
  const clientId = wc.id;
  wc.on('destroyed', () => releaseEaglerHost(clientId));
  wc.on('render-process-gone', () => releaseEaglerHost(clientId));
  wc.on('did-start-navigation', details => {
    if (details.isMainFrame && !details.isSameDocument) releaseEaglerHost(clientId);
  });
  wc.on('destroyed', () => cancelPermissions(wc));
  wc.on('render-process-gone', () => cancelPermissions(wc));
  wc.on('will-prevent-unload', event => {
    const owner = guestOwner(wc);
    if (!owner || owner.isDestroyed()) return event.preventDefault();
    const choice = dialog.showMessageBoxSync(owner, {
      type: 'question',
      buttons: ['Leave', 'Stay'],
      defaultId: 1,
      cancelId: 1,
      title: 'Leave site?',
      message: 'Leave site?',
      detail: 'Changes you made may not be saved.'
    });
    if (choice === 0) event.preventDefault();
  });
  wc.on('dom-ready', () => {
    injectIntoPage(wc);
    if (isEaglerClientPage(wc.getURL())) sendTo(guestOwner(wc), 'eagler:client-event', { type: 'client-ready' });
    void injectEaglerMods(wc);
  });
  wc.on('did-frame-finish-load', () => { void injectEaglerMods(wc); });
  wc.on('console-message', (ev) => {
    const msg = typeof ev?.message === 'string' ? ev.message : '';
    if (!msg.startsWith(EAGLER_BRIDGE_PREFIX) || wc.isDestroyed() || !isEaglerClientPage(wc.getURL())) return;
    try {
      const data = JSON.parse(msg.slice(EAGLER_BRIDGE_PREFIX.length));
      const owner = guestOwner(wc);
      if (owner && !owner.isDestroyed() && !privateShells.has(owner.webContents)) {
        if (data.type === 'relay-closed') releaseEaglerHost(wc.id, data.code);
        if (data.type === 'join-code' || data.type === 'screen') {
          sendTo(owner, 'eagler:client-event', { ...data, wcId: wc.id });
        }
      }
    } catch { }
  });
  // Ctrl + mouse wheel zoom
  wc.on('zoom-changed', (_ev, dir) => sendTo(guestOwner(wc), 'zoom-wheel', { wcId: wc.id, dir }));
  wc.on('before-input-event', (ev, input) => {
    if (input.type !== 'keyDown') return;
    const c = comboFromInput(input);
    const owner = guestOwner(wc);
    if (owner && (SHORTCUTS.has(c) || /^ctrl\+[1-9]$/.test(c))) { ev.preventDefault(); sendTo(owner, 'shortcut', c); }
  });
});

const intentionalRendererStops = new WeakSet();
app.on('render-process-gone', (_event, wc, details) => {
  if (intentionalRendererStops.delete(wc) || !reportEndpoint || wc.isDestroyed()) return;
  const reason = details.reason;
  if (alive() && wc === win.webContents && !browserShellLoaded && isCrashReason(reason)) {
    errorReporting.record('startup-failure', 'shell-unavailable');
  } else if (isShell(wc) && !privateShells.has(wc)) {
    errorReporting.record('shell-crash', reason);
  } else if (wc.getType() === 'webview' && wc.session === session.fromPartition(PART_MAIN)) {
    errorReporting.record('renderer-crash', reason);
  }
});
app.on('child-process-gone', (_event, { type, reason }) => {
  if (type === 'GPU') errorReporting.record('graphics-failure', reason);
  if (type === 'Utility') errorReporting.record('utility-failure', reason);
});

/* ------------------------------------------------------------------ */
/*  IPC — only the Nexio window itself may talk to the main process    */
/* ------------------------------------------------------------------ */
const trusted = e => isShell(e.sender) && e.senderFrame === e.sender.mainFrame && e.senderFrame.url === SHELL_URL;
const dialogOwner = e => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w && !w.isDestroyed()) return w;
  return alive() ? win : null;
};
const handle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!trusted(e)) throw new Error('blocked'); return fn(e, ...a); });

handle('google:open', (e, action) => {
  const url = GOOGLE_PAGES.get(action);
  if (!url || clearingGoogle) return false;
  e.sender.send('open-tab', { url, google: true });
  return true;
});

async function clearGoogleSession() {
  clearingGoogle = true;
  try {
    const google = session.fromPartition(PART_GOOGLE);
    const pages = webContents.getAllWebContents().filter(wc => !wc.isDestroyed() && wc.session === google);
    for (const id of googleDownloadIds) downloads.delete(id);
    googleDownloadIds.clear();
    for (const item of googleDownloads) {
      clearedGoogleDownloads.add(item);
      item.cancel();
    }
    for (const [id, pending] of pendingPerms) if (isGoogleTab(pending.wc)) finishPermission(id, false, true);
    await Promise.all(pages.map(wc => {
      if (wc.isDestroyed()) return;
      return new Promise(resolve => {
        wc.once('destroyed', resolve);
        wc.close({ waitForBeforeUnload: false });
      });
    }));
    send('google:cleared');
    await google.closeAllConnections();
    await google.clearData();
    await google.clearAuthCache();
    await google.cookies.flushStore();
  } finally {
    clearingGoogle = false;
  }
}

handle('google:clear', async e => {
  if (googleClearPending) return { error: 'Google session clearing is already in progress.' };
  const window = shellWins().find(w => w.webContents === e.sender);
  if (!window) return null;
  googleClearPending = true;
  try {
    const { response } = await dialog.showMessageBox(window, {
      type: 'warning',
      buttons: ['Cancel', 'Clear Google session'],
      defaultId: 0,
      cancelId: 0,
      message: 'Clear the Google session on this device?',
      detail: 'Nexio will close its Google tabs and popups, cancel their downloads, and remove that session’s cookies and site data.'
    });
    if (response !== 1 || window.isDestroyed()) return null;
    await clearGoogleSession();
    return { ok: true };
  } catch {
    return { error: 'Nexio could not finish clearing the Google session.' };
  } finally {
    googleClearPending = false;
  }
});
const on = (ch, fn) => ipcMain.on(ch, (e, ...a) => { if (trusted(e)) fn(e, ...a); });
on('private:tabs', (e, open) => {
  if (typeof open === 'boolean') privateLifetime.reportTabs(e.sender.id, open);
});
handle('private:ready', () => privateLifetime.ready());

const STORE_KEYS = new Set(['settings', 'bookmarks', 'history', 'session', 'favs', 'pinned']);

// password manager IPC (the vault itself stays in this process)
function pwGuard() {
  if (!vault?.available() || vault.broken) throw new Error('Secure password storage is unavailable');
  if (vault.locked()) throw new Error('Unlock the password vault first');
}
handle('pw:status', () => vault ? { available: vault.available(), hasPin: vault.hasPin(), locked: vault.locked(), count: vault.available() && !vault.broken && !vault.locked() ? vault.list().length : 0, broken: vault.broken } : { available: false });
handle('pw:list', () => { pwGuard(); return vault.list(); });
handle('pw:reveal', (_e, id) => { pwGuard(); const it = vault.get(id); return it ? it.password : null; });
handle('pw:copy', (_e, id, what) => { pwGuard(); const it = vault.get(id); if (!it) return false; copySecret(what === 'user' ? it.username : it.password); return true; });
handle('pw:add', (_e, origin, username, password) => {
  pwGuard();
  if (typeof origin !== 'string' || origin.length > 2048 || !/^https?:\/\//.test(origin) ||
      typeof username !== 'string' || username.length > 300 ||
      typeof password !== 'string' || !password || password.length > 1024) {
    throw new Error('Enter a website and a password');
  }
  return vault.upsert(origin, username, password);
});
handle('pw:edit', (_e, id, fields) => { pwGuard(); return vault.edit(id, fields || {}); });
handle('pw:remove', (_e, id) => { pwGuard(); vault.remove(id); return true; });
handle('pw:unlock', (_e, pin) => vault.unlock(pin));
handle('pw:lock', () => { vault.lock(); clearPasswordPrompts(); return true; });
handle('pw:set-pin', (_e, pin) => {
  pwGuard();
  try {
    const ok = vault.setPin(pin);
    clearPasswordPrompts();
    return { ok };
  } catch (e) { return { error: e.message }; }
});
handle('pw:generate', (_e, len, sym) => vault.generate(Math.max(8, Math.min(64, len | 0 || 18)), sym !== false));
handle('pw:copy-text', (_e, text) => {
  if (typeof text !== 'string' || text.length > 8192) return false;
  copySecret(text);
  return true;
});
handle('pw:never', () => { pwGuard(); return vault.neverList(); });
handle('pw:never-remove', (_e, o) => { pwGuard(); vault.removeNever(o); return true; });
handle('pw:import', async e => {
  pwGuard();
  const owner = dialogOwner(e);
  if (!owner) return null;
  const r = await dialog.showOpenDialog(owner, { title: 'Import passwords (CSV from Chrome, Edge, Firefox…)', properties: ['openFile'], filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  pwGuard();
  try { return { count: vault.importCsv(fs.readFileSync(r.filePaths[0], 'utf8')) }; } catch (err) { return { error: err.message }; }
});
handle('pw:export', async e => {
  pwGuard();
  const window = shellWins().find(w => w.webContents === e.sender);
  if (!window) return false;
  const { response } = await dialog.showMessageBox(window, {
    type: 'warning',
    buttons: ['Cancel', 'Export unencrypted CSV'],
    defaultId: 0, cancelId: 0,
    message: 'Export passwords as an unencrypted file?',
    detail: 'Anyone who can open this CSV can read the saved usernames and passwords.'
  });
  if (response !== 1 || window.isDestroyed()) return false;
  pwGuard();
  const r = await dialog.showSaveDialog(window, { defaultPath: 'nexio-passwords.csv', filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (r.canceled || !r.filePath) return false;
  pwGuard();
  try {
    fs.writeFileSync(r.filePath, vault.exportCsv(), { mode: 0o600 });
    return true;
  } catch (err) {
    log('Could not export passwords', err?.code || err?.name);
    return false;
  }
});
handle('pw:answer-fill', (e, id, account) => {
  const pending = pendingFills.get(id);
  if (!pending || pending.owner.isDestroyed() || pending.owner.webContents !== e.sender) return false;
  let result = null;
  try {
    if (account !== false && passwordOrigin({ sender: pending.wc, senderFrame: pending.frame }, pending.origin)) {
      if (pending.generate && account === null) result = { password: vault.generate(18, true) };
      if (pending.accounts.some(item => item.id === account)) {
        const item = vault.get(account);
        if (item?.origin === pending.origin) {
          result = { username: item.username, password: item.password };
          try { vault.markUsed(account); } catch { }
        }
      }
    }
  } catch { }
  finishPasswordPrompt(pendingFills, id, result);
  return !!result;
});
handle('pw:answer', (e, id, action) => {
  const pending = pendingSaves.get(id);
  if (!pending || pending.owner.isDestroyed() || pending.owner.webContents !== e.sender) return false;
  finishPasswordPrompt(pendingSaves, id);
  try {
    if (!passwordOrigin({ sender: pending.wc, senderFrame: pending.wc.mainFrame }, pending.origin)) return false;
    if (action === 'save') vault.upsert(pending.origin, pending.username, pending.password);
    else if (action === 'never') vault.addNever(pending.origin);
    return true;
  } catch {
    return false;
  }
});

// reader mode, QR codes, default browser, links/files Nexio was opened with
const { READER } = require('./lib/reader');
handle('page:reader', async (e, wcId) => {
  const wc = ownedGuest(e.sender, wcId);
  if (!wc) return 'none';
  try { const r = await wc.executeJavaScriptInIsolatedWorld(1999, [{ code: READER }]); return r; } catch { return 'none'; }
});
handle('page:qr', async (_e, text) => {
  if (typeof text !== 'string' || text.length > 2000) return null;
  return require('qrcode').toDataURL(text, { margin: 1, width: 280, errorCorrectionLevel: 'M', color: { dark: '#0b0b0c', light: '#ffffff' } });
});
handle('app:default', () => ({ isDefault: app.isDefaultProtocolClient('https'), platform: process.platform }));
handle('shell:open-external', async (_e, url) => {
  if (proxyEnabled || proxyBlocked || !isAllowedExternalUrl(url)) return false;
  try { await shell.openExternal(url); return true; } catch { return false; }
});
handle('page:open-in-default-browser', async (e, wcId, expectedUrl) => {
  const wc = ownedGuest(e.sender, wcId);
  if (!wc || wc.getURL() !== expectedUrl || wc.session === session.fromPartition(PART_INCOG)) return 'unavailable';
  const target = URL.parse(expectedUrl);
  if (!target || target.protocol !== 'https:' || target.username || target.password) return 'unavailable';
  if (proxyEnabled || proxyBlocked) return 'proxy';
  if (app.isDefaultProtocolClient('https')) return 'default';
  try {
    await shell.openExternal(target.href);
    return 'opened';
  } catch {
    return 'unavailable';
  }
});
handle('app:make-default', async () => {
  if (IS_WIN) {
    if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_FILE) {
      app.setAsDefaultProtocolClient('http');
      app.setAsDefaultProtocolClient('https');
    }
    return shell.openExternal('ms-settings:defaultapps');
  }
  if (IS_LINUX) {
    const success = await new Promise(resolve => {
      const child = spawn('xdg-settings', ['set', 'default-web-browser', 'nexio.desktop'], { stdio: 'ignore' });
      child.once('error', () => resolve(false));
      child.once('exit', code => resolve(code === 0));
    });
    if (!success) errorReporting.record('desktop-integration-failure', 'default-browser-registration');
    return success;
  }
  if (IS_MAC) {
    try { return await shell.openExternal('x-apple.systempreferences:com.apple.Desktop-Settings.extension'); }
    catch (error) {
      errorReporting.record('desktop-integration-failure', 'default-browser-registration');
      throw error;
    }
  }
  return true;
});
let pendingOpen = urlsFromArgv(process.argv.slice(app.isPackaged ? 1 : 2));
handle('app:take-open', () => { const l = pendingOpen; pendingOpen = []; return l; });
handle('file:open-pdfs', async e => {
  const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Open PDF files',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'PDF documents', extensions: ['pdf'] }]
  });
  return result.canceled ? [] : result.filePaths
    .filter(file => path.extname(file).toLowerCase() === '.pdf')
    .map(file => pathToFileURL(file).href);
});

const SUGGEST = {
  google: q => `https://suggestqueries.google.com/complete/search?client=firefox&q=${q}`,
  youtube: q => `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${q}`,
  bing: q => `https://api.bing.com/osjson.aspx?query=${q}`,
  brave: q => `https://search.brave.com/api/suggest?q=${q}`,
  duckduckgo: q => `https://duckduckgo.com/ac/?type=list&q=${q}`,
  ecosia: q => `https://ac.ecosia.org/autocomplete?type=list&q=${q}`
};
handle('net:suggest', async (_e, q, incognito) => {
  const { searchEngine = 'google', searchSuggest } = settings();
  if (incognito || torPrivacy || proxyBlocked || searchSuggest !== true || !Object.hasOwn(SUGGEST, searchEngine)) return [];
  if (typeof q !== 'string' || !q.trim() || q.length > 200) return [];
  const mk = SUGGEST[searchEngine];
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 1500);
  try {
    const r = await session.fromPartition(PART_MAIN).fetch(mk(encodeURIComponent(q.trim())), { signal: ctl.signal, cache: 'no-store', credentials: 'omit' });
    const text = await r.text();
    if (text.length > 256 * 1024) return [];
    const j = JSON.parse(text);
    return (Array.isArray(j) && Array.isArray(j[1]) ? j[1] : []).filter(x => typeof x === 'string').slice(0, 6);
  } catch { return []; } finally { clearTimeout(t); }
});

handle('store:get', () => {
  const { perms, googleAccount, extensions, bounds, maximized, siteGraph, notebook, ...rest } = store;
  return rest;
});

const { readNotebook, editNotebook } = require('./lib/notebook');
const { highlightNote } = require('./lib/note-highlight');
const privateShells = new WeakSet();
let liveNotebook;
function notebookState() {
  if (!liveNotebook || store.notebook !== liveNotebook) store.notebook = liveNotebook = readNotebook(store.notebook);
  return liveNotebook;
}
handle('notebook:list', e => privateShells.has(e.sender) ? null : notebookState());
handle('notebook:highlight', (_e, language, text) => highlightNote(language, text));
handle('notebook:edit', (e, action, change) => {
  if (!profileWritable || privateShells.has(e.sender)) return { error: 'The notepad is unavailable here.' };
  const result = editNotebook(notebookState(), action, change);
  if (result.ok) saveStore();
  return result;
});

const { newGraph, newContext, recordVisit, recordSplit, graphView, editGraph } = require('./lib/site-graph');
let graphContexts = new WeakMap();
let graphChangeTimer;
const graphState = () => store.siteGraph ||= newGraph();
const announceGraphChange = () => {
  if (graphChangeTimer) return;
  graphChangeTimer = setTimeout(() => { graphChangeTimer = null; send('site-graph:changed'); }, 450);
  graphChangeTimer.unref();
};
on('site-graph:visit', (e, id, mode) => {
  if (!profileWritable || privateShells.has(e.sender) || (mode !== 'active' && mode !== 'open')) return;
  const graph = graphState();
  if (!graph.learning) return;
  if (id === null && mode === 'active') {
    graphContexts.delete(e.sender);
    return;
  }
  const wc = ownedGuest(e.sender, id);
  if (!wc || wc.session !== session.fromPartition(PART_MAIN)) return;
  let context = graphContexts.get(e.sender);
  if (!context) { context = newContext(); graphContexts.set(e.sender, context); }
  if (recordVisit(graph, context, wc.getURL(), wc.getTitle(), mode, Date.now(), wc.id)) {
    saveStore();
    announceGraphChange();
  }
});
on('site-graph:split', (e, first, second) => {
  if (!profileWritable || privateShells.has(e.sender) || first === second) return;
  const graph = graphState();
  if (!graph.learning) return;
  const a = ownedGuest(e.sender, first), b = ownedGuest(e.sender, second);
  const regular = session.fromPartition(PART_MAIN);
  if (!a || !b || a.session !== regular || b.session !== regular || a.isLoadingMainFrame() || b.isLoadingMainFrame()) return;
  if (recordSplit(graph, { url: a.getURL(), title: a.getTitle() }, { url: b.getURL(), title: b.getTitle() })) {
    saveStore();
    announceGraphChange();
  }
});
// Options are clamped in viewOptions(); bookmarks feed the bookmark graph tabs
// and the "same folder" signal.
handle('site-graph:view', (_e, boardId, options) => graphView(graphState(), typeof boardId === 'string' ? boardId.slice(0, 64) : '', Date.now(), options, store.bookmarks, store.settings));
handle('site-graph:edit', (_e, boardId, action, option, options) => {
  if (!profileWritable || typeof boardId !== 'string' || boardId.length > 64 || typeof action !== 'string') return null;
  const graph = graphState();
  const next = editGraph(graph, boardId, action, option);
  if (next === null) return null;
  if (action === 'learning' || action === 'clear') graphContexts = new WeakMap();
  saveStore();
  announceGraphChange();
  return graphView(graph, next, Date.now(), options, store.bookmarks, store.settings);
});
on('store:set', (e, key, value) => {
  if (!profileWritable || !STORE_KEYS.has(key)) return;
  if (key === 'settings' && (!value || typeof value !== 'object' || Array.isArray(value))) return;
  if ((key === 'session' || key === 'pinned') && !(alive() && e.sender === win.webContents)) return; // the primary window owns these
  const previousSettings = key === 'settings' ? settings() : null;
  store[key] = value; saveStore();
  if (previousSettings) initProtection(previousSettings);
  if (key === 'bookmarks') announceGraphChange();
  if (previousSettings && ['workspaces', 'readingList'].some(source =>
    JSON.stringify(previousSettings[source]) !== JSON.stringify(value[source]))) announceGraphChange();
  if (key === 'settings' && value?.passwordManager === false) clearPasswordPrompts();
  if (key !== 'session' && key !== 'pinned') for (const w of shellWins()) if (w.webContents !== e.sender) sendTo(w, 'store-sync', { key, value });
});

// tab tear-off: open pages in a brand new window (at the mouse, when dragged out)
handle('win:new', (_e, opts = {}) => { createExtraWindow({ urls: Array.isArray(opts.urls) ? opts.urls : [], incognito: !!opts.incognito, x: opts.x, y: opts.y }); return true; });
handle('win:init', e => { const d = winInit.get(e.sender.id) || null; winInit.delete(e.sender.id); return { secondary: !(alive() && e.sender === win.webContents), ...(d || {}) }; });
handle('win:list', e => shellWins().filter(w => w.webContents !== e.sender).map(w => ({ id: w.webContents.id, title: w.getTitle(), bounds: w.getBounds() })));
// drop a dragged tab onto another Nexio window
handle('win:send-tab', (_e, targetId, url, incognito) => { const w = shellWins().find(x => x.webContents.id === targetId); if (!w || !isAllowedTabUrl(url)) return false; sendTo(w, 'open-tab', { url, incognito: !!incognito }); w.focus(); return true; });
handle('win:cursor', () => { const p = screen.getCursorScreenPoint(); return { x: p.x, y: p.y }; });

on('win', (e, a, fade) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w && w !== win) {
    if (a === 'min') w.minimize();
    else if (a === 'max') w.isMaximized() ? w.unmaximize() : w.maximize();
    else if (a === 'close' || a === 'close-now') w.close();
    else if (a === 'fullscreen') { w.__fsPrev = null; w.setFullScreen(!w.isFullScreen()); }
    else if (a === 'html-fs-on') { if (w.__fsPrev == null) w.__fsPrev = w.isFullScreen(); w.setFullScreen(true); }
    else if (a === 'html-fs-off') { if (w.__fsPrev === false) w.setFullScreen(false); w.__fsPrev = null; }
    else if (a === 'devtools') w.webContents.openDevTools({ mode: 'detach' });
    return;
  }
  if (!alive()) return;
  if (a === 'min') win.minimize();
  else if (a === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
  else if (a === 'close') win.close();
  else if (a === 'close-now') finishClose(fade === true);
  else if (a === 'fullscreen') { htmlFsPrev = null; win.setFullScreen(!win.isFullScreen()); }
  // a video (or any page) asked for full screen: make the whole window full screen, then restore
  else if (a === 'html-fs-on') { if (htmlFsPrev === null) htmlFsPrev = win.isFullScreen(); win.setFullScreen(true); }
  else if (a === 'html-fs-off') { if (htmlFsPrev === false) win.setFullScreen(false); htmlFsPrev = null; }
  else if (a === 'devtools') win.webContents.openDevTools({ mode: 'detach' });
  else if (a === 'relaunch') { app.relaunch(); allowClose = true; win.close(); }
});

handle('proxy:set', (_e, cfg) => configureProxy(cfg));
handle('proxy:auth-endpoint', () => proxyBlocked ? null : customProxyEndpoint?.rules ?? null);
handle('proxy:credentials', async (_e, expectedRules, username, password) => {
  if (proxyBlocked || !customProxyEndpoint || customProxyEndpoint.rules !== expectedRules) {
    return { error: 'The configured proxy changed. Open the proxy settings and try again.' };
  }
  if (typeof username !== 'string' || typeof password !== 'string' || !username ||
      username.length > 512 || password.length > 4096 || /[\r\n\0]/.test(username + password)) {
    return { error: 'Enter valid proxy credentials.' };
  }
  const endpoint = customProxyEndpoint;
  const request = customProxyCredentialRequest = {};
  customProxyCredentials = null;
  try {
    await Promise.all(proxySessions().map(async s => {
      await s.clearAuthCache();
      await s.closeAllConnections();
    }));
  }
  catch { return { error: 'Could not reset the proxy sign-in. Retry the proxy connection and try again.' }; }
  if (proxyBlocked || customProxyEndpoint !== endpoint || customProxyCredentialRequest !== request) {
    return { error: 'The proxy sign-in changed. Try again.' };
  }
  customProxyCredentials = { username, password };
  return { ok: true };
});
handle('tor:cancel', () => {
  if (!torPrivacy || !proxyWork) return false;
  proxyWork.abort();
  return true;
});
handle('proxy:startup', async e => {
  if (torStatus) e.sender.send('tor', torStatus);
  const result = await proxyQueue;
  return torStatus?.error ? { error: torStatus.error } : result;
});
handle('tor:available', () => ({ bundled: !!bundledTor(), bridge: !!lyrebird() }));
const slopWeatherRequests = new WeakMap();
handle('slop:weather', (e, input) => {
  if (input === null) { slopWeatherRequests.delete(e.sender); return null; }
  if (!settings().slop || privateShells.has(e.sender) || proxyBlocked || torPrivacy) {
    return { error: 'Weather is unavailable in this browsing session.' };
  }
  const city = weatherCity(input);
  if (!city) return { error: 'Enter a city name and, if needed, a country.' };
  const previous = slopWeatherRequests.get(e.sender);
  const route = proxyQueue;
  if (previous?.city === city && previous.route === route && previous.expires > Date.now()) return previous.result;
  if (previous?.pending) return { error: 'A weather lookup is already running.' };
  const item = { city, route, pending: true, expires: Date.now() + 30 * 60_000 };
  const allowed = () => settings().slop && !e.sender.isDestroyed() && !proxyBlocked && !torPrivacy &&
    route === proxyQueue && slopWeatherRequests.get(e.sender) === item;
  const browsingSession = session.fromPartition(PART_MAIN);
  slopWeatherRequests.set(e.sender, item);
  item.result = fetchWeather(city, (url, init) => {
    if (!allowed()) throw new Error('Weather request cancelled');
    return browsingSession.fetch(url, init);
  }).then(data => allowed() ? data || { error: 'Open-Meteo could not find that city.' } : null,
    () => {
      item.expires = Date.now() + 60_000;
      return allowed() ? { error: 'Could not reach Open-Meteo.' } : null;
    }).finally(() => { item.pending = false; });
  return item.result;
});
handle('net:ip', async () => {
  if (proxyBlocked) return { error: 'Web requests are blocked' };
  const isTor = torPrivacy, currentRoute = proxyQueue;
  const s = isTor ? session.defaultSession : session.fromPartition(PART_MAIN);
  const options = { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(isTor ? 15000 : 7000) };
  let tor = null;
  try { const r = await s.fetch('https://check.torproject.org/api/ip', options); const j = await r.json(); if (j.IP) tor = { ip: j.IP, tor: j.IsTor === true }; } catch { }
  if (currentRoute !== proxyQueue || proxyBlocked) return { error: 'Proxy settings changed during the check' };
  if (isTor) return tor || { error: 'Could not reach the Tor Project IP check' };
  try { const r = await s.fetch('https://ipinfo.io/json', options); const j = await r.json(); if (j && j.ip) return { ...j, tor: tor ? tor.tor : false }; } catch { }
  return tor || { error: 'Could not reach the IP check service' };
});
handle('net:allow-http', (e, id, url) => {
  const wc = ownedGuest(e.sender, id);
  const target = typeof url === 'string' && URL.parse(url);
  if (!wc || isGoogleTab(wc) ||
      target?.protocol !== 'http:' || target.username || target.password) return false;
  httpAllowed.set(wc, { origin: target.origin, expires: Date.now() + 5 * 60 * 1000 });
  return true;
});
handle('net:allow-cert', (e, id, url, fingerprint, error) => {
  const wc = ownedGuest(e.sender, id);
  if (!wc || wc.session !== session.fromPartition(PART_MAIN) || torPrivacy || proxyBlocked) return false;
  if (!canBypassCertificate({ privateSession: false, google: isGoogleTab(wc), tor: torPrivacy })) return false;
  return certExceptions.allow(url, fingerprint, error);
});

on('net:preconnect', (_e, url, incognito) => {
  if (proxyBlocked || proxyEnabled || (incognito && (!privateLifetime.inUse || privateLifetime.blocked))) return;
  try { if (/^https?:\/\//.test(url)) session.fromPartition(incognito ? PART_INCOG : PART_MAIN).preconnect({ url, numSockets: 1 }); } catch { }
});
// "Open anyway" on the dangerous-site warning: this host, until Nexio restarts
on('net:allow-threat', (_e, host) => { if (typeof host === 'string' && host.length > 0 && host.length <= 255) malware.allow(host); });

handle('data:clear', async (_e, what) => {
  for (const p of PAGE_PARTITIONS) {
    const s = session.fromPartition(p);
    if (what === 'cache' || what === 'all') await s.clearCache();
    if (what === 'cookies') await s.clearStorageData({ storages: ['cookies'] });
    if (what === 'all') await s.clearStorageData();
  }
  if (what === 'all') certExceptions.clear();
  if (what === 'perms' || what === 'all') { store.perms = {}; saveStore(); }
  return true;
});

handle('dl', async (e, action, id, started, retryTab) => {
  if (action === 'folder') return shell.openPath(app.getPath('downloads'));
  if (action === 'clear') {
    store.downloads = (Array.isArray(store.downloads) ? store.downloads : []).filter(d => d && downloads.get(d.id)?.item);
    for (const [key, record] of downloads) {
      if (!record.item && record.owner?.webContents === e.sender) {
        downloads.delete(key);
        googleDownloadIds.delete(key);
      }
    }
    saveStore();
    for (const w of shellWins()) sendTo(w, 'download:clear', w.webContents === e.sender);
    return true;
  }
  if (!Number.isInteger(id) && (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id))) return false;
  const record = downloads.get(id);
  if (record?.owner && record.owner.webContents !== e.sender) return false;
  const stored = Array.isArray(store.downloads) ? store.downloads : [];
  const data = record?.data || stored.find(d => d?.id === id && d.started === started && !d.privateSession && !d.googleSession);
  if (!data || data.started !== started) return false;
  if (action === 'retry') {
    if (!['interrupted', 'cancelled', 'progressing'].includes(data.state) || record?.item || typeof data.url !== 'string' || !/^https?:\/\//i.test(data.url)) return false;
    const source = record?.owner ? record.source : ownedGuest(e.sender, retryTab);
    if (!source || source.isDestroyed() ||
        (record?.owner ? guestOwner(source)?.webContents !== e.sender : source.session !== session.fromPartition(PART_MAIN))) return false;
    source.downloadURL(data.url);
    return true;
  }
  if (action === 'open' || action === 'show') {
    if (!record?.owner && !completedDownloadPaths.has(data.path)) return false;
    if (data.state !== 'completed' || typeof data.path !== 'string' || !path.isAbsolute(data.path)) return false;
    try {
      const file = data.path;
      const before = fs.lstatSync(file);
      if (!before.isFile()) return false;
      if (action === 'show') return shell.showItemInFolder(file);
      const name = path.basename(file).replace(/[. ]+$/, '');
      if (RISKY.test(name) || (IS_MAC && MAC_INSTALLER.test(name)) || (!IS_WIN && (before.mode & 0o111))) {
        const owner = BrowserWindow.fromWebContents(e.sender);
        if (!owner || owner.isDestroyed()) return false;
        const choice = await dialog.showMessageBox(owner, {
          type: 'warning', message: 'Open this downloaded file?',
          detail: `${path.basename(file)} can run code. Open it only if you trust its source.`,
          buttons: ['Cancel', 'Open'], defaultId: 0, cancelId: 0
        });
        if (choice.response !== 1 || owner.isDestroyed() || !trusted(e) ||
            (record ? downloads.get(id) !== record : !store.downloads?.includes(data))) return false;
        const after = fs.lstatSync(file);
        if (!after.isFile() || ['dev', 'ino', 'size', 'mtimeMs', 'ctimeMs', 'mode'].some(key => before[key] !== after[key])) return false;
      }
      return shell.openPath(file);
    } catch { return false; }
  }
  const item = record?.item;
  if (!item) return;
  if (action === 'cancel') item.cancel();
  if (action === 'pause') item.pause();
  if (action === 'resume' && item.canResume()) item.resume();
});

handle('settings:export', async (e, json) => {
  if (typeof json !== 'string' || json.length > 5 * 1024 * 1024) return false;
  const owner = dialogOwner(e);
  if (!owner) return false;
  const r = await dialog.showSaveDialog(owner, { defaultPath: 'nexio-settings.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return false;
  try { fs.writeFileSync(r.filePath, json); return true; } catch { return false; }
});
handle('settings:import', async e => {
  const owner = dialogOwner(e);
  if (!owner) return null;
  const r = await dialog.showOpenDialog(owner, { properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  // bounded before reading, prototype keys dropped, nesting and list sizes limited (NX-08)
  try {
    if (fs.statSync(r.filePaths[0]).size > SAFE_JSON_LIMITS.maxBytes) return { __error: 'That settings file is too large' };
    return parseUntrustedJson(fs.readFileSync(r.filePaths[0]));
  } catch { return { __error: 'Not a valid settings file' }; }
});

// backups
handle('backup:list', () => profileBackups.list());
handle('backup:now', () => backupNow('manual'));
handle('backup:restore', (_e, file) => {
  if (!profileWritable) return { error: 'The browsing profile is unavailable.' };
  try {
    const data = profileBackups.read(file);
    if (backupNow('before-restore').error) return { error: 'Could not encrypt a copy of the current profile. Restore was cancelled.' };
    const previous = store;
    store = data;
    if (saveStore(true)) {
      profileWritable = false;
      app.relaunch();
      allowClose = true;
      setImmediate(() => app.quit());
      return { ok: true };
    }
    store = previous;
  } catch { }
  return { error: 'Could not restore the backup. Check that it is readable and the operating-system keyring is unlocked.' };
});
handle('backup:folder', () => {
  fs.mkdirSync(BACKUP_DIR(), { recursive: true, mode: 0o700 });
  return shell.openPath(BACKUP_DIR());
});
handle('backup:purge', async e => {
  const owner = shellWins().find(w => w.webContents === e.sender);
  if (!owner) return null;
  const { response } = await dialog.showMessageBox(owner, {
    type: 'warning', buttons: ['Cancel', 'Delete backups'], defaultId: 0, cancelId: 0,
    message: 'Delete all existing Nexio profile backups?',
    detail: 'This removes the profile backups in Nexio’s backup folder. Your current profile and password vault stay in place.'
  });
  if (response !== 1 || owner.isDestroyed()) return null;
  try { profileBackups.purge(); return { ok: true }; }
  catch { return { error: 'Nexio could not delete all profile backups.' }; }
});

// files the user picks for customization
const IMG_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'svg'];
handle('pick:image', async e => {
  const owner = dialogOwner(e);
  if (!owner) return null;
  const r = await dialog.showOpenDialog(owner, { title: 'Choose a background', properties: ['openFile'], filters: [{ name: 'Images & video', extensions: [...IMG_EXT, 'mp4', 'webm'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    const dir = path.join(app.getPath('userData'), 'backgrounds');
    fs.mkdirSync(dir, { recursive: true });
    const dst = path.join(dir, 'bg-' + Date.now() + path.extname(r.filePaths[0]).toLowerCase());
    fs.copyFileSync(r.filePaths[0], dst);
    return pathToFileURL(dst).href;
  } catch { return null; }
});
handle('pick:cursor', async e => {
  const owner = dialogOwner(e);
  if (!owner) return null;
  const r = await dialog.showOpenDialog(owner, { title: 'Choose a cursor image', properties: ['openFile'], filters: [{ name: 'Cursor', extensions: ['png', 'cur', 'ico', 'svg', 'gif', 'webp'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    const f = r.filePaths[0];
    if (fs.statSync(f).size > 512 * 1024) return { error: 'That image is too big — use one under 512 KB (ideally 32×32 px).' };
    const ext = path.extname(f).slice(1).toLowerCase();
    const mime = { png: 'image/png', cur: 'image/x-icon', ico: 'image/x-icon', svg: 'image/svg+xml', gif: 'image/gif', webp: 'image/webp' }[ext];
    if (!mime) return { error: 'Unsupported cursor image format.' };
    return { url: `data:${mime};base64,${fs.readFileSync(f).toString('base64')}` };
  } catch { return { error: 'Could not read that cursor image.' }; }
});
handle('pick:font', async e => {
  const owner = dialogOwner(e);
  if (!owner) return null;
  const r = await dialog.showOpenDialog(owner, { title: 'Choose a font file', properties: ['openFile'], filters: [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    const dir = path.join(app.getPath('userData'), 'fonts');
    fs.mkdirSync(dir, { recursive: true });
    const dst = path.join(dir, path.basename(r.filePaths[0]));
    fs.copyFileSync(r.filePaths[0], dst);
    return { url: pathToFileURL(dst).href, family: path.basename(dst).replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') };
  } catch { return null; }
});

const previewCaptures = new WeakSet();
handle('tab:preview', async (e, id) => {
  const sender = e.sender;
  if (!Number.isInteger(id) || previewCaptures.has(sender)) return null;
  previewCaptures.add(sender);
  try {
    const wc = ownedGuest(sender, id);
    if (!wc) return null;
    const img = await wc.capturePage();
    if (img.isEmpty()) return null;
    return img.resize({ width: 300, quality: 'good' }).toJPEG(70).toString('base64');
  } catch { return null; }
  finally { previewCaptures.delete(sender); }
});
handle('tab:screenshot', async (e, id) => {
  try {
    const wc = id == null ? e.sender : ownedGuest(e.sender, id);
    if (!wc) return { error: 'Nothing to capture' };
    const img = await wc.capturePage();
    if (img.isEmpty()) return { error: 'Nothing to capture' };
    clipboard.writeImage(img);
    const dir = path.join(app.getPath('pictures'), APP_NAME);
    fs.mkdirSync(dir, { recursive: true });
    const d = new Date(), p2 = n => String(n).padStart(2, '0');
    const file = path.join(dir, `Screenshot ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}.${p2(d.getMinutes())}.${p2(d.getSeconds())}.png`);
    fs.writeFileSync(file, img.toPNG());
    return { file };
  } catch (e) { return { error: e.message }; }
});

// screenshot editor: grab the visible page as an image, then copy or save what the user drew on it
handle('tab:capture', async (e, id) => {
  try {
    const wc = id == null ? e.sender : ownedGuest(e.sender, id);
    if (!wc) return { error: 'Nothing to capture' };
    const img = await wc.capturePage();
    if (img.isEmpty()) return { error: 'Nothing to capture' };
    return { url: img.toDataURL(), size: img.getSize() };
  } catch (err) { return { error: err.message }; }
});
const imgFromData = d => { if (typeof d !== 'string' || !d.startsWith('data:image/png;base64,')) throw new Error('Not an image'); return nativeImage.createFromDataURL(d); };
handle('image:copy', (_e, dataUrl) => { clipboard.writeImage(imgFromData(dataUrl)); return true; });
handle('image:save', async (e, dataUrl, ask) => {
  try {
    const img = imgFromData(dataUrl);
    const d = new Date(), p2 = n => String(n).padStart(2, '0');
    const name = `Screenshot ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}.${p2(d.getMinutes())}.${p2(d.getSeconds())}.png`;
    const dir = path.join(app.getPath('pictures'), APP_NAME);
    let file = path.join(dir, name);
    if (ask) {
      const owner = dialogOwner(e);
      if (!owner) return null;
      const r = await dialog.showSaveDialog(owner, { defaultPath: file, filters: [{ name: 'PNG image', extensions: ['png'] }] });
      if (r.canceled || !r.filePath) return null;
      file = r.filePath;
    } else fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, img.toPNG());
    return { file };
  } catch (err) { return { error: err?.message || 'Could not save image' }; }
});
handle('file:show', (_e, file) => { const dir = path.join(app.getPath('pictures'), APP_NAME); if (typeof file === 'string' && path.resolve(file).startsWith(dir)) shell.showItemInFolder(file); return true; });

// right-click menu actions that need the page's own webContents
handle('ctx', async (e, action, wcId, data = {}) => {
  const wc = ownedGuest(e.sender, wcId);
  if (!wc || !data || typeof data !== 'object') return;
  const okHttp = u => typeof u === 'string' && /^(https?|data|blob):/i.test(u);
  switch (action) {
    case 'copy-text': if (typeof data.text === 'string' && data.text.length <= 1024 * 1024) clipboard.writeText(data.text); break;
    case 'save-url': if (okHttp(data.url)) wc.downloadURL(data.url); break;
    case 'copy-image': wc.copyImageAt(data.x | 0, data.y | 0); break;
    case 'undo': wc.undo(); break; case 'redo': wc.redo(); break;
    case 'cut': wc.cut(); break; case 'copy': wc.copy(); break; case 'paste': wc.paste(); break;
    case 'select-all': wc.selectAll(); break;
    case 'spell': if (typeof data.word === 'string' && data.word.length <= 256) wc.replaceMisspelling(data.word); break;
    case 'back': if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); break;
    case 'forward': if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward(); break;
    case 'reload': wc.reload(); break;
    case 'print': wc.print(); break;
    case 'inspect': wc.inspectElement(data.x | 0, data.y | 0); break;
    case 'save-page': {
      const owner = guestOwner(wc);
      if (!owner) return;
      const r = await dialog.showSaveDialog(owner, { defaultPath: (wc.getTitle() || 'page').replace(/[\\/:*?"<>|]/g, '_') + '.html' });
      if (!r.canceled && r.filePath && ownedGuest(e.sender, wcId) === wc) wc.savePage(r.filePath, 'HTMLComplete').catch(() => { });
      break;
    }
  }
});

// themed permission prompt answers
on('perm:answer', (e, id, allow, remember) => {
  const request = pendingPerms.get(id);
  if (!request || request.owner.isDestroyed() || request.owner.webContents !== e.sender) return;
  const { wc, frame, url, origin, permission, privateSession, names } = request;
  const oneTime = isOneTimePermission(permission);
  if (typeof allow !== 'boolean' || wc.isDestroyed() || wc.isLoadingMainFrame() ||
      wc.hostWebContents !== e.sender || wc.mainFrame !== frame || frame.url !== url || frame.origin !== origin ||
      (allow && oneTime && savedPermissionDecision(privateSession ? undefined : store.perms, origin + '|', names, permPolicy(permission)) === false) ||
      (permission === 'openExternal' && (proxyEnabled || proxyBlocked)) ||
      (torPrivacy && TOR_BLOCKED_PERMS.has(permission))) {
    return finishPermission(id, false, true);
  }
  if (remember === true && !privateSession && !oneTime) {
    store.perms = store.perms || {};
    for (const name of names) store.perms[origin + '|' + name] = allow;
    saveStore();
  }
  if (!allow && !privateSession && isCookiePermission(permission)) slopReact(request.owner, 'treat');
  finishPermission(id, allow);
});
handle('perm:list', () => Object.entries(store.perms || {}).flatMap(([key, allow]) => {
  const delimiter = key.lastIndexOf('|');
  const origin = key.slice(0, delimiter);
  const permission = key.slice(delimiter + 1);
  if (origin !== siteOrigin(origin) || typeof allow !== 'boolean' || DEVICE_PERMS.has(permission) ||
      (allow && isOneTimePermission(permission))) return [];
  return [{ origin, permission, allow, canAllow: !isOneTimePermission(permission) }];
}));
handle('perm:forget', (_e, origin, permission) => {
  if (typeof origin !== 'string' || typeof permission !== 'string' || origin.length > 512 || permission.length > 80) return false;
  if (store.perms) { delete store.perms[origin + '|' + permission]; saveStore(); }
  return true;
});
handle('perm:set', (_e, origin, permission, allow) => {
  if (typeof origin !== 'string' || origin !== siteOrigin(origin) || typeof permission !== 'string' ||
      !/^[\w-]{1,80}$/.test(permission) || permission === 'media' || DEVICE_PERMS.has(permission) ||
      typeof allow !== 'boolean' || (allow && isOneTimePermission(permission))) return false;
  store.perms = store.perms || {};
  store.perms[origin + '|' + permission] = allow; saveStore();
  return true;
});

// site info: cookie count + clear one site's data
const siteOrigin = o => { try { const u = new URL(o); return /^https?:$/.test(u.protocol) ? u.origin : null; } catch { return null; } };
const domainMatches = (domain, host) => domain === host || domain.endsWith('.' + host);
handle('site:info', async (e, origin, id) => {
  const wc = ownedGuest(e.sender, id);
  const o = siteOrigin(origin);
  if (!o || !wc || siteOrigin(wc.getURL()) !== o) return null;
  const host = new URL(o).hostname.replace(/^www\./, '');
  let cookies = 0;
  try {
    cookies = (await wc.session.cookies.get({})).filter(c => domainMatches((c.domain || '').replace(/^\./, ''), host)).length;
  } catch { }
  return { origin: o, cookies };
});
handle('site:clear', async (e, origin, id) => {
  const wc = ownedGuest(e.sender, id);
  const o = siteOrigin(origin);
  if (!o || !wc || siteOrigin(wc.getURL()) !== o) return false;
  const s = wc.session;
  const host = new URL(o).hostname.replace(/^www\./, '');
  const hadCookies = s === session.fromPartition(PART_MAIN) && settings().slop === true && (await s.cookies.get({ domain: host }).catch(() => [])).length > 0;
  await s.clearStorageData({ origin: o });
  try {
    for (const c of await s.cookies.get({})) {
      const d = (c.domain || '').replace(/^\./, '');
      if (domainMatches(d, host)) await s.cookies.remove((c.secure ? 'https://' : 'http://') + d + (c.path || '/'), c.name);
    }
  } catch { }
  if (hadCookies) slopReact(BrowserWindow.fromWebContents(e.sender), 'treat');
  return true;
});

// code viewer: the raw source of a page or file, fetched in the same session (so signed-in pages work)
handle('page:source', async (_e, url, incognito) => {
  if (incognito && (!privateLifetime.inUse || privateLifetime.blocked)) return { error: 'The private session is not ready' };
  let u; try { u = new URL(String(url)); } catch { return { error: 'That isn’t a web address' }; }
  if (!/^https?:$/.test(u.protocol)) return { error: 'Only web pages (http/https) can be shown here' };
  try {
    // streamed with an 8 MB decoded-byte cap and a 30 s deadline (NX-09); Chromium caps redirects at 20
    const ses = session.fromPartition(incognito ? PART_INCOG : PART_MAIN);
    const { response: r, bytes, size, truncated } = await fetchBounded((url, init) => ses.fetch(url, init), u.href,
      { max: 8 * 1024 * 1024, timeoutMs: 30000, init: { cache: 'force-cache' } });
    const finalUrl = URL.parse(r.url || u.href);
    if (!finalUrl || !/^https?:$/.test(finalUrl.protocol)) return { error: 'The page redirected somewhere that isn’t a web address' };
    return { status: r.status, type: (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(), size, truncated, text: bytes.toString('utf8'), url: finalUrl.href };
  } catch (e) { return { error: 'Couldn’t load the source: ' + (e.message || e) }; }
});
handle('file:save', async (e, name, text) => {
  const body = String(text || '');
  if (body.length > 16 * 1024 * 1024) return false;
  const w = dialogOwner(e);
  if (!w) return false;
  const r = await dialog.showSaveDialog(w, { defaultPath: String(name || 'source.txt').replace(/[\\/:*?"<>|]/g, '_').slice(0, 120) });
  if (r.canceled || !r.filePath) return false;
  try { fs.writeFileSync(r.filePath, body); return true; } catch { return false; }
});

// One material update per window, fed by that window's synchronized settings.
handle('win:material', (e, appearance) => {
  const supported = materialSupported();
  const lightGlass = lightGlassSupported();
  const wallpaper = wallpaperGlassSupported();
  const osDark = nativeTheme.shouldUseDarkColors;
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!appearance) return { material: liveMaterials.get(w) || resolveMaterial(wantedMaterial()), supported, lightGlass, wallpaper, osDark };
  const choice = preferredMaterial(appearance);
  const material = applyMaterial(w, choice, shellBg());
  if (w) liveMaterials.set(w, material);
  return { material, supported, lightGlass, wallpaper, osDark };
});
handle('win:light-glass-wallpaper', () => wallpaperGlassSupported()
  ? require('./lib/light-glass').readLightGlassWallpaper(app.getPath('appData')) : null);

// the backdrop is drawn in the Windows light/dark mode, not Nexio's theme; the renderer evens out a mismatch
nativeTheme.on('updated', () => { for (const w of shellWins()) sendTo(w, 'os-theme', { osDark: nativeTheme.shouldUseDarkColors }); });

// how much RAM the computer has left (drives sleeping tabs under memory pressure)
handle('app:memory', () => memoryStatus());

// task manager: memory + CPU per process, mapped onto tabs by webContents id
handle('app:metrics', (e, wcIds) => {
  const byPid = new Map(app.getAppMetrics().map(m => [m.pid, m]));
  const tabs = {};
  for (const id of Array.isArray(wcIds) ? wcIds.slice(0, 512) : []) {
    const wc = ownedGuest(e.sender, id);
    if (wc) tabs[id] = wc.getOSProcessId();
  }
  return {
    procs: [...byPid.values()].map(m => ({ pid: m.pid, type: m.type, name: m.name || m.serviceName || '', cpu: +(m.cpu && m.cpu.percentCPUUsage || 0).toFixed(1), mem: Math.round(m.memory && m.memory.workingSetSize || 0) })), // KB
    tabs
  };
});
handle('tab:kill', (e, id) => {
  let affected = [];
  try {
    const wc = ownedGuest(e.sender, id);
    const pid = wc?.getOSProcessId();
    if (!(pid > 0)) return false;
    affected = webContents.getAllWebContents().filter(other => !other.isDestroyed() && other.getOSProcessId() === pid);
    if (affected.some(other => other !== wc && !ownedGuest(e.sender, other.id))) return false;
    affected.forEach(other => intentionalRendererStops.add(other));
    wc.forcefullyCrashRenderer();
    return true;
  } catch {
    affected.forEach(other => intentionalRendererStops.delete(other));
    return false;
  }
});

// plugins + extensions
handle('plugins:list', () => PLUGINS.map(p => ({ id: p.id, name: p.name, desc: p.desc, icon: p.icon, on: pluginOn(p) })));
handle('plugins:set', (_e, id, value) => {
  if (typeof id !== 'string' || !PLUGINS.some(p => p.id === id)) return false;
  const s = store.settings = store.settings || {};
  s.plugins = { ...(s.plugins || {}), [id]: !!value };
  saveStore();
  return true;
});
let extensions = null;
let eaglerLan = null;
let eaglerMods = null;
let eaglerProfiles = null;
let gamingFriends = null;
let robloxFriends = null;
let modrinth = null;
handle('eagler:status', e => privateShells.has(e.sender) || !eaglerLan ? null : eaglerLan.status());
handle('eagler:install', e => {
  if (privateShells.has(e.sender) || !eaglerLan || !profileWritable) return null;
  let st = eaglerLan.install();
  const savedName = gamingFriends?.getAccount?.()?.username;
  if (savedName && savedName !== st?.playerName) {
    st = typeof eaglerLan.setUsername === 'function'
      ? eaglerLan.setUsername(savedName)
      : eaglerLan.configure({ playerName: savedName });
  }
  try { eaglerMods?.installDefaultPopularMods?.(); } catch { }
  return st;
});
handle('eagler:uninstall', e => privateShells.has(e.sender) || !eaglerLan || !profileWritable ? null : eaglerLan.uninstall());
handle('eagler:configure', (e, patch) => {
  if (privateShells.has(e.sender) || !eaglerLan || !profileWritable) return null;
  const next = eaglerLan.configure(patch);
  if (patch && typeof patch.playerName === 'string') {
    const cleanName = typeof next?.playerName === 'string' ? next.playerName.trim() : '';
    if (gamingFriends && cleanName) {
      try { gamingFriends.setUsername(cleanName); } catch { }
    }
    syncGamingUsernameToWebviews();
  }
  return next;
});
function syncGamingUsernameToWebviews(sender) {
  for (const wc of webContents.getAllWebContents()) {
    if (wc.isDestroyed() || wc.getType() !== 'webview') continue;
    if (wc.hostWebContents && privateShells.has(wc.hostWebContents)) continue;
    if (sender && wc.hostWebContents !== sender) continue;
    if (isEaglerClientPage(wc.getURL())) {
      void syncEaglerPlayerProfile(wc);
    }
  }
}
function broadcastToShells(channel, payload) {
  for (const w of shellWins()) {
    if (!privateShells.has(w.webContents)) sendTo(w, channel, payload);
  }
}
function currentGamingUsername() {
  const fromAccount = gamingFriends?.getAccount?.()?.username;
  if (fromAccount) return fromAccount;
  const st = eaglerLan?.status?.();
  return st?.username || st?.playerName || '';
}
function notifyLanFriendResponse(targets, accepted, requestId = '') {
  if (!eaglerLan || typeof eaglerLan.sendFriendResponse !== 'function') return false;
  const acct = gamingFriends?.getAccount?.() || {};
  const payload = {
    requestId: requestId || '',
    fromUsername: acct.username || currentGamingUsername(),
    fromAccountId: acct.accountId || '',
    fromFriendCode: acct.friendCode || ''
  };
  const candidates = Array.isArray(targets) ? targets : [targets];
  const seen = new Set();
  for (const raw of candidates) {
    const t = typeof raw === 'string' ? raw.trim() : '';
    if (!t || seen.has(t)) continue;
    seen.add(t);
    const res = eaglerLan.sendFriendResponse(t, !!accepted, payload);
    if (res?.ok) return true;
  }
  return false;
}
handle('gaming:get-account', e => {
  if (privateShells.has(e.sender)) return null;
  if (gamingFriends) return gamingFriends.getAccount();
  const name = currentGamingUsername();
  return { accountId: '', username: name, friendCode: '', isConfigured: !!name, createdAt: null, updatedAt: null };
});
handle('gaming:set-username', (e, username) => {
  if (privateShells.has(e.sender) || !profileWritable) return { ok: false, error: 'Unavailable' };
  const raw = typeof username === 'string' ? username.trim() : '';
  if (!gamingFriends) return { ok: false, error: 'Gaming account store unavailable' };
  const res = gamingFriends.setUsername(raw);
  if (!res?.ok) return res;
  const cleanName = res.account.username;
  let lanStatus = null;
  if (eaglerLan) {
    lanStatus = typeof eaglerLan.setUsername === 'function'
      ? eaglerLan.setUsername(cleanName)
      : eaglerLan.configure({ playerName: cleanName });
  }
  syncGamingUsernameToWebviews();
  return { ok: true, account: res.account, state: res.state, lan: lanStatus };
});
handle('eagler:lan-peers', e => {
  if (privateShells.has(e.sender) || !eaglerLan) return [];
  return typeof eaglerLan.getPeers === 'function' ? eaglerLan.getPeers() : (eaglerLan.status()?.peers || []);
});
handle('eagler:lan-refresh', e => {
  if (privateShells.has(e.sender) || !eaglerLan) return [];
  try { eaglerLan.announce?.(); } catch { }
  const peers = typeof eaglerLan.getPeers === 'function' ? eaglerLan.getPeers() : (eaglerLan.status()?.peers || []);
  try { gamingFriends?.mergeLanPresence?.(peers); } catch { }
  broadcastToShells('eagler:lan-peers', peers);
  return peers;
});
handle('eagler:lan-set-enabled', (e, enabled) => {
  if (privateShells.has(e.sender) || !eaglerLan || !profileWritable) return { ok: false, error: 'Unavailable' };
  const st = eaglerLan.configure({ noAdminMode: !enabled });
  const peers = typeof eaglerLan.getPeers === 'function' ? eaglerLan.getPeers() : (st?.peers || []);
  try { gamingFriends?.mergeLanPresence?.(peers); } catch { }
  broadcastToShells('eagler:lan-peers', peers);
  return { ok: true, enabled: !st?.noAdminMode, status: st, peers };
});
handle('eagler:lan-send-join-request', (e, peerIdOrAddress, fromUsername = '', opts = undefined) => {
  if (privateShells.has(e.sender) || !eaglerLan) return { ok: false, error: 'Unavailable' };
  if (typeof eaglerLan.sendJoinRequest !== 'function') return { ok: false, error: 'LAN join requests unavailable' };
  const target = typeof peerIdOrAddress === 'string' ? peerIdOrAddress.trim() : '';
  if (!target) return { ok: false, error: 'Missing peer ID or address' };
  const senderName = (typeof fromUsername === 'string' && fromUsername.trim()) ? fromUsername.trim() : currentGamingUsername();
  const safeOpts = opts && typeof opts === 'object' && !Array.isArray(opts)
    ? (Number.isInteger(opts.port) && opts.port > 0 && opts.port <= 65535 ? { port: opts.port } : undefined)
    : undefined;
  return eaglerLan.sendJoinRequest(target, senderName, safeOpts);
});
handle('eagler:lan-respond-join-request', (e, requestId, accept, hostInfo = undefined) => {
  if (privateShells.has(e.sender) || !eaglerLan) return { ok: false, error: 'Unavailable' };
  if (typeof eaglerLan.respondJoinRequest !== 'function') return { ok: false, error: 'LAN join requests unavailable' };
  const reqId = typeof requestId === 'string' ? requestId.trim() : '';
  if (!reqId) return { ok: false, error: 'Missing request ID' };
  const lanSt = eaglerLan.status?.() || {};
  const presence = lanSt.presence || {};
  const src = hostInfo && typeof hostInfo === 'object' && !Array.isArray(hostInfo) ? hostInfo : {};
  const pickStr = (val, fallback) => (typeof val === 'string' && val.trim()) ? val.trim() : fallback;
  const clampCount = val => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(0, Math.min(1000, Math.floor(n))) : undefined;
  };
  const safeHostInfo = {
    hostUsername: pickStr(src.hostUsername, currentGamingUsername()),
    relayUrl: pickStr(src.relayUrl, presence.relayUrl || lanSt.relayUrl || ''),
    worldName: pickStr(src.worldName, presence.worldName || ''),
    mapId: pickStr(src.mapId, presence.mapId || ''),
    mapName: pickStr(src.mapName, presence.mapName || presence.worldName || ''),
    joinCode: pickStr(src.joinCode, presence.joinCode || ''),
    version: pickStr(src.version, presence.version || eaglerProfiles?.getState?.()?.selectedVersion || ''),
    worldType: pickStr(src.worldType, presence.worldType || ''),
    gameMode: pickStr(src.gameMode, presence.gameMode || ''),
    playerCount: clampCount(src.playerCount ?? presence.playerCount),
    maxPlayers: clampCount(src.maxPlayers ?? presence.maxPlayers),
    reason: typeof src.reason === 'string' ? src.reason.trim().slice(0, 120) : ''
  };
  return eaglerLan.respondJoinRequest(reqId, !!accept, safeHostInfo);
});
handle('eagler:check-join-compat', (e, hostInfo = {}, localVersion = '') => {
  if (privateShells.has(e.sender)) return null;
  const local = (typeof localVersion === 'string' && localVersion.trim())
    ? localVersion.trim()
    : (eaglerProfiles?.getState?.()?.selectedVersion || DEFAULT_VERSION);
  return checkJoinCompatibility(hostInfo && typeof hostInfo === 'object' ? hostInfo : {}, local);
});
handle('eagler:resolve-profile', (e, targetVersion = '', opts = {}) => {
  if (privateShells.has(e.sender)) return null;
  const ps = eaglerProfiles?.getState?.() || {};
  const srcOpts = opts && typeof opts === 'object' && !Array.isArray(opts) ? opts : {};
  return resolveCompatibleProfile(targetVersion, {
    localVersion: typeof srcOpts.localVersion === 'string' ? srcOpts.localVersion : ps.selectedVersion,
    customUrls: srcOpts.customUrls || ps.customUrls || {}
  });
});
handle('eagler:lan-pending-join-requests', e => {
  if (privateShells.has(e.sender) || !eaglerLan || typeof eaglerLan.getPendingJoinRequests !== 'function') return [];
  return eaglerLan.getPendingJoinRequests();
});
handle('gaming-friends:state', e => privateShells.has(e.sender) || !gamingFriends ? null : gamingFriends.getState());
handle('gaming-friends:list', e => privateShells.has(e.sender) || !gamingFriends ? [] : gamingFriends.listFriends());
handle('gaming-friends:send-request', (e, targetUsername, meta = undefined) => {
  if (privateShells.has(e.sender) || !gamingFriends || !profileWritable) return { ok: false, error: 'Unavailable' };
  const target = typeof targetUsername === 'string' ? targetUsername.trim() : '';
  if (!target) return { ok: false, error: 'Enter a username' };
  const peers = eaglerLan && typeof eaglerLan.getPeers === 'function' ? eaglerLan.getPeers() : [];
  const lower = target.toLowerCase();
  const matchedPeer = peers.find(p => String(p.username || p.player || '').toLowerCase() === lower) || null;
  const srcMeta = meta && typeof meta === 'object' && !Array.isArray(meta) ? meta : {};
  let res = gamingFriends.sendFriendRequest(target, {
    ...srcMeta,
    toPeerId: matchedPeer?.id || srcMeta.toPeerId || '',
    deliveryStatus: 'queued'
  });
  if (!res?.ok) return res;
  let lanDelivered = false;
  if (res.autoAccepted) {
    const req = res.request || {};
    lanDelivered = notifyLanFriendResponse([req.id, req.fromPeerId, matchedPeer?.id, req.fromUsername, target], true, req.id || '');
  } else if (matchedPeer && eaglerLan && typeof eaglerLan.sendFriendRequest === 'function') {
    const acct = gamingFriends.getAccount?.() || {};
    const sent = eaglerLan.sendFriendRequest(matchedPeer.id || matchedPeer.address || target, {
      requestId: res.request?.id || '',
      fromUsername: acct.username || currentGamingUsername(),
      fromAccountId: acct.accountId || '',
      fromFriendCode: acct.friendCode || '',
      message: res.request?.message || ''
    });
    if (sent?.ok) {
      lanDelivered = true;
      const upgraded = gamingFriends.sendFriendRequest(target, {
        toPeerId: matchedPeer.id || '',
        deliveryStatus: 'sent'
      });
      if (upgraded?.ok) {
        res = { ...res, request: upgraded.request, state: upgraded.state };
      }
    }
  }
  return { ...res, lanOnline: !!matchedPeer, lanDelivered };
});
handle('gaming-friends:accept', (e, idOrUsername) => {
  if (privateShells.has(e.sender) || !gamingFriends || !profileWritable) return { ok: false, error: 'Unavailable' };
  const res = gamingFriends.acceptFriendRequest(idOrUsername);
  if (res?.ok && res.request) {
    notifyLanFriendResponse([res.request.id, res.request.fromPeerId, res.request.fromUsername], true, res.request.id);
  }
  return res;
});
handle('gaming-friends:decline', (e, idOrUsername) => {
  if (privateShells.has(e.sender) || !gamingFriends || !profileWritable) return { ok: false, error: 'Unavailable' };
  const res = gamingFriends.declineFriendRequest(idOrUsername);
  if (res?.ok && res.request) {
    notifyLanFriendResponse([res.request.id, res.request.fromPeerId, res.request.fromUsername], false, res.request.id);
  }
  return res;
});
handle('gaming-friends:cancel', (e, idOrUsername) => {
  if (privateShells.has(e.sender) || !gamingFriends || !profileWritable) return { ok: false, error: 'Unavailable' };
  return gamingFriends.cancelFriendRequest(idOrUsername);
});
handle('gaming-friends:remove', (e, username) => {
  if (privateShells.has(e.sender) || !gamingFriends || !profileWritable) return { ok: false, error: 'Unavailable' };
  return gamingFriends.removeFriend(username);
});
handle('gaming-friends:set-invite', (e, username, inviteString) => {
  if (privateShells.has(e.sender) || !gamingFriends || !profileWritable) return { ok: false, error: 'Unavailable' };
  return gamingFriends.setFriendInvite(username, inviteString);
});
handle('gaming-friends:create-invite', (e, payload = {}) => {
  if (privateShells.has(e.sender) || !gamingFriends) return { ok: false, error: 'Unavailable' };
  const src = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
  const presence = eaglerLan?.status?.()?.presence || {};
  return gamingFriends.createJoinInvite({
    hostUsername: (typeof src.hostUsername === 'string' && src.hostUsername.trim()) ? src.hostUsername.trim() : currentGamingUsername(),
    worldName: typeof src.worldName === 'string' ? src.worldName : (presence.worldName || ''),
    relayUrl: typeof src.relayUrl === 'string' ? src.relayUrl : (presence.relayUrl || ''),
    joinCode: typeof src.joinCode === 'string' ? src.joinCode : (presence.joinCode || ''),
    version: typeof src.version === 'string' ? src.version : (presence.version || eaglerProfiles?.getState?.()?.selectedVersion || '1.8.8')
  });
});
handle('gaming-friends:parse-invite', (e, rawInvite) => {
  if (privateShells.has(e.sender) || !gamingFriends) return { ok: false, error: 'Unavailable' };
  return gamingFriends.parseJoinInvite(rawInvite);
});
handle('eagler:presence', (e, state) => {
  if (privateShells.has(e.sender) || !eaglerLan) return null;
  if (state?.status === 'hosting') {
    const client = webContents.getAllWebContents().find(wc => !wc.isDestroyed() &&
      wc.hostWebContents === e.sender && (!state.wcId || wc.id === state.wcId) && isEaglerClientPage(wc.getURL()));
    if (!client) return null;
    hostingClientId = client.id;
  } else {
    hostingClientId = null;
  }
  return eaglerLan.setPresence(state);
});
handle('eagler:create-invite', (e, payload) => privateShells.has(e.sender) || !eaglerLan ? { error: 'Unavailable' } : eaglerLan.createInvite(payload));
handle('eagler:parse-invite', (e, text) => privateShells.has(e.sender) || !eaglerLan ? { error: 'Unavailable' } : eaglerLan.parseInvite(text));
handle('eagler:prepare-join', async (e, relayUrl = '') => {
  if (privateShells.has(e.sender)) return { ok: false, error: 'Unavailable' };
  const raw = typeof relayUrl === 'string' ? relayUrl.trim() : '';
  pendingJoinRelay = /^wss?:\/\/[^\s"'<>]{1,250}$/i.test(raw) ? raw : '';
  if (pendingJoinRelay) {
    const relayScript = buildRelayListScript(pendingJoinRelay);
    if (relayScript) {
      for (const wc of webContents.getAllWebContents()) {
        if (!wc.isDestroyed() && wc.getType() === 'webview' && wc.hostWebContents === e.sender && isEaglerClientPage(wc.getURL())) {
          const { all } = eaglerTargetFrames(wc);
          for (const frame of all) {
            if (wc.isDestroyed() || frame.detached) continue;
            try { await frame.executeJavaScript(relayScript, false); } catch { }
          }
        }
      }
    }
  }
  return { ok: true, relay: pendingJoinRelay };
});
handle('eagler:diagnose', e => privateShells.has(e.sender) || !eaglerLan ? null : eaglerLan.diagnose());
handle('eagler:download-client', (e, url) => privateShells.has(e.sender) || !eaglerLan || !profileWritable ? { error: 'Unavailable' } : eaglerLan.downloadClient(url));
handle('eagler:add-peer', (e, ip) => privateShells.has(e.sender) || !eaglerLan || !profileWritable ? null : eaglerLan.addDirectPeer(ip));
handle('eagler:remove-peer', (e, ip) => privateShells.has(e.sender) || !eaglerLan || !profileWritable ? null : eaglerLan.removeDirectPeer(ip));
handle('eagler:mods-list', (e, version) => {
  if (privateShells.has(e.sender) || !eaglerMods) return { catalog: [], installed: [] };
  const targetVer = typeof version === 'string' && version.trim()
    ? version.trim()
    : (eaglerProfiles?.getState?.()?.selectedVersion || undefined);
  return eaglerMods.list(targetVer);
});
handle('eagler:mods-install-builtin', (e, id) => privateShells.has(e.sender) || !eaglerMods || !profileWritable ? { error: 'Unavailable' } : eaglerMods.installBuiltin(id));
handle('eagler:mods-install-url', (e, url, opts) => {
  if (privateShells.has(e.sender) || !eaglerMods || !profileWritable) return { error: 'Unavailable' };
  const mcVersion = (opts && typeof opts === 'object' && typeof opts.mcVersion === 'string' && opts.mcVersion.trim())
    ? opts.mcVersion.trim()
    : (eaglerProfiles?.getState?.()?.selectedVersion || undefined);
  return eaglerMods.installFromUrl(url, mcVersion ? { mcVersion } : undefined);
});
handle('eagler:mods-install-modrinth', async (e, opts = {}) => {
  if (privateShells.has(e.sender) || !eaglerMods || !modrinth || !profileWritable) return { error: 'Unavailable' };
  const slug = typeof opts?.slug === 'string' ? opts.slug.trim() : '';
  const version = typeof opts?.version === 'string' && opts.version.trim()
    ? opts.version.trim()
    : (eaglerProfiles?.getState?.()?.selectedVersion || DEFAULT_VERSION);
  if (!slug) return { error: 'Missing Modrinth project slug' };
  const dl = await modrinth.getDownloadUrl(slug, version);
  if (!dl?.ok) return { error: dl?.error || 'Could not resolve Modrinth download for ' + version };
  const res = await eaglerMods.installFromModrinth({
    slug,
    title: opts?.title || slug,
    version: dl.versionNumber || version,
    mcVersion: version,
    fileName: dl.fileName,
    downloadUrl: dl.downloadUrl
  });
  if (res?.ok) {
    for (const wc of webContents.getAllWebContents()) {
      if (!wc.isDestroyed() && wc.getType() === 'webview' && wc.hostWebContents === e.sender && isEaglerClientPage(wc.getURL())) {
        void injectEaglerMods(wc);
      }
    }
  }
  return res;
});
handle('eagler:mods-sync-invite', async (e, mods = [], version = '') => {
  if (privateShells.has(e.sender) || !eaglerMods || !profileWritable) return { ok: false, synced: 0 };
  const list = Array.isArray(mods) ? mods : [];
  const mcVer = typeof version === 'string' && version.trim()
    ? version.trim()
    : (eaglerProfiles?.getState?.()?.selectedVersion || DEFAULT_VERSION);
  let synced = 0;
  for (const item of list.slice(0, 12)) {
    try {
      if (item?.s && modrinth) {
        const dl = await modrinth.getDownloadUrl(item.s, mcVer);
        if (dl?.ok) {
          const r = await eaglerMods.installFromModrinth({
            slug: item.s, title: item.n || item.s, version: dl.versionNumber || mcVer,
            mcVersion: mcVer, fileName: dl.fileName, downloadUrl: dl.downloadUrl
          });
          if (r?.ok) synced++;
        }
      } else if (item?.id && eaglerMods.list().catalog.some(b => b.id === item.id)) {
        const r = eaglerMods.installBuiltin(item.id);
        if (r?.ok) { eaglerMods.toggle(item.id, true); synced++; }
      } else if (item?.u) {
        const r = await eaglerMods.installFromUrl(item.u);
        if (r?.ok) synced++;
      }
    } catch { /* skip single mod error */ }
  }
  return { ok: true, synced, list: eaglerMods.list() };
});
handle('eagler:mods-toggle', (e, id, enabled) => privateShells.has(e.sender) || !eaglerMods || !profileWritable ? { catalog: [], installed: [] } : eaglerMods.toggle(id, enabled));
handle('eagler:mods-remove', (e, id) => privateShells.has(e.sender) || !eaglerMods || !profileWritable ? { catalog: [], installed: [] } : eaglerMods.remove(id));
handle('eagler:mods-import-file', async (e, opts) => {
  if (privateShells.has(e.sender) || !eaglerMods || !profileWritable) return { error: 'Unavailable' };
  const owner = dialogOwner(e);
  if (!owner) return null;
  const r = await dialog.showOpenDialog(owner, {
    title: 'Import Eaglercraft mod (.js)',
    properties: ['openFile'],
    filters: [{ name: 'JavaScript Mod', extensions: ['js'] }]
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const mcVersion = (opts && typeof opts === 'object' && typeof opts.mcVersion === 'string' && opts.mcVersion.trim())
    ? opts.mcVersion.trim()
    : (eaglerProfiles?.getState?.()?.selectedVersion || undefined);
  return eaglerMods.installFromFile(r.filePaths[0], mcVersion ? { mcVersion } : undefined);
});
handle('eagler:profiles', e => privateShells.has(e.sender) || !eaglerProfiles ? null : eaglerProfiles.getState());
handle('eagler:set-version', (e, versionId) => {
  if (privateShells.has(e.sender) || !eaglerProfiles || !profileWritable) return null;
  const state = eaglerProfiles.setVersion(versionId);
  const custom = state.customUrls?.[state.selectedVersion];
  const url = custom || state.activeVersionInfo?.defaultUrl;
  if (eaglerLan && url) {
    if (url.startsWith('file:')) eaglerLan.configure({ localClientFile: url });
    else eaglerLan.configure({ clientUrl: url, localClientFile: '' });
  }
  return state;
});
handle('eagler:set-version-url', (e, versionId, url) => privateShells.has(e.sender) || !eaglerProfiles || !profileWritable ? null : eaglerProfiles.setVersionUrl(versionId, url));
handle('eagler:save-server', (e, server) => privateShells.has(e.sender) || !eaglerProfiles || !profileWritable ? { error: 'Unavailable' } : eaglerProfiles.saveServer(server));
handle('eagler:remove-server', (e, id) => privateShells.has(e.sender) || !eaglerProfiles || !profileWritable ? null : eaglerProfiles.removeServer(id));
handle('eagler:save-world', (e, world) => privateShells.has(e.sender) || !eaglerProfiles || !profileWritable ? { error: 'Unavailable' } : eaglerProfiles.saveWorld(world));
handle('eagler:remove-world', (e, id) => privateShells.has(e.sender) || !eaglerProfiles || !profileWritable ? null : eaglerProfiles.removeWorld(id));
async function handleInstallEaglerWorld(e, opts = {}) {
  if (privateShells.has(e.sender) || !eaglerLan) return { ok: false, error: 'Unavailable' };
  const resolvedType = typeof opts?.worldType === 'string' && opts.worldType.trim()
    ? opts.worldType.trim()
    : (opts?.skyblock === true ? 'skyblock' : 'default');
  const cleanName = typeof opts?.worldName === 'string' ? opts.worldName.trim() : '';
  if (!cleanName) return { ok: false, error: 'Please enter a world name first.' };
  const rawPlayers = opts?.players ?? opts?.playerCount;
  const cleanOpts = {
    worldType: resolvedType,
    worldName: cleanName,
    version: typeof opts?.version === 'string' && opts.version.trim() ? opts.version.trim() : undefined,
    gamemode: typeof opts?.gamemode === 'string' ? opts.gamemode : 'survival',
    difficulty: typeof opts?.difficulty === 'string' ? opts.difficulty : 'normal',
    allowCheats: Boolean(opts?.allowCheats),
    keepInventory: Boolean(opts?.keepInventory),
    seed: typeof opts?.seed === 'string' ? opts.seed : '',
    overwrite: Boolean(opts?.overwrite),
    ...(Number.isFinite(Number(rawPlayers)) && Number(rawPlayers) > 0 ? { players: Math.floor(Number(rawPlayers)), playerCount: Math.floor(Number(rawPlayers)) } : {}),
    ...(Number.isFinite(Number(opts?.maxPlayers)) && Number(opts.maxPlayers) > 0 ? { maxPlayers: Math.floor(Number(opts.maxPlayers)) } : {}),
    ...(typeof opts?.mapId === 'string' && opts.mapId.trim() ? { mapId: opts.mapId.trim() } : {}),
    ...(typeof opts?.mapName === 'string' && opts.mapName.trim() ? { mapName: opts.mapName.trim() } : {})
  };
  const targetNormVer = cleanOpts.version ? normalizeVersionId(cleanOpts.version, cleanOpts.version) : '';
  const openClients = webContents.getAllWebContents().filter(wc => {
    if (wc.isDestroyed() || wc.getType() !== 'webview' || wc.hostWebContents !== e.sender || wc.session !== session.fromPartition(PART_MAIN) || !isEaglerClientPage(wc.getURL())) return false;
    if (!targetNormVer) return true;
    const detected = detectEaglerVersionFromUrl(wc.getURL(), cleanOpts.version);
    return normalizeVersionId(detected, detected) === targetNormVer;
  });
  if (!openClients.length) {
    pendingWorldInstalls.set(e.sender, cleanOpts);
    return { ok: true, pending: true, worldName: cleanOpts.worldName, worldType: cleanOpts.worldType };
  }
  let result = { ok: false, error: 'Could not install Eaglercraft world' };
  for (const wc of openClients) {
    result = await installWorldIntoWebContents(wc, cleanOpts);
    if (result.ok) break;
  }
  return result;
}
handle('eagler:install-world', (e, opts) => handleInstallEaglerWorld(e, opts));
handle('eagler:install-skyblock-world', (e, opts) => handleInstallEaglerWorld(e, { ...(opts || {}), worldType: 'skyblock', skyblock: true }));
handle('roblox:friends', (e, force) => privateShells.has(e.sender) || !robloxFriends ? { signedIn: false, user: null, friends: [], warning: 'Unavailable in private windows.' } : robloxFriends.getFriends({ force: !!force }));
handle('modrinth:search', (e, opts) => privateShells.has(e.sender) || !modrinth ? { ok: false, mods: [], warning: 'Unavailable in private windows.' } : modrinth.search(opts || {}));
handle('modrinth:download', (e, slug, version) => privateShells.has(e.sender) || !modrinth ? { ok: false, error: 'Unavailable' } : modrinth.getDownloadUrl(slug, version));
handle('eagler:pick-file', async e => {
  if (privateShells.has(e.sender) || !eaglerLan) return null;
  const owner = dialogOwner(e);
  if (!owner) return null;
  const r = await dialog.showOpenDialog(owner, {
    title: 'Choose Eaglercraft HTML file',
    properties: ['openFile'],
    filters: [{ name: 'HTML files', extensions: ['html', 'htm'] }]
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const ext = path.extname(r.filePaths[0]).toLowerCase();
  if (ext !== '.html' && ext !== '.htm') return null;
  return pathToFileURL(r.filePaths[0]).href;
});
handle('ext:list', () => extensions ? extensions.installed() : []);
handle('ext:install-store', async (event, input) => {
  const owner = BrowserWindow.fromWebContents(event.sender);
  const download = id => downloadStorePackage(net, session.fromPartition(PART_MAIN), id, process.versions.chrome);
  async function authorize(manifest, id) {
    if (!owner || owner.isDestroyed()) return false;
    const access = [
      ...[manifest.permissions, manifest.host_permissions, manifest.optional_permissions, manifest.optional_host_permissions]
        .flatMap(value => Array.isArray(value) ? value : []),
      ...(Array.isArray(manifest.content_scripts) ? manifest.content_scripts.flatMap(script => script?.matches || []) : [])
    ].filter(value => typeof value === 'string');
    const permissions = [...new Set(access)].sort((a, b) =>
      Number(b === '<all_urls>') - Number(a === '<all_urls>') || a.localeCompare(b));
    const shown = permissions.slice(0, 15).map(value => value.replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 180));
    if (permissions.length > shown.length) shown.push('… and ' + (permissions.length - shown.length) + ' more');
    const decision = await dialog.showMessageBox(owner, {
      type: 'question',
      message: 'Install the verified Chrome Web Store extension?',
      detail: manifest.name.replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 180) + '\n' + id + '\n\n' +
        (shown.length ? 'Declared permissions and site access:\n' + shown.join('\n') : 'No declared permissions or site access.'),
      buttons: ['Cancel', 'Install'],
      defaultId: 0,
      cancelId: 0
    });
    return decision.response === 1 && !owner.isDestroyed();
  }
  try {
    const extension = await extensions.installFromStore(input, download, authorize);
    return extension ? { ok: true, ext: extension } : null;
  } catch (error) {
    return { error: error.message };
  }
});
handle('ext:install-folder', async (e) => {
  const owner = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(owner, { title: 'Choose an unpacked extension folder', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0] || owner.isDestroyed()) return null;
  const decision = await dialog.showMessageBox(owner, {
    type: 'warning',
    title: 'Load an unpacked extension?',
    message: 'Only load developer extensions you trust.',
    detail: r.filePaths[0],
    buttons: ['Cancel', 'Load extension'],
    defaultId: 0,
    cancelId: 0
  });
  if (decision.response !== 1 || owner.isDestroyed()) return null;
  try { return { ok: true, ext: await extensions.installUnpacked(r.filePaths[0]) }; } catch (e) { return { error: e.message }; }
});
handle('ext:remove', (_e, id) => extensions.remove(id));

handle('app:info', () => ({
  version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome,
  node: process.versions.node, platform: process.platform, perf: PERF, windows10: lightGlassSupported(),
  linuxDisplays: IS_LINUX ? linuxDisplays : undefined,
  errorReportingAvailable: !!reportEndpoint,
  errorReportingEnabled: reportingEnabled
}));
handle('error-reporting:preference', (_e, enabled) => {
  if (typeof enabled !== 'boolean') return { ok: false };
  try {
    fs.mkdirSync(reportDirectory, { recursive: true });
    writeAtomic(reportPreference, JSON.stringify(enabled));
  } catch { return { ok: false }; }
  reportingEnabled = enabled;
  if (enabled) startWindowsCrashWatch();
  else stopWindowsCrashWatch();
  errorReporting.refreshPreference();
  send('error-reporting:changed', enabled);
  return { ok: true, enabled };
});
handle('app:graphics', () => {
  const features = gpuInfoReady ? app.getGPUFeatureStatus() : {};
  return {
    display: IS_LINUX ? app.commandLine.getSwitchValue('ozone-platform') || 'auto' : '',
    software: SOFTWARE_RENDERING || app.commandLine.hasSwitch('disable-gpu'),
    compositing: features.gpu_compositing, raster: features.rasterization, video: features.video_decode
  };
});
const { updatePackages } = require('./lib/release-packages');
const updateTargets = updatePackages(process.platform, process.arch);
let availableUpdate;
let updateCheckInFlight;
let downloadingUpdate = false;

async function checkLatestUpdate() {
  if (proxyBlocked) return { error: 'Web requests are blocked until the proxy is ready.' };
  try {
    const keyFile = path.join(__dirname, 'lib', 'update-public-key.json');
    const trust = app.isPackaged && fs.existsSync(keyFile) ? require(keyFile) : null;
    const { checkForUpdate } = require('./lib/update-check');
    const update = await checkForUpdate(net, session.fromPartition(PART_MAIN), app.getVersion(), trust, updateTargets.map(([target]) => target));
    availableUpdate = update.assets ? update : null;
    if (update.upToDate) return update;
    const packages = updateTargets.filter(([target]) => update.assets?.[target]).map(([target, label]) => ({ target, label }));
    return { version: update.version, packages, releaseUrl: update.releaseUrl, prerelease: update.prerelease, verification: update.verification };
  } catch (error) {
    availableUpdate = null;
    if (error.code === 'GITHUB_RATE_LIMIT') return { error: 'GitHub rate-limited update checks. Try again later.' };
    return { error: 'Could not verify the latest release.' };
  }
}

function requestUpdateCheck() {
  if (!updateCheckInFlight) {
    updateCheckInFlight = checkLatestUpdate().finally(() => { updateCheckInFlight = null; });
  }
  return updateCheckInFlight;
}

async function notifyStartupUpdate() {
  // Use the browsing session only after its startup proxy policy has settled.
  const pendingProxy = proxyQueue;
  await pendingProxy;
  if (pendingProxy !== proxyQueue || !alive() || proxyBlocked) return;
  const update = await requestUpdateCheck();
  if (update.releaseUrl && !proxyBlocked) sendTo(win, 'app:update-available', update);
}

handle('app:check-update', requestUpdateCheck);
handle('app:download-update', async (e, target) => {
  const update = availableUpdate;
  if (!updateTargets.some(([id]) => id === target) || !update?.assets[target]) return { error: 'Check for updates again first.' };
  if (downloadingUpdate) return { error: 'An update download is already in progress.' };
  if (proxyBlocked) return { error: 'Web requests are blocked until the proxy is ready.' };
  downloadingUpdate = true;
  try {
    const owner = BrowserWindow.fromWebContents(e.sender);
    const name = update.assets[target].name;
    const result = await dialog.showSaveDialog(owner, {
      title: 'Save Nexio update',
      defaultPath: path.join(app.getPath('downloads'), name),
      filters: [{ name: 'Nexio update package', extensions: [path.extname(name).slice(1)] }]
    });
    if (result.canceled || !result.filePath || !trusted(e) || availableUpdate !== update) return { canceled: true };
    if (proxyBlocked) return { error: 'Web requests are blocked until the proxy is ready.' };
    const { downloadUpdate } = require('./lib/update-check');
    await downloadUpdate(net, session.fromPartition(PART_MAIN), update, target, result.filePath);
    return { saved: true };
  } catch (error) {
    if (error.code === 'EEXIST') return { error: 'That file already exists. Choose a different name.' };
    return { error: 'Could not download and verify the update. Choose a local folder and try again.' };
  } finally {
    downloadingUpdate = false;
  }
});

/* ------------------------------------------------------------------ */
/*  Import from other browsers                                        */
/* ------------------------------------------------------------------ */
const HOME = () => app.getPath('home');
const L = () => process.env.LOCALAPPDATA || '';
const R = () => process.env.APPDATA || '';
const CFG = () => process.env.XDG_CONFIG_HOME || path.join(HOME(), '.config');
const CHROMIUM_BROWSERS = IS_WIN ? [
  ['chrome', 'Google Chrome', () => path.join(L(), 'Google', 'Chrome', 'User Data')],
  ['edge', 'Microsoft Edge', () => path.join(L(), 'Microsoft', 'Edge', 'User Data')],
  ['brave', 'Brave', () => path.join(L(), 'BraveSoftware', 'Brave-Browser', 'User Data')],
  ['vivaldi', 'Vivaldi', () => path.join(L(), 'Vivaldi', 'User Data')],
  ['chromium', 'Chromium', () => path.join(L(), 'Chromium', 'User Data')],
  ['opera', 'Opera', () => path.join(R(), 'Opera Software', 'Opera Stable'), true],
  ['operagx', 'Opera GX', () => path.join(R(), 'Opera Software', 'Opera GX Stable'), true]
] : IS_MAC ? [
  ['chrome', 'Google Chrome', () => path.join(app.getPath('appData'), 'Google', 'Chrome')],
  ['edge', 'Microsoft Edge', () => path.join(app.getPath('appData'), 'Microsoft Edge')],
  ['brave', 'Brave Browser', () => path.join(app.getPath('appData'), 'BraveSoftware', 'Brave-Browser')],
  ['chromium', 'Chromium', () => path.join(app.getPath('appData'), 'Chromium')],
  ['vivaldi', 'Vivaldi', () => path.join(app.getPath('appData'), 'Vivaldi')],
  ['opera', 'Opera', () => path.join(app.getPath('appData'), 'com.operasoftware.Opera'), true],
  ['operagx', 'Opera GX', () => path.join(app.getPath('appData'), 'com.operasoftware.OperaGX'), true]
] : [
  ['chrome', 'Google Chrome', () => path.join(CFG(), 'google-chrome')],
  ['chromium', 'Chromium', () => path.join(CFG(), 'chromium')],
  ['edge', 'Microsoft Edge', () => path.join(CFG(), 'microsoft-edge')],
  ['brave', 'Brave', () => path.join(CFG(), 'BraveSoftware', 'Brave-Browser')],
  ['vivaldi', 'Vivaldi', () => path.join(CFG(), 'vivaldi')],
  ['opera', 'Opera', () => path.join(CFG(), 'opera'), true]
];
const profileStat = file => fs.promises.stat(file).catch(() => null);
async function chromiumProfiles(root, single) {
  const hasData = async dir => (await Promise.all(['Bookmarks', 'History'].map(file => profileStat(path.join(dir, file))))).some(stat => stat?.isFile());
  if (single) return await hasData(root) ? [{ dir: root, name: 'Default' }] : [];
  const dirs = await fs.promises.readdir(root, { withFileTypes: true }).catch(() => []);
  const candidates = dirs.filter(d => d.isDirectory() && /^(Default|Profile \d+)$/.test(d.name));
  if (!candidates.length) return [];
  let names = {};
  try { names = JSON.parse(await fs.promises.readFile(path.join(root, 'Local State'), 'utf8')).profile.info_cache || {}; } catch { }
  const profiles = await Promise.all(candidates.map(async ({ name }) => {
    const dir = path.join(root, name);
    return await hasData(dir) ? { dir, name: names[name]?.name || name } : null;
  }));
  return profiles.filter(Boolean);
}
async function firefoxProfiles() {
  const roots = IS_WIN ? [path.join(R(), 'Mozilla', 'Firefox', 'Profiles')]
    : IS_MAC ? [path.join(app.getPath('appData'), 'Firefox', 'Profiles')]
    : [path.join(HOME(), '.mozilla', 'firefox'), path.join(HOME(), 'snap', 'firefox', 'common', '.mozilla', 'firefox'), path.join(HOME(), '.var', 'app', 'org.mozilla.firefox', '.mozilla', 'firefox')];
  const out = [];
  for (const root of roots) {
    const dirs = await fs.promises.readdir(root, { withFileTypes: true }).catch(() => []);
    const profiles = await Promise.all(dirs.filter(d => d.isDirectory()).map(async ({ name }) => {
      const dir = path.join(root, name);
      const stat = await profileStat(path.join(dir, 'places.sqlite'));
      return stat?.isFile() ? { dir, name: name.replace(/^[^.]+\./, ''), mtime: stat.mtimeMs } : null;
    }));
    out.push(...profiles.filter(Boolean));
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}
function withDbCopy(file, fn) {
  const tmp = fs.mkdtempSync(path.join(app.getPath('temp'), 'nexio-import-'));
  const dst = path.join(tmp, 'db.sqlite');
  try {
    fs.copyFileSync(file, dst);
    for (const ext of ['-wal', '-shm']) if (fs.existsSync(file + ext)) fs.copyFileSync(file + ext, dst + ext);
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(dst, { readOnly: false });
    try { return fn(db); } finally { db.close(); }
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { } }
}
const { isWebBookmark: okUrl, readChromiumBookmarks, readBookmarkHtml } = require('./lib/bookmark-import');
const importSources = new WeakMap();
handle('import:detect', async e => {
  const chromium = CHROMIUM_BROWSERS.map(async ([id, browser, root, single]) => (await chromiumProfiles(root(), single))
    .map(p => ({ id, browser, profile: p.name, dir: p.dir, kind: 'chromium' })));
  const firefox = firefoxProfiles().then(profiles => profiles.map(p =>
    ({ id: 'firefox', browser: 'Firefox', profile: p.name, dir: p.dir, kind: 'firefox' })));
  const out = (await Promise.all([...chromium, firefox])).flat();
  importSources.set(e.sender, out);
  return out.map((s, i) => ({ ...s, idx: i, dir: undefined }));
});
handle('import:run', (e, idx, what) => {
  const src = importSources.get(e.sender)?.[idx]; // only folders detected for this window
  const res = { bookmarks: [], history: [], errors: [] };
  if (!src) { res.errors.push('Unknown browser'); return res; }
  try {
    if (src.kind === 'chromium') {
      if (what.bookmarks) {
        try {
          const j = JSON.parse(fs.readFileSync(path.join(src.dir, 'Bookmarks'), 'utf8'));
          res.bookmarks = readChromiumBookmarks(j);
        } catch (e) { res.errors.push('Bookmarks: ' + e.message); }
      }
      if (what.history) {
        try {
          res.history = withDbCopy(path.join(src.dir, 'History'), db =>
            db.prepare('SELECT url, title, CAST(last_visit_time / 1000 - 11644473600000 AS INTEGER) AS t FROM urls WHERE hidden = 0 ORDER BY last_visit_time DESC LIMIT 5000').all()
              .filter(r => okUrl(r.url)).map(r => ({ url: r.url, title: r.title || r.url, time: Number(r.t) })));
        } catch (e) { res.errors.push('History: ' + e.message); }
      }
    } else if (src.kind === 'firefox') {
      withDbCopy(path.join(src.dir, 'places.sqlite'), db => {
        if (what.bookmarks) {
          const folders = new Map(db.prepare('SELECT id, title, parent FROM moz_bookmarks WHERE type = 2').all().map(folder => [folder.id, folder]));
          res.bookmarks = db.prepare("SELECT b.title AS title, b.parent AS parent, p.url AS url FROM moz_bookmarks b JOIN moz_places p ON b.fk = p.id WHERE b.type = 1 AND p.url LIKE 'http%' ORDER BY b.position").all().filter(r => okUrl(r.url)).map(r => {
            const folderPath = [];
            const seen = new Set();
            for (let folder = folders.get(r.parent); folder && !seen.has(folder.id) && seen.size < 50; folder = folders.get(folder.parent)) {
              seen.add(folder.id);
              if (folder.title) folderPath.unshift(folder.title);
            }
            return { title: r.title || r.url, url: r.url, folderPath };
          });
        }
        if (what.history) res.history = db.prepare('SELECT url, title, CAST(last_visit_date / 1000 AS INTEGER) AS t FROM moz_places WHERE last_visit_date IS NOT NULL ORDER BY last_visit_date DESC LIMIT 5000').all().filter(r => okUrl(r.url)).map(r => ({ url: r.url, title: r.title || r.url, time: Number(r.t) }));
      });
    }
  } catch (e) { res.errors.push(e.message); }
  return res;
});
handle('import:html', async e => {
  const owner = dialogOwner(e);
  if (!owner) return null;
  const r = await dialog.showOpenDialog(owner, { title: 'Import bookmarks file', properties: ['openFile'], filters: [{ name: 'Bookmarks HTML', extensions: ['html', 'htm'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    const html = fs.readFileSync(r.filePaths[0], 'utf8');
    return { bookmarks: readBookmarkHtml(html), history: [], errors: [] };
  } catch (err) {
    return { bookmarks: [], history: [], errors: ['Bookmarks file: ' + (err?.message || 'Could not read file')] };
  }
});

/* ------------------------------------------------------------------ */
/*  Boot                                                               */
/* ------------------------------------------------------------------ */
if (!gotLock) {
  app.quit();
} else {
  const openFromSystem = urls => {
    if (!alive() || win.webContents.isLoadingMainFrame()) {
      pendingOpen.push(...urls);
      if (!alive() && profileWritable) createWindow();
      return;
    } // never leave a launch with nothing on screen
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
    for (const url of urls) openTab(url);
  };
  app.on('second-instance', (_e, argv, cwd) => openFromSystem(urlsFromArgv(argv.slice(app.isPackaged ? 1 : 2), cwd)));
  if (IS_MAC) {
    for (const [event, scheme] of [['open-url', /^https?:\/\//i], ['open-file', /^\//]]) {
      app.on(event, (e, value) => {
        e.preventDefault();
        if (scheme.test(value)) openFromSystem(urlsFromArgv([value]));
      });
    }
  }

  app.whenReady().then(async () => {
    if (IS_MAC) {
      Menu.setApplicationMenu(Menu.buildFromTemplate([
        { role: 'appMenu' },
        { role: 'editMenu' },
        { role: 'windowMenu' }
      ]));
    }
    try {
      const recovered = !profileLoaded && profileBackups.recover();
      if (!profileLoaded && !recovered && fs.existsSync(DATA_FILE())) throw new Error('The active profile could not be read');
      if (recovered) store = recovered;
      const legacyGoogle = Object.hasOwn(store, 'googleAccount');
      delete store.googleAccount;
      profileWritable = true;
      if ((recovered || legacyGoogle) && !saveStore(true)) throw new Error('Could not save the recovered profile');
    } catch {
      profileWritable = false;
      errorReporting.record('startup-failure', 'profile-unavailable', { scheduleUpload: false });
      await dialog.showMessageBox({
        type: 'error', message: 'Nexio could not open the browsing profile.',
        detail: 'Your files were kept. A readable profile or backup is needed. If your operating-system keyring is locked, unlock it and reopen Nexio.'
      });
      stopWindowsCrashWatch();
      app.exit(1);
      return;
    }
    try {
      profileBackups.migrateLegacy(error => log('Could not encrypt an older backup', error.code || error.name));
      if (profileLoaded || fs.existsSync(DATA_FILE())) backupNow();
    } catch (error) {
      log('Could not inspect the profile backup folder', error.code || error.name);
    }
    migrateMediaPermissions(store.perms);
    proxyEnabled = !!settings().vpn?.enabled;
    torPrivacy = proxyEnabled && settings().vpn.mode === 'tor';
    proxyBlocked = proxyEnabled;
    app.userAgentFallback = cleanUA(app.userAgentFallback);
    // the Nexio window itself only gets the permissions it needs (installed fonts for the font picker)
    const SHELL_PERMS = new Set(['local-fonts', 'clipboard-sanitized-write', 'clipboard-read']);
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => cb(SHELL_PERMS.has(perm) && isShell(wc) && details?.isMainFrame !== false));
    session.defaultSession.setPermissionCheckHandler((wc, perm, _origin, details) => SHELL_PERMS.has(perm) && isShell(wc) && details?.isMainFrame !== false);
    vault = createVault({
      file: path.join(app.getPath('userData'), 'vault.bin'), safeStorage, log,
      onProtected: () => slopReact(BrowserWindow.getFocusedWindow() || win, 'vault')
    });
    if (reportEndpoint && !IS_WIN && settings().passwordManager !== false && !vault.available()) {
      errorReporting.record('keyring-failure', 'secure-storage-unavailable');
    }
    setupSession(session.fromPartition(PART_MAIN));
    setupSession(session.fromPartition(PART_INCOG), { privateSession: true });
    setupSession(session.fromPartition(PART_GOOGLE), { privateSession: true, google: true });
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (_details, cb) => cb({ cancel: proxyBlocked }));
    createWindow();
    errorReporting.refreshPreference();
    if (!DEV_PROFILE) {
      win.webContents.once('did-finish-load', () => {
        setTimeout(() => { void notifyStartupUpdate(); }, 2500).unref();
      });
    }
    // after the window: the cache loads asynchronously and a list refresh parses on a worker thread
    initProtection();
    if (proxyEnabled) configureProxy(settings().vpn);
    extensions = createExtensions({
      dir: path.join(app.getPath('userData'), 'verified-extensions'),
      getSession: () => session.fromPartition(PART_MAIN),
      getStore: () => store, save: () => saveStore(), log
    });
    extensions.loadAll().catch(() => { });
    const userDataDir = app.getPath('userData');
    const eaglerDir = path.join(userDataDir, 'addons', 'eaglercraft-lan');
    const legacyFriendsFile = path.join(eaglerDir, 'gaming-friends.json');
    const friendsFile = path.join(userDataDir, 'gaming-friends.json');
    try {
      if (!fs.existsSync(friendsFile) && fs.existsSync(legacyFriendsFile)) {
        fs.copyFileSync(legacyFriendsFile, friendsFile);
      }
    } catch { }
    const mainFetch = (url, init) => session.fromPartition(PART_MAIN).fetch(url, init);
    gamingFriends = createGamingFriends({
      userDataPath: userDataDir,
      log,
      onChange: state => {
        broadcastToShells('gaming-friends:state', state);
      }
    });
    eaglerLan = createEaglerLan({
      dir: eaglerDir,
      fetchFn: mainFetch,
      canUseLan: () => !proxyEnabled && !proxyBlocked,
      onChange: state => {
        broadcastToShells('eagler:state', state);
        const peers = Array.isArray(state?.peers) ? state.peers : (eaglerLan?.getPeers?.() || []);
        try { gamingFriends?.mergeLanPresence?.(peers); } catch { }
        broadcastToShells('eagler:lan-peers', peers);
      },
      onJoinRequest: req => {
        broadcastToShells('eagler:lan-join-request', req);
      },
      onJoinResponse: res => {
        broadcastToShells('eagler:lan-join-response', res);
      },
      onFriendRequest: req => {
        try {
          const res = gamingFriends?.receiveFriendRequest?.(req);
          if (res?.ok && res.autoAccepted) {
            notifyLanFriendResponse([req.requestId, req.fromPeerId, req.fromUsername], true, req.requestId);
          }
        } catch { }
      },
      onFriendResponse: res => {
        try { gamingFriends?.receiveFriendResponse?.(res); } catch { }
      },
      log
    });
    try {
      const savedName = gamingFriends.getAccount()?.username;
      const lanName = eaglerLan.status()?.username || eaglerLan.status()?.playerName;
      if (savedName && savedName !== lanName) {
        if (typeof eaglerLan.setUsername === 'function') eaglerLan.setUsername(savedName);
        else eaglerLan.configure({ playerName: savedName });
      }
    } catch { }
    eaglerMods = createEaglerMods({ dir: path.join(eaglerDir, 'mods'), fetchFn: mainFetch, log });
    eaglerProfiles = createEaglerProfiles({ dir: eaglerDir, log });
    robloxFriends = createRobloxFriends({
      fetchFn: (url, init) => session.fromPartition(PART_MAIN).fetch(url, { ...init, credentials: 'include' }),
      canFetch: () => !proxyBlocked && !torPrivacy,
      log
    });
    modrinth = createModrinthClient({
      fetchFn: mainFetch,
      canFetch: () => !proxyBlocked,
      log
    });
  }).catch(error => {
    errorReporting.record('startup-failure', 'initialization-failed', { scheduleUpload: false });
    stopWindowsCrashWatch();
    console.error(error);
    app.exit(1);
  });

  app.on('window-all-closed', () => shutdown());
  app.on('before-quit', () => { torShuttingDown = true; eaglerLan?.close(); stopTor(); extensions?.close(); saveStore(true); });
  app.on('will-quit', () => { eaglerLan?.close(); stopWindowsCrashWatch(); });
}
