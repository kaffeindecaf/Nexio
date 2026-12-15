'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio 2.8 — instant startup (restored tabs load when you open them),
   mouse gestures, a screenshot editor, a per-tab volume booster,
   automatic picture-in-picture, and "switch to tab" in the address bar
   ===================================================================== */

Object.assign(I, {
  gesture: '<path d="M4 18c3-8 6-10 9-6s4 2 7-6"/><path d="M17 6h3v3"/>',
  pen: '<path d="M4 20l4-1L19 8l-3-3L5 16z"/><path d="M14 7l3 3"/>',
  marker: '<path d="M9 15l-4 4h5l2-2"/><path d="M9 15l7-11 4 3-7 11z"/>',
  arrow: '<path d="M5 19L19 5M10 5h9v9"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1.5"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="8" ry="6"/>',
  textT: '<path d="M5 6V5h14v1M12 5v14M9 19h6"/>',
  blur: '<rect x="4" y="4" width="5" height="5"/><rect x="10" y="4" width="5" height="5" opacity=".5"/><rect x="4" y="10" width="5" height="5" opacity=".5"/><rect x="10" y="10" width="5" height="5"/><rect x="16" y="10" width="4" height="5" opacity=".5"/><rect x="10" y="16" width="5" height="4" opacity=".5"/>',
  crop: '<path d="M6 2v16h16M2 6h16v16"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
  boost: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l3-3M17 15l3 3M18 12h3"/>'
});
Object.assign(DEFAULT_SETTINGS, { gestures: true, autoPip: false });

const nxCreateView9 = createView;
createView = function (t, url) {
  nxCreateView9(t, url);
  const v = t.view;
  v.addEventListener('dom-ready', () => {
    if (t.google || isPdfUrl(v.getURL())) return;
    nxApplyVolume(t);
  });
};

/* ------------------------------------------------------------ 2. mouse gestures */
const NX_GESTURES = { L: ['back', 'Back'], R: ['fwd', 'Forward'], U: ['up', 'Top of page'], D: ['down', 'Bottom of page'], UD: ['reload', 'Reload'], DU: ['reload', 'Reload'], DR: ['x', 'Close tab'], DL: ['history', 'Reopen closed tab'], UR: ['fwd', 'Next tab'], UL: ['back', 'Previous tab'], RL: ['newtab', 'New tab'] };
api.on('guest-gesture', ({ id, stroke }) => {
  if (S.settings.gestures === false || !active?.ready || active.view.getWebContentsId() !== id) return;
  nxRunGesture(active, stroke);
});

function nxRunGesture(t, s) {
  const g = NX_GESTURES[s];
  if (!g) return;
  nxGestureBadge(g[0], g[1]);
  if (t !== active) return;
  const scroll = top => t.view.executeJavaScript(top ? 'scrollTo({ top: 0, behavior: "smooth" })' : 'scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" })').catch(() => {});
  const run = { U: () => scroll(true), D: () => scroll(false), L: goBack, R: goFwd, UD: () => reload(), DU: () => reload(), DR: () => closeTab(t), DL: reopenClosed, UR: () => cycleTab(1), UL: () => cycleTab(-1), RL: () => createTab() }[s];
  if (run) run();
  if (!S.settings.gesturesSeen) { S.settings.gesturesSeen = true; saveSettings(); setTimeout(() => toast('Mouse gestures: hold right-click and draw. ← back, → forward, ↓→ close tab, ↑↓ reload (Settings → Browsing)', 'ok', 6500), 500); }
}
function nxGestureBadge(ic, label) {
  $$('#gesture-badge').forEach(x => x.remove());
  const b = document.createElement('div');
  b.id = 'gesture-badge';
  b.innerHTML = `${icon(ic)}<span>${esc(label)}</span>`;
  $('#content').appendChild(b);
  setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), dur(300)); }, 650);
}

