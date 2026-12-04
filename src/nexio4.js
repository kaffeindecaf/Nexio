'use strict';
// made by ur localfurry t ech dude
/* =====================================================================
   Nexio 2.4 — full screen, split view, peek, workspaces, calculator,
   paste chip, per-site zoom, gliding tab indicator, close poof, load sweep
   ===================================================================== */

Object.assign(I, {
  split: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  swap: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M12 12h2M16 12v5M8 16h2M12 16h2"/>',
  clip: '<rect x="7" y="4" width="10" height="4" rx="1"/><path d="M7 6H5v15h14V6h-2"/>'
});
Object.assign(DEFAULT_SETTINGS, { workspaces: [], siteZoom: {} });

/* ------------------------------------------------------------ full screen */
api.on('win-state', st => {
  const on = !!st.fullscreen;
  const was = document.body.classList.contains('win-fs');
  document.body.classList.toggle('win-fs', on);
  if (on && !was && !document.body.classList.contains('html-fs')) nxFsHint();
  if (!on) document.body.classList.remove('fs-reveal');
});
function nxFsHint() {
  let h = $('#fs-hint');
  if (!h) { h = document.createElement('div'); h.id = 'fs-hint'; document.body.appendChild(h); }
  h.innerHTML = `Press <kbd class="k">F11</kbd> or <kbd class="k">Esc</kbd> to exit full screen · move to the top to show the toolbar`;
  h.classList.remove('show'); void h.offsetWidth; h.classList.add('show');
  setTimeout(() => h.classList.remove('show'), 3200);
}
// in F11 full screen the browser UI hides; it slides back when the mouse touches the top edge
document.addEventListener('mousemove', e => {
  if (!document.body.classList.contains('win-fs') || document.body.classList.contains('html-fs')) return;
  const z = S.settings.uiScale / 100;
  if (e.clientY <= 3) document.body.classList.add('fs-reveal');
  else if (e.clientY > 150 * z && !document.activeElement.closest('#toolbar') && !openPop) document.body.classList.remove('fs-reveal');
}, { passive: true });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('win-fs') && !document.body.classList.contains('html-fs') && !openPop && !$('#palette')) api.win('fullscreen');
});

/* ------------------------------------------------------------ page views: fullscreen video, per-site zoom, load sweep, split focus */
const nxCreateViewBase = createView;
createView = function (t, url) {
  nxCreateViewBase(t, url);
  const v = t.view;
  let savedZoom = t.restoreHistory ? t.zoom : null;
  v.addEventListener('enter-html-full-screen', () => api.win('html-fs-on'));
  v.addEventListener('leave-html-full-screen', () => api.win('html-fs-off'));
  v.addEventListener('did-navigate', e => {
    if (savedZoom !== null && e.url === 'about:blank') return;
    const z = savedZoom ?? ((S.settings.siteZoom || {})[hostOf(e.url)] || 1);
    savedZoom = null;
    if (t.zoom !== z) { t.zoom = z; try { v.setZoomFactor(z); } catch { } if (t === active) updateStatus(); }
  });
  v.addEventListener('did-stop-loading', () => {
    if (t !== active || S.settings.perfMode === 'extreme') return;
    const o = $('#omnibox'); o.classList.remove('sweep'); void o.offsetWidth; o.classList.add('sweep');
  });
  v.addEventListener('focus', () => { if (nxSplit && (t === nxSplit.a || t === nxSplit.b) && t !== active) activate(t); });
};
const nxSetZoom4 = setZoom;
setZoom = function (z) {
  nxSetZoom4(z);
  const t = active;
  if (!t || t.internal || t.incognito || t.google) return;
  const h = hostOf(t.url);
  if (!h) return;
  const m = { ...(S.settings.siteZoom || {}) };
  if (Math.abs(t.zoom - 1) < .01) delete m[h]; else m[h] = t.zoom;
  S.settings.siteZoom = m;
  debounce('sitezoom', saveSettings, 500);
};

