// Generates the 256px app icon or a 512px source for macOS ICNS.
// Same mark as the in-app logo: a solid globe with a slanted "E" cut out of it,
// and an orbit ring that passes behind the globe at the top and in front at the bottom.
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const mac = process.argv.includes('--mac');
const N = mac ? 512 : 256, SS = 5, K = N / 64; // the mark is designed on a 64x64 grid
const px = Buffer.alloc(N * N * 4);

const C = 32, R = 19;                       // globe
const TAN = Math.tan(-10 * Math.PI / 180);  // E slant  (skewX(-10) translate(5 0))
const NSTEMS = [[21, 21, 26, 39], [36, 21, 41, 39]];
const N_DIAG = [[21, 21], [26.4, 21], [41, 39], [35.6, 39]];
function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const RX = 29, RY = 13, ROT = -20 * Math.PI / 180; // orbit ellipse, rotated -20deg
const LINE = 1.3, GAP = 3.2;                // half widths of orbit line / cut-out gap

function inRR(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
function orbit(x, y) {
  // to the ellipse's own frame (undo the rotation)
  const dx = x - C, dy = y - C;
  const lx = dx * Math.cos(-ROT) - dy * Math.sin(-ROT);
  const ly = dx * Math.sin(-ROT) + dy * Math.cos(-ROT);
  const g = lx * lx / (RX * RX) + ly * ly / (RY * RY) - 1;
  const grad = 2 * Math.sqrt(lx * lx / RX ** 4 + ly * ly / RY ** 4) || 1;
  return { d: Math.abs(g / grad), front: ly > 0 };
}

function sample(X, Y) {
  const x = X / K, y = Y / K;
  if (!inRR(x * 4, y * 4, 6, 6, 250, 250, 58)) return null; // outside the app tile
  const bg = Math.round(24 - 16 * Math.hypot(x * 4 - 60, y * 4 - 40) / 330);
  const o = orbit(x, y);
  const inGlobe = Math.hypot(x - C, y - C) <= R;
  if (o.d < LINE && (o.front || !inGlobe)) return 255;                 // orbit line (back half hidden by globe)
  if (!inGlobe) return bg;
  if (o.front && o.d < GAP) return bg;                                // gap where orbit crosses in front
  const ux = x - TAN * y - 5;
  if (NSTEMS.some(([x0, y0, x1, y1]) => inRR(ux, y, x0, y0, x1, y1, .6))) return bg;  // N stems
  if (inPoly(ux, y, N_DIAG)) return bg;                                          // N diagonal
  return 255;
}

for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  let v = 0, a = 0;
  for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
    const s = sample(x + (sx + .5) / SS, y + (sy + .5) / SS);
    if (s !== null) { v += s; a++; }
  }
  const o = (y * N + x) * 4, c = a ? Math.round(v / a) : 0;
  px[o] = px[o + 1] = px[o + 2] = c;
  px[o + 3] = Math.round(a / (SS * SS) * 255);
}

const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = buf => { let c = 0xffffffff; for (const v of buf) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 6;
const raw = Buffer.alloc(N * (N * 4 + 1));
for (let y = 0; y < N; y++) px.copy(raw, y * (N * 4 + 1) + 1, y * N * 4, (y + 1) * N * 4);
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
const filename = mac ? 'icon-mac.png' : 'icon.png';
fs.writeFileSync(path.join(__dirname, filename), png);
console.log(filename + ' written');
