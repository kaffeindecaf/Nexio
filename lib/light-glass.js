'use strict';

const { open } = require('node:fs/promises');
const path = require('node:path');

const MAX_WALLPAPER = 16 * 1024 * 1024;
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

async function readLightGlassWallpaper(appData) {
  // Use only Windows' local theme cache. This feature never grabs the screen.
  const file = await open(path.join(appData, 'Microsoft', 'Windows', 'Themes', 'TranscodedWallpaper'), 'r').catch(() => null);
  if (!file) return null;
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size < 8 || stat.size > MAX_WALLPAPER) return null;
    const bytes = Buffer.allocUnsafe(stat.size);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) return null;
      offset += bytesRead;
    }
    const type = bytes.subarray(0, 8).equals(PNG) ? 'image/png' :
      bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'image/jpeg' : null;
    return type ? { type, bytes } : null;
  } catch {
    return null;
  } finally {
    await file.close();
  }
}

module.exports = { readLightGlassWallpaper };
