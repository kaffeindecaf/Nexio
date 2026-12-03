'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio 2.9 — dev kit (Ctrl+Shift+D): page timings, framework sniffing,
   element outlines, edit-page mode, responsive viewports, user agents,
   copy as cURL. A JSON viewer for API responses. slop lives in here too.
   ===================================================================== */
Object.assign(I, {
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>',
  devices: '<rect x="2" y="5" width="14" height="10" rx="1.5"/><path d="M6 19h6M9 15v4"/><rect x="17" y="9" width="5" height="10" rx="1"/>',
  outline: '<rect x="3" y="3" width="18" height="18" rx="1" stroke-dasharray="3 3"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  rotate: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/>'
});
Object.assign(DEFAULT_SETTINGS, { devToolbar: false, jsonViewer: true, devConsoleHello: true, devSlopUnlocked: false, devExperience: 'intermediate' });
nxAddSection('browsing', ['developer', 'terminal', 'Developer']);

// 72px slop for places that can't load app files (page consoles, JSON pages)
const NX_SLOP_MINI = 'data:image/png;base64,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';

const NX_VIEWPORTS = [
  ['full', 'Full', 0, 0],
  ['phone', '375', 375, 812, 'iPhone-ish phone'],
  ['tablet', '768', 768, 1024, 'Tablet'],
  ['laptop', '1280', 1280, 800, 'Small laptop'],
  ['slop', 'slop', 200, 169, 'slop-sized']
];
const NX_AGENTS = [
  ['', 'Default (Nexio)'],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 'Safari on iPhone'],
  ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', 'Chrome on Android'],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox on macOS'],
  ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Googlebot'],
  ['Mozilla/5.0 (slop; Cat 1.0) NexioDevKit/2.9 (it is a cat, please be nice)', 'slop', true]
];
const NX_DEV_EXPERIENCE = [
  ['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']
];

function nxDevExperience(value = S.settings.devExperience) {
  return NX_DEV_EXPERIENCE.some(([key]) => key === value) ? value : DEFAULT_SETTINGS.devExperience;
}

function nxDevExperienceOptions() {
  const level = nxDevExperience();
  return NX_DEV_EXPERIENCE.map(([key, label]) => `<option value="${key}" ${key === level ? 'selected' : ''}>${label}</option>`).join('');
}

const NX_DEV_TIPS = [
  'git switch - takes you back to the branch you were on before. like cd - but for branches.',
  'git add -p stages a file one hunk at a time, so your debug prints stay out of the commit.',
  'in the DevTools console, $0 is whatever you last picked in the Elements panel.',
  'copy(anything) in the DevTools console puts it on your clipboard. even big objects.',
  'console.table(rows) prints an array of objects as an actual table.',
  'git log -S "someFunction" finds the commits that added or removed that text.',
  'structuredClone() deep-copies Maps, Sets and Dates too. JSON.parse(JSON.stringify()) does not.',
  'npm ci installs exactly what is in the lockfile. use it in CI, not npm install.',
  'git commit --fixup <sha>, then git rebase -i --autosquash, and the fix lands in the right commit.',
  'CSS :has() is a parent selector and it works in Chromium. form:has(:invalid) is a fun one.',
  'Ctrl+Shift+D opens the dev kit. it has a responsive mode and a user agent switcher.'
];
const NX_DEV_OUTLINE_CSS = '*, *::before, *::after { outline: 1px solid rgba(255, 70, 150, .5) !important; outline-offset: -1px !important; }';
const NX_DEV_GRID_CSS = 'html::before { content: ""; position: fixed; inset: 0; z-index: 2147483646; pointer-events: none; background-image: repeating-linear-gradient(to right, rgba(255, 70, 150, .16) 0 1px, transparent 1px 8px), repeating-linear-gradient(to bottom, rgba(255, 70, 150, .16) 0 1px, transparent 1px 8px); }';

/* ------------------------------------------------------------ hooks on each web tab */
const nxCreateView10 = createView;
createView = function (t, url) {
  nxCreateView10(t, url);
  const v = t.view;
  if (!v) return;
  v.addEventListener('did-navigate', () => {
    t.devDocument = (t.devDocument || 0) + 1;
    t.devOutline = null; t.devGrid = null; t.devEdit = false; t.devHello = false;
  });
  v.addEventListener('dom-ready', () => { if (S.settings.jsonViewer !== false && !t.google) nxJsonView(t); });
};

const nxShowActive10 = showActive;
showActive = function () {
  const r = nxShowActive10.apply(this, arguments);
  nxApplyViewport();
  return r;
};

const nxDevtools10 = devtools;
devtools = function () {
  const t = active;
  const opening = t && !t.internal && t.ready && !t.view.isDevToolsOpened();
  nxDevtools10();
  if (opening) nxConsoleHello(t);
};

