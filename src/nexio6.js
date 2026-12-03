'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio 2.6 — Lagoon, Plaza, Deep Wave and Pocket themes with their own
   animated scenes, tab tear-off into new windows, a brand new setup
   wizard, focus sessions, tab snooze, colour picker, duplicate-tab finder
   ===================================================================== */

Object.assign(I, {
  window: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/>',
  tearoff: '<rect x="3" y="7" width="12" height="13" rx="2"/><path d="M9 3h10a2 2 0 0 1 2 2v10M13 11l8-8M15 3h6v6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  snooze: '<path d="M12 7v5l3 2"/><circle cx="12" cy="13" r="8"/><path d="M4 4 2 6M20 4l2 2"/>',
  pipette: '<path d="M14.5 4.5a2.1 2.1 0 0 1 3 0l2 2a2.1 2.1 0 0 1 0 3L17 12l-5-5z"/><path d="M12 7 4.5 14.5a2 2 0 0 0-.5 1V20h4.5a2 2 0 0 0 1-.5L17 12"/>',
  wave: '<path d="M2 12c2.5-3 5-3 7.5 0s5 3 7.5 0 3.5-2 5-1M2 17c2.5-3 5-3 7.5 0s5 3 7.5 0 3.5-2 5-1"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>'
});
Object.assign(DEFAULT_SETTINGS, {
  userName: '', snoozed: [], focusUntil: 0, focusMinutes: 25,
  focusSites: ['youtube.com', 'tiktok.com', 'instagram.com', 'reddit.com', 'x.com', 'twitter.com', 'facebook.com', 'twitch.tv', 'netflix.com']
});

/* ------------------------------------------------------------ new themes (original names, original art) */
Object.assign(THEMES, {
  lagoon: { name: 'Lagoon', bg: '#03161d', panel: '#062530', panel2: '#0a3340', border: '#125463', text: '#e9fffb', muted: '#7fb9b8', accent: '#2fe6c8', style: 'lagoon' },
  plaza: { name: 'Plaza', bg: '#eef1f4', panel: '#ffffff', panel2: '#e7ebef', border: '#cfd6dd', text: '#3a4047', muted: '#8a939b', accent: '#2fb5f5', style: 'plaza' },
  deepwave: { name: 'Deep Wave', bg: '#020a22', panel: '#05133a', panel2: '#0a1c4c', border: '#1a3270', text: '#eaf1ff', muted: '#8aa0d4', accent: '#4fa3ff', style: 'wave' },
  pocket: { name: 'Pocket 8-bit', bg: '#0f2a10', panel: '#173a17', panel2: '#21501f', border: '#3e6e2a', text: '#d6ea8a', muted: '#8fae4c', accent: '#b4d828', style: 'pocket' }
});
Object.assign(THEME_STYLES, { lagoon: 'lagoon', plaza: 'plaza', deepwave: 'wave', pocket: 'pocket' });

// which animated scene a theme gets when the live wallpaper is on "Auto"
nxLiveKind = function () {
  const s = S.settings;
  if (s.perfMode === 'extreme' || +s.animSpeed === 0) return null;
  const k = s.liveWallpaper || 'auto';
  if (k === 'off') return null;
  if (k !== 'auto') return k;
  const b = document.body.classList;
  if (b.contains('th-vice')) return 'synthwave';
  if (b.contains('th-lagoon')) return 'lagoon';
  if (b.contains('th-plaza')) return 'plaza';
  if (b.contains('th-wave')) return 'deepwave';
  if (b.contains('th-p5') || b.contains('th-pocket')) return null;
  return 'constellation';
};

