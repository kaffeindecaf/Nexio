'use strict';

(() => {
  const colors = { a: '#c95889', p: '#e885ad', l: '#ffb2d1', h: '#ffe4ef', c: '#b04d78' };
  const bloom = [
    '...alha..', '..allha..', 'aapaapa..', 'alapplaaa', 'ahpclplha',
    '.acppllha', '.apaaaaha', '.alhaahla', '..aa..aa.'
  ];
  const petalArt = ['..aa.', '.alha', 'alpaa', 'apaa.', '.aa..'];
  const fallingBloom = ['.p.p.', 'plhlp', 'phchp', '.php.', '.p.p.'];

  function drawSprite(ctx, sprite, x, y, scale = 1, mirror = false) {
    for (const [row, line] of sprite.entries()) {
      for (let col = 0; col < line.length; col++) {
        const color = colors[line[mirror ? line.length - 1 - col : col]];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x + col * scale, y + row * scale, scale, scale);
      }
    }
  }

  function blossomBranches(width, height) {
    const layer = document.createElement('canvas');
    layer.width = width;
    layer.height = height;
    const ctx = layer.getContext('2d');
    const reach = Math.min(115, width * .37);
    const drop = Math.min(62, height * .44);
    const branches = [
      [[-.06, .20], [.20, .52], [.38, .56], [.62, .43], [.93, .53]],
      [[.23, .53], [.38, .91], [.68, 1.12]],
      [[.34, .58], [.47, .28], [.73, .13]],
      [[.52, .48], [.61, .71], [.83, .88]],
      [[.62, .43], [.74, .24], [1.01, .28]]
    ];
    const clusters = [[.08, .31], [.18, .51], [.28, .62], [.40, .79], [.49, .99], [.63, 1.09], [.44, .33], [.59, .19], [.71, .10],
      [.56, .47], [.64, .70], [.82, .83], [.75, .27], [.91, .21], [.96, .48]];

    for (const mirrored of [false, true]) {
      ctx.save();
      if (mirrored) { ctx.translate(width, Math.round(height * .77)); ctx.scale(-.78, -.55); }
      ctx.globalAlpha = mirrored ? .67 : .92;
      for (const [index, points] of branches.entries()) {
        ctx.fillStyle = index ? '#ac6882' : '#925675';
        for (let n = 1; n < points.length; n++) {
          const [sx, sy] = points[n - 1], [ex, ey] = points[n];
          const steps = Math.max(1, Math.ceil(Math.max(Math.abs(ex - sx) * reach, Math.abs(ey - sy) * drop)));
          const thickness = index ? 1 : Math.max(2, 6 - n);
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            ctx.fillRect(Math.round((sx + (ex - sx) * t) * reach), Math.round((sy + (ey - sy) * t) * drop), thickness, thickness);
          }
        }
      }
      clusters.forEach(([x, y], i) => {
        const px = Math.round(x * reach), py = Math.round(y * drop);
        drawSprite(ctx, bloom, px - 7, py - 7, i % 4 === 0 && width > 220 ? 2 : 1, i % 2 === 0);
        drawSprite(ctx, fallingBloom, px + 5, py + 4);
      });
      ctx.restore();
    }
    return layer;
  }

  FX.register('pixel-sakura', (state, ctx, width, height, time) => {
    const pixel = 4;
    const cols = Math.ceil(width / pixel), rows = Math.ceil(height / pixel);
    if (!cols || !rows) return;
    if (state.layer?.width !== cols || state.layer?.height !== rows) state.layer = blossomBranches(cols, rows);
    state.petals ||= Array.from({ length: 28 }, (_, i) => ({
      x: (i * .618) % 1, y: (i * .347) % 1, speed: 4 + i % 6,
      flower: i % 5 === 0, pixelSize: i % 4 === 0 ? 3 : 2, phase: i * 1.7
    }));
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(state.layer, 0, 0, cols * pixel, rows * pixel);
    const seconds = time / 1000;
    for (const petal of state.petals) {
      const x = ((petal.x * cols + seconds * 2.1 + Math.sin(seconds * .8 + petal.phase) * 5 + 6) % (cols + 12)) - 6;
      const y = ((petal.y * rows + seconds * petal.speed) % (rows + 12)) - 6;
      ctx.globalAlpha = petal.flower ? .68 : .54;
      drawSprite(ctx, petal.flower ? fallingBloom : petalArt, Math.round(x) * pixel, Math.round(y) * pixel,
        petal.pixelSize, Math.sin(seconds * 1.1 + petal.phase) > 0);
    }
    ctx.restore();
  });
})();