/* ------------------------------------------------------------ 3. screenshot editor */
SC['ctrl+shift+s'] = () => nxShotEditor();
takeScreenshot = function () { return nxShotEditor(); };
async function nxShotEditor() {
  if ($('#shot-ed')) return;
  const t = active;
  const id = t && !t.internal && t.ready ? t.view.getWebContentsId() : null;
  const r = await api.capture(id);
  if (r.error) return toast(r.error, 'err');
  const f = document.createElement('div'); f.className = 'shot-flash'; $('#content').appendChild(f); setTimeout(() => f.remove(), dur(700) + 50);
  const img = new Image();
  await new Promise(res => { img.onload = res; img.src = r.url; });
  const W = img.naturalWidth, H = img.naturalHeight;
  const COLORS = ['#ff3b5c', '#ffb300', '#2bd96b', '#2ab4ff', '#b47cff', '#ffffff', '#111111'];
  const TOOLS = [['crop', 'crop', 'Crop (C)'], ['pen', 'pen', 'Pen (P)'], ['marker', 'marker', 'Highlighter (H)'], ['arrow', 'arrow', 'Arrow (A)'], ['rect', 'rect', 'Box (R)'], ['ellipse', 'ellipse', 'Circle (O)'], ['text', 'textT', 'Text (T)'], ['blur', 'blur', 'Blur / hide (B)']];
  const st = { tool: 'arrow', color: '#ff3b5c', size: 2, items: [], redo: [], crop: null };
  const w = document.createElement('div');
  w.id = 'shot-ed';
  w.innerHTML = `<div class="se-bar">
      <div class="se-group">${TOOLS.map(([k, ic, tip]) => `<button class="se-tool ${k === st.tool ? 'on' : ''}" data-tool="${k}" title="${tip}">${icon(ic)}</button>`).join('')}</div>
      <div class="se-group">${COLORS.map(c => `<button class="se-col ${c === st.color ? 'on' : ''}" data-col="${c}" style="--c:${c}" title="${c}"></button>`).join('')}</div>
      <div class="se-group">${[1, 2, 3].map(s => `<button class="se-size ${s === st.size ? 'on' : ''}" data-size="${s}" title="${['Thin', 'Medium', 'Thick'][s - 1]}"><i style="width:${s * 4}px;height:${s * 4}px"></i></button>`).join('')}</div>
      <div class="se-group"><button class="icon-btn" data-a="undo" title="Undo (Ctrl+Z)">${icon('undo')}</button><button class="icon-btn" data-a="redo" title="Redo (Ctrl+Y)">${icon('redo')}</button></div>
      <span class="grow"></span>
      <span class="se-dim">${W} × ${H}</span>
      <button class="btn sm" data-a="copy">${icon('copy')}Copy</button><button class="btn sm" data-a="saveas">${icon('save')}Save as…</button><button class="btn sm primary" data-a="save">${icon('download')}Save</button><button class="icon-btn" data-a="close" title="Close (Esc)">${icon('x')}</button>
    </div>
    <div class="se-stage"><canvas class="se-cv" width="${W}" height="${H}"></canvas><input class="se-text" spellcheck="false" placeholder="Type, then Enter"></div>
    <div class="se-tip">Drag to draw · C to crop · Ctrl+C copy · Ctrl+S save · Esc close</div>`;
  hydrateIcons(w);
  document.body.appendChild(w);
  const cv = $('.se-cv', w), g = cv.getContext('2d'), txt = $('.se-text', w);
  const px = () => Math.max(2, Math.round(Math.max(W, H) / 900)) * [0, 2, 4, 7][st.size];
  const pixelate = (ctx, x, y, ww, hh) => {
    x = Math.round(Math.min(x, x + ww)); y = Math.round(Math.min(y, y + hh)); ww = Math.round(Math.abs(ww)); hh = Math.round(Math.abs(hh));
    if (ww < 2 || hh < 2) return;
    const cell = Math.max(8, Math.round(Math.max(W, H) / 120));
    const sm = document.createElement('canvas'); sm.width = Math.max(1, Math.ceil(ww / cell)); sm.height = Math.max(1, Math.ceil(hh / cell));
    const sg = sm.getContext('2d'); sg.imageSmoothingEnabled = true; sg.drawImage(img, x, y, ww, hh, 0, 0, sm.width, sm.height);
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(sm, 0, 0, sm.width, sm.height, x, y, ww, hh); ctx.restore();
  };
  const drawItem = (ctx, it) => {
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = it.color; ctx.lineWidth = it.w; ctx.lineCap = ctx.lineJoin = 'round';
    if (it.type === 'pen' || it.type === 'marker') {
      if (it.type === 'marker') { ctx.globalAlpha = .38; ctx.lineWidth = it.w * 4; ctx.lineCap = 'butt'; }
      ctx.beginPath(); it.pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
    } else if (it.type === 'rect') { ctx.strokeRect(it.x1, it.y1, it.x2 - it.x1, it.y2 - it.y1); }
    else if (it.type === 'ellipse') { ctx.beginPath(); ctx.ellipse((it.x1 + it.x2) / 2, (it.y1 + it.y2) / 2, Math.abs(it.x2 - it.x1) / 2, Math.abs(it.y2 - it.y1) / 2, 0, 0, 7); ctx.stroke(); }
    else if (it.type === 'arrow') {
      const a = Math.atan2(it.y2 - it.y1, it.x2 - it.x1), hd = it.w * 4 + 8;
      ctx.beginPath(); ctx.moveTo(it.x1, it.y1); ctx.lineTo(it.x2 - Math.cos(a) * hd * .6, it.y2 - Math.sin(a) * hd * .6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(it.x2, it.y2); ctx.lineTo(it.x2 - hd * Math.cos(a - .45), it.y2 - hd * Math.sin(a - .45)); ctx.lineTo(it.x2 - hd * Math.cos(a + .45), it.y2 - hd * Math.sin(a + .45)); ctx.closePath(); ctx.fill();
    } else if (it.type === 'text') {
      ctx.font = `700 ${it.w * 5 + 12}px "Segoe UI", sans-serif`; ctx.textBaseline = 'top';
      ctx.lineWidth = Math.max(3, it.w * 1.4); ctx.strokeStyle = it.color === '#111111' ? '#ffffff' : 'rgba(0,0,0,.65)'; ctx.strokeText(it.text, it.x1, it.y1); ctx.fillText(it.text, it.x1, it.y1);
    } else if (it.type === 'blur') pixelate(ctx, it.x1, it.y1, it.x2 - it.x1, it.y2 - it.y1);
    ctx.restore();
  };
  let live = null;
  const render = () => {
    g.clearRect(0, 0, W, H); g.drawImage(img, 0, 0);
    for (const it of st.items) drawItem(g, it);
    if (live && live.type !== 'crop') drawItem(g, live);
    const c = live && live.type === 'crop' ? live : st.crop;
    if (c) {
      const x = Math.min(c.x1, c.x2), y = Math.min(c.y1, c.y2), cw = Math.abs(c.x2 - c.x1), ch = Math.abs(c.y2 - c.y1);
      g.save(); g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.rect(0, 0, W, H); g.rect(x, y, cw, ch); g.fill('evenodd');
      g.setLineDash([10, 6]); g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, W / 800); g.strokeRect(x, y, cw, ch); g.restore();
    }
  };
  render();
  const at = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H]; };
  cv.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const [x, y] = at(e);
    if (st.tool === 'text') {
      const b = cv.getBoundingClientRect();
      txt.style.left = (e.clientX - w.getBoundingClientRect().left) + 'px'; txt.style.top = (e.clientY - w.getBoundingClientRect().top - 14) + 'px';
      txt.style.color = st.color; txt.classList.add('show'); txt.value = ''; txt.dataset.x = x; txt.dataset.y = y; txt.dataset.k = b.width / W;
      setTimeout(() => txt.focus(), 10);
      return;
    }
    try { cv.setPointerCapture(e.pointerId); } catch { }
    live = { type: st.tool, color: st.color, w: px(), x1: x, y1: y, x2: x, y2: y, pts: [[x, y]] };
  });
  cv.addEventListener('pointermove', e => {
    if (!live) return;
    const [x, y] = at(e);
    live.x2 = x; live.y2 = y;
    if (e.shiftKey && (live.type === 'rect' || live.type === 'ellipse')) { const s = Math.max(Math.abs(x - live.x1), Math.abs(y - live.y1)); live.x2 = live.x1 + Math.sign(x - live.x1) * s; live.y2 = live.y1 + Math.sign(y - live.y1) * s; }
    if (live.type === 'pen' || live.type === 'marker') live.pts.push([x, y]);
    render();
  });
  cv.addEventListener('pointerup', () => {
    if (!live) return;
    const it = live; live = null;
    const tiny = Math.abs(it.x2 - it.x1) < 4 && Math.abs(it.y2 - it.y1) < 4 && it.pts.length < 3;
    if (!tiny) {
      if (it.type === 'crop') { st.items.push({ type: 'crop', prev: st.crop }); st.crop = { x1: it.x1, y1: it.y1, x2: it.x2, y2: it.y2 }; }
      else st.items.push(it);
      st.redo = [];
    }
    render(); dim();
  });
  txt.onkeydown = e => {
    if (e.key === 'Enter' && txt.value.trim()) { st.items.push({ type: 'text', text: txt.value, color: st.color, w: px(), x1: +txt.dataset.x, y1: +txt.dataset.y }); st.redo = []; txt.classList.remove('show'); render(); }
    if (e.key === 'Escape' || e.key === 'Enter') { e.stopPropagation(); txt.classList.remove('show'); }
  };
  txt.onblur = () => txt.classList.remove('show');
  // crop entries live in the item list (as markers) so undo/redo works for them too
  const visibleItems = () => st.items.filter(i => i.type !== 'crop');
  const undo = () => { const it = st.items.pop(); if (!it) return; if (it.type === 'crop') { it.next = st.crop; st.crop = it.prev; } st.redo.push(it); render(); dim(); };
  const redo = () => { const it = st.redo.pop(); if (!it) return; if (it.type === 'crop') st.crop = it.next; st.items.push(it); render(); dim(); };
  const dim = () => { const c = st.crop; $('.se-dim', w).textContent = c ? `${Math.round(Math.abs(c.x2 - c.x1))} × ${Math.round(Math.abs(c.y2 - c.y1))}` : `${W} × ${H}`; };
  const exportPng = () => {
    const c = st.crop, x = c ? Math.round(Math.min(c.x1, c.x2)) : 0, y = c ? Math.round(Math.min(c.y1, c.y2)) : 0;
    const ew = c ? Math.max(1, Math.round(Math.abs(c.x2 - c.x1))) : W, eh = c ? Math.max(1, Math.round(Math.abs(c.y2 - c.y1))) : H;
    const out = document.createElement('canvas'); out.width = ew; out.height = eh;
    const o = out.getContext('2d'); o.translate(-x, -y); o.drawImage(img, 0, 0); for (const it of visibleItems()) drawItem(o, it);
    return out.toDataURL('image/png');
  };
  const close = () => { w.classList.add('out'); removeEventListener('keydown', key, true); setTimeout(() => w.remove(), dur(220)); };
  const act = async a => {
    if (a === 'undo') return undo();
    if (a === 'redo') return redo();
    if (a === 'close') return close();
    if (a === 'copy') { await api.imageCopy(exportPng()); toast('Screenshot copied', 'ok'); return close(); }
    if (a === 'save' || a === 'saveas') {
      const res = await api.imageSave(exportPng(), a === 'saveas');
      if (!res) return;
      close();
      nxToast('Screenshot saved', 'ok', [{ label: 'Show', run: () => api.showFile(res.file) }]);
    }
  };
  const pick = k => { st.tool = k; $$('[data-tool]', w).forEach(b => b.classList.toggle('on', b.dataset.tool === k)); cv.dataset.tool = k; };
  $$('[data-tool]', w).forEach(b => b.onclick = () => pick(b.dataset.tool));
  $$('[data-col]', w).forEach(b => b.onclick = () => { st.color = b.dataset.col; $$('[data-col]', w).forEach(x => x.classList.toggle('on', x === b)); });
  $$('[data-size]', w).forEach(b => b.onclick = () => { st.size = +b.dataset.size; $$('[data-size]', w).forEach(x => x.classList.toggle('on', x === b)); });
  $$('[data-a]', w).forEach(b => b.onclick = () => act(b.dataset.a));
  const key = e => {
    if (document.activeElement === txt) return;
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close(); }
    if (e.ctrlKey && k === 'z') { e.preventDefault(); return undo(); }
    if (e.ctrlKey && k === 'y') { e.preventDefault(); return redo(); }
    if (e.ctrlKey && k === 'c') { e.preventDefault(); return act('copy'); }
    if (e.ctrlKey && k === 's') { e.preventDefault(); return act(e.shiftKey ? 'saveas' : 'save'); }
    const map = { c: 'crop', p: 'pen', h: 'marker', a: 'arrow', r: 'rect', o: 'ellipse', t: 'text', b: 'blur' };
    if (!e.ctrlKey && !e.altKey && map[k]) { e.preventDefault(); e.stopPropagation(); pick(map[k]); }
  };
  addEventListener('keydown', key, true);
  pick(st.tool);
}

