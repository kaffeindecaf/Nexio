'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio — browser shell (renderer)
   ===================================================================== */
const api = window.emi;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));

window.addEventListener('error', e => {
  console.error('[nexio-shell] Error:', e.message || e.error);
});
window.addEventListener('unhandledrejection', e => {
  console.error('[nexio-shell] Unhandled rejection:', e.reason instanceof Error ? e.reason.message : String(e.reason));
});

/* ------------------------------------------------------------ icons */
const I = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  fwd: '<path d="M9 18l6-6-6-6"/>',
  up: '<path d="M18 15l-6-6-6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  reload: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  min: '<path d="M5 12h14"/>',
  max: '<rect x="5" y="5" width="14" height="14" rx="1.5"/>',
  restore: '<rect x="4" y="8" width="12" height="12" rx="1.5"/><path d="M8 8V5.5A1.5 1.5 0 0 1 9.5 4H18.5A1.5 1.5 0 0 1 20 5.5V14.5A1.5 1.5 0 0 1 18.5 16H16"/>',
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.06 6.2L12 17.3l-5.56 2.9 1.06-6.2L3 9.6l6.2-.9z"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.4 8.3-8 9-4.6-.7-8-4-8-9V6z"/>',
  shieldcheck: '<path d="M12 3l8 3v6c0 5-3.4 8.3-8 9-4.6-.7-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  menu: '<circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="19" r="1.2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  history: '<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 3"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  incog: '<path d="M2 11h20M5 11l2.2-6.2A1 1 0 0 1 8.4 4h7.2a1 1 0 0 1 1.2.8L19 11"/><circle cx="7" cy="16.5" r="3"/><circle cx="17" cy="16.5" r="3"/><path d="M10 16.5c1.3-.8 2.7-.8 4 0"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  pip: '<rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="11" width="8" height="7" rx="1"/>',
  command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
  zoomin: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M11 8v6M8 11h6"/>',
  zoomout: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M8 11h6"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  code: '<path d="M8 6l-6 6 6 6M16 6l6 6-6 6"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A4.7 4.7 0 0 0 21 9.7C21 5.9 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7" r="1"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
  tabs: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M7 7V5a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v2"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  newtab: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 9v6M9 12h6"/>',
  volume: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  mute: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>',
  wifioff: '<path d="M2 8.8a15 15 0 0 1 4.2-2.5M10.7 5.1A15 15 0 0 1 22 8.8M5 12.5a10 10 0 0 1 4.6-2.3M16.6 10.7A10 10 0 0 1 19 12.5M8.5 16a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/>',
  duplicate: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M14.5 12v5M12 14.5h5M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
  reset: '<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  import: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
  google: '<path d="M20.5 12.2c0-.6-.1-1.2-.2-1.8H12v3.4h4.8a4.1 4.1 0 0 1-1.8 2.7"/><path d="M15 16.5A6.5 6.5 0 1 1 16.4 7.6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  gauge: '<path d="M4 18a9 9 0 1 1 16 0"/><path d="M12 13l4-5"/>'
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[n] || I.globe}</svg>`;
let logoSeq = 0;
// globe with a slanted E cut out + an orbit ring (back half hidden behind the globe, front half on top)
function logoSvg() {
  const id = 'lg' + (++logoSeq);
  const orbit = 'cx="32" cy="32" rx="29" ry="13" transform="rotate(-20 32 32)" fill="none"';
  return '<svg class="emi-logo" viewBox="0 0 64 64"><defs>'
    + '<clipPath id="' + id + 'b"><rect x="-20" y="-20" width="104" height="52" transform="rotate(-20 32 32)"/></clipPath>'
    + '<clipPath id="' + id + 'f"><rect x="-20" y="32" width="104" height="52" transform="rotate(-20 32 32)"/></clipPath>'
    + '<mask id="' + id + 'm" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><rect width="64" height="64" fill="#fff"/>'
    + '<g fill="#000" transform="skewX(-10) translate(5 0)"><rect x="21" y="21" width="5" height="18" rx=".6"/><rect x="36" y="21" width="5" height="18" rx=".6"/><path d="M21 21h5.4l14.6 18h-5.4z"/></g>'
    + '<ellipse ' + orbit + ' stroke="#000" stroke-width="6.4" clip-path="url(#' + id + 'f)"/></mask></defs>'
    + '<ellipse class="lg-orbit lg-back" ' + orbit + ' stroke="currentColor" stroke-width="2.6" clip-path="url(#' + id + 'b)"/>'
    + '<circle class="lg-globe" cx="32" cy="32" r="19" fill="currentColor" mask="url(#' + id + 'm)"/>'
    + '<ellipse class="lg-orbit lg-front" ' + orbit + ' stroke="currentColor" stroke-width="2.6" stroke-linecap="round" clip-path="url(#' + id + 'f)"/></svg>';
}
function hydrateIcons(root = document) {
  $$('i[data-ic]', root).forEach(el => {
    const t = document.createElement('template');
    t.innerHTML = icon(el.dataset.ic, el.className);
    el.replaceWith(t.content.firstChild);
  });
  $$('[data-logo]', root).forEach(el => { el.innerHTML = logoSvg(); });
}

/* ------------------------------------------------------------ data */
const ENGINES = {
  google: { name: 'Google', url: 'https://www.google.com/search?q=%s' },
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
  duckduckgoLite: { name: 'DuckDuckGo Lite', url: 'https://lite.duckduckgo.com/lite/?q=%s' },
  bing: { name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
  brave: { name: 'Brave Search', url: 'https://search.brave.com/search?q=%s' },
  startpage: { name: 'Startpage', url: 'https://www.startpage.com/do/search?q=%s' },
  ecosia: { name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s' },
  youtube: { name: 'YouTube', url: 'https://www.youtube.com/results?search_query=%s' }
};

const THEMES = {
  xeno: { name: 'Xeno Dark', bg: '#0b0b0c', panel: '#121214', panel2: '#1a1a1d', border: '#27272c', text: '#ececee', muted: '#85858f', accent: '#ffffff' },
  midnight: { name: 'Midnight', bg: '#0a0e1a', panel: '#0f1526', panel2: '#162036', border: '#223052', text: '#e6ecff', muted: '#7d8bb3', accent: '#5b8cff' },
  purple: { name: 'Purple Haze', bg: '#0d0a14', panel: '#14101e', panel2: '#1d172b', border: '#2e2445', text: '#efe9ff', muted: '#9285b3', accent: '#a874ff' },
  crimson: { name: 'Crimson', bg: '#0f0a0b', panel: '#170f11', panel2: '#221517', border: '#3a1d22', text: '#f5e9ea', muted: '#a07a80', accent: '#ff3b5c' },
  matrix: { name: 'Matrix', bg: '#040805', panel: '#08110a', panel2: '#0d1b10', border: '#163a1d', text: '#c8ffd4', muted: '#5f9a6c', accent: '#22ff66' },
  ocean: { name: 'Ocean', bg: '#06101a', panel: '#0a1824', panel2: '#102233', border: '#173650', text: '#e2f3ff', muted: '#6f93ad', accent: '#1fd1ff' },
  sunset: { name: 'Sunset', bg: '#120c08', panel: '#1a120c', panel2: '#251a11', border: '#3d2a1a', text: '#fff1e6', muted: '#b08f73', accent: '#ff8a3d' },
  sakura: { name: 'Sakura', bg: '#140c11', panel: '#1c1118', panel2: '#26172080', border: '#3d2533', text: '#ffeaf4', muted: '#b0879c', accent: '#ff7ab8' },
  mono: { name: 'Graphite', bg: '#1b1b1d', panel: '#232326', panel2: '#2c2c30', border: '#3a3a40', text: '#f0f0f2', muted: '#9a9aa4', accent: '#c8c8d0' },
  light: { name: 'Light', bg: '#f3f3f5', panel: '#ffffff', panel2: '#ececf0', border: '#d9d9e0', text: '#16161a', muted: '#6b6b76', accent: '#4f46e5' },
  paper: { name: 'Paper', bg: '#f5f1e8', panel: '#fffdf7', panel2: '#efe8da', border: '#ddd3bf', text: '#2b261d', muted: '#857a66', accent: '#c2410c' },
  p5: { name: 'P5R Phantom', bg: '#0a0a0a', panel: '#121212', panel2: '#1c1c1c', border: '#e60012', text: '#ffffff', muted: '#ff8c95', accent: '#e60012', style: 'p5' }
};
const THEME_STYLES = { p5: 'p5' };
THEMES.sakura.panel2 = '#261720';

const DEFAULT_SETTINGS = {
  theme: 'xeno', colors: { ...THEMES.xeno },
  radius: 8, font: 'Segoe UI', monoUrl: false, uiScale: 100,
  animSpeed: 1, splash: true, glow: false, blur: 'light', ntBlobs: false, ntGrid: false, ripple: false,
  toolbarLabels: false, showBookmarksBar: true, showStatusBar: true, tabWidth: 190, compact: false,
  searchEngine: 'google', homepage: 'emi://newtab', startup: 'newtab',
  adblock: true, blockTrackingPings: true, dnt: true,
  slop: false, slopSound: false, slopFacts: true, slopPython: false, slopPythonStep: 0,
  askDownload: false, closeWindowOnLastTab: false,
  sleepMinutes: 15, lazyRestore: true, pauseWhenUnfocused: true, tabPreviews: true, tabPreviewImages: 'auto',
  linuxDisplayBackend: 'auto', closeAnimation: true, incognitoTheme: true,
  greeting: '', showClock: false, clock24: true, ntBg: '',
  speedDial: [
    { t: 'YouTube', u: 'https://www.youtube.com' },
    { t: 'Google', u: 'https://www.google.com' },
    { t: 'GitHub', u: 'https://github.com' },
    { t: 'Reddit', u: 'https://www.reddit.com' },
    { t: 'Wikipedia', u: 'https://www.wikipedia.org' },
    { t: 'Twitch', u: 'https://www.twitch.tv' },
    { t: 'Discord', u: 'https://discord.com/app' },
    { t: 'Roblox', u: 'https://www.roblox.com' }
  ],
  customCss: '/* Your own CSS — applied live to Nexio.\n   Example:\n.tab.active { border-color: var(--accent); }\n*/\n',
  vpn: { enabled: false, mode: 'tor', torConnection: 'auto', torBridges: '', type: 'socks5', host: '', port: '', bypass: '' }
};

const S = {
  settings: null, bookmarks: [], bookmarkFolders: [], history: [], downloads: [], closed: [],
  blocked: 0, vpnBusy: false, vpnError: null, ip: null, torAvailable: false, torBridgeAvailable: false,
  torProgress: null, torRoute: null, torFallbackReason: null, info: {}
};

// merges only own fields of plain objects and never follows prototype keys, so an imported
// or synced settings object can't reach inherited state (NX-08)
const MERGE_SKIP = new Set(['__proto__', 'prototype', 'constructor']);
const isPlainObj = v => !!v && typeof v === 'object' && !Array.isArray(v) && [Object.prototype, null].includes(Object.getPrototypeOf(v));
function deepMerge(base, add) {
  if (!isPlainObj(add)) return base;
  for (const k of Object.keys(add)) {
    if (MERGE_SKIP.has(k)) continue;
    if (isPlainObj(add[k]) && Object.hasOwn(base, k) && isPlainObj(base[k])) deepMerge(base[k], add[k]);
    else Object.defineProperty(base, k, { value: add[k], writable: true, enumerable: true, configurable: true });
  }
  return base;
}
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
function setPath(o, p, v) { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => (a[k] ??= {}), o)[last] = v; }

const timers = {}, pending = {};
function debounce(key, fn, ms = 300) {
  clearTimeout(timers[key]);
  pending[key] = fn;
  timers[key] = setTimeout(() => { delete pending[key]; fn(); }, ms);
}
function flushSaves() {
  for (const k of Object.keys(pending)) { clearTimeout(timers[k]); const f = pending[k]; delete pending[k]; try { f(); } catch { } }
}
const saveSettings = () => debounce('settings', () => api.storeSet('settings', S.settings));
const saveBookmarks = () => api.storeSet('bookmarks', { entries: S.bookmarks, folders: S.bookmarkFolders });
const HISTORY_LIMIT = 5000;
const saveHistory = () => debounce('history', () => api.storeSet('history', S.history.slice(0, HISTORY_LIMIT)), 800);
function clearBrowsingHistory() {
  S.history = [];
  clearTabTimeline();
  api.storeSet('history', S.history);
  return api.siteGraph.edit('', 'clear', {});
}
const saveSession = () => {
  scheduleTabTimeline();
  debounce('session', () => api.storeSet('session', tabs.filter(t => !t.incognito && !t.google).map(t => t.url).filter(Boolean)), 500);
};
let hadPrivateTabs = false;
function reportPrivateTabs() {
  const open = !!S.win?.incognito || tabs.some(t => t.incognito);
  if (open === hadPrivateTabs) return;
  hadPrivateTabs = open;
  api.privateTabs(open);
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const dur = ms => ms * (reducedMotion.matches ? 0 : S.settings?.animSpeed ?? 1);
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const fmtBytes = b => { if (!b || b < 0) return '0 B'; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; } return `${b.toFixed(i ? 1 : 0)} ${u[i]}`; };

/* ------------------------------------------------------------ appearance */
function hexToRgb(h) {
  h = String(h || '#ffffff').replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const lum = h => { const [r, g, b] = hexToRgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };

const UI_SCALES = [80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 130, 135, 140, 150, 175, 200];

function applySettings() {
  const s = S.settings, r = document.documentElement.style, b = document.body;
  b.classList.toggle('linux-light-effects', S.info.platform === 'linux' && s.perfMode !== 'silky');
  for (const [k, v] of Object.entries(s.colors)) if (/^#/.test(v)) r.setProperty('--' + k, v);
  for (const st of Object.values(THEME_STYLES)) b.classList.toggle('th-' + st, THEME_STYLES[s.theme] === st);
  r.setProperty('--accent-rgb', hexToRgb(s.colors.accent).join(', '));
  r.setProperty('--accent-fg', lum(s.colors.accent) > .45 ? '#0a0a0a' : '#ffffff');
  r.setProperty('--radius', s.radius + 'px');
  r.setProperty('--font', `'${s.font}', 'Segoe UI', system-ui, sans-serif`);
  r.setProperty('--anim', dur(1));
  r.setProperty('--tab-w', s.tabWidth + 'px');
  s.uiScale = UI_SCALES.includes(Number(s.uiScale)) ? Number(s.uiScale) : 100;
  r.setProperty('--ui-zoom', s.uiScale / 100);
  b.classList.toggle('light', lum(s.colors.bg) > .45);
  b.classList.toggle('no-anim', dur(1) === 0);
  b.classList.toggle('glow', !!s.glow);
  // Older profiles stored the acrylic setting as a boolean.
  if (!['off', 'clear', 'light', 'heavy'].includes(s.blur)) s.blur = s.blur === false ? 'off' : 'light';
  b.classList.toggle('blur', ['light', 'heavy'].includes(s.blur) && s.perfMode !== 'extreme');
  b.classList.toggle('no-labels', !s.toolbarLabels);
  b.classList.toggle('hide-bookmarks', !s.showBookmarksBar);
  b.classList.toggle('hide-status', !s.showStatusBar);
  b.classList.toggle('compact', !!s.compact);
  b.classList.toggle('mono-url', !!s.monoUrl);
  $('#custom-css').textContent = s.customCss || '';
  nxSyncSlop();
  siteGraphPanel.syncSettings();
}

/* ------------------------------------------------------------ helpers: ui */
function nxToastSlot(el, key) {
  // one toast per key (or per identical message): a newer one replaces the older, and never more than 4 on screen
  const box = $('#toasts');
  if (key) $$('.toast', box).forEach(o => { if (o.dataset.key === key) o.remove(); });
  el.dataset.key = key || '';
  box.appendChild(el);
  const live = $$('.toast:not(.out):not(.update-notice)', box);
  live.slice(0, Math.max(0, live.length - 4)).forEach(o => o.remove());
}
function toast(msg, kind = '', ms = 2600, key) {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  key = key || 'msg:' + msg;
  el.innerHTML = `${icon(kind === 'err' ? 'alert' : kind === 'ok' ? 'shieldcheck' : 'info')}<span>${esc(msg)}</span>`;
  nxToastSlot(el, key);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), dur(260) + 20); }, ms);
}

function updateMessage(update) {
  const release = update.prerelease ? `Nexio ${update.version} prerelease` : `Nexio ${update.version}`;
  if (!update.packages.length) return `${release} is available on GitHub.`;
  return update.verification === 'github' ? `${release} is available. The download is checked against GitHub’s SHA-256 checksum.` :
    `${release} is available.`;
}

async function saveNexioUpdate(target, status, update) {
  status.textContent = 'Downloading and verifying…';
  const result = await api.downloadUpdate(target).catch(() => ({ error: 'Could not download the update.' }));
  status.textContent = result.saved ? 'Update saved. Close Nexio before installing.' :
    result.error || updateMessage(update);
  return result.saved;
}

api.on('app:update-available', update => {
  const el = document.createElement('div');
  el.className = 'toast has-actions update-notice';
  el.innerHTML = `${icon('download')}<span role="status"></span><button type="button" class="btn sm primary"></button>
    <button type="button" class="btn sm">Dismiss</button>`;
  const status = $('[role="status"]', el);
  const [action, dismiss] = $$('button', el);
  const target = update.packages[0]?.target;
  action.textContent = target ? 'Download update' : 'View release';
  dismiss.onclick = () => el.remove();
  action.onclick = async () => {
    if (!target) {
      createTab(update.releaseUrl);
      el.remove();
      return;
    }
    action.disabled = true;
    action.hidden = !!(await saveNexioUpdate(target, status, update));
    action.disabled = false;
  };
  nxToastSlot(el, 'startup-update');
  status.textContent = updateMessage(update);
});

let openPop = null;
function closePop() {
  if (!openPop) return;
  const p = openPop; openPop = null;
  p.el.classList.add('closing');
  p.onClose && p.onClose();
  setTimeout(() => p.el.remove(), dur(90) + 10);
}
function nxBindDevEgg(button, file, description) {
  button?.addEventListener('click', () => {
    const dialog = document.createElement('dialog');
    dialog.className = 'dev-egg';
    dialog.setAttribute('aria-label', 'Developer easter egg');

    const art = new Image();
    art.src = file;
    art.alt = description;

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'icon-btn';
    close.setAttribute('aria-label', 'Close');
    close.innerHTML = icon('x');
    close.onclick = () => dialog.close();

    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.append(art, close);
    document.body.append(dialog);
    dialog.showModal();
  });
}

function popover(anchor, html, { cls = '', align = 'right', at = null, onClose = null } = {}) {
  closePop();
  const el = document.createElement('div');
  el.className = 'pop ' + cls;
  el.innerHTML = html;
  hydrateIcons(el);
  $('#layer').appendChild(el);
  const z = S.settings.uiScale / 100;
  const W = innerWidth / z, H = innerHeight / z;
  let x, y;
  if (at) { x = at.x / z; y = at.y / z; el.style.transformOrigin = 'top left'; }
  else {
    const r = anchor.getBoundingClientRect();
    y = r.bottom / z + 6;
    x = align === 'right' ? r.right / z - el.offsetWidth : r.left / z;
    if (align === 'left') el.style.transformOrigin = 'top left';
  }
  x = Math.max(8, Math.min(x, W - el.offsetWidth - 8));
  if (y + el.offsetHeight > H - 8) y = Math.max(8, H - el.offsetHeight - 8);
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  openPop = { el, anchor, onClose };
  return el;
}
document.addEventListener('mousedown', e => {
  if (openPop && !openPop.el.contains(e.target) && !(openPop.anchor && openPop.anchor.contains(e.target))) closePop();
}, true);
window.addEventListener('blur', () => { if (openPop && !openPop.el.matches(':focus-within')) closePop(); });

function menuHtml(items) {
  return items.map((it, i) => {
    if (it === '-') return '<div class="msep"></div>';
    if (it.html) return it.html;
    return `<button class="mi ${it.danger ? 'danger' : ''}" data-i="${i}">${icon(it.icon || 'globe')}<span>${esc(it.label)}</span>${it.k ? `<span class="k">${esc(it.k)}</span>` : ''}</button>`;
  }).join('');
}
function showMenu(anchor, items, opts) {
  const el = popover(anchor, menuHtml(items), opts);
  $$('.mi[data-i]', el).forEach(b => b.addEventListener('click', () => { const it = items[+b.dataset.i]; closePop(); it.run && it.run(); }));
  return el;
}

function modal(title, fields, okLabel = 'Save') {
  return new Promise(resolve => {
    const w = document.createElement('div');
    w.className = 'modal-wrap';
    w.innerHTML = `<form class="modal"><h3>${esc(title)}</h3>${fields.map((f, i) => `<label>${esc(f.label)}</label><input class="inp" name="f${i}" ${f.secret ? 'type="password" autocomplete="off"' : `value="${esc(f.value || '')}"`} placeholder="${esc(f.placeholder || '')}" spellcheck="false">`).join('')}
      <div class="row"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">${esc(okLabel)}</button></div></form>`;
    document.body.appendChild(w);
    const f = $('form', w);
    const close = v => {
      for (const input of f.querySelectorAll('input[type="password"]')) input.value = '';
      w.classList.add('out');
      setTimeout(() => w.remove(), dur(240));
      resolve(v);
    };
    setTimeout(() => { const i = $('input', f); i && (i.focus(), i.select()); }, 30);
    f.addEventListener('submit', e => {
      e.preventDefault();
      close(fields.map((field, i) => {
        const value = f.elements['f' + i].value;
        return field.secret ? value : value.trim();
      }));
    });
    $('[data-x]', f).addEventListener('click', () => close(null));
    w.addEventListener('mousedown', e => { if (e.target === w) close(null); });
    f.addEventListener('keydown', e => { if (e.key === 'Escape') close(null); });
  });
}