/* ------------------------------------------------------------ dev kit popover */
async function nxPageStats(t) {
  return t.view.executeJavaScript(`(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const res = performance.getEntriesByType('resource');
    const has = s => { try { return !!document.querySelector(s); } catch { return false; } };
    const fw = [];
    const reactish = () => {
      const sample = [document.body];
      for (let i = 0; i < sample.length && sample[i]; i++) {
        const el = sample[i];
        if (Object.keys(el).some(k => k.startsWith('__react'))) return true;
        for (let child = el.firstElementChild; child && sample.length < 80; child = child.nextElementSibling) sample.push(child);
      }
      return false;
    };
    if (window.__NEXT_DATA__ || has('#__next') || has('script[src*="/_next/"]')) fw.push('Next.js');
    if (has('[data-reactroot]') || reactish()) fw.push('React');
    if (window.__NUXT__ || has('#__nuxt')) fw.push('Nuxt');
    if (window.__VUE__ || has('[data-v-app]') || has('[data-server-rendered]')) fw.push('Vue');
    const ng = document.querySelector('[ng-version]'); if (ng) fw.push('Angular ' + ng.getAttribute('ng-version'));
    if (has('[class*="svelte-"]')) fw.push('Svelte');
    if (has('astro-island, [data-astro-cid]') || has('[class*="astro-"]')) fw.push('Astro');
    if (window.jQuery && jQuery.fn) fw.push('jQuery ' + jQuery.fn.jquery);
    if (window.htmx) fw.push('htmx');
    if (window.Alpine) fw.push('Alpine.js');
    if (window.Shopify) fw.push('Shopify');
    if (has('link[href*="/wp-content/"], script[src*="/wp-includes/"]')) fw.push('WordPress');
    if (window.gsap) fw.push('GSAP');
    if (window.THREE) fw.push('three.js');
    const gen = document.querySelector('meta[name="generator" i]');
    if (gen && gen.content) fw.push(gen.content.slice(0, 40));
    const n = v => v == null || !isFinite(v) ? null : Math.round(v);
    return {
      ttfb: nav ? n(nav.responseStart - nav.requestStart) : null,
      dcl: nav ? n(nav.domContentLoadedEventEnd) : null,
      load: nav && nav.loadEventEnd ? n(nav.loadEventEnd) : null,
      requests: res.length + 1,
      bytes: res.reduce((a, r) => a + (r.transferSize || 0), nav ? nav.transferSize || 0 : 0),
      nodes: document.getElementsByTagName('*').length,
      heap: performance.memory ? performance.memory.usedJSHeapSize : null,
      proto: nav ? nav.nextHopProtocol : '',
      status: nav ? nav.responseStatus || 0 : 0,
      fw: [...new Set(fw)]
    };
  })()`, false);
}

const nxMs = v => v == null ? '–' : v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + ' s' : v + ' ms';
const nxBytes = v => v == null ? '–' : v >= 1048576 ? (v / 1048576).toFixed(1) + ' MB' : v >= 1024 ? Math.round(v / 1024) + ' KB' : v + ' B';

// slop's read of the page: [mood cell in slop-moods.png, line]
function nxSlopVerdict(st) {
  if (!st) return [2, 'slop can’t see into this one.'];
  if (st.status >= 400) return [3, `HTTP ${st.status}. slop is worried.`];
  if (st.load == null) return [2, 'still loading. slop is watching the spinner.'];
  if (st.load > 4000) return [5, 'that took a while. slop took a nap.'];
  if (st.nodes > 6000) return [3, `${st.nodes.toLocaleString()} DOM nodes. slop is scared of this tree.`];
  if (st.load < 1000) return [0, 'fast page. slop approves.'];
  return [1, 'decent. slop is taking notes.'];
}
const nxFace = (cell, title) => cell == null
  ? `<span class="dk-face idle" title="${esc(title)}"></span>`
  : `<span class="dk-face" title="${esc(title)}" style="background-position:${cell % 3 * 50}% ${Math.floor(cell / 3) * 100}%"></span>`;

