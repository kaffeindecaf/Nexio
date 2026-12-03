'use strict';
/* =====================================================================
   Nexio FX — canvas effects: live wallpapers, cinematic intro & outro.
   Everything pauses when hidden and switches off in Extreme mode.
   ===================================================================== */
const FX = (() => {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const css = (name, fb) => (getComputedStyle(document.body).getPropertyValue(name) || '').trim() || fb;
  const rgb = () => css('--accent-rgb', '255, 255, 255');

  function sizeCanvas(c, maxDpr = 1.5) {
    const dpr = Math.min(maxDpr, devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { g, w, h };
  }

  /* ---------------------------------------------------------------- live wallpapers */
  function geometryPointer(state, mouse, w, h) {
    const x = mouse.on ? Math.max(-1, Math.min(1, mouse.x / w * 2 - 1)) : 0;
    const y = mouse.on ? Math.max(-1, Math.min(1, mouse.y / h * 2 - 1)) : 0;
    state.x = (state.x || 0) * .9 + x * .1;
    state.y = (state.y || 0) * .9 + y * .1;
    return state;
  }

  const SCENES = {
    harmonograph(state, g, w, h, t, mouse) {
      g.clearRect(0, 0, w, h);
      const pointer = geometryPointer(state, mouse, w, h);
      const color = rgb(), phase = t / 8200;
      const radius = Math.min(w * .27, h * .61);
      g.lineWidth = 1;
      const shapes = [
        { x: .14, y: .70, size: 1, angle: -.32, ink: .24 },
        { x: .52, y: .13, size: .75, angle: .23, ink: .15 },
        { x: .89, y: .56, size: 1.05, angle: .38, ink: .23 }
      ];
      for (const [index, shape] of shapes.entries()) {
        const drift = index === 1 ? -11 : 17;
        const cx = w * shape.x + pointer.x * drift;
        const cy = h * shape.y + pointer.y * drift;
        const turn = shape.angle + Math.sin(phase + index) * .16 + pointer.x * .06;
        const cos = Math.cos(turn), sin = Math.sin(turn);
        for (let strand = 0; strand < 3; strand++) {
          g.strokeStyle = `rgba(${color}, ${shape.ink - strand * .039})`;
          g.beginPath();
          for (let i = 0; i <= 260; i++) {
            const a = i / 260 * Math.PI * 8;
            const r = radius * shape.size * Math.exp(-i / 540);
            const x = r * Math.sin(a + phase * .65 + index + strand * .23);
            const y = r * .62 * Math.sin(a * 1.5 - phase * .38 + strand * .14);
            const px = cx + x * cos - y * sin;
            const py = cy + x * sin + y * cos;
            if (i === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          }
          g.stroke();
        }
      }
    },
    torus(state, g, w, h, t, mouse) {
      g.clearRect(0, 0, w, h);
      const pointer = geometryPointer(state, mouse, w, h);
      const color = rgb(), angle = t / 6200;
      const scale = Math.min(w * .18, h * .45);
      const meshes = [
        { x: .12, y: .23, size: 1, roll: -.55, ink: .24 },
        { x: .43, y: .93, size: .77, roll: .31, ink: .14 },
        { x: .84, y: .63, size: 1.13, roll: .62, ink: .22 }
      ];
      g.lineWidth = 1;
      for (const [index, mesh] of meshes.entries()) {
        const turn = angle * (index === 1 ? -.6 : 1);
        const pitch = .76 + .25 * Math.sin(angle + index) + pointer.y * .09;
        const roll = mesh.roll + Math.sin(angle * .62 + index) * .2 + pointer.x * .09;
        const pitchCos = Math.cos(pitch), pitchSin = Math.sin(pitch);
        const rollCos = Math.cos(roll), rollSin = Math.sin(roll);
        const drift = index === 1 ? -12 : 18;
        const cx = w * mesh.x + pointer.x * drift;
        const cy = h * mesh.y + pointer.y * drift;
        function drawLine(fixed, meridian) {
          g.beginPath();
          for (let i = 0; i <= 52; i++) {
            const a = i / 52 * 2 * Math.PI;
            const u = (meridian ? fixed : a) + turn;
            const v = meridian ? a : fixed;
            const ring = 1 + .43 * Math.cos(v);
            const horizontal = ring * Math.cos(u);
            const vertical = ring * Math.sin(u);
            const depth = .43 * Math.sin(v);
            const perspective = 3 / (3 + vertical * pitchSin + depth * pitchCos);
            const x = scale * mesh.size * horizontal * perspective;
            const y = scale * mesh.size * (vertical * pitchCos - depth * pitchSin) * perspective;
            const px = cx + x * rollCos - y * rollSin;
            const py = cy + x * rollSin + y * rollCos;
            if (i === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          }
          g.stroke();
        }
        g.strokeStyle = `rgba(${color}, ${mesh.ink})`;
        for (let i = 0; i < 5; i++) drawLine(i * 2 * Math.PI / 5, false);
        g.strokeStyle = `rgba(${color}, ${mesh.ink * .78})`;
        for (let i = 0; i < 12; i++) drawLine(i * Math.PI / 6, true);
      }
    },
    constellation(state, g, w, h, t, mouse) {
      if (!state.p) state.p = Array.from({ length: Math.round(w * h / 16000) + 30 }, () => ({ x: rnd(0, w), y: rnd(0, h), vx: rnd(-.25, .25), vy: rnd(-.25, .25), r: rnd(1, 2.2) }));
      const c = rgb();
      g.clearRect(0, 0, w, h);
      for (const p of state.p) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        if (mouse.on) { const dx = mouse.x - p.x, dy = mouse.y - p.y, d = Math.hypot(dx, dy); if (d < 160) { p.x -= dx / d * .6; p.y -= dy / d * .6; } }
      }
      g.lineWidth = 1;
      for (let i = 0; i < state.p.length; i++) {
        const a = state.p[i];
        for (let j = i + 1; j < state.p.length; j++) {
          const b = state.p[j], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 130) { g.strokeStyle = `rgba(${c}, ${(1 - d / 130) * .22})`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
        }
        if (mouse.on) { const d = Math.hypot(a.x - mouse.x, a.y - mouse.y); if (d < 180) { g.strokeStyle = `rgba(${c}, ${(1 - d / 180) * .4})`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(mouse.x, mouse.y); g.stroke(); } }
        g.fillStyle = `rgba(${c}, .7)`; g.beginPath(); g.arc(a.x, a.y, a.r, 0, 7); g.fill();
      }
    },
    starfield(state, g, w, h) {
      if (!state.s) state.s = Array.from({ length: 260 }, () => ({ x: rnd(-1, 1), y: rnd(-1, 1), z: rnd(.1, 1) }));
      const c = rgb();
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, w, h);
      for (const s of state.s) {
        const px = w / 2 + s.x / s.z * w * .5, py = h / 2 + s.y / s.z * h * .5;
        s.z -= .006;
        if (s.z <= .05 || px < 0 || px > w || py < 0 || py > h) { s.x = rnd(-1, 1); s.y = rnd(-1, 1); s.z = 1; continue; }
        const qx = w / 2 + s.x / (s.z + .03) * w * .5, qy = h / 2 + s.y / (s.z + .03) * h * .5;
        g.strokeStyle = `rgba(${c}, ${Math.min(1, (1 - s.z) * 1.3)})`; g.lineWidth = (1 - s.z) * 2.2;
        g.beginPath(); g.moveTo(qx, qy); g.lineTo(px, py); g.stroke();
      }
    },
    aurora(state, g, w, h, t) {
      g.clearRect(0, 0, w, h);
      const c = rgb();
      const bands = [[c, .22, 0], ['46, 230, 214', .16, 2], ['168, 116, 255', .18, 4]];
      g.globalCompositeOperation = 'lighter';
      for (const [col, a, ph] of bands) {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, `rgba(${col}, 0)`); grad.addColorStop(.45, `rgba(${col}, ${a})`); grad.addColorStop(1, `rgba(${col}, 0)`);
        g.fillStyle = grad;
        g.beginPath(); g.moveTo(0, h);
        for (let x = 0; x <= w; x += 12) g.lineTo(x, h * .42 + Math.sin(x / 210 + t / 2600 + ph) * 60 + Math.sin(x / 90 + t / 1700 + ph * 2) * 22);
        g.lineTo(w, h); g.closePath(); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    },
    fireflies(state, g, w, h, t) {
      if (!state.f) state.f = Array.from({ length: 46 }, () => ({ x: rnd(0, w), y: rnd(0, h), a: rnd(0, 7), s: rnd(.2, .7), ph: rnd(0, 7) }));
      const c = rgb();
      g.clearRect(0, 0, w, h);
      for (const f of state.f) {
        f.a += rnd(-.15, .15); f.x += Math.cos(f.a) * f.s; f.y += Math.sin(f.a) * f.s;
        if (f.x < -10) f.x = w + 10; if (f.x > w + 10) f.x = -10; if (f.y < -10) f.y = h + 10; if (f.y > h + 10) f.y = -10;
        const al = .35 + .65 * Math.max(0, Math.sin(t / 600 + f.ph));
        const rg = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, 14);
        rg.addColorStop(0, `rgba(${c}, ${al})`); rg.addColorStop(1, `rgba(${c}, 0)`);
        g.fillStyle = rg; g.beginPath(); g.arc(f.x, f.y, 14, 0, 7); g.fill();
      }
    },
    // Vice Sunset: stars, shooting stars, gulls, a neon perspective grid and sun glitter on the water
    synthwave(state, g, w, h, t) {
      const hz = h * .64;
      if (!state.st) {
        state.st = Array.from({ length: 140 }, () => ({ x: rnd(0, w), y: rnd(0, hz * .8), r: rnd(.4, 1.5), ph: rnd(0, 7), sp: rnd(.6, 2) }));
        state.shoot = []; state.next = t + 1500;
        state.birds = Array.from({ length: 3 }, (_, i) => ({ x: rnd(-200, w * .3), y: rnd(h * .12, h * .35), s: rnd(.25, .45), ph: rnd(0, 7), k: i }));
        state.glit = Array.from({ length: 40 }, () => ({ x: rnd(-.5, .5), y: rnd(0, 1), w: rnd(8, 40), ph: rnd(0, 7) }));
      }
      g.clearRect(0, 0, w, h);
      // stars
      for (const s of state.st) {
        const a = .25 + .75 * Math.abs(Math.sin(t / 1000 * s.sp + s.ph));
        g.fillStyle = `rgba(255, 236, 250, ${a * (1 - s.y / hz)})`;
        g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill();
      }
      // shooting stars
      if (t > state.next) { state.shoot.push({ x: rnd(w * .1, w * .9), y: rnd(0, hz * .35), vx: rnd(-9, -5), vy: rnd(2.5, 4.5), life: 1 }); state.next = t + rnd(2500, 6000); }
      state.shoot = state.shoot.filter(s => s.life > 0);
      for (const s of state.shoot) {
        s.x += s.vx; s.y += s.vy; s.life -= .018;
        const grad = g.createLinearGradient(s.x, s.y, s.x - s.vx * 14, s.y - s.vy * 14);
        grad.addColorStop(0, `rgba(255,255,255,${s.life})`); grad.addColorStop(1, 'rgba(255,46,136,0)');
        g.strokeStyle = grad; g.lineWidth = 2; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 14, s.y - s.vy * 14); g.stroke();
      }
      // gulls
      g.strokeStyle = 'rgba(20, 4, 30, .85)'; g.lineWidth = 2; g.lineCap = 'round';
      for (const b of state.birds) {
        b.x += b.s; if (b.x > w + 40) { b.x = -60; b.y = rnd(h * .12, h * .35); }
        const flap = Math.sin(t / 180 + b.ph) * 5, sz = 9 + b.k * 2;
        g.beginPath(); g.moveTo(b.x - sz, b.y - flap); g.quadraticCurveTo(b.x - sz / 2, b.y - 4 - flap / 2, b.x, b.y); g.quadraticCurveTo(b.x + sz / 2, b.y - 4 - flap / 2, b.x + sz, b.y - flap); g.stroke();
      }
      // perspective grid on the sea
      const vx = w / 2, speed = (t / 1400) % 1;
      g.save(); g.beginPath(); g.rect(0, hz, w, h - hz); g.clip();
      const fade = g.createLinearGradient(0, hz, 0, h);
      fade.addColorStop(0, 'rgba(255,46,136,0)'); fade.addColorStop(.25, 'rgba(255,46,136,.35)'); fade.addColorStop(1, 'rgba(46,230,214,.55)');
      g.strokeStyle = fade; g.lineWidth = 1.4;
      for (let i = 0; i < 16; i++) {
        const z = (i + speed) / 16, y = hz + Math.pow(z, 2.2) * (h - hz);
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      }
      for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(vx + i * 14, hz); g.lineTo(vx + i * w * .16, h); g.stroke(); }
      // sun glitter
      for (const p of state.glit) {
        const y = hz + 6 + p.y * (h - hz) * .5, spread = 40 + p.y * w * .22;
        const a = Math.max(0, Math.sin(t / 260 + p.ph)) * (1 - p.y) * .8;
        g.fillStyle = `rgba(255, 210, 140, ${a})`;
        g.fillRect(vx + p.x * spread * 2 - p.w / 2, y, p.w * (1 - p.y * .5), 2);
      }
      g.restore();
    }
  };

  let live = null;
  // Startup is the busiest moment (intro, first tab, adblock lists), so animated backgrounds wait
  // until the intro is gone and a second has passed with nothing else to do.
  let calmAt = 0;
  function settled(now) {
    if (document.getElementById('splash')) { calmAt = 0; return false; }
    if (!calmAt) {
      calmAt = Infinity;
      const go = () => { calmAt = performance.now() + 1000; };
      if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 3000 }); else setTimeout(go, 500);
    }
    return now >= calmAt;
  }
  function stopLive(canvas) {
    if (!live || (canvas && live.canvas !== canvas)) return;
    cancelAnimationFrame(live.raf); live.ro.disconnect(); live.events.abort(); live = null;
  }
  function startLive(canvas, kind, { soft = false } = {}) {
    if (live?.canvas === canvas && live.kind === kind && live.soft === soft) return;
    stopLive();
    if (!SCENES[kind]) return;
    const state = {}, mouse = { x: 0, y: 0, on: false };
    const host = canvas.parentElement;
    const onMove = e => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      mouse.x = (e.clientX - r.left) * canvas.clientWidth / r.width;
      mouse.y = (e.clientY - r.top) * canvas.clientHeight / r.height;
      mouse.on = true;
    };
    const events = new AbortController();
    host.addEventListener('mousemove', onMove, { passive: true, signal: events.signal });
    host.addEventListener('mouseleave', () => { mouse.on = false; }, { signal: events.signal });
    const ro = new ResizeObserver(() => { for (const k in state) delete state[k]; });
    ro.observe(canvas);
    // Quality steps: 30 fps at 1x, then half resolution (soft backgrounds barely change), then 15 fps.
    const STEPS = [{ dpr: 1, gap: 32 }, { dpr: .5, gap: 32 }, { dpr: .5, gap: 64 }];
    let last = 0, drawn = false, step = soft ? 1 : 0, slow = 0, seen = 0;
    const effect = { canvas, kind, soft, raf: 0, ro, events };
    const frame = t => {
      if (live !== effect) return;
      if (!canvas.isConnected) return stopLive(canvas);
      effect.raf = requestAnimationFrame(frame);
      const q = STEPS[step];
      if (document.hidden || document.body.classList.contains('idle') || t - last < q.gap) return;
      // first frame right away so the page isn't empty, then hold still until startup has settled
      if (drawn && !settled(t)) return;
      const late = last && t - last > q.gap * 2.2; // frames arriving far too late: the GPU or CPU is behind
      last = t;
      const { g, w, h } = sizeCanvas(canvas, q.dpr);
      if (!w || !h) return;
      const t0 = performance.now();
      SCENES[kind](state, g, w, h, t, mouse);
      drawn = true;
      // judge each step over ~2 s; 1 in 3 frames slow or late means step down
      if (performance.now() - t0 > 8 || late) slow++;
      if (++seen >= 60) { if (slow > 20 && step < STEPS.length - 1) { step++; for (const k in state) delete state[k]; } seen = slow = 0; }
    };
    live = effect;
    effect.raf = requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------------- logo-shaped particle targets */
  const register = (name, fn) => { SCENES[name] = fn; };
  return { startLive, stopLive, register, rnd, get scenes() { return Object.keys(SCENES); } };
})();