/* ------------------------------------------------------------ 4. per-tab volume booster (0-300 %) */
const NX_VOL_JS = v => `(() => {
  const want = ${v};
  if (!window.__nxVol) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return 'noaudio';
    window.__nxVol = { ctx: null, gain: null, wired: new WeakSet() };
  }
  const S = window.__nxVol;
  S.value = want;
  const media = [...document.querySelectorAll('video, audio')];
  for (const m of media) {
    // cross-origin media without CORS goes silent through Web Audio, so those only get 0-100 %
    const src = m.currentSrc || m.src || '';
    const sameOrigin = !src || src.startsWith('blob:') || src.startsWith('data:') || new URL(src, location.href).origin === location.origin || m.crossOrigin;
    if (want > 1 && sameOrigin && !S.wired.has(m)) {
      try {
        if (!S.ctx) { S.ctx = new (window.AudioContext || window.webkitAudioContext)(); S.gain = S.ctx.createGain(); S.gain.connect(S.ctx.destination); }
        S.ctx.createMediaElementSource(m).connect(S.gain); S.wired.add(m);
      } catch (e) { }
    }
    if (S.wired.has(m)) { m.volume = 1; } else m.volume = Math.min(1, want);
  }
  if (S.gain) { S.gain.gain.value = want; if (S.ctx.state === 'suspended') S.ctx.resume(); }
  return 'ok';
})()`;
function nxApplyVolume(t) {
  if (!t || !t.view || !t.ready || t.vol == null || t.vol === 1) return;
  t.view.executeJavaScript(NX_VOL_JS(t.vol), true).catch(() => { });
}
const nxMediaHub9 = nxMediaHub;
nxMediaHub = async function () {
  await nxMediaHub9();
  const el = openPop && openPop.el;
  if (!el || !el.classList.contains('mhpop')) return;
  const list = nxMediaTabs();
  $$('.mh-row', el).forEach(row => {
    const t = list[+row.dataset.i];
    if (!t) return;
    const v = Math.round((t.vol == null ? 1 : t.vol) * 100);
    row.insertAdjacentHTML('afterend', `<div class="mh-vol">${icon('boost')}<input type="range" min="0" max="300" step="5" value="${v}"><b>${v}%</b></div>`);
    const box = row.nextElementSibling, r = $('input', box), out = $('b', box);
    hydrateIcons(box);
    r.oninput = () => { t.vol = +r.value / 100; out.textContent = r.value + '%'; out.classList.toggle('hot', +r.value > 100); t.view.executeJavaScript(NX_VOL_JS(t.vol), true).catch(() => { }); };
  });
  const pipRow = document.createElement('label');
  pipRow.className = 'mh-pip';
  pipRow.innerHTML = `<span>${icon('pip')}Picture-in-picture when I switch tabs</span><span class="switch"><input type="checkbox" ${S.settings.autoPip ? 'checked' : ''}><b></b></span>`;
  $('.mh', el).appendChild(pipRow);
  $('input', pipRow).onchange = e => { S.settings.autoPip = e.target.checked; saveSettings(); };
};