function nxDevKit(anchor) {
  if (openPop && openPop.el.classList.contains('devkit')) return closePop();
  const t = active;
  const web = t && !t.internal && t.view && t.ready && /^(https?|file):/.test(t.url || '');
  const s = S.settings;
  anchor = anchor || ($('#btn-dev') && $('#btn-dev').offsetParent ? $('#btn-dev') : $('#btn-menu'));
  if (!web) {
    const el = popover(anchor, `<div class="dk-head">${nxFace(null, 'nothing to sniff here')}<div class="dk-title"><b>Dev kit</b><small>Open a web page to inspect it.</small></div></div>
      <div class="dk-foot"><button class="btn sm" data-dk="json">${icon('braces')}JSON scratchpad</button>
      <button class="btn sm" data-dk="compare">${icon('braces')}Compare JSON</button>
      <button class="btn sm" data-dk="settings">${icon('settings')}Developer settings</button></div>`, { cls: 'devkit' });
    $('[data-dk=json]', el).onclick = nxJsonScratchpad;
    $('[data-dk=compare]', el).onclick = openJsonCompare;
    $('[data-dk=settings]', el).onclick = () => { closePop(); openPage('settings', 'developer'); };
    return;
  }
  const vp = t.devVp ? t.devVp.key : 'full';
  const ports = NX_VIEWPORTS.filter(p => p[0] !== 'slop' || s.devSlopUnlocked || vp === 'slop');
  const agents = NX_AGENTS.filter(a => !a[2] || s.devSlopUnlocked || t.devUA === a[0]);
  const el = popover(anchor, `<div class="dk-head">${nxFace(null, 'Click three times to unlock Slop’s tools')}<div class="dk-title"><b>Dev kit</b><small>${esc(hostOf(t.url) || t.url)}<span class="dk-meta"></span></small></div>
      <button class="icon-btn" data-dk="inspect" aria-label="Inspect page" title="Inspect (F12)">${icon('code')}</button></div>
    <div class="dk-actions">
      <button class="btn sm" data-dk="measure">${icon('cpu')}Measure page</button>
      <button class="btn sm" data-dk="report" hidden>${icon('copy')}Copy report</button>
    </div>
    <div class="dk-measurement" role="status" hidden><div class="dk-stats"></div><div class="dk-fw"></div></div>
    <details class="dk-sec">
      <summary>Layout and emulation</summary>
      <label class="dk-row"><span>${icon('outline')}Outline every element</span><span class="switch"><input type="checkbox" data-dk="outline" ${t.devOutline ? 'checked' : ''}><b></b></span></label>
      <label class="dk-row"><span>${icon('edit')}Edit text on the page</span><span class="switch"><input type="checkbox" data-dk="edit" ${t.devEdit ? 'checked' : ''}><b></b></span></label>
      <label class="dk-row"><span>${icon('grid')}Show a layout grid</span><span class="switch"><input type="checkbox" data-dk="grid" ${t.devGrid ? 'checked' : ''}><b></b></span></label>
      <div class="dk-label">${icon('devices')}Viewport width</div>
      <div class="dk-ports">${ports.map(([k, l]) => `<button class="${vp === k ? 'on' : ''}" data-vp="${k}">${l}</button>`).join('')}</div>
      <div class="dk-label">${icon('globe')}User agent</div>
      <select class="inp dk-ua">${agents.map(([ua, l]) => `<option value="${esc(ua)}" ${(t.devUA || '') === ua ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    </details>
    <details class="dk-sec">
      <summary>Page actions</summary>
      <div class="dk-actions">
        <button class="btn sm" data-dk="source">${icon('file')}Source</button>
        <button class="btn sm" data-dk="curl">${icon('copy')}Copy as cURL</button>
        <button class="btn sm" data-dk="pick">${icon('pipette')}Pick a colour</button>
        <button class="btn sm" data-dk="storage">${icon('trash')}Clear storage</button>
        <button class="btn sm" data-dk="hard" title="Reload without cache (Ctrl+Shift+R)">${icon('reload')}Hard reload</button>
      </div>
    </details>
    <div class="dk-foot">
      <button class="btn sm" data-dk="json">${icon('braces')}JSON scratchpad</button>
      <button class="btn sm" data-dk="compare">${icon('braces')}Compare JSON</button>
    </div>`, { cls: 'devkit' });

  $('[data-dk=inspect]', el).onclick = () => { closePop(); devtools(); };
  $('[data-dk=source]', el).onclick = () => { closePop(); viewSource(); };
  $('[data-dk=hard]', el).onclick = () => { closePop(); reload(true); };
  $('[data-dk=json]', el).onclick = nxJsonScratchpad;
  $('[data-dk=compare]', el).onclick = openJsonCompare;
  $('[data-dk=curl]', el).onclick = async () => {
    const ua = t.devUA || await t.view.executeJavaScript('navigator.userAgent', false).catch(() => '');
    const q = x => "'" + String(x).replace(/'/g, `'\\''`) + "'";
    navigator.clipboard.writeText(`curl ${q(t.url)} \\\n  -H ${q('User-Agent: ' + ua)} \\\n  --compressed`);
    toast('Copied as cURL (cookies left out on purpose)');
  };
  $('[data-dk=storage]', el).onclick = async () => {
    await t.view.executeJavaScript('try { localStorage.clear(); sessionStorage.clear(); } catch {}', false).catch(() => { });
    closePop(); toast('Cleared localStorage and sessionStorage for ' + (hostOf(t.url) || 'this page')); reload();
  };
  $('[data-dk=outline]', el).onchange = e => nxDevOutline(t, e.target.checked);
  $('[data-dk=grid]', el).onchange = e => nxDevGrid(t, e.target.checked);
  $('[data-dk=pick]', el).onclick = async () => {
    const hex = await t.view.executeJavaScript(`(async () => { if (!window.EyeDropper) return null; try { const r = await new EyeDropper().open(); return r.sRGBHex; } catch { return ''; } })()`, true).catch(() => null);
    if (hex === null) return toast('This page’s engine has no colour picker');
    if (!hex) return;
    try { await navigator.clipboard.writeText(hex); toast('Copied ' + hex); } catch { toast(hex); }
  };
  $('[data-dk=edit]', el).onchange = e => nxDevEdit(t, e.target.checked);
  $$('[data-vp]', el).forEach(b => b.onclick = () => {
    nxSetViewport(t, b.dataset.vp);
    $$('[data-vp]', el).forEach(x => x.classList.toggle('on', x === b));
  });
  $('.dk-ua', el).onchange = e => nxSetAgent(t, e.target.value);
  nxBindPageMeasurement(el, t);

  // three pokes on slop's face unlock his viewport and user agent
  let pokes = 0;
  $('.dk-head', el).addEventListener('click', e => {
    const face = e.target.closest('.dk-face');
    if (!face) return;
    face.classList.remove('boop'); void face.offsetWidth; face.classList.add('boop');
    if (++pokes < 3 || s.devSlopUnlocked) return;
    s.devSlopUnlocked = true; saveSettings();
    toast('slop unlocked a cat-sized viewport and his own user agent');
    closePop(); setTimeout(() => nxDevKit(anchor), dur(160) + 20);
  });
}

function nxBindPageMeasurement(el, tab) {
  const view = tab.view;
  const url = tab.url;
  const documentId = tab.devDocument;
  const current = () => openPop?.el === el && active === tab && tab.view === view &&
    tab.url === url && tab.devDocument === documentId;
  const measure = $('[data-dk=measure]', el);
  const copy = $('[data-dk=report]', el);
  const stats = $('.dk-stats', el);
  const frameworks = $('.dk-fw', el);
  const meta = $('.dk-meta', el);
  const message = text => { stats.innerHTML = `<span class="dk-wait">${esc(text)}</span>`; };
  let report = null;
  measure.onclick = async () => {
    $('.dk-measurement', el).hidden = false;
    report = null;
    copy.hidden = true;
    frameworks.replaceChildren();
    meta.textContent = '';
    if (!current()) return message('Reopen Dev Kit to measure the current page.');
    measure.disabled = true;
    message('Measuring…');
    const st = await nxPageStats(tab).catch(() => null);
    measure.disabled = false;
    if (!current()) return message('Reopen Dev Kit to measure the current page.');
    const [cell, line] = nxSlopVerdict(st);
    $('.dk-face', el).outerHTML = nxFace(cell, line);
    if (!st) return message('Page measurements are unavailable.');
    meta.textContent = [st.status ? 'HTTP ' + st.status : '', st.proto].filter(Boolean).map(x => ' · ' + x).join('');
    const cells = [['TTFB', nxMs(st.ttfb)], ['DOM ready', nxMs(st.dcl)], ['Load', nxMs(st.load)], ['Requests', st.requests.toLocaleString()], ['Transferred', nxBytes(st.bytes)], ['DOM nodes', st.nodes.toLocaleString()]];
    if (st.heap) cells.push(['JS heap', nxBytes(st.heap)]);
    stats.innerHTML = cells.map(([key, value]) => `<div><small>${key}</small><b>${esc(value)}</b></div>`).join('');
    frameworks.innerHTML = st.fw.length ? `<small>Built with</small>${st.fw.map(f => `<span>${esc(f)}</span>`).join('')}` : '';
    const { ttfb, dcl, load, requests, bytes, nodes, heap, proto, status } = st;
    report = { ttfbMs: ttfb, domReadyMs: dcl, loadMs: load, requests, transferredBytes: bytes,
      domNodes: nodes, jsHeapBytes: heap, protocol: proto, httpStatus: status || null };
    copy.hidden = false;
  };
  copy.onclick = async () => {
    if (!report || !current()) return toast('Reopen Dev Kit to measure the current page.');
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      toast('Page measurements copied');
    } catch { toast('Could not copy page measurements', 'err'); }
  };
}

