'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio 2.0 — additions on top of renderer.js
   (loaded right after it; shares its globals)
   ===================================================================== */

Object.assign(I, {
  puzzle: '<path d="M10 3a2 2 0 0 1 4 0v2h4a1 1 0 0 1 1 1v4h-2a2 2 0 0 0 0 4h2v4a1 1 0 0 1-1 1h-4v-2a2 2 0 0 0-4 0v2H6a1 1 0 0 1-1-1v-4h2a2 2 0 0 0 0-4H5V6a1 1 0 0 1 1-1h4z"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  type: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  cursor: '<path d="M5 3l14 7-6 2-2 6z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1.2"/>',
  rocket: '<path d="M5 15c-1 1-2 4-2 6 2 0 5-1 6-2M9 15l-3-3 3-6c2-3 6-4 12-4 0 6-1 10-4 12l-6 3z"/><circle cx="15" cy="9" r="1.5"/>',
  feather: '<path d="M20 4c-6 0-12 4-14 12l-2 4M6 16h8M9 12h7c2-2 4-5 4-8"/>',
  gaugeHi: '<path d="M4 18a9 9 0 1 1 16 0"/><path d="M12 13l5-3"/>'
});
PAGES.plugins = { title: 'Plugins', icon: 'puzzle' };

Object.assign(DEFAULT_SETTINGS, {
  perfMode: 'balanced',
  bgType: 'none', bgValue: 'aurora', bgBlur: 0, bgDim: 25, bgScope: 'newtab',
  clockFont: '', fontOnSites: false, customFonts: [],
  cursor: '', cursorX: 0, cursorY: 0, cursorOnSites: false,
  tileSize: 74, tileTilt: false,
  themeCss: '', userThemes: [],
  sidebar: false, sidebarWidth: 380,
  sidebarPanels: [
    { name: 'ChatGPT', url: 'https://chatgpt.com/' },
    { name: 'YouTube Music', url: 'https://music.youtube.com/' },
    { name: 'WhatsApp', url: 'https://web.whatsapp.com/' },
    { name: 'Discord', url: 'https://discord.com/app' }
  ],
  httpsOnly: true, adblockAllow: [], plugins: {}, permissions: {}
});

function nxAddSection(after, entry) { const i = SECTIONS.findIndex(x => x[0] === after); SECTIONS.splice(i + 1, 0, entry); }
nxAddSection('import', ['plugins', 'puzzle', 'Plugins']);
nxAddSection('appearance', ['studio', 'code', 'Theme Studio']);
nxAddSection('appearance', ['fonts', 'type', 'Fonts & cursor']);
nxAddSection('appearance', ['background', 'image', 'Background']);
nxAddSection('layout', ['sidebar', 'sidebar', 'Sidebar']);
nxAddSection('performance', ['security', 'lock', 'Security']);

