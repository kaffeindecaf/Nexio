'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio 2.5 — tab groups, vertical tabs, site info, task manager,
   Boosts (per-site CSS), media hub, read aloud, weather, tab search,
   memory saver
   ===================================================================== */

Object.assign(I, {
  group: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M7 6V4.5h10V6"/>',
  vtabs: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M5.5 8h1.5M5.5 11.5h1.5M5.5 15h1.5"/>',
  cpu: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  speak: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 1 1 .9-8.9A6 6 0 0 1 19.5 11 3.5 3.5 0 0 1 18 18z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  cookie: '<path d="M12 3a9 9 0 1 0 9 9 3 3 0 0 1-3.5-3.5A3 3 0 0 1 14 5a2 2 0 0 1-2-2z"/><circle cx="8.5" cy="11" r="1"/><circle cx="12" cy="15.5" r="1"/><circle cx="15.5" cy="12.5" r="1"/>',
  next: '<path d="M6 5l9 7-9 7zM18 5v14"/>'
});
Object.assign(DEFAULT_SETTINGS, { verticalTabs: false, vtabsWidth: 240, boosts: {}, weatherCity: '', weatherUnit: 'c', memorySaver: 0, sleepWhenLowMemory: true, tabGroupState: null });

/* ------------------------------------------------------------ tab groups */
const NX_GCOLORS = { grey: '#9aa0a6', blue: '#5b9cff', red: '#ff5f6d', yellow: '#ffd24a', green: '#3ddc84', pink: '#ff6ec7', purple: '#a98bff', cyan: '#3fd6e8', orange: '#ff9a3c' };
let nxGroups = [];
let nxGroupSeq = 0;
const nxGroupOf = t => t && t.group ? nxGroups.find(g => g.id === t.group) : null;
let tabDropTarget;
function clearTabDrop(target = tabDropTarget) {
  if (target !== tabDropTarget) return;
  target?.classList.remove('tab-drop-before', 'tab-drop-after', 'tab-drop-group');
  tabDropTarget = null;
}
function markTabDrop(target, mode) {
  clearTabDrop();
  tabDropTarget = target;
  target.classList.add('tab-drop-' + mode);
}
function tabDrop(event, target, commit = false) {
  const source = dragTab;
  if (!source || source === target || !!source.pinned !== !!target.pinned) return;
  event.preventDefault();
  const bounds = target.el.getBoundingClientRect();
  const vertical = document.body.classList.contains('vtabs');
  const fraction = vertical ? (event.clientY - bounds.top) / bounds.height : (event.clientX - bounds.left) / bounds.width;
  const group = !source.incognito && !source.google && !target.incognito && !target.google && fraction >= .3 && fraction <= .7;
  const after = fraction >= .5;
  if (!commit) return markTabDrop(target.el, group ? 'group' : after ? 'after' : 'before');
  source.tabDropHandled = true;
  clearTabDrop();
  if (group) {
    let destination = nxGroupOf(target);
    if (!destination) {
      destination = nxMakeGroup('Group');
      target.group = destination.id;
    }
    return nxAddToGroup(source, destination);
  }
  flipTabs(() => {
    const same = source.group && source.group === target.group;
    if (!same) source.group = null;
    const members = target.group && !same ? tabs.filter(tab => tab.group === target.group) : [target];
    const edge = after ? members.at(-1) : members[0];
    tabs.splice(tabs.indexOf(source), 1);
    tabs.splice(tabs.indexOf(edge) + Number(after), 0, source);
    if (after) edge.el.after(source.el); else edge.el.before(source.el);
  });
  nxRenderGroups();
  saveSession();
}
function nxMakeGroup(name) {
  const used = new Set(nxGroups.map(g => g.color));
  const color = Object.keys(NX_GCOLORS).find(c => !used.has(c)) || 'blue';
  const g = { id: ++nxGroupSeq, name: name || '', color, collapsed: false };
  nxGroups.push(g);
  return g;
}
function nxNewGroup(t, name) {
  if (!t || t.incognito || t.google) return null;
  const g = nxMakeGroup(name);
  nxAddToGroup(t, g);
  setTimeout(() => nxGroupMenu(g), 60);
  return g;
}
function nxAddToGroup(t, g) {
  if (!t || t.incognito || t.google) return;
  t.group = g.id;
  const members = tabs.filter(x => x.group === g.id && x !== t);
  if (members.length) {
    const last = members[members.length - 1];
    flipTabs(() => {
      tabs.splice(tabs.indexOf(t), 1);
      tabs.splice(tabs.indexOf(last) + 1, 0, t);
      last.el.after(t.el);
    });
  }
  nxRenderGroups(); nxSaveGroups();
}
function nxUngroup(t) { t.group = null; nxRenderGroups(); nxSaveGroups(); }
function nxRenderGroups() {
  const strip = $('#tabs');
  if (!strip) return;
  nxGroups = nxGroups.filter(g => tabs.some(t => t.group === g.id));
  $$('.tg-chip', strip).forEach(c => c.remove());
  for (const t of tabs) {
    const g = nxGroupOf(t);
    t.el.classList.toggle('grouped', !!g);
    t.el.classList.toggle('g-hidden', !!(g && g.collapsed && t !== active));
    if (g) t.el.style.setProperty('--g', NX_GCOLORS[g.color]); else t.el.style.removeProperty('--g');
  }
  for (const g of nxGroups) {
    const first = tabs.find(t => t.group === g.id);
    const n = tabs.filter(t => t.group === g.id).length;
    const chip = document.createElement('button');
    chip.className = 'tg-chip' + (g.collapsed ? ' collapsed' : '');
    chip.style.setProperty('--g', NX_GCOLORS[g.color]);
    chip.title = (g.name || 'Unnamed group') + ` · ${n} tab${n > 1 ? 's' : ''}\nDrop a tab here to add it · right-click for options`;
    chip.innerHTML = `<i></i><span>${esc(g.name || '')}</span>${g.collapsed ? `<b>${n}</b>` : ''}`;
    chip.onclick = () => { g.collapsed = !g.collapsed; if (g.collapsed && active && active.group === g.id) { const out = tabs.find(x => x.group !== g.id); if (out) activate(out); } nxRenderGroups(); nxSaveGroups(); };
    chip.oncontextmenu = e => { e.preventDefault(); nxGroupMenu(g, e); };
    const canDrop = () => dragTab && !dragTab.incognito && !dragTab.google && !!dragTab.pinned === !!first.pinned;
    chip.ondragover = e => { if (canDrop()) { e.preventDefault(); markTabDrop(chip, 'group'); } };
    chip.ondragleave = e => { if (!chip.contains(e.relatedTarget)) clearTabDrop(chip); };
    chip.ondrop = e => {
      if (!canDrop()) return;
      e.preventDefault();
      dragTab.tabDropHandled = true;
      clearTabDrop();
      if (dragTab.group !== g.id) nxAddToGroup(dragTab, g);
    };
    strip.insertBefore(chip, first.el);
  }
  if (typeof nxMoveTabIndicator === 'function') requestAnimationFrame(nxMoveTabIndicator);
}
function nxGroupMenu(g, e) {
  const first = tabs.find(t => t.group === g.id);
  if (!first) return;
  const r = first.el.getBoundingClientRect();
  const z = S.settings.uiScale / 100;
  const el = popover(null, `<div class="tgm"><input class="inp" id="tg-name" placeholder="Name this group" value="${esc(g.name)}" spellcheck="false">
    <div class="tg-colors">${Object.entries(NX_GCOLORS).map(([k, c]) => `<button data-c="${k}" class="${g.color === k ? 'on' : ''}" style="--c:${c}" title="${k}"></button>`).join('')}</div>
    <div class="tg-acts"><button class="mi" data-a="new">${icon('plus')}<span>New tab in group</span></button><button class="mi" data-a="save">${icon('bookmark')}<span>Save group to bookmarks…</span></button><button class="mi" data-a="ungroup">${icon('tabs')}<span>Ungroup</span></button><button class="mi" data-a="close">${icon('x')}<span>Close group</span></button></div></div>`,
    { cls: 'tgpop', at: e ? { x: e.clientX, y: e.clientY } : { x: r.left / z, y: r.bottom / z + 6 } });
  const name = $('#tg-name', el);
  setTimeout(() => { name.focus(); name.select(); }, 30);
  name.oninput = () => { g.name = name.value.slice(0, 40); nxRenderGroups(); nxSaveGroups(); };
  name.onkeydown = ev => { if (ev.key === 'Enter') closePop(); };
  $$('[data-c]', el).forEach(b => b.onclick = () => { g.color = b.dataset.c; $$('[data-c]', el).forEach(x => x.classList.toggle('on', x === b)); nxRenderGroups(); nxSaveGroups(); });
  $('[data-a=new]', el).onclick = () => { closePop(); const last = tabs.filter(t => t.group === g.id).pop(); const t = createTab('emi://newtab', { index: tabs.indexOf(last) + 1 }); t.group = g.id; g.collapsed = false; nxRenderGroups(); nxSaveGroups(); };
  $('[data-a=save]', el).onclick = () => { closePop(); saveFolderFromTabs(tabs.filter(t => t.group === g.id), g.name || 'Tab group', false); };
  $('[data-a=ungroup]', el).onclick = () => { closePop(); tabs.forEach(t => { if (t.group === g.id) t.group = null; }); nxRenderGroups(); nxSaveGroups(); };
  $('[data-a=close]', el).onclick = () => { closePop(); tabs.filter(t => t.group === g.id).forEach(closeTab); };
}
function nxSaveGroups() {
  saveSession();
}
function nxRestoreGroups() {
  const st = S.settings.tabGroupState;
  if (!st || !Array.isArray(st.groups) || !st.groups.length || S.win.snapshot || S.win.secondary || S.win.incognito || S.settings.restoreTabs === false) return;
  nxGroups = st.groups.map(g => ({ ...g }));
  nxGroupSeq = Math.max(0, ...nxGroups.map(g => g.id));
  const pool = [...(st.members || [])];
  for (const t of tabs) {
    if (t.incognito || t.google) continue;
    const k = pool.findIndex(([u]) => u === t.url);
    if (k >= 0) { t.group = pool[k][1]; pool.splice(k, 1); }
  }
  nxRenderGroups();
}