function nxDevOutline(t, on) {
  if (!t.view) return;
  if (on && !t.devOutline) t.view.insertCSS(NX_DEV_OUTLINE_CSS).then(k => { t.devOutline = k; }).catch(() => { });
  else if (!on && t.devOutline) { t.view.removeInsertedCSS(t.devOutline).catch(() => { }); t.devOutline = null; }
}
function nxDevGrid(t, on) {
  if (!t.view) return;
  if (on && !t.devGrid) t.view.insertCSS(NX_DEV_GRID_CSS).then(k => { t.devGrid = k; }).catch(() => { });
  else if (!on && t.devGrid) { t.view.removeInsertedCSS(t.devGrid).catch(() => { }); t.devGrid = null; }
}
function nxDevEdit(t, on) {
  if (!t.view) return;
  t.devEdit = on;
  t.view.executeJavaScript(`document.designMode = '${on ? 'on' : 'off'}'`, false).catch(() => { });
  if (on) toast('Click any text on the page to edit it. Reloading undoes everything.');
}
function nxSetAgent(t, ua) {
  if (!t.view) return;
  if (t.devUAOrig == null) t.devUAOrig = t.view.getUserAgent();
  t.devUA = ua || '';
  t.view.setUserAgent(ua || t.devUAOrig);
  t.view.reload();
  toast(ua ? 'User agent changed for this tab' : 'User agent back to normal');
}