/* ------------------------------------------------------------ split view */
let nxSplit = null;
function nxSplitWith(other) {
  const a = active;
  if (!a || !other || a === other) return;
  if ($('#content').classList.contains('tab-canvas-mode')) return toast('Switch to normal view to use split view');
  if (a.internal || other.internal) return toast('Split view works with web pages');
  if (a.sleeping) wakeTab(a);
  if (other.sleeping) wakeTab(other);
  nxSplit = { a, b: other, ratio: .5 };
  nxLayoutSplit();
  saveSession();
  reportSiteGraphSplit();
  toast('Split view on — drag the divider to resize', 'ok');
}
function nxEndSplit() { nxSplit = null; nxLayoutSplit(); saveSession(); }
function nxLayoutSplit() {
  const sp = nxSplit, views = $('#views');
  $$('#views webview').forEach(v => v.classList.remove('split-l', 'split-r', 'split-focus'));
  const on = !!(sp && !$('#content').classList.contains('tab-canvas-mode') &&
    (active === sp.a || active === sp.b) && sp.a.view && sp.b.view && !sp.a.closing && !sp.b.closing);
  document.body.classList.toggle('split-on', on);
  syncViewportPreview();
  let div = $('#split-div');
  if (!on) { if (div) div.remove(); tabs.forEach(t => t.el.classList.remove('in-split')); return; }
  views.style.setProperty('--split', (sp.ratio * 100).toFixed(2) + '%');
  sp.a.view.classList.add('split-l'); sp.b.view.classList.add('split-r');
  active.view.classList.add('split-focus');
  tabs.forEach(t => t.el.classList.toggle('in-split', t === sp.a || t === sp.b));
  if (!div) {
    div = document.createElement('div');
    div.id = 'split-div';
    div.innerHTML = `<div class="split-tools"><button class="icon-btn" data-sa="swap" title="Swap sides">${icon('swap')}</button><button class="icon-btn" data-sa="close" title="Exit split view">${icon('x')}</button></div>`;
    views.appendChild(div);
    $('[data-sa=swap]', div).onclick = () => { if (nxSplit) { [nxSplit.a, nxSplit.b] = [nxSplit.b, nxSplit.a]; nxLayoutSplit(); saveSession(); } };
    $('[data-sa=close]', div).onclick = nxEndSplit;
    div.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      div.setPointerCapture(e.pointerId);
      document.body.classList.add('split-dragging');
      const r = views.getBoundingClientRect();
      const move = ev => { if (!nxSplit) return; nxSplit.ratio = Math.max(.2, Math.min(.8, (ev.clientX - r.left) / r.width)); views.style.setProperty('--split', (nxSplit.ratio * 100).toFixed(2) + '%'); };
      const up = () => { div.removeEventListener('pointermove', move); div.removeEventListener('pointerup', up); document.body.classList.remove('split-dragging'); saveSession(); };
      div.addEventListener('pointermove', move); div.addEventListener('pointerup', up);
    });
  }
}
const nxShowActive4 = showActive;
showActive = function () {
  nxShowActive4();
  nxLayoutSplit();
  requestAnimationFrame(nxMoveTabIndicator);
};
const nxCloseTab4 = closeTab;
closeTab = function (t, options) {
  if (nxSplit && (t === nxSplit.a || t === nxSplit.b)) nxSplit = null;
  nxCloseTab4(t, options);
  nxLayoutSplit();
  setTimeout(nxMoveTabIndicator, dur(280) + 30);
};