/* ------------------------------------------------------------ hooks into the tab system */
const nxCreateTab5 = createTab;
createTab = function (url, o = {}) {
  const limit = Number(S.settings?.memorySaver);
  const defer = o.background && o.lazy == null && limit > 0 && tabs.filter(isAwakePage).length >= limit;
  const t = nxCreateTab5(url, defer ? { ...o, lazy: true } : o);
  if (!o.restored && nxGroups.length) nxRenderGroups();
  if (!o.restored) nxMemorySaver();
  return t;
};
const nxCloseTab5 = closeTab;
closeTab = function (t, options) { nxCloseTab5(t, options); if (t && t.group) setTimeout(() => { nxRenderGroups(); nxSaveGroups(); }, dur(280) + 40); };
const nxActivate5 = activate;
activate = function (t) {
  if (t && t.group) { const g = nxGroupOf(t); if (g && g.collapsed) g.collapsed = false; }
  nxActivate5(t);
  if (nxGroups.length) nxRenderGroups();
  nxMediaButton();
};
const nxTabMenu5 = tabMenu;
tabMenu = function (t, e) {
  nxTabMenu5(t, e);
  const m = openPop && openPop.el;
  if (!m) return;
  const mk = (ic, label, run, sub) => { const b = document.createElement('button'); b.className = 'mi'; b.innerHTML = `${icon(ic)}<span>${esc(label)}</span>`; if (sub) b.style.setProperty('--dot', sub); b.onclick = () => { closePop(); run(); }; return b; };
  const first = $('.mi', m);
  const items = [];
  if (t.group) items.push(mk('tabs', 'Remove from group', () => nxUngroup(t)));
  else if (!t.incognito && !t.google) items.push(mk('group', 'Add to new group', () => nxNewGroup(t)));
  for (const g of nxGroups) if (g.id !== t.group && !t.incognito && !t.google) items.push(mk('group', `Move to “${g.name || 'Unnamed'}”`, () => nxAddToGroup(t, g)));
  if (!t.internal && t.view) items.push(mk('cpu', 'Task manager', nxTaskManager));
  items.reverse().forEach(b => first.before(b));
  const sep = document.createElement('div'); sep.className = 'msep'; first.before(sep);
  const z = S.settings.uiScale / 100, H = innerHeight / z;
  if (m.offsetTop + m.offsetHeight > H - 8) m.style.top = Math.max(8, H - m.offsetHeight - 8) + 'px';
};