/* ------------------------------------------------------------ helpers */
function flipTabs(fn) {
  const first = new Map(tabs.map(t => [t, t.el.getBoundingClientRect().left]));
  fn();
  if (+S.settings.animSpeed === 0 || S.settings.perfMode === 'extreme') return;
  const z = S.settings.uiScale / 100;
  for (const t of tabs) {
    const dx = (first.get(t) - t.el.getBoundingClientRect().left) / z;
    if (Math.abs(dx) > 1) t.el.animate([{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0)' }], { duration: dur(280), easing: 'cubic-bezier(.2,.9,.25,1)' });
  }
}

S.favs = {};
function iconChain(u) {
  let o; try { o = new URL(u); } catch { return []; }
  const h = o.hostname.replace(/^www\./, '');
  const c = [];
  if (S.favs[h]) c.push(S.favs[h]);
  c.push(o.origin + '/apple-touch-icon.png', o.origin + '/favicon.ico', 'https://icons.duckduckgo.com/ip3/' + o.hostname + '.ico');
  return [...new Set(c)];
}
const nxUpdateTabBase = updateTab;
updateTab = function (t) {
  nxUpdateTabBase(t);
  if (t.favicon && !t.incognito && !t.google && /^https?:/.test(t.url) && /^https:/.test(t.favicon)) {
    const h = hostOf(t.url);
    if (h && S.favs[h] !== t.favicon) {
      S.favs[h] = t.favicon;
      const keys = Object.keys(S.favs); if (keys.length > 600) delete S.favs[keys[0]];
      debounce('favs', () => api.storeSet('favs', S.favs), 1500);
    }
  }
};

const NX_GRADIENTS = {
  aurora: 'radial-gradient(1100px 650px at 12% 0%, #4f46e5aa, transparent 60%), radial-gradient(900px 600px at 95% 100%, #06b6d499, transparent 60%), #06070c',
  sunset: 'linear-gradient(160deg, #1e0b3a 0%, #6b1d5c 45%, #f2665a 100%)',
  ocean: 'radial-gradient(1000px 700px at 80% 0%, #0ea5e9aa, transparent 60%), linear-gradient(180deg, #031525, #062b45)',
  neon: 'radial-gradient(900px 600px at 20% 20%, #ff00a8aa, transparent 55%), radial-gradient(900px 600px at 80% 80%, #00ffd5aa, transparent 55%), #08040f',
  ember: 'radial-gradient(1000px 700px at 50% 120%, #ff5e00cc, transparent 60%), #0d0605',
  forest: 'radial-gradient(1000px 700px at 0% 100%, #16a34aaa, transparent 60%), linear-gradient(180deg, #04120a, #0a1f14)',
  candy: 'linear-gradient(135deg, #ff9a9e, #fad0c4 40%, #a1c4fd)',
  mono: 'radial-gradient(1200px 700px at 50% -10%, #ffffff22, transparent 60%), #000'
};
const nxIsVideo = u => /\.(mp4|webm)(\?|$)/i.test(u || '');
function bgCss(s) {
  if (s.bgType === 'gradient') return NX_GRADIENTS[s.bgValue] || NX_GRADIENTS.aurora;
  if (s.bgType === 'color') return /^#[0-9a-f]{3,8}$/i.test(s.bgValue) ? s.bgValue : '';
  if (s.bgType === 'image' && s.bgValue && !nxIsVideo(s.bgValue)) return `url("${String(s.bgValue).replace(/["\\]/g, '')}") center / cover no-repeat`;
  return '';
}
function nxBgInner(s) {
  if (s.bgType === 'image' && nxIsVideo(s.bgValue)) return `<video src="${esc(s.bgValue)}" autoplay muted loop playsinline></video><i class="dim"></i>`;
  return '<i class="dim"></i>';
}
function ntBackgroundHtml() {
  const s = S.settings;
  if (s.bgType === 'none' || s.bgScope !== 'newtab') return '';
  return `<div class="nt-bgimg nx-bg" style="background:${esc(bgCss(s))};--blur:${+s.bgBlur || 0}px;--dim:${(+s.bgDim || 0) / 100}">${nxBgInner(s)}</div>`;
}

/* ------------------------------------------------------------ settings application */
const nxApplyBase = applySettings;
applySettings = function () {
  nxApplyBase();
  const s = S.settings, b = document.body, r = document.documentElement.style;
  b.classList.toggle('silky', s.perfMode === 'silky');
  b.classList.toggle('extreme', s.perfMode === 'extreme');
  if (s.perfMode === 'extreme') b.classList.add('no-anim');
  b.classList.toggle('tile-tilt', !!s.tileTilt && !b.classList.contains('no-anim'));
  r.setProperty('--tile', (+s.tileSize || DEFAULT_SETTINGS.tileSize) + 'px');
  r.setProperty('--clock-font', s.clockFont ? `'${String(s.clockFont).replace(/'/g, '')}', var(--font)` : 'var(--font)');
  $('#font-css').textContent = (s.customFonts || []).map(f => `@font-face { font-family: '${String(f.family).replace(/'/g, '')}'; src: url("${String(f.url).replace(/"/g, '')}"); font-display: swap; }`).join('\n');
  const css = bgCss(s);
  const everywhere = s.bgType !== 'none' && s.bgScope === 'everywhere' && (css || nxIsVideo(s.bgValue));
  b.classList.toggle('has-bg', !!everywhere);
  const bg = $('#app-bg');
  if (everywhere) {
    if (bg.dataset.k !== s.bgType + s.bgValue) { bg.innerHTML = nxBgInner(s); bg.dataset.k = s.bgType + s.bgValue; }
    bg.style.background = css;
    bg.style.setProperty('--blur', (+s.bgBlur || 0) + 'px');
    bg.style.setProperty('--dim', (+s.bgDim || 0) / 100);
  } else { bg.innerHTML = ''; bg.dataset.k = ''; bg.style.background = ''; }
  $('#cursor-css').textContent = s.cursor && /^data:image\//.test(s.cursor)
    ? `html, body, *, *::before, *::after { cursor: url("${s.cursor}") ${+s.cursorX || 0} ${+s.cursorY || 0}, auto !important; }` : '';
  $('#theme-css').textContent = s.themeCss || '';
};

const nxApplyThemeBase = applyTheme;
applyTheme = function (k) {
  const u = (S.settings.userThemes || []).find(x => x.id === k);
  if (u) {
    S.settings.theme = k;
    S.settings.colors = { ...S.settings.colors, ...u.colors };
    S.settings.themeCss = u.css || '';
    settingChanged('theme');
    if (active && active.internal) renderInternal(active.internal);
    return;
  }
  S.settings.themeCss = '';
  nxApplyThemeBase(k);
};

function nxSetPerf(mode) {
  const s = S.settings;
  s.perfMode = mode;
  const acrylic = ['clear', 'heavy'].includes(s.blur) ? s.blur : 'light';
  if (mode === 'extreme') Object.assign(s, { sleepMinutes: 3, tabPreviews: false, glow: false, blur: 'off', ntBlobs: false, ntGrid: false, ripple: false, splash: false, closeAnimation: false, pauseWhenUnfocused: true });
  if (mode === 'silky') Object.assign(s, { sleepMinutes: 30, tabPreviews: true, glow: true, blur: acrylic, ntBlobs: true, ntGrid: true, ripple: true, splash: true, closeAnimation: true, animSpeed: Math.max(1, +s.animSpeed || 1) });
  if (mode === 'balanced') Object.assign(s, { sleepMinutes: 15, tabPreviews: true, glow: true, blur: acrylic, ntBlobs: true, ntGrid: false, ripple: false, splash: true, closeAnimation: true });
  document.body.classList.remove('no-anim');
  settingChanged('perfMode');
  updateIdle();
  saveSettings();
  if (S.info.perf !== mode && (mode === 'extreme' || S.info.perf === 'extreme')) {
    const t = document.createElement('div');
    t.className = 'toast ok';
    t.innerHTML = `${icon('rocket')}<span>${mode === 'extreme' ? 'Extreme performance' : 'New mode'} is on. Restart Nexio to apply the engine tweaks too.</span><button class="btn sm" style="pointer-events:auto">Restart</button>`;
    nxToastSlot(t, 'perf');
    $('button', t).onclick = () => { flushSaves(); setTimeout(() => api.win('relaunch'), 300); };
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 8000);
  } else toast(`${{ silky: 'Silky smooth', balanced: 'Balanced', extreme: 'Extreme performance' }[mode]} mode on`, 'ok', 2600, 'perf');
  if (active && active.internal === 'settings') renderSettingsKeepScroll();
}

/* ------------------------------------------------------------ zoom (Ctrl + wheel) */
let nxBubbleT = null;
function nxBubble(text) {
  let b = $('#zoom-bubble');
  if (!b) { b = document.createElement('div'); b.id = 'zoom-bubble'; $('#content').appendChild(b); }
  b.textContent = text;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  clearTimeout(nxBubbleT); nxBubbleT = setTimeout(() => b.classList.remove('show'), 900);
}
setZoom = function (z) {
  const t = active;
  if (!t || t.internal) return;
  t.zoom = Math.round(Math.max(.25, Math.min(5, z)) * 100) / 100;
  if (t.ready) t.view.setZoomFactor(t.zoom);
  updateStatus();
  nxBubble(Math.round(t.zoom * 100) + '%');
  const v = $('#mz-val'); if (v) v.textContent = Math.round(t.zoom * 100) + '%';
};
api.on('zoom-wheel', ({ wcId, dir }) => {
  const t = tabs.find(x => x.ready && x.view && x.view.getWebContentsId() === wcId);
  if (t && t === active) setZoom(t.zoom + (dir === 'in' ? .1 : -.1));
});

/* ------------------------------------------------------------ faster loading: warm up connections */
function nxPreconnect(url) {
  if (active?.google || !/^https?:\/\//.test(url || '')) return;
  if (!active?.incognito && usesGoogleSession(url)) return;
  api.preconnect(url, active && active.incognito);
}
$('#url').addEventListener('input', () => debounce('pc', () => {
  const v = $('#url').value.trim();
  if (tabSearchQuery(v) !== null) return;
  const r = resolveInput(v);
  if (/^https?:/.test(r) && !r.startsWith((ENGINES[S.settings.searchEngine] || ENGINES.google).url.split('%s')[0])) nxPreconnect(r);
}, 250));
document.addEventListener('mouseover', e => {
  const tile = e.target.closest('.tile[data-i]'); if (tile) return nxPreconnect((S.settings.speedDial[+tile.dataset.i] || {}).u);
  const bm = e.target.closest('.bm[data-i]'); if (bm) return nxPreconnect((S.bookmarks[+bm.dataset.i] || {}).url);
  const row = e.target.closest('.row[data-h]'); if (row) return nxPreconnect((S.history[+row.dataset.h] || {}).url);
}, { passive: true });

/* ------------------------------------------------------------ tile tilt */
document.addEventListener('mousemove', e => {
  const tile = e.target.closest && e.target.closest('.tile');
  if (!tile || !document.body.classList.contains('tile-tilt')) return;
  const r = tile.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
  tile.style.setProperty('--ry', (x * 14).toFixed(1) + 'deg');
  tile.style.setProperty('--rx', (-y * 14).toFixed(1) + 'deg');
}, { passive: true });
document.addEventListener('mouseout', e => {
  const tile = e.target.closest && e.target.closest('.tile');
  if (tile && !tile.contains(e.relatedTarget)) { tile.style.setProperty('--rx', '0deg'); tile.style.setProperty('--ry', '0deg'); }
}, { passive: true });

/* ------------------------------------------------------------ themed right-click menu */
api.on('ctx', p => {
  hidePreview();
  const t = tabs.find(x => x.ready && x.view && x.view.getWebContentsId() === p.wcId);
  const sidebarViews = Object.values(nxPanelViews);
  const aiView = $('.ai-sidebar-guest');
  if (aiView) sidebarViews.push(aiView);
  const pv = sidebarViews.find(v => { try { return v.getWebContentsId() === p.wcId; } catch { return false; } });
  const view = t ? t.view : pv;
  const r = view ? view.getBoundingClientRect() : { left: 0, top: 0 };
  const z = t ? t.zoom : 1;
  const at = { x: r.left + p.x * z, y: r.top + p.y * z };
  const A = (a, data) => () => api.ctx(a, p.wcId, data);
  const short = s => (s.length > 28 ? s.slice(0, 28) + '…' : s);
  const it = [];
  if (p.linkURL) it.push(
    { icon: 'eye', label: 'Peek link', run: () => typeof nxPeek === 'function' && nxPeek(p.linkURL, p) },
    { icon: 'newtab', label: 'Open link in new tab', run: () => createTab(p.linkURL, { background: true, incognito: p.incognito, google: p.google, afterActive: true }) },
    { icon: 'incog', label: 'Open link in incognito tab', run: () => createTab(p.linkURL, { incognito: true, afterActive: true }) },
    { icon: 'copy', label: 'Copy link address', run: A('copy-text', { text: p.linkURL }) },
    { icon: 'download', label: 'Save link as…', run: A('save-url', { url: p.linkURL }) }, '-');
  if (p.mediaType === 'image' && p.srcURL) it.push(
    { icon: 'image', label: 'Open image in new tab', run: () => createTab(p.srcURL, { background: true, incognito: p.incognito, google: p.google, afterActive: true }) },
    { icon: 'copy', label: 'Copy image', run: A('copy-image', { x: p.x, y: p.y }) },
    { icon: 'globe', label: 'Copy image address', run: A('copy-text', { text: p.srcURL }) },
    { icon: 'download', label: 'Save image as…', run: A('save-url', { url: p.srcURL }) }, '-');
  if (p.isEditable) {
    if (p.misspelledWord && p.suggestions.length) it.push(...p.suggestions.map(w => ({ icon: 'check', label: w, run: A('spell', { word: w }) })), '-');
    const f = p.editFlags || {};
    if (f.canUndo) it.push({ icon: 'back', label: 'Undo', k: 'Ctrl+Z', run: A('undo') });
    if (f.canRedo) it.push({ icon: 'fwd', label: 'Redo', k: 'Ctrl+Y', run: A('redo') });
    if (f.canCut) it.push({ icon: 'copy', label: 'Cut', k: 'Ctrl+X', run: A('cut') });
    if (f.canCopy) it.push({ icon: 'copy', label: 'Copy', k: 'Ctrl+C', run: A('copy') });
    if (f.canPaste) it.push({ icon: 'file', label: 'Paste', k: 'Ctrl+V', run: A('paste') });
    it.push({ icon: 'check', label: 'Select all', k: 'Ctrl+A', run: A('select-all') }, '-');
  } else if (p.selectionText && p.selectionText.trim()) {
    const q = p.selectionText.trim();
    it.push({ icon: 'copy', label: 'Copy', k: 'Ctrl+C', run: A('copy') },
      { icon: 'search', label: `Search for “${short(q)}”`, run: () => createTab(resolveInput(q), { afterActive: true, incognito: p.incognito, google: p.google }) }, '-');
  }
  if (p.canBack) it.push({ icon: 'back', label: 'Back', k: 'Alt+←', run: A('back') });
  if (p.canFwd) it.push({ icon: 'fwd', label: 'Forward', k: 'Alt+→', run: A('forward') });
  it.push({ icon: 'reload', label: 'Reload', k: 'Ctrl+R', run: A('reload') }, '-',
    { icon: 'camera', label: 'Screenshot', k: 'Ctrl+Shift+S', run: takeScreenshot },
    { icon: 'file', label: 'Save page as…', run: A('save-page') },
    { icon: 'print', label: 'Print…', k: 'Ctrl+P', run: A('print') },
    { icon: 'code', label: 'View page source', k: 'Ctrl+U', run: () => createTab('view-source:' + p.pageURL, { afterActive: true }) },
    { icon: 'code', label: 'Inspect', run: A('inspect', { x: p.x, y: p.y }) });
  showMenu(null, it, { at, cls: 'ctx-menu' });
});

/* ------------------------------------------------------------ themed permission prompt */
const nxPermQueue = [];
api.on('perm-request', p => { nxPermQueue.push(p); if (nxPermQueue.length === 1) nxShowPerm(); });
api.on('perm-cancel', id => {
  const index = nxPermQueue.findIndex(p => p.id === id);
  if (index < 0) return;
  nxPermQueue.splice(index, 1);
  if (index === 0) nxShowPerm();
});
const NX_PERM_NAMES = {
  'media-video': 'Camera', 'media-audio': 'Microphone', 'display-capture': 'Screen sharing',
  geolocation: 'Location', notifications: 'Notifications', 'clipboard-read': 'Clipboard',
  midi: 'MIDI devices', midiSysex: 'MIDI devices', pointerLock: 'Mouse lock',
  openExternal: 'Open other apps', fullscreen: 'Full screen', 'idle-detection': 'Idle detection'
};
function nxShowPerm() {
  const bar = $('#perm-bar');
  const p = nxPermQueue[0];
  if (!p) return bar.classList.remove('show');
  const host = p.origin;
  let what = p.label;
  if (p.permission === 'media' && p.media.length) what = p.media.includes('video') && p.media.includes('audio') ? 'use your camera and microphone' : p.media.includes('video') ? 'use your camera' : 'use your microphone';
  const ic = { media: 'camera', geolocation: 'compass', notifications: 'info', openExternal: 'fwd', 'display-capture': 'pip' }[p.permission] || 'shield';
  bar.innerHTML = `<div class="perm-card"><span class="perm-ic">${icon(ic)}</span><div class="perm-txt"><b>${esc(host)}</b> wants to ${esc(what)}${p.external ? `<small>${esc(p.external)}</small>` : ''}</div>
    ${p.canRemember ? '<label class="perm-rem"><input type="checkbox"> Remember</label>' : ''}<button class="btn sm" data-a="0">Block</button><button class="btn sm primary" data-a="1">Allow</button></div>`;
  void bar.offsetWidth;
  bar.classList.add('show');
  $$('[data-a]', bar).forEach(b => b.onclick = () => {
    api.permAnswer(p.id, b.dataset.a === '1', !!$('.perm-rem input', bar)?.checked);
    nxPermQueue.shift();
    bar.classList.remove('show');
    setTimeout(nxShowPerm, dur(260) + 30);
  });
}

/* ------------------------------------------------------------ error page: https fallback */
const nxRenderErrorBase = renderError;
renderError = function (t) {
  nxRenderErrorBase(t);
  if (!t || !t.error || t.internal || t.google || S.settings.httpsOnly === false) return;
  const e = t.error;
  if (t.certError || /CERT/i.test(e.desc || '')) return;
  if (!/^https:/i.test(e.url || '') || !/SSL|CONNECTION|TIMED_OUT|REFUSED|PROTOCOL|EMPTY_RESPONSE/i.test(e.desc || '')) return;
  const btns = $('#errpage .btns');
  if (!btns) return;
  const p = document.createElement('p');
  p.textContent = 'The secure connection failed. The insecure version could expose information you send to this site.';
  btns.before(p);
  const b = document.createElement('button');
  b.className = 'btn'; b.innerHTML = `${icon('unlock')}Open insecure version`;
  b.onclick = async () => {
    const u = new URL(e.url);
    u.protocol = 'http:';
    const view = t.view;
    if (!view || !t.ready) return;
    const allowed = await api.allowHttp(view.getWebContentsId(), u.href).catch(() => false);
    if (!allowed || t.view !== view || t.error !== e) return;
    t.error = null; renderError(t);
    await view.loadURL(u.href).catch(() => {});
  };
  btns.appendChild(b);
};

/* ------------------------------------------------------------ ad blocker quick panel */
function nxAdblockPopover() {
  const s = S.settings;
  const h = active && !active.internal ? hostOf(active.url) : '';
  const paused = h && (s.adblockAllow || []).includes(h);
  const yt = (s.plugins || {})['yt-adskip'] !== false;
  const el = popover($('#sb-ads'), `<div class="abp">
    <div class="abp-hero ${s.adblock !== false ? 'on' : ''}"><span class="abp-ic">${icon('shieldcheck')}</span><div><b>Ad blocker</b><small>${S.blocked.toLocaleString()} ads &amp; trackers blocked</small></div><label class="switch"><input type="checkbox" id="abp-on" ${s.adblock !== false ? 'checked' : ''}><b></b></label></div>
    ${h ? `<label class="abp-row"><span>Pause on <b>${esc(h)}</b></span><span class="switch"><input type="checkbox" id="abp-site" ${paused ? 'checked' : ''}><b></b></span></label>` : ''}
    <label class="abp-row"><span>Skip YouTube video ads</span><span class="switch"><input type="checkbox" id="abp-yt" ${yt ? 'checked' : ''}><b></b></span></label>
    <button class="btn sm wide" id="abp-more">${icon('puzzle')}More plugins</button></div>`, { cls: 'abpop' });
  const reloadHint = () => { if (active && active.ready && !active.internal) active.view.reload(); };
  $('#abp-on', el).onchange = e => { s.adblock = e.target.checked; saveSettings(); el.querySelector('.abp-hero').classList.toggle('on', s.adblock); reloadHint(); };
  const site = $('#abp-site', el);
  if (site) site.onchange = e => { const l = new Set(s.adblockAllow || []); e.target.checked ? l.add(h) : l.delete(h); s.adblockAllow = [...l]; saveSettings(); reloadHint(); };
  $('#abp-yt', el).onchange = e => { s.plugins = { ...(s.plugins || {}), 'yt-adskip': e.target.checked }; saveSettings(); reloadHint(); };
  $('#abp-more', el).onclick = () => { closePop(); openPage('plugins'); };
}

/* ------------------------------------------------------------ plugins page */
async function renderPlugins(el) {
  el.innerHTML = `<div class="page"><div class="page-head"><div class="grow"><h1>${icon('puzzle')}Plugins</h1><p class="lead">Add features to Nexio. Built-in plugins are free and run only on your PC.</p></div></div>
    <h2 class="pl-h">Built-in plugins</h2>
    <div class="pl-grid stagger" id="pl-grid"></div>
    <h2 class="pl-h">Chrome extensions <button type="button" class="beta dev-egg-trigger" aria-label="Experimental extensions easter egg">experimental</button></h2>
    <div class="card ext-card">
      <p class="d">Nexio checks Store package signatures and shows their requested access before installing. Reinstall older Store extensions to activate them.</p>
      <div class="ext-add"><input class="inp" id="ext-url" aria-label="Chrome Web Store link or extension ID" placeholder="Chrome Web Store link or extension ID" spellcheck="false"><button class="btn primary" id="ext-go">${icon('download')}Install</button><button class="btn" id="ext-folder">${icon('folder')}Load unpacked…</button></div>
      <div class="ext-status" id="ext-status"></div>
      <div class="ext-list" id="ext-list"></div>
    </div></div>`;
  nxBindDevEgg($('.beta', el), 'assets/dev/extensions-cutout.png', 'Cat illustration');
  hydrateIcons(el);
  const list = await api.pluginsList().catch(() => []);
  const grid = $('#pl-grid', el);
  if (!grid) return;
  const state = id => { const m = S.settings.plugins || {}; const p = list.find(x => x.id === id); return id in m ? !!m[id] : !!(p && p.on); };
  grid.innerHTML = list.map(p => `<div class="pl-card ${state(p.id) ? 'on' : ''}" data-id="${esc(p.id)}">
      <div class="pl-ic">${icon(p.icon)}</div><div class="pl-body"><b>${esc(p.name)}</b><p>${esc(p.desc)}</p></div>
      <button class="btn sm pl-btn">${state(p.id) ? `${icon('check')}Installed` : `${icon('download')}Install`}</button></div>`).join('');
  $$('.pl-card', grid).forEach(card => {
    const btn = $('.pl-btn', card), id = card.dataset.id;
    btn.onclick = () => {
      const now = !state(id);
      S.settings.plugins = { ...(S.settings.plugins || {}), [id]: now };
      saveSettings();
      if (now) {
        btn.disabled = true;
        btn.innerHTML = '<span class="pl-ring"></span>Installing…';
        setTimeout(() => { btn.disabled = false; card.classList.add('on', 'just'); btn.innerHTML = `${icon('check')}Installed`; toast(`Plugin installed${nxReloadWebTabs() ? ' — open tabs refreshed' : ''}`, 'ok'); }, dur(800) + 80);
      } else { card.classList.remove('on', 'just'); btn.innerHTML = `${icon('download')}Install`; toast(`Plugin removed${nxReloadWebTabs() ? ' — open tabs refreshed' : ''}`); }
    };
    btn.addEventListener('mouseenter', () => { if (state(id)) btn.innerHTML = `${icon('trash')}Remove`; });
    btn.addEventListener('mouseleave', () => { if (state(id) && !btn.disabled) btn.innerHTML = `${icon('check')}Installed`; });
  });
  const status = $('#ext-status', el);
  const busy = (on, msg) => { status.className = 'ext-status ' + (on ? 'busy' : ''); status.innerHTML = on ? `<span class="spinner"></span>${esc(msg)}` : esc(msg || ''); };
  const done = r => {
    if (!r) return busy(false, '');
    if (r.error) { status.className = 'ext-status err'; status.textContent = r.error; return; }
    status.className = 'ext-status ok'; status.textContent = `Installed ${r.ext.name}`;
    nxRenderExtList();
  };
  $('#ext-go', el).onclick = async () => {
    const input = $('#ext-url', el).value.trim();
    if (!input) return;
    busy(true, 'Verifying package…');
    done(await api.extInstallStore(input));
  };
  $('#ext-folder', el).onclick = async () => { busy(true, 'Loading…'); done(await api.extInstallFolder()); };
  nxRenderExtList();
}
/** Plugins are injected when a page loads, so refresh open web tabs — but never ones playing audio/video. */
function nxReloadWebTabs() {
  let n = 0;
  for (const t of tabs) if (t.ready && !t.internal && !t.audible && !t.loading && /^https?:/.test(t.url)) { try { t.view.reload(); n++; } catch { } }
  return n;
}
async function nxRenderExtList() {
  const box = $('#ext-list');
  if (!box) return;
  const exts = await api.extList().catch(() => []);
  box.innerHTML = exts.length ? exts.map(x => `<div class="ext-row" data-id="${esc(x.id)}">${x.icon ? `<img src="${esc(x.icon)}" alt="">` : icon('puzzle')}<div class="ext-meta"><b>${esc(x.name)}</b><small>v${esc(x.version || '')} · ${esc(x.source === 'verified-store' ? 'Chrome Web Store' : 'Unpacked')}</small></div>
      ${x.popup ? `<button class="btn sm" data-a="popup">Open</button>` : ''}${x.options ? `<button class="btn sm" data-a="options">Options</button>` : ''}<button class="btn sm danger" data-a="remove">${icon('trash')}</button></div>`).join('')
    : '<div class="ext-none">No extensions yet.</div>';
  hydrateIcons(box);
  $$('.ext-row', box).forEach(row => {
    const x = exts.find(e => e.id === row.dataset.id);
    $$('[data-a]', row).forEach(b => b.onclick = async () => {
      if (b.dataset.a === 'remove') { row.classList.add('out'); await api.extRemove(x.id); toast('Extension removed'); nxRenderExtList(); }
      if (b.dataset.a === 'options') createTab(x.options, { afterActive: true });
      if (b.dataset.a === 'popup') nxExtPopup(b, x);
    });
  });
}
function nxExtPopup(anchor, x) {
  const el = popover(anchor, `<webview class="ext-pop" partition="persist:emi" src="${esc(x.popup)}" webpreferences="contextIsolation=yes, sandbox=yes"></webview>`, { cls: 'extpop', align: 'left' });
  return el;
}

/* ------------------------------------------------------------ sidebar */
let nxPanel = -1;
const nxPanelViews = {};
function nxRenderSidebar() {
  const s = S.settings;
  document.body.classList.toggle('has-sidebar', !!s.sidebar);
  document.documentElement.style.setProperty('--sbw', (+s.sidebarWidth || 380) + 'px');
  const rail = $('#sb-rail');
  if (!s.sidebar) { rail.innerHTML = ''; nxClosePanel(); return; }
  rail.innerHTML = (s.sidebarPanels || []).map((p, i) => {
    if (AI_SIDEBAR_ORIGINS.has(URL.parse(p.url)?.origin)) {
      return `<button class="sbr-btn ${nxPanel === i ? 'on' : ''}" data-p="${i}" title="${esc(p.name)}">${icon('sparkle')}</button>`;
    }
    const c = iconChain(p.url);
    return `<button class="sbr-btn ${nxPanel === i ? 'on' : ''}" data-p="${i}" title="${esc(p.name)}"><img src="${esc(c[0] || '')}" data-chain="${esc(c.slice(1).join(' '))}" data-letter="${esc((p.name || '?')[0])}" alt=""></button>`;
  }).join('') + `<div class="sbr-sep"></div>
    <button class="sbr-btn" data-act="bookmarks" title="Bookmarks">${icon('bookmark')}</button>
    <button class="sbr-btn ${nxPanel === SITE_GRAPH_PANEL ? 'on' : ''}" data-act="site-graph" aria-label="Site graph" title="Site graph (Ctrl+Alt+G)">${icon('network')}</button>
    <button class="sbr-btn ${nxPanel === AI_SIDEBAR_PANEL ? 'on' : ''}" data-act="ai-chat" aria-label="AI chat" aria-controls="sb-panel" aria-expanded="${nxPanel === AI_SIDEBAR_PANEL}" title="AI chat (Ctrl+Alt+A)">${icon('sparkle')}</button>
    ${typeof nxEaglerState !== 'undefined' && nxEaglerState?.installed && nxEaglerState?.enabled ? `<button class="sbr-btn ${nxPanel === GAMING_SIDEBAR_PANEL ? 'on' : ''}" data-act="gaming" aria-label="Gaming" aria-controls="sb-panel" aria-expanded="${nxPanel === GAMING_SIDEBAR_PANEL}" title="Gaming &amp; Eaglercraft LAN (Ctrl+Alt+E)">${icon('gamepad')}</button>` : ''}
    <button class="sbr-btn" data-act="history" title="History">${icon('history')}</button>
    <button class="sbr-btn" data-act="downloads" title="Downloads">${icon('download')}</button>
    <button class="sbr-btn" data-act="add" title="Add a panel">${icon('plus')}</button>
    <div class="sbr-fill"></div>
    <button class="sbr-btn" data-act="settings" title="Sidebar settings">${icon('settings')}</button>`;
  $$('img[data-chain]', rail).forEach(img => img.onerror = () => {
    const rest = (img.dataset.chain || '').split(' ').filter(Boolean);
    if (rest.length) { img.dataset.chain = rest.slice(1).join(' '); img.src = rest[0]; } else img.replaceWith(Object.assign(document.createElement('b'), { textContent: img.dataset.letter }));
  });
  $$('.sbr-btn', rail).forEach(b => b.onclick = async () => {
    if (b.dataset.p != null) return nxPanel === +b.dataset.p ? nxClosePanel() : nxOpenPanel(+b.dataset.p);
    const a = b.dataset.act;
    if (a === 'add') {
      const r = await modal('Add a sidebar panel', [{ label: 'Name', placeholder: 'e.g. Spotify' }, { label: 'Address', placeholder: 'open.spotify.com' }], 'Add');
      if (r && r[1]) { s.sidebarPanels.push({ name: r[0] || hostOf(resolveInput(r[1])), url: resolveInput(r[1]) }); saveSettings(); nxRenderSidebar(); }
    } else if (a === 'settings') openPage('settings', 'sidebar');
    else if (a === 'site-graph') nxToggleSiteGraph();
    else if (a === 'ai-chat') nxToggleAiSidebar();
    else if (a === 'gaming') nxToggleGamingSidebar();
    else openPage(a);
  });
}
function nxOpenPanel(i) {
  const p = S.settings.sidebarPanels[i];
  if (!p) return;
  nxClosePanel();
  nxPanel = i;
  $('#sb-panel-title').textContent = p.name;
  let v = nxPanelViews[p.url];
  if (!v) {
    v = document.createElement('webview');
    v.className = 'sb-view';
    v.setAttribute('partition', 'persist:emi');
    v.setAttribute('allowpopups', '');
    v.setAttribute('webpreferences', 'contextIsolation=yes, sandbox=yes');
    v.src = p.url;
    $('#sb-views').appendChild(v);
    nxPanelViews[p.url] = v;
  }
  $$('#sb-views webview').forEach(x => x.classList.toggle('on', x === v));
  document.body.classList.add('sb-open');
  $$('#sb-rail .sbr-btn[data-p]').forEach(b => b.classList.toggle('on', +b.dataset.p === i));
}
function nxClosePanel() {
  nxCloseAiSidebar();
  if (typeof nxCloseGamingSidebar === 'function') nxCloseGamingSidebar();
  siteGraphPanel.close();
  nxPanel = -1;
  document.body.classList.remove('sb-open', 'site-graph-open');
  $('#sb-panel-pop').hidden = false;
  $$('#sb-rail .sbr-btn.on, #sb-views .sb-view.on, #sb-notes.on').forEach(item => item.classList.remove('on'));
}
$('#sb-panel-close').onclick = () => nxPanel === AI_SIDEBAR_PANEL ? nxToggleAiSidebar() : nxPanel === GAMING_SIDEBAR_PANEL ? nxToggleGamingSidebar() : nxClosePanel();
$('#sb-panel-pop').onclick = () => {
  if (nxPanel === AI_SIDEBAR_PANEL) return nxOpenAiProviderTab();
  if (nxPanel === GAMING_SIDEBAR_PANEL) return nxOpenGamingTab();
  const p = S.settings.sidebarPanels[nxPanel];
  if (p) { createTab(p.url, { afterActive: true }); nxClosePanel(); }
};
(() => {
  const h = $('#sb-resize');
  h.addEventListener('pointerdown', e => {
    h.setPointerCapture(e.pointerId);
    document.body.classList.add('sb-resizing');
    const startX = e.clientX, startW = +S.settings.sidebarWidth || 380, z = S.settings.uiScale / 100;
    const move = ev => { S.settings.sidebarWidth = Math.max(280, Math.min(800, startW + (ev.clientX - startX) / z)); document.documentElement.style.setProperty('--sbw', S.settings.sidebarWidth + 'px'); };
    const up = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); document.body.classList.remove('sb-resizing'); saveSettings(); };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up);
  });
})();
SC['ctrl+shift+e'] = () => { S.settings.sidebar = !S.settings.sidebar; saveSettings(); nxRenderSidebar(); toast(S.settings.sidebar ? 'Sidebar on' : 'Sidebar off'); };