/* ------------------------------------------------------------ 5. automatic picture-in-picture when you leave a playing video */
const NX_PIP_ON = `(async () => { const v = [...document.querySelectorAll('video')].filter(v => !v.paused && v.readyState > 1 && v.clientWidth > 150).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]; if (!v || document.pictureInPictureElement) return 'no'; v.disablePictureInPicture = false; await v.requestPictureInPicture(); window.__nxAutoPip = 1; return 'on'; })()`;
const NX_PIP_OFF = `(async () => { if (window.__nxAutoPip && document.pictureInPictureElement) { window.__nxAutoPip = 0; await document.exitPictureInPicture(); return 'off'; } return 'no'; })()`;
const nxActivate9 = activate;
activate = function (t) {
  const prev = active;
  nxActivate9(t);
  if (!S.settings || !S.settings.autoPip || prev === t) return;
  if (prev && prev.view && prev.ready && prev.audible && !prev.closing) prev.view.executeJavaScript(NX_PIP_ON, true).catch(() => { });
  if (t && t.view && t.ready) t.view.executeJavaScript(NX_PIP_OFF, true).catch(() => { });
};

/* ------------------------------------------------------------ settings + palette */
const nxRenderSettings9 = renderSettings;
renderSettings = function (el) {
  nxRenderSettings9(el);
  const s = S.settings;
  const br = $('#sec-browsing', el);
  if (br) {
    const opt = (id, title, desc, on) => `<div class="opt"><div class="ol"><b>${title}</b><small>${desc}</small></div><div class="oc"><label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><b></b></label></div></div>`;
    br.insertAdjacentHTML('beforeend', opt('nx-gest', 'Mouse gestures', 'Hold right-click and draw: ← back, → forward, ↓→ close tab, ↓← reopen tab, ↑↓ reload, ↑→ / ↑← next / previous tab.', s.gestures !== false)
      + opt('nx-pip', 'Automatic picture-in-picture', 'A playing video pops out into a mini player when you switch to another tab.', !!s.autoPip));
    $('#nx-gest', el).onchange = e => { s.gestures = e.target.checked; saveSettings(); toast(e.target.checked ? 'Mouse gestures on (reload open pages to use them there)' : 'Mouse gestures off'); };
    $('#nx-pip', el).onchange = e => { s.autoPip = e.target.checked; saveSettings(); };
  }
};
const nxPalette9 = paletteCommands;
paletteCommands = function () {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  return [...nxPalette9(), c('Screenshot & annotate', 'camera', 'Ctrl+Shift+S', nxShotEditor), c(S.settings.autoPip ? 'Turn off automatic picture-in-picture' : 'Turn on automatic picture-in-picture', 'pip', '', () => { S.settings.autoPip = !S.settings.autoPip; saveSettings(); toast('Automatic picture-in-picture ' + (S.settings.autoPip ? 'on' : 'off'), 'ok'); }),
    c(S.settings.gestures !== false ? 'Turn off mouse gestures' : 'Turn on mouse gestures', 'gesture', '', () => { S.settings.gestures = S.settings.gestures === false; saveSettings(); toast('Mouse gestures ' + (S.settings.gestures ? 'on' : 'off'), 'ok'); })];
};