/* ------------------------------------------------------------ vertical tabs */
function nxApplyVTabs() {
  const on = !!S.settings.verticalTabs;
  document.body.classList.toggle('vtabs', on);
  let side = $('#vtabs');
  const strip = $('#tabs'), plus = $('#newtab-btn');
  if (on) {
    if (!side) {
      side = document.createElement('aside');
      side.id = 'vtabs';
      side.className = 'chrome';
      side.innerHTML = `<div class="vt-head"><span>Tabs</span><button class="icon-btn" id="vt-search" title="Search tabs (Ctrl+Shift+A)">${icon('search')}</button><button class="icon-btn" id="vt-off" title="Back to horizontal tabs">${icon('layout')}</button></div><div class="vt-list"></div><div class="vt-resize"></div>`;
      $('#main-row').prepend(side);
      $('#vt-search', side).onclick = nxTabSearch;
      $('#vt-off', side).onclick = () => { S.settings.verticalTabs = false; saveSettings(); nxApplyVTabs(); };
      const rz = $('.vt-resize', side);
      rz.addEventListener('pointerdown', ev => {
        rz.setPointerCapture(ev.pointerId);
        document.body.classList.add('split-dragging');
        const z = S.settings.uiScale / 100;
        const mv = e2 => { const w = Math.max(170, Math.min(420, (e2.clientX - side.getBoundingClientRect().left) / z)); side.style.width = w + 'px'; S.settings.vtabsWidth = Math.round(w); };
        const up = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); document.body.classList.remove('split-dragging'); saveSettings(); };
        rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up);
      });
    }
    side.style.width = (+S.settings.vtabsWidth || 240) + 'px';
    const list = $('.vt-list', side);
    if (strip.parentElement !== list) { list.append(strip, plus); }
  } else {
    const ts = $('#tabstrip');
    if (strip.parentElement !== ts) ts.append(strip, plus);
    if (side) side.remove();
  }
  setTimeout(() => { if (typeof nxMoveTabIndicator === 'function') nxMoveTabIndicator(); active && active.el.scrollIntoView({ block: 'nearest' }); }, 30);
}

/* ------------------------------------------------------------ site info (click the lock) */
async function nxSiteInfo() {
  const t = active;
  if (!t || !t.ready || t.internal || !/^https?:/.test(t.url)) return;
  const origin = new URL(t.url).origin, host = hostOf(t.url);
  const guestId = t.view.getWebContentsId();
  const secure = /^https:/.test(t.url);
  const s = S.settings;
  const [info, perms] = await Promise.all([
    api.siteInfo(origin, guestId).catch(() => null),
    t.incognito || t.google ? [] : api.permList().catch(() => [])
  ]);
  const mine = perms.filter(p => p.origin === origin);
  const paused = (s.adblockAllow || []).includes(host);
  const boosted = !!(s.boosts || {})[host];
  const el = popover($('#omni-icon'), `<div class="si">
    <div class="si-head ${secure ? 'ok' : 'warn'}"><span class="si-ic">${icon(secure ? 'lock' : 'unlock')}</span><div><b>${esc(host)}</b><small>${secure ? 'Connection is secure' : 'Connection is not secure: don’t enter passwords here'}</small></div></div>
    <div class="si-sec"><h5>Permissions</h5>${mine.length ? mine.map(p => `<div class="si-row" data-p="${esc(p.permission)}"><span>${esc(NX_PERM_NAMES[p.permission] || p.permission)}</span><select class="inp sm">${p.canAllow ? `<option value="1" ${p.allow ? 'selected' : ''}>Allow</option>` : ''}<option value="0" ${!p.allow ? 'selected' : ''}>Block</option><option value="ask">Ask</option></select></div>`).join('') : '<div class="si-none">This site hasn’t asked for anything.</div>'}</div>
    <div class="si-sec">
      <label class="si-row"><span>${icon('shield')}Ad blocker on this site</span><label class="switch"><input type="checkbox" id="si-ab" ${!paused ? 'checked' : ''}><b></b></label></label>
      <div class="si-row"><span>${icon('zoomin')}Zoom ${Math.round((t.zoom || 1) * 100)}%</span>${Math.abs((t.zoom || 1) - 1) > .01 ? '<button class="btn sm" id="si-zoom">Reset</button>' : ''}</div>
      <div class="si-row"><span>${icon('cookie')}${info ? info.cookies : '?'} cookies</span><button class="btn sm danger" id="si-clear">${icon('trash')}Clear site data</button></div>
    </div>
    <div class="si-foot"><button class="btn sm" id="si-boost">${icon('bolt')}${boosted ? 'Edit Boost' : 'Boost this site'}</button><button class="btn sm" id="si-tm">${icon('cpu')}Task manager</button></div></div>`, { cls: 'sipop', align: 'left' });
  $$('.si-row[data-p] select', el).forEach(sel => sel.onchange = async () => {
    const p = sel.closest('[data-p]').dataset.p;
    if (sel.value === 'ask') await api.permForget(origin, p); else await api.permSet(origin, p, sel.value === '1');
    toast('Saved — reload the page to apply', 'ok', 2600, 'si');
  });
  $('#si-ab', el).onchange = e => {
    const l = new Set(s.adblockAllow || []);
    e.target.checked ? l.delete(host) : l.add(host);
    s.adblockAllow = [...l]; saveSettings();
    nxToast(e.target.checked ? 'Ad blocker back on for ' + host : 'Ad blocker paused on ' + host, 'ok', [{ label: 'Reload', run: () => reload() }]);
  };
  const zb = $('#si-zoom', el); if (zb) zb.onclick = () => { closePop(); zoomReset(); };
  $('#si-clear', el).onclick = async () => {
    closePop();
    if (!await api.siteClear(origin, guestId)) return toast('Could not clear site data', 'err');
    toast(`Cleared cookies and storage for ${host}`, 'ok');
    if (active === t) reload();
  };
  const boost = $('#si-boost', el);
  if (t.google || t.incognito) boost.remove();
  else boost.onclick = () => { closePop(); nxBoostEditor(host); };
  $('#si-tm', el).onclick = () => { closePop(); nxTaskManager(); };
}
$('#omni-icon').addEventListener('click', e => { e.stopPropagation(); openPop && openPop.anchor === $('#omni-icon') ? closePop() : nxSiteInfo(); });