/* ------------------------------------------------------------ settings: extra sections */
let nxLocalFonts = null;
async function nxFontList() {
  if (nxLocalFonts) return nxLocalFonts;
  const base = ['Segoe UI', 'Segoe UI Variable Display', 'Inter', 'Arial', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Bahnschrift', 'Cascadia Code', 'Consolas', 'Georgia', 'Impact', 'Comic Sans MS', 'Ubuntu', 'Noto Sans', 'DejaVu Sans'];
  try { const f = await window.queryLocalFonts(); nxLocalFonts = [...new Set([...f.map(x => x.family), ...base])].sort((a, b) => a.localeCompare(b)); }
  catch { nxLocalFonts = base; }
  return nxLocalFonts;
}
const nxOpt = (label, desc, ctl) => `<div class="opt"><div class="ol"><b>${label}</b>${desc ? `<small>${desc}</small>` : ''}</div><div class="oc">${ctl}</div></div>`;
function nxSection(id, ic, title, desc, body) { return `<section class="card" id="sec-${id}"><h2>${icon(ic)}${title}</h2>${desc ? `<p class="d">${desc}</p>` : ''}${body}</section>`; }

function nxExtendSettings(el) {
  const s = S.settings;
  const after = (id, html) => { const ref = $('#sec-' + id, el); if (ref) ref.insertAdjacentHTML('afterend', html); };
  // remove the old short font list (replaced by the full picker below)
  const oldFont = $('select[data-key="font"]', el); if (oldFont) oldFont.closest('.opt').remove();

  // performance modes
  const perf = $('#sec-performance', el);
  if (perf) perf.querySelector('p.d').insertAdjacentHTML('afterend', `<div class="perf-modes">
    ${[['silky', 'feather', 'Silky smooth', 'Every effect at full quality — real blur, glow and animations that never pause.'],
       ['balanced', 'gauge', 'Balanced', 'Great looks with smart savings. Recommended.'],
       ['extreme', 'rocket', 'Extreme performance', 'No effects, fewer processes, tabs sleep after 3 min. Uses the least RAM & CPU.']]
      .map(([k, ic, t, d]) => `<button class="perf-card ${s.perfMode === k ? 'on' : ''}" data-perf="${k}">${icon(ic)}<b>${t}</b><small>${d}</small></button>`).join('')}</div>`);

  // new tab extras
  const greet = $('[data-key="greeting"]', el);
  if (greet) greet.closest('.opt').insertAdjacentHTML('afterend',
    optRange('tileSize', 'Shortcut size', 'Make the new tab shortcuts smaller or bigger', 70, 170, 2, 'px') +
    optToggle('tileTilt', '3D tilt on shortcuts', 'Shortcuts tilt towards your mouse'));
  const ntBgOpt = $('[data-key="ntBg"]', el); if (ntBgOpt) ntBgOpt.closest('.opt').remove();

  after('import', nxSection('plugins', 'puzzle', 'Plugins', 'Free built-in plugins plus experimental Chrome extension support.',
    `<div class="btns"><button class="btn primary" data-open="plugins">${icon('puzzle')}Open plugin store</button></div>`));

  after('appearance', nxSection('background', 'image', 'Background', 'Put a gradient, image, video or colour behind the new tab page — or behind all of Nexio.',
    nxOpt('Type', '', `<select class="inp" data-key="bgType">${[['none', 'None'], ['gradient', 'Gradient'], ['image', 'Image or video'], ['color', 'Solid colour']].map(([v, l]) => `<option value="${v}" ${s.bgType === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`) +
    `<div class="bg-grads ${s.bgType === 'gradient' ? '' : 'hidden'}">${Object.keys(NX_GRADIENTS).map(k => `<button class="bg-grad ${s.bgValue === k ? 'on' : ''}" data-grad="${k}" style="background:${NX_GRADIENTS[k]}"><span>${k}</span></button>`).join('')}</div>` +
    `<div class="${s.bgType === 'image' ? '' : 'hidden'}" id="bg-image-row">${nxOpt('Image or video', 'Pick a file from your PC, or paste a link', `<button class="btn sm" id="bg-pick">${icon('folder')}Choose file…</button><input class="inp" id="bg-url" placeholder="https://…/wallpaper.jpg" value="${s.bgType === 'image' ? esc(s.bgValue) : ''}" spellcheck="false">`)}</div>` +
    `<div class="${s.bgType === 'color' ? '' : 'hidden'}" id="bg-color-row">${nxOpt('Colour', '', `<input type="color" id="bg-color" value="${/^#/.test(s.bgValue) ? esc(s.bgValue.slice(0, 7)) : '#1a1030'}">`)}</div>` +
    nxOpt('Show it on', '', `<select class="inp" data-key="bgScope"><option value="newtab" ${s.bgScope === 'newtab' ? 'selected' : ''}>The new tab page</option><option value="everywhere" ${s.bgScope === 'everywhere' ? 'selected' : ''}>All of Nexio</option></select>`) +
    optRange('bgBlur', 'Blur', '', 0, 40, 1, 'px') + optRange('bgDim', 'Darken', '', 0, 90, 1, '%')));

  after('background', nxSection('fonts', 'type', 'Fonts & cursor', 'Choose any font installed on your PC — or load a font file — for Nexio, the clock, and even websites.',
    nxOpt('Nexio font', 'Used for tabs, menus and pages', `<input class="inp" data-key="font" list="nx-fonts" value="${esc(s.font)}" spellcheck="false"><button class="btn sm" id="font-file">${icon('folder')}Font file…</button>`) +
    nxOpt('Clock font', 'Font of the big clock on the new tab page', `<input class="inp" data-key="clockFont" list="nx-fonts" value="${esc(s.clockFont)}" placeholder="Same as Nexio" spellcheck="false">`) +
    optToggle('fontOnSites', 'Use my font on websites too', 'Applies your Nexio font to the text of every website') +
    `<datalist id="nx-fonts"></datalist>` +
    `<div class="opt"><div class="ol"><b>Custom cursor</b><small>Use your own cursor image (PNG / CUR / SVG, ideally 32×32). Nexio doesn't ship one — pick yours.</small></div><div class="oc"><span class="cur-prev">${s.cursor ? `<img src="${esc(s.cursor)}" alt="">` : icon('cursor')}</span><button class="btn sm" id="cur-pick">${icon('folder')}Choose…</button>${s.cursor ? `<button class="btn sm danger" id="cur-clear">Remove</button>` : ''}</div></div>` +
    (s.cursor ? optRange('cursorX', 'Cursor hotspot X', 'Where the click point is, from the left', 0, 64, 1, 'px') + optRange('cursorY', 'Cursor hotspot Y', 'From the top', 0, 64, 1, 'px') + optToggle('cursorOnSites', 'Use my cursor on websites too', '') : '')));

  const userThemes = s.userThemes || [];
  after('fonts', nxSection('studio', 'code', 'Theme Studio', 'Code your own theme. Set the colour variables, add any CSS, preview it live, then save it as a theme.',
    `<div class="code-editor studio"><div class="ln" id="st-ln"></div><textarea id="st-ed" spellcheck="false">${esc(s.themeCss || nxStudioTemplate())}</textarea></div>
     <div class="btns"><button class="btn primary" id="st-apply">${icon('sparkle')}Preview live</button><button class="btn" id="st-save">${icon('download')}Save as theme</button><button class="btn" id="st-reset">${icon('reset')}Template</button><button class="btn" id="st-copy">${icon('copy')}Copy code</button></div>
     ${userThemes.length ? `<div class="themes">${userThemes.map(t => `<div class="theme user-theme ${s.theme === t.id ? 'on' : ''}" data-ut="${esc(t.id)}"><div class="pv" style="background:${esc(t.colors.bg || '#000')}"><div class="a" style="background:${esc(t.colors.accent || '#fff')}"></div><div class="b" style="background:${esc(t.colors.panel2 || '#222')};border:1px solid ${esc(t.colors.border || '#333')}"></div><div class="c" style="background:${esc(t.colors.muted || '#888')}"></div></div><span class="nm">${esc(t.name)}<button class="ut-del" title="Delete">${icon('x')}</button></span></div>`).join('')}</div>` : ''}`));

  after('layout', nxSection('sidebar', 'sidebar', 'Sidebar', 'A side rail with web panels (chat, music, messages) next to whatever you are browsing. Ctrl+Shift+E toggles it.',
    optToggle('sidebar', 'Show the sidebar', 'Off by default') +
    `<div class="sd-list">${(s.sidebarPanels || []).map((p, i) => `<div class="sd-item"><input class="inp" data-sp="${i}" data-f="name" value="${esc(p.name)}" style="width:160px"><input class="inp" data-sp="${i}" data-f="url" value="${esc(p.url)}"><button class="icon-btn" data-spd="${i}" title="Remove">${icon('trash')}</button></div>`).join('')}</div>
     <div class="btns"><button class="btn sm" id="sp-add">${icon('plus')}Add panel</button></div>`));

  after('performance', nxSection('security', 'lock', 'Security', 'Nexio keeps your data safe: every page runs sandboxed, your profile is backed up automatically, and connections are kept secure.',
    optToggle('httpsOnly', 'HTTPS-only mode', 'Upgrades pages and embedded frames to HTTPS. An insecure page exception lasts five minutes in that tab.') +
    `<h3 class="sub-h">Site permissions</h3><p class="d">What sites may do without asking. “Ask” shows a small Nexio prompt.</p>` +
    [['media', 'Camera & microphone'], ['geolocation', 'Location'], ['notifications', 'Notifications'], ['display-capture', 'Screen sharing'], ['clipboard-read', 'Read clipboard'], ['openExternal', 'Open apps on your PC'], ['storage-access', 'Cross-site cookie requests']]
      .map(([k, l]) => {
        const oneTime = k === 'openExternal' || k === 'display-capture';
        const choices = oneTime ? ['ask', 'block'] : ['ask', 'allow', 'block'];
        const saved = getPath(s, 'permissions.' + k);
        const selected = choices.includes(saved) ? saved : ['geolocation', 'notifications', 'storage-access'].includes(k) ? 'block' : 'ask';
        return nxOpt(l, '', `<select class="inp" data-key="permissions.${k}">${choices.map(v => `<option value="${v}" ${selected === v ? 'selected' : ''}>${{ ask: 'Ask', allow: 'Allow', block: 'Block' }[v]}</option>`).join('')}</select>`);
      }).join('') +
    `<div id="perm-saved" class="perm-saved"></div>` +
    `<h3 class="sub-h">Profile backups</h3><p class="d">Backups include bookmarks, history, downloads and settings. Nexio keeps up to 10 encrypted backups using your operating-system keyring. Older JSON copies are labelled Legacy.</p>
     <div class="btns"><button class="btn" id="bk-now">${icon('download')}Back up now</button><button class="btn" id="bk-folder">${icon('folder')}Open backups folder</button><button class="btn" id="bk-purge">Delete backups</button></div><div class="bk-list" id="bk-list"></div>`));

  const about = $('#sec-about .about > div:last-child', el);
  if (about) about.insertAdjacentHTML('beforeend', '<small class="made-by">Made by emilio p (and kaffein)</small>');

  hydrateIcons(el);
  nxBindExtra(el);
}

function nxStudioTemplate() {
  const c = S.settings.colors;
  return `/* Nexio Theme Studio — your theme is plain CSS.
   1) Set the colours: */
:root {
  --bg: ${c.bg};
  --panel: ${c.panel};
  --panel2: ${c.panel2};
  --border: ${c.border};
  --text: ${c.text};
  --muted: ${c.muted};
  --accent: ${c.accent};
}

/* 2) Restyle anything you like, for example: */
.tab.active { box-shadow: 0 0 22px -4px var(--accent); }
.tb-btn:hover { border-color: var(--accent); }
.nt-clock { letter-spacing: .08em; }
`;
}
function nxParseColors(css) {
  const out = {};
  const re = /--(bg|panel2|panel|border|text|muted|accent)\s*:\s*(#[0-9a-f]{3,8})\b/gi;
  let m;
  while ((m = re.exec(css))) out[m[1].toLowerCase()] = m[2];
  return out;
}

async function nxBindExtra(el) {
  const s = S.settings;
  // generic binder for the injected controls
  $$('[data-key]', el).forEach(inp => {
    if (inp.dataset.nxb || inp.dataset.bound) return;
    const insideNew = inp.closest('#sec-background, #sec-fonts, #sec-sidebar, #sec-security') || ['tileSize', 'tileTilt'].includes(inp.dataset.key);
    if (!insideNew) return;
    inp.dataset.nxb = 1;
    const ev = inp.type === 'range' || (inp.tagName === 'INPUT' && inp.type !== 'checkbox') ? 'input' : 'change';
    inp.addEventListener(ev, () => {
      const key = inp.dataset.key;
      let v = inp.type === 'checkbox' ? inp.checked : inp.value;
      if (inp.dataset.type === 'num') v = +v;
      setPath(s, key, v);
      if (inp.type === 'range') inp.nextElementSibling.textContent = fmtVal(v, inp.dataset.fmt);
      if (key === 'bgType') { if (v === 'gradient' && !NX_GRADIENTS[s.bgValue]) s.bgValue = 'aurora'; if (v === 'color' && !/^#/.test(s.bgValue)) s.bgValue = '#1a1030'; if (v === 'image' && !/^(https?|file):/.test(s.bgValue)) s.bgValue = ''; }
      settingChanged(key);
      if (key === 'sidebar') nxRenderSidebar();
      if (key === 'bgType' || key === 'cursorOnSites') renderSettingsKeepScroll();
    });
  });
  $$('[data-open]', el).forEach(b => b.onclick = () => openPage(b.dataset.open));
  $$('[data-perf]', el).forEach(b => b.onclick = () => nxSetPerf(b.dataset.perf));
  $$('[data-grad]', el).forEach(b => b.onclick = () => { s.bgValue = b.dataset.grad; $$('[data-grad]', el).forEach(x => x.classList.toggle('on', x === b)); settingChanged('bgValue'); });
  const pick = $('#bg-pick', el); if (pick) pick.onclick = async () => { const u = await api.pickImage(); if (u) { s.bgValue = u; settingChanged('bgValue'); renderSettingsKeepScroll(); toast('Background set', 'ok'); } };
  const bgUrl = $('#bg-url', el); if (bgUrl) bgUrl.onchange = () => { const v = bgUrl.value.trim(); if (!v || /^(https?|file):/.test(v)) { s.bgValue = v; settingChanged('bgValue'); } };
  const bgCol = $('#bg-color', el); if (bgCol) bgCol.oninput = () => { s.bgValue = bgCol.value; settingChanged('bgValue'); };
  // fonts
  nxFontList().then(list => { const dl = $('#nx-fonts', el); if (dl) dl.innerHTML = list.map(f => `<option value="${esc(f)}">`).join(''); });
  const ff = $('#font-file', el); if (ff) ff.onclick = async () => {
    const r = await api.pickFont(); if (!r) return;
    s.customFonts = [...(s.customFonts || []).filter(f => f.family !== r.family), r];
    s.font = r.family; settingChanged('font'); renderSettingsKeepScroll(); toast(`Font “${r.family}” loaded`, 'ok');
  };
  // cursor
  const cp = $('#cur-pick', el); if (cp) cp.onclick = async () => {
    const r = await api.pickCursor(); if (!r) return;
    if (r.error) return toast(r.error, 'err');
    s.cursor = r.url; settingChanged('cursor'); renderSettingsKeepScroll(); toast('Cursor applied', 'ok');
  };
  const cc = $('#cur-clear', el); if (cc) cc.onclick = () => { s.cursor = ''; s.cursorOnSites = false; settingChanged('cursor'); renderSettingsKeepScroll(); };
  // theme studio
  const ed = $('#st-ed', el), ln = $('#st-ln', el);
  if (ed) {
    const lines = () => { ln.textContent = Array.from({ length: ed.value.split('\n').length }, (_, i) => i + 1).join('\n'); };
    lines();
    ed.addEventListener('input', lines);
    ed.addEventListener('scroll', () => { ln.scrollTop = ed.scrollTop; });
    ed.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); ed.setRangeText('  ', ed.selectionStart, ed.selectionEnd, 'end'); lines(); } });
    const preview = () => { s.themeCss = ed.value; s.colors = { ...s.colors, ...nxParseColors(ed.value) }; s.theme = 'custom'; settingChanged('theme'); };
    $('#st-apply', el).onclick = () => { preview(); toast('Theme previewing live', 'ok'); };
    $('#st-reset', el).onclick = () => { ed.value = nxStudioTemplate(); lines(); };
    $('#st-copy', el).onclick = () => { navigator.clipboard.writeText(ed.value); toast('Theme code copied'); };
    $('#st-save', el).onclick = async () => {
      const r = await modal('Save your theme', [{ label: 'Theme name', placeholder: 'My theme' }], 'Save');
      if (!r) return;
      const th = { id: 'user-' + Date.now(), name: r[0] || 'My theme', css: ed.value, colors: { ...s.colors, ...nxParseColors(ed.value) } };
      s.userThemes = [...(s.userThemes || []), th];
      applyTheme(th.id);
      saveSettings(); renderSettingsKeepScroll(); toast(`Saved “${th.name}”`, 'ok');
    };
  }
  $$('[data-ut]', el).forEach(c => c.addEventListener('click', e => {
    if (e.target.closest('.ut-del')) { s.userThemes = s.userThemes.filter(t => t.id !== c.dataset.ut); saveSettings(); renderSettingsKeepScroll(); return; }
    applyTheme(c.dataset.ut); renderSettingsKeepScroll();
  }));
  // built-in theme cards clear any studio CSS
  $$('#sec-appearance [data-theme]', el).forEach(b => b.addEventListener('click', () => { s.themeCss = ''; settingChanged('theme'); }));
  // sidebar panels
  $$('[data-sp]', el).forEach(i => i.addEventListener('change', () => { const p = s.sidebarPanels[+i.dataset.sp]; p[i.dataset.f] = i.dataset.f === 'url' ? resolveInput(i.value) : i.value; saveSettings(); nxRenderSidebar(); }));
  $$('[data-spd]', el).forEach(b => b.onclick = () => { s.sidebarPanels.splice(+b.dataset.spd, 1); saveSettings(); nxRenderSidebar(); renderSettingsKeepScroll(); });
  const spAdd = $('#sp-add', el); if (spAdd) spAdd.onclick = async () => {
    const r = await modal('Add a sidebar panel', [{ label: 'Name', placeholder: 'e.g. Spotify' }, { label: 'Address', placeholder: 'open.spotify.com' }], 'Add');
    if (r && r[1]) { s.sidebarPanels.push({ name: r[0] || hostOf(resolveInput(r[1])), url: resolveInput(r[1]) }); saveSettings(); nxRenderSidebar(); renderSettingsKeepScroll(); }
  };
  // security: saved permissions + backups
  const ps = $('#perm-saved', el);
  if (ps) {
    const list = await api.permList().catch(() => []);
    ps.innerHTML = list.length ? `<div class="sub-h small">Remembered site choices</div>` + list.map(p => `<div class="perm-row"><span>${esc(hostOf(p.origin) || p.origin)}</span><small>${esc(NX_PERM_NAMES[p.permission] || p.permission)}</small><b class="${p.allow ? 'ok' : 'no'}">${p.allow ? 'Allowed' : 'Blocked'}</b><button class="icon-btn" data-forget="${esc(p.origin)}|${esc(p.permission)}" title="Forget">${icon('x')}</button></div>`).join('') : '';
    $$('[data-forget]', ps).forEach(b => b.onclick = async () => { const [o, ...rest] = b.dataset.forget.split('|'); await api.permForget(o, rest.join('|')); b.closest('.perm-row').classList.add('out'); setTimeout(() => b.closest('.perm-row').remove(), dur(220)); });
  }
  const bl = $('#bk-list', el);
  const drawBackups = async () => {
    if (!bl) return;
    const list = await api.backupList().catch(() => []);
    bl.innerHTML = list.map(b => `<div class="perm-row"><span>${new Date(b.time).toLocaleString()}</span><small>${b.encrypted ? 'Encrypted' : 'Legacy JSON'} · ${(b.size / 1024).toFixed(0)} KB</small><button class="btn sm" data-restore="${esc(b.file)}">${icon('reset')}Restore</button></div>`).join('') || '<div class="ext-none">No backups yet.</div>';
    hydrateIcons(bl);
    $$('[data-restore]', bl).forEach(b => b.onclick = async () => {
      const r = await modal('Restore this backup? Nexio will restart. (Your current data is backed up first.)', [], 'Restore');
      if (!r) return;
      const result = await api.backupRestore(b.dataset.restore).catch(() => null);
      if (!result?.ok) toast(result?.error || 'Could not restore the backup', 'err');
    });
  };
  drawBackups();
  const bn = $('#bk-now', el); if (bn) bn.onclick = async () => {
    flushSaves();
    const result = await api.backupNow().catch(() => null);
    if (!result?.file) toast(result?.error || 'Could not create the backup', 'err');
    else toast('Encrypted backup created', 'ok');
    drawBackups();
  };
  const bp = $('#bk-purge', el); if (bp) bp.onclick = async () => {
    const result = await api.backupPurge().catch(() => ({ error: 'Could not delete profile backups' }));
    if (result) toast(result.ok ? 'Existing profile backups deleted' : result.error, result.ok ? 'ok' : 'err');
    drawBackups();
  };
  const bf = $('#bk-folder', el); if (bf) bf.onclick = () => api.backupFolder();
}

const nxRenderSettingsBase = renderSettings;
renderSettings = function (el) { nxRenderSettingsBase(el); nxExtendSettings(el); };

/* ------------------------------------------------------------ menu / palette additions */
const nxMainMenuBase = mainMenu;
mainMenu = function () {
  nxMainMenuBase();
  const m = openPop && openPop.el;
  if (!m) return;
  const ref = [...$$('.mi', m)].find(b => /Import from another browser/.test(b.textContent));
  if (ref) {
    const add = (ic, label, k, run) => { const b = document.createElement('button'); b.className = 'mi'; b.innerHTML = `${icon(ic)}<span>${label}</span>${k ? `<span class="k">${k}</span>` : ''}`; b.onclick = () => { closePop(); run(); }; ref.after(b); };
    add('sidebar', 'Toggle sidebar', 'Ctrl+Shift+E', SC['ctrl+shift+e']);
    add('puzzle', 'Plugins & extensions', '', () => openPage('plugins'));
  }
};
const nxPaletteBase = paletteCommands;
paletteCommands = function () {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  return [...nxPaletteBase(),
    c('Plugins & extensions', 'puzzle', '', () => openPage('plugins')),
    c('Toggle sidebar', 'sidebar', 'Ctrl+Shift+E', SC['ctrl+shift+e']),
    c('AI chat', 'sparkle', 'Ctrl+Alt+A', nxToggleAiSidebar),
    c('Theme Studio', 'code', '', () => openPage('settings', 'studio')),
    c('Change background', 'image', '', () => openPage('settings', 'background')),
    c('Silky smooth mode', 'feather', '', () => nxSetPerf('silky')),
    c('Balanced mode', 'gauge', '', () => nxSetPerf('balanced')),
    c('Extreme performance mode', 'rocket', '', () => nxSetPerf('extreme')),
    c(S.settings.adblock !== false ? 'Turn ad blocker off' : 'Turn ad blocker on', 'shieldcheck', '', () => { S.settings.adblock = S.settings.adblock === false; saveSettings(); toast('Ad blocker ' + (S.settings.adblock ? 'on' : 'off')); }),
    ...(S.settings.userThemes || []).map(t => c('Theme: ' + t.name, 'palette', '', () => applyTheme(t.id)))];
};

/* ------------------------------------------------------------ boot hook */
function nxInitChrome(favs) {
  S.favs = favs || {};
  const s = S.settings;
  // Carry the old new-tab background URL into the new background system.
  if (s.ntBg && s.bgType === 'none') { s.bgType = 'image'; s.bgValue = s.ntBg; s.bgScope = 'newtab'; s.ntBg = ''; saveSettings(); }
  api.pluginsList().then(list => { s.plugins = { ...Object.fromEntries(list.map(p => [p.id, p.on])), ...(s.plugins || {}) }; }).catch(() => { });
  $('#sb-ads').onclick = () => openPop && openPop.anchor === $('#sb-ads') ? closePop() : nxAdblockPopover();
  $('#btn-plugins').innerHTML = icon('puzzle');
  $('#btn-plugins').onclick = () => openPage('plugins');
}