// click ripples on buttons
document.addEventListener('pointerdown', e => {
  if (!S.settings?.ripple || !dur(1)) return;
  const b = e.target.closest('.tb-btn, .btn');
  if (!b) return;
  const r = b.getBoundingClientRect();
  const z = b.closest('.chrome, #internal, #layer') ? S.settings.uiScale / 100 : 1;
  const size = Math.max(r.width, r.height) / z;
  const s = document.createElement('span');
  s.className = 'ripple';
  s.style.width = s.style.height = size + 'px';
  s.style.left = ((e.clientX - r.left) / z - size / 2) + 'px';
  s.style.top = ((e.clientY - r.top) / z - size / 2) + 'px';
  b.appendChild(s);
  setTimeout(() => s.remove(), dur(620) + 20);
});

/* ------------------------------------------------------------ url handling */
const KNOWN_SCHEMES = /^(https?|file|view-source|about|data|blob|chrome|ftp|mailto):/i;
const GOOGLE_SESSION_HOSTS = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be',
  'mail.google.com', 'drive.google.com', 'myaccount.google.com'
]);
function usesGoogleSession(url) {
  const target = URL.parse(url);
  return target?.protocol === 'https:' && !target.port && GOOGLE_SESSION_HOSTS.has(target.hostname);
}
function resolveInput(input) {
  let s = String(input || '').trim();
  if (!s) return 'emi://newtab';
  if (/^emi:\/\//i.test(s)) return s.toLowerCase();
  if (KNOWN_SCHEMES.test(s)) return s;
  if (/^(localhost|127\.0\.0\.1|\[::1\]|(\d{1,3}\.){3}\d{1,3})(:\d+)?(\/.*)?$/i.test(s)) return 'http://' + s;
  if (!/\s/.test(s) && /^[^\s/]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(s)) return 'https://' + s;
  return (ENGINES[S.settings.searchEngine] || ENGINES.google).url.replace('%s', encodeURIComponent(s));
}

/* ------------------------------------------------------------ tabs */
const PAGES = {
  newtab: { title: 'New Tab', icon: 'newtab' },
  settings: { title: 'Settings', icon: 'settings' },
  history: { title: 'History', icon: 'history' },
  bookmarks: { title: 'Bookmarks', icon: 'bookmark' },
  downloads: { title: 'Downloads', icon: 'download' }
};
const tabs = [];
let active = null;
let tabSeq = 0;
let dragTab = null;

function createTab(url = 'emi://newtab', o = {}) {
  const resolvedUrl = resolveInput(url);
  const google = !o.incognito && (o.google ?? usesGoogleSession(resolvedUrl));
  const t = { id: ++tabSeq, url: '', title: 'New Tab', favicon: null, loading: false, internal: null, view: null, ready: false, incognito: !!o.incognito, google, zoom: 1, internalOrigin: null, audible: false, muted: false, error: null, lastActive: Date.now(), sleeping: false };
  const el = document.createElement('div');
  el.className = 'tab enter' + (t.incognito ? ' incognito' : '');
  el.draggable = !t.google;
  el.innerHTML = `<span class="tab-ico"></span><span class="tab-title">New Tab</span><button class="tab-audio" title="Mute tab"></button><button class="tab-x" title="Close (Ctrl+W)">${icon('x')}</button>`;
  t.el = el;

  el.addEventListener('mousedown', e => {
    if (e.button === 1) { e.preventDefault(); closeTab(t); }
    else if (e.button === 0 && !e.target.closest('.tab-x, .tab-audio')) activate(t);
  });
  el.addEventListener('auxclick', e => e.preventDefault());
  el.addEventListener('dblclick', e => { if (!e.target.closest('button')) duplicateTab(t); });
  $('.tab-x', el).addEventListener('click', e => { e.stopPropagation(); closeTab(t); });
  $('.tab-audio', el).addEventListener('click', e => { e.stopPropagation(); toggleMute(t); });
  el.addEventListener('contextmenu', e => { e.preventDefault(); tabMenu(t, e); });
  el.addEventListener('mouseenter', () => {
    if (!S.settings.tabPreviews) return;
    clearTimeout(pvTimer);
    pvTimer = setTimeout(() => showPreview(t), $('#tab-preview').classList.contains('show') ? 60 : 450);
  });
  el.addEventListener('mouseleave', hidePreview);
  el.addEventListener('dragstart', e => { hidePreview(); dragTab = t; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.url || ''); });
  el.addEventListener('dragend', () => { el.classList.remove('dragging'); dragTab = null; saveSession(); });
  el.addEventListener('dragover', e => {
    if (!dragTab || dragTab === t) return;
    e.preventDefault();
    const r = el.getBoundingClientRect();
    const after = e.clientX > r.left + r.width / 2;
    if ((after && el.nextElementSibling === dragTab.el) || (!after && el.previousElementSibling === dragTab.el)) return;
    flipTabs(() => {
      if (after) el.after(dragTab.el); else el.before(dragTab.el);
      tabs.splice(tabs.indexOf(dragTab), 1);
      tabs.splice(tabs.indexOf(t) + (after ? 1 : 0), 0, dragTab);
    });
  });

  let idx = tabs.length;
  if (o.afterActive && active) idx = tabs.indexOf(active) + 1;
  if (o.index != null) idx = o.index;
  idx = Math.max(0, Math.min(idx, tabs.length));
  const ref = tabs[idx];
  tabs.splice(idx, 0, t);
  reportPrivateTabs();
  $('#tabs').insertBefore(el, ref ? ref.el : null);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('enter')));

  loadTabUrl(t, resolvedUrl, o.background && o.lazy);
  if (o.background) updateTab(t); else activate(t);
  updateStatus();
  saveSession();
  return t;
}

function closeTab(t, { keepWindow = false, immediate = false } = {}) {
  if (!t || t.closing) return;
  if (!keepWindow && tabs.length === 1 && S.settings.closeWindowOnLastTab) return api.win('close');
  t.closing = true;
  if (!t.incognito && !t.google && t.url) S.closed.push({ url: t.url, index: tabs.indexOf(t) });
  const i = tabs.indexOf(t);
  tabs.splice(i, 1);
  reportPrivateTabs();
  if (!tabs.length) createTab();
  else if (active === t) activate(tabs[i] || tabs[i - 1]);
  t.el.classList.add('closing');
  const remove = () => { t.el.remove(); if (t.view) t.view.remove(); };
  if (immediate) remove();
  else setTimeout(remove, dur(145) + 20);
  updateStatus();
  saveSession();
}

/* --- tab sleeping: unload background tabs to save memory & CPU --- */
function canSleepTab(t) {
  return !!(t.view && t.ready && t !== active && !t.audible && !t.loading && !t.internal && !t.closing &&
    /^(https?|file):/i.test(t.url) && !(nxSplit && (t === nxSplit.a || t === nxSplit.b)));
}
function canAutoSleepTab(t) {
  if (t.pinned || !canSleepTab(t)) return false;
  const hosts = S.settings?.keepAwakeHosts;
  if (!Array.isArray(hosts) || !hosts.length) return true;
  const current = hostOf(t.url).replace(/\.$/, '');
  return !hosts.some(host => current === host || current.endsWith('.' + host));
}

function setTabSleeping(t, sleeping) {
  t.sleeping = sleeping;
  t.el.classList.toggle('sleeping', sleeping);
}
function sleepTab(t) {
  if (!canSleepTab(t)) return false;
  if (pvTab === t) hidePreview();
  const view = t.view;
  t.view = null;
  t.ready = false;
  setTabSleeping(t, true);
  view.remove();
  updateTab(t);
  return true;
}
function wakeTab(t) {
  if (!t.sleeping) return;
  setTabSleeping(t, false);
  createView(t, t.url);
  updateTab(t);
}
function sleepBackgroundTabs() {
  const count = tabs.filter(sleepTab).length;
  toast(count ? `Put ${count} tab${count > 1 ? 's' : ''} to sleep` : 'No background tabs can sleep right now', count ? 'ok' : '');
}
setInterval(() => {
  const m = +S.settings?.sleepMinutes;
  if (!m) return;
  const now = Date.now();
  for (const t of tabs) if (now - t.lastActive > m * 60000 && canAutoSleepTab(t)) sleepTab(t);
}, 30000);

/* --- tab hover previews --- */
let pvTimer = null, pvTab = null, pvRequest = null;
const tabPreviewImages = () => S.settings.tabPreviewImages === 'on' ||
  (S.settings.tabPreviewImages !== 'off' && !S.info.windows10);
function showPreview(t) {
  if (t.closing || dragTab) return;
  hidePreview();
  pvTab = t;
  const pv = $('#tab-preview');
  const z = S.settings.uiScale / 100;
  const r = t.el.getBoundingClientRect();
  pv.style.left = Math.max(8, Math.min(r.left / z, innerWidth / z - 316)) + 'px';
  pv.style.top = (r.bottom / z + 8) + 'px';
  $('.tp-t', pv).textContent = t.title || 'New Tab';
  $('.tp-u', pv).textContent = (t.internal ? 'emi://' + t.internal : hostOf(t.url) || t.url) + (t.sleeping ? '  ·  sleeping' : '') + (t.incognito ? '  ·  incognito' : '');
  pv.classList.add('show');
  if (tabPreviewImages() && !t.internal && t.ready && t !== active) {
    const view = t.view;
    const request = pvRequest = {};
    api.tabPreview(view.getWebContentsId()).then(b => {
      if (pvRequest !== request || t.view !== view || !b) return;
      const img = $('img', pv);
      img.src = 'data:image/jpeg;base64,' + b;
      img.classList.add('on');
    }).catch(() => { });
  }
}
function hidePreview() {
  clearTimeout(pvTimer);
  pvTab = pvRequest = null;
  const pv = $('#tab-preview');
  pv.classList.remove('show');
  const img = $('img', pv);
  img.classList.remove('on');
  img.removeAttribute('src');
}

function activate(t) {
  if (!t) return;
  hidePreview();
  if (active !== t && openPop?.el.classList.contains('pw-fill-menu')) closePop();
  const now = Date.now();
  if (active) {
    active.lastActive = now;
    if (active !== t && !active.closing) active.el.classList.remove('active');
  }
  active = t;
  t.lastActive = now;
  if (t.sleeping) wakeTab(t);
  t.el.classList.add('active');
  t.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  closeFind();
  showActive();
  reportSiteGraphVisit(t);
  if (t.internal === 'newtab') setTimeout(() => { if (active === t) $('#nt-q')?.focus(); }, 40);
  else if (!t.internal && t.view) setTimeout(() => {
    const focused = document.activeElement;
    if (active === t && !t.internal && t.ready && focused !== $('#url') && !viewportControls.contains(focused)) t.view?.focus();
  }, 30);
}

function showActive() {
  const t = active;
  if (!t) return;
  if (t.incognito || t.google) {
    stickyNotes?.hide(false);
    if (nxPanel === AI_SIDEBAR_PANEL || (typeof GAMING_SIDEBAR_PANEL !== 'undefined' && nxPanel === GAMING_SIDEBAR_PANEL)) nxClosePanel();
  }
  if (typeof nxRefreshPasswordPrompt === 'function') nxRefreshPasswordPrompt();
  $$('#views webview').forEach(v => v.classList.toggle('active', v === t.view && !t.internal));
  const internal = $('#internal');
  if (t.internal) { renderInternal(t.internal); internal.classList.add('show'); }
  else { internal.classList.remove('show'); internal.innerHTML = ''; }
  renderError(t);
  document.body.classList.toggle('incog-mode', !!t.incognito && S.settings.incognitoTheme !== false);
  nxSlopNoticeAi(t);
  updateOmni();
  updateNav();
  updateStatus();
  loadbar(t.loading && !t.internal);
  syncWindowTitle(t);
}

const MINI_LOADER = '<svg class="mini-loader" viewBox="0 0 64 64"><circle class="ml-globe" cx="32" cy="32" r="15" fill="currentColor"/><ellipse class="ml-orbit" cx="32" cy="32" rx="28" ry="12" transform="rotate(-20 32 32)" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>';

function syncWindowTitle(t) {
  document.title = t && !t.incognito && t.internal !== 'newtab' && t.title ? `${t.title} — Nexio` : 'Nexio';
}
function updateTab(t) {
  const el = t.el;
  $('.tab-title', el).textContent = t.title || t.url || 'New Tab';
  el.title = t.title + (t.sleeping ? '\nSleeping · select to reload' : '') + (t.google ? '\nGoogle session' : '') + (t.url && !t.internal ? '\n' + t.url : '');
  const ico = $('.tab-ico', el);
  let html;
  if (t.loading && !t.internal) html = MINI_LOADER;
  else if (t.internal) html = icon(PAGES[t.internal].icon);
  else if (t.google) html = icon('google');
  else if (isPdfUrl(t.url)) html = icon('file');
  else if (t.incognito && !t.favicon) html = icon('incog');
  else if (t.favicon) html = `<img src="${esc(t.favicon)}" alt="">`;
  else html = icon('globe');
  if (ico.dataset.h !== html) {
    ico.dataset.h = html;
    ico.innerHTML = html;
    const img = $('img', ico);
    if (img) img.onerror = () => { ico.innerHTML = icon('globe'); };
  }
  el.classList.toggle('audible', t.audible && !t.muted);
  const audio = $('.tab-audio', el);
  if (!audio.firstChild || el.classList.contains('muted') !== t.muted) {
    audio.innerHTML = icon(t.muted ? 'mute' : 'volume');
    el.classList.toggle('muted', t.muted);
  }
  if (t === active) {
    updateOmni();
    updateNav();
    updateStatus();
    syncWindowTitle(t);
  }
}

function navigate(t, input) {
  const url = resolveInput(input);
  if (!t.google && !t.incognito && usesGoogleSession(url)) {
    if (t.internal !== 'newtab' || t.view) {
      createTab(url, { afterActive: true });
      return;
    }
    t.google = true;
    t.el.draggable = false;
  }
  loadTabUrl(t, url);
}