/* ------------------------------------------------------------ Boosts: your own CSS for any site */
function nxApplyBoost(t) {
  if (!t || !t.view || !t.ready || t.internal || t.google) return;
  const css = (S.settings.boosts || {})[hostOf(t.url)];
  const prev = t.boostKey;
  t.boostKey = null;
  if (prev) t.view.removeInsertedCSS(prev).catch(() => { });
  if (css && css.trim()) t.view.insertCSS(css).then(k => { t.boostKey = k; }).catch(() => { });
}
const NX_BOOST_PRESETS = [
  ['Dark mode', 'html { filter: invert(1) hue-rotate(180deg); background: #fff; }\nimg, video, picture, canvas, iframe, [style*="background-image"] { filter: invert(1) hue-rotate(180deg); }'],
  ['Hide ads & popups', '[class*="cookie" i], [id*="cookie" i], [class*="newsletter" i], [class*="popup" i][class*="modal" i], [aria-label*="advert" i] { display: none !important; }'],
  ['Bigger text', 'html { font-size: 118% !important; }\np, li { line-height: 1.7 !important; }'],
  ['Focus (narrow)', 'body { max-width: 900px !important; margin: 0 auto !important; }'],
  ['Comic font', '* { font-family: "Comic Sans MS", "Comic Neue", cursive !important; }']
];
function nxBoostEditor(host) {
  const s = S.settings;
  const before = (s.boosts || {})[host] || '';
  const w = document.createElement('div');
  w.className = 'modal-wrap';
  w.innerHTML = `<div class="modal boost"><h3>${icon('bolt')}Boost ${esc(host)}</h3><p class="d">Write CSS that Nexio adds to this site every time you visit. Changes preview live.</p>
    <div class="bst-presets">${NX_BOOST_PRESETS.map(([n], i) => `<button class="chip" data-i="${i}">${esc(n)}</button>`).join('')}</div>
    <textarea class="inp code" spellcheck="false" placeholder="body { background: #111; }">${esc(before)}</textarea>
    <div class="row"><button class="btn danger" data-a="del">${icon('trash')}Remove Boost</button><span class="grow"></span><button class="btn" data-a="x">Cancel</button><button class="btn primary" data-a="ok">${icon('check')}Save</button></div></div>`;
  hydrateIcons(w);
  document.body.appendChild(w);
  const ta = $('textarea', w);
  const live = () => {
    s.boosts = { ...(s.boosts || {}), [host]: ta.value };
    tabs.filter(t => hostOf(t.url) === host).forEach(nxApplyBoost);
  };
  ta.oninput = () => debounce('boost', live, 250);
  ta.onkeydown = e => { if (e.key === 'Tab') { e.preventDefault(); document.execCommand('insertText', false, '  '); } };
  $$('[data-i]', w).forEach(b => b.onclick = () => { ta.value = (ta.value.trim() ? ta.value.trim() + '\n\n' : '') + NX_BOOST_PRESETS[+b.dataset.i][1]; live(); });
  const close = save => {
    const b = { ...(s.boosts || {}) };
    if (save === 'del' || (save && !ta.value.trim())) delete b[host];
    else if (save) b[host] = ta.value;
    else if (before) b[host] = before; else delete b[host];
    s.boosts = b; saveSettings();
    tabs.filter(t => hostOf(t.url) === host).forEach(nxApplyBoost);
    if (save === 'del') toast('Boost removed'); else if (save) toast(`Boost saved for ${host}`, 'ok');
    w.classList.add('out'); setTimeout(() => w.remove(), dur(240));
  };
  $('[data-a=ok]', w).onclick = () => close(true);
  $('[data-a=x]', w).onclick = () => close(false);
  $('[data-a=del]', w).onclick = () => close('del');
  w.addEventListener('mousedown', e => { if (e.target === w) close(false); });
  w.addEventListener('keydown', e => { if (e.key === 'Escape') close(false); if (e.key === 's' && e.ctrlKey) { e.preventDefault(); close(true); } });
  setTimeout(() => ta.focus(), 40);
}

/* ------------------------------------------------------------ media hub + read aloud + boosts on page load */
const nxCreateView5 = createView;
createView = function (t, url) {
  nxCreateView5(t, url);
  const v = t.view;
  v.addEventListener('dom-ready', () => nxApplyBoost(t));
  v.addEventListener('media-started-playing', () => { t.hasMedia = true; nxMediaButton(); });
  v.addEventListener('media-paused', () => nxMediaButton());
  v.addEventListener('did-navigate', () => { t.hasMedia = false; nxMediaButton(); });
};
(() => {
  $('#btn-downloads').insertAdjacentHTML('beforebegin', `<button class="tb-btn icon-only" id="btn-media" title="Media playing"><i data-ic="music"></i><b class="eq"><i></i><i></i><i></i></b></button>`);
  hydrateIcons($('#toolbar'));
  $('#btn-media').onclick = () => openPop && openPop.anchor === $('#btn-media') ? closePop() : nxMediaHub();
})();
function nxMediaTabs() { return tabs.filter(t => t.hasMedia && t.view && t.ready && !t.closing); }
function nxMediaButton() {
  const b = $('#btn-media');
  if (!b) return;
  const list = nxMediaTabs();
  b.classList.toggle('show', list.length > 0);
  b.classList.toggle('playing', list.some(t => t.audible));
}
const NX_MEDIA_JS = {
  info: `(() => { const m = [...document.querySelectorAll('video, audio')].sort((a, b) => (b.duration || 0) - (a.duration || 0))[0]; const md = navigator.mediaSession && navigator.mediaSession.metadata; return m ? { paused: m.paused, t: m.currentTime, d: m.duration || 0, title: md && md.title || '', artist: md && md.artist || '', art: md && md.artwork && md.artwork.length ? md.artwork[md.artwork.length - 1].src : '' } : null; })()`,
  toggle: `(() => { const ms = [...document.querySelectorAll('video, audio')]; const playing = ms.filter(m => !m.paused); if (playing.length) playing.forEach(m => m.pause()); else { const m = ms.sort((a, b) => (b.duration || 0) - (a.duration || 0))[0]; m && m.play(); } })()`,
  next: `(() => { const b = document.querySelector('.ytp-next-button, [data-testid="control-button-skip-forward"], button[aria-label*="Next" i]'); if (b) b.click(); else { const m = document.querySelector('video, audio'); if (m) m.currentTime = Math.min(m.duration || 0, m.currentTime + 10); } })()`
};
async function nxMediaHub() {
  const list = nxMediaTabs();
  if (!list.length) return;
  const infos = await Promise.all(list.map(t => t.view.executeJavaScript(NX_MEDIA_JS.info, false).catch(() => null)));
  const fmt = s => isFinite(s) && s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '';
  const el = popover($('#btn-media'), `<div class="mh"><h4>${icon('music')}Now playing</h4>${list.map((t, i) => {
    const m = infos[i] || {};
    return `<div class="mh-row" data-i="${i}">${m.art ? `<img src="${esc(m.art)}" alt="">` : `<span class="mh-ic">${t.favicon ? `<img src="${esc(t.favicon)}" alt="">` : icon('music')}</span>`}
      <div class="mh-t"><b>${esc(m.title || t.title || hostOf(t.url))}</b><small>${esc(m.artist || hostOf(t.url))}${m.d ? ' · ' + fmt(m.t) + ' / ' + fmt(m.d) : ''}</small>${m.d ? `<i class="mh-bar"><i style="width:${Math.min(100, m.t / m.d * 100).toFixed(1)}%"></i></i>` : ''}</div>
      <button class="icon-btn" data-m="toggle" title="Play / pause">${icon(m.paused === false || t.audible ? 'pause' : 'play')}</button>
      <button class="icon-btn" data-m="next" title="Next / skip 10 s">${icon('next')}</button>
      <button class="icon-btn" data-m="mute" title="${t.muted ? 'Unmute' : 'Mute'}">${icon(t.muted ? 'mute' : 'volume')}</button>
      <button class="icon-btn" data-m="go" title="Go to tab">${icon('fwd')}</button></div>`;
  }).join('')}</div>`, { cls: 'mhpop' });
  fixImgFallbacks(el);
  $$('.mh-row', el).forEach(row => {
    const t = list[+row.dataset.i];
    $$('[data-m]', row).forEach(b => b.onclick = async () => {
      const a = b.dataset.m;
      if (a === 'go') { closePop(); activate(t); return; }
      if (a === 'mute') toggleMute(t);
      else await t.view.executeJavaScript(NX_MEDIA_JS[a], true).catch(() => { });
      setTimeout(() => { if (openPop && openPop.anchor === $('#btn-media')) nxMediaHub(); }, 250);
    });
  });
}

