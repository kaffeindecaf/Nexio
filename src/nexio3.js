'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio 2.3 — live wallpapers, setup wizard, what's new,
   reader mode, share/QR, translate, notes, shortcut sheet, default browser
   ===================================================================== */

Object.assign(I, {
  book: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-5a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h6z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  translate: '<path d="M4 5h9M8.5 3v2M6 5c1 4 4 7 7 8M11 5c-1 4-4 7-7 8"/><path d="M13 21l4-9 4 9M14.5 18h5"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14v2"/>',
  note: '<path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5M8 12h8M8 16h6"/>',
  rocket2: '<path d="M12 15l-3-3c1.5-5 5-9 11-9 0 6-4 9.5-9 11zM9 12H5l2-4h4M12 15v4l4-2v-4"/>',
  crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>'
});
Object.assign(DEFAULT_SETTINGS, { liveWallpaper: 'auto', lastVersion: '', notes: '' });

/* ------------------------------------------------------------ live wallpapers on the new tab */
function nxLiveKind() {
  const s = S.settings;
  if (s.perfMode === 'extreme' || !dur(1)) return null;
  const k = s.liveWallpaper || 'auto';
  if (k === 'off') return null;
  if (k !== 'auto') return k;
  if (document.body.classList.contains('th-vice')) return 'synthwave';
  if (document.body.classList.contains('th-p5')) return null;
  return 'constellation';
}
const nxRenderNewTabBase = renderNewTab;
renderNewTab = function (el) {
  nxRenderNewTabBase(el);
  const kind = dur(1) ? nxLiveKind() : null;
  const nt = $('.nt', el);
  if (!kind || !nt || typeof FX !== 'object') return FX && FX.stopLive();
  const c = document.createElement('canvas');
  c.className = 'nt-live nt-live-' + kind;
  const center = $('.nt-center', nt);
  nt.insertBefore(c, center);
  FX.startLive(c, kind);
};

/* ------------------------------------------------------------ first-run setup wizard */
const nxImportDialogBase = importDialog;
importDialog = function (welcome) { return welcome ? nxOnboarding() : nxImportDialogBase(false); };