function loadTabUrl(t, url, deferLoad = false) {
  if (t.google && /^file:/i.test(url)) return toast('Open local files in a regular tab');
  if (t.sleeping) setTabSleeping(t, false);
  if (t.error?.code === 'CRASH') {
    const crashedView = t.view;
    t.view = null;
    crashedView?.remove();
  }
  t.error = null;
  if (url.startsWith('emi://')) {
    const name = url.slice(6).split(/[/?#]/)[0] || 'newtab';
    t.internal = PAGES[name] ? name : 'newtab';
    t.url = 'emi://' + t.internal;
    t.title = PAGES[t.internal].title;
    t.loading = false;
    t.subsection = url.split('#')[1] || null;
    if (t === active) { showActive(); reportSiteGraphVisit(t); }
    updateTab(t);
    saveSession();
    return;
  }
  if (t.internal) t.internalOrigin = t.internal;
  t.internal = null;
  t.url = url;
  if (t.title === 'New Tab' || PAGES[Object.keys(PAGES).find(k => PAGES[k].title === t.title)]) t.title = hostOf(url) || url;
  if (deferLoad && !t.view && /^(https?|file):/i.test(url)) {
    const entry = !t.incognito && !t.google && S.history.find(h => h.url === url);
    if (entry) {
      t.title = entry.title || t.title;
      t.favicon = entry.fav || null;
    }
    setTabSleeping(t, true);
  } else if (!t.view) createView(t, url);
  else if (!t.ready) t.view.src = url;
  else t.view.loadURL(url).catch(() => { });
  if (t === active) showActive();
  updateTab(t);
  saveSession();
}

function createView(t, url) {
  const v = document.createElement('webview');
  v.className = 'view';
  v.setAttribute('partition', t.incognito ? 'emi-incognito' : t.google ? 'persist:emi-google' : 'persist:emi');
  v.setAttribute('allowpopups', '');
  v.setAttribute('allowfullscreen', '');
  v.setAttribute('webpreferences', 'contextIsolation=yes, sandbox=yes');
  v.src = url;
  t.view = v;
  t.loading = true;
  const isLiveView = () => t.view === v && !t.closing && t.error?.code !== 'CRASH';

  v.addEventListener('dom-ready', () => {
    if (!isLiveView()) return;
    if (!t.ready) { t.ready = true; }
    if (t.zoom !== 1) v.setZoomFactor(t.zoom);
    if (t.muted) v.setAudioMuted(true);
    if (t === active) updateNav();
  });
  v.addEventListener('did-start-loading', () => {
    if (!isLiveView()) return;
    t.loading = true; t.error = null; t.certError = null; updateTab(t);
    if (t === active) { loadbar(true); renderError(t); }
  });
  v.addEventListener('did-stop-loading', () => {
    if (!isLiveView()) return;
    t.loading = false; updateTab(t);
    if (t === active) { loadbar(false); updateNav(); }
    reportSiteGraphVisit(t, t === active ? 'active' : 'open');
    if (nxSplit && (nxSplit.a === t || nxSplit.b === t)) reportSiteGraphSplit();
  });
  v.addEventListener('did-navigate', e => { if (isLiveView()) { t.url = e.url; onNav(t); } });
  v.addEventListener('did-navigate-in-page', e => { if (e.isMainFrame && isLiveView()) { t.url = e.url; onNav(t); } });
  v.addEventListener('page-title-updated', e => { if (isLiveView()) { t.title = e.title; updateTab(t); addHistory(t); scheduleTabTimeline(); } });
  v.addEventListener('page-favicon-updated', e => {
    if (t.google || t.incognito || !isLiveView()) return;
    t.favicon = e.favicons?.[0] || null;
    updateTab(t);
    addHistory(t, true);
  });
  v.addEventListener('update-target-url', e => { if (t === active) setStatusLink(e.url); });
  v.addEventListener('found-in-page', e => { if (t === active && e.result) $('#find-count').textContent = `${e.result.activeMatchOrdinal || 0}/${e.result.matches || 0}`; });
  v.addEventListener('enter-html-full-screen', () => { document.body.classList.add('html-fs'); api.win('html-fs-on'); syncViewportPreview(); });
  v.addEventListener('leave-html-full-screen', () => { document.body.classList.remove('html-fs'); api.win('html-fs-off'); syncViewportPreview(); });
  v.addEventListener('media-started-playing', () => { if (isLiveView()) { t.audible = true; updateTab(t); } });
  v.addEventListener('media-paused', () => { if (isLiveView()) { t.audible = false; updateTab(t); } });
  v.addEventListener('did-fail-load', e => {
    if (!e.isMainFrame || e.errorCode === -3 || !isLiveView()) return;
    t.error = { code: e.errorCode, desc: e.errorDescription, url: e.validatedURL || t.url };
    t.loading = false;
    updateTab(t);
    if (t === active) { renderError(t); loadbar(false); }
  });
  v.addEventListener('render-process-gone', e => {
    if (t.view !== v || t.closing) return;
    const desc = e.reason === 'oom' ? 'This tab ran out of memory.'
      : e.reason === 'killed' || e.reason === 'memory-eviction' ? 'This tab’s page process was stopped.'
        : 'This tab’s page process exited unexpectedly.';
    t.error = { code: 'CRASH', desc, url: t.url };
    t.ready = false;
    t.loading = false;
    t.audible = false;
    updateTab(t);
    if (t === active) {
      closeFind();
      loadbar(false);
      renderError(t);
    }
  });
  v.addEventListener('focus', () => closePop());
  if (!t.incognito) $('#views').appendChild(v);
  else void api.privateReady().catch(() => false).then(ready => {
    if (t.closing || t.view !== v) return;
    if (!ready) return toast('Restart Nexio to open a clean private session.', 'err');
    v.classList.toggle('active', t === active && !t.internal);
    $('#views').appendChild(v);
  });
}

function onNav(t) {
  updateTab(t);
  addHistory(t);
  if (t === active) { updateNav(); setStatusLink(''); }
  if (t === active) nxSlopNoticeAi(t);
  saveSession();
}

function duplicateTab(t) { createTab(t.url || 'emi://newtab', { afterActive: true, incognito: t.incognito, google: t.google }); }
function toggleMute(t) {
  if (!t.view || !t.ready) return;
  t.muted = !t.muted;
  t.view.setAudioMuted(t.muted);
  updateTab(t);
}
function reopenClosed() {
  const c = S.closed.pop();
  if (c) createTab(c.url, { index: c.index });
  else toast('No recently closed tabs');
}
function cycleTab(d) {
  if (tabs.length < 2) return;
  activate(tabs[(tabs.indexOf(active) + d + tabs.length) % tabs.length]);
}

async function openTabInDefaultBrowser(t) {
  if (!t.ready || !t.view?.isConnected) return;
  const result = await api.openInDefaultBrowser(t.view.getWebContentsId(), t.url).catch(() => 'unavailable');
  if (result === 'opened') return;
  if (result === 'default') return toast('Nexio is your default browser. Copy the address and open it in another browser.');
  if (result === 'proxy') return toast('Opening in another browser is unavailable while Nexio’s proxy is active.');
  toast('Could not open this page in your default browser.', 'err');
}

function tabMenu(t, e) {
  const i = tabs.indexOf(t);
  const canOpenHttps = !t.incognito && URL.parse(t.url)?.protocol === 'https:';
  const openInGoogle = !t.google && canOpenHttps;
  showMenu(null, [
    { icon: 'newtab', label: 'New tab to the right', run: () => { activate(t); createTab('emi://newtab', { afterActive: true }); } },
    { icon: 'reload', label: 'Reload', run: () => { activate(t); reload(); } },
    { icon: 'duplicate', label: 'Duplicate', run: () => duplicateTab(t) },
    ...(openInGoogle ? [{ icon: 'google', label: 'Open in Google session', run: () => {
      activate(t);
      createTab(t.url, { google: true, afterActive: true });
    } }] : []),
    ...(canOpenHttps && t.ready ? [{ icon: 'globe', label: 'Open in default browser', run: () => openTabInDefaultBrowser(t) }] : []),
    { icon: t.muted ? 'volume' : 'mute', label: t.muted ? 'Unmute site' : 'Mute site', run: () => toggleMute(t) },
    { icon: 'copy', label: 'Copy address', run: () => { navigator.clipboard.writeText(t.url || ''); toast('Address copied'); } },
    { icon: 'bookmark', label: 'Bookmark tab to folder…', run: () => bookmarkTabToFolder(t) },
    ...(canSleepTab(t) ? [{ icon: 'moon', label: 'Sleep tab', run: () => sleepTab(t) }] : []),
    '-',
    { icon: 'x', label: 'Close tab', k: 'Ctrl+W', run: () => closeTab(t) },
    { icon: 'tabs', label: 'Close other tabs', run: () => tabs.filter(x => x !== t).forEach(closeTab) },
    { icon: 'fwd', label: 'Close tabs to the right', run: () => tabs.slice(i + 1).forEach(closeTab) },
    { icon: 'history', label: 'Reopen closed tab', k: 'Ctrl+Shift+T', run: reopenClosed }
  ], { at: { x: e.clientX, y: e.clientY } });
}

/* ------------------------------------------------------------ navigation buttons */
function canBack(t) {
  if (!t || t.internal) return false;
  try { if (t.ready && t.view.canGoBack()) return true; } catch { }
  return !!t.internalOrigin;
}
function canFwd(t) {
  if (!t) return false;
  if (t.internal) return !!(t.view && t.ready);
  try { return t.ready && t.view.canGoForward(); } catch { return false; }
}
function goBack() {
  const t = active;
  if (!canBack(t)) return;
  let can = false;
  try { can = t.view.canGoBack(); } catch { }
  if (can) t.view.goBack();
  else if (t.internalOrigin) {
    t.internal = t.internalOrigin;
    t.url = 'emi://' + t.internal;
    t.title = PAGES[t.internal].title;
    t.error = null;
    showActive(); updateTab(t);
  }
}
function goFwd() {
  const t = active;
  if (!canFwd(t)) return;
  if (t.internal) {
    t.internalOrigin = t.internal;
    t.internal = null;
    t.url = t.view.getURL();
    t.title = t.view.getTitle();
    showActive(); updateTab(t);
  } else t.view.goForward();
}
function reload(hard) {
  const t = active;
  if (!t) return;
  if (t.internal) { renderInternal(t.internal); return; }
  if (t.error?.code === 'CRASH') { loadTabUrl(t, t.error.url); return; }
  if (!t.ready) return;
  if (t.loading) { t.view.stop(); return; }
  hard ? t.view.reloadIgnoringCache() : t.view.reload();
}
const goHome = () => active && navigate(active, S.settings.homepage || 'emi://newtab');

function updateNav() {
  const t = active;
  $('#btn-back').disabled = !canBack(t);
  $('#btn-fwd').disabled = !canFwd(t);
  const rb = $('#btn-reload');
  const loading = t && t.loading && !t.internal;
  rb.classList.toggle('loading', !!loading);
  $('span', rb).textContent = loading ? 'Stop' : 'Reload';
  rb.title = loading ? 'Stop loading (Esc)' : 'Reload (Ctrl+R)';
  const star = $('#btn-star');
  const on = !!(t && !t.internal && S.bookmarks.some(b => b.url === t.url));
  star.classList.toggle('on', on);
  star.style.display = t && (t.internal || t.google) ? 'none' : '';
}

/* ------------------------------------------------------------ omnibox */
const urlInput = $('#url');
function updateOmni() {
  const t = active;
  if (!t) return;
  const ic = $('#omni-icon');
  let html, cls = '';
  if (t.internal) html = icon(t.internal === 'newtab' ? 'search' : PAGES[t.internal].icon);
  else if (/^https:/i.test(t.url)) { html = icon('lock'); cls = 'secure'; }
  else if (/^http:/i.test(t.url)) { html = icon('unlock'); cls = 'insecure'; }
  else html = icon('globe');
  if (ic.dataset.h !== html + cls) { ic.dataset.h = html + cls; ic.innerHTML = html; ic.className = cls; }
  ic.title = t.internal ? '' : t.google ? 'Google session' : 'Site information';
  if (document.activeElement !== urlInput) urlInput.value = t.internal === 'newtab' ? '' : t.url;
  urlInput.placeholder = t.incognito ? 'Search privately or enter address' : `Search ${(ENGINES[S.settings.searchEngine] || ENGINES.google).name} or enter address`;
}
function focusOmni() { urlInput.focus(); urlInput.select(); }

let sugg = [], suggSel = -1;
function tabSearchQuery(input) {
  const match = /^(?:@tabs|%)(?:\s+(.*))?$/i.exec(input.trim());
  return match ? (match[1] || '') : null;
}

function tabSuggestions(query, onlyTabs) {
  if (!onlyTabs && query.length < 2) return [];
  const terms = onlyTabs ? query.split(/\s+/).filter(Boolean) : [query];
  const matches = [];
  for (const tab of tabs) {
    if ((!onlyTabs && tab === active) || tab.closing ||
        !!tab.incognito !== !!active?.incognito || !!tab.google !== !!active?.google) continue;
    const text = `${tab.title || ''} ${tab.internal ? 'emi://' + tab.internal : tab.url || ''}`.toLowerCase();
    if (!terms.every(term => text.includes(term))) continue;
    matches.push({ kind: 'tab', tab, url: tab.url, title: tab.title, fav: tab.favicon });
    if (matches.length === (onlyTabs ? 8 : 3)) break;
  }
  return matches;
}

function buildSuggestions(q) {
  q = q.trim();
  if (!q) {
    $('#suggest').classList.remove('show');
    sugg = [];
    suggSel = -1;
    return;
  }
  const tabQuery = tabSearchQuery(q);
  suggSel = 0;
  if (tabQuery !== null) {
    sugg = tabSuggestions(tabQuery.toLowerCase(), true);
    if (!sugg.length) suggSel = -1;
    renderSuggestions();
    return;
  }
  const ql = q.toLowerCase();
  const seen = new Set();
  const resolved = resolveInput(q);
  const isUrl = !resolved.startsWith((ENGINES[S.settings.searchEngine] || ENGINES.google).url.split('%s')[0]);
  const first = isUrl ? { kind: 'go', url: resolved, title: resolved } : { kind: 'search', url: resolved, title: q };
  const list = [first, ...tabSuggestions(ql, false)];
  const limit = list.length + 7;
  for (const [kind, entries] of [['bookmark', S.bookmarks], ['history', S.history]]) {
    if (list.length >= limit) break;
    for (const entry of entries) {
      if (!entry?.url || typeof entry.url !== 'string' || seen.has(entry.url) || entry.url === resolved) continue;
      const titleMatches = typeof entry.title === 'string' && entry.title.toLowerCase().includes(ql);
      if (!titleMatches && !entry.url.toLowerCase().includes(ql)) continue;
      seen.add(entry.url);
      list.push({ kind, url: entry.url, title: entry.title, fav: entry.fav });
      if (list.length >= limit) break;
    }
  }
  for (const k of Object.keys(PAGES)) if (('emi://' + k).startsWith(ql) || (ql.length > 2 && k.startsWith(ql))) list.push({ kind: 'internal', url: 'emi://' + k, title: PAGES[k].title });
  sugg = list;
  renderSuggestions();
}

function renderSuggestions() {
  const box = $('#suggest');
  const engine = ENGINES[S.settings.searchEngine] || ENGINES.google;
  box.innerHTML = sugg.map((s, i) => {
    const selected = i === suggSel ? ' sel' : '';
    const image = s.fav ? `<img src="${esc(s.fav)}" alt="">` : '';
    if (s.kind === 'tab') {
      return `<div class="sg tabsw${selected}" data-i="${i}">${image || icon(s.tab.internal ? 'sparkle' : 'tabs')}<span class="t">${esc(s.title || s.url)}</span><span class="u sw">${s.tab === active ? 'Current tab' : 'Switch to tab'}</span></div>`;
    }
    const ic = s.kind === 'search' ? icon('search') : s.kind === 'go' ? icon('fwd') : s.kind === 'bookmark' ? icon('star') : s.kind === 'internal' ? icon('sparkle') : image || icon('history');
    const title = s.kind === 'search' && !s.sug ? `${esc(s.title)} <span style="color:var(--muted)">— ${esc(engine.name)} search</span>` : esc(s.title || s.url);
    const address = s.kind !== 'search' && s.kind !== 'go' ? `<span class="u">${esc(s.url)}</span>` : '';
    const animation = s.sug ? ` style="animation-delay:${dur(i * 20)}ms"` : '';
    return `<div class="sg${selected}${s.sug ? ' sug' : ''}" data-i="${i}"${animation}>${ic}<span class="t">${title}</span>${address}</div>`;
  }).join('') || '<div class="ts-none" role="status">No matching open tabs</div>';
  $$('img', box).forEach(img => img.onerror = () => img.replaceWith(document.createRange().createContextualFragment(icon('history'))));
  box.classList.add('show');
}
function pickSuggestion(i, newTab) {
  const s = sugg[i];
  $('#suggest').classList.remove('show');
  if (!s) return;
  if (s.kind === 'tab') {
    urlInput.blur();
    if (tabs.includes(s.tab) && !s.tab.closing) activate(s.tab);
    return;
  }
  if (s.kind === 'search') nxSlopSearch(s.title);
  urlInput.blur();
  if (newTab) createTab(s.url, { incognito: active?.incognito, google: active?.google || undefined }); else navigate(active, s.url);
}
urlInput.addEventListener('input', () => buildSuggestions(urlInput.value));
urlInput.addEventListener('focus', () => { $('#omnibox').classList.add('focus'); setTimeout(() => urlInput.select(), 0); });
urlInput.addEventListener('blur', () => { $('#omnibox').classList.remove('focus'); setTimeout(() => $('#suggest').classList.remove('show'), 120); updateOmni(); });
urlInput.addEventListener('keydown', e => {
  const box = $('#suggest');
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!box.classList.contains('show') || !sugg.length) return;
    e.preventDefault();
    suggSel = (suggSel + (e.key === 'ArrowDown' ? 1 : -1) + sugg.length) % sugg.length;
    $$('.sg', box).forEach((el, i) => el.classList.toggle('sel', i === suggSel));
    const s = sugg[suggSel];
    if (s.kind !== 'search' && tabSearchQuery(urlInput.value) === null) urlInput.value = s.url;
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (tabSearchQuery(urlInput.value) !== null) {
      if (box.classList.contains('show') && sugg[suggSel]?.kind === 'tab') pickSuggestion(suggSel);
      return;
    }
    if (box.classList.contains('show') && suggSel > 0) return pickSuggestion(suggSel, e.altKey);
    const v = urlInput.value;
    nxSlopSearch(v, resolveInput(v));
    $('#suggest').classList.remove('show');
    urlInput.blur();
    if (e.altKey) createTab(v, { incognito: active?.incognito, google: active?.google || undefined }); else navigate(active, v);
  } else if (e.key === 'Escape') {
    if (box.classList.contains('show')) {
      box.classList.remove('show');
      updateOmni();
      urlInput.select();
    } else {
      updateOmni();
      urlInput.blur();
      if (active && !active.internal && active.ready) active.view?.focus();
    }
  }
});
$('#suggest').addEventListener('mousedown', e => {
  const r = e.target.closest('.sg');
  if (!r) return;
  e.preventDefault();
  pickSuggestion(+r.dataset.i, e.button === 1);
});

/* ------------------------------------------------------------ loading bar / status */
function loadbar(on) {
  const b = $('#loadbar');
  if (on) {
    if (b.classList.contains('on')) return;
    if (b.classList.contains('done')) { b.classList.remove('done'); void b.offsetWidth; }
    b.classList.add('on');
  }
  else if (b.classList.contains('on')) { b.classList.remove('on'); b.classList.add('done'); }
}
function setStatusLink(u) {
  const el = $('#sb-link');
  if (u) el.textContent = u;
  el.classList.toggle('show', !!u);
}
function updateStatus() {
  const t = active;
  syncViewportPreview();
  const st = $('#sb-state');
  const loading = t && t.loading && !t.internal;
  st.classList.toggle('loading', !!loading);
  st.classList.toggle('error', !!(t && t.error && !loading));
  st.hidden = !loading && !t?.error && !t?.incognito;
  $('span', st).textContent = loading ? 'Loading…' : t && t.error ? 'Error' : t && t.incognito ? 'Incognito' : '';
  $('#sb-zoom').textContent = Math.round((t ? t.zoom : 1) * 100) + '%';
  $('#sb-ads span').textContent = S.blocked.toLocaleString();
  $('#sb-tabs span').textContent = tabs.length;
  const v = S.settings.vpn;
  const sb = $('#sb-vpn');
  const proxyReady = !!v.enabled && !S.vpnBusy && !S.vpnError;
  sb.classList.toggle('on', proxyReady);
  sb.hidden = !v.enabled && !S.vpnBusy && !S.vpnError;
  $('span', sb).textContent = S.vpnBusy ? (S.torProgress ? `${S.torProgress.route} · ${S.torProgress.progress}%` : 'Proxy connecting…')
    : S.vpnError ? 'Proxy unavailable · web blocked'
    : v.enabled ? `Proxy on · ${v.mode === 'tor' ? (S.torRoute || 'Tor') : 'Proxy'}${S.ip && S.ip.country ? ' · ' + S.ip.country : ''}` : 'Proxy off';
  $('#btn-vpn').classList.toggle('on', proxyReady);
  $('#btn-vpn').classList.toggle('busy', S.vpnBusy);
}

/* ------------------------------------------------------------ error page */
function renderError(t) {
  const el = $('#errpage');
  if (!t || !t.error || t.internal) { el.classList.remove('show'); el.innerHTML = ''; return; }
  const e = t.error;
  if (t.certError && hostOf(e.url) === hostOf(t.certError.url)) {
    const c = t.certError;
    const issuerLine = c.issuer ? `<p>Issued by: <b>${esc(c.issuer)}</b></p>` : '';
    const bypassHtml = c.canBypass
      ? `<p>If you trust this network or server, you can proceed for this session only. This exception is never saved to disk.</p><button class="btn danger" id="err-cert-proceed">Proceed anyway (this session)</button>`
      : `<p>Certificate bypass is disabled in private, Tor, and Google sessions for your protection.</p>`;
    el.innerHTML = `<div class="err threat">
      <div class="big">${icon('shield')}</div>
      <h2>Your connection is not private</h2>
      <p><b>${esc(c.host || hostOf(c.url))}</b> presented an invalid security certificate.</p>
      <code>${esc(c.error)}</code>
      <div class="btns"><button class="btn primary" id="err-back">${icon('back')}Go back</button><button class="btn" id="err-retry">${icon('reload')}Try again</button></div>
      <details class="threat-more"><summary>Advanced</summary>${issuerLine}${bypassHtml}</details>
    </div>`;
    el.classList.add('show');
    $('#err-back').onclick = () => { t.error = null; t.certError = null; renderError(t); try { if (t.view?.canGoBack()) return t.view.goBack(); } catch { } navigate(t, 'emi://newtab'); };
    $('#err-retry').onclick = () => loadTabUrl(t, c.url);
    const proceed = $('#err-cert-proceed');
    if (proceed) proceed.onclick = async () => {
      const view = t.view;
      if (!view || !t.ready) return;
      const ok = await api.allowCert(view.getWebContentsId(), c.url, c.fingerprint, c.error).catch(() => false);
      if (!ok || t.view !== view) return toast('Could not allow this certificate', 'err');
      t.error = null; t.certError = null; renderError(t);
      try { await view.loadURL(c.url); } catch { view.src = c.url; }
    };
    return;
  }
  const crashed = e.code === 'CRASH';
  const desc = String(e.desc || '');
  const offline = /INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|PROXY|TUNNEL|CONNECTION/i.test(desc);
  const hint = crashed ? 'Reload the tab to try opening the page again.'
    : /INTERNET_DISCONNECTED/i.test(desc) ? 'Check your network connection and try again.'
    : /NAME_NOT_RESOLVED/i.test(desc) ? 'Check the address for typos, or verify your DNS connection.'
    : /CONNECTION_REFUSED/i.test(desc) ? 'The server refused the connection.'
    : /TIMED_OUT/i.test(desc) ? 'The server took too long to respond.'
    : /CONNECTION_RESET|CONNECTION_CLOSED/i.test(desc) ? 'The connection was interrupted while loading the page.'
    : /TOO_MANY_REDIRECTS/i.test(desc) ? 'This page redirected too many times. Try clearing cookies for this site.'
    : /ADDRESS_UNREACHABLE/i.test(desc) ? 'The server address could not be reached from your network.'
    : '';
  el.innerHTML = `<div class="err">
    <div class="big">${icon(offline ? 'wifioff' : 'alert')}</div>
    <h2>${crashed ? 'This tab stopped' : offline ? "This site can't be reached" : 'Something went wrong'}</h2>
    <p>${esc(hostOf(e.url) || e.url)}</p>
    ${hint ? `<p style="margin-top:6px;opacity:.85">${esc(hint)}</p>` : ''}
    <code>${esc(desc || 'Unknown error')} (${esc(e.code)})</code>
    ${/PROXY|TUNNEL|SOCKS/i.test(desc) && S.settings.vpn.enabled ? '<p style="margin-top:10px">Your browser proxy may be down. Try switching it off.</p>' : ''}
    <div class="btns"><button class="btn primary" id="err-retry">${icon('reload')}${crashed ? 'Reload tab' : 'Try again'}</button><button class="btn" id="err-home">${icon('home')}Home</button></div>
  </div>`;
  el.classList.add('show');
  $('#err-retry').onclick = () => loadTabUrl(t, e.url);
  $('#err-home').onclick = () => navigate(t, 'emi://newtab');
}