// read aloud — any page, the selection, or the reader view
const nxTTS = { on: false, parts: [], i: 0, rate: 1, paused: false };
async function nxReadAloud() {
  if (nxTTS.on) return nxTTSStop();
  const t = active;
  if (!t || t.internal || !t.ready) return toast('Open a page to read aloud');
  if (!('speechSynthesis' in window)) return toast('Text-to-speech isn’t available on this computer', 'err');
  const text = await t.view.executeJavaScript(`(() => { const s = String(getSelection() || '').trim(); if (s.length > 40) return s; const r = document.querySelector('#__nx_reader, .nx-reader, article, main, [role=main]') || document.body; return r.innerText; })()`, false).catch(() => '');
  const clean = String(text || '').replace(/\s+\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (clean.length < 20) return toast('Couldn’t find text to read here');
  nxTTS.parts = clean.slice(0, 60000).match(/[^.!?\n]+[.!?]*\s*/g).map(x => x.trim()).filter(x => x.length > 1);
  nxTTS.i = 0; nxTTS.on = true; nxTTS.paused = false; nxTTS.tab = t;
  nxTTSBar(); nxTTSSpeak();
}
function nxTTSSpeak() {
  speechSynthesis.cancel();
  if (!nxTTS.on) return;
  if (nxTTS.i >= nxTTS.parts.length) return nxTTSStop();
  const u = new SpeechSynthesisUtterance(nxTTS.parts[nxTTS.i]);
  u.rate = nxTTS.rate;
  const voice = speechSynthesis.getVoices().find(v => v.lang && navigator.language && v.lang.startsWith(navigator.language.split('-')[0]) && /natural|neural|online/i.test(v.name));
  if (voice) u.voice = voice;
  u.onend = () => { if (!nxTTS.on || nxTTS.paused) return; nxTTS.i++; nxTTSBar(); nxTTSSpeak(); };
  speechSynthesis.speak(u);
}
function nxTTSStop() { nxTTS.on = false; speechSynthesis.cancel(); const b = $('#tts-bar'); if (b) { b.classList.add('out'); setTimeout(() => b.remove(), dur(260)); } }
function nxTTSBar() {
  let b = $('#tts-bar');
  if (!b) {
    b = document.createElement('div');
    b.id = 'tts-bar';
    b.innerHTML = `<span class="tts-ic">${icon('speak')}</span><div class="tts-t"><b>Reading aloud</b><i class="tts-prog"><i></i></i></div>
      <button class="icon-btn" data-t="prev" title="Back a sentence">${icon('back')}</button><button class="icon-btn" data-t="pp" title="Pause">${icon('pause')}</button><button class="icon-btn" data-t="next" title="Skip a sentence">${icon('fwd')}</button>
      <button class="btn sm" data-t="rate">1×</button><button class="icon-btn" data-t="stop" title="Stop">${icon('x')}</button>`;
    $('#content').appendChild(b);
    $('[data-t=pp]', b).onclick = () => {
      nxTTS.paused = !nxTTS.paused;
      if (nxTTS.paused) speechSynthesis.cancel(); else nxTTSSpeak();
      $('[data-t=pp]', b).innerHTML = icon(nxTTS.paused ? 'play' : 'pause');
    };
    $('[data-t=prev]', b).onclick = () => { nxTTS.i = Math.max(0, nxTTS.i - 1); nxTTS.paused = false; nxTTSBar(); nxTTSSpeak(); };
    $('[data-t=next]', b).onclick = () => { nxTTS.i++; nxTTS.paused = false; nxTTSBar(); nxTTSSpeak(); };
    $('[data-t=rate]', b).onclick = e => { const r = [1, 1.25, 1.5, 2, .75]; nxTTS.rate = r[(r.indexOf(nxTTS.rate) + 1) % r.length]; e.target.textContent = nxTTS.rate + '×'; if (!nxTTS.paused) nxTTSSpeak(); };
    $('[data-t=stop]', b).onclick = nxTTSStop;
  }
  $('.tts-prog i', b).style.width = (nxTTS.i / Math.max(1, nxTTS.parts.length) * 100).toFixed(1) + '%';
}

/* ------------------------------------------------------------ task manager (Shift+Esc) */
function nxTaskManager() {
  $$('.tm-wrap').forEach(x => x.remove());
  const w = document.createElement('div');
  w.className = 'modal-wrap tm-wrap';
  w.innerHTML = `<div class="modal tm"><div class="tm-head"><h3><button type="button" class="tm-egg dev-egg-trigger" title="Task manager" aria-label="Show the task manager easter egg">${icon('cpu')}</button>Task manager</h3><span class="grow"></span><small id="tm-total"></small><button class="icon-btn" data-x title="Close (Esc)">${icon('x')}</button></div>
    <div class="tm-cols"><span>Task</span><span>Memory</span><span>CPU</span><span></span></div><div class="tm-list"></div>
    <p class="d">Sleeping tabs release their web pages and reload when selected. Tabs sharing a process show the same memory and CPU figures. The total counts each process once.</p></div>`;
  hydrateIcons(w);
  document.body.appendChild(w);
  nxBindDevEgg($('.tm-egg', w), 'assets/dev/tasks-cutout.png', 'Cat illustration');
  let timer = null;
  const close = () => { clearInterval(timer); w.classList.add('out'); setTimeout(() => w.remove(), dur(240)); };
  $('[data-x]', w).onclick = close;
  w.addEventListener('mousedown', e => { if (e.target === w) close(); });
  w.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  w.tabIndex = -1; setTimeout(() => w.focus(), 30);
  const mb = k => k >= 1024 * 1024 ? (k / 1048576).toFixed(1) + ' GB' : Math.round(k / 1024) + ' MB';
  let sampling = false;
  const refresh = async () => {
    if (!w.isConnected) return clearInterval(timer);
    if (sampling || document.hidden || w.classList.contains('out')) return;
    const live = tabs.filter(t => t.view && t.ready && !t.internal);
    const ids = live.map(t => { try { return t.view.getWebContentsId(); } catch { return 0; } });
    sampling = true;
    const m = await api.metrics(ids).catch(() => null).finally(() => { sampling = false; });
    if (!m || !w.isConnected || document.hidden || w.classList.contains('out')) return;
    const byPid = new Map(m.procs.map(p => [p.pid, p]));
    const used = new Set();
    const rows = [];
    live.forEach((t, k) => {
      const pid = m.tabs[ids[k]], p = byPid.get(pid);
      if (p) used.add(pid);
      rows.push({ t, name: t.title || hostOf(t.url), mem: p ? p.mem : 0, cpu: p ? p.cpu : 0, kind: 'tab' });
    });
    tabs.filter(t => t.sleeping).forEach(t => rows.push({ t, name: t.title || hostOf(t.url), mem: 0, cpu: 0, kind: 'sleep' }));
    const browser = m.procs.filter(p => !used.has(p.pid));
    const bm = browser.reduce((a, p) => a + p.mem, 0), bc = browser.reduce((a, p) => a + p.cpu, 0);
    rows.sort((a, b) => b.mem - a.mem);
    const total = m.procs.reduce((a, p) => a + p.mem, 0);
    $('#tm-total', w).textContent = `${mb(total)} in use · ${m.procs.length} processes`;
    const max = Math.max(1, ...rows.map(r => r.mem), bm);
    $('.tm-list', w).innerHTML = `<div class="tm-row sys"><span class="tm-n">${icon('settings')}<b>Nexio (browser, GPU & helpers)</b></span><span class="tm-m">${mb(bm)}<i style="width:${(bm / max * 100).toFixed(0)}%"></i></span><span class="tm-c">${bc.toFixed(1)}%</span><span></span></div>` +
      rows.map((r, i) => `<div class="tm-row k-${r.kind}" data-i="${i}"><span class="tm-n">${r.t.favicon ? `<img src="${esc(r.t.favicon)}" alt="">` : icon('globe')}<b>${esc(r.name)}</b>${r.kind === 'sleep' ? '<em>sleeping</em>' : ''}${r.t === active ? '<em>open</em>' : ''}</span><span class="tm-m">${r.kind === 'sleep' ? '—' : mb(r.mem)}<i style="width:${(r.mem / max * 100).toFixed(0)}%"></i></span><span class="tm-c">${r.kind === 'sleep' ? '—' : r.cpu.toFixed(1) + '%'}</span>
        <span class="tm-a">${canSleepTab(r.t) ? `<button class="btn sm" data-a="sleep">${icon('moon')}Sleep</button>` : ''}${r.kind === 'tab' ? `<button class="btn sm danger" data-a="end">End</button>` : ''}</span></div>`).join('');
    fixImgFallbacks(w);
    $$('.tm-row[data-i]', w).forEach(row => {
      const r = rows[+row.dataset.i];
      const sl = $('[data-a=sleep]', row); if (sl) sl.onclick = () => { sleepTab(r.t); refresh(); };
      const en = $('[data-a=end]', row); if (en) en.onclick = () => { try { api.killTab(r.t.view.getWebContentsId()); } catch { } setTimeout(refresh, 400); };
      row.ondblclick = () => { close(); activate(r.t); };
    });
  };
  refresh();
  timer = setInterval(refresh, 1500);
}

/* ------------------------------------------------------------ memory saver: keep at most N tabs awake */
const isAwakePage = t => t.view && !t.internal && !t.sleeping && !t.closing;
function nxMemorySaver() {
  const n = +S.settings.memorySaver;
  if (!n) return;
  const awake = tabs.filter(isAwakePage);
  if (awake.length <= n) return;
  awake.filter(canAutoSleepTab)
    .sort((a, b) => a.lastActive - b.lastActive)
    .slice(0, awake.length - n)
    .forEach(sleepTab);
}
setInterval(nxMemorySaver, 20000);

// When the computer itself is short on RAM, put the least recently used background tab to sleep,
// one every 15 s until there's room again. Works the same on Windows and Linux (see lib/system-memory.js).
let nxPressureBusy = false;
async function nxSleepUnderPressure() {
  if (!S.settings || S.settings.sleepWhenLowMemory === false || nxPressureBusy || !api.systemMemory) return;
  if (!tabs.some(canAutoSleepTab)) return;
  nxPressureBusy = true;
  try {
    const m = await api.systemMemory();
    if (!m || !m.low) return;
    let t = null;
    for (const candidate of tabs) {
      if ((!t || candidate.lastActive < t.lastActive) && canAutoSleepTab(candidate)) t = candidate;
    }
    if (t) {
      sleepTab(t);
      console.log(`memory: ${m.availableMB} MB of ${m.totalMB} MB free, put "${hostOf(t.url)}" to sleep`);
    }
  } catch { } finally { nxPressureBusy = false; }
}
setInterval(nxSleepUnderPressure, 15000);

/* ------------------------------------------------------------ tab search (Ctrl+Shift+A) */
function nxTabSearch() {
  closePop();
  const w = document.createElement('div');
  w.className = 'modal-wrap ts-wrap';
  w.innerHTML = `<div class="modal ts"><div class="ts-q">${icon('search')}<input id="ts-q" placeholder="Search ${tabs.length} open tabs and recently closed" spellcheck="false"></div><div class="ts-list"></div></div>`;
  hydrateIcons(w);
  document.body.appendChild(w);
  const q = $('#ts-q', w);
  let items = [], sel = 0;
  const close = () => { w.classList.add('out'); setTimeout(() => w.remove(), dur(200)); };
  const draw = () => {
    const s = q.value.trim().toLowerCase();
    const open = tabs.map(t => ({ kind: 'tab', t, title: t.title || 'New Tab', url: t.internal ? 'emi://' + t.internal : t.url, fav: t.favicon }));
    const closed = [...S.closed].reverse().slice(0, 10).map(c => ({ kind: 'closed', title: (S.history.find(h => h.url === c.url) || {}).title || hostOf(c.url) || c.url, url: c.url, c }));
    items = [...open, ...closed].filter(x => !s || (x.title + ' ' + x.url).toLowerCase().includes(s));
    sel = Math.min(sel, Math.max(0, items.length - 1));
    $('.ts-list', w).innerHTML = items.length ? items.map((x, i) => `<div class="ts-row ${i === sel ? 'sel' : ''} k-${x.kind}" data-i="${i}">${x.fav ? `<img src="${esc(x.fav)}" alt="">` : icon(x.kind === 'closed' ? 'history' : 'globe')}<span class="ts-t"><b>${esc(x.title)}</b><small>${esc(nxPretty(x.url || ''))}</small></span>${x.kind === 'closed' ? '<em>closed</em>' : x.t === active ? '<em>current</em>' : x.t.group ? `<i class="ts-g" style="--g:${NX_GCOLORS[(nxGroupOf(x.t) || {}).color] || '#888'}"></i>` : ''}${x.kind === 'tab' ? `<button class="icon-btn" data-x="${i}" title="Close tab">${icon('x')}</button>` : ''}</div>`).join('') : '<div class="ts-none">No tabs match</div>';
    fixImgFallbacks(w);
    $$('.ts-row', w).forEach(r => r.onclick = e => { if (e.target.closest('[data-x]')) return; sel = +r.dataset.i; go(); });
    $$('[data-x]', w).forEach(b => b.onclick = e => { e.stopPropagation(); closeTab(items[+b.dataset.x].t); setTimeout(draw, dur(300)); });
    const s2 = $('.ts-row.sel', w); s2 && s2.scrollIntoView({ block: 'nearest' });
  };
  const go = () => {
    const x = items[sel];
    if (!x) return;
    close();
    if (x.kind === 'tab') activate(x.t);
    else { S.closed.splice(S.closed.indexOf(x.c), 1); createTab(x.url, { index: x.c.index }); }
  };
  q.oninput = () => { sel = 0; draw(); };
  q.onkeydown = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); go(); }
    else if (e.key === 'Escape') close();
  };
  w.addEventListener('mousedown', e => { if (e.target === w) close(); });
  draw();
  setTimeout(() => q.focus(), 30);
}

