'use strict';

// Window material: blur the desktop behind the window, like Iced's acrylic.
//
// Windows uses DWM and macOS uses the system vibrancy view. Both show through
// a transparent window background tinted by body.mat-window in iced.css.

const os = require('node:os');

const MATERIALS = ['solid', 'acrylic', 'mica'];
const FIRST_BUILD = 22621;
const MAC_VIBRANCY = 'under-window';

function windowsBuild(release = os.release()) {
  const m = /^10\.0\.(\d+)/.exec(String(release));
  return m ? +m[1] : 0;
}

function materialSupported({ platform = process.platform, release = os.release() } = {}) {
  return platform === 'darwin' || (platform === 'win32' && windowsBuild(release) >= FIRST_BUILD);
}

function lightGlassSupported({ platform = process.platform, release = os.release() } = {}) {
  const build = windowsBuild(release);
  return platform === 'win32' && build >= 10240 && build < 22000;
}

function wallpaperGlassSupported({ platform = process.platform, release = os.release() } = {}) {
  return platform === 'win32' && windowsBuild(release) >= 10240;
}

// What the window will actually use for a setting value: unknown values and unsupported systems get 'solid'.
function resolveMaterial(choice, env = { platform: process.platform }) {
  if (choice === 'solid' || !MATERIALS.includes(choice) || !materialSupported(env)) return 'solid';
  return env.platform === 'darwin' ? 'vibrancy' : choice;
}

function preferredMaterial(settings, platform = process.platform) {
  const choice = settings.matWindow || 'mica';
  if (choice === 'solid' || choice === 'wallpaper' || (settings.bgType === 'color' && settings.bgScope === 'everywhere')) return 'solid';
  if (platform === 'win32' && (settings.perfMode === 'extreme' || [false, 'off', 'clear'].includes(settings.blur) || settings.reducedTransparency === true)) return 'solid';
  if (platform === 'darwin' && settings.perfMode === 'extreme') return 'solid';
  if (settings.blur === 'heavy' && settings.perfMode !== 'extreme') return 'acrylic';
  return choice === 'acrylic' ? 'mica' : choice;
}

// BrowserWindow options. Setting the material at creation is more reliable than switching later.
function windowOptions(choice, bg, env) {
  const m = resolveMaterial(choice, env);
  if (m === 'vibrancy') return { backgroundColor: '#00000000', vibrancy: MAC_VIBRANCY };
  return m === 'solid' ? { backgroundColor: bg } : { backgroundColor: '#00000000', backgroundMaterial: m };
}

// Switch a live window. Returns the material now in use.
function applyMaterial(w, choice, bg, env = { platform: process.platform }) {
  if (!w || w.isDestroyed()) return 'solid';
  const mac = env.platform === 'darwin';
  const nativeBackdrop = materialSupported(env) && typeof (mac ? w.setVibrancy : w.setBackgroundMaterial) === 'function';
  const m = nativeBackdrop ? resolveMaterial(choice, env) : 'solid';
  try {
    w.setBackgroundColor(m === 'solid' ? bg : '#00000000');
    if (nativeBackdrop) {
      if (mac) w.setVibrancy(m === 'vibrancy' ? MAC_VIBRANCY : null);
      else w.setBackgroundMaterial(m === 'solid' ? 'none' : m);
    }
  } catch {
    try { w.setBackgroundColor(bg); } catch { }
    return 'solid';
  }
  return m;
}

module.exports = { MATERIALS, FIRST_BUILD, windowsBuild, materialSupported, lightGlassSupported, wallpaperGlassSupported, resolveMaterial, preferredMaterial, windowOptions, applyMaterial };