/* ------------------------------------------------------------ find in page */
function openFind() {
  const t = active;
  if (!t || t.internal || !t.ready) return;
  const fb = $('#findbar');
  fb.classList.add('show');
  const i = $('#find-input');
  i.focus(); i.select();
  if (i.value) t.view.findInPage(i.value);
}
function closeFind() {
  const fb = $('#findbar');
  if (!fb.classList.contains('show')) return;
  fb.classList.remove('show');
  $('#find-count').textContent = '0/0';
  for (const t of tabs) if (t.ready) { try { t.view.stopFindInPage('clearSelection'); } catch { } }
}
function findStep(forward) {
  const t = active, q = $('#find-input').value;
  if (!t || !t.ready || !q) return;
  t.view.findInPage(q, { forward, findNext: true });
}
$('#find-input').addEventListener('input', e => {
  const t = active;
  if (!t || !t.ready) return;
  if (e.target.value) t.view.findInPage(e.target.value);
  else { t.view.stopFindInPage('clearSelection'); $('#find-count').textContent = '0/0'; }
});
$('#find-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); findStep(!e.shiftKey); }
  if (e.key === 'Escape') closeFind();
});
$('#find-next').onclick = () => findStep(true);
$('#find-prev').onclick = () => findStep(false);
$('#find-close').onclick = closeFind;

/* ------------------------------------------------------------ zoom */
function setZoom(z) {
  const t = active;
  if (!t || t.internal) return;
  t.zoom = Math.round(Math.max(.25, Math.min(5, z)) * 100) / 100;
  if (t.ready) t.view.setZoomFactor(t.zoom);
  updateStatus();
  toast(`Zoom ${Math.round(t.zoom * 100)}%`, '', 1200);
  const v = $('#mz-val'); if (v) v.textContent = Math.round(t.zoom * 100) + '%';
}
const zoomIn = () => active && setZoom(active.zoom + .1);
const zoomOut = () => active && setZoom(active.zoom - .1);
const zoomReset = () => active && setZoom(1);

/* ------------------------------------------------------------ history */
function addHistory(t, faviconOnly) {
  if (t.incognito || t.google || t.internal || !t.url || !/^https?:/i.test(t.url)) return;
  const h = S.history[0];
  if (h && h.url === t.url) {
    const title = t.title || h.title;
    const fav = t.favicon || h.fav;
    if (h.title === title && h.fav === fav) return;
    h.title = title;
    h.fav = fav;
  } else {
    if (faviconOnly) return;
    S.history.unshift({ url: t.url, title: t.title || t.url, time: Date.now(), fav: t.favicon || null });
    if (S.history.length > HISTORY_LIMIT) S.history.length = HISTORY_LIMIT;
  }
  saveHistory();
}

/* ------------------------------------------------------------ bookmarks */
function addBookmark(t) {
  if (!t || t.google || t.internal || !t.url) return;
  if (S.bookmarks.some(b => b.url === t.url)) return;
  S.bookmarks.push({ id: bookmarkId(), parentId: BOOKMARK_ROOT, url: t.url, title: t.title || hostOf(t.url), fav: t.favicon || null, time: Date.now() });
  bookmarkSaveChanges();
  toast('Bookmarked “' + (t.title || t.url) + '”', 'ok');
}
function toggleBookmark() {
  const t = active;
  if (!t || t.google || t.internal) return;
  const i = S.bookmarks.findIndex(b => b.url === t.url);
  if (i >= 0) { S.bookmarks.splice(i, 1); bookmarkSaveChanges(); toast('Bookmark removed'); }
  else addBookmark(t);
}
function bookmarkTabToFolder(t) {
  if (!t || t.google || t.internal || !/^(https?|file|ftp):/i.test(t.url)) return;
  const existing = S.bookmarks.find(entry => entry.url === t.url);
  return editLibraryBookmark(existing?.id, existing?.parentId ?? bookmarkFolderId, t);
}
function favImg(fav, url, fallback = 'globe') {
  if (fav) return `<img src="${esc(fav)}" alt="" data-fb="${fallback}">`;
  return icon(fallback);
}
function fixImgFallbacks(root) {
  $$('img[data-fb]', root).forEach(img => { img.onerror = () => { const f = document.createRange().createContextualFragment(icon(img.dataset.fb)); img.replaceWith(f); }; });
}
function bookmarkMenuItems(list) {
  return list.map(b => ({ icon: 'star', label: b.title || b.url, run: () => navigate(active, b.url) }));
}
function bookmarkContext(b, e, anchor = null) {
  if (!b) return;
  const siblings = S.bookmarks.filter(entry => entry.parentId === b.parentId);
  const index = siblings.indexOf(b);
  showMenu(anchor, [
    { icon: 'globe', label: 'Open', run: () => navigate(active, b.url) },
    { icon: 'newtab', label: 'Open in new tab', run: () => createTab(b.url) },
    { icon: 'incog', label: 'Open in incognito tab', run: () => createTab(b.url, { incognito: true }) },
    '-',
    { icon: 'edit', label: 'Edit…', run: () => editLibraryBookmark(b.id, b.parentId) },
    { icon: 'folder', label: 'Move to folder…', run: () => chooseBookmarkDestination([b.id], b.parentId) },
    ...(index > 0 ? [{ icon: 'up', label: 'Move up in folder', run: () => reorderBookmark(b.id, -1) }] : []),
    ...(index >= 0 && index < siblings.length - 1 ? [{ icon: 'down', label: 'Move down in folder', run: () => reorderBookmark(b.id, 1) }] : []),
    { icon: 'trash', label: 'Delete', danger: true, run: () => { S.bookmarks = S.bookmarks.filter(entry => entry.id !== b.id); bookmarkSaveChanges(); } }
  ], e ? { at: { x: e.clientX, y: e.clientY } } : {});
}
let bmBarRendered = false;
function renderBookmarksBar() {
  const bar = $('#bookmarks-bar');
  if (!S.bookmarks.length && !S.bookmarkFolders.length) { bar.innerHTML = `<span class="bm-empty">${icon('star')} </span><span class="bm-empty">Press Ctrl+D to bookmark a page.</span>`; return; }
  const loose = S.bookmarks.map((bookmark, index) => ({ bookmark, index })).filter(({ bookmark }) => !bookmark.parentId);
  const folders = folderChildren(BOOKMARK_ROOT);
  const anim = !bmBarRendered; bmBarRendered = true;
  bar.innerHTML =
    folders.map(f => `<button class="bm bm-folder" data-f="${esc(f.id)}" title="${esc(f.name)}" ${anim ? '' : 'style="animation:none"'}>${icon('folder')}<span>${esc(f.name)}</span></button>`).join('')
    + loose.map(({ bookmark: b, index }) => `<button class="bm" data-i="${index}" title="${esc(b.title)}\n${esc(b.url)}" ${anim ? '' : 'style="animation:none"'}>${favImg(b.fav, b.url, 'star')}<span>${esc(b.title)}</span></button>`).join('')
    + `<button class="bm bm-more" id="bm-more" title="More bookmarks">${icon('fwd')}<b></b></button>`;
  fixImgFallbacks(bar);
  $$('.bm[data-i]', bar).forEach(el => {
    const b = S.bookmarks[+el.dataset.i];
    el.addEventListener('click', e => { if (e.ctrlKey) createTab(b.url, { background: true }); else navigate(active, b.url); });
    el.addEventListener('auxclick', e => { if (e.button === 1) createTab(b.url, { background: true }); });
    el.addEventListener('contextmenu', e => { e.preventDefault(); bookmarkContext(b, e); });
  });
  $$('.bm-folder', bar).forEach(el => el.addEventListener('click', () => {
    const id = el.dataset.f;
    const subfolders = folderChildren(id).map(folder => ({ icon: 'folder', label: folder.name, run: () => openBookmarkFolder(folder.id) }));
    const list = S.bookmarks.filter(b => b.parentId === id);
    const m = showMenu(el, [{ icon: 'bookmark', label: 'Open in Bookmarks', run: () => openBookmarkFolder(id) }, '-', ...subfolders, ...bookmarkMenuItems(list.slice(0, 60))], { align: 'left', cls: 'bm-menu' });
    m.style.maxHeight = '60vh';
  }));
  layoutBookmarksBar();
}
// hide chips that don't fit and put them behind a » button
function layoutBookmarksBar() {
  const bar = $('#bookmarks-bar');
  const more = $('#bm-more', bar);
  if (!more) return;
  const chips = $$('.bm:not(.bm-more)', bar);
  chips.forEach(c => c.classList.remove('bm-hidden'));
  more.style.display = 'none';
  const limit = bar.clientWidth - 70;
  const hidden = [];
  for (const c of chips) if (c.offsetLeft + c.offsetWidth > limit) { c.classList.add('bm-hidden'); hidden.push(c); }
  if (!hidden.length) return;
  more.style.display = '';
  $('b', more).textContent = hidden.length;
  more.onclick = () => showMenu(more, hidden.map(c => c.dataset.f
    ? { icon: 'folder', label: c.title, run: () => openBookmarkFolder(c.dataset.f) }
    : { icon: 'star', label: S.bookmarks[+c.dataset.i].title, run: () => navigate(active, S.bookmarks[+c.dataset.i].url) }));
}
window.addEventListener('resize', () => debounce('bmlayout', layoutBookmarksBar, 120));

/* ------------------------------------------------------------ downloads */
function onDownload(d) {
  let x = S.downloads.find(o => o.id === d.id && o.started === d.started);
  const isNew = !x;
  if (isNew) { x = { ...d }; S.downloads.unshift(x); toast('Downloading ' + d.name); bounceDl(); }
  else Object.assign(x, d);
  if (d.state === 'completed' && !x.notified) { x.notified = true; toast('Downloaded ' + d.name, 'ok'); bounceDl(); }
  if ((d.state === 'cancelled' || d.state === 'interrupted') && !x.notified) { x.notified = true; toast('Download ' + d.state + ': ' + d.name, 'err'); }
  $('#btn-downloads').classList.toggle('active', S.downloads.some(o => o.state === 'progressing'));
  if (openPop && openPop.el.classList.contains('dlpop')) $('#dl-list', openPop.el).innerHTML = dlItems(6);
  if (active && active.internal === 'downloads') { const l = $('#dl-page-list'); if (l) l.innerHTML = dlItems(); }
}
function bounceDl() { const b = $('#btn-downloads'); b.classList.remove('bounce'); void b.offsetWidth; b.classList.add('bounce'); }
function dlItems(limit) {
  const list = limit ? S.downloads.slice(0, limit) : S.downloads;
  if (!list.length) return `<div class="dl-empty">${icon('download')}<div>No downloads yet</div></div>`;
  return list.map((d, i) => {
    const pct = d.total ? Math.round(d.received / d.total * 100) : 0;
    const ext = (d.name.split('.').pop() || 'file').slice(0, 4);
    const live = d.state === 'progressing';
    const sub = live ? `${fmtBytes(d.received)} / ${d.total ? fmtBytes(d.total) : '?'}${d.paused ? ' · paused' : ''}` : d.state === 'completed' ? `${fmtBytes(d.total || d.received)} · ${hostOf(d.url)}` : d.state;
    return `<div class="dli" data-k="${i}" style="animation-delay:${dur(i * 25)}ms">
      <div class="fi">${esc(ext)}</div>
      <div class="meta"><div class="nm" title="${esc(d.path || d.name)}">${esc(d.name)}</div><div class="sub">${esc(sub)}</div>${live ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}</div>
      <div class="acts">${live
        ? `<button class="icon-btn" data-a="${d.paused ? 'resume' : 'pause'}" title="${d.paused ? 'Resume' : 'Pause'}">${icon(d.paused ? 'play' : 'pause')}</button><button class="icon-btn" data-a="cancel" title="Cancel">${icon('x')}</button>`
        : d.state === 'completed' ? `<button class="icon-btn" data-a="open" title="Open">${icon('file')}</button><button class="icon-btn" data-a="show" title="Show in folder">${icon('folder')}</button>` : ''}</div>
    </div>`;
  }).join('');
}
document.addEventListener('click', async e => {
  const b = e.target.closest('.dli [data-a]');
  if (!b) return;
  const d = S.downloads[+b.closest('.dli').dataset.k];
  if (d && b.dataset.a !== 'retry') api.dl(b.dataset.a, d.id, d.started);
});
function downloadsPopover() {
  const el = popover($('#btn-downloads'), `<div class="dlpop"><h4>Downloads <button class="btn sm" id="dl-all">Show all</button></h4><div id="dl-list">${dlItems(6)}</div></div>`, { cls: 'dlwrap' });
  el.classList.add('dlpop');
  $('#dl-all', el).onclick = () => { closePop(); openPage('downloads'); };
}

/* ------------------------------------------------------------ VPN */
function torProgressText(p) {
  const reason = p.fallbackReason ? p.fallbackReason + ' Trying the next route. ' : '';
  return `${reason}${p.route} · ${p.progress}% · ${p.text}`;
}

function vpnStatusText(v) {
  if (S.vpnBusy) return S.torProgress ? torProgressText(S.torProgress) : 'Applying browser proxy settings…';
  if (S.vpnError) return S.vpnError;
  if (!v.enabled) return 'Your traffic goes direct';
  if (v.mode !== 'tor') return `Configured for ${v.type}://${v.host}:${v.port}`;
  const route = S.torRoute || 'Tor';
  return `Connected via ${route}.` + (S.torFallbackReason ? ' ' + S.torFallbackReason : '');
}

function vpnFormHtml() {
  const v = S.settings.vpn;
  const tor = v.mode === 'tor';
  const progress = S.vpnBusy ? S.torProgress : null;
  const disabled = S.vpnBusy ? 'disabled' : '';
  const torModes = [
    ['auto', 'Automatic (last working route first)'],
    ['restricted', 'Restricted network (HTTPS & TCP 443)'],
    ['bridges', 'Bridges only (automatic fallback)'],
    ['direct', 'Direct Tor only'],
    ['bridge', 'Snowflake only (two bridges)'],
    ['webtunnel', 'WebTunnel only'],
    ['obfs4', 'obfs4 only'],
    ['meek_lite', 'meek HTTPS only'],
    ['custom', 'Custom bridges only']
  ];
  const torMode = torModes.some(([id]) => id === v.torConnection) ? v.torConnection : 'auto';
  return `
    <div class="vpn-hero ${v.enabled && !S.vpnBusy && !S.vpnError ? 'on' : ''} ${S.vpnBusy ? 'busy' : ''}">
      <div class="vpn-orb">${icon('shield')}</div>
      <div class="txt"><b>${S.vpnBusy ? 'Connecting…' : S.vpnError ? 'Web requests blocked' : v.enabled ? 'Proxy enabled' : 'Not connected'}</b>
        <small class="vpn-sub" role="status">${esc(vpnStatusText(v))}</small></div>
      <label class="switch big-switch"><input type="checkbox" id="vpn-toggle" aria-label="Enable browser proxy" ${v.enabled ? 'checked' : ''} ${disabled}><b></b></label>
    </div>
    <div class="torbar ${progress ? 'show' : ''}" aria-hidden="true"><i style="width:${progress?.progress || 0}%"></i></div>
    <div class="seg" id="vpn-seg"><span class="seg-pill"></span>
      <button data-m="tor" class="${tor ? 'on' : ''}" ${disabled}>Tor network (free)</button>
      <button data-m="custom" class="${!tor ? 'on' : ''}" ${disabled}>Custom proxy</button>
    </div>
    ${tor ? `<div class="vpn-form"><div class="full">
      <label>Tor connection
        <select class="inp" data-v="torConnection" ${disabled}>
          ${torModes.map(([id, label]) => `<option value="${id}" ${torMode === id ? 'selected' : ''}>${label}</option>`).join('')}
        </select>
      </label></div>
      ${['auto', 'restricted', 'bridges', 'custom', 'webtunnel'].includes(torMode) ? `<div class="full">
        <label>Custom Tor bridges
          <textarea class="inp" data-v="torBridges" rows="3" maxlength="12000" autocomplete="off" spellcheck="false" ${disabled}>${esc(v.torBridges)}</textarea>
        </label>
        <div class="vpn-note">${torMode === 'restricted'
          ? 'Leave blank to try meek HTTPS then obfs4 on port 443. To try your own bridges first, paste WebTunnel or obfs4 (443) lines from bridges.torproject.org. No direct Tor or Snowflake attempts.'
          : 'Paste one obfs4 or WebTunnel bridge per line. If Tor stalls at 10%, try Restricted network.'}</div>
      </div>` : ''}
      </div>
      <div class="vpn-note">Tor covers Nexio browsing only. Web requests stay blocked until connected. Turning the proxy off allows direct browsing.</div>
      ${!S.torAvailable ? '<div class="vpn-note">Install Tor on Linux or reinstall Nexio on Windows.</div>'
        : !S.torBridgeAvailable ? '<div class="vpn-note">Bridges require Lyrebird. Install it on Linux or reinstall Nexio on Windows.</div>' : ''}`
    : `<div class="vpn-form">
        <div class="full"><label>Protocol</label><select class="inp" data-v="type">${['http', 'https', 'socks4', 'socks5'].map(p => `<option value="${p}" ${v.type === p ? 'selected' : ''}>${p === 'socks4' ? 'SOCKS4 (local DNS)' : p.toUpperCase()}</option>`).join('')}</select></div>
        <div><label>Server / host</label><input class="inp" data-v="host" value="${esc(v.host)}" placeholder="e.g. 127.0.0.1, ::1, or proxy.example.com" spellcheck="false"></div>
        <div><label>Port</label><input class="inp" data-v="port" value="${esc(v.port)}" placeholder="1080" spellcheck="false"></div>
        <div class="full"><label>Bypass list</label><input class="inp" data-v="bypass" value="${esc(v.bypass)}" placeholder="<local>;*.example.com" spellcheck="false"></div>
        <div class="full vpn-note" style="padding:0">On a managed network, use the proxy address supplied by your network administrator.</div>
        ${v.enabled && !S.vpnError && ['http', 'https'].includes(v.type) ?
          `<div class="full"><button type="button" class="btn sm" id="vpn-auth" ${disabled}>Proxy sign-in</button></div>` : ''}
        <div class="full vpn-note" style="padding:0">Each bypass rule connects to matching destinations directly and exposes your network address to them. Leave this empty to proxy all matching web traffic.</div>
      </div>`}
    ${S.vpnBusy && tor ? '<button class="btn sm" id="vpn-cancel">Stop connecting</button>' : ''}
    ${S.vpnError && v.enabled ? '<button class="btn sm" id="vpn-retry">Retry connection</button>' : ''}
    <div class="ipbox"><div class="ip" id="vpn-ip">${ipText()}</div><button class="btn sm" id="vpn-check" ${disabled}>${icon('globe')}Check IP</button></div>`;
}
function ipText() {
  const i = S.ip;
  if (!i) return 'Your public IP: <b>unknown</b>';
  if (i.error) return `IP check failed: ${esc(i.error)}`;
  const where = [i.city, i.country].filter(Boolean).join(', ');
  return `IP <b>${esc(i.ip)}</b>${where ? ' · ' + esc(where) : ''}${i.tor ? ' · <b style="color:#22c55e">via Tor ✓</b>' : ''}`;
}
function bindVpnForm(root, rerender) {
  const seg = $('#vpn-seg', root);
  const pill = $('.seg-pill', seg);
  const placePill = () => { const on = $('button.on', seg); if (on) { pill.style.left = on.offsetLeft + 'px'; pill.style.width = on.offsetWidth + 'px'; } };
  requestAnimationFrame(placePill);
  $$('button[data-m]', seg).forEach(b => b.addEventListener('click', async () => {
    if (S.settings.vpn.mode === b.dataset.m) return;
    const was = S.settings.vpn.enabled;
    S.settings.vpn.mode = b.dataset.m;
    saveSettings();
    if (was) await setVpn(true, true);
    rerender();
  }));
  $$('[data-v]', root).forEach(i => i.addEventListener('change', async () => {
    S.settings.vpn[i.dataset.v] = i.value.trim();
    saveSettings();
    if (S.settings.vpn.enabled) await setVpn(true);
    else if (i.dataset.v === 'torConnection') rerender();
  }));
  $('#vpn-toggle', root).addEventListener('change', async e => { await setVpn(e.target.checked); rerender(); });
  $('#vpn-cancel', root)?.addEventListener('click', () => api.cancelTor());
  $('#vpn-retry', root)?.addEventListener('click', () => setVpn(true));
  $('#vpn-auth', root)?.addEventListener('click', async () => {
    const endpoint = await api.proxyAuthEndpoint().catch(() => null);
    if (!endpoint) return toast('Enable the HTTP or HTTPS proxy first.', 'err');
    closePop();
    const fields = await modal(`Sign in to ${endpoint}`, [{ label: 'Proxy username' }, { label: 'Proxy password', secret: true }], 'Sign in');
    if (!fields) return;
    const result = await api.setProxyCredentials(endpoint, ...fields).catch(() => null);
    if (!result?.ok) return toast(result?.error || 'Could not set proxy credentials.', 'err');
    toast('Proxy credentials are ready for this session. Reload the page to retry.', 'ok', 5000);
  });
  $('#vpn-check', root).addEventListener('click', async () => { $('#vpn-ip', root).textContent = 'Checking…'; await checkIp(); const el = $('#vpn-ip', root); if (el) el.innerHTML = ipText(); });
}
function vpnPopover() {
  const render = () => {
    const el = openPop && openPop.el.classList.contains('vpnpop') ? openPop.el : null;
    if (!el) return;
    $('.vpn', el).innerHTML = vpnFormHtml();
    bindVpnForm(el, render);
  };
  const el = popover($('#btn-vpn'), `<div class="vpn">${vpnFormHtml()}</div>`, { cls: 'vpnpop' });
  bindVpnForm(el, render);
  S.rerenderVpn = render;
}
async function setVpn(on, quiet) {
  if (S.vpnBusy) return;
  const v = S.settings.vpn;
  if (on) {
    v.enabled = true;
    api.storeSet('settings', S.settings);
  }
  S.torProgress = null;
  S.ip = null;
  S.vpnBusy = true; updateStatus(); rerenderVpnViews();
  const r = await api.setProxy({ ...v, enabled: on }).catch(() => ({ error: 'Could not configure the proxy' }));
  S.vpnBusy = false;
  S.vpnError = r?.error || null;
  S.torRoute = r?.torRoute || null;
  S.torFallbackReason = r?.torFallbackReason || null;
  if (S.vpnError) {
    v.enabled = true;
    toast(r.error, 'err', 5200);
  } else {
    v.enabled = on;
    if (!quiet) toast(S.torRoute ? vpnStatusText(v) : on ? 'Browser proxy enabled' : 'Browser proxy disabled', on ? 'ok' : '');
  }
  saveSettings();
  updateStatus();
  rerenderVpnViews();
  if (!quiet && !S.vpnError && on && v.mode !== 'tor') checkIp().then(() => { rerenderVpnViews(); updateStatus(); });
}
function rerenderVpnViews() {
  if (openPop && openPop.el.classList.contains('vpnpop') && S.rerenderVpn) S.rerenderVpn();
  if (active && active.internal === 'settings') { const c = $('#set-vpn-box'); if (c) { c.innerHTML = vpnFormHtml(); bindVpnForm(c, rerenderVpnViews); } }
}
async function checkIp() { S.ip = await api.checkIp(); updateStatus(); return S.ip; }