/* ------------------------------------------------------------ responsive viewport */
function nxSetViewport(t, key, rotate) {
  const p = NX_VIEWPORTS.find(x => x[0] === key);
  if (!p || key === 'full') t.devVp = null;
  else {
    const [, , w, h, label] = p;
    const flip = rotate ? !(t.devVp && t.devVp.flip) : false;
    t.devVp = { key, w: flip ? h : w, h: flip ? w : h, label, flip };
  }
  nxApplyViewport();
}
function nxApplyViewport() {
  const views = $('#views');
  if (!views) return;
  const t = active;
  const vp = t && !t.internal && t.view && t.devVp && !$('#content').classList.contains('tab-canvas-mode');
  $$('#views webview.rsp').forEach(v => { if (!vp || v !== t.view) { v.classList.remove('rsp'); v.style.removeProperty('--rw'); v.style.removeProperty('--rh'); } });
  views.classList.toggle('rsp-on', !!vp);
  let bar = $('#rsp-bar');
  if (!vp) { if (bar) bar.remove(); return; }
  t.view.classList.add('rsp');
  t.view.style.setProperty('--rw', vp.w + 'px');
  t.view.style.setProperty('--rh', vp.h + 'px');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'rsp-bar';
    $('#content').appendChild(bar);
  }
  bar.innerHTML = `<span>${esc(vp.label)}</span><b>${vp.w} × ${vp.h}</b><button class="icon-btn" data-r="rot" title="Rotate">${icon('rotate')}</button><button class="icon-btn" data-r="x" title="Back to full width">${icon('x')}</button>`;
  bar.classList.toggle('slop', vp.key === 'slop');
  $('[data-r=rot]', bar).onclick = () => nxSetViewport(t, vp.key, true);
  $('[data-r=x]', bar).onclick = () => nxSetViewport(t, 'full');
}

/* ------------------------------------------------------------ slop says hi in the page console */
function nxConsoleHello(t) {
  if (t.devHello || t.incognito || t.google || S.settings.devConsoleHello === false) return;
  t.devHello = true;
  const art = `padding: 30px 36px; background: url(${NX_SLOP_MINI}) no-repeat center / contain; font-size: 1px;`;
  const msg = ['slop was here.', 'he can’t read minified code either.', 'check the Network tab before you blame the backend.', 'if it works on localhost, it works on localhost.'][Math.floor(Math.random() * 4)];
  setTimeout(() => t.view.executeJavaScript(`console.log('%c ' + '%c' + ${JSON.stringify(msg)}, ${JSON.stringify(art)}, 'font: 12px ui-monospace, monospace; color: #b48ead; padding-left: 4px;')`, false).catch(() => { }), 700);
}

/* ------------------------------------------------------------ JSON scratchpad */
const NX_JSON_SCRATCH_LIMIT = 500_000;

function nxFormatJson(input, pretty) {
  // The input has already been validated. Change only whitespace to preserve every literal and key.
  const tokens = /"|[{}\[\],:]|[^ \t\r\n{}\[\],:"]+/g;
  const parts = [];
  let depth = 0, size = 0, previous = '', match;
  while ((match = tokens.exec(input))) {
    let token = match[0];
    if (token === '"') {
      let end = tokens.lastIndex;
      while (input[end] !== '"') end += input[end] === '\\' ? 2 : 1;
      tokens.lastIndex = end + 1;
      token = input.slice(match.index, tokens.lastIndex);
    }
    if (pretty) {
      const closes = token === '}' || token === ']';
      const wasOpen = previous === '{' || previous === '[';
      if (closes) depth--;
      const newLine = previous && (previous === ',' || (closes ? !wasOpen : wasOpen));
      const padding = newLine ? 1 + depth * 2 : Number(previous === ':');
      size += padding + token.length;
      if (size > NX_JSON_SCRATCH_LIMIT) return null;
      if (newLine) parts.push('\n', '  '.repeat(depth));
      else if (padding) parts.push(' ');
      if (token === '{' || token === '[') depth++;
      previous = token;
    }
    parts.push(token);
  }
  return parts.join('');
}

function nxJsonScratchpad() {
  closePop();
  const dialog = document.createElement('dialog');
  dialog.className = 'modal json-scratch';
  dialog.setAttribute('aria-labelledby', 'json-scratch-title');
  dialog.innerHTML = `<h3 id="json-scratch-title">JSON scratchpad</h3>
    <label for="json-scratch-input">JSON input</label>
    <textarea class="inp" id="json-scratch-input" rows="12" maxlength="${NX_JSON_SCRATCH_LIMIT}" spellcheck="false" wrap="off" autocomplete="off" autofocus></textarea>
    <p class="json-status" role="status"></p>
    <div class="row">
      <button class="btn primary" data-json="format">Format</button>
      <button class="btn" data-json="minify">Minify</button>
      <button class="btn" data-json="validate">Validate</button>
      <button class="btn" data-json="copy">Copy</button>
      <button class="btn" data-json="close">Close</button>
    </div>`;
  const input = $('textarea', dialog), status = $('.json-status', dialog), copy = $('[data-json=copy]', dialog);
  const show = (message, error = false) => {
    status.textContent = message;
    status.classList.toggle('error', error);
  };
  copy.disabled = true;
  input.oninput = () => { copy.disabled = !input.value; show(''); };
  dialog.addEventListener('keydown', e => e.stopPropagation());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.onclick = async e => {
    const action = e.target.dataset.json;
    if (!action) return;
    if (action === 'close') return dialog.close();
    if (action === 'copy') {
      try { await navigator.clipboard.writeText(input.value); show('Copied to clipboard.'); }
      catch { show('Clipboard unavailable. Select the text to copy it.', true); }
      return;
    }
    if (!input.value.trim()) return show('Enter JSON to get started.', true);
    if (input.value.length > NX_JSON_SCRATCH_LIMIT) return show('The scratchpad supports up to 500,000 characters.', true);
    try { JSON.parse(input.value); }
    catch (error) {
      const position = error.message.match(/\(line (\d+) column (\d+)\)$/);
      return show(position ? 'Invalid JSON at line ' + position[1] + ', column ' + position[2] + '.' : 'Invalid JSON. Check the syntax and try again.', true);
    }
    if (action === 'validate') return show('Valid JSON.');
    const result = nxFormatJson(input.value, action === 'format');
    if (result === null) return show('Formatted JSON would exceed 500,000 characters.', true);
    input.value = result;
    copy.disabled = false;
    show(action === 'format' ? 'JSON formatted.' : 'JSON minified.');
  };
  document.body.append(dialog);
  dialog.showModal();
}