/* ------------------------------------------------------------ peek: preview a link without leaving the page */
function nxPeek(url, tab = active) {
  if (!/^https?:/.test(url || '')) return;
  $$('#peek').forEach(x => x.remove());
  const w = document.createElement('div');
  w.id = 'peek';
  w.innerHTML = `<div class="peek-card"><div class="peek-bar">${icon('eye')}<span class="peek-url">${esc(nxPretty(url))}</span><button class="btn sm" data-p="open">${icon('newtab')}Open in tab</button><button class="icon-btn" data-p="x" title="Close (Esc)">${icon('x')}</button></div>
    <webview class="peek-view" partition="${tab?.incognito ? 'emi-incognito' : tab?.google ? 'persist:emi-google' : 'persist:emi'}" src="${esc(url)}" webpreferences="contextIsolation=yes, sandbox=yes" allowpopups></webview></div>`;
  document.body.appendChild(w);
  const close = () => { w.classList.add('out'); setTimeout(() => w.remove(), dur(260) + 20); };
  $('[data-p=x]', w).onclick = close;
  $('[data-p=open]', w).onclick = () => { const v = $('.peek-view', w); let u = url; try { u = v.getURL() || url; } catch { } close(); createTab(u, { afterActive: true, incognito: tab?.incognito, google: tab?.google }); };
  w.addEventListener('mousedown', e => { if (e.target === w) close(); });
  const key = e => { if (e.key === 'Escape') { close(); removeEventListener('keydown', key, true); } };
  addEventListener('keydown', key, true);
}

/* ------------------------------------------------------------ workspaces: save & restore sets of tabs */
function nxEditWorkspace(pop, workspace, urls) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal ws-edit';
  dialog.setAttribute('aria-labelledby', 'ws-edit-title');
  dialog.innerHTML = `<form method="dialog">
    <h3 id="ws-edit-title">${workspace ? 'Edit workspace' : 'Save workspace'}</h3>
    <label>Name<input class="inp" name="name" maxlength="80" placeholder="Biology, history project…" required autofocus></label>
    <label>Reading-list topic<select class="inp" name="topic"></select></label>
    <div class="row"><button class="btn" type="button" data-cancel>Cancel</button><button class="btn primary" value="save">Save</button></div>
  </form>`;
  const form = $('form', dialog);
  const originalTopic = workspace?.topic || '';
  const topics = nxRLTopics(nxRL());
  if (originalTopic && !topics.includes(originalTopic)) topics.unshift(originalTopic);
  form.elements.name.value = workspace?.name || '';
  form.elements.topic.append(new Option('No topic', ''), ...topics.map(topic => new Option(topic, topic)));
  form.elements.topic.value = originalTopic;
  $('[data-cancel]', dialog).onclick = () => dialog.close();
  dialog.addEventListener('keydown', e => e.stopPropagation());
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (dialog.returnValue !== 'save' || !pop.isConnected) return;
    const list = S.settings.workspaces;
    if (workspace && !list.includes(workspace)) return toast('This workspace changed in another window. Open it again to edit.');
    const values = { name: form.elements.name.value.trim() || 'Workspace', topic: form.elements.topic.value };
    if (workspace) Object.assign(workspace, values);
    else list.push({ ...values, urls, time: Date.now() });
    saveSettings();
    nxWorkspaces();
  }, { once: true });
  pop.append(dialog);
  dialog.showModal();
}