/* ------------------------------------------------------------ new tab weather */
const nxWeather = { key: '', at: 0, data: null, pending: new Map() };
function nxWeatherCondition(code, day) {
  if (code === 0) return ['Clear', day ? 'sun' : 'moon'];
  if (code === 1 || code === 2) return ['Partly cloudy', 'cloud'];
  if (code === 3) return ['Cloudy', 'cloud'];
  if (code === 45 || code === 48) return ['Fog', 'cloud'];
  if (code >= 51 && code <= 57) return ['Drizzle', 'cloud'];
  if (code >= 61 && code <= 67) return ['Rain', 'cloud'];
  if (code >= 80 && code <= 82) return ['Rain showers', 'cloud'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['Snow', 'cloud'];
  if (code >= 95 && code <= 99) return ['Thunderstorm', 'bolt'];
  return ['Conditions unavailable', 'cloud'];
}
async function nxWeatherJson(url) {
  const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Weather request failed');
  return response.json();
}
async function nxGetWeather() {
  const city = (S.settings.weatherCity || '').trim(), unit = S.settings.weatherUnit === 'f' ? 'fahrenheit' : 'celsius';
  if (!city) return null;
  const key = city.toLowerCase() + '|' + unit;
  if (nxWeather.key === key && nxWeather.data && Date.now() - nxWeather.at < 20 * 60000) return nxWeather.data;
  if (nxWeather.pending.has(key)) return nxWeather.pending.get(key);
  const pending = (async () => {
    const g = await nxWeatherJson('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(city));
    const p = g?.results?.[0];
    if (!p) return { error: `Couldn’t find “${city}”` };
    if (![p.latitude, p.longitude].every(Number.isFinite)) throw new Error('Invalid weather location');
    const f = await nxWeatherJson(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1&temperature_unit=${unit}`);
    const temp = f?.current?.temperature_2m, high = f?.daily?.temperature_2m_max?.[0], low = f?.daily?.temperature_2m_min?.[0];
    if (!Number.isFinite(temp)) throw new Error('Invalid forecast');
    const d = { place: p.name, temp: Math.round(temp), code: f.current.weather_code, day: f.current.is_day,
      hi: Number.isFinite(high) ? Math.round(high) : null, lo: Number.isFinite(low) ? Math.round(low) : null,
      unit: unit === 'fahrenheit' ? '°F' : '°C' };
    Object.assign(nxWeather, { key, at: Date.now(), data: d });
    return d;
  })().catch(() => ({ error: 'Weather is unavailable' })).finally(() => nxWeather.pending.delete(key));
  nxWeather.pending.set(key, pending);
  return pending;
}
const nxRenderNewTab5 = renderNewTab;
renderNewTab = function (el) {
  nxRenderNewTab5(el);
  const box = $('#nt-weather', el);
  if (!box) return;
  const draw = (ic, title, detail, range = '', forecast = false) => {
    box.classList.toggle('has-forecast', forecast);
    box.innerHTML = `<span class="nt-widget-icon" aria-hidden="true">${icon(ic)}</span><span class="nt-widget-copy" aria-live="polite">
      <b>${esc(title)}</b><small>${esc(detail)}</small>${range ? `<small>${esc(range)}</small>` : ''}</span>`;
  };
  let version = 0;
  const refresh = async () => {
    const request = ++version;
    const city = (S.settings.weatherCity || '').trim();
    box.title = city ? 'Change weather city' : 'Set weather city';
    if (!city) return draw('cloud', 'Weather', 'Set city');
    draw('cloud', 'Weather', `Loading ${city}…`);
    const d = await nxGetWeather();
    if (!box.isConnected || version !== request || !d) return;
    if (d.error) return draw('cloud', d.error, 'Change city or try again');
    const [label, ic] = nxWeatherCondition(d.code, d.day);
    const range = d.hi !== null && d.lo !== null ? `High ${d.hi}° · Low ${d.lo}°` : '';
    draw(ic, `${d.temp}${d.unit}`, `${d.place} · ${label}`, range, true);
  };
  box.onclick = async () => {
    const value = await modal('Weather city', [{ label: 'City', value: S.settings.weatherCity, placeholder: 'e.g. Berlin' }]);
    if (!box.isConnected) return;
    box.focus();
    if (!value) return;
    S.settings.weatherCity = value[0].slice(0, 100);
    saveSettings();
    void refresh();
  };
  void refresh();
};

/* ------------------------------------------------------------ settings, shortcuts, palette, menu */
const nxRenderSettings5 = renderSettings;
renderSettings = function (el) {
  nxRenderSettings5(el);
  const s = S.settings;
  const sw = (id, on) => `<label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><b></b></label>`;
  const opt = (title, desc, ctl) => `<div class="opt"><div class="ol"><b>${title}</b><small>${desc}</small></div><div class="oc">${ctl}</div></div>`;
  const lay = $('#sec-layout', el);
  if (lay) {
    lay.insertAdjacentHTML('beforeend', opt('Vertical tabs', 'Show your tabs in a list on the left side. Drag its edge to resize.', sw('nx-vt', s.verticalTabs)));
    $('#nx-vt', el).onchange = e => { s.verticalTabs = e.target.checked; saveSettings(); nxApplyVTabs(); };
  }
  const nt = $('#nt-widget-settings', el);
  if (nt) {
    nt.insertAdjacentHTML('beforeend', opt('Weather', 'Choose the city and temperature unit for new tabs. Forecasts are provided by Open-Meteo.', `<input class="inp" id="nx-wx" aria-label="Weather city" value="${esc(s.weatherCity || '')}" placeholder="e.g. Berlin" maxlength="100" spellcheck="false" style="width:150px"><select class="inp" id="nx-wxu" aria-label="Temperature unit" style="width:70px"><option value="c" ${s.weatherUnit !== 'f' ? 'selected' : ''}>°C</option><option value="f" ${s.weatherUnit === 'f' ? 'selected' : ''}>°F</option></select>`));
    $('#nx-wx', el).onchange = e => { s.weatherCity = e.target.value.trim(); saveSettings(); };
    $('#nx-wxu', el).onchange = e => { s.weatherUnit = e.target.value; saveSettings(); };
  }
  const pf = $('#sec-performance', el);
  if (pf) {
    pf.insertAdjacentHTML('beforeend', opt('Memory saver', 'Set a target for awake tabs. At the limit, new background tabs wait until selected. Inactive tabs can sleep to free memory.', `<select class="inp" id="nx-ms" aria-label="Target number of awake tabs">${[[0, 'Off'], [4, '4 tabs'], [6, '6 tabs'], [8, '8 tabs'], [12, '12 tabs'], [20, '20 tabs']].map(([v, l]) => `<option value="${v}" ${+s.memorySaver === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`) +
      opt('Sleep tabs when memory is low', 'If your computer starts running out of RAM, the tabs you used least recently go to sleep first.', `<label class="switch"><input type="checkbox" id="nx-lowmem" ${s.sleepWhenLowMemory !== false ? 'checked' : ''}><b></b></label>`) +
      opt('Always keep sites awake', 'Enter domains separated by commas. Subdomains and pinned tabs stay awake during automatic sleeping.', `<input class="inp" id="nx-keep-awake" aria-label="Always keep sites awake" spellcheck="false" placeholder="example.com" value="${esc(Array.isArray(s.keepAwakeHosts) ? s.keepAwakeHosts.join(', ') : '')}">`) +
      opt('Task manager', 'See memory and CPU use by browser process (Shift+Esc).', `<button class="btn sm" id="nx-tm">${icon('cpu')}Open</button>`));
    hydrateIcons(pf);
    $('#nx-ms', el).onchange = e => { s.memorySaver = +e.target.value; saveSettings(); nxMemorySaver(); };
    $('#nx-tm', el).onclick = nxTaskManager;
    $('#nx-lowmem', el).onchange = e => { s.sleepWhenLowMemory = e.target.checked; saveSettings(); };
    $('#nx-keep-awake', el).onchange = e => {
      const input = e.target;
      const domains = input.value.trim().split(/[,\s]+/).filter(Boolean);
      s.keepAwakeHosts = [...new Set(domains.map(domain =>
        hostOf(/^https?:\/\//i.test(domain) ? domain : 'https://' + domain).replace(/\.$/, '')
      ).filter(Boolean))];
      input.value = s.keepAwakeHosts.join(', ');
      saveSettings();
    };
  }
  const css = $('#sec-css', el);
  if (css) {
    const hosts = Object.keys(s.boosts || {});
    css.insertAdjacentHTML('beforeend', `<div class="opt col"><div class="ol"><b>Boosts</b><small>Your own CSS for single sites. Click the lock in the address bar → “Boost this site” to make one.</small></div><div class="bst-list">${hosts.length ? hosts.map(h => `<span class="chip" data-h="${esc(h)}">${icon('bolt')}${esc(h)}</span>`).join('') : '<small class="muted">No Boosts yet</small>'}</div></div>`);
    hydrateIcons(css);
    $$('[data-h]', css).forEach(c => c.onclick = () => nxBoostEditor(c.dataset.h));
  }
};
SC['shift+escape'] = nxTaskManager;
SC['ctrl+shift+a'] = nxTabSearch;
SC['alt+r'] = nxReadAloud;
SC['ctrl+shift+g'] = () => { if (!active || active.incognito) return; if (active.group) nxUngroup(active); else nxNewGroup(active); };
// Escape is swallowed by the core handler before shortcuts run, so catch Shift+Esc first
document.addEventListener('keydown', e => { if (e.key === 'Escape' && e.shiftKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); e.stopImmediatePropagation(); nxTaskManager(); } }, true);

const nxPalette5 = paletteCommands;
paletteCommands = function () {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  const web = active && !active.internal && /^https?:/.test(active.url);
  return [...nxPalette5(),
    c('Task manager', 'cpu', 'Shift+Esc', nxTaskManager),
    c('Search tabs', 'search', 'Ctrl+Shift+A', nxTabSearch),
    c(S.settings.verticalTabs ? 'Horizontal tabs' : 'Vertical tabs', 'vtabs', '', () => { S.settings.verticalTabs = !S.settings.verticalTabs; saveSettings(); nxApplyVTabs(); }),
    c(active && active.group ? 'Remove tab from group' : 'Add tab to a new group', 'group', 'Ctrl+Shift+G', SC['ctrl+shift+g']),
    c(nxTTS.on ? 'Stop reading aloud' : 'Read page aloud', 'speak', 'Alt+R', nxReadAloud),
    ...(web ? [c('Boost this site (custom CSS)', 'bolt', '', () => nxBoostEditor(hostOf(active.url))), c('Site info & permissions', 'lock', '', nxSiteInfo)] : []),
    ...(nxMediaTabs().length ? [c('Media controls', 'music', '', nxMediaHub)] : [])];
};
const nxMainMenu5 = mainMenu;
mainMenu = function () {
  nxMainMenu5();
  const m = openPop && openPop.el;
  const ref = m && [...$$('.mi', m)].find(b => /Workspaces/.test(b.textContent));
  if (!ref) return;
  const mk = (ic, label, k, run) => { const b = document.createElement('button'); b.className = 'mi'; b.innerHTML = `${icon(ic)}<span>${label}</span>${k ? `<span class="k">${k}</span>` : ''}`; b.onclick = () => { closePop(); setTimeout(run, 30); }; return b; };
  ref.after(mk('cpu', 'Task manager', 'Shift+Esc', nxTaskManager), mk('search', 'Search tabs', 'Ctrl+Shift+A', nxTabSearch), mk('speak', 'Read aloud', 'Alt+R', nxReadAloud));
};

/* ------------------------------------------------------------ boot */
(function nxBoot5() {
  const iv = setInterval(() => {
    if (!S.settings || !tabs.length) return;
    clearInterval(iv);
    nxApplyVTabs();
    nxRestoreGroups();
    nxMemorySaver();
  }, 60);
})();