/* ------------------------------------------------------------ their animated scenes */
if (typeof FX === 'object' && FX.register) {
  const R = FX.rnd;
  // Lagoon: tropical sun, drifting clouds, a palm island, rolling turquoise waves with foam and glitter
  FX.register('lagoon', (st, g, w, h, t) => {
    const hz = h * .56;
    if (!st.init) {
      st.init = 1;
      st.clouds = Array.from({ length: 6 }, () => ({ x: R(0, w), y: R(h * .06, hz * .55), s: R(.08, .22), r: R(28, 60) }));
      st.glit = Array.from({ length: 70 }, () => ({ x: R(0, 1), y: R(0, 1), ph: R(0, 7), w: R(6, 22) }));
      st.birds = Array.from({ length: 3 }, (_, i) => ({ x: R(0, w), y: R(h * .1, hz * .5), s: R(.3, .55), ph: R(0, 7), k: i }));
    }
    g.clearRect(0, 0, w, h);
    // sun + halo
    const sx = w * .74, sy = hz * .42, sr = Math.min(w, h) * .07;
    const halo = g.createRadialGradient(sx, sy, sr * .6, sx, sy, sr * 5);
    halo.addColorStop(0, 'rgba(255, 244, 200, .55)'); halo.addColorStop(1, 'rgba(255, 244, 200, 0)');
    g.fillStyle = halo; g.beginPath(); g.arc(sx, sy, sr * 5, 0, 7); g.fill();
    g.fillStyle = '#fff6d6'; g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.fill();
    // clouds
    for (const c of st.clouds) {
      c.x += c.s; if (c.x - c.r * 3 > w) c.x = -c.r * 3;
      g.fillStyle = 'rgba(255,255,255,.75)';
      g.beginPath(); g.ellipse(c.x, c.y, c.r * 1.6, c.r * .45, 0, 0, 7); g.ellipse(c.x - c.r * .7, c.y + 4, c.r * .9, c.r * .38, 0, 0, 7); g.ellipse(c.x + c.r * .5, c.y - c.r * .22, c.r * .8, c.r * .45, 0, 0, 7); g.fill();
    }
    // birds
    g.strokeStyle = 'rgba(10, 60, 70, .7)'; g.lineWidth = 1.8; g.lineCap = 'round';
    for (const b of st.birds) {
      b.x += b.s; if (b.x > w + 40) { b.x = -40; b.y = R(h * .1, hz * .5); }
      const f = Math.sin(t / 200 + b.ph) * 4, z = 7 + b.k * 2;
      g.beginPath(); g.moveTo(b.x - z, b.y - f); g.quadraticCurveTo(b.x - z / 2, b.y - 3, b.x, b.y); g.quadraticCurveTo(b.x + z / 2, b.y - 3, b.x + z, b.y - f); g.stroke();
    }
    // island with palms on the horizon
    const ix = w * .16, iw = Math.min(260, w * .2);
    g.fillStyle = '#f3dca4'; g.beginPath(); g.ellipse(ix, hz + 2, iw / 2, 10, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#2e9f6b'; g.beginPath(); g.ellipse(ix + 6, hz - 2, iw * .36, 16, 0, Math.PI, 0); g.fill();
    const palm = (px, ph, lean) => {
      const sway = Math.sin(t / 1300 + ph) * 4;
      g.strokeStyle = '#6b4a2b'; g.lineWidth = 5; g.beginPath(); g.moveTo(px, hz - 4); g.quadraticCurveTo(px + lean * .5, hz - ph * .5, px + lean + sway, hz - ph); g.stroke();
      g.strokeStyle = '#1f7d4f'; g.lineWidth = 4;
      for (let k = 0; k < 6; k++) {
        const a = -Math.PI / 2 + (k - 2.5) * .55, L = 34 + (k % 2) * 8;
        const tx = px + lean + sway, ty = hz - ph;
        g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * L * .6, ty + Math.sin(a) * L * .4 - 8, tx + Math.cos(a) * L, ty + Math.sin(a) * L * .5 + 14 + sway * .3); g.stroke();
      }
    };
    palm(ix - 20, 70, -18); palm(ix + 26, 92, 14);
    // sea layers, back to front
    const layers = [['rgba(24, 196, 200, .55)', 6, 380, 2600, 0], ['rgba(16, 170, 190, .6)', 10, 300, 2100, 1.2], ['rgba(10, 130, 160, .7)', 14, 240, 1700, 2.4], ['rgba(6, 92, 128, .85)', 18, 200, 1400, 3.6]];
    layers.forEach(([col, amp, len, sp, ph], i) => {
      const base = hz + (h - hz) * (.08 + i * .2);
      g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 10) g.lineTo(x, base + Math.sin(x / len * 6 + t / sp + ph) * amp + Math.sin(x / 70 + t / 900 + ph) * amp * .25);
      g.lineTo(w, h); g.closePath(); g.fill();
      // foam line on each crest
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.beginPath();
      for (let x = 0; x <= w; x += 10) { const y = base + Math.sin(x / len * 6 + t / sp + ph) * amp + Math.sin(x / 70 + t / 900 + ph) * amp * .25; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    });
    // sun glitter on the water
    for (const p of st.glit) {
      const y = hz + 6 + p.y * (h - hz) * .7, spread = 30 + p.y * w * .25;
      const a = Math.max(0, Math.sin(t / 300 + p.ph)) * (1 - p.y * .8) * .9;
      g.fillStyle = `rgba(255, 252, 230, ${a})`;
      g.fillRect(sx + (p.x - .5) * spread * 2 - p.w / 2, y, p.w * (1 - p.y * .5), 2);
    }
  });

  // Plaza: soft floating bubbles and slowly drifting light rings on white
  FX.register('plaza', (st, g, w, h, t) => {
    if (!st.b) st.b = Array.from({ length: 26 }, () => ({ x: R(0, w), y: R(0, h), r: R(8, 46), s: R(.15, .5), ph: R(0, 7) }));
    g.clearRect(0, 0, w, h);
    for (const b of st.b) {
      b.y -= b.s; b.x += Math.sin(t / 1800 + b.ph) * .25;
      if (b.y < -60) { b.y = h + 60; b.x = R(0, w); }
      const grd = g.createRadialGradient(b.x - b.r * .35, b.y - b.r * .35, b.r * .1, b.x, b.y, b.r);
      grd.addColorStop(0, 'rgba(255,255,255,.95)'); grd.addColorStop(.7, 'rgba(120, 205, 255, .16)'); grd.addColorStop(1, 'rgba(47, 181, 245, .32)');
      g.fillStyle = grd; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(47, 181, 245, .12)'; g.lineWidth = 2;
    for (let k = 0; k < 3; k++) { const r = ((t / 30 + k * 220) % 660); g.globalAlpha = 1 - r / 660; g.beginPath(); g.arc(w / 2, h * .42, r, 0, 7); g.stroke(); }
    g.globalAlpha = 1;
  });

  // Deep Wave: flowing ribbons of light over deep blue, with floating dust
  FX.register('deepwave', (st, g, w, h, t) => {
    if (!st.d) st.d = Array.from({ length: 80 }, () => ({ x: R(0, w), y: R(0, h), r: R(.5, 1.8), s: R(.05, .3), ph: R(0, 7) }));
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    const ribbons = [[h * .58, 70, 'rgba(79, 163, 255, ', 0, 26], [h * .64, 54, 'rgba(140, 200, 255, ', 2, 20], [h * .7, 40, 'rgba(60, 120, 255, ', 4, 16]];
    for (const [base, amp, col, ph, lines] of ribbons) {
      for (let k = 0; k < lines; k++) {
        const off = k * 2.2, a = .05 + .11 * Math.sin(k / lines * Math.PI);
        g.strokeStyle = col + a + ')'; g.lineWidth = 1.2;
        g.beginPath();
        for (let x = -20; x <= w + 20; x += 14) {
          const y = base + off + Math.sin(x / 260 + t / 2400 + ph + k * .04) * amp + Math.sin(x / 120 - t / 1700 + ph) * amp * .3;
          x < 0 ? g.moveTo(x, y) : g.lineTo(x, y);
        }
        g.stroke();
      }
    }
    for (const p of st.d) {
      p.y -= p.s; p.x += Math.sin(t / 2000 + p.ph) * .15;
      if (p.y < -5) { p.y = h + 5; p.x = R(0, w); }
      g.fillStyle = `rgba(190, 220, 255, ${.25 + .5 * Math.abs(Math.sin(t / 900 + p.ph))})`;
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  });
}

/* ------------------------------------------------------------ greeting with your name */
const nxRenderNewTab6 = renderNewTab;
renderNewTab = function (el) {
  nxRenderNewTab6(el);
  const s = S.settings, gr = $('.nt-greet', el);
  if (!gr || !s.userName || (s.greeting && s.greeting !== 'Welcome back')) return;
  const hr = new Date().getHours();
  const part = hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  gr.textContent = `${part}, ${s.userName}`;
};

/* ------------------------------------------------------------ windows: new window, tear-off, sync between windows */
async function nxNewWindow(urls, incognito) { await api.newWindow({ urls: urls || [], incognito: !!incognito }); }
function nxTabUrl(t) { return t.internal ? 'emi://' + t.internal : t.url || 'emi://newtab'; }
async function nxMoveTabToWindow(t, at, targetId) {
  if (!t || t.closing) return;
  if (t.google) return toast('Google session tabs stay in their original window');
  const url = nxTabUrl(t);
  if (targetId) await api.sendTab(targetId, url, t.incognito);
  else {
    if (tabs.length === 1 && !at) return toast('This is already the only tab in its window');
    await api.newWindow({ urls: [url], incognito: t.incognito, x: at ? at.x - 160 : undefined, y: at ? at.y - 18 : undefined });
  }
  const last = tabs.length === 1;
  closeTab(t);
  if (!t.incognito && S.closed.length && S.closed[S.closed.length - 1].url === t.url) S.closed.pop(); // moved, not closed
  if (last && targetId) api.win('close');
}
// dragging a tab out of the window opens it in a new one (or drops it into another Nexio window)
document.addEventListener('dragend', async e => {
  const el = e.target && e.target.closest && e.target.closest('#tabs .tab');
  if (!el) return;
  const t = tabs.find(x => x.el === el);
  if (!t) return;
  let p;
  try { p = await api.cursor(); } catch { return; }
  const pad = 30;
  const inside = p.x >= screenX - pad && p.x <= screenX + outerWidth + pad && p.y >= screenY - pad && p.y <= screenY + outerHeight + pad;
  if (inside) return;
  const others = await api.winList().catch(() => []);
  const target = others.find(o => p.x >= o.bounds.x && p.x <= o.bounds.x + o.bounds.width && p.y >= o.bounds.y && p.y <= o.bounds.y + o.bounds.height);
  if (!target && tabs.length === 1) return;
  nxMoveTabToWindow(t, p, target && target.id);
}, true);
api.on('store-sync', d => {
  if (!d || !S.settings) return;
  const { key, value } = d;
  if (key === 'settings' && value) {
    const theme = S.settings.theme;
    S.settings = deepMerge(clone(DEFAULT_SETTINGS), value);
    applySettings();
    if (typeof nxApplyVTabs === 'function') nxApplyVTabs();
    if (active && active.internal && (theme !== S.settings.theme || active.internal !== 'settings')) renderInternal(active.internal);
  } else if (key === 'bookmarks') { loadBookmarkLibrary(value); renderBookmarksBar(); updateNav(); refreshBookmarkLibrary(); }
  else if (key === 'history' && Array.isArray(value)) S.history = value;
});
const nxTabMenu6 = tabMenu;
tabMenu = function (t, e) {
  nxTabMenu6(t, e);
  const m = openPop && openPop.el;
  if (!m) return;
  const mk = (ic, label, run) => { const b = document.createElement('button'); b.className = 'mi'; b.innerHTML = `${icon(ic)}<span>${esc(label)}</span>`; b.onclick = () => { closePop(); run(); }; return b; };
  const dup = [...$$('.mi', m)].find(b => /Duplicate/.test(b.textContent));
  const add = [];
  if (tabs.length > 1) add.push(mk('tearoff', 'Move to new window', () => nxMoveTabToWindow(t, null)));
  if (!t.internal && !t.google && !t.incognito && /^https?:/.test(t.url || '') && !t.pinned) add.push(mk('snooze', 'Snooze tab…', () => setTimeout(() => nxSnoozeMenu(t, e), 40)));
  api.winList().then(list => {
    if (!m.isConnected) return;
    list.slice(0, 4).forEach((w, i) => { const b = mk('window', `Move to window ${i + 2}`, () => nxMoveTabToWindow(t, null, w.id)); (add[0] || dup || $('.mi', m)).after(b); });
  }).catch(() => { });
  if (dup) add.reverse().forEach(b => dup.after(b));
};

/* ------------------------------------------------------------ tab snooze */
function nxSnoozeMenu(t, e) {
  const now = new Date(), at = (h, addDays = 0) => { const d = new Date(now); d.setDate(d.getDate() + addDays); d.setHours(h, 0, 0, 0); return d.getTime(); };
  const eve = at(18) > now.getTime() + 30 * 60000 ? at(18) : null;
  const opts = [['In 1 hour', now.getTime() + 3600000], ['In 3 hours', now.getTime() + 3 * 3600000], ...(eve ? [['This evening (18:00)', eve]] : []), ['Tomorrow morning (9:00)', at(9, 1)], ['Next week', at(9, 7)]];
  showMenu(null, opts.map(([label, until]) => ({ icon: 'snooze', label, run: () => nxSnooze(t, until, label) })), { at: { x: e.clientX, y: e.clientY } });
}
function nxSnooze(t, until, label) {
  if (t.google || t.incognito) return;
  const s = S.settings;
  s.snoozed = [...(s.snoozed || []), { url: t.url, title: t.title, until }];
  saveSettings();
  closeTab(t);
  if (S.closed.length && S.closed[S.closed.length - 1].url === t.url) S.closed.pop();
  nxToast(/^In /.test(label) ? `Snoozed for ${label.slice(3)}` : `Snoozed until ${label.charAt(0).toLowerCase() + label.slice(1)}`, 'ok', [{ label: 'Undo', run: () => { s.snoozed = s.snoozed.filter(x => !(x.url === t.url && x.until === until)); saveSettings(); createTab(t.url, { afterActive: true }); } }]);
}
setInterval(() => {
  const s = S.settings;
  if (!s || !(s.snoozed || []).length || (S.win && S.win.secondary)) return;
  const now = Date.now(), due = s.snoozed.filter(x => x.until <= now);
  if (!due.length) return;
  s.snoozed = s.snoozed.filter(x => x.until > now); saveSettings();
  due.forEach(x => createTab(x.url, { background: true }));
  nxToast(due.length === 1 ? `Your snoozed tab is back: ${due[0].title || hostOf(due[0].url)}` : `${due.length} snoozed tabs are back`, 'ok', [{ label: 'Show', run: () => { const t = tabs.find(x => x.url === due[0].url); t && activate(t); } }], 8000);
}, 30000);

/* ------------------------------------------------------------ focus sessions: a timer that blocks distracting sites */
function nxFocusLeft() { return Math.max(0, (+S.settings.focusUntil || 0) - Date.now()); }
function nxFocusCountdown(left) {
  if (!left) return 'Start a session';
  const seconds = Math.ceil(left / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
function nxFocusBlocked(t) {
  if (!t || t.internal || !nxFocusLeft()) return false;
  const h = hostOf(t.url || '');
  return !!h && (S.settings.focusSites || []).some(d => h === d || h.endsWith('.' + d));
}
function nxFocusStart(min) {
  S.settings.focusMinutes = min;
  S.settings.focusUntil = Date.now() + min * 60000;
  saveSettings(); nxFocusTick();
  toast(`Focus session on for ${min} minutes — distracting sites are blocked`, 'ok', 3200, 'focus');
}
function nxFocusStop(done) {
  S.settings.focusUntil = 0; saveSettings(); nxFocusTick();
  if (done) { nxToast('Focus session complete. Nice work!', 'ok', [{ label: 'Another one', run: () => nxFocusStart(+S.settings.focusMinutes || 25) }], 9000); if (typeof nxConfetti === 'function') nxConfetti(); }
  else toast('Focus session ended', '', 2600, 'focus');
}
function nxFocusMenu(anchor) {
  if (nxFocusLeft()) return nxFocusStop(false);
  const el = popover(anchor || $('#btn-menu'), `<div class="fc"><h4>${icon('target')}Focus session</h4><p>Blocks ${(S.settings.focusSites || []).slice(0, 4).join(', ')}${(S.settings.focusSites || []).length > 4 ? '…' : ''} until the timer ends.</p>
    <div class="fc-opts">${[15, 25, 50, 90].map(m => `<button class="fc-o ${+S.settings.focusMinutes === m ? 'on' : ''}" data-m="${m}"><b>${m}</b><small>min</small></button>`).join('')}</div>
    <label class="fc-sites"><small>Blocked sites (comma separated)</small><input class="inp" id="fc-sites" value="${esc((S.settings.focusSites || []).join(', '))}" spellcheck="false"></label></div>`, { cls: 'fcpop' });
  $('#fc-sites', el).onchange = e => { S.settings.focusSites = e.target.value.split(/[\s,]+/).map(x => x.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')).filter(Boolean); saveSettings(); };
  $$('[data-m]', el).forEach(b => b.onclick = () => { $('#fc-sites', el).dispatchEvent(new Event('change')); closePop(); nxFocusStart(+b.dataset.m); });
}
function nxFocusTick() {
  const left = nxFocusLeft();
  const detail = $('#nt-focus-detail');
  if (detail) detail.textContent = nxFocusCountdown(left);
  let chip = $('#focus-chip');
  if (left && !chip) {
    chip = document.createElement('button');
    chip.id = 'focus-chip';
    chip.title = 'Focus session — click to end it';
    chip.onclick = () => nxFocusStop(false);
    $('#statusbar').prepend(chip);
  }
  if (chip) {
    if (!left) chip.remove();
    else chip.innerHTML = `${icon('target')}<span>${nxFocusCountdown(left)}</span><i style="width:${(100 - left / ((+S.settings.focusMinutes || 25) * 600)).toFixed(1)}%"></i>`;
  }
  if (!left && +S.settings.focusUntil) return nxFocusStop(true);
  // the shield over blocked sites
  let sh = $('#focus-shield');
  const blocked = nxFocusBlocked(active);
  if (blocked && !sh) {
    sh = document.createElement('div');
    sh.id = 'focus-shield';
    $('#content').appendChild(sh);
    try { active.view && active.view.executeJavaScript('document.querySelectorAll("video,audio").forEach(m => m.pause())', false).catch(() => { }); } catch { }
  }
  if (sh && !blocked) sh.remove();
  if (sh && blocked) {
    const m = Math.ceil(left / 60000);
    const host = hostOf(active.url);
    if (sh.dataset.h !== host + m) {
      sh.dataset.h = host + m;
      sh.innerHTML = `<div class="fs-card"><div class="fs-ring">${icon('target')}</div><h2>Stay focused</h2><p><b>${esc(host)}</b> is blocked for ${m} more minute${m === 1 ? '' : 's'}.</p><div class="row"><button class="btn" data-f="back">${icon('back')}Go back</button><button class="btn" data-f="end">End session</button></div></div>`;
      hydrateIcons(sh);
      $('[data-f=back]', sh).onclick = () => { if (canBack(active)) goBack(); else navigate(active, 'emi://newtab'); };
      $('[data-f=end]', sh).onclick = () => nxFocusStop(false);
    }
  }
}
setInterval(() => { if (S.settings) nxFocusTick(); }, 1000);
const nxUpdateTab6 = updateTab;
updateTab = function (t) { nxUpdateTab6(t); if (t === active && S.settings && +S.settings.focusUntil) nxFocusTick(); };

/* ------------------------------------------------------------ colour picker + duplicate tabs */
async function nxEyedropper() {
  if (!('EyeDropper' in window)) return toast('The colour picker isn’t available here');
  try {
    const r = await new EyeDropper().open();
    await navigator.clipboard.writeText(r.sRGBHex);
    const t = nxToast(`Copied ${r.sRGBHex}`, 'ok', [{ label: 'Use as accent', run: () => { S.settings.colors = { ...S.settings.colors, accent: r.sRGBHex }; settingChanged('colors'); saveSettings(); } }]);
    const sw = document.createElement('i'); sw.className = 'swatch'; sw.style.background = r.sRGBHex; t.prepend(sw);
  } catch { }
}
const nxCreateTab6 = createTab;
createTab = function (url, o = {}) {
  const t = nxCreateTab6(url, o);
  // opening a page you already have open? offer to jump to it instead
  if (o.dupCheck !== false && typeof url === 'string' && /^https?:/.test(url) && !o.background) {
    const twin = tabs.find(x => x !== t && !x.closing && x.url === url && x.incognito === t.incognito && x.google === t.google);
    if (twin) nxToast('This page is already open in another tab', '', [{ label: 'Switch to it', run: () => { closeTab(t); activate(twin); } }], 5000);
  }
  return t;
};

/* ------------------------------------------------------------ first-run feature tour
   A non-modal guided panel that shows off the Nexio-only features and lets you
   actually try each one live (Try it fires the real action). Runs once after setup,
   and can be replayed from the command palette. */
function nxFirstRunTour(onDone) {
  if ($('#first-run-tour')) return;
  const s = S.settings;
  const feat = (ic, title, key, body, tryObj) => ({ kind: 'feature', ic, title, key, body, try: tryObj });
  const steps = [
    {
      kind: 'hero', render: () => `<div class="nxt-logo">${logoSvg()}</div>
        <h2>Welcome to Nexio</h2>
        <p>You’re all set up. Here are the things Nexio does that your old browser didn’t — hit <b>Try&nbsp;it</b> on any of them and watch it happen.</p>`
    },
    feat('network', 'Site graph', 'Ctrl+Alt+G',
      'Every page you open joins a live map that shows how the sites you browse link together — perfect for retracing your steps out of a rabbit hole.',
      { label: 'Open the graph', run: () => nxToggleSiteGraph() }),
    feat('command', 'Command palette', 'Ctrl+Shift+P',
      'One box for everything: jump to a tab, flip a setting, or run any action just by typing its name. The fastest way around Nexio.',
      { label: 'Open the palette', run: () => openPalette() }),
    feat('bookmark', 'A real bookmarks library', 'Ctrl+Shift+O',
      'Folders, drag-and-drop and instant search — not a cramped little dropdown. Press <kbd class="k">Ctrl+D</kbd> any time to save the page you’re on.',
      { label: 'Open bookmarks', run: () => openBookmarkLibrary() }),
    feat('palette', 'Themes that restyle everything', 'Ctrl+Shift+→',
      'Dozens of themes, each with its own animated new-tab page. Cycle through them and the whole browser changes instantly.',
      { label: 'Next theme', keep: true, run: () => cycleTheme(1) }),
    feat('sidebar', 'Apps in the sidebar', '',
      'Dock ChatGPT, WhatsApp, Discord and a notepad beside any page, so you never lose your place switching tabs.',
      { label: 'Show the sidebar', run: () => { s.sidebar = true; saveSettings(); if (typeof nxRenderSidebar === 'function') nxRenderSidebar(); } }),
    feat('shieldcheck', 'Built-in proxy & Tor', '',
      'Route your traffic through a proxy or the Tor network straight from the toolbar — no extension, no account, no setup.',
      { label: 'Open browser proxy', run: () => vpnPopover() }),
    feat('target', 'Focus sessions', 'Ctrl+Shift+F',
      'Block the sites that eat your time for a set timer, for when you actually need to get something done.',
      { label: 'Start one', run: () => nxFocusMenu() })
  ];
  if (s.slop) steps.push({
    kind: 'feature', ic: 'smile', img: 'assets/slop/deadpan.png', title: 'Meet slop', key: '',
    body: 'You turned on slop — a cat who wanders around, reacts to the sites you visit and keeps you company. Click him to pet, double-click to make him dance. He’ll say hi in a moment.'
  });
  steps.push({
    kind: 'hero', render: () => `<div class="nxt-done">${icon('check')}</div>
      <h2>That’s the tour${s.userName ? ', ' + esc(s.userName) : ''}</h2>
      <p>Replay it any time — open the command palette (<kbd class="k">Ctrl+Shift+P</kbd>) and search for <b>tour</b>.</p>`
  });

  const nFeat = steps.filter(x => x.kind === 'feature').length;
  let i = 0, closed = false;
  const w = document.createElement('div');
  w.id = 'first-run-tour';
  w.className = 'nx-tour';
  w.setAttribute('role', 'dialog');
  w.setAttribute('aria-label', 'Nexio feature tour');
  w.innerHTML = `<div class="nxt-card" role="document">
      <button class="nxt-x" aria-label="Close tour">${icon('x')}</button>
      <div class="nxt-head"><span class="nxt-eyebrow"></span><div class="nxt-dots"></div></div>
      <div class="nxt-stage"></div>
      <div class="nxt-foot"><button class="btn nxt-skip">Skip tour</button>
        <div class="nxt-adv"><button class="btn nxt-try"></button><button class="btn primary nxt-next"></button></div></div>
    </div>`;
  document.body.appendChild(w);
  const stage = $('.nxt-stage', w), dots = $('.nxt-dots', w);
  dots.innerHTML = steps.map((_, k) => `<button class="nxt-dot" data-k="${k}" aria-label="Step ${k + 1}"></button>`).join('');

  const done = () => {
    if (closed) return; closed = true;
    w._close = null;
    w.classList.add('out');
    setTimeout(() => w.remove(), dur(260) + 30);
    if (typeof onDone === 'function') onDone();
  };
  w._close = done;

  const show = dir => {
    const st = steps[i];
    stage.classList.remove('in-l', 'in-r'); void stage.offsetWidth;
    if (st.kind === 'hero') stage.innerHTML = `<div class="nxt-hero">${st.render()}</div>`;
    else {
      const badge = st.img ? `<img src="${st.img}" alt="">` : icon(st.ic);
      stage.innerHTML = `<div class="nxt-feature"><div class="nxt-badge">${badge}</div>
        <div class="nxt-text"><h3>${esc(st.title)}${st.key ? `<kbd class="k">${st.key}</kbd>` : ''}</h3><p>${st.body}</p></div></div>`;
    }
    stage.classList.add(dir < 0 ? 'in-l' : 'in-r');
    hydrateIcons(stage);
    w.dataset.step = i;
    const fIdx = steps.slice(0, i + 1).filter(x => x.kind === 'feature').length;
    $('.nxt-eyebrow', w).textContent = st.kind === 'hero' ? 'Nexio tour' : `Feature ${fIdx} of ${nFeat}`;
    $$('.nxt-dot', dots).forEach((d, k) => { d.classList.toggle('on', k === i); d.classList.toggle('done', k < i); });
    const tryBtn = $('.nxt-try', w), last = i === steps.length - 1;
    if (st.try) { tryBtn.style.display = ''; tryBtn.classList.remove('tried'); tryBtn.innerHTML = `${icon('sparkle')}<span>${st.try.label}</span>`; }
    else tryBtn.style.display = 'none';
    $('.nxt-next', w).textContent = last ? 'Start browsing' : i === 0 ? 'Show me around' : 'Next';
    $('.nxt-skip', w).style.display = last ? 'none' : '';
  };

  $('.nxt-x', w).onclick = done;
  $('.nxt-skip', w).onclick = done;
  $('.nxt-next', w).onclick = () => { if (i >= steps.length - 1) return done(); i++; show(1); };
  $('.nxt-try', w).onclick = () => {
    const st = steps[i]; if (!st.try) return;
    try { st.try.run(); } catch (e) { }
    if (!st.try.keep) { const b = $('.nxt-try', w); b.classList.add('tried'); b.innerHTML = `${icon('check')}<span>Nice</span>`; }
  };
  $$('.nxt-dot', dots).forEach(d => d.onclick = () => { const k = +d.dataset.k; if (k !== i) { const dir = k < i ? -1 : 1; i = k; show(dir); } });
  w.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); done(); } });
  requestAnimationFrame(() => { w.classList.add('show'); show(1); setTimeout(() => $('.nxt-next', w).focus(), dur(260)); });
}

nxOnboarding = function () {
  if ($('#onb')) return;
  let sources;
  let sourceScan;
  const s = S.settings;
  const w = document.createElement('div');
  w.id = 'onb';
  w.className = 'onb2';
  const THEMES_IN_SETUP = Object.entries(THEMES);
  const WALLPAPERS = [['auto', 'Match the theme'], ['constellation', 'Constellation'], ['aurora', 'Aurora'], ['fireflies', 'Fireflies'], ['off', 'Off']];
  if (!WALLPAPERS.some(([key]) => key === s.liveWallpaper)) WALLPAPERS.splice(1, 0, [s.liveWallpaper, 'Current selection']);
  const STEPS = ['Welcome', 'Theme', 'About you', 'Import', 'Features', 'Default browser', 'Done'];
  const mock = () => `<div class="onb-mock"><div class="mk-top"><span class="mk-logo">${logoSvg()}</span><span class="mk-tab on"><i></i>New tab</span><span class="mk-tab"><i></i>Music</span><span class="mk-tab"><i></i>Docs</span></div>
    <div class="mk-bar"><span></span><span></span><span class="mk-url">Search or enter address</span></div>
    <div class="mk-page"><div class="mk-scene"></div><b class="mk-clock">${new Date().toTimeString().slice(0, 5)}</b><span class="mk-greet">${esc(s.userName ? 'Hi, ' + s.userName : 'Welcome back')}</span><span class="mk-search"></span><div class="mk-tiles">${'<i></i>'.repeat(6)}</div></div></div>`;
  const FEATURES = [
    ['adblock', 'shieldcheck', 'Ad and tracker blocker', 'Uses uBlock Origin’s filter lists'],
    ['yt', 'play', 'YouTube ad skipper', 'Skips video ads when they start'],
    ['passwordManager', 'key', 'Password manager', 'Encrypted on this PC, fills logins for you'],
    ['searchSuggest', 'search', 'Search suggestions', 'Sends what you type to your search engine'],
    ['errorReporting', 'info', 'Anonymous error reporting', errorReportingDescription()],
    ['sidebar', 'sidebar', 'Sidebar', 'ChatGPT, WhatsApp, Discord and notes on the side'],
    ['memorySaver', 'cpu', 'Memory saver', 'Puts tabs you haven’t used in a while to sleep'],
    ['startup', 'history', 'Restore tabs at startup', 'Continue where you left off'],
    ['showBookmarksBar', 'star', 'Bookmarks bar', 'Keep bookmarks visible below the address bar'],
    ['showClock', 'history', 'New tab clock', 'Show the time on the new tab page'],
    ['slop', 'smile', 'slop', 'A cat who wanders around and talks while you browse']
  ];
  const featureOn = k => ({
    yt: (s.plugins || {})['yt-adskip'] !== false,
    startup: s.startup === 'restore',
    errorReporting: S.info.errorReportingEnabled !== false
  })[k] ?? !!s[k];
  const steps = [
    () => `<div class="onb-hero"><div class="onb-logo">${logoSvg()}</div><h1>Welcome to Nexio</h1>
      <p>Pick a theme, bring your bookmarks over and you’re done. Everything here can be changed later in Settings.</p><button class="btn primary big" data-next>Get started</button></div>`,
    () => `<h2>Pick a theme</h2>
      <div class="onb-look"><div>${mock()}
        <label class="onb-row onb-wallpaper"><span>New tab animation</span><select class="inp" id="onb-live">${WALLPAPERS.map(([key, label]) => `<option value="${esc(key)}" ${s.liveWallpaper === key ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      </div><div class="onb-theme-picker">
        <input class="inp" type="search" id="onb-theme-search" aria-label="Search themes" placeholder="Search themes">
        <div class="onb-themes">${THEMES_IN_SETUP.map(([key, theme]) => `<button class="onb-theme ${s.theme === key ? 'on' : ''}" aria-pressed="${s.theme === key}" data-theme-pick="${esc(key)}"><span class="pv pv-${key}" style="background:${theme.bg}"><i style="background:${theme.accent}"></i><i style="background:${theme.panel2}"></i></span><b>${esc(theme.name)}</b></button>`).join('')}</div>
        <p id="onb-no-themes" role="status" hidden>No matching themes.</p>
      </div></div>`,
    () => `<h2>About you</h2><p class="onb-sub">All optional. Your name only shows up on the new tab page.</p>
      <label class="onb-name"><small>What should Nexio call you?</small><input class="inp" id="onb-name" maxlength="24" placeholder="Name" value="${esc(s.userName || '')}" spellcheck="false"></label>
      <div class="onb-choice"><small>Where do tabs go?</small><div class="onb-cards">
        <button class="onb-card2 ${!s.verticalTabs ? 'on' : ''}" data-vt="0"><span class="lay lay-h"><i></i><i></i><i></i><b></b></span><b>On top</b><small>Like every other browser</small></button>
        <button class="onb-card2 ${s.verticalTabs ? 'on' : ''}" data-vt="1"><span class="lay lay-v"><i></i><i></i><i></i><b></b></span><b>On the side</b><small>Easier with 20+ tabs open</small></button></div></div>
      <div class="onb-choice"><small>How much animation?</small><div class="onb-cards three">
        ${[['silky', 'Silky', 'All of it'], ['balanced', 'Balanced', 'The default'], ['extreme', 'Extreme', 'Almost none, for older PCs']].map(([k, t, d]) => `<button class="onb-card2 ${(s.perfMode || 'balanced') === k ? 'on' : ''}" data-perf="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div></div>
      <label class="onb-row"><span>I am a developer <small>(adds the dev kit to the toolbar)</small></span><span class="switch"><input type="checkbox" id="onb-dev" ${s.devToolbar ? 'checked' : ''}><b></b></span></label>
      <div id="onb-dev-question" ${s.devToolbar ? '' : 'hidden'}><label class="onb-row"><span>Programming experience <small>(optional)</small></span><select class="inp" id="onb-dev-experience">${nxDevExperienceOptions()}</select></label></div>`,
    () => `<h2>Import</h2><p class="onb-sub">Copy bookmarks and history from the browser you used before. It all stays on this PC.</p>
      <div class="onb-list" aria-live="polite">${sources?.length ? sources.map((x, i) => `<label class="imp-src"><input type="radio" name="onbsrc" value="${i}" ${i === 0 ? 'checked' : ''}><span class="imp-mark">${BROWSER_MARK[x.id] || '?'}</span><span class="imp-name"><b>${esc(x.browser)}</b><small>${esc(x.profile)}</small></span><i class="imp-dot"></i></label>`).join('') : sources ? '<div class="imp-none">Didn’t find another browser on this PC. You can skip this step.</div>' : '<div class="imp-none">Looking for browser profiles…</div>'}</div>
      <div class="onb-status" id="onb-imp"></div>
      ${sources?.length ? `<div class="onb-import-choices"><label><input type="checkbox" id="onb-import-bookmarks" checked> Bookmarks</label><label><input type="checkbox" id="onb-import-history" checked> History</label><button class="btn" id="onb-import">Import</button></div>` : ''}`,
    () => `<h2>Features</h2><p class="onb-sub">Turn off whatever you don’t want. These are all in Settings later too.</p>
      <div class="onb-powers">${FEATURES.map(([k, ic, t, d]) => `<label class="onb-power"><span class="pw-i">${k === 'slop' ? '<img src="assets/slop/deadpan.png" alt="">' : icon(ic)}</span><span class="pw-t"><b>${t}</b><small>${d}</small></span><span class="switch"><input type="checkbox" ${k === 'errorReporting' ? 'data-error-reporting' : `data-power="${k}"`} ${featureOn(k) ? 'checked' : ''}><b></b></span></label>`).join('')}</div>`,
    () => `<h2>Default browser</h2><p class="onb-sub">Make links from other apps open in Nexio.</p>
      <div class="onb-default"><button class="btn primary big" id="onb-default">Set Nexio as default</button><small>${navigator.platform.startsWith('Win') ? 'Windows will open its Default apps page. Pick Nexio there.' : navigator.platform.startsWith('Mac') ? 'Choose Nexio under Default web browser in Desktop &amp; Dock.' : ''}</small></div>`,
    () => `<div class="onb-hero done">${s.slop ? '<img class="onb-slop" src="assets/slop/deadpan.png" alt="slop">' : `<div class="onb-logo">${logoSvg()}</div>`}<h1>That’s it${s.userName ? ', ' + esc(s.userName) : ''}.</h1>
      <p class="onb-summary">${esc([(THEMES[s.theme] || {}).name || 'Custom theme', s.verticalTabs ? 'tabs on the side' : 'tabs on top', ({ silky: 'silky', balanced: 'balanced', extreme: 'extreme' }[s.perfMode] || 'balanced') + ' motion', s.adblock !== false ? 'ad blocker on' : 'ad blocker off'].join(', '))}.</p>
      <button class="btn primary big" data-finish>Finish setup</button></div>`
  ];
  let i = 0;
  w.innerHTML = `<canvas class="onb-bg"></canvas>
    <div class="onb-card"><aside class="onb-rail"><div class="onb-brand"><span class="onb-logo small">${logoSvg()}</span><b>Nexio</b></div>
      <ol class="onb-steps">${STEPS.map((t, k) => `<li data-k="${k}"><span class="st-i"><em>${k + 1}</em>${icon('check')}</span><span>${t}</span></li>`).join('')}</ol>
      <small class="onb-by">Made by emilio p (and kaffein)</small></aside>
    <div class="onb-main"><div class="onb-body"></div><div class="onb-foot"><div class="onb-prog"><i></i></div><button class="btn" data-skip>Skip setup</button><button class="btn" data-back>Back</button><button class="btn primary" data-next>Next</button></div></div></div>`;
  hydrateIcons(w);
  document.body.appendChild(w);
  const bgScene = () => { if (typeof FX !== 'object') return; const k = S.settings.perfMode === 'extreme' ? null : nxLiveKind(); const cv = $('.onb-bg', w); if (k) FX.startLive(cv, k); else { FX.stopLive(); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); } };
  bgScene();
  const body = $('.onb-body', w);
  const finish = () => {
    if (w.classList.contains('out')) return;
    s.onboarded = true;
    saveSettings();
    w.classList.add('out');
    setTimeout(() => {
      w.remove();
      if (active?.internal === 'newtab') renderInternal('newtab');
      nxFirstRunTour(() => setTimeout(nxSlopMaybeIntro, 400));
    }, dur(450) + 50);
  };
  const show = dir => {
    for (const animation of body.getAnimations()) animation.cancel();
    body.innerHTML = steps[i]();
    body.scrollTop = 0;
    if (dir && dur(250)) body.animate([{ opacity: 0, transform: `translateX(${12 * dir}px)` }, { opacity: 1, transform: 'none' }], {
      duration: dur(250), easing: 'ease-out'
    });
    hydrateIcons(body);
    w.dataset.step = i;
    $$('.onb-steps li', w).forEach((d, k) => { d.classList.toggle('on', k === i); d.classList.toggle('done', k < i); });
    $('.onb-prog i', w).style.width = (i / (steps.length - 1) * 100) + '%';
    $('[data-back]', w).style.visibility = i > 0 && i < steps.length - 1 ? 'visible' : 'hidden';
    $('.onb-foot [data-next]', w).style.display = i === 0 || i === steps.length - 1 ? 'none' : '';
    $('[data-skip]', w).style.display = i === steps.length - 1 ? 'none' : '';
    bind();
    if (i === 3 && !sourceScan) {
      sourceScan = api.importDetect().catch(() => []).then(result => {
        sources = result;
        if (i === 3 && w.isConnected && !w.classList.contains('out')) show(0);
      });
    }
  };
  const bind = () => {
    $$('[data-next]', body).forEach(b => b.onclick = () => { i++; show(1); });
    const fin = $('[data-finish]', body); if (fin) fin.onclick = finish;
    const themeButtons = $$('[data-theme-pick]', body);
    const themeSearch = $('#onb-theme-search', body);
    if (themeSearch) themeSearch.oninput = () => {
      const query = themeSearch.value.trim().toLowerCase();
      for (const button of themeButtons) button.hidden = !button.textContent.toLowerCase().includes(query);
      $('#onb-no-themes', body).hidden = themeButtons.some(button => !button.hidden);
    };
    themeButtons.forEach(b => b.onclick = () => {
      themeButtons.forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      nxFadeTheme(() => {
        s.themeCss = '';
        selectThemePreset(b.dataset.themePick);
        settingChanged('theme');
        if (!w.classList.contains('out')) bgScene();
      });
    });
    const live = $('#onb-live', body); if (live) live.onchange = () => { s.liveWallpaper = live.value; saveSettings(); bgScene(); };
    const nm = $('#onb-name', body); if (nm) { nm.oninput = () => { s.userName = nm.value.trim().slice(0, 24); saveSettings(); }; nm.onkeydown = e => { if (e.key === 'Enter') { i++; show(1); } }; setTimeout(() => nm.focus(), 120); }
    $$('[data-vt]', body).forEach(b => b.onclick = () => { s.verticalTabs = b.dataset.vt === '1'; saveSettings(); if (typeof nxApplyVTabs === 'function') nxApplyVTabs(); $$('[data-vt]', body).forEach(x => x.classList.toggle('on', x === b)); });
    $$('[data-perf]', body).forEach(b => b.onclick = () => { nxSetPerf(b.dataset.perf); bgScene(); $$('[data-perf]', body).forEach(x => x.classList.toggle('on', x === b)); });
    const imp = $('#onb-import', body);
    if (imp) imp.onclick = async () => {
      const src = sources[+(($('input[name=onbsrc]:checked', body) || {}).value)];
      if (!src) return;
      const options = { bookmarks: $('#onb-import-bookmarks', body).checked, history: $('#onb-import-history', body).checked };
      if (!options.bookmarks && !options.history) return;
      const status = $('#onb-imp', body);
      imp.disabled = true; status.innerHTML = `<span class="spinner"></span>Importing from ${esc(src.browser)}…`;
      const r = await api.importRun(src.idx, options);
      const { nb, nh } = mergeImport(r, src.browser);
      status.innerHTML = `<span class="imp-ok">${icon('check')}</span>Got ${nb} bookmarks and ${nh.toLocaleString()} history entries from ${esc(src.browser)}`;
      imp.remove();
    };
    $$('[data-power]', body).forEach(c => c.onchange = () => {
      const k = c.dataset.power;
      if (k === 'yt') s.plugins = { ...(s.plugins || {}), 'yt-adskip': c.checked };
      else if (k === 'sidebar') { s.sidebar = c.checked; nxRenderSidebar(); }
      else if (k === 'memorySaver') s.memorySaver = c.checked ? 8 : 0;
      else if (k === 'startup') s.startup = c.checked ? 'restore' : 'newtab';
      else if (k === 'showBookmarksBar') { s.showBookmarksBar = c.checked; settingChanged(k); return; }
      else if (k === 'slop') { s.slop = c.checked; saveSettings(); nxSyncSlop(); return; }
      else s[k] = c.checked;
      saveSettings();
    });
    const reporting = $('[data-error-reporting]', body);
    if (reporting) reporting.onchange = () => void changeErrorReporting(reporting);
    const dev = $('#onb-dev', body);
    if (dev) {
      dev.onchange = () => {
        s.devToolbar = dev.checked;
        $('#onb-dev-question', body).hidden = !dev.checked;
        saveSettings();
        nxSyncDevButton();
      };
      $('#onb-dev-experience', body).onchange = e => {
        s.devExperience = nxDevExperience(e.target.value);
        saveSettings();
      };
    }
    const def = $('#onb-default', body); if (def) def.onclick = async () => { await api.makeDefault(); def.textContent = 'Now pick Nexio in the window that opened'; };
  };
  $('[data-skip]', w).onclick = finish;
  $('[data-back]', w).onclick = () => { if (i > 0) { i--; show(-1); } };
  $('.onb-foot [data-next]', w).onclick = () => { if (i < steps.length - 1) { i++; show(1); } };
  $$('.onb-steps li', w).forEach(li => li.onclick = () => { const k = +li.dataset.k; if (k < i) { i = k; show(-1); } });
  w.addEventListener('keydown', e => {
    if (e.target.matches('input, select') || i === 0 || i === steps.length - 1) return;
    if (e.key === 'ArrowRight') { i++; show(1); }
    if (e.key === 'ArrowLeft') { i--; show(-1); }
  });
  show(1);
};

/* ------------------------------------------------------------ shortcuts, palette, menu, settings */
SC['ctrl+n'] = () => nxNewWindow();
SC['ctrl+shift+f'] = () => nxFocusMenu();
const nxPalette6 = paletteCommands;
paletteCommands = function () {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  const sn = (S.settings.snoozed || []);
  return [...nxPalette6(),
    c('Nexio feature tour', 'sparkle', '', () => nxFirstRunTour()),
    c('New window', 'window', 'Ctrl+N', () => nxNewWindow()),
    c('New incognito window', 'incog', '', () => nxNewWindow([], true)),
    ...(tabs.length > 1 ? [c('Move tab to a new window', 'tearoff', '', () => nxMoveTabToWindow(active, null))] : []),
    c(nxFocusLeft() ? 'End focus session' : 'Start a focus session', 'target', 'Ctrl+Shift+F', () => nxFocusLeft() ? nxFocusStop(false) : nxFocusMenu()),
    c('Pick a colour from the screen', 'pipette', '', nxEyedropper),
    ...sn.map(x => c('Wake snoozed tab: ' + (x.title || hostOf(x.url)), 'snooze', '', () => { S.settings.snoozed = sn.filter(y => y !== x); saveSettings(); createTab(x.url); }))];
};
const nxMainMenu6 = mainMenu;
mainMenu = function () {
  nxMainMenu6();
  const m = openPop && openPop.el;
  if (!m) return;
  const mk = (ic, label, k, run) => { const b = document.createElement('button'); b.className = 'mi'; b.innerHTML = `${icon(ic)}<span>${label}</span>${k ? `<span class="k">${k}</span>` : ''}`; b.onclick = () => { closePop(); setTimeout(run, 30); }; return b; };
  const first = $('.mi', m);
  if (first) first.after(mk('window', 'New window', 'Ctrl+N', () => nxNewWindow()));
  const ref = [...$$('.mi', m)].find(b => /Read aloud/.test(b.textContent));
  if (ref) ref.after(mk('target', nxFocusLeft() ? 'End focus session' : 'Focus session', 'Ctrl+Shift+F', () => nxFocusLeft() ? nxFocusStop(false) : nxFocusMenu()), mk('pipette', 'Colour picker', '', nxEyedropper));
  const z = S.settings.uiScale / 100, H = innerHeight / z;
  if (m.offsetTop + m.offsetHeight > H - 8) m.style.top = Math.max(8, H - m.offsetHeight - 8) + 'px';
};
const nxRenderSettings6 = renderSettings;
renderSettings = function (el) {
  nxRenderSettings6(el);
  const s = S.settings;
  const nt = $('#sec-newtab', el);
  if (nt) {
    nt.insertAdjacentHTML('beforeend', `<div class="opt"><div class="ol"><b>Your name</b><small>The new tab greets you by name (when the greeting is “Welcome back”)</small></div><div class="oc"><input class="inp" id="nx-uname" maxlength="24" value="${esc(s.userName || '')}" placeholder="Optional" spellcheck="false"></div></div>`);
    $('#nx-uname', el).onchange = e => { s.userName = e.target.value.trim(); saveSettings(); };
  }
  const br = $('#sec-browsing', el);
  if (br) {
    br.insertAdjacentHTML('beforeend', `<div class="opt"><div class="ol"><b>Focus sessions</b><small>Sites blocked while a focus timer runs (Ctrl+Shift+F)</small></div><div class="oc"><input class="inp" id="nx-fsites" value="${esc((s.focusSites || []).join(', '))}" spellcheck="false" style="width:260px"></div></div>`);
    $('#nx-fsites', el).onchange = e => { s.focusSites = e.target.value.split(/[\s,]+/).map(x => x.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')).filter(Boolean); saveSettings(); };
  }
};
