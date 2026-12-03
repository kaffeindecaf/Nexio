'use strict';

(() => {
  const width = 320, height = 180;
  const palettes = {
    dark: {
      sky: ['#202422', '#414a44'], moon: ['#59665d', '#a6b1a7', '#e3e9e3'],
      forest: ['#4b574e', '#3b4940', '#303f36'], haze: '#9da9a0',
      ground: ['#77857b', '#a2afa5', '#c2cbc3'],
      bark: '#202725', needles: ['#1b2c23', '#30493a', '#536c5a'],
      snow: ['#869990', '#bdcbc2', '#e2eae4']
    },
    light: {
      sky: ['#c5cfca', '#e3e9e4'], moon: ['#dfe7df', '#edf2ed', '#fbfdfa'],
      forest: ['#b2bfb7', '#96a89d', '#7b9283'], haze: '#ecf1ed',
      ground: ['#c4d2c8', '#dce6de', '#eef3ef'],
      bark: '#37453e', needles: ['#30483b', '#496957', '#789581'],
      snow: ['#aabdb2', '#d5e1da', '#f7fbf8']
    }
  };
  // The coordinates describe the main limbs, from the off-screen trunk to their tips.
  const boughs = [
    { direction: -1, path: [[-6, -2], [14, 3], [27, 8], [41, 12], [57, 13]] },
    { direction: -1, path: [[-6, 14], [18, 19], [34, 24], [52, 25], [76, 20]] },
    { direction: -1, path: [[-8, 39], [19, 40], [45, 37], [66, 34], [101, 34]] },
    { direction: -1, path: [[-9, 133], [19, 132], [41, 125], [61, 123], [86, 124]] },
    { direction: -1, path: [[-8, 166], [22, 157], [49, 157], [70, 165], [108, 161]] },
    { direction: 1, path: [[326, 38], [306, 43], [289, 49], [277, 51], [260, 49]] },
    { direction: 1, path: [[325, 117], [299, 112], [280, 105], [266, 103], [245, 104]] },
    { direction: 1, path: [[326, 155], [299, 147], [275, 148], [251, 153], [226, 151]] }
  ];
  const snowSources = [];
  const limbSnow = [];
  const noise = seed => {
    const n = Math.sin(seed * 127.1 + 31.7) * 43758.5453;
    return n - Math.floor(n);
  };

  function pixels(ctx, path, color, size, visit) {
    ctx.fillStyle = color;
    for (let i = 1; i < path.length; i++) {
      const [x0, y0] = path[i - 1], [x1, y1] = path[i];
      const steps = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let step = 0; step <= steps; step++) {
        const x = Math.round(x0 + (x1 - x0) * step / steps);
        const y = Math.round(y0 + (y1 - y0) * step / steps);
        ctx.fillRect(x - (size >> 1), y - (size >> 1), size, size);
        visit?.(x, y, step, i);
      }
    }
  }

  function distantPine(ctx, x, base, size, color, seed) {
    const lean = Math.round(noise(seed) * 6 - 3);
    const top = base - size;
    pixels(ctx, [[x, base], [x + lean, top]], color, size > 35 ? 2 : 1);
    for (let y = 4; y < size - 3; y += 2 + Math.floor(noise(seed + y * 3) * 3)) {
      const spread = Math.min(y * .48, size * .29);
      const stem = Math.round(x + lean * (1 - y / size));
      for (const dir of [-1, 1]) {
        const key = seed + y * 11 + dir;
        const reach = Math.max(1, Math.round(spread * (.5 + noise(key) * .75)));
        const drop = Math.round(reach * (.19 + noise(key + 1) * .36));
        const end = stem + reach * dir;
        pixels(ctx, [[stem, top + y], [end - dir * 2, top + y + drop + 1], [end, top + y + drop]], color, size > 30 ? 2 : 1);
      }
    }
  }

  function foregroundBough(ctx, { direction, path }, colors, collect, index) {
    const seed = index * 1009;
    const { bark, needles, snow } = colors;
    pixels(ctx, path, bark, 5);
    const shoots = [];
    for (let i = 1; i < path.length; i++) {
      const [x0, y0] = path[i - 1], [x1, y1] = path[i];
      const count = Math.max(2, Math.round(Math.abs(x1 - x0) / 5));
      for (let n = 0; n < count; n++) {
        const t = n / count;
        const progress = (i - 1 + t) / (path.length - 1);
        const key = seed + i * 121 + n * 13;
        const x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t);
        const reach = Math.round(4 + (1 - progress) * (8 + noise(key) * 14));
        const lift = Math.round((3 + noise(key + 2) * reach) * (n % 3 === 0 ? -1 : 1));
        const end = [x - direction * reach, y + lift];
        shoots.push({ points: [[x, y], [x - direction * Math.floor(reach * .6), y + Math.round(lift * .65) + 2], end], key });
      }
    }
    for (const { points, key } of shoots) {
      pixels(ctx, points, needles[0], 3, (x, y, step) => {
        if (step % 2 !== 0) return;
        const length = 2 + Math.floor(noise(key + step) * 5);
        const dx = -direction * (1 + step % 3);
        ctx.fillStyle = needles[1 + (step + key) % 2];
        for (let n = 1; n <= length; n++) {
          ctx.fillRect(x + Math.round(dx * n / length), y + n, 1, 2);
        }
        ctx.fillStyle = needles[0];
      });
    }
    for (const { points, key } of shoots) {
      if (noise(key + 3) < .33 || points[2][1] > points[0][1] + 9) continue;
      pixels(ctx, points, needles[2], 1, (x, y, step) => {
        const depth = 1 + Math.floor(noise(key + Math.floor(step / 3)) * 3);
        ctx.fillStyle = snow[0];
        ctx.fillRect(x, y - depth, 2, depth + 1);
        ctx.fillStyle = snow[1];
        ctx.fillRect(x, y - depth - 1, 2, depth);
        if (depth === 3) {
          ctx.fillStyle = snow[2];
          ctx.fillRect(x, y - depth - 1, 1, 1);
        }
        ctx.fillStyle = needles[2];
      });
      const [x, y] = points[2];
      if (collect && x > 2 && x < width - 2 && y > 6 && y < height - 19) snowSources.push({ x, y, direction, index });
    }
    pixels(ctx, path.map(([x, y]) => [x, y - 3]), snow[0], 4, (x, y, step, segment) => {
      const depth = 2 + Math.floor(noise(seed + segment * 43 + Math.floor(step / 4)) * 4);
      ctx.fillStyle = snow[1];
      ctx.fillRect(x, y - depth + 2, 1, depth);
      ctx.fillStyle = snow[2];
      ctx.fillRect(x, y - depth + 1, 1, 1 + (depth > 3));
      ctx.fillStyle = snow[0];
      if (collect && step % 8 === 0 && x > 2 && x < width - 2 && y > 3) limbSnow.push({ x, y, index });
    });
  }

  function sceneCanvas() {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function forest(colors) {
    const canvas = sceneCanvas();
    const ctx = canvas.getContext('2d');
    const sky = ctx.createLinearGradient(0, 0, 0, 134);
    colors.sky.forEach((color, i) => sky.addColorStop(i, color));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    colors.moon.forEach((color, i) => {
      const radius = 15 - i * 3;
      ctx.fillStyle = color;
      for (let y = -radius; y <= radius; y++) {
        const span = Math.floor(Math.sqrt(radius ** 2 - y ** 2));
        ctx.fillRect(222 - span, 37 + y, span * 2 + 1, 1);
      }
    });
    colors.forest.forEach((color, layer) => {
      const floor = 115 + layer * 14;
      const spacing = [5, 7, 9][layer];
      ctx.fillStyle = color;
      for (let x = 0; x < width; x += 2) {
        const ridge = Math.round(floor - 11 * Math.sin(x / (35 + layer * 13) + layer));
        ctx.fillRect(x, ridge, 2, height - ridge);
      }
      for (let i = -3; i < width / spacing + 3; i++) {
        const seed = i * 113 + layer * 394;
        const x = Math.round(i * spacing + noise(seed) * spacing);
        const base = Math.round(floor + 7 - 11 * Math.sin(x / (35 + layer * 13) + layer));
        distantPine(ctx, x, base, Math.round(7 + noise(seed + 2) * (22 + layer * 10)), color, seed);
      }
      if (layer < 2) {
        const mist = ctx.createLinearGradient(0, floor - 28, 0, floor + 11);
        mist.addColorStop(0, colors.haze + '00');
        mist.addColorStop(.83, colors.haze + '53');
        mist.addColorStop(1, colors.haze + '00');
        ctx.fillStyle = mist;
        ctx.fillRect(0, floor - 28, width, 39);
      }
    });
    colors.ground.forEach((color, i) => {
      ctx.fillStyle = color;
      for (let x = 0; x < width; x += 2) {
        const bank = Math.round(151 + i * 8 + Math.sin(x / 33 + i * 1.4) * 6);
        ctx.fillRect(x, bank, 2, height - bank);
      }
    });
    for (let i = 0; i < 95; i++) {
      const x = Math.floor(noise(i * 42) * width), y = 159 + Math.floor(noise(i * 42 + 1) * 21);
      ctx.fillStyle = colors.ground[i % 3];
      ctx.fillRect(x, y, 1 + i % 4, 1);
    }
    return canvas;
  }

  function makeArt(colors, collect) {
    const background = forest(colors);
    const preview = sceneCanvas();
    const ctx = preview.getContext('2d');
    ctx.drawImage(background, 0, 0);
    const branches = boughs.map((bough, i) => {
      const layer = sceneCanvas();
      foregroundBough(layer.getContext('2d'), bough, colors, collect, i);
      ctx.drawImage(layer, 0, 0);
      return layer;
    });
    return { background, branches, preview: preview.toDataURL() };
  }

  const dark = makeArt(palettes.dark, true);
  const light = makeArt(palettes.light, false);
  const css = document.documentElement.style;
  css.setProperty('--pine-dark-art', `url("${dark.preview}")`);
  css.setProperty('--pine-light-art', `url("${light.preview}")`);
  const brushPoints = [...snowSources, ...limbSnow];

  function brushSnow(state, mouse, sx, sy, time) {
    const cursor = mouse.on ? { x: mouse.x / sx, y: mouse.y / sy } : null;
    const previous = state.cursor;
    state.cursor = cursor;
    state.looseSnow ??= [];
    const flakes = state.looseSnow = state.looseSnow.filter(flake => time - flake.start < flake.life);
    if (cursor && (!previous || cursor.x !== previous.x || cursor.y !== previous.y) &&
        time - (state.lastBrush ?? -Infinity) >= 160) {
      // Check the cursor's path between frames so a quick swipe can still hit a bough.
      let dx = cursor.x - (previous?.x ?? cursor.x), dy = cursor.y - (previous?.y ?? cursor.y);
      if (dx * dx + dy * dy > 50 ** 2) { dx = 0; dy = 0; }
      const lengthSquared = dx * dx + dy * dy;
      let nearest, best = 6 ** 2;
      for (const point of brushPoints) {
        const x = point.x - cursor.x, y = point.y - cursor.y;
        const along = lengthSquared ? Math.max(-1, Math.min(0, (x * dx + y * dy) / lengthSquared)) : 0;
        const distance = (x - along * dx) ** 2 + (y - along * dy) ** 2;
        if (distance < best) { nearest = point; best = distance; }
      }
      if (nearest) {
        state.lastBrush = time;
        (state.shakes ??= [])[nearest.index] = time;
        for (let i = 0; i < 8; i++) {
          flakes.push({
            x: nearest.x + (i % 5) - 2, y: nearest.y + i % 3, start: time,
            vx: Math.max(-10, Math.min(10, dx * 1.4)) + (noise(time + i) - .5) * 28,
            vy: 4 + noise(time + i + 71) * 12,
            life: 530 + noise(time + i + 135) * 530, size: i % 3 === 0 ? 2 : 1
          });
        }
      }
    }
  }

  function drawLooseSnow(flakes, ctx, sx, sy, time) {
    for (const { x, y, start, vx, vy, life, size } of flakes) {
      const elapsed = (time - start) / 1000;
      ctx.globalAlpha = Math.min(1, (1 - (time - start) / life) * 2.4);
      ctx.fillRect(Math.round(x + vx * elapsed) * sx, Math.round(y + vy * elapsed + 44 * elapsed ** 2) * sy, size * sx, size * sy);
    }
  }

  function snowFlurry(state, ctx, time) {
    state.nextFlurry ??= time + FX.rnd(1600, 4500);
    if (time >= state.nextFlurry) {
      const length = FX.rnd(3800, 6500);
      state.flurry = {
        start: time, length, wind: FX.rnd(-9, 9),
        flakes: Array.from({ length: 68 }, () => ({
          x: FX.rnd(0, width), y: FX.rnd(0, height), speed: FX.rnd(9, 22), opacity: FX.rnd(.2, .75)
        }))
      };
      state.nextFlurry = time + length + FX.rnd(4500, 13000);
    }
    if (!state.flurry) return;
    const { start, length, wind, flakes } = state.flurry;
    const elapsed = time - start;
    if (elapsed >= length) { state.flurry = null; return; }
    const fade = Math.min(1, elapsed / 1200, (length - elapsed) / 1400);
    const seconds = elapsed / 1000;
    ctx.fillStyle = '#fafffb';
    for (const { x, y, speed, opacity } of flakes) {
      ctx.globalAlpha = fade * opacity;
      ctx.fillRect(Math.floor((x + wind * seconds + width) % width), Math.floor((y + speed * seconds) % height), 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  function branchSway(start, time) {
    const age = time - start;
    return age < 460 ? Math.sin(age / 58) * (1 - age / 460) ** 2 * 2.4 : 0;
  }

  function drawScenery(state, ctx, w, h, time) {
    const frame = state.frame ??= sceneCanvas().getContext('2d');
    const art = document.body.classList.contains('th-winter-pine-light') ? light : dark;
    frame.imageSmoothingEnabled = false;
    frame.drawImage(art.background, 0, 0);
    snowFlurry(state, frame, time);
    art.branches.forEach((layer, i) => {
      const side = boughs[i].direction;
      const anchor = boughs[i].path[0][0];
      const tilt = -side * branchSway(state.shakes?.[i] ?? -Infinity, time) / Math.abs(boughs[i].path.at(-1)[0] - anchor);
      // Shear the sprite around its off-screen root so the tip moves the most.
      frame.setTransform(1, tilt, 0, 1, 0, -tilt * anchor);
      frame.drawImage(layer, 0, 0);
    });
    frame.resetTransform();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(frame.canvas, 0, 0, w, h);
  }

  FX.register('pine-snow', (state, ctx, w, h, time, mouse) => {
    const sx = w / width, sy = h / height;
    const newTab = ctx.canvas.classList.contains('nt-live');
    if (newTab) {
      brushSnow(state, mouse, sx, sy, time);
      drawScenery(state, ctx, w, h, time);
    } else {
      ctx.clearRect(0, 0, w, h);
    }
    ctx.fillStyle = '#fafffb';
    const seconds = time / 1000;
    snowSources.forEach(({ x, y, direction }, i) => {
      const cycle = 5 + i % 7;
      const age = (seconds + i * 1.73) % cycle;
      const fall = age * (8 + i % 5);
      if (fall + y > height - 4 || age > cycle - 1) return;
      const drift = -direction * age * (2 + i % 3) + Math.sin(age * 2 + i) * age;
      ctx.globalAlpha = Math.min(.95, age * 3, (height - y - fall) / 14);
      ctx.fillRect(Math.round(x + drift) * sx, Math.round(y + fall) * sy, sx * (i % 7 === 0 ? 2 : 1), sy);
    });
    if (newTab) drawLooseSnow(state.looseSnow, ctx, sx, sy, time);
    ctx.globalAlpha = 1;
  });
})();