/* ------------------------------------------------------------ JSON viewer */
const NX_JSON_CSS = `
html, body { margin: 0; background: var(--nxj-bg); }
#nxj { --k: #9cdcfe; --s: #ce9178; --n: #b5cea8; --b: #569cd6; --z: #808080; --p: #8b8f99; --fg: #d4d4d4; --line: #2a2d33;
  font: 13px/1.6 ui-monospace, "Cascadia Code", Consolas, monospace; color: var(--fg); min-height: 100vh; }
#nxj.light { --k: #0451a5; --s: #a31515; --n: #098658; --b: #0000ff; --z: #6b6f78; --p: #6b6f78; --fg: #1f2328; --line: #d8dbe0; }
#nxj .bar { position: sticky; top: 0; z-index: 2; display: flex; gap: 6px; align-items: center; padding: 6px 12px; background: var(--nxj-bg); border-bottom: 1px solid var(--line); font-family: system-ui, "Segoe UI", sans-serif; font-size: 12px; }
#nxj .bar button { border: 1px solid var(--line); background: transparent; color: var(--fg); border-radius: 5px; padding: 3px 9px; cursor: pointer; font: inherit; }
#nxj .bar button.on { background: var(--line); }
#nxj .bar .path { margin-left: auto; color: var(--p); font: 12px ui-monospace, Consolas, monospace; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 55vw; }
#nxj .tree { padding: 8px 14px 60px; }
#nxj .raw { padding: 8px 14px 60px; margin: 0; white-space: pre-wrap; word-break: break-all; }
#nxj details > .kids { padding-left: 18px; border-left: 1px solid var(--line); margin-left: 4px; }
#nxj summary { cursor: pointer; list-style: none; }
#nxj summary::-webkit-details-marker { display: none; }
#nxj summary::before { content: "▸"; display: inline-block; width: 1em; color: var(--p); }
#nxj details[open] > summary::before { content: "▾"; }
#nxj .row { padding-left: 1em; }
#nxj .k { color: var(--k); cursor: copy; }
#nxj .s { color: var(--s); word-break: break-word; }
#nxj .s a { color: inherit; }
#nxj .n { color: var(--n); } #nxj .b { color: var(--b); } #nxj .z { color: var(--z); }
#nxj .c { color: var(--p); font-style: italic; margin-left: 6px; }
#nxj details[open] > summary > .c { display: none; }
#nxj .more { color: var(--p); padding-left: 1em; cursor: pointer; text-decoration: underline; }
#nxj .slop { position: fixed; left: 18px; bottom: -6px; width: 72px; height: 61px; background: var(--slop) no-repeat center bottom / contain; transform: translateY(70%); transition: transform .35s cubic-bezier(.3, 1.4, .5, 1); }
#nxj .slop.peek, #nxj .slop:hover { transform: translateY(8%); }
`;

