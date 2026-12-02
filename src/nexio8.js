'use strict';
/* =====================================================================
   Nexio 2.7 — every theme overhauled (new palettes, its own styled chrome
   and its own animated new-tab scene), reading list, unit converter,
   keyboard link hints, "jump back in" on the new tab
   ===================================================================== */

Object.assign(I, {
  glasses: '<circle cx="6.5" cy="15" r="3.5"/><circle cx="17.5" cy="15" r="3.5"/><path d="M10 15h4M3 15l2-7h3M21 15l-2-7h-3"/>',
  keyhint: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
  ruler: '<path d="M3 17 17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>'
});
Object.assign(DEFAULT_SETTINGS, { readingList: [], themeRev: 0 });

/* ------------------------------------------------------------ the overhauled palettes */
const NX_OLD_BG = { midnight: '#0a0e1a', purple: '#0d0a14', crimson: '#0f0a0b', matrix: '#040805', ocean: '#06101a', sunset: '#120c08', sakura: '#140c11', mono: '#1b1b1d', light: '#f3f3f5', p5: '#0a0a0a' };
Object.assign(THEMES, {
  midnight: { name: 'Midnight City', bg: '#070b1d', panel: '#0c1430', panel2: '#121d42', border: '#1f2d5c', text: '#e6ecff', muted: '#8190c0', accent: '#6c9cff' },
  purple: { name: 'Purple Haze', bg: '#0c0716', panel: '#150d24', panel2: '#1e1433', border: '#33224f', text: '#f1e9ff', muted: '#9d8cc4', accent: '#b47cff' },
  crimson: { name: 'Crimson', bg: '#0f0807', panel: '#180c0a', panel2: '#23110e', border: '#3d1a14', text: '#ffece6', muted: '#b0857a', accent: '#ff5a36' },
  matrix: { name: 'Code Rain', bg: '#020804', panel: '#061108', panel2: '#0a1a0d', border: '#123d1b', text: '#c9ffd6', muted: '#5fa06e', accent: '#2bff6b' },
  ocean: { name: 'Deep Sea', bg: '#021018', panel: '#061a26', panel2: '#0a2534', border: '#123c52', text: '#def5ff', muted: '#6f9bb3', accent: '#2ad4ff' },
  sunset: { name: 'Desert Dusk', bg: '#140b0a', panel: '#1d110e', panel2: '#2a1813', border: '#48271c', text: '#fff0e3', muted: '#c19a80', accent: '#ff9a4a' },
  winter: { name: 'Winter', bg: '#0b1524', panel: '#132338', panel2: '#1c314a', border: '#36516c', text: '#edf7ff', muted: '#a5bcd2', accent: '#aee7ff' },
  'winter-pine-dark': { name: 'Winter Pine Dark', bg: '#181d1b', panel: '#232926', panel2: '#303833', border: '#49564e', text: '#eff3ef', muted: '#b0bdb4', accent: '#b0c6b5' },
  'winter-pine-light': { name: 'Winter Pine Light', bg: '#ebeeeb', panel: '#f8faf8', panel2: '#dce4de', border: '#aab8ad', text: '#202923', muted: '#4d6054', accent: '#355840' },
  sakura: { name: 'Sakura', bg: '#160c12', panel: '#1f111a', panel2: '#2a1823', border: '#4a2a3c', text: '#ffeaf3', muted: '#c393ab', accent: '#ff8cc6' },
  'pixel-sakura': { name: 'Kawaii Sakura', bg: '#ffe1ee', panel: '#ffebf3', panel2: '#ffd4e7', border: '#e9a6c5', text: '#54253e', muted: '#82445f', accent: '#a62c63' },
  mono: { name: 'Zinc', bg: '#18181b', panel: '#1f1f23', panel2: '#28282d', border: '#38383f', text: '#f2f2f4', muted: '#9b9ba5', accent: '#d4d4dc' },
  light: { name: 'Daylight', bg: '#f4f6fa', panel: '#ffffff', panel2: '#edf0f6', border: '#d8dde8', text: '#151821', muted: '#677085', accent: '#4f63ff' },
  paper: { ...THEMES.paper, name: 'Paper' },
  p5: { ...THEMES.p5, name: 'Phantom' }
});
Object.assign(THEME_STYLES, { xeno: 'xeno', midnight: 'midnight', purple: 'haze', crimson: 'ember', matrix: 'rain', ocean: 'deepsea', sunset: 'dusk', sakura: 'sakura', mono: 'graphite', light: 'daylight', paper: 'paper' });
THEME_STYLES['pixel-sakura'] = 'pixel-sakura';
THEME_STYLES.winter = 'winter';
THEME_STYLES['winter-pine-dark'] = 'winter-pine-dark';
THEME_STYLES['winter-pine-light'] = 'winter-pine-light';
// people already on one of these themes get the new palette once (custom colours are left alone)
(function nxThemeMigrate() {
  const iv = setInterval(() => {
    if (!S.settings) return;
    clearInterval(iv);
    const s = S.settings;
    if (+s.themeRev >= 27) return;
    s.themeRev = 27;
    const old = NX_OLD_BG[s.theme];
    if (old && s.colors && String(s.colors.bg).toLowerCase() === old && THEMES[s.theme]) { s.colors = { ...THEMES[s.theme] }; delete s.colors.name; delete s.colors.style; applySettings(); }
    saveSettings();
  }, 50);
})();

/* ------------------------------------------------------------ the scene each theme gets on "Auto" */
const NX_SCENE_OF = {
  vice: 'synthwave', lagoon: 'lagoon', plaza: 'plaza', wave: 'deepwave', xeno: 'constellation', midnight: 'city',
  haze: 'nebula', ember: 'embers', rain: 'coderain', deepsea: 'deepsea', dusk: 'dunes', winter: 'snowfall',
  'winter-pine-dark': 'pine-snow', 'winter-pine-light': 'pine-snow', sakura: 'petals', 'pixel-sakura': 'pixel-sakura',
  graphite: 'wireframe', daylight: 'orbs', paper: 'planes'
};
nxLiveKind = function () {
  const s = S.settings;
  if (s.perfMode === 'extreme' || +s.animSpeed === 0) return null;
  const k = s.liveWallpaper || 'auto';
  if (k === 'off') return null;
  if (k === 'auto' && S.info.platform === 'linux' && s.perfMode !== 'silky') return null;
  const st = THEME_STYLES[s.theme];
  if (k === 'auto' && (st === 'p5' || st === 'pocket')) return null;
  const scene = k === 'auto' ? NX_SCENE_OF[st] || 'constellation' : k;
  return reducedMotion.matches && ['pixel-sakura', 'snowfall', 'pine-snow'].includes(scene) ? null : scene;
};