function nxResumeWorkspace(workspace) {
  const urls = workspace.urls;
  const topic = workspace.topic;
  const sources = topic ? nxRL().filter(item => item.topic === topic && /^https?:\/\//i.test(item.url)) : [];
  const canDefer = url => /^(https?|file):/i.test(url);
  const el = popover($('#btn-menu'), `<div class="ws ws-resume">
    <button class="btn sm" type="button" data-w="back">${icon('back')}Workspaces</button>
    <h4>${esc(workspace.name)}</h4>
    <fieldset><legend>Tabs to load now</legend><p>Other saved tabs load when you select them.</p>
      <div class="ws-choices">${urls.map((url, i) => `<label class="ws-choice" title="${esc(url)}">
        <input type="checkbox" value="${i}" ${i === 0 || !canDefer(url) ? 'checked' : ''} ${!canDefer(url) ? 'disabled' : ''}>
        <span>${esc(url)}</span></label>`).join('')}</div>
    </fieldset>
    <button class="btn primary" type="button" data-w="open-tabs">Open workspace</button>
    ${topic ? `<section class="ws-sources">
      <h5>${esc(topic)} sources</h5>
      ${sources.length ? `<ul>${sources.map((item, i) => `<li><button class="ws-source" type="button" data-source="${i}" title="${esc(item.url)}">${esc(item.title || item.url)}</button>
        ${item.note ? `<p>${esc(item.note)}</p>` : ''}</li>`).join('')}</ul>` : '<p>No saved pages have this topic yet.</p>'}
      <div class="ws-actions"><button class="btn sm" type="button" data-w="reading">Open reading list</button>
      ${sources.length ? '<button class="btn sm" type="button" data-w="copy">Copy source links</button>' : ''}</div>
    </section>` : ''}
  </div>`, { cls: 'wspop ws-detail' });
  $('[data-w=back]', el).onclick = nxWorkspaces;
  $('[data-w=open-tabs]', el).onclick = () => {
    const selected = new Set($$('.ws-choice input:checked', el).map(input => +input.value));
    const first = selected.values().next().value;
    closePop();
    const open = new Map(tabs.filter(t => !t.internal && !t.incognito && !t.google && !t.closing).map(t => [t.url, t]));
    urls.forEach((url, i) => {
      const tab = open.get(url);
      if (tab) {
        if (i === first) activate(tab);
        else if (selected.has(i)) wakeTab(tab);
      } else {
        open.set(url, createTab(url, { background: i !== first, lazy: !selected.has(i), dupCheck: false }));
      }
    });
  };
  $$('[data-source]', el).forEach(button => button.onclick = () => {
    closePop();
    createTab(sources[+button.dataset.source].url);
  });
  const reading = $('[data-w=reading]', el);
  if (reading) reading.onclick = () => nxRLPopover(null, { topic });
  const copy = $('[data-w=copy]', el);
  if (copy) copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(sources.map(item => `${item.title || item.url}\n${item.url}`).join('\n\n'));
      toast('Source links copied', 'ok');
    } catch { toast('Could not copy the source links', 'err'); }
  };
  $('[data-w=back]', el).focus();
}

function nxWorkspaces() {
  if (S.win?.incognito || active?.incognito || active?.google) return toast('Open Workspaces from a regular tab');
  const s = S.settings;
  const list = s.workspaces || [];
  const el = popover($('#btn-menu'), `<div class="ws"><h4>${icon('layers')}Workspaces</h4>
    <div class="ws-list">${list.length ? list.map((w, i) => `<div class="ws-row" data-i="${i}"><span class="ws-t"><b>${esc(w.name)}</b><small>${w.urls.length} tabs${w.topic ? ' · ' + esc(w.topic) : ''}</small></span><button class="btn sm" data-w="open">Open</button><button class="icon-btn" data-w="edit" title="Edit workspace">${icon('edit')}</button><button class="icon-btn" data-w="bookmark" title="Save workspace to bookmarks" aria-label="Save ${esc(w.name)} to bookmarks">${icon('bookmark')}</button><button class="icon-btn" data-w="del" title="Delete workspace">${icon('trash')}</button></div>`).join('') : '<div class="ws-none">Save your open tabs as a workspace for a class or project.</div>'}</div>
    <button class="btn primary wide" id="ws-save">${icon('plus')}Save these ${tabs.filter(t => !t.internal && !t.incognito && !t.google).length} tabs</button></div>`, { cls: 'wspop' });
  $('#ws-save', el).onclick = () => {
    const urls = tabs.filter(t => !t.internal && !t.incognito && !t.google && t.url).map(t => t.url);
    if (!urls.length) return toast('Open some web pages first');
    nxEditWorkspace(el, null, urls);
  };
  $$('.ws-row', el).forEach(row => {
    const w = list[+row.dataset.i];
    $('[data-w=open]', row).onclick = () => nxResumeWorkspace(w);
    $('[data-w=edit]', row).onclick = () => nxEditWorkspace(el, w);
    $('[data-w=bookmark]', row).onclick = () => { closePop(); saveFolderFromTabs(w.urls.map(url => ({ url, title: hostOf(url) || url })), w.name || 'Workspace', false); };
    $('[data-w=del]', row).onclick = () => { s.workspaces = s.workspaces.filter(x => x !== w); saveSettings(); nxWorkspaces(); };
  });
}
SC['ctrl+shift+y'] = nxWorkspaces;