function nxJsonPageScript(opts) {
  if (window.__nxJson) return 'done';
  const type = document.contentType || '';
  if (!/^(application|text)\/([\w.-]+\+)?json$/i.test(type)) return 'skip';
  const pre = document.querySelector('body > pre');
  const raw = pre ? pre.textContent : (document.body ? document.body.innerText : '');
  if (raw.length > 12e6) return 'big';
  let data;
  try { data = JSON.parse(raw); } catch { return 'bad'; }
  window.__nxJson = true;
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const PAGE = 300;
  const keyPath = (parent, k) => typeof k === 'number' ? `${parent}[${k}]` : /^[A-Za-z_$][\w$]*$/.test(k) ? `${parent}.${k}` : `${parent}[${JSON.stringify(k)}]`;
  const root = h('div'); root.id = 'nxj'; if (opts.light) root.className = 'light';
  const bar = h('div', 'bar');
  const bTree = h('button', 'on', 'Tree'), bRaw = h('button', '', 'Raw'), bPretty = h('button', '', 'Pretty');
  const bOpen = h('button', '', 'Expand all'), bShut = h('button', '', 'Collapse all'), bCopy = h('button', '', 'Copy');
  const path = h('span', 'path', 'click a key to copy its path');
  bar.append(bTree, bRaw, bPretty, bOpen, bShut, bCopy, path);
  const tree = h('div', 'tree'), rawEl = h('pre', 'raw');
  const value = v => {
    if (v === null) return h('span', 'z', 'null');
    if (typeof v === 'string') {
      const s = h('span', 's');
      if (/^https?:\/\/\S+$/.test(v) && v.length < 2000) { const a = h('a', '', JSON.stringify(v)); a.href = v; s.append(a); } else s.textContent = JSON.stringify(v);
      return s;
    }
    return h('span', typeof v === 'number' ? 'n' : 'b', String(v));
  };
  const keyEl = (k, p) => { if (k === undefined) return null; const e = h('span', 'k', typeof k === 'number' ? String(k) : JSON.stringify(k)); e.dataset.path = p; return e; };
  const fill = (box, v, p, from) => {
    const entries = Array.isArray(v) ? v.map((x, i) => [i, x]) : Object.entries(v);
    const end = Math.min(entries.length, from + PAGE);
    for (let i = from; i < end; i++) box.append(node(entries[i][0], entries[i][1], keyPath(p, entries[i][0]), 99));
    if (end < entries.length) {
      const more = h('div', 'more', `show ${Math.min(PAGE, entries.length - end)} more of ${entries.length - end}`);
      more.onclick = () => { more.remove(); fill(box, v, p, end); };
      box.append(more);
    }
  };
  const node = (k, v, p, depth) => {
    if (v === null || typeof v !== 'object') {
      const row = h('div', 'row'); const ke = keyEl(k, p);
      if (ke) row.append(ke, ': ');
      row.append(value(v)); return row;
    }
    const arr = Array.isArray(v), n = arr ? v.length : Object.keys(v).length;
    const d = h('details'), sum = h('summary'), kids = h('div', 'kids');
    const ke = keyEl(k, p);
    if (ke) sum.append(ke, ': ');
    sum.append(h('span', '', arr ? '[' : '{'), h('span', 'c', n === 0 ? 'empty' : arr ? `${n} item${n === 1 ? '' : 's'}` : `${n} key${n === 1 ? '' : 's'}`));
    d.append(sum, kids);
    let filled = false;
    d.addEventListener('toggle', () => { if (d.open && !filled) { filled = true; fill(kids, v, p, 0); } });
    if (depth < 2 && n <= 200) d.open = true;
    return d;
  };
  tree.append(node(undefined, data, '$', 0));
  const show = mode => {
    [bTree, bRaw, bPretty].forEach(b => b.classList.toggle('on', b === mode));
    tree.hidden = mode !== bTree; rawEl.hidden = mode === bTree;
    if (mode === bRaw) rawEl.textContent = raw;
    if (mode === bPretty) rawEl.textContent = JSON.stringify(data, null, 2);
  };
  bTree.onclick = () => show(bTree); bRaw.onclick = () => show(bRaw); bPretty.onclick = () => show(bPretty);
  bOpen.onclick = () => { show(bTree); let budget = 4000; const walk = () => { const shut = [...tree.querySelectorAll('details:not([open])')]; for (const d of shut) { if (budget-- <= 0) return; d.open = true; } if (shut.length) walk(); }; walk(); };
  bShut.onclick = () => { show(bTree); tree.querySelectorAll('details[open]').forEach((d, i) => { if (i) d.open = false; }); };
  bCopy.onclick = () => { navigator.clipboard.writeText(rawEl.hidden ? JSON.stringify(data, null, 2) : rawEl.textContent).then(() => { bCopy.textContent = 'Copied'; setTimeout(() => { bCopy.textContent = 'Copy'; }, 1200); }, () => {}); };
  tree.addEventListener('mouseover', e => { const k = e.target.closest('.k'); if (k) path.textContent = k.dataset.path; });
  tree.addEventListener('click', e => {
    const k = e.target.closest('.k'); if (!k) return;
    e.preventDefault();
    navigator.clipboard.writeText(k.dataset.path).then(() => { path.textContent = 'copied ' + k.dataset.path; }, () => {});
  });
  root.append(bar, tree, rawEl); rawEl.hidden = true;
  // slop peeks out if the response mentions him, or if there's nothing in it at all
  const empty = typeof data === 'object' && data !== null && Object.keys(data).length === 0;
  if (/"slop"/i.test(raw) || empty) {
    const slop = h('div', 'slop');
    slop.style.setProperty('--slop', `url(${opts.slop})`);
    slop.title = empty ? 'slop sniffed this twice. it’s empty.' : 'someone said slop';
    root.append(slop);
    setTimeout(() => slop.classList.add('peek'), 600);
    setTimeout(() => slop.classList.remove('peek'), 3200);
  }
  document.body.replaceChildren(root);
  document.documentElement.style.setProperty('--nxj-bg', opts.light ? '#ffffff' : '#1b1d22');
  document.documentElement.style.colorScheme = opts.light ? 'light' : 'dark';
  return 'ok';
}

async function nxJsonView(t) {
  const v = t.view;
  const url = v.getURL();
  if (!/^(https?|file):/.test(url) || isPdfUrl(url)) return;
  const opts = { light: document.body.classList.contains('light'), slop: NX_SLOP_MINI };
  const r = await v.executeJavaScript(`(${nxJsonPageScript})(${JSON.stringify(opts)})`, false).catch(() => 'err');
  if (r === 'ok') v.insertCSS(NX_JSON_CSS).catch(() => { });
}