/* ------------------------------------------------------------ the scenes */
if (typeof FX === 'object' && FX.register) {
  const R = FX.rnd;
  const off = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  FX.register('snowfall', (st, g, w, h, t) => {
    st.flakes ||= Array.from({ length: 64 }, () => ({
      x: R(0, 1), y: R(0, 1), radius: R(.6, 2), speed: R(10, 30), phase: R(0, 2 * Math.PI)
    }));
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(225, 246, 255, .55)';
    g.beginPath();
    for (const flake of st.flakes) {
      const x = flake.x * w + Math.sin(t / 2500 + flake.phase) * 14;
      const y = (flake.y * (h + 8) + t * flake.speed / 1000) % (h + 8) - 4;
      g.moveTo(x + flake.radius, y);
      g.arc(x, y, flake.radius, 0, 2 * Math.PI);
    }
    g.fill();
  });

  // Midnight City: a skyline with lit windows, a moon, drifting clouds and blinking plane lights
  FX.register('city', (st, g, w, h, t) => {
    if (!st.sky || st.w !== w || st.h !== h) {
      st.w = w; st.h = h;
      st.stars = Array.from({ length: 120 }, () => ({ x: R(0, w), y: R(0, h * .55), r: R(.4, 1.4), ph: R(0, 7) }));
      st.sky = off(w, h); const s = st.sky.getContext('2d');
      st.wins = [];
      for (const [layer, col, hmin, hmax, lit] of [[0, '#0d1838', .18, .42, .18], [1, '#060b1f', .1, .3, .32]]) {
        let x = -20;
        while (x < w + 20) {
          const bw = R(38, 110), bh = h * R(hmin, hmax), by = h - bh;
          s.fillStyle = col; s.fillRect(x, by, bw, bh);
          if (R(0, 1) < .3) s.fillRect(x + bw * .4, by - R(10, 34), 3, R(10, 34)); // antenna
          for (let wy = by + 10; wy < h - 8; wy += 12) for (let wx = x + 6; wx < x + bw - 6; wx += 9) {
            if (R(0, 1) < lit) { s.fillStyle = layer ? 'rgba(255, 214, 140, .85)' : 'rgba(170, 190, 255, .35)'; s.fillRect(wx, wy, 4, 6); if (layer && R(0, 1) < .05) st.wins.push({ x: wx, y: wy, ph: R(0, 7), sp: R(.2, .8) }); }
          }
          x += bw + R(2, 14);
        }
      }
      st.clouds = Array.from({ length: 4 }, () => ({ x: R(0, w), y: R(h * .08, h * .35), s: R(.05, .15), r: R(60, 130) }));
      st.planes = [{ x: -40, y: h * .2, s: .6 }];
    }
    g.clearRect(0, 0, w, h);
    for (const s of st.stars) { g.fillStyle = `rgba(220,230,255,${.3 + .6 * Math.abs(Math.sin(t / 1200 + s.ph))})`; g.fillRect(s.x, s.y, s.r, s.r); }
    const mx = w * .78, my = h * .2, mr = Math.min(w, h) * .055;
    const halo = g.createRadialGradient(mx, my, mr * .5, mx, my, mr * 5); halo.addColorStop(0, 'rgba(180,200,255,.28)'); halo.addColorStop(1, 'rgba(180,200,255,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(mx, my, mr * 5, 0, 7); g.fill();
    g.fillStyle = '#e9eeff'; g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill();
    g.fillStyle = 'rgba(7,11,29,.9)'; g.beginPath(); g.arc(mx + mr * .45, my - mr * .2, mr * .9, 0, 7); g.fill();
    for (const c of st.clouds) { c.x += c.s; if (c.x - c.r * 2 > w) c.x = -c.r * 2; g.fillStyle = 'rgba(120,140,200,.07)'; g.beginPath(); g.ellipse(c.x, c.y, c.r * 1.8, c.r * .35, 0, 0, 7); g.fill(); }
    for (const p of st.planes) { p.x += p.s; if (p.x > w + 40) { p.x = -40; p.y = R(h * .1, h * .3); } if (Math.floor(t / 600) % 2) { g.fillStyle = '#ff5a6e'; g.fillRect(p.x, p.y, 3, 3); } g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(p.x - 6, p.y + 1, 2, 2); }
    g.drawImage(st.sky, 0, 0, w, h);
    for (const wd of st.wins) { const a = Math.sin(t / 1000 * wd.sp + wd.ph); g.fillStyle = a > .3 ? 'rgba(255,236,190,.95)' : 'rgba(6,11,31,1)'; g.fillRect(wd.x, wd.y, 4, 6); }
  });

  // Purple Haze: drifting nebula clouds, stars and a ringed planet
  FX.register('nebula', (st, g, w, h, t) => {
    if (!st.s) st.s = Array.from({ length: 160 }, () => ({ x: R(0, w), y: R(0, h), r: R(.3, 1.5), ph: R(0, 7) }));
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    const blobs = [[180, 90, 255, .5, .3], [255, 90, 200, .7, 1.9], [90, 120, 255, .4, 3.1], [200, 120, 255, .6, 4.4], [255, 140, 220, .35, 5.6]];
    blobs.forEach(([r, gg, b, sp, ph], i) => {
      const x = w * (.5 + .38 * Math.sin(t / 9000 * sp + ph)), y = h * (.45 + .3 * Math.cos(t / 11000 * sp + ph * 1.3)), rad = Math.max(w, h) * (.28 + .06 * Math.sin(t / 4000 + i));
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${r},${gg},${b},.22)`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    g.globalCompositeOperation = 'source-over';
    for (const s of st.s) { g.fillStyle = `rgba(255,240,255,${.25 + .7 * Math.abs(Math.sin(t / 1500 + s.ph))})`; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill(); }
    const px = w * .14, py = h * .78, pr = Math.min(w, h) * .11;
    const pg = g.createRadialGradient(px - pr * .4, py - pr * .4, pr * .1, px, py, pr); pg.addColorStop(0, '#d9b8ff'); pg.addColorStop(.6, '#7a4cc7'); pg.addColorStop(1, '#2a1250');
    g.save(); g.translate(px, py); g.rotate(-.35);
    g.strokeStyle = 'rgba(230,200,255,.45)'; g.lineWidth = 6; g.beginPath(); g.ellipse(0, 0, pr * 1.9, pr * .42, 0, Math.PI, 0); g.stroke();
    g.fillStyle = pg; g.beginPath(); g.arc(0, 0, pr, 0, 7); g.fill();
    g.beginPath(); g.ellipse(0, 0, pr * 1.9, pr * .42, 0, 0, Math.PI); g.stroke();
    g.restore();
  });

  // Ember: sparks rising out of a glowing bed of coals
  FX.register('embers', (st, g, w, h, t) => {
    if (!st.p) st.p = Array.from({ length: 140 }, () => ({ x: R(0, w), y: R(0, h), vy: R(.4, 1.6), r: R(.8, 2.6), ph: R(0, 7), life: R(0, 1) }));
    g.clearRect(0, 0, w, h);
    const glow = g.createLinearGradient(0, h, 0, h * .55);
    const f = .75 + .25 * Math.sin(t / 300) * Math.sin(t / 470);
    glow.addColorStop(0, `rgba(255,90,40,${.45 * f})`); glow.addColorStop(1, 'rgba(255,90,40,0)');
    g.fillStyle = glow; g.fillRect(0, h * .55, w, h * .45);
    g.globalCompositeOperation = 'lighter';
    for (const p of st.p) {
      p.y -= p.vy; p.x += Math.sin(t / 700 + p.ph) * .6; p.life = 1 - (h - p.y) / h;
      if (p.y < -10) { p.y = h + R(0, 40); p.x = R(0, w); }
      const a = Math.max(0, p.life) * (.6 + .4 * Math.sin(t / 120 + p.ph));
      const c = p.life > .6 ? '255,200,120' : p.life > .3 ? '255,120,60' : '220,60,40';
      g.fillStyle = `rgba(${c},${a * .35})`; g.beginPath(); g.arc(p.x, p.y, p.r * 3, 0, 7); g.fill();
      g.fillStyle = `rgba(${c},${a})`; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  });

  // Code Rain: falling columns of glyphs
  FX.register('coderain', (st, g, w, h) => {
    const fs = 16;
    if (!st.cols || st.w !== w) { st.w = w; st.cols = Array.from({ length: Math.ceil(w / fs) }, () => R(-h / fs, 0)); st.sp = st.cols.map(() => R(.25, .75)); g.fillStyle = '#020804'; g.fillRect(0, 0, w, h); }
    g.fillStyle = 'rgba(2,8,4,.12)'; g.fillRect(0, 0, w, h);
    g.font = `${fs}px "Cascadia Mono", Consolas, monospace`;
    const glyphs = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉ0123456789ABCDEF<>/{}=+*';
    for (let i = 0; i < st.cols.length; i++) {
      const y = st.cols[i] * fs;
      const ch = glyphs[Math.floor(Math.random() * glyphs.length)];
      g.fillStyle = '#d8ffe2'; g.fillText(ch, i * fs, y);
      g.fillStyle = 'rgba(43,255,107,.85)'; g.fillText(glyphs[(i * 7 + Math.floor(y)) % glyphs.length], i * fs, y - fs);
      st.cols[i] += st.sp[i];
      if (y > h && Math.random() > .975) st.cols[i] = 0;
    }
  });

  // Deep Sea: light shafts, rising bubbles, drifting jellyfish and marine snow
  FX.register('deepsea', (st, g, w, h, t) => {
    if (!st.b) {
      st.b = Array.from({ length: 40 }, () => ({ x: R(0, w), y: R(0, h), r: R(1.5, 5), s: R(.3, 1), ph: R(0, 7) }));
      st.snow = Array.from({ length: 90 }, () => ({ x: R(0, w), y: R(0, h), s: R(.1, .35), r: R(.5, 1.5) }));
      st.jf = Array.from({ length: 3 }, (_, i) => ({ x: R(w * .1, w * .9), y: R(h * .3, h), s: R(.15, .3), sz: R(26, 46), ph: R(0, 7), hue: [190, 280, 320][i] }));
    }
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 6; k++) {
      const x = w * (k / 5) + Math.sin(t / 3000 + k) * 60, sw = 60 + 40 * Math.sin(t / 2000 + k * 2);
      const gr = g.createLinearGradient(0, 0, 0, h * .9); gr.addColorStop(0, 'rgba(120,220,255,.10)'); gr.addColorStop(1, 'rgba(120,220,255,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - sw * .3, 0); g.lineTo(x + sw * .3, 0); g.lineTo(x + sw * 2.2, h * .9); g.lineTo(x - sw * .6, h * .9); g.closePath(); g.fill();
    }
    for (const j of st.jf) {
      j.y -= j.s * (1 + .8 * Math.max(0, Math.sin(t / 700 + j.ph))); j.x += Math.sin(t / 2500 + j.ph) * .3;
      if (j.y < -120) { j.y = h + 80; j.x = R(w * .1, w * .9); }
      const pulse = 1 + .12 * Math.sin(t / 700 + j.ph), sz = j.sz;
      const jg = g.createRadialGradient(j.x, j.y, 2, j.x, j.y, sz * 1.6); jg.addColorStop(0, `hsla(${j.hue},90%,75%,.35)`); jg.addColorStop(1, `hsla(${j.hue},90%,60%,0)`);
      g.fillStyle = jg; g.beginPath(); g.arc(j.x, j.y, sz * 1.6, 0, 7); g.fill();
      g.fillStyle = `hsla(${j.hue},90%,78%,.45)`; g.beginPath(); g.ellipse(j.x, j.y, sz * pulse, sz * .7 / pulse, 0, Math.PI, 0); g.fill();
      g.strokeStyle = `hsla(${j.hue},90%,80%,.3)`; g.lineWidth = 1.4;
      for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(j.x + k * sz * .25, j.y); for (let s = 1; s <= 8; s++) g.lineTo(j.x + k * sz * .25 + Math.sin(t / 400 + s * .7 + k) * 5, j.y + s * sz * .3); g.stroke(); }
    }
    g.globalCompositeOperation = 'source-over';
    for (const b of st.b) { b.y -= b.s; b.x += Math.sin(t / 600 + b.ph) * .3; if (b.y < -10) { b.y = h + 10; b.x = R(0, w); } g.strokeStyle = 'rgba(200,240,255,.5)'; g.lineWidth = 1; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.stroke(); }
    for (const s of st.snow) { s.y += s.s; if (s.y > h) { s.y = 0; s.x = R(0, w); } g.fillStyle = 'rgba(220,240,255,.35)'; g.fillRect(s.x, s.y, s.r, s.r); }
  });

  // Desert Dusk: a low sun, layered dunes drifting slowly, the first stars
  FX.register('dunes', (st, g, w, h, t) => {
    if (!st.s) { st.s = Array.from({ length: 90 }, () => ({ x: R(0, w), y: R(0, h * .45), r: R(.4, 1.3), ph: R(0, 7) })); st.birds = Array.from({ length: 3 }, (_, i) => ({ x: R(0, w), y: R(h * .2, h * .4), s: R(.3, .5), ph: R(0, 7), k: i })); }
    g.clearRect(0, 0, w, h);
    for (const s of st.s) { g.fillStyle = `rgba(255,240,220,${(.2 + .6 * Math.abs(Math.sin(t / 1400 + s.ph))) * (1 - s.y / (h * .45))})`; g.fillRect(s.x, s.y, s.r, s.r); }
    const sx = w * .5, sy = h * .62, sr = Math.min(w, h) * .16;
    const sg = g.createRadialGradient(sx, sy, sr * .2, sx, sy, sr * 3); sg.addColorStop(0, 'rgba(255,180,110,.5)'); sg.addColorStop(1, 'rgba(255,120,60,0)');
    g.fillStyle = sg; g.fillRect(0, 0, w, h);
    const sun = g.createLinearGradient(0, sy - sr, 0, sy + sr); sun.addColorStop(0, '#ffd38a'); sun.addColorStop(1, '#ff6a3d');
    g.fillStyle = sun; g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.fill();
    g.strokeStyle = 'rgba(40,16,12,.7)'; g.lineWidth = 1.8; g.lineCap = 'round';
    for (const b of st.birds) { b.x += b.s; if (b.x > w + 30) { b.x = -30; b.y = R(h * .2, h * .4); } const fl = Math.sin(t / 200 + b.ph) * 4, z = 6 + b.k * 2; g.beginPath(); g.moveTo(b.x - z, b.y - fl); g.quadraticCurveTo(b.x - z / 2, b.y - 3, b.x, b.y); g.quadraticCurveTo(b.x + z / 2, b.y - 3, b.x + z, b.y - fl); g.stroke(); }
    const layers = [['#5a2a22', .64, 70, .004, 0], ['#41201b', .72, 60, .007, 2], ['#2b1512', .8, 50, .011, 4], ['#1a0d0b', .9, 40, .016, 6]];
    for (const [col, base, amp, sp, ph] of layers) {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w + 10; x += 10) { const X = x + t * sp * 10; g.lineTo(x, h * base - Math.sin(X / 260 + ph) * amp - Math.sin(X / 97 + ph * 2) * amp * .25); }
      g.lineTo(w, h); g.closePath(); g.fill();
    }
  });

  // Sakura: petals tumbling down past a blossoming branch
  FX.register('petals', (st, g, w, h, t) => {
    if (!st.p) {
      st.p = Array.from({ length: 60 }, () => ({ x: R(0, w), y: R(-h, h), vy: R(.4, 1.1), vx: R(.2, .8), r: R(5, 10), rot: R(0, 7), vr: R(-.03, .03), ph: R(0, 7) }));
      st.br = off(Math.max(1, Math.round(w * .5)), Math.max(1, Math.round(h * .5))); const b = st.br.getContext('2d');
      b.strokeStyle = '#2a1520'; b.lineCap = 'round';
      const branch = (x, y, a, len, wd, d) => { if (d > 6 || len < 8) return; const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; b.lineWidth = wd; b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo((x + x2) / 2 + 10, (y + y2) / 2 + 8, x2, y2); b.stroke(); for (let k = 0; k < 5; k++) { b.fillStyle = `rgba(255,${150 + k * 12},${200 + k * 8},.9)`; b.beginPath(); b.arc(x2 + R(-14, 14), y2 + R(-10, 10), R(3, 6), 0, 7); b.fill(); } branch(x2, y2, a + R(-.6, -.1), len * .72, wd * .7, d + 1); branch(x2, y2, a + R(.1, .6), len * .7, wd * .68, d + 1); };
      branch(-10, st.br.height * .12, .35, w * .14, 9, 0);
    }
    g.clearRect(0, 0, w, h);
    for (const p of st.p) {
      p.y += p.vy; p.x += p.vx + Math.sin(t / 900 + p.ph) * .5; p.rot += p.vr;
      if (p.y > h + 20 || p.x > w + 20) { p.y = R(-60, -10); p.x = R(-w * .2, w); }
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.abs(Math.cos(t / 600 + p.ph)) * .7 + .3);
      const pg = g.createLinearGradient(-p.r, 0, p.r, 0); pg.addColorStop(0, '#ffd1e6'); pg.addColorStop(1, '#ff8cc6');
      g.fillStyle = pg; g.beginPath(); g.moveTo(0, -p.r); g.quadraticCurveTo(p.r, -p.r * .2, 0, p.r); g.quadraticCurveTo(-p.r, -p.r * .2, 0, -p.r); g.fill();
      g.restore();
    }
    g.drawImage(st.br, 0, 0);
  });

  // Graphite: a slowly turning wireframe icosahedron over a perspective grid
  FX.register('wireframe', (st, g, w, h, t) => {
    if (!st.v) {
      const p = (1 + Math.sqrt(5)) / 2;
      st.v = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]];
      st.e = [];
      for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) { const d = Math.hypot(...st.v[i].map((c, k) => c - st.v[j][k])); if (Math.abs(d - 2) < .01) st.e.push([i, j]); }
    }
    g.clearRect(0, 0, w, h);
    const hz = h * .62;
    g.strokeStyle = 'rgba(212,212,220,.07)'; g.lineWidth = 1;
    for (let i = -20; i <= 20; i++) { g.beginPath(); g.moveTo(w / 2 + i * 30, hz); g.lineTo(w / 2 + i * w * .12, h); g.stroke(); }
    const sp = (t / 2400) % 1;
    for (let i = 0; i < 12; i++) { const z = (i + sp) / 12, y = hz + Math.pow(z, 2.2) * (h - hz); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const a = t / 5200, b = t / 7300, cx = w * .8, cy = h * .3, sc = Math.min(w, h) * .11;
    const P = st.v.map(([x, y, z]) => { let X = x * Math.cos(a) - z * Math.sin(a), Z = x * Math.sin(a) + z * Math.cos(a); let Y = y * Math.cos(b) - Z * Math.sin(b); Z = y * Math.sin(b) + Z * Math.cos(b); const f = 4 / (4 + Z); return [cx + X * sc * f, cy + Y * sc * f, Z]; });
    for (const [i, j] of st.e) { const z = (P[i][2] + P[j][2]) / 2; g.strokeStyle = `rgba(230,230,240,${.25 + .45 * (1 - (z + 2) / 4)})`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(P[i][0], P[i][1]); g.lineTo(P[j][0], P[j][1]); g.stroke(); }
    for (const [x, y, z] of P) { g.fillStyle = `rgba(255,255,255,${.5 + .5 * (1 - (z + 2) / 4)})`; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); }
  });

  // Daylight: big soft pastel orbs drifting like a living gradient
  FX.register('orbs', (st, g, w, h, t) => {
    g.clearRect(0, 0, w, h);
    const orbs = [[120, 150, 255, .9, 0], [255, 160, 210, .7, 1.7], [120, 230, 210, .6, 3.2], [255, 210, 130, .5, 4.6], [170, 140, 255, .8, 5.9]];
    orbs.forEach(([r, gg, b, sp, ph]) => {
      const x = w * (.5 + .42 * Math.sin(t / 8000 * sp + ph)), y = h * (.5 + .38 * Math.cos(t / 9500 * sp + ph * 1.4)), rad = Math.max(w, h) * .32;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${r},${gg},${b},.42)`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  });

  // Paper: paper planes looping across ruled paper with dashed trails
  FX.register('planes', (st, g, w, h, t) => {
    if (!st.p) st.p = Array.from({ length: 4 }, (_, i) => ({ y: R(h * .15, h * .85), sp: R(.035, .06), amp: R(30, 80), ph: R(0, 7), off: i * .25 }));
    g.clearRect(0, 0, w, h);
    for (const p of st.p) {
      const pos = k => { const u = ((t * p.sp / 1000 + p.off + k) % 1.3) - .15; return [u * w, p.y + Math.sin(u * 6 + p.ph) * p.amp]; };
      g.strokeStyle = 'rgba(80,60,40,.35)'; g.setLineDash([6, 8]); g.lineWidth = 1.5; g.beginPath();
      for (let k = -.25; k <= 0; k += .01) { const [x, y] = pos(k); k === -.25 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke(); g.setLineDash([]);
      const [x, y] = pos(0), [x2, y2] = pos(.005), ang = Math.atan2(y2 - y, x2 - x);
      g.save(); g.translate(x, y); g.rotate(ang);
      g.fillStyle = '#fffdf7'; g.strokeStyle = '#7a6a55'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(22, 0); g.lineTo(-14, -12); g.lineTo(-8, 0); g.lineTo(-14, 12); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(22, 0); g.lineTo(-8, 0); g.stroke();
      g.restore();
    }
  });
}

/* ------------------------------------------------------------ theme cards everywhere get real mini art */
const nxRenderSettings8 = renderSettings;
renderSettings = function (el) {
  nxRenderSettings8(el);
  $$('.theme[data-theme]', el).forEach(b => { const pv = $('.pv', b); if (pv) pv.classList.add('pv-' + b.dataset.theme); });
  const live = $('#nx-live', el);
  if (live && !live.querySelector('[value=city]')) {
    const extra = [['city', 'Midnight city'], ['nebula', 'Nebula'], ['embers', 'Embers'], ['coderain', 'Code rain'], ['deepsea', 'Deep sea'], ['dunes', 'Desert dunes'], ['snowfall', 'Snowfall'], ['petals', 'Cherry blossoms'], ['pixel-sakura', 'Pixel sakura'], ['wireframe', 'Wireframe'], ['harmonograph', 'Harmonograph'], ['torus', 'Torus mesh'], ['orbs', 'Pastel orbs'], ['planes', 'Paper planes'], ['lagoon', 'Tropical lagoon'], ['deepwave', 'Deep wave'], ['plaza', 'Bubbles']];
    const offOpt = live.querySelector('[value=off]');
    extra.forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = l; o.selected = S.settings.liveWallpaper === v; live.insertBefore(o, offOpt); });
  }
};

/* ------------------------------------------------------------ reading list */
function nxRL() {
  if (!Array.isArray(S.settings.readingList)) S.settings.readingList = [];
  return S.settings.readingList;
}
function nxRLCanSave(t) {
  return !!(t && !t.internal && !t.google && !t.incognito && /^https?:/.test(t.url));
}
function nxRLToggle(t = active) {
  if (t?.google || t?.incognito) return toast('Reading list is unavailable in this session');
  if (!nxRLCanSave(t)) return toast('Open a web page first');
  const l = nxRL(), i = l.findIndex(x => x.url === t.url);
  if (i >= 0) { l.splice(i, 1); toast('Removed from your reading list'); }
  else { l.unshift({ url: t.url, title: t.title || hostOf(t.url), fav: t.favicon || null, added: Date.now(), read: false }); toast('Saved to your reading list', 'ok'); }
  saveSettings(); nxRLButton();
}
function nxRLButton() {
  const b = $('#btn-rl'); if (!b) return;
  const t = active, web = nxRLCanSave(t);
  const saved = web && nxRL().some(x => x.url === t.url);
  b.style.display = web ? '' : 'none';
  b.classList.toggle('on', saved);
  b.setAttribute('aria-pressed', String(saved));
}
function nxRLEdit(item, readingList, onSave) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal rl-edit';
  dialog.setAttribute('aria-labelledby', 'rl-edit-title');
  dialog.innerHTML = `<form method="dialog">
    <h3 id="rl-edit-title">Edit study details</h3>
    <p class="rl-edit-source">${esc(item.title || item.url)}</p>
    <label>Topic<input class="inp" name="topic" list="rl-known-topics" maxlength="60" autofocus></label>
    <datalist id="rl-known-topics">${nxRLTopics(nxRL()).map(topic => `<option value="${esc(topic)}"></option>`).join('')}</datalist>
    <label>Study note<textarea class="inp" name="note" rows="5" maxlength="2000"></textarea></label>
    <label>Review date<input class="inp" type="date" name="review" min="0001-01-01" max="9999-12-31"></label>
    <div class="row"><button class="btn" type="button" data-cancel>Cancel</button><button class="btn primary" value="save">Save</button></div>
  </form>`;
  const form = $('form', dialog);
  const originalTopic = item.topic || '', originalNote = item.note || '', originalReview = nxRLReviewDate(item.reviewOn);
  form.elements.topic.value = originalTopic;
  form.elements.note.value = originalNote;
  form.elements.review.value = originalReview;
  $('[data-cancel]', form).onclick = () => dialog.close();
  dialog.addEventListener('keydown', e => e.stopPropagation());
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (dialog.returnValue !== 'save') return;
    const list = nxRL(), saved = list.find(x => x.url === item.url);
    if (!saved) return toast('This page was removed from the reading list');
    if ((saved.topic || '') !== originalTopic || (saved.note || '') !== originalNote || nxRLReviewDate(saved.reviewOn) !== originalReview) {
      return toast('Study details changed in another window. Reopen them to edit.');
    }
    const topic = form.elements.topic.value.trim();
    saved.topic = nxRLTopics(list).find(label => label.toLowerCase() === topic.toLowerCase()) || topic;
    saved.note = form.elements.note.value.trim();
    const review = nxRLReviewDate(form.elements.review.value);
    if (review) saved.reviewOn = review;
    else delete saved.reviewOn;
    saveSettings();
    onSave();
  }, { once: true });
  readingList.append(dialog);
  dialog.showModal();
}
function nxRLTopics(list) {
  return [...new Set(list.map(x => x.topic).filter(topic => typeof topic === 'string' && topic))].sort((a, b) => a.localeCompare(b));
}
function nxRLReviewDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return '';
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : '';
}
function nxRLPopover(anchor, { topic = '' } = {}) {
  let tab = topic ? 'all' : 'unread';
  anchor = anchor || $('#btn-menu');
  const el = popover(anchor, `<div class="rl">
    <div class="rl-head"><h4>${icon('glasses')}Reading list</h4>
      <div class="rl-tabs"><button data-t="unread"></button><button data-t="all"></button><button data-t="review"></button></div></div>
    <div class="rl-filters">
      <input class="inp" type="search" id="rl-search" aria-label="Search reading list" placeholder="Search pages and notes">
      <select class="inp" id="rl-topic" aria-label="Filter by topic"><option value="">All topics</option></select>
    </div>
    <div class="rl-list"></div>
    <button class="btn primary wide" id="rl-add">${icon('plus')}Save this page</button>
  </div>`, { cls: 'rlpop' });
  const search = $('#rl-search', el), topics = $('#rl-topic', el), results = $('.rl-list', el), add = $('#rl-add', el);
  if (topic) topics.add(new Option(topic, topic, true, true));
  const formatReview = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
  const draw = () => {
    const l = nxRL(), topic = topics.value, query = search.value.trim().toLowerCase();
    const now = new Date();
    const today = [String(now.getFullYear()).padStart(4, '0'), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    const dates = new Map(l.map(item => [item, nxRLReviewDate(item.reviewOn)]));
    const due = item => dates.get(item) && dates.get(item) <= today;
    const labels = nxRLTopics(l);
    if (topic && !labels.includes(topic)) labels.unshift(topic);
    topics.replaceChildren(new Option('All topics', ''), ...labels.map(label => new Option(label, label)));
    topics.value = labels.includes(topic) ? topic : '';
    const list = l.filter(x => (tab === 'all' || (tab === 'review' ? due(x) : !x.read)) && (!topics.value || x.topic === topics.value)
      && (!query || [x.title, x.url, x.topic, x.note].some(value => typeof value === 'string' && value.toLowerCase().includes(query))));
    if (tab === 'review') list.sort((a, b) => dates.get(a).localeCompare(dates.get(b)));
    const tabLabels = { unread: `Unread ${l.filter(x => !x.read).length}`, all: `All ${l.length}`, review: `Review ${l.filter(due).length}` };
    $$('[data-t]', el).forEach(b => {
      b.textContent = tabLabels[b.dataset.t];
      b.classList.toggle('on', tab === b.dataset.t);
      b.setAttribute('aria-pressed', String(tab === b.dataset.t));
    });
    const empty = query || topics.value ? 'No saved pages match your filters.'
      : tab === 'review' ? 'No reviews are due.' : tab === 'unread' ? 'You’re all caught up.' : 'Nothing saved yet.';
    results.innerHTML = list.length ? list.map(x => `<div class="rl-row ${x.read ? 'read' : ''}" data-u="${esc(x.url)}">
      <button class="rl-open" data-a="open" title="${esc(x.title || x.url)}">
        <span class="rl-ic">${favImg(x.fav, x.url)}</span>
        <span class="rl-t"><b>${esc(x.title || x.url)}</b><small>${esc(hostOf(x.url))} · ${nxAgo(x.added)}${x.topic ? ' · ' + esc(x.topic) : ''}</small>
          ${x.note ? `<span class="rl-note">${esc(x.note)}</span>` : ''}
          ${dates.get(x) ? `<small>Review ${esc(formatReview.format(new Date(dates.get(x))))}</small>` : ''}</span>
      </button>
      <button class="icon-btn" data-a="edit" title="Edit study details or reschedule" aria-label="Edit study details or reschedule">${icon('edit')}</button>
      ${tab === 'review' ? `<button class="icon-btn" data-a="reviewed" title="Complete review" aria-label="Complete review">${icon('check')}</button>` : ''}
      <button class="icon-btn" data-a="read" title="${x.read ? 'Mark unread' : 'Mark read'}" aria-label="${x.read ? 'Mark unread' : 'Mark read'}">${icon(x.read ? 'eyeoff' : 'check')}</button>
      <button class="icon-btn" data-a="del" title="Remove" aria-label="Remove">${icon('trash')}</button>
    </div>`).join('') : `<div class="rl-none">${empty}</div>`;
    hydrateIcons(results); fixImgFallbacks(results);
    add.hidden = !nxRLCanSave(active) || l.some(x => x.url === active.url);
    const scale = S.settings.uiScale / 100;
    el.style.top = Math.max(8, Math.min(anchor.getBoundingClientRect().bottom / scale + 6, innerHeight / scale - el.offsetHeight - 8)) + 'px';
  };
  $$('[data-t]', el).forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
  search.oninput = topics.onchange = draw;
  add.onclick = () => { if (nxRLCanSave(active) && !nxRL().some(x => x.url === active.url)) nxRLToggle(); draw(); };
  results.onclick = e => {
    const button = e.target.closest('[data-a]'), row = button?.closest('.rl-row');
    if (!row) return;
    const list = nxRL(), index = list.findIndex(x => x.url === row.dataset.u);
    if (index < 0) return draw();
    const item = list[index];
    switch (button.dataset.a) {
      case 'edit':
        return nxRLEdit(item, el, () => {
          if (openPop?.el !== el) return;
          draw();
          [...results.children].find(r => r.dataset.u === item.url)?.querySelector('[data-a=edit]')?.focus();
          if (!el.contains(document.activeElement)) search.focus();
        });
      case 'open':
        item.read = true;
        saveSettings();
        closePop();
        if (active?.internal === 'newtab') navigate(active, item.url);
        else createTab(item.url, { afterActive: true });
        return;
      case 'read': item.read = !item.read; break;
      case 'reviewed': delete item.reviewOn; break;
      case 'del': list.splice(index, 1); nxRLButton(); break;
    }
    saveSettings();
    draw();
    [...results.children].find(r => r.dataset.u === item.url)?.querySelector('[data-a=read]')?.focus();
    if (!el.contains(document.activeElement)) search.focus();
  };
  draw();
  search.focus({ preventScroll: true });
}
function nxAgo(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  const d = Math.floor(s / 86400); return d === 1 ? 'yesterday' : d < 30 ? d + ' days ago' : new Date(ts).toLocaleDateString();
}
(() => {
  $('#btn-star').insertAdjacentHTML('beforebegin', `<button id="btn-rl" class="omni-btn" title="Save to reading list · Ctrl+Shift+L opens the list">${icon('glasses')}</button>`);
  $('#btn-rl').onclick = () => nxRLToggle();
  $('#btn-rl').oncontextmenu = e => { e.preventDefault(); nxRLPopover($('#btn-rl')); };
})();
const nxUpdateOmni8 = updateOmni;
updateOmni = function () { nxUpdateOmni8(); nxRLButton(); };

/* ------------------------------------------------------------ unit converter in the address bar */
const NX_UNITS = (() => {
  const u = {};
  const add = (kind, f, ...names) => names.forEach(n => { u[n] = { kind, f }; });
  add('len', 1e-3, 'mm', 'millimeter', 'millimeters', 'millimetre', 'millimetres'); add('len', 1e-2, 'cm', 'centimeter', 'centimeters', 'centimetre', 'centimetres');
  add('len', 1, 'm', 'meter', 'meters', 'metre', 'metres'); add('len', 1e3, 'km', 'kilometer', 'kilometers', 'kilometre', 'kilometres');
  add('len', .0254, 'in', 'inch', 'inches', '"'); add('len', .3048, 'ft', 'foot', 'feet', "'"); add('len', .9144, 'yd', 'yard', 'yards'); add('len', 1609.344, 'mi', 'mile', 'miles');
  add('mass', 1e-3, 'g', 'gram', 'grams'); add('mass', 1e-6, 'mg', 'milligram', 'milligrams'); add('mass', 1, 'kg', 'kilo', 'kilos', 'kilogram', 'kilograms');
  add('mass', .45359237, 'lb', 'lbs', 'pound', 'pounds'); add('mass', .028349523, 'oz', 'ounce', 'ounces'); add('mass', 6.35029318, 'st', 'stone', 'stones'); add('mass', 1000, 't', 'ton', 'tons', 'tonne', 'tonnes');
  add('vol', 1e-3, 'ml', 'milliliter', 'milliliters', 'millilitre'); add('vol', 1, 'l', 'liter', 'liters', 'litre', 'litres'); add('vol', 3.785411784, 'gal', 'gallon', 'gallons'); add('vol', .2365882365, 'cup', 'cups'); add('vol', .0295735296, 'floz', 'fl oz');
  add('data', 1, 'b', 'byte', 'bytes'); add('data', 1024, 'kb', 'kib'); add('data', 1024 ** 2, 'mb', 'mib'); add('data', 1024 ** 3, 'gb', 'gib'); add('data', 1024 ** 4, 'tb', 'tib');
  add('time', 1, 's', 'sec', 'secs', 'second', 'seconds'); add('time', 60, 'min', 'mins', 'minute', 'minutes'); add('time', 3600, 'h', 'hr', 'hrs', 'hour', 'hours'); add('time', 86400, 'day', 'days'); add('time', 604800, 'week', 'weeks'); add('time', 31557600, 'year', 'years');
  add('speed', 1, 'm/s', 'mps'); add('speed', 1 / 3.6, 'km/h', 'kmh', 'kph'); add('speed', .44704, 'mph'); add('speed', .514444, 'knot', 'knots', 'kn');
  add('temp', null, 'c', '°c', 'celsius'); add('temp', null, 'f', '°f', 'fahrenheit'); add('temp', null, 'k', 'kelvin');
  return u;
})();
function nxConvert(q) {
  const m = /^\s*(-?\d+(?:[.,]\d+)?)\s*([a-z°"'/ ]+?)\s+(?:to|in|into|as|=)\s+([a-z°"'/ ]+?)\s*$/i.exec(q || '');
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.')), a = NX_UNITS[m[2].toLowerCase().trim()], b = NX_UNITS[m[3].toLowerCase().trim()];
  if (!a || !b || a.kind !== b.kind) return null;
  let r;
  if (a.kind === 'temp') {
    const k = { c: x => x + 273.15, f: x => (x - 32) * 5 / 9 + 273.15, k: x => x };
    const fromK = { c: x => x - 273.15, f: x => (x - 273.15) * 9 / 5 + 32, k: x => x };
    const ka = m[2].toLowerCase().replace('°', '')[0], kb = m[3].toLowerCase().replace('°', '')[0];
    r = fromK[kb](k[ka](v));
  } else r = v * a.f / b.f;
  const nice = Math.abs(r) >= 1e6 || (Math.abs(r) < 1e-3 && r !== 0) ? r.toExponential(4) : +r.toFixed(Math.abs(r) < 1 ? 6 : 4);
  return `${nice} ${m[3].trim()}`;
}
$('#url').addEventListener('input', () => {
  const v = nxConvert($('#url').value);
  if (v === null || !$('#suggest').classList.contains('show')) return;
  sugg = [sugg[0], { kind: 'calc', value: v, title: '= ' + v, url: '' }, ...sugg.slice(1).filter(x => x.kind !== 'calc')];
  suggSel = 1;
  const box = $('#suggest'), first = box.querySelector('.sg');
  if (first) first.classList.remove('sel');
  $$('.sg.calc', box).forEach(x => x.remove());
  if (first) first.insertAdjacentHTML('afterend', `<div class="sg calc sel" data-i="1">${icon('ruler')}<span class="t"><b>= ${esc(v)}</b></span><span class="u">Enter to copy</span></div>`);
  $$('.sg', box).forEach((el, k) => { el.dataset.i = k; });
});

/* ------------------------------------------------------------ keyboard link hints (Alt+F): click anything without the mouse */
const NX_HINTS_JS = `(() => {
  if (window.__nxHintsOff) { window.__nxHintsOff(); return 'off'; }
  const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [onclick], [tabindex]:not([tabindex="-1"]), label[for]';
  const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 3 || r.height < 3 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return null; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity === 0) return null; return r; };
  const items = []; for (const e of document.querySelectorAll(sel)) { const r = vis(e); if (r) items.push([e, r]); if (items.length > 700) break; }
  if (!items.length) return 'none';
  const A = 'asdfghjklqweruiopzxcvnm', L = items.length <= A.length ? 1 : 2;
  const label = i => L === 1 ? A[i] : A[Math.floor(i / A.length) % A.length] + A[i % A.length];
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = '<style>b{position:fixed;font:700 11px/1 Consolas,monospace;padding:3px 4px;border-radius:4px;background:#ffd84d;color:#111;box-shadow:0 2px 6px rgba(0,0,0,.4);border:1px solid #c9a400;text-transform:uppercase;transform:translate(-30%,-30%)}b.dim{opacity:.15}b i{font-style:normal;color:#b07800}</style>';
  const tags = items.map(([e, r], i) => { const b = document.createElement('b'); b.textContent = label(i); b.style.left = Math.max(0, r.left) + 'px'; b.style.top = Math.max(0, r.top) + 'px'; root.appendChild(b); return b; });
  document.documentElement.appendChild(host);
  let typed = '';
  const off = () => { removeEventListener('keydown', key, true); host.remove(); window.__nxHintsOff = null; };
  const go = (e, newTab) => { off(); if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || e.isContentEditable) { e.focus(); return; } if (newTab && e.href) { window.open(e.href, '_blank'); return; } e.click(); };
  const key = ev => {
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (ev.key === 'Escape') return off();
    if (ev.key === 'Backspace') typed = typed.slice(0, -1);
    else if (/^[a-z]$/i.test(ev.key)) typed += ev.key.toLowerCase(); else return;
    let left = 0, hit = -1;
    tags.forEach((b, i) => { const ok = label(i).startsWith(typed); b.classList.toggle('dim', !ok); if (ok) { left++; hit = i; b.innerHTML = '<i>' + typed + '</i>' + label(i).slice(typed.length); } });
    if (left === 0) { typed = ''; tags.forEach((b, i) => { b.classList.remove('dim'); b.textContent = label(i); }); }
    if (left === 1 && label(hit) === typed) go(items[hit][0], ev.shiftKey);
  };
  addEventListener('keydown', key, true);
  window.__nxHintsOff = off;
  return 'on:' + items.length;
})()`;
async function nxLinkHints() {
  const t = active;
  if (!t || t.internal || !t.ready) return toast('Link hints work on web pages');
  try { t.view.focus(); } catch { }
  const r = await t.view.executeJavaScript(NX_HINTS_JS).catch(() => 'err');
  if (r === 'none') toast('Nothing clickable on screen');
  else if (typeof r === 'string' && r.startsWith('on:') && !S.settings.hintsSeen) { S.settings.hintsSeen = true; saveSettings(); toast('Type the yellow letters to click · Shift opens links in a new tab · Esc cancels', 'ok', 5000); }
}

/* ------------------------------------------------------------ new tab: jump back in */
const nxRenderNewTab8 = renderNewTab;
renderNewTab = function (el) {
  nxRenderNewTab8(el);
  const t = active;
  if (!t || t.incognito || S.settings.jumpBackIn === false) return;
  const center = $('.nt-center', el);
  if (!center) return;
  const unread = nxRL().filter(x => !x.read).slice(0, 2);
  const used = new Set([...tabs.map(t => t.url), ...unread.map(x => x.url)]);
  const seen = new Set(), recent = [];
  for (const h of S.history) {
    if (recent.length + unread.length === 3) break;
    const host = hostOf(h.url);
    if (!host || seen.has(host) || used.has(h.url) || /google\.|bing\.|duckduckgo\./.test(host)) continue;
    seen.add(host);
    recent.push(h);
  }
  if (!recent.length && !unread.length) return;
  center.insertAdjacentHTML('beforeend', `<section class="nt-jump" aria-labelledby="nt-recent-label"><h2 id="nt-recent-label">Continue browsing</h2><div class="nt-jump-row">${unread.map(x => `<button type="button" class="nt-jb rl" data-u="${esc(x.url)}" title="From your reading list">${icon('glasses')}<span>${esc(x.title)}</span></button>`).join('')}${recent.map(h => `<button type="button" class="nt-jb" data-u="${esc(h.url)}" title="${esc(h.title || h.url)}">${favImg(h.fav, h.url)}<span>${esc(h.title || hostOf(h.url))}</span></button>`).join('')}</div></section>`);
  const section = $('.nt-jump', center);
  hydrateIcons(section); fixImgFallbacks(section);
  $$('.nt-jb', section).forEach(button => button.onclick = () => {
    const x = nxRL().find(y => y.url === button.dataset.u);
    if (x) { x.read = true; saveSettings(); }
    navigate(active, button.dataset.u);
  });
};

/* ------------------------------------------------------------ shortcuts, palette, menu, settings */
SC['ctrl+shift+l'] = () => nxRLPopover($('#btn-rl') && $('#btn-rl').style.display !== 'none' ? $('#btn-rl') : null);
SC['alt+f'] = nxLinkHints;
const nxPalette8 = paletteCommands;
paletteCommands = function () {
  const c = (label, ic, k, run) => ({ label, ico: icon(ic), k, run });
  return [...nxPalette8(), c('Reading list', 'glasses', 'Ctrl+Shift+L', () => nxRLPopover()), c('Save page to reading list', 'glasses', '', () => nxRLToggle()), c('Link hints: click with the keyboard', 'keyhint', 'Alt+F', nxLinkHints)];
};
const nxMainMenu8 = mainMenu;
mainMenu = function () {
  nxMainMenu8();
  const m = openPop && openPop.el;
  if (!m) return;
  const ref = [...$$('.mi', m)].find(b => /Bookmarks/.test(b.textContent));
  if (!ref) return;
  const b = document.createElement('button'); b.className = 'mi'; b.innerHTML = `${icon('glasses')}<span>Reading list</span><span class="k">Ctrl+Shift+L</span>`;
  b.onclick = () => { closePop(); setTimeout(() => nxRLPopover(), 30); };
  ref.after(b);
  const z = S.settings.uiScale / 100, H = innerHeight / z;
  if (m.offsetTop + m.offsetHeight > H - 8) m.style.top = Math.max(8, H - m.offsetHeight - 8) + 'px';
};