async function nxOnboarding() {
  if ($('#onb')) return;
  const sources = await api.importDetect().catch(() => []);
  const s = S.settings;
  const w = document.createElement('div');
  w.id = 'onb';
  const PICKS = ['xeno', 'vice', 'midnight', 'purple', 'p5', 'ocean', 'sunset', 'light'];
  const steps = [
    () => `<div class="onb-hero"><div class="onb-logo">${logoSvg()}</div><h1>Welcome to <span class="grad">Nexio</span></h1><p>Fast, private and endlessly customizable. Let’s make it yours — it takes 30 seconds.</p><button class="btn primary big" data-next>${icon('rocket2')}Let’s go</button></div>`,
    () => `<h2>${icon('palette')}Pick your look</h2><p class="onb-sub">You can change everything later — or code your own theme in Theme Studio.</p>
      <div class="onb-themes">${PICKS.map(k => `<button class="onb-theme ${s.theme === k ? 'on' : ''}" data-theme-pick="${k}"><span class="pv pv-${k}" style="background:${THEMES[k].bg}"><i style="background:${THEMES[k].accent}"></i><i style="background:${THEMES[k].panel2}"></i></span><b>${esc(THEMES[k].name)}</b></button>`).join('')}</div>
      <label class="onb-row"><span>${icon('sparkle')}Animated live wallpaper</span><span class="switch"><input type="checkbox" id="onb-live" ${s.liveWallpaper !== 'off' ? 'checked' : ''}><b></b></span></label>`,
    () => `<h2>${icon('import')}Bring your stuff</h2><p class="onb-sub">Copy bookmarks and history from the browser you used before.</p>
      <div class="onb-list">${sources.length ? sources.map((x, i) => `<label class="imp-src"><input type="radio" name="onbsrc" value="${i}" ${i === 0 ? 'checked' : ''}><span class="imp-mark">${BROWSER_MARK[x.id] || '?'}</span><span class="imp-name"><b>${esc(x.browser)}</b><small>${esc(x.profile)}</small></span><i class="imp-dot"></i></label>`).join('') : '<div class="imp-none">No other browsers found — no problem!</div>'}</div>
      <div class="onb-status" id="onb-imp"></div>
      ${sources.length ? `<button class="btn" id="onb-import">${icon('import')}Import now</button>` : ''}`,
    () => `<h2>${icon('crown')}Superpowers</h2><p class="onb-sub">Turn on what you like. All free, all private.</p>
      <div class="onb-powers">${[['adblock', 'shieldcheck', 'Ad & tracker blocker', 'Faster, cleaner pages'], ['yt', 'play', 'YouTube ad skipper', 'Skips video ads automatically'], ['passwordManager', 'key', 'Password manager', 'Encrypted, with autofill'], ['searchSuggest', 'search', 'Search suggestions', 'Ideas as you type'], ['sidebar', 'sidebar', 'Sidebar', 'Chat, music & notes on the side']]
        .map(([k, ic, t, d]) => `<label class="onb-power"><span class="pw-i">${icon(ic)}</span><span class="pw-t"><b>${t}</b><small>${d}</small></span><span class="switch"><input type="checkbox" data-power="${k}" ${k === 'yt' ? ((s.plugins || {})['yt-adskip'] !== false ? 'checked' : '') : (k === 'sidebar' ? (s.sidebar ? 'checked' : '') : (s[k] ? 'checked' : ''))}><b></b></span></label>`).join('')}</div>`,
    () => `<h2>${icon('globe')}Make Nexio your default</h2><p class="onb-sub">Links you click in other apps will open in Nexio.</p>
      <div class="onb-default"><div class="onb-logo small">${logoSvg()}</div><button class="btn primary big" id="onb-default">${icon('check')}Set as default browser</button><small>${navigator.platform.startsWith('Win') ? 'Windows opens its Default apps page — pick Nexio there.' : navigator.platform.startsWith('Mac') ? 'Choose Nexio under Default web browser in Desktop &amp; Dock.' : ''}</small></div>`,
    () => `<div class="onb-hero done"><div class="onb-check">${icon('check')}</div><h1>You’re all set!</h1><p>Tip: press <kbd class="k">Ctrl</kbd>+<kbd class="k">Shift</kbd>+<kbd class="k">P</kbd> for the command palette, or <kbd class="k">Ctrl</kbd>+<kbd class="k">/</kbd> to see every shortcut.</p><button class="btn primary big" data-finish>${icon('rocket2')}Start browsing</button></div>`
  ];
  let i = 0;
  w.innerHTML = `<canvas class="onb-bg"></canvas><div class="onb-card"><div class="onb-body"></div><div class="onb-foot"><div class="onb-dots">${steps.map((_, k) => `<i data-k="${k}"></i>`).join('')}</div><button class="btn" data-skip>Skip setup</button><button class="btn" data-back>Back</button><button class="btn primary" data-next>Next</button></div></div>`;
  document.body.appendChild(w);
  if (typeof FX === 'object' && S.settings.perfMode !== 'extreme') FX.startLive($('.onb-bg', w), 'aurora');
  const body = $('.onb-body', w);
  const finish = () => { s.onboarded = true; saveSettings(); w.classList.add('out'); setTimeout(() => { w.remove(); if (active && active.internal === 'newtab') renderInternal('newtab'); }, dur(450) + 50); };
  const show = dir => {
    body.classList.remove('in-l', 'in-r'); void body.offsetWidth;
    body.innerHTML = steps[i]();
    body.classList.add(dir < 0 ? 'in-l' : 'in-r');
    hydrateIcons(body);
    $$('.onb-dots i', w).forEach((d, k) => d.classList.toggle('on', k <= i));
    $('[data-back]', w).style.visibility = i > 0 && i < steps.length - 1 ? 'visible' : 'hidden';
    $('.onb-foot [data-next]', w).style.display = i === 0 || i === steps.length - 1 ? 'none' : '';
    $('[data-skip]', w).style.display = i === steps.length - 1 ? 'none' : '';
    bind();
    if (i === steps.length - 1) nxConfetti();
  };
  const bind = () => {
    $$('[data-next]', body).forEach(b => b.onclick = () => { i++; show(1); });
    const fin = $('[data-finish]', body); if (fin) fin.onclick = finish;
    $$('[data-theme-pick]', body).forEach(b => b.onclick = () => { applyTheme(b.dataset.themePick); $$('[data-theme-pick]', body).forEach(x => x.classList.toggle('on', x === b)); });
    const live = $('#onb-live', body); if (live) live.onchange = () => { s.liveWallpaper = live.checked ? 'auto' : 'off'; saveSettings(); };
    const imp = $('#onb-import', body);
    if (imp) imp.onclick = async () => {
      const src = sources[+(($('input[name=onbsrc]:checked', body) || {}).value)];
      if (!src) return;
      imp.disabled = true; $('#onb-imp', body).innerHTML = `<span class="spinner"></span>Importing from ${esc(src.browser)}…`;
      const r = await api.importRun(src.idx, { bookmarks: true, history: true });
      const { nb, nh } = mergeImport(r, src.browser);
      $('#onb-imp', body).innerHTML = `<span class="imp-ok">${icon('check')}</span>Imported ${nb} bookmarks and ${nh.toLocaleString()} history entries`;
      imp.remove();
    };
    $$('[data-power]', body).forEach(c => c.onchange = () => {
      const k = c.dataset.power;
      if (k === 'yt') s.plugins = { ...(s.plugins || {}), 'yt-adskip': c.checked };
      else if (k === 'sidebar') { s.sidebar = c.checked; nxRenderSidebar(); }
      else s[k] = c.checked;
      saveSettings();
    });
    const def = $('#onb-default', body); if (def) def.onclick = async () => { await api.makeDefault(); def.innerHTML = `${icon('check')}Done — pick Nexio in the window that opened`; };
  };
  $('[data-skip]', w).onclick = finish;
  $('[data-back]', w).onclick = () => { if (i > 0) { i--; show(-1); } };
  $('.onb-foot [data-next]', w).onclick = () => { if (i < steps.length - 1) { i++; show(1); } };
  show(1);
}
function nxConfetti() {
  if (+S.settings.animSpeed === 0 || S.settings.perfMode === 'extreme') return;
  const cols = ['#ff2e88', '#ffb03b', '#2ee6d6', '#a874ff', '#fff'];
  for (let k = 0; k < 90; k++) {
    const p = document.createElement('i');
    p.className = 'confetti';
    p.style.left = (innerWidth / 2) + 'px'; p.style.top = (innerHeight / 2) + 'px';
    p.style.background = cols[k % cols.length];
    document.body.appendChild(p);
    const a = Math.random() * Math.PI * 2, v = 160 + Math.random() * 380;
    p.animate([{ transform: 'translate(-50%,-50%) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * v}px, ${Math.sin(a) * v + 260}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }],
      { duration: 1400 + Math.random() * 900, easing: 'cubic-bezier(.15,.7,.3,1)' }).onfinish = () => p.remove();
  }
}

/* ------------------------------------------------------------ what's new */
function nxWhatsNew() {
  const w = document.createElement('div');
  w.className = 'modal-wrap wn-wrap';
  const items = [
    ['camera', 'Screenshot editor', 'Ctrl+Shift+S now opens an editor: crop, draw, arrows, boxes, text, a highlighter and blur to hide private info. Then copy or save.'],
    ['gesture', 'Mouse gestures', 'Hold right-click and draw: left = back, right = forward, down-right = close tab, up-down = reload.'],
    ['boost', 'Volume booster & auto PiP', 'Turn any tab up to 300 % from the media button, and let videos pop out into a mini player when you switch tabs.'],
    ['rocket', 'Instant startup', 'Tabs from last time now load only when you open them, so Nexio starts in a flash. Typing in the address bar also offers to switch to an open tab.'],
    ['palette', 'Every theme, reimagined', 'New palettes and a living new tab for each one: a city at night, a nebula, embers, code rain, the deep sea, desert dunes, cherry blossoms, a wireframe, pastel light and paper planes.'],
    ['code', 'A real code viewer', 'Ctrl+U now opens Nexio’s own source viewer: syntax colours, instant scrolling through huge files, search, pretty print, word wrap, clickable links and Save.'],
    ['glasses', 'Reading list', 'Click the glasses in the address bar to save a page for later. Unread pages show up under “Jump back in” on the new tab.'],
    ['keyhint', 'Link hints & unit converter', 'Alt+F puts a letter on every link so you can click with the keyboard. Type “10 km in miles” in the address bar to convert units.'],
    ['sparkle', 'Smoother everything', 'Toasts that never pile up, sturdier menus, a full bug-hunt pass and lots of small fixes.']
  ];
  w.innerHTML = `<div class="modal wn"><div class="wn-head"><div class="onb-logo small">${logoSvg()}</div><div><h3>What’s new in Nexio ${esc(S.info.version || '')}</h3><small>Made by emilio p (and kaffein)</small></div></div>
    <div class="wn-list">${items.map(([ic, t, d], k) => `<div class="wn-item" style="animation-delay:${dur(80 + k * 60)}ms"><span>${icon(ic)}</span><div><b>${t}</b><small>${d}</small></div></div>`).join('')}</div>
    <div class="row"><button class="btn primary" data-x>${icon('check')}Awesome</button></div></div>`;
  hydrateIcons(w);
  document.body.appendChild(w);
  const close = () => { w.classList.add('out'); setTimeout(() => w.remove(), dur(240)); };
  $('[data-x]', w).onclick = close;
  w.addEventListener('mousedown', e => { if (e.target === w) close(); });
}

/* ------------------------------------------------------------ reader mode, share, translate */
async function nxReader() {
  const t = active;
  if (!t || t.internal || !t.ready) return toast('Open an article first');
  const r = await api.reader(t.view.getWebContentsId());
  if (r === 'none') toast('Couldn’t find an article on this page');
  $('#btn-reader').classList.toggle('on', r === 'on');
}
function nxTranslate() {
  const t = active;
  if (t?.google || t?.incognito) return toast('Page translation is unavailable in this session');
  if (!t || t.internal || !/^https?:/.test(t.url)) return toast('Open a web page first');
  const lang = (navigator.language || 'en').split('-')[0];
  createTab(`https://translate.google.com/translate?sl=auto&tl=${lang}&u=${encodeURIComponent(t.url)}`, { afterActive: true });
}
async function nxShare() {
  const t = active;
  if (!t || t.internal) return;
  const qr = await api.qr(t.url).catch(() => null);
  const el = popover($('#btn-share'), `<div class="share"><div class="share-qr">${qr ? `<img src="${qr}" alt="QR code">` : ''}<span class="scan"></span></div>
    <b>Scan to open on your phone</b><div class="share-url">${esc(nxPretty(t.url))}</div>
    <div class="share-acts"><button class="btn sm" data-s="copy">${icon('copy')}Copy link</button><button class="btn sm" data-s="mail">${icon('mail')}Email</button><button class="btn sm" data-s="tr">${icon('translate')}Translate</button></div></div>`, { cls: 'sharepop' });
  $$('[data-s]', el).forEach(b => b.onclick = () => {
    closePop();
    if (b.dataset.s === 'copy') { navigator.clipboard.writeText(t.url); toast('Link copied', 'ok'); }
    if (b.dataset.s === 'mail') api.openExternal('mailto:?subject=' + encodeURIComponent(t.title || '') + '&body=' + encodeURIComponent(t.url)).then(ok => { if (!ok) toast('Could not open your email app', 'err'); }).catch(() => {});
    if (b.dataset.s === 'tr') nxTranslate();
  });
}
(() => {
  const star = $('#btn-star');
  star.insertAdjacentHTML('beforebegin', `<button id="btn-reader" class="omni-btn" title="Reader mode (F7)">${icon('book')}</button><button id="btn-share" class="omni-btn" title="Share · QR code">${icon('share')}</button>`);
  $('#btn-reader').onclick = nxReader;
  $('#btn-share').onclick = () => openPop && openPop.anchor === $('#btn-share') ? closePop() : nxShare();
})();
const nxUpdateOmni3 = updateOmni;
updateOmni = function () {
  nxUpdateOmni3();
  const web = !!(active && !active.internal && /^https?:/.test(active.url));
  $('#btn-reader').style.display = web ? '' : 'none';
  $('#btn-share').style.display = web ? '' : 'none';
};
SC['f7'] = nxReader;

/* ------------------------------------------------------------ keyboard shortcut sheet (Ctrl + /) */
function nxShortcutSheet() {
  if ($('#kb-sheet')) return $('#kb-sheet').remove();
  const groups = [
    ['Tabs', [['Ctrl+T', 'New tab'], ['Ctrl+Shift+N', 'Incognito tab'], ['Ctrl+W', 'Close tab'], ['Ctrl+Shift+T', 'Reopen closed tab'], ['Ctrl+Tab', 'Next tab'], ['Ctrl+1…9', 'Jump to tab']]],
    ['Navigation', [['Ctrl+L', 'Address bar'], ['Alt+←/→', 'Back / forward'], ['Ctrl+R', 'Reload'], ['Alt+Home', 'Home'], ['Ctrl+F', 'Find in page'], ['F7', 'Reader mode']]],
    ['Power', [['Ctrl+Shift+P', 'Command palette'], ['Ctrl+Shift+S', 'Screenshot'], ['Ctrl+Shift+X', 'Picture-in-picture'], ['Ctrl+Shift+E', 'Sidebar'], ['Ctrl+Alt+A', 'AI chat'], ['F9', 'Zen mode'], ['F11', 'Full screen']]],
    ['Pages', [['Ctrl+D', 'Bookmark'], ['Ctrl+Shift+O', 'Bookmark library'], ['Ctrl+H', 'History'], ['Ctrl+J', 'Downloads'], ['Ctrl+,', 'Settings'], ['Ctrl + wheel', 'Zoom'], ['F12', 'DevTools'], ['Ctrl+Shift+M', 'Responsive viewport']]]
  ];
  const w = document.createElement('div');
  w.id = 'kb-sheet';
  w.innerHTML = `<div class="kb"><h3><button type="button" class="dev-egg-icon dev-egg-trigger" aria-label="Keyboard shortcuts illustration">${icon('keyboard')}</button>Keyboard shortcuts<span>Press Ctrl + / or Esc to close</span></h3><div class="kb-grid">${groups.map(([g, l], gi) => `<div class="kb-col" style="animation-delay:${dur(gi * 60)}ms"><b>${g}</b>${l.map(([k, d]) => `<div class="kb-row"><span>${d}</span><span>${k.split('+').map(x => `<kbd class="k">${esc(x)}</kbd>`).join('')}</span></div>`).join('')}</div>`).join('')}</div></div>`;
  nxBindDevEgg($('.dev-egg-icon', w), 'assets/slop/deadpan.png', 'slop, a white cartoon cat');
  hydrateIcons(w);
  document.body.appendChild(w);
  w.addEventListener('mousedown', e => { if (e.target === w) w.remove(); });
}
SC['ctrl+/'] = nxShortcutSheet;
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#kb-sheet') && !$('.dev-egg[open]')) $('#kb-sheet').remove(); }, true);

/* ------------------------------------------------------------ quick notes in the sidebar */
const nxRenderSidebarBase = nxRenderSidebar;
nxRenderSidebar = function () {
  nxRenderSidebarBase();
  const rail = $('#sb-rail');
  if (!S.settings.sidebar || !rail.firstChild) return;
  const sep = $('.sbr-sep', rail);
  sep.insertAdjacentHTML('afterend', `<button class="sbr-btn" data-act="notes" title="Quick notes">${icon('note')}</button>`);
  $('[data-act=notes]', rail).onclick = nxNotes;
};
function nxNotes() {
  if (document.body.classList.contains('sb-open') && $('#sb-panel-title').textContent === 'Notes') return nxClosePanel();
  nxClosePanel();
  nxPanel = -2;
  $('#sb-panel-title').textContent = 'Notes';
  let n = $('#sb-notes');
  if (!n) {
    n = document.createElement('div');
    n.id = 'sb-notes';
    n.innerHTML = `<textarea aria-label="Quick notes" placeholder="Jot anything down — it saves as you type." spellcheck="true"></textarea>
      <div class="notes-foot"><label>Language <select class="note-language">${noteLanguageOptions()}</select></label>
      <span id="notes-count"></span><button class="btn sm" id="notes-copy">${icon('copy')}Copy</button></div>`;
    $('#sb-views').appendChild(n);
    hydrateIcons(n);
    const ta = $('textarea', n);
    const language = $('.note-language', n);
    language.value = Object.hasOwn(NOTE_LANGUAGES, S.settings.notesLanguage) ? S.settings.notesLanguage : 'plain';
    ta.value = S.settings.notes || '';
    const editor = bindNoteTextarea(ta, () => language.value);
    editor.refresh();
    language.onchange = () => {
      S.settings.notesLanguage = language.value;
      editor.refresh();
      saveSettings();
    };
    const count = () => { $('#notes-count', n).textContent = ta.value.trim() ? ta.value.trim().split(/\s+/).length + ' words' : 'Empty'; };
    count();
    ta.addEventListener('input', () => { S.settings.notes = ta.value; count(); debounce('notes', () => saveSettings(), 400); });
    $('#notes-copy', n).onclick = () => { navigator.clipboard.writeText(ta.value); toast('Notes copied'); };
  }
  $$('#sb-views webview').forEach(x => x.classList.remove('on'));
  n.classList.add('on');
  document.body.classList.add('sb-open');
  $$('#sb-rail .sbr-btn').forEach(b => b.classList.toggle('on', b.dataset.act === 'notes'));
  setTimeout(() => $('textarea', n).focus(), 50);
}
const nxOpenPanelBase = nxOpenPanel;
nxOpenPanel = function (i) { const n = $('#sb-notes'); if (n) n.classList.remove('on'); $$('#sb-rail [data-act=notes]').forEach(b => b.classList.remove('on')); nxOpenPanelBase(i); };

/* ------------------------------------------------------------ settings additions */
const nxRenderSettings3 = renderSettings;
renderSettings = function (el) {
  nxRenderSettings3(el);
  const s = S.settings;
  const bg = $('#sec-background p.d', el);
  if (bg) {
    const autoLabel = S.info.platform === 'linux' && s.perfMode !== 'silky' ? 'Auto (paused on Linux)' : 'Auto (matches theme)';
    bg.insertAdjacentHTML('afterend', `<div class="opt"><div class="ol"><b>Live wallpaper</b><small>An animated scene on the new tab page. “Auto” picks one that matches your theme.</small></div><div class="oc"><select class="inp" id="nx-live">${[['auto', autoLabel], ['synthwave', 'Synthwave night'], ['constellation', 'Constellation'], ['starfield', 'Warp starfield'], ['aurora', 'Aurora'], ['fireflies', 'Fireflies'], ['off', 'Off']].map(([v, l]) => `<option value="${v}" ${s.liveWallpaper === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>`);
    $('#nx-live', el).onchange = e => { s.liveWallpaper = e.target.value; saveSettings(); toast('Live wallpaper updated — open a new tab to see it'); };
  }
  const br = $('#sec-browsing', el);
  if (br) {
    br.insertAdjacentHTML('beforeend', `<div class="opt"><div class="ol"><b>Default browser</b><small id="nx-def-state">Checking…</small></div><div class="oc"><button class="btn sm" id="nx-def">${icon('globe')}Make Nexio default</button></div></div>
      <div class="opt"><div class="ol"><b>Search suggestions</b><small>Show ideas from your search engine while you type in the address bar</small></div><div class="oc"><label class="switch"><input type="checkbox" id="nx-sug" ${s.searchSuggest ? 'checked' : ''}><b></b></label></div></div>`);
    hydrateIcons(br);
    api.appDefault().then(d => { const st = $('#nx-def-state', el); if (st) st.textContent = d.isDefault ? 'Nexio is your default browser ✓' : 'Links from other apps open in another browser'; });
    $('#nx-def', el).onclick = async () => {
      if (await api.makeDefault() === false) toast('Register the Nexio desktop entry, then try again.', 'err');
    };
    $('#nx-sug', el).onchange = e => { s.searchSuggest = e.target.checked; saveSettings(); };
  }
  const about = $('#sec-about', el);
  if (about) {
    about.insertAdjacentHTML('beforeend', `<div class="btns"><button class="btn" id="nx-rerun">${icon('rocket2')}Run the setup wizard again</button><button class="btn" id="nx-wn">${icon('sparkle')}What’s new</button><button class="btn" id="nx-kb">${icon('keyboard')}Shortcuts</button></div>`);
    hydrateIcons(about);
    $('#nx-rerun', el).onclick = nxOnboarding;
    $('#nx-wn', el).onclick = nxWhatsNew;
    $('#nx-kb', el).onclick = nxShortcutSheet;
  }
};
const nxPalette3 = paletteCommands;
paletteCommands = function () {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  return [...nxPalette3(), c('Reader mode', 'book', 'F7', nxReader), c('Share page / QR code', 'qr', '', nxShare), c('Translate page', 'translate', '', nxTranslate),
    c('Quick notes', 'note', '', () => { if (!S.settings.sidebar) { S.settings.sidebar = true; saveSettings(); nxRenderSidebar(); } nxNotes(); }),
    c('Keyboard shortcuts', 'keyboard', 'Ctrl+/', nxShortcutSheet), c('Setup wizard', 'rocket2', '', nxOnboarding), c('What’s new', 'sparkle', '', nxWhatsNew),
    c('Make Nexio the default browser', 'globe', '', () => api.makeDefault()),
    ...['synthwave', 'constellation', 'starfield', 'aurora', 'fireflies'].map(k => c('Live wallpaper: ' + k, 'image', '', () => { S.settings.liveWallpaper = k; saveSettings(); if (active && active.internal === 'newtab') renderInternal('newtab'); else openPage('newtab'); }))];
};

/* ------------------------------------------------------------ boot: open links Nexio was launched with, what's new */
(function nxBoot3() {
  const iv = setInterval(() => {
    if (!S.settings || !tabs.length || !S.info) return;
    clearInterval(iv);
    if (!(S.win && S.win.secondary)) api.takeOpen().then(list => (list || []).forEach(u => createTab(u))).catch(() => { });
    const v = S.info.version || '';
    const s = S.settings;
    if (v && s.lastVersion !== v) {
      const upgraded = !!s.lastVersion || s.onboarded || S.history.length > 0 || S.downloads.length > 0;
      s.lastVersion = v; saveSettings();
      if (upgraded) setTimeout(nxWhatsNew, $('#splash') ? 3200 : 600);
    }
    if (active && active.internal === 'newtab') renderInternal('newtab');
  }, 50);
})();