/* ------------------------------------------------------------ slop in the code viewer: search for him */
document.addEventListener('input', e => {
  if (e.target.id !== 'sv-q' || !/^\s*slop\s*$/i.test(e.target.value)) return;
  const page = e.target.closest('.sv-page');
  if (!page || $('.sv-slop', page)) return;
  const s = document.createElement('img');
  s.className = 'sv-slop';
  s.src = 'assets/slop/deadpan.png';
  s.alt = '';
  s.title = 'you found him';
  page.appendChild(s);
  setTimeout(() => s.classList.add('out'), 3600);
  setTimeout(() => s.remove(), 4200);
}, true);

/* ------------------------------------------------------------ toolbar button, menus, palette, shortcuts */
(function nxDevButton() {
  const b = document.createElement('button');
  b.className = 'tb-btn icon-only';
  b.id = 'btn-dev';
  b.title = 'Dev kit (Ctrl+Shift+D)';
  b.innerHTML = icon('terminal');
  b.onclick = () => nxDevKit(b);
  const before = $('#btn-plugins');
  if (before) before.before(b);
})();
function nxSyncDevButton() { const b = $('#btn-dev'); if (b) b.style.display = S.settings.devToolbar ? '' : 'none'; }
const nxApplySettings10 = applySettings;
applySettings = function () { nxApplySettings10.apply(this, arguments); nxSyncDevButton(); };
if (S.settings) nxSyncDevButton();

SC['ctrl+shift+d'] = () => nxDevKit();
// these were bound to the old functions when renderer.js built SC
SC['f12'] = SC['ctrl+shift+i'] = () => devtools();

const nxPalette10 = paletteCommands;
paletteCommands = function () {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  const t = active, web = t && !t.internal && t.view && t.ready;
  return [...nxPalette10(),
    c('Dev kit', 'terminal', 'Ctrl+Shift+D', () => nxDevKit()),
    c('JSON scratchpad', 'braces', '', nxJsonScratchpad),
    c('Compare JSON', 'braces', '', openJsonCompare),
    ...(web ? [
      c(t.devOutline ? 'Stop outlining elements' : 'Outline every element', 'outline', '', () => nxDevOutline(t, !t.devOutline)),
      c(t.devGrid ? 'Hide the layout grid' : 'Show a layout grid', 'grid', '', () => nxDevGrid(t, !t.devGrid)),
      c(t.devEdit ? 'Stop editing page text' : 'Edit text on the page', 'edit', '', () => nxDevEdit(t, !t.devEdit)),
      c(t.devVp ? 'Back to full-width viewport' : 'Responsive mode: phone width', 'devices', '', () => nxSetViewport(t, t.devVp ? 'full' : 'phone'))
    ] : []),
    c(S.settings.jsonViewer !== false ? 'Turn off the JSON viewer' : 'Turn on the JSON viewer', 'braces', '', () => { S.settings.jsonViewer = S.settings.jsonViewer === false; saveSettings(); toast(S.settings.jsonViewer ? 'JSON viewer on' : 'JSON viewer off'); })];
};

const nxMainMenu10 = mainMenu;
mainMenu = function () {
  nxMainMenu10();
  const m = openPop && openPop.el;
  if (!m) return;
  const ref = [...$$('.mi', m)].find(b => /Developer tools/.test(b.textContent));
  if (!ref) return;
  const b = document.createElement('button');
  b.className = 'mi';
  b.innerHTML = `${icon('terminal')}<span>Dev kit</span><span class="k">Ctrl+Shift+D</span>`;
  b.onclick = () => { closePop(); setTimeout(() => nxDevKit(), 30); };
  ref.after(b);
  const z = S.settings.uiScale / 100, H = innerHeight / z;
  if (m.offsetTop + m.offsetHeight > H - 8) m.style.top = Math.max(8, H - m.offsetHeight - 8) + 'px';
};

const nxRenderSettings10 = renderSettings;
renderSettings = function (el) {
  nxRenderSettings10(el);
  const br = $('#sec-browsing', el);
  if (!br) return;
  br.insertAdjacentHTML('afterend', `<section class="card" id="sec-developer"><h2>${icon('terminal')}Developer</h2><p class="d">Tools for people who build websites. The dev kit (Ctrl+Shift+D) works whether or not the button is in the toolbar.</p>
    ${optToggle('devToolbar', 'Dev kit button', 'Show the dev kit in the toolbar, next to plugins')}
    ${optToggle('jsonViewer', 'JSON viewer', 'Show API responses as a tree you can fold, search with Ctrl+F and copy paths from')}
    ${optToggle('devConsoleHello', 'Say hi in the console', 'When you open DevTools on a page, slop leaves a note in its console')}
  </section>`);
  $$('#sec-developer [data-key]', el).forEach(inp => inp.addEventListener('change', () => { S.settings[inp.dataset.key] = inp.checked; settingChanged(inp.dataset.key); }));
};

const nxSheet10 = nxShortcutSheet;
nxShortcutSheet = function () {
  nxSheet10();
  const col = [...$$('#kb-sheet .kb-col')].find(c => /Pages/.test(c.textContent));
  if (col) col.insertAdjacentHTML('beforeend', `<div class="kb-row"><span>Dev kit</span><span><kbd class="k">Ctrl</kbd><kbd class="k">Shift</kbd><kbd class="k">D</kbd></span></div>`);
};
SC['ctrl+/'] = () => nxShortcutSheet();