/* ------------------------------------------------------------ Google account */
function accountHtml() {
  return '<div class="acct">' +
    '<div class="acct-hero"><div class="acct-av">' + icon('google') + '</div><div><b>Google session</b><small>Use Google services in a separate browser session.</small></div></div>' +
    '<button class="btn primary wide" data-g="signin">Open Google sign-in</button>' +
    '<div class="acct-links"><button class="btn sm" data-g="gmail">Gmail</button><button class="btn sm" data-g="youtube">YouTube</button><button class="btn sm" data-g="drive">Drive</button><button class="btn sm" data-g="account">Manage account</button></div>' +
    '<div class="acct-links"><button class="btn sm" data-g="signout">Open Google sign-out</button>' +
    '<button class="btn sm" data-google-clear>Clear Google session</button></div>' +
    '<p class="acct-note">YouTube, Gmail and Drive share this session. Right-click a tab to open it in the Google session or your default browser.</p></div>';
}
function bindAccount(root) {
  $$('[data-g]', root).forEach(button => button.addEventListener('click', async () => {
    closePop();
    if (!await api.googleOpen(button.dataset.g).catch(() => false)) toast('Could not open the Google session', 'err');
  }));
  $('[data-google-clear]', root)?.addEventListener('click', async () => {
    closePop();
    const result = await api.googleClear().catch(() => ({ error: 'Could not clear the Google session' }));
    if (result) toast(result.ok ? 'Google session cleared on this device' : result.error, result.ok ? 'ok' : 'err');
  });
}
function profilePopover() {
  bindAccount(popover($('#btn-profile'), accountHtml(), { cls: 'acctpop' }));
}

async function openPdfFiles() {
  const incognito = !!active?.incognito;
  try {
    const files = await api.openPdfs();
    files.forEach((url, i) => createTab(url, { background: i > 0, lazy: i > 0, incognito }));
  } catch { toast('Could not open PDF files', 'err'); }
}
function isPdfUrl(url) {
  try { return /\.pdf$/i.test(new URL(url).pathname); } catch { return false; }
}

/* ------------------------------------------------------------ import from other browsers */
const BROWSER_MARK = { chrome: 'C', edge: 'E', brave: 'B', vivaldi: 'V', chromium: 'C', opera: 'O', operagx: 'GX', firefox: 'F' };
function mergeImport(res, label) {
  const haveB = new Set(S.bookmarks.map(b => JSON.stringify([b.parentId, b.url])));
  let nb = 0, nh = 0;
  for (const b of res.bookmarks || []) {
    let parentId = ensureBookmarkFolder('Imported from ' + (label || 'file'), BOOKMARK_ROOT).id;
    for (const name of (b.folderPath || []).slice(0, 50)) if (typeof name === 'string' && name.trim()) parentId = ensureBookmarkFolder(name.trim(), parentId).id;
    const key = JSON.stringify([parentId, b.url]);
    if (haveB.has(key)) continue;
    haveB.add(key);
    S.bookmarks.push({ id: bookmarkId(), parentId, title: b.title, url: b.url, time: Date.now() });
    nb++;
  }
  if (res.history && res.history.length) {
    const seen = new Set(S.history.map(h => h.url + '|' + h.time));
    for (const h of res.history) if (!seen.has(h.url + '|' + h.time)) { S.history.push({ url: h.url, title: h.title, time: h.time, fav: null }); nh++; }
    S.history.sort((a, b) => b.time - a.time);
    S.history = S.history.slice(0, HISTORY_LIMIT);
  }
  if (nb) bookmarkSaveChanges();
  saveHistory();
  return { nb, nh };
}
let importOpen = false;
async function importDialog(welcome) {
  if (importOpen) return;
  importOpen = true;
  const sources = await api.importDetect().catch(() => []);
  const w = document.createElement('div');
  w.className = 'modal-wrap imp-wrap';
  w.innerHTML = `<div class="modal imp">
    ${welcome ? `<div class="imp-logo">${logoSvg()}</div><h3 class="imp-title">Welcome to Nexio</h3><p class="imp-sub">Bring your bookmarks and history over from the browser you used before.</p>` : `<h3>${icon('import')} Import from another browser</h3><p class="imp-sub left">Bookmarks go into their own folder on the bookmarks bar.</p>`}
    <div class="imp-list">${sources.length ? sources.map((s, i) => `<label class="imp-src"><input type="radio" name="src" value="${i}" ${i === 0 ? 'checked' : ''}><span class="imp-mark">${BROWSER_MARK[s.id] || '?'}</span><span class="imp-name"><b>${esc(s.browser)}</b><small>${esc(s.profile)}</small></span><i class="imp-dot"></i></label>`).join('')
      : '<div class="imp-none">No other browsers were found on this PC.</div>'}</div>
    <div class="imp-what"><label><input type="checkbox" id="imp-b" checked> Bookmarks</label><label><input type="checkbox" id="imp-h" checked> History</label></div>
    <div class="imp-status" id="imp-status"><span class="imp-msg">Pick a browser and press Import.</span><div class="imp-bar"><i></i></div></div>
    <div class="row"><button class="btn" data-x>${welcome ? 'Skip' : 'Cancel'}</button><button class="btn" id="imp-html">${icon('file')}Bookmarks file…</button><button class="btn primary" id="imp-go" ${sources.length ? '' : 'disabled'}>${icon('import')}Import</button></div>
  </div>`;
  hydrateIcons(w);
  document.body.appendChild(w);
  const close = () => { importOpen = false; w.classList.add('out'); setTimeout(() => w.remove(), dur(240)); };
  $('[data-x]', w).onclick = close;
  w.addEventListener('mousedown', e => { if (e.target === w && !w.classList.contains('busy')) close(); });
  const status = $('#imp-status', w), msg = $('.imp-msg', status);
  const setBusy = on => { w.classList.toggle('busy', on); $$('.row .btn, .imp-src input, .imp-what input', w).forEach(b => { b.disabled = on; }); };
  const done = (r, label) => {
    const { nb, nh } = mergeImport(r, label);
    setBusy(false);
    status.className = 'imp-status done';
    msg.innerHTML = `<span class="imp-ok">${icon('check')}</span><span>Imported <b>${nb}</b> bookmarks and <b>${nh.toLocaleString()}</b> history entries${label ? ' from ' + esc(label) : ''}.${r.errors && r.errors.length ? `<br><small>${esc(r.errors.join(' · '))}</small>` : ''}</span>`;
    const go = $('#imp-go', w);
    go.innerHTML = `${icon('check')}Done`;
    go.onclick = close;
    if (active && ['bookmarks', 'history'].includes(active.internal)) renderInternal(active.internal);
  };
  $('#imp-go', w).onclick = async () => {
    const src = sources[+(($('input[name=src]:checked', w) || {}).value)];
    if (!src) return;
    setBusy(true);
    status.className = 'imp-status busy';
    msg.textContent = `Importing from ${src.browser}…`;
    await new Promise(r => setTimeout(r, 60)); // let the progress bar start before the heavy work
    const r = await api.importRun(src.idx, { bookmarks: $('#imp-b', w).checked, history: $('#imp-h', w).checked });
    done(r, src.browser);
  };
  $('#imp-html', w).onclick = async () => {
    const r = await api.importHtml();
    if (r) done(r, 'bookmarks file');
  };
}

/* ------------------------------------------------------------ themes (shared by settings + palette) */
function selectThemePreset(k) {
  const s = S.settings;
  s.theme = k;
  if (THEMES[k]) { s.colors = { ...THEMES[k] }; delete s.colors.name; delete s.colors.style; }
}
function applyTheme(k) {
  selectThemePreset(k);
  settingChanged('theme');
  if (active && active.internal) renderInternal(active.internal);
}

function cycleTheme(direction) {
  if (!S.settings || $('#onb')) return;
  const themes = [...Object.keys(THEMES), ...(S.settings.userThemes || []).map(theme => theme.id)];
  const current = themes.indexOf(S.settings.theme);
  const next = current < 0 ? (direction > 0 ? 0 : themes.length - 1) : (current + direction + themes.length) % themes.length;
  applyTheme(themes[next]);
}

/* ------------------------------------------------------------ incognito new tab */
function incogHero() {
  const vpn = S.settings.vpn.enabled;
  return `<div class="ig">
    <div class="ig-mask">${icon('incog')}<i></i><i></i><i></i></div>
    <h2 class="ig-title">You're incognito</h2>
    <p class="ig-sub">This tab leaves no trace on this PC — history, cookies and site data vanish when you close Nexio.</p>
    <div class="ig-cards">
      <div class="ig-card"><b>${icon('check')}Not saved</b><span>Browsing history · Cookies · Site data · Form entries</span></div>
      <div class="ig-card warn"><b>${icon('info')}Still visible to</b><span>Websites you visit · Your network & internet provider</span></div>
    </div>
    <button class="btn sm ig-vpn ${vpn ? 'on' : ''}" id="ig-vpn">${icon('shield')}${vpn ? 'Browser proxy is on' : 'Turn on the browser proxy'}</button>
  </div>`;
}

/* ------------------------------------------------------------ screenshot */
async function takeScreenshot() {
  const t = active;
  const id = t && !t.internal && t.ready ? t.view.getWebContentsId() : null;
  const r = await api.screenshot(id);
  if (r.error) return toast(r.error, 'err');
  const f = document.createElement('div');
  f.className = 'shot-flash';
  $('#content').appendChild(f);
  setTimeout(() => f.remove(), dur(700) + 50);
  toast('Screenshot copied — also saved to Pictures\\Nexio', 'ok');
}

/* ------------------------------------------------------------ picture-in-picture */
async function pictureInPicture() {
  const t = active;
  if (!t || t.internal || !t.ready) return toast('Open a page with a video first');
  try {
    const r = await t.view.executeJavaScript(`(async () => {
      if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return 'exit'; }
      const v = [...document.querySelectorAll('video')].filter(v => v.readyState > 0).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
      if (!v) return 'none';
      v.disablePictureInPicture = false;
      await v.requestPictureInPicture();
      return 'ok';
    })()`, true);
    if (r === 'none') toast('No video found on this page');
    else if (r === 'ok') toast('Video popped out — it stays on top while you browse', 'ok');
    else toast('Video put back');
  } catch (e) { toast('Picture-in-picture failed: ' + e.message, 'err'); }
}

/* ------------------------------------------------------------ zen mode */
function toggleZen(force) {
  const on = typeof force === 'boolean' ? force : !document.body.classList.contains('zen');
  document.body.classList.toggle('zen', on);
  if (on) toast('Zen mode — press F9 or Esc to exit', '', 1800);
}

function muteAll() {
  const live = tabs.filter(t => t.ready && !t.internal);
  const mute = live.some(t => !t.muted);
  live.forEach(t => { t.muted = mute; t.view.setAudioMuted(mute); updateTab(t); });
  toast(mute ? 'All tabs muted' : 'All tabs unmuted');
}

/* ------------------------------------------------------------ command palette (Ctrl+Shift+P) */
function paletteCommands() {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  return [
    c('New tab', 'newtab', 'Ctrl+T', () => createTab()),
    c('New incognito tab', 'incog', 'Ctrl+Shift+N', () => createTab('emi://newtab', { incognito: true })),
    c('Reopen closed tab', 'history', 'Ctrl+Shift+T', reopenClosed),
    c('Take screenshot', 'camera', 'Ctrl+Shift+S', takeScreenshot),
    c('Picture-in-picture video', 'pip', 'Ctrl+Shift+X', pictureInPicture),
    c('Zen mode', 'expand', 'F9', () => toggleZen()),
    c(S.settings.vpn.enabled ? 'Turn Proxy off' : 'Turn proxy on', 'shield', '', () => setVpn(!S.settings.vpn.enabled)),
    c('Mute / unmute all tabs', 'mute', '', muteAll),
    c('Sleep background tabs', 'moon', '', sleepBackgroundTabs),
    c('Find in page', 'search', 'Ctrl+F', openFind),
    c('Bookmark this page', 'star', 'Ctrl+D', toggleBookmark),
    c('Copy page address', 'copy', '', () => { if (active) { navigator.clipboard.writeText(active.url); toast('Address copied'); } }),
    c('Duplicate tab', 'duplicate', '', () => active && duplicateTab(active)),
    c('Close other tabs', 'tabs', '', () => tabs.filter(x => x !== active).forEach(closeTab)),
    c('Import from another browser', 'import', '', () => importDialog(false)),
    c('Google session', 'google', '', profilePopover),
    c('History', 'history', 'Ctrl+H', () => openPage('history')),
    c('Downloads', 'download', 'Ctrl+J', () => openPage('downloads')),
    c('Bookmarks', 'bookmark', 'Ctrl+Shift+O', openBookmarkLibrary),
    c('Site graph', 'network', 'Ctrl+Alt+G', nxToggleSiteGraph),
    c('Notepad', 'notepad', '', () => toggleStickyNotes()),
    c('Tab Time Machine', 'history', '', openTabTimeMachine),
    c('Settings', 'settings', 'Ctrl+,', () => openPage('settings')),
    c('Print', 'print', 'Ctrl+P', () => active && active.ready && !active.internal && active.view.print()),
    c('Full screen', 'expand', 'F11', () => api.win('fullscreen')),
    c('Developer tools', 'code', 'F12', devtools),
    c('Toggle responsive viewport', 'layout', 'Ctrl+Shift+M', toggleViewportPreview),
    ...Object.entries(THEMES).map(([k, t]) => c('Theme: ' + t.name, 'palette', '', () => applyTheme(k)))
  ];
}
function fuzzy(s, q) {
  if (!q) return 1;
  s = (s || '').toLowerCase();
  const i = s.indexOf(q);
  if (i >= 0) return 3 - (i > 0 ? 1 : 0);
  let j = 0;
  for (const ch of s) { if (ch === q[j]) j++; if (j === q.length) return .5; }
  return 0;
}
function buildPalette(q) {
  const out = [];
  const group = (head, list, max) => { list.slice(0, max).forEach((it, i) => out.push({ ...it, head: i === 0 ? head : null })); };
  if (q) {
    const url = resolveInput(q);
    group('Go', [{ label: q, sub: url.startsWith('http') && !/[?&]q=/.test(url) ? 'Open address' : 'Search the web', ico: icon('fwd'), run: () => navigate(active, q) }], 1);
  }
  const rank = (list, f) => list.map(x => ({ x, s: f(x) })).filter(o => o.s > 0).sort((a, b) => b.s - a.s).map(o => o.x);
  group('Tabs', rank(tabs, t => Math.max(fuzzy(t.title, q), fuzzy(t.url, q))).map(t => ({
    label: t.title || 'New Tab', sub: t.internal ? 'emi://' + t.internal : hostOf(t.url), ico: t.favicon ? `<img src="${esc(t.favicon)}" alt="">` : icon(t.incognito ? 'incog' : 'tabs'), run: () => activate(t)
  })), q ? 5 : 6);
  group('Commands', rank(paletteCommands(), c => fuzzy(c.label, q)), q ? 8 : 10);
  if (q) {
    group('Bookmarks', rank(S.bookmarks, b => Math.max(fuzzy(b.title, q), fuzzy(b.url, q)) >= 2 ? 1 : 0).map(b => ({ label: b.title, sub: hostOf(b.url), ico: icon('star'), run: () => navigate(active, b.url) })), 4);
    group('History', rank(S.history.slice(0, 2000), h => Math.max(fuzzy(h.title, q), fuzzy(h.url, q)) >= 2 ? 1 : 0).map(h => ({ label: h.title, sub: hostOf(h.url), ico: icon('history'), run: () => navigate(active, h.url) })), 4);
  }
  return out;
}
function closePalette() {
  const w = $('#palette');
  if (!w) return;
  w.classList.add('out');
  setTimeout(() => w.remove(), dur(180) + 10);
}
function openPalette() {
  if ($('#palette')) return closePalette();
  closePop(); hidePreview();
  const w = document.createElement('div');
  w.id = 'palette';
  w.className = 'pal-wrap';
  w.innerHTML = `<div class="pal"><div class="pal-in">${icon('search')}<input id="pal-q" placeholder="Search tabs, commands, bookmarks, history…" spellcheck="false" autocomplete="off"><kbd>Esc</kbd></div><div class="pal-list" id="pal-list"></div><div class="pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> run</span><span><kbd>Ctrl+Shift+P</kbd> toggle</span></div></div>`;
  document.body.appendChild(w);
  const q = $('#pal-q', w), list = $('#pal-list', w);
  let items = [], sel = 0;
  const draw = () => {
    list.innerHTML = items.map((it, i) => `${it.head ? `<div class="pal-h">${esc(it.head)}</div>` : ''}<div class="pal-i ${i === sel ? 'sel' : ''}" data-i="${i}">${it.ico}<span class="pal-t">${esc(it.label)}</span>${it.sub ? `<span class="pal-s">${esc(it.sub)}</span>` : ''}${it.k ? `<kbd>${esc(it.k)}</kbd>` : ''}</div>`).join('') || '<div class="pal-empty">No matches</div>';
    $$('img', list).forEach(img => img.onerror = () => img.replaceWith(document.createRange().createContextualFragment(icon('globe'))));
    const s = $('.pal-i.sel', list); if (s) s.scrollIntoView({ block: 'nearest' });
  };
  const render = () => { items = buildPalette(q.value.trim().toLowerCase()); sel = 0; draw(); };
  const run = i => { const it = items[i]; if (!it) return; closePalette(); setTimeout(() => it.run(), 10); };
  q.addEventListener('input', render);
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!items.length) return; sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePalette(); }
  });
  list.addEventListener('mousedown', e => { const r = e.target.closest('.pal-i'); if (r) { e.preventDefault(); run(+r.dataset.i); } });
  list.addEventListener('mousemove', e => { const r = e.target.closest('.pal-i'); if (r && +r.dataset.i !== sel) { sel = +r.dataset.i; $$('.pal-i', list).forEach(x => x.classList.toggle('sel', +x.dataset.i === sel)); } });
  w.addEventListener('mousedown', e => { if (e.target === w) closePalette(); });
  render();
  setTimeout(() => q.focus(), 10);
}