/* ------------------------------------------------------------ address bar: calculator + paste chip */
function nxCalc(expr) {
  const src = expr.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.');
  if (!/^[\d.+\-*/%^()]+$/.test(src) || !/[+\-*/%^]/.test(src.replace(/^-/, '')) || !/\d/.test(src)) return null;
  let i = 0;
  const peek = () => src[i], eat = c => { if (src[i] === c) { i++; return true; } return false; };
  const num = () => { const m = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(src.slice(i)); if (!m) throw 0; i += m[0].length; return parseFloat(m[0]); };
  const atom = () => { if (eat('-')) return -atom(); if (eat('+')) return atom(); if (eat('(')) { const v = add(); if (!eat(')')) throw 0; return v; } return num(); };
  const pow = () => { let v = atom(); if (eat('^')) v = Math.pow(v, pow()); return v; };
  const mul = () => { let v = pow(); for (;;) { if (eat('*')) v *= pow(); else if (eat('/')) v /= pow(); else if (eat('%')) v %= pow(); else return v; } };
  const add = () => { let v = mul(); for (;;) { if (eat('+')) v += mul(); else if (eat('-')) v -= mul(); else return v; } };
  try { const v = add(); if (i !== src.length || !isFinite(v)) return null; return +v.toPrecision(12); } catch { return null; }
}
const nxCalcItemHtml = (s, sel) => `<div class="sg calc ${sel ? 'sel' : ''}" data-i="1">${icon('calc')}<span class="t"><b>= ${esc(String(s.value))}</b></span><span class="u">Enter to copy</span></div>`;
$('#url').addEventListener('input', () => {
  const q = $('#url').value.trim();
  const v = nxCalc(q);
  if (v === null || !$('#suggest').classList.contains('show')) return;
  sugg = [sugg[0], { kind: 'calc', value: v, title: '= ' + v, url: '' }, ...sugg.slice(1).filter(x => x.kind !== 'calc')];
  suggSel = 1;
  const box = $('#suggest');
  const first = box.querySelector('.sg');
  if (first) first.classList.remove('sel');
  $$('.sg.calc', box).forEach(x => x.remove());
  if (first) first.insertAdjacentHTML('afterend', nxCalcItemHtml(sugg[1], true));
  $$('.sg', box).forEach((el, k) => { el.dataset.i = k; });
});
const nxPickSugBase = pickSuggestion;
pickSuggestion = function (i, newTab) {
  const s = sugg[i];
  if (s && s.kind === 'calc') { navigator.clipboard.writeText(String(s.value)); $('#suggest').classList.remove('show'); toast(`Copied ${s.value}`, 'ok'); return; }
  if (s && s.kind === 'paste') { $('#suggest').classList.remove('show'); $('#url').blur(); return navigate(active, s.url); }
  nxPickSugBase(i, newTab);
};
// Enter on a calculator result copies it instead of searching
$('#url').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !$('#suggest').classList.contains('show')) return;
  const s = sugg[suggSel];
  if (s && (s.kind === 'calc' || s.kind === 'paste')) { e.preventDefault(); e.stopImmediatePropagation(); pickSuggestion(suggSel); }
}, true);
// clicking the address bar offers to open a link you just copied
$('#url').addEventListener('focus', async () => {
  let t = '';
  try { t = (await navigator.clipboard.readText() || '').trim(); } catch { return; }
  if (!/^https?:\/\/\S+$/i.test(t) || t.length > 1000 || (active && t === active.url) || $('#url').value.trim() !== (active && !active.internal ? active.url : '')) return;
  sugg = [{ kind: 'paste', url: t, title: t }];
  suggSel = 0;
  const box = $('#suggest');
  box.innerHTML = `<div class="sg paste sel" data-i="0">${icon('clip')}<span class="t"><b>Go to copied link</b></span><span class="u">${esc(nxPretty(t))}</span></div>`;
  box.classList.add('show');
});

