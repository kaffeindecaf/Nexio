'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { readLightGlassWallpaper } = require('../lib/light-glass');

test('reads only a bounded PNG or JPEG wallpaper cache and tolerates missing or invalid data', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'nexio-light-glass-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const cache = path.join(root, 'Microsoft', 'Windows', 'Themes', 'TranscodedWallpaper');
  assert.equal(await readLightGlassWallpaper(root), null);
  await fs.mkdir(path.dirname(cache), { recursive: true });

  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]);
  await fs.writeFile(cache, png);
  assert.deepEqual(await readLightGlassWallpaper(root), { type: 'image/png', bytes: png });

  await fs.truncate(cache, 16 * 1024 * 1024 + 1);
  assert.equal(await readLightGlassWallpaper(root), null);
  await fs.writeFile(cache, '<svg onload="alert(1)"></svg>');
  assert.equal(await readLightGlassWallpaper(root), null);
});