/* ------------------------------------------------------------ closing animation */
api.on('app-closing', async () => {
  closePop(); hidePreview(); flushSaves();
  await stickyNotes?.save();
  api.win('close-now', !!S.settings?.closeAnimation && dur(1) > 0);
});

/* ------------------------------------------------------------ pause ambient animations in background */
function updateIdle() {
  const idle = !!(S.settings && S.settings.pauseWhenUnfocused && S.settings.perfMode !== 'silky') && (document.hidden || !document.hasFocus());
  document.body.classList.toggle('idle', idle);
}
reducedMotion.addEventListener('change', () => {
  if (!S.settings) return;
  applySettings();
  if (active?.internal === 'newtab') renderInternal('newtab');
});
window.addEventListener('focus', updateIdle);
window.addEventListener('blur', () => setTimeout(updateIdle, 50));
document.addEventListener('visibilitychange', updateIdle);

/* ------------------------------------------------------------ main menu */
function mainMenu() {
  const t = active;
  const anchor = $('#btn-menu');
  const zoomRow = `<div class="mrow"><span class="lbl">${icon('zoomin')}Zoom</span><button class="icon-btn" id="mz-out" aria-label="Zoom out">${icon('min')}</button><span class="val" id="mz-val">${Math.round((t ? t.zoom : 1) * 100)}%</span><button class="icon-btn" id="mz-in" aria-label="Zoom in">${icon('plus')}</button><button class="icon-btn" id="mz-fs" title="Full screen (F11)">${icon('expand')}</button></div>`;
  const heading = label => ({ html: `<div class="mhead">${label}</div>` });
  const el = showMenu(anchor, [
    { icon: 'newtab', label: 'New tab', k: 'Ctrl+T', run: () => createTab() },
    { icon: 'file', label: 'Open PDFs…', k: 'Ctrl+O', run: openPdfFiles },
    { icon: 'incog', label: 'New incognito tab', k: 'Ctrl+Shift+N', run: () => createTab('emi://newtab', { incognito: true }) },
    { icon: 'settings', label: 'Settings', k: 'Ctrl+,', run: () => openPage('settings') },
    '-',
    { html: zoomRow },
    heading('Library'),
    { icon: 'history', label: 'History', k: 'Ctrl+H', run: () => openPage('history') },
    { icon: 'download', label: 'Downloads', k: 'Ctrl+J', run: () => openPage('downloads') },
    { icon: 'bookmark', label: 'Bookmarks', k: 'Ctrl+Shift+O', run: openBookmarkLibrary },
    '-',
    { icon: 'search', label: 'Find in page', k: 'Ctrl+F', run: openFind },
    { icon: 'command', label: 'Command palette', k: 'Ctrl+Shift+P', run: openPalette },
    { html: '<details class="menu-tools"><summary>More tools</summary></details>' },
    { icon: 'network', label: 'Site graph', k: 'Ctrl+Alt+G', run: nxToggleSiteGraph },
    { icon: 'history', label: 'Tab Time Machine', run: () => openTabTimeMachine() },
    { icon: 'shield', label: 'Browser proxy', run: () => openPage('settings', 'vpn') },
    { icon: 'import', label: 'Import from another browser…', run: () => importDialog(false) },
    { icon: 'google', label: 'Google session', run: () => profilePopover() },
    heading('Page actions'),
    { icon: 'camera', label: 'Screenshot', k: 'Ctrl+Shift+S', run: takeScreenshot },
    { icon: 'pip', label: 'Picture-in-picture video', k: 'Ctrl+Shift+X', run: pictureInPicture },
    { icon: 'expand', label: 'Zen mode', k: 'F9', run: () => toggleZen() },
    { icon: 'print', label: 'Print…', k: 'Ctrl+P', run: () => active && active.ready && !active.internal && active.view.print() },
    heading('Developer'),
    { icon: 'code', label: 'Developer tools', k: 'F12', run: devtools },
    { icon: 'layout', label: 'Responsive viewport', k: 'Ctrl+Shift+M', run: toggleViewportPreview },
    { icon: 'file', label: 'View page source', k: 'Ctrl+U', run: viewSource },
    heading('Nexio'),
    { icon: 'palette', label: 'Customize look', run: () => openPage('settings', 'appearance') },
    { icon: 'info', label: 'About Nexio', run: () => openPage('settings', 'about') },
    { icon: 'x', label: 'Exit', danger: true, run: () => api.win('close') }
  ], { cls: 'main-menu', onClose: () => {
    anchor.setAttribute('aria-expanded', 'false');
    if (el.contains(document.activeElement)) anchor.focus();
  } });
  anchor.setAttribute('aria-expanded', 'true');
  const tools = $('.menu-tools', el);
  while (tools.nextElementSibling) tools.appendChild(tools.nextElementSibling);
  const scale = S.settings.uiScale / 100;
  const top = anchor.getBoundingClientRect().bottom / scale + 6;
  el.style.top = top + 'px';
  el.style.maxHeight = (innerHeight / scale - top - 8) + 'px';
  $('#mz-in', el).onclick = zoomIn;
  $('#mz-out', el).onclick = zoomOut;
  $('#mz-fs', el).onclick = () => { closePop(); api.win('fullscreen'); };
}
function devtools() {
  const t = active;
  if (t && !t.internal && t.ready) t.view.isDevToolsOpened() ? t.view.closeDevTools() : t.view.openDevTools();
  else api.win('devtools');
}
function viewSource() { const t = active; if (t && !t.internal && /^https?:/.test(t.url)) createTab('view-source:' + t.url, { afterActive: true }); }
function openPage(name, section) {
  const existing = tabs.find(t => t.internal === name);
  if (existing) { existing.subsection = section || null; activate(existing); if (section) scrollToSection(section); return; }
  if (active && active.internal === 'newtab') navigate(active, 'emi://' + name + (section ? '#' + section : ''));
  else createTab('emi://' + name + (section ? '#' + section : ''), { afterActive: true });
}

/* ------------------------------------------------------------ internal pages */
let clockTimer = null;
function renderInternal(name) {
  const el = $('#internal');
  clearInterval(clockTimer);
  el.scrollTop = 0;
  ({ newtab: renderNewTab, settings: renderSettings, history: renderHistory, bookmarks: renderBookmarks, downloads: renderDownloads, plugins: renderPlugins }[name] || renderNewTab)(el);
  hydrateIcons(el);
  fixImgFallbacks(el);
}