/* ------------------------------------------------------------ gliding active-tab indicator */
function nxMoveTabIndicator() {
  const strip = $('#tabs');
  let ind = $('#tab-ind');
  if (!ind) { ind = document.createElement('i'); ind.id = 'tab-ind'; strip.appendChild(ind); }
  const t = active;
  if (!t || !t.el.isConnected) { ind.style.opacity = '0'; return; }
  const pinned = t.el.classList.contains('pinned');
  ind.style.opacity = '1';
  ind.style.transform = `translateX(${t.el.offsetLeft + (pinned ? 8 : 12)}px)`;
  ind.style.width = Math.max(10, t.el.offsetWidth - (pinned ? 16 : 24)) + 'px';
  ind.style.top = (t.el.offsetTop + t.el.offsetHeight - 3) + 'px';
}
new ResizeObserver(() => nxMoveTabIndicator()).observe($('#tabs'));
const nxFlip4 = flipTabs;
flipTabs = function (fn) { nxFlip4(fn); setTimeout(nxMoveTabIndicator, dur(300)); };

/* ------------------------------------------------------------ close "poof" */

/* ------------------------------------------------------------ menus + palette + tab menu */
const nxTabMenu4 = tabMenu;
tabMenu = function (t, e) {
  nxTabMenu4(t, e);
  const m = openPop && openPop.el;
  if (!m) return;
  const others = tabs.filter(x => x !== t && !x.internal && x.url);
  const mk = (ic, label, run) => { const b = document.createElement('button'); b.className = 'mi'; b.innerHTML = `${icon(ic)}<span>${esc(label)}</span>`; b.onclick = () => { closePop(); run(); }; return b; };
  const first = $('.mi', m);
  if (nxSplit && (t === nxSplit.a || t === nxSplit.b)) first.before(mk('split', 'Exit split view', nxEndSplit));
  else if (!t.internal && others.length) first.before(mk('split', 'Split view with…', () => {
    activate(t);
    showMenu(null, others.map(o => ({ icon: 'globe', label: o.title || hostOf(o.url), run: () => nxSplitWith(o) })), { at: { x: e.clientX, y: e.clientY } });
  }));
};
const nxMainMenu4 = mainMenu;
mainMenu = function () {
  nxMainMenu4();
  const m = openPop && openPop.el;
  const ref = m && [...$$('.mi', m)].find(b => /Passwords/.test(b.textContent));
  if (!ref) return;
  const b = document.createElement('button'); b.className = 'mi'; b.innerHTML = `${icon('layers')}<span>Workspaces</span><span class="k">Ctrl+Shift+Y</span>`;
  b.onclick = () => { closePop(); setTimeout(nxWorkspaces, 30); };
  ref.after(b);
};
const nxPalette4 = paletteCommands;
paletteCommands = function () {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  const next = tabs.find(x => x !== active && !x.internal && x.url);
  return [...nxPalette4(),
    c(nxSplit ? 'Exit split view' : 'Split view with the next tab', 'split', '', () => nxSplit ? nxEndSplit() : (next ? nxSplitWith(next) : toast('Open another web page first'))),
    c('Workspaces', 'layers', 'Ctrl+Shift+Y', nxWorkspaces),
    c('Full screen', 'expand', 'F11', () => api.win('fullscreen'))];
};