/* --- new tab --- */
function clockHtml() {
  const d = new Date();
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  let suf = '';
  if (!S.settings.clock24) { suf = h >= 12 ? ' PM' : ' AM'; h = h % 12 || 12; }
  return `${String(h).padStart(2, '0')}<span class="colon">:</span>${m}<small>${suf}</small>`;
}
function tileIcon(u, t) {
  let origin = '';
  try { origin = new URL(u).origin; } catch { }
  const letter = esc((t || hostOf(u) || '?')[0].toUpperCase());
  if (!origin) return letter;
  const chain = iconChain(u);
  return `<span class="ti-fallback" aria-hidden="true">${letter}</span><img src="${esc(chain[0])}" alt="" data-letter="${letter}" data-chain="${esc(chain.slice(1).join(' '))}">`;
}
function renderNewTab(el) {
  const s = S.settings;
  const tab = active;
  const incognito = tab?.incognito;
  const d = new Date();
  el.innerHTML = `<div class="nt">
    ${ntBackgroundHtml()}
    ${s.ntGrid ? '<div class="nt-grid"></div>' : ''}
    ${s.ntBlobs ? '<div class="nt-blobs"><i></i><i></i><i></i></div>' : ''}
    <div class="nt-center">
      ${incognito ? incogHero() : `<h1 class="nt-brand"><span class="nt-logo" aria-hidden="true">${logoSvg()}</span>Nexio</h1>`}
      ${s.showClock ? `<div class="nt-meta"><span class="nt-clock" id="nt-clock">${clockHtml()}</span><span class="nt-date">${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span></div>` : ''}
      ${!incognito && (s.greeting || s.userName) ? `<div class="nt-greet">${esc(s.greeting)}</div>` : ''}
      <form class="nt-search" id="nt-form">${icon('search')}<input id="nt-q" aria-label="Search or enter an address" placeholder="Search ${esc((ENGINES[s.searchEngine] || ENGINES.google).name)} or enter an address" spellcheck="false" autocomplete="off"></form>
      <section class="nt-shortcuts" aria-labelledby="nt-shortcuts-label">
        <div class="nt-section-head">
          <h2 id="nt-shortcuts-label">Shortcuts</h2>
          <button class="nt-add" id="nt-add" type="button">${icon('plus')}Add shortcut</button>
        </div>
        <div class="nt-dial" id="nt-dial">
          ${s.speedDial.map((x, i) => `<div class="tile" data-i="${i}">
            <button type="button" class="tile-open" title="${esc(x.u)}"><span class="ti">${tileIcon(x.u, x.t)}</span><span class="tn">${esc(x.t)}</span></button>
            <button type="button" class="tx" aria-label="Options for ${esc(x.t)}" aria-expanded="false" title="Shortcut options">${icon('menu')}</button>
          </div>`).join('')}
        </div>
      </section>
    </div>
    <div class="nt-custom nt-actions">${!incognito ? `<button class="btn sm" id="nt-notes">${icon('notepad')}Notes</button>` : ''}<button class="btn sm" id="nt-custom">${icon('palette')}Customize</button></div>
  </div>`;
  $$('img[data-letter]', el).forEach(img => {
    img.onload = () => { if (img.naturalWidth <= 1) return img.onerror(); img.parentElement.classList.add('has-img'); };
    img.onerror = () => {
      const rest = (img.dataset.chain || '').split(' ').filter(Boolean);
      if (rest.length) { img.dataset.chain = rest.slice(1).join(' '); img.src = rest[0]; }
      else { const p = img.parentElement; p.classList.remove('has-img'); p.textContent = img.dataset.letter; }
    };
  });
  $('#nt-form', el).addEventListener('submit', e => {
    e.preventDefault();
    const q = $('#nt-q', el).value.trim();
    if (!q) return;
    nxSlopSearch(q, resolveInput(q));
    navigate(active, q);
  });
  $$('.tile[data-i]', el).forEach(tile => {
    const x = s.speedDial[+tile.dataset.i];
    const open = $('.tile-open', tile);
    const options = $('.tx', tile);
    open.addEventListener('click', e => {
      if (e.ctrlKey) createTab(x.u, { background: true }); else navigate(active, x.u);
    });
    open.addEventListener('auxclick', e => { if (e.button === 1) createTab(x.u, { background: true }); });
    const showOptions = at => {
      if (openPop?.anchor === options) return closePop();
      const menu = showMenu(options, [
        { icon: 'newtab', label: 'Open in new tab', run: () => createTab(x.u) },
        { icon: 'edit', label: 'Edit…', run: async () => {
          const r = await modal('Edit shortcut', [{ label: 'Name', value: x.t }, { label: 'Address', value: x.u }]);
          if (!r) { if (options.isConnected) options.focus(); return; }
          x.t = r[0] || x.t;
          x.u = resolveInput(r[1] || x.u);
          saveSettings();
          if (active !== tab || tab.internal !== 'newtab') return;
          renderInternal('newtab');
          const edited = s.speedDial.indexOf(x);
          $(`.tile[data-i="${edited}"] .tx`, el)?.focus();
        } },
        { icon: 'trash', label: 'Remove shortcut', danger: true, run: () => {
          const index = s.speedDial.indexOf(x);
          if (index < 0) return;
          s.speedDial.splice(index, 1);
          saveSettings();
          renderInternal('newtab');
          const next = Math.min(index, s.speedDial.length - 1);
          ($(`.tile[data-i="${next}"] .tile-open`, el) || $('#nt-add', el))?.focus();
        } }
      ], { at, onClose: () => {
        options.setAttribute('aria-expanded', 'false');
        if (menu.contains(document.activeElement)) options.focus();
      } });
      options.setAttribute('aria-expanded', 'true');
      $('.mi', menu)?.focus();
    };
    options.addEventListener('click', () => showOptions());
    tile.addEventListener('contextmenu', e => {
      e.preventDefault();
      showOptions(e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : null);
    });
  });
  $('#nt-add', el).addEventListener('click', async () => {
    const add = $('#nt-add', el);
    const r = await modal('Add shortcut', [{ label: 'Name', placeholder: 'My site' }, { label: 'Address', placeholder: 'example.com' }], 'Add');
    if (!r?.[1]) { if (add.isConnected) add.focus(); return; }
    const url = resolveInput(r[1]);
    s.speedDial.push({ t: r[0] || hostOf(url) || url, u: url });
    saveSettings();
    if (active !== tab || tab.internal !== 'newtab') return;
    renderInternal('newtab');
    $(`.tile[data-i="${s.speedDial.length - 1}"] .tile-open`, el)?.focus();
  });
  $('#nt-custom', el).addEventListener('click', () => openPage('settings', 'newtab'));
  $('#nt-notes', el)?.addEventListener('click', event => toggleStickyNotes(event.currentTarget));
  const igv = $('#ig-vpn', el); if (igv) igv.onclick = () => vpnPopover();
  const gr = $('.nt-greet', el); if (gr && document.body.classList.contains('th-p5')) gr.innerHTML = [...gr.textContent].map(ch => ch === ' ' ? '<i class="sp"></i>' : `<span>${esc(ch)}</span>`).join('');
  if (s.showClock) clockTimer = setInterval(() => { if (document.hidden) return; const c = $('#nt-clock'); if (c) c.innerHTML = clockHtml(); }, 5000);
}

/* --- history --- */
function renderHistory(el, filter) {
  const partial = typeof filter === 'string' && !!$('#hist-list');
  const q = (filter || '').toLowerCase();
  const items = S.history.filter(h => !q || (h.title || '').toLowerCase().includes(q) || h.url.toLowerCase().includes(q)).slice(0, 400);
  let last = '';
  const rows = items.map(h => {
    const day = new Date(h.time).toDateString();
    const today = new Date().toDateString();
    const yest = new Date(Date.now() - 864e5).toDateString();
    const head = day !== last ? `<div class="day">${day === today ? 'Today' : day === yest ? 'Yesterday' : new Date(h.time).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</div>` : '';
    last = day;
    const idx = S.history.indexOf(h);
    return `${head}<div class="row" data-h="${idx}"><span class="tm">${new Date(h.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>${favImg(h.fav, h.url)}<span class="tt">${esc(h.title)}</span><span class="ud">${esc(hostOf(h.url))}</span><span class="acts"><button class="icon-btn" data-del title="Remove">${icon('x')}</button></span></div>`;
  }).join('');
  const body = `<div class="list" id="hist-list">${rows || `<div class="empty">${icon('history')}<div>${q ? 'No matches' : 'Nothing here yet. Pages you visit will show up here.'}</div></div>`}</div>`;
  if (partial) { $('#hist-list').outerHTML = body; hydrateIcons($('#internal')); fixImgFallbacks($('#internal')); }
  else el.innerHTML = `<div class="page"><div class="page-head"><div class="grow"><h1>${icon('history')}History</h1><p class="lead">${S.history.length} pages visited</p></div>
    <input class="inp" id="hist-q" placeholder="Search history" style="width:280px" spellcheck="false"><button class="btn danger" id="hist-clear">${icon('trash')}Clear all</button></div>${body}</div>`;
  bindHistory();
}
function bindHistory() {
  const root = $('#internal');
  const qi = $('#hist-q', root);
  if (qi && !qi.dataset.b) { qi.dataset.b = 1; qi.addEventListener('input', () => debounce('hq', () => renderHistory(root, qi.value), 120)); }
  const clr = $('#hist-clear', root);
  if (clr && !clr.dataset.b) {
    clr.dataset.b = 1;
    clr.onclick = async () => {
      const r = await modal('Clear all browsing history?', [], 'Clear history');
      if (!r) return;
      await clearBrowsingHistory(); renderInternal('history'); toast('History cleared', 'ok');
    };
  }
  $$('.row[data-h]', root).forEach(row => {
    const h = S.history[+row.dataset.h];
    row.addEventListener('click', e => {
      if (e.target.closest('[data-del]')) {
        row.classList.add('out');
        setTimeout(() => { S.history.splice(S.history.indexOf(h), 1); saveHistory(); renderHistory(root, (qi && qi.value) || ''); }, dur(220));
        return;
      }
      if (e.ctrlKey) createTab(h.url, { background: true }); else navigate(active, h.url);
    });
    row.addEventListener('auxclick', e => { if (e.button === 1) createTab(h.url, { background: true }); });
  });
}

/* --- downloads --- */
function renderDownloads(el) {
  el.innerHTML = `<div class="page"><div class="page-head"><div class="grow"><h1>${icon('download')}Downloads</h1><p class="lead">Files are saved to your Downloads folder${S.settings.askDownload ? ' (or wherever you choose)' : ''}.</p></div>
    <button class="btn" id="dl-folder">${icon('folder')}Open folder</button><button class="btn danger" id="dl-clear">${icon('trash')}Clear list</button></div>
    <div class="list" id="dl-page-list">${dlItems()}</div></div>`;
  $('#dl-folder', el).onclick = () => api.dl('folder');
  $('#dl-clear', el).onclick = () => api.dl('clear');
}

/* --- settings --- */
const SECTIONS = [
  ['account', 'user', 'Google account'],
  ['import', 'import', 'Import data'],
  ['appearance', 'palette', 'Appearance'],
  ['slop', 'smile', 'Slop'],
  ['animations', 'sparkle', 'Animations'],
  ['layout', 'layout', 'Layout'],
  ['newtab', 'newtab', 'New tab'],
  ['browsing', 'compass', 'Browsing'],
  ['performance', 'gauge', 'Performance'],
  ['vpn', 'shield', 'Browser proxy'],
  ['css', 'code', 'Custom CSS'],
  ['shortcuts', 'keyboard', 'Shortcuts'],
  ['data', 'database', 'Privacy & data'],
  ['about', 'info', 'About']
];
const optToggle = (key, label, desc) => `<div class="opt"><div class="ol"><b>${label}</b>${desc ? `<small>${desc}</small>` : ''}</div><div class="oc"><label class="switch"><input type="checkbox" aria-label="${esc(label)}" data-key="${key}" data-type="bool" ${getPath(S.settings, key) ? 'checked' : ''}><b></b></label></div></div>`;
const optRange = (key, label, desc, min, max, step, fmt) => `<div class="opt"><div class="ol"><b>${label}</b>${desc ? `<small>${desc}</small>` : ''}</div><div class="oc"><input type="range" data-key="${key}" data-type="num" min="${min}" max="${max}" step="${step}" value="${getPath(S.settings, key)}" data-fmt="${fmt}"><span class="rv">${fmtVal(getPath(S.settings, key), fmt)}</span></div></div>`;
const optSelect = (key, label, desc, opts, type = 'text') => `<div class="opt"><div class="ol"><b>${label}</b>${desc ? `<small>${desc}</small>` : ''}</div><div class="oc"><select class="inp" aria-label="${esc(label)}" data-key="${key}" data-type="${type}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(getPath(S.settings, key)) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div></div>`;
const optText = (key, label, desc, ph = '') => `<div class="opt"><div class="ol"><b>${label}</b>${desc ? `<small>${desc}</small>` : ''}</div><div class="oc"><input class="inp" data-key="${key}" value="${esc(getPath(S.settings, key))}" placeholder="${esc(ph)}" spellcheck="false"></div></div>`;
function fmtVal(v, f) {
  v = +v;
  if (f === 'px') return v + 'px';
  if (f === '%') return v + '%';
  if (f === 'x') return v === 0 ? 'Off' : v + '×';
  return v;
}

function errorReportingDescription() {
  const scope = S.info.platform === 'win32'
    ? 'Reports only crashes that close Nexio or prevent it from starting.'
    : 'Reports crashes and selected startup, graphics and system integration errors.';
  return scope + (S.info.errorReportingAvailable
    ? ' Reports contain technical error codes and version information.'
    : ' This build has no reporting service configured.');
}

function showErrorReportingPreference(enabled) {
  S.info.errorReportingEnabled = enabled;
  for (const input of $$('[data-error-reporting]')) input.checked = enabled;
}

async function changeErrorReporting(input) {
  input.disabled = true;
  try {
    const result = await api.setErrorReporting(input.checked);
    if (!result?.ok) throw new Error();
    showErrorReportingPreference(result.enabled);
  } catch {
    input.checked = S.info.errorReportingEnabled !== false;
    toast('Could not save error reporting preference', 'err');
  } finally { input.disabled = false; }
}

function renderSettings(el) {
  const s = S.settings;
  const info = S.info;
  const sc = [['Ctrl+T', 'New tab'], ['Ctrl+Shift+N', 'New incognito tab'], ['Ctrl+W', 'Close tab'], ['Ctrl+Shift+T', 'Reopen closed tab'], ['Ctrl+Tab / Ctrl+Shift+Tab', 'Next / previous tab'], ['Ctrl+1…9', 'Jump to tab'], ['Ctrl+L / Ctrl+K', 'Focus address bar'], ['Alt+Enter', 'Open address in new tab'], ['Ctrl+R / F5', 'Reload'], ['Ctrl+Shift+R', 'Hard reload'], ['Alt+Left / Alt+Right', 'Back / forward'], ['Alt+Home', 'Home'], ['Ctrl+F', 'Find in page'], ['Ctrl+D', 'Bookmark page'], ['Ctrl+Shift+B', 'Toggle bookmarks bar'], ['Ctrl+H', 'History'], ['Ctrl+J', 'Downloads'], ['Ctrl+ + / - / 0', 'Zoom in / out / reset'], ['Ctrl+P', 'Print'], ['Ctrl+U', 'View source'], ['F11', 'Full screen'], ['F12', 'Developer tools'], ['Ctrl+Shift+P', 'Command palette'], ['Ctrl+Shift+S', 'Screenshot'], ['Ctrl+Shift+X', 'Picture-in-picture video'], ['F9', 'Zen mode'], ['Ctrl+,', 'Settings'], ['Middle-click tab', 'Close tab'], ['Double-click tab', 'Duplicate tab']];
  el.innerHTML = `<div class="page"><div class="page-head"><div class="grow"><h1>${icon('settings')}Settings</h1></div></div>
  <div class="set">
    <nav class="set-nav">${SECTIONS.map(([id, ic, label]) => `<button data-sec="${id}">${icon(ic)}${label}</button>`).join('')}</nav>
    <div class="set-body stagger">
      <section class="card" id="sec-account"><h2>${icon('user')}Google account</h2><p class="d">Sign in to Google to use Gmail, YouTube, Drive and more with your account.</p>
        <div id="set-acct-box" style="padding:6px 0 16px;max-width:460px">${accountHtml()}</div>
      </section>
      <section class="card" id="sec-import"><h2>${icon('import')}Import data</h2><p class="d">Bring bookmarks and history from Chrome, Edge, Brave, Opera, Opera GX, Vivaldi or Firefox, or from an exported bookmarks .html file.</p>
        <div class="btns"><button class="btn primary" id="set-import-browser">${icon('import')}Import from another browser…</button></div>
      </section>
      <section class="card" id="sec-appearance"><h2>${icon('palette')}Appearance</h2><p class="d">Pick a preset, then fine-tune any color.</p>
        <div class="themes">${Object.entries(THEMES).map(([k, t]) => `<button class="theme ${s.theme === k ? 'on' : ''}" data-theme="${k}"><div class="pv" style="background:${t.bg}"><div class="a" style="background:${t.accent}"></div><div class="b" style="background:${t.panel2};border:1px solid ${t.border}"></div><div class="c" style="background:${t.muted}"></div></div><span class="nm">${esc(t.name)}</span></button>`).join('')}
          <button class="theme ${s.theme === 'custom' ? 'on' : ''}" data-theme="custom" title="Your own colors"><div class="pv" style="background:conic-gradient(from 90deg, #ff3b5c, #ff8a3d, #22ff66, #1fd1ff, #a874ff, #ff3b5c)"></div><span class="nm">Custom</span></button></div>
        <div class="colors">${[['bg', 'Background'], ['panel', 'Panels'], ['panel2', 'Raised'], ['border', 'Borders'], ['text', 'Text'], ['muted', 'Muted text'], ['accent', 'Accent']].map(([k, l]) => `<label><input type="color" data-color="${k}" value="${esc(s.colors[k].slice(0, 7))}"><span>${l}</span><code>${esc(s.colors[k].slice(0, 7))}</code></label>`).join('')}</div>
        ${optRange('radius', 'Corner roundness', 'From sharp to bubbly', 0, 20, 1, 'px')}
        ${optSelect('font', 'Interface font', '', ['Segoe UI', 'Segoe UI Variable Display', 'Inter', 'Arial', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Bahnschrift', 'Cascadia Code', 'Consolas', 'Georgia', 'Comic Sans MS'].map(f => [f, f]))}
        ${optToggle('monoUrl', 'Code-style address bar', 'Use a monospace font in the address bar (Xeno vibes)')}
        ${optSelect('uiScale', 'Interface scale', 'Scales tabs, toolbar, menus and internal pages.', UI_SCALES.map(scale => [scale, scale === 100 ? '100% (Default)' : scale + '%']), 'num')}
        ${optToggle('glow', 'Glow effects', 'Soft accent glow on hover / focus')}
        ${optSelect('blur', 'Glass blur', 'Set the amount of blur for glass surfaces.', [['off', 'Off'], ['light', 'Light'], ['heavy', 'Heavy']])}
        ${optToggle('incognitoTheme', 'Incognito theme', 'Switch to the dark violet “ghost” look whenever an incognito tab is active')}
      </section>
      <section class="card" id="sec-slop"><h2>${icon('smile')}Slop</h2>
        ${optToggle('slop', 'Slop the browser pet', 'Click to pet, double-click to dance, or right-click for more.')}
        ${optToggle('slopSound', 'Sound effects', 'Play meows, cookie crunches, and sounds for browser reactions.')}
        ${optToggle('slopFacts', 'Chatter', 'Let Slop make occasional remarks while you browse.')}
        ${optSelect('devExperience', 'Programming experience', 'Adjusts the difficulty of Slop’s general developer tips.', NX_DEV_EXPERIENCE)}
        ${optToggle('slopPython', 'Python from scratch', 'Hear short Python lessons in order. Turn on Slop and chatter for automatic lessons, or right-click Slop for the next lesson.')}
      </section>
      <section class="card" id="sec-animations"><h2>${icon('sparkle')}Animations</h2>
        ${optRange('animSpeed', 'Animation duration', '0 turns motion off. The system’s reduced-motion preference takes priority.', 0, 2, .1, 'x')}
        ${optToggle('splash', 'Startup fade', 'Fade out the startup screen as soon as the browser is ready')}
        ${optToggle('closeAnimation', 'Exit fade', 'Briefly fade the window when closing Nexio on Windows')}
        ${optToggle('ripple', 'Click ripples', 'Ripple effect when clicking buttons')}
        ${optToggle('ntBlobs', 'Floating color blobs', 'Animated background on the new tab page')}
        ${optToggle('ntGrid', 'Moving grid', 'Scrolling grid on the new tab page')}
      </section>
      <section class="card" id="sec-layout"><h2>${icon('layout')}Layout</h2>
        ${optToggle('toolbarLabels', 'Button labels', 'Show text next to toolbar icons (Back, Forward, Reload…)')}
        ${optToggle('showBookmarksBar', 'Bookmarks bar', 'Ctrl+Shift+B')}
        ${optToggle('showStatusBar', 'Status bar', 'Bottom bar with link preview, zoom, blocked ads and proxy status')}
        ${optToggle('compact', 'Compact mode', 'Tighter, smaller chrome')}
        ${optRange('tabWidth', 'Tab width', '', 110, 300, 5, 'px')}
        ${optToggle('closeWindowOnLastTab', 'Close window with last tab', 'Otherwise a fresh new tab opens')}
      </section>
      <section class="card" id="sec-newtab"><h2>${icon('newtab')}New tab</h2>
        ${optText('greeting', 'Greeting', 'Leave empty to hide', 'Welcome back')}
        ${optToggle('showClock', 'Clock', '')}
        ${optToggle('clock24', '24-hour clock', '')}
        ${optText('ntBg', 'Background image URL', 'Any image link (https://…)', 'https://…/wallpaper.jpg')}
        <div class="opt"><div class="ol"><b>Shortcuts</b><small>Tiles on the new tab page — right-click a tile to edit it too</small></div><div class="oc"><button class="btn sm" id="sd-add">${icon('plus')}Add</button></div></div>
        <div class="sd-list" id="sd-list">${s.speedDial.map((x, i) => `<div class="sd-item" style="animation-delay:${dur(i * 20)}ms"><input class="inp" data-sd="${i}" data-f="t" value="${esc(x.t)}" style="width:160px"><input class="inp" data-sd="${i}" data-f="u" value="${esc(x.u)}"><button class="icon-btn" data-sdu="${i}" title="Move up">${icon('up')}</button><button class="icon-btn" data-sdd="${i}" title="Remove">${icon('trash')}</button></div>`).join('')}</div>
      </section>
      <section class="card" id="sec-browsing"><h2>${icon('compass')}Browsing</h2>
        ${optSelect('searchEngine', 'Search engine', 'Used by the address bar and new tab. DuckDuckGo Lite loads a simpler results page on slow connections.', Object.entries(ENGINES).map(([k, v]) => [k, v.name]))}
        ${optText('homepage', 'Home page', 'emi://newtab or any address', 'emi://newtab')}
        ${optSelect('startup', 'On startup', '', [['newtab', 'Open the new tab page'], ['home', 'Open the home page'], ['restore', 'Continue where you left off']])}
        ${optToggle('adblock', 'Block ads & trackers', 'Built-in blocker for common ad and tracking networks')}
        ${optToggle('blockTrackingPings', 'Block tracking pings', 'Blocks link-audit pings and site beacons. Always on while using Tor.')}
        ${optToggle('dnt', 'Send “Do Not Track”', 'Asks sites not to track you (DNT + Global Privacy Control)')}
        ${optToggle('askDownload', 'Ask where to save each file', 'Otherwise files go straight to Downloads')}
      </section>
      <section class="card" id="sec-performance"><h2>${icon('gauge')}Performance</h2><p class="d">Keep Nexio light on memory and CPU.</p>
        ${S.info.platform === 'linux' ? optSelect('linuxDisplayBackend', 'Linux display backend', 'Automatic follows your desktop session. Restart Nexio to apply a different backend.',
          [['auto', 'Automatic'], ['x11', 'X11 / XWayland'], ['wayland', 'Wayland']].filter(([id]) => id === 'auto' || S.info.linuxDisplays?.[id])) +
          optToggle('softwareRendering', 'Use software rendering', 'Use the CPU if your graphics driver has problems. Restart Nexio to apply.') : ''}
        <div class="opt"><div class="ol"><b>Graphics acceleration</b><small id="graphics-status" role="status">Checking…</small></div></div>
        ${optToggle('lazyRestore', 'Load restored tabs when opened', 'Load the first tab at startup. Other restored web pages and local files load as you select them.')}
        ${optSelect('sleepMinutes', 'Sleep inactive tabs', 'Unloads background pages to free memory. They reload when selected, and unsaved page changes may be lost. Pages playing media or open in split view stay awake.', [[0, 'Never'], [5, 'After 5 minutes'], [15, 'After 15 minutes'], [30, 'After 30 minutes'], [60, 'After 1 hour']])}
        ${optToggle('pauseWhenUnfocused', 'Pause effects in the background', 'Stops decorative animations while Nexio isn\'t the active window')}
        ${optToggle('tabPreviews', 'Tab hover previews', 'Show the title and site when hovering over a tab')}
        ${optSelect('tabPreviewImages', 'Tab preview images', 'Capturing screenshots can interrupt rendering on slower graphics hardware.',
          [['auto', S.info.windows10 ? 'Automatic (titles only)' : 'Automatic (images on)'], ['on', 'Show images'], ['off', 'Titles only']])}
        <div class="opt"><div class="ol"><b>Sleep background tabs now</b><small>Unload inactive pages without waiting for the timer.</small></div><div class="oc"><button class="btn sm" id="set-sleep-now">${icon('moon')}Sleep tabs</button></div></div>
      </section>
      <section class="card" id="sec-vpn"><h2>${icon('shield')}Browser proxy</h2><p class="d">Route browser web requests through Tor or a custom proxy. Device management and monitoring software can still observe activity on this device. Use a private window to keep cookies and history separate from your regular session.</p>
        <div id="set-vpn-box" class="vpn" style="width:auto;padding:4px 0 16px">${vpnFormHtml()}</div>
      </section>
      <section class="card" id="sec-css"><h2>${icon('code')}Custom CSS</h2><p class="d">Restyle anything. Variables: <code>--bg --panel --panel2 --border --text --muted --accent --radius --font</code>. Classes: <code>.tab .tb-btn #omnibox #statusbar .tile …</code></p>
        <div class="code-editor"><div class="ln" id="css-ln"></div><textarea id="css-ed" spellcheck="false">${esc(s.customCss)}</textarea></div>
      </section>
      <section class="card" id="sec-shortcuts"><h2>${icon('keyboard')}Keyboard shortcuts</h2>
        <table class="kbd-table">${sc.map(([k, d]) => `<tr><td>${esc(d)}</td><td>${k.split(' / ').map(x => `<kbd class="k">${esc(x)}</kbd>`).join(' ')}</td></tr>`).join('')}</table>
      </section>
      <section class="card" id="sec-data"><h2>${icon('database')}Privacy & data</h2>
        <div class="opt"><div class="ol"><b>Anonymous error reporting</b><small>${errorReportingDescription()}</small></div>
          <div class="oc"><label class="switch"><input type="checkbox" aria-label="Anonymous error reporting" data-error-reporting ${info.errorReportingEnabled !== false ? 'checked' : ''}><b></b></label></div></div>
        <div class="btns">
          <button class="btn" data-clear="history">${icon('history')}Clear history</button>
          <button class="btn" data-clear="cookies">${icon('database')}Clear cookies</button>
          <button class="btn" data-clear="cache">${icon('trash')}Clear cache</button>
          <button class="btn" data-clear="perms">${icon('shield')}Reset site permissions</button>
          <button class="btn danger" data-clear="all">${icon('alert')}Clear everything</button>
        </div>
        <div class="opt"><div class="ol"><b>Settings backup</b><small>Save your whole setup (theme, colors, CSS, shortcuts) to a file, or load one</small></div><div class="oc"><button class="btn sm" id="set-export">${icon('download')}Export</button><button class="btn sm" id="set-import">${icon('upload')}Import</button></div></div>
        <div class="opt"><div class="ol"><b>Reset all settings</b><small>Bookmarks and history are kept</small></div><div class="oc"><button class="btn sm danger" id="set-reset">${icon('reset')}Reset</button></div></div>
      </section>
      <section class="card" id="sec-about"><h2><button type="button" class="dev-egg-icon dev-egg-trigger" aria-label="About Nexio illustration">${icon('info')}</button>About</h2>
        <div class="about"><div class="lg">${logoSvg()}</div><div><b>Nexio</b><small>v${esc(info.version || '1.0.0')} · Chromium ${esc(info.chrome || '')} · Electron ${esc(info.electron || '')}</small></div></div>
        <div class="opt"><div class="ol"><b>Updates</b><small id="update-status" aria-live="polite"></small></div><div class="oc"><select id="update-package" class="inp sm" aria-label="Update package" hidden></select><button class="btn sm" id="update-check">Check for updates</button></div></div>
      </section>
    </div>
  </div></div>`;
  nxBindDevEgg($('#sec-about .dev-egg-icon', el), 'assets/dev/extensions-cutout.png', 'Cat illustration');
  const updateCheck = $('#update-check', el);
  const updateStatusText = $('#update-status', el);
  const updatePackage = $('#update-package', el);
  updateCheck.onclick = async () => {
    updateCheck.disabled = true;
    updateStatusText.textContent = 'Checking…';
    const update = await api.checkUpdate().catch(() => ({ error: 'Could not verify the latest release.' }));
    if (update.releaseUrl) {
      updateStatusText.textContent = updateMessage(update);
      if (update.packages.length) {
        for (const { target, label } of update.packages) updatePackage.add(new Option(label, target));
        updatePackage.hidden = update.packages.length === 1;
        updateCheck.textContent = 'Download update';
        updateCheck.onclick = async () => {
          updateCheck.disabled = true;
          updatePackage.disabled = true;
          await saveNexioUpdate(updatePackage.value, updateStatusText, update);
          updateCheck.disabled = false;
          updatePackage.disabled = false;
        };
      } else {
        updateCheck.textContent = 'View release';
        updateCheck.onclick = () => createTab(update.releaseUrl);
      }
    } else {
      updateStatusText.textContent = update.error || 'Nexio is up to date.';
    }
    updateCheck.disabled = false;
  };
  bindSettings(el);
  const graphicsStatus = $('#graphics-status', el);
  const graphicsFeature = status => !status ? 'unknown' : status.startsWith('enabled') ? 'accelerated' : 'software or unavailable';
  api.graphics().then(info => {
    if (!graphicsStatus.isConnected) return;
    const display = info.display ? `Display backend setting: ${info.display}. ` : '';
    const mode = info.software ? 'Software rendering enabled. ' : '';
    graphicsStatus.textContent = display + mode + `Compositing: ${graphicsFeature(info.compositing)} · Rasterization: ${graphicsFeature(info.raster)} · Video decoding: ${graphicsFeature(info.video)}`;
  }).catch(() => { graphicsStatus.textContent = 'Graphics status unavailable'; });
  if (active && active.subsection) { const sec = active.subsection; active.subsection = null; setTimeout(() => scrollToSection(sec), 60); }
  else $('.set-nav button', el).classList.add('on');
}
function scrollToSection(id) {
  const c = $('#sec-' + id);
  if (!c) return;
  c.scrollIntoView({ block: 'start' });
  $$('.set-nav button').forEach(b => b.classList.toggle('on', b.dataset.sec === id));
}
function settingChanged(key) {
  applySettings();
  saveSettings();
  if (key === 'showBookmarksBar') renderBookmarksBar();
  if (key === 'searchEngine') updateOmni();
  if (key === 'pauseWhenUnfocused') updateIdle();
  if (key === 'incognitoTheme' && active) document.body.classList.toggle('incog-mode', !!active.incognito && S.settings.incognitoTheme !== false);
  updateStatus();
}
function bindSettings(el) {
  const s = S.settings;
  $('[data-error-reporting]', el).onchange = e => void changeErrorReporting(e.target);
  $$('.set-nav button', el).forEach(b => b.addEventListener('click', () => scrollToSection(b.dataset.sec)));
  $$('[data-key]', el).forEach(inp => {
    const ev = inp.type === 'range' ? 'input' : inp.tagName === 'SELECT' || inp.type === 'checkbox' ? 'change' : 'input';
    inp.addEventListener(ev, () => {
      const key = inp.dataset.key;
      let v = inp.type === 'checkbox' ? inp.checked : inp.value;
      if (inp.dataset.type === 'num') v = +v;
      setPath(s, key, v);
      if (inp.type === 'range') inp.nextElementSibling.textContent = fmtVal(v, inp.dataset.fmt);
      if (key === 'homepage' && inp.value.trim()) s.homepage = inp.value.trim();
      settingChanged(key);
      if (key === 'slopSound' && v) nxUnlockSlopSound();
    });
  });
  $$('[data-theme]', el).forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.theme;
    selectThemePreset(k);
    $$('[data-theme]', el).forEach(x => x.classList.toggle('on', x === b));
    $$('[data-color]', el).forEach(c => { c.value = s.colors[c.dataset.color].slice(0, 7); c.nextElementSibling.nextElementSibling.textContent = c.value; });
    if (dur(400)) document.body.animate([{ opacity: .8 }, { opacity: 1 }], { duration: dur(220), easing: 'ease-out' });
    settingChanged('theme');
  }));
  $$('[data-color]', el).forEach(c => c.addEventListener('input', () => {
    s.colors[c.dataset.color] = c.value;
    s.theme = 'custom';
    $$('[data-theme]', el).forEach(x => x.classList.toggle('on', x.dataset.theme === 'custom'));
    c.nextElementSibling.nextElementSibling.textContent = c.value;
    settingChanged('colors');
  }));
  // speed dial editor
  const sdRender = () => { renderSettingsKeepScroll(); };
  $('#sd-add', el).onclick = () => { s.speedDial.push({ t: 'New site', u: 'https://' }); saveSettings(); sdRender(); };
  $$('[data-sd]', el).forEach(i => i.addEventListener('change', () => {
    const x = s.speedDial[+i.dataset.sd];
    x[i.dataset.f] = i.dataset.f === 'u' ? resolveInput(i.value) : i.value;
    saveSettings();
  }));
  $$('[data-sdd]', el).forEach(b => b.onclick = () => { s.speedDial.splice(+b.dataset.sdd, 1); saveSettings(); sdRender(); });
  $$('[data-sdu]', el).forEach(b => b.onclick = () => { const i = +b.dataset.sdu; if (i > 0) { const [x] = s.speedDial.splice(i, 1); s.speedDial.splice(i - 1, 0, x); saveSettings(); sdRender(); } });
  // vpn
  bindVpnForm($('#set-vpn-box', el), rerenderVpnViews);
  // account / import / performance
  bindAccount($('#set-acct-box', el));
  $('#set-import-browser', el).onclick = () => importDialog(false);
  $('#set-sleep-now', el).onclick = sleepBackgroundTabs;
  // css editor
  const ed = $('#css-ed', el), ln = $('#css-ln', el);
  const lines = () => { ln.textContent = Array.from({ length: ed.value.split('\n').length }, (_, i) => i + 1).join('\n'); };
  lines();
  ed.addEventListener('input', () => { lines(); s.customCss = ed.value; debounce('css', () => settingChanged('customCss'), 250); });
  ed.addEventListener('scroll', () => { ln.scrollTop = ed.scrollTop; });
  ed.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); const p = ed.selectionStart; ed.setRangeText('  ', p, ed.selectionEnd, 'end'); ed.dispatchEvent(new Event('input')); }
  });
  // data
  $$('[data-clear]', el).forEach(b => b.addEventListener('click', async () => {
    const what = b.dataset.clear;
    const label = { history: 'browsing history', cookies: 'all cookies (you will be signed out of sites)', cache: 'the cache', perms: 'all saved site permissions', all: 'EVERYTHING: history, cookies, cache, site data' }[what];
    const r = await modal(`Clear ${label}?`, [], 'Clear');
    if (!r) return;
    if (what === 'history' || what === 'all') await clearBrowsingHistory();
    if (what !== 'history') await api.clearData(what);
    toast('Cleared ' + (what === 'all' ? 'everything' : what), 'ok');
  }));
  $('#set-export', el).onclick = async () => {
    const data = clone(S.settings);
    delete data.vpn.torBridges;
    if (await api.exportSettings(JSON.stringify(data, null, 2))) toast('Settings exported', 'ok');
  };
  $('#set-import', el).onclick = async () => {
    const r = await api.importSettings();
    if (!r) return;
    if (r.__error) return toast(r.__error, 'err');
    if (S.settings.vpn.enabled) await setVpn(false, true);
    S.settings = deepMerge(clone(DEFAULT_SETTINGS), r);
    S.settings.vpn.enabled = false;
    applySettings(); saveSettings(); renderBookmarksBar(); renderInternal('settings'); toast('Settings imported', 'ok');
  };
  $('#set-reset', el).onclick = async () => {
    const r = await modal('Reset all settings to default?', [], 'Reset');
    if (!r) return;
    if (S.settings.vpn.enabled) await setVpn(false, true);
    S.settings = clone(DEFAULT_SETTINGS);
    applySettings(); saveSettings(); renderBookmarksBar(); renderInternal('settings'); updateStatus(); toast('Settings reset', 'ok');
  };
}
function renderSettingsKeepScroll() {
  const el = $('#internal');
  const y = el.scrollTop;
  renderInternal('settings');
  el.scrollTop = y;
}

/* ------------------------------------------------------------ shortcuts */
function combo(e) {
  const p = [];
  if (e.ctrlKey || e.metaKey) p.push('ctrl');
  if (e.altKey) p.push('alt');
  if (e.shiftKey) p.push('shift');
  let k = e.key || '';
  if (k === '+') k = '=';
  if (k === '_') k = '-';
  if (k === 'ArrowLeft') k = 'left';
  if (k === 'ArrowRight') k = 'right';
  p.push(k.toLowerCase());
  return p.join('+');
}
const SC = {
  'ctrl+t': () => createTab(),
  'ctrl+o': openPdfFiles,
  'ctrl+shift+n': () => createTab('emi://newtab', { incognito: true }),
  'ctrl+w': () => closeTab(active),
  'ctrl+shift+t': reopenClosed,
  'ctrl+l': focusOmni, 'ctrl+k': focusOmni,
  'ctrl+r': () => reload(), 'f5': () => reload(), 'ctrl+shift+r': () => reload(true), 'ctrl+shift+f5': () => reload(true),
  'ctrl+tab': () => cycleTab(1), 'ctrl+shift+tab': () => cycleTab(-1),
  'ctrl+shift+left': () => cycleTheme(-1), 'ctrl+shift+right': () => cycleTheme(1),
  'ctrl+f': openFind,
  'f3': () => $('#findbar').classList.contains('show') ? findStep(true) : openFind(),
  'shift+f3': () => $('#findbar').classList.contains('show') ? findStep(false) : openFind(),
  'ctrl+h': () => openPage('history'),
  'ctrl+j': () => openPage('downloads'),
  'ctrl+d': toggleBookmark,
  'ctrl+shift+b': () => { S.settings.showBookmarksBar = !S.settings.showBookmarksBar; settingChanged('showBookmarksBar'); },
  'ctrl+shift+o': () => openBookmarkLibrary(),
  'ctrl+alt+g': () => nxToggleSiteGraph(),
  'ctrl+=': zoomIn, 'ctrl+shift+=': zoomIn, 'ctrl+-': zoomOut, 'ctrl+0': zoomReset,
  'f11': () => api.win('fullscreen'),
  'f12': devtools, 'ctrl+shift+i': devtools,
  'ctrl+shift+m': () => toggleViewportPreview(),
  'alt+left': goBack, 'alt+right': goFwd, 'alt+home': goHome,
  'ctrl+p': () => active && active.ready && !active.internal && active.view.print(),
  'ctrl+,': () => openPage('settings'),
  'ctrl+u': viewSource,
  'ctrl+shift+delete': () => openPage('settings', 'data'),
  'ctrl+shift+p': openPalette,
  'ctrl+shift+s': takeScreenshot,
  'ctrl+shift+x': pictureInPicture,
  'f9': () => toggleZen()
};
for (let i = 1; i <= 9; i++) SC['ctrl+' + i] = () => activate(i === 9 ? tabs[tabs.length - 1] : tabs[i - 1]);
function runShortcut(c) { const f = SC[c]; if (f) { f(); return true; } return false; }
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const tour = $('#first-run-tour');
    if (tour) { tour._close ? tour._close() : tour.remove(); return; }
    if (openPop) return closePop();
    if ($('#findbar').classList.contains('show')) return closeFind();
    if (document.body.classList.contains('zen')) return toggleZen(false);
    if (active && active.loading && active.ready) active.view.stop();
    return;
  }
  const c = combo(e);
  if (SC[c]) { e.preventDefault(); runShortcut(c); }
});

/* ------------------------------------------------------------ wiring */
function wireChrome() {
  $('#newtab-btn').onclick = () => createTab();
  $('#newtab-btn').addEventListener('contextmenu', e => { e.preventDefault(); showMenu(null, [{ icon: 'newtab', label: 'New tab', run: () => createTab() }, { icon: 'incog', label: 'New incognito tab', run: () => createTab('emi://newtab', { incognito: true }) }], { at: { x: e.clientX, y: e.clientY } }); });
  $('#btn-back').onclick = goBack;
  $('#btn-fwd').onclick = goFwd;
  $('#btn-reload').onclick = () => reload();
  $('#btn-home').onclick = goHome;
  $('#btn-star').onclick = toggleBookmark;
  $('#btn-star').oncontextmenu = e => { e.preventDefault(); bookmarkTabToFolder(active); };
  $('#btn-menu').onclick = e => {
    if (openPop?.anchor === e.currentTarget) return closePop();
    mainMenu();
    if (e.detail === 0 && openPop) $('.mi', openPop.el)?.focus();
  };
  $('#btn-vpn').onclick = () => openPop && openPop.anchor === $('#btn-vpn') ? closePop() : vpnPopover();
  $('#btn-downloads').onclick = () => openPop && openPop.anchor === $('#btn-downloads') ? closePop() : downloadsPopover();
  $('#sb-vpn').onclick = () => vpnPopover();
  $('#btn-profile').onclick = () => openPop && openPop.anchor === $('#btn-profile') ? closePop() : profilePopover();
  document.addEventListener('mousedown', hidePreview, true);
  $('#sb-zoom').onclick = zoomReset;
  $$('[data-win]').forEach(b => b.onclick = () => api.win(b.dataset.win));
  $('#tabs').addEventListener('wheel', e => { if (e.deltaY) { e.preventDefault(); $('#tabs').scrollLeft += e.deltaY; } }, { passive: false });
  // tooltip for back/forward via right click = history list
  $('#btn-back').addEventListener('contextmenu', e => { e.preventDefault(); navHistoryMenu(e, -1); });
  $('#btn-fwd').addEventListener('contextmenu', e => { e.preventDefault(); navHistoryMenu(e, 1); });

  api.on('open-tab', ({ url, background, incognito, google }) => createTab(url, { background, incognito, google, afterActive: true }));
  api.on('cert-error', info => {
    if (!info || typeof info.url !== 'string') return;
    const t = tabs.find(x => x.view && !x.internal && (() => { try { return x.view.getWebContentsId() === info.wcId; } catch { return false; } })());
    if (!t) return;
    t.certError = info;
    if (!t.error) t.error = { code: info.error, desc: info.error, url: info.url };
    if (t === active) renderError(t);
  });
  api.on('google:cleared', () => {
    closePop();
    if (tabs.length && tabs.every(t => t.google)) createTab('emi://newtab', { background: true });
    for (const tab of tabs.filter(t => t.google)) closeTab(tab, { keepWindow: true, immediate: true });
    S.downloads = S.downloads.filter(d => !d.googleSession);
    updateStatus();
  });
  api.on('shortcut', c => runShortcut(c));
  api.on('error-reporting:changed', showErrorReportingPreference);
  api.on('download', d => onDownload(d)); // late-bound so later scripts can upgrade the handler
  api.on('download:clear', clearPrivate => {
    S.downloads = S.downloads.filter(d => d.state === 'progressing' || (d.privateSession && !clearPrivate));
    nxRefreshDownloads();
  });
  api.on('adblock', n => { S.blocked = n; updateStatus(); });
  api.on('win-state', st => {
    const mx = $('[data-win="max"]');
    mx.innerHTML = icon(st.maximized ? 'restore' : 'max');
    mx.title = st.maximized ? 'Restore' : 'Maximize';
    document.body.classList.toggle('win-fs', !!st.fullscreen);
    if (!st.fullscreen && document.body.classList.contains('html-fs')) {
      document.body.classList.remove('html-fs');
      syncViewportPreview();
    }
  });
  api.on('tor', p => {
    if (p.error) {
      S.vpnError = p.error;
      S.torProgress = null;
      S.torRoute = null;
      S.torFallbackReason = null;
      S.ip = null;
      updateStatus();
      rerenderVpnViews();
      toast(p.error, 'err');
      return;
    }
    if (!S.vpnBusy) return;
    const changedRoute = S.torProgress?.route !== p.route;
    S.torProgress = p;
    const message = torProgressText(p);
    updateStatus();
    for (const sub of $$('.vpn-sub')) sub.textContent = message;
    for (const bar of $$('.torbar')) {
      bar.classList.add('show');
      $('i', bar).style.width = p.progress + '%';
    }
    const splashStatus = $('#splash-tor-status');
    if (splashStatus) splashStatus.textContent = message;
    if (changedRoute && !splashStatus?.textContent) toast(message, '', 5200);
  });
}
function navHistoryMenu(e, dir) {
  const t = active;
  if (!t || t.internal || !t.ready) return;
  let entries = [];
  try {
    const wc = t.view;
    const cur = wc.getActiveIndex ? wc.getActiveIndex() : -1;
    const n = wc.length ? wc.length() : 0;
    for (let i = cur + dir; i >= 0 && i < n && entries.length < 12; i += dir) entries.push({ i, url: wc.getURLAtIndex ? wc.getURLAtIndex(i) : '' });
  } catch { }
  if (!entries.length) return;
  showMenu(null, entries.map(x => ({ icon: 'history', label: x.url, run: () => t.view.goToIndex(x.i) })), { at: { x: e.clientX, y: e.clientY } });
}

/* ------------------------------------------------------------ boot */
(async function boot() {
  const dismissSplash = (fade = false) => {
    const splash = $('#splash');
    if (!splash) return;
    if (!fade) { splash.remove(); return; }
    splash.classList.add('hide');
    setTimeout(() => splash.remove(), dur(140) + 20);
  };
  const splashFallback = setTimeout(() => {
    if (S.vpnBusy && S.settings?.vpn.mode === 'tor') return;
    dismissSplash();
    if (!S.vpnBusy && S.settings && !tabs.length) createTab();
  }, 7000);
  // wait until nexio.js / nexio2.js have loaded too, so their upgrades are in place before anything renders
  if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
  hydrateIcons();

  const [data, info, tor, windowContext] = await Promise.all([
    api.storeGet(), api.info().catch(() => null), api.torAvailable().catch(() => null),
    api.winInit().catch(() => ({ secondary: false }))
  ]);
  if (info) S.info = info;
  if (tor) {
    S.torAvailable = tor.bundled;
    S.torBridgeAvailable = tor.bridge;
  }
  S.win = windowContext;
  S.settings = deepMerge(clone(DEFAULT_SETTINGS), data.settings || {});
  if (data.settings && Array.isArray(data.settings.speedDial)) S.settings.speedDial = data.settings.speedDial;
  loadBookmarkLibrary(data.bookmarks || [
    { title: 'YouTube', url: 'https://www.youtube.com/' },
    { title: 'GitHub', url: 'https://github.com/' },
    { title: 'Wikipedia', url: 'https://www.wikipedia.org/' }
  ]);
  S.history = Array.isArray(data.history) ? data.history.slice(0, HISTORY_LIMIT) : [];
  S.downloads = (data.downloads || []).map(d => d.state === 'progressing' ? { ...d, state: 'interrupted' } : d);
  nxInitChrome(data.favs);
  applySettings();
  wireChrome();
  renderBookmarksBar();
  nxRenderSidebar();

  if (!data.bookmarks && !S.win.secondary) saveBookmarks();
  if (S.settings.vpn.enabled) {
    S.vpnBusy = true;
    updateStatus();
    const cancel = $('#splash-tor-cancel');
    if (cancel && S.settings.vpn.mode === 'tor') {
      cancel.hidden = false;
      cancel.onclick = () => api.cancelTor();
    }
    const result = await api.proxyStartup().catch(() => ({ error: 'Could not configure the proxy' }));
    if (cancel) cancel.hidden = true;
    S.vpnBusy = false;
    S.vpnError = result?.error || null;
    S.torProgress = null;
    S.torRoute = result?.torRoute || null;
    S.torFallbackReason = result?.torFallbackReason || null;
    const splashStatus = $('#splash-tor-status');
    if (splashStatus) splashStatus.textContent = S.vpnError || (S.torRoute ? vpnStatusText(S.settings.vpn) : '');
    if (S.vpnError) toast(S.vpnError, 'err', 5200);
  }
  const startup = S.settings.startup;
  if (S.win.secondary) {
    const list = (S.win.urls && S.win.urls.length) ? S.win.urls : ['emi://newtab'];
    list.forEach((u, i) => createTab(u, { background: i > 0, lazy: S.settings.lazyRestore, incognito: S.win.incognito }));
  } else if (startup === 'restore' && Array.isArray(data.session) && data.session.length) {
    data.session.forEach((u, i) => createTab(u, { background: i > 0, lazy: S.settings.lazyRestore }));
  } else createTab(startup === 'home' ? S.settings.homepage : 'emi://newtab');
  nxRestorePinnedTabs(data.pinned);
  updateStatus();

  clearTimeout(splashFallback);
  dismissSplash(!S.win.secondary && S.settings.splash && dur(1) > 0 && S.settings.perfMode !== 'extreme');

  updateIdle();
  // first run: offer to bring data over from the old browser
  if (!data.settings) {
    saveSettings();
    setTimeout(() => importDialog(true), dur(140) + 20);
  }
})();
