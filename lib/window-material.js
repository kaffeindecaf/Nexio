'use strict';

// Window material: blur the desktop behind the window, like Iced's acrylic.
//
// Electron's backgroundMaterial uses the Windows 11 22H2 (build 22621) DWM system backdrops.
// Older Windows, Linux and macOS get the solid window. A material only shows through where
// the page is see-through, so the window background must be fully transparent (#00000000)
// and the renderer paints its own tint (body.mat-window in iced.css).

const os = require('node:os');

const MATERIALS = ['solid', 'acrylic', 'mica'];
const FIRST_BUILD = 22621;

function windowsBuild(release = os.release()) {
  const m = /^10\.0\.(\d+)/.exec(String(release));
  return m ? +m[1] : 0;
}

function materialSupported({ platform = process.platform, release = os.release() } = {}) {
  return platform === 'win32' && windowsBuild(release) >= FIRST_BUILD;
}

function lightGlassSupported({ platform = process.platform, release = os.release() } = {}) {
  const build = windowsBuild(release);
  return platform === 'win32' && build >= 10240 && build < 22000;
}

// What the window will actually use for a setting value: unknown values and unsupported systems get 'solid'.
function resolveMaterial(choice, env) {
  return choice !== 'solid' && MATERIALS.includes(choice) && materialSupported(env) ? choice : 'solid';
}

function preferredMaterial(settings) {
  const choice = settings.matWindow || 'mica';
  if (choice === 'solid' || (settings.bgType === 'color' && settings.bgScope === 'everywhere')) return 'solid';
  if (settings.blur === 'heavy' && settings.perfMode !== 'extreme') return 'acrylic';
  return choice === 'acrylic' ? 'mica' : choice;
}

// BrowserWindow options. Setting the material at creation is more reliable than switching later.
function windowOptions(choice, bg, env) {
  const m = resolveMaterial(choice, env);
  return m === 'solid' ? { backgroundColor: bg } : { backgroundColor: '#00000000', backgroundMaterial: m };
}

// Switch a live window. Returns the material now in use.
function applyMaterial(w, choice, bg, env) {
  if (!w || w.isDestroyed()) return 'solid';
  const nativeBackdrop = materialSupported(env) && typeof w.setBackgroundMaterial === 'function';
  const m = nativeBackdrop ? resolveMaterial(choice, env) : 'solid';
  try {
    w.setBackgroundColor(m === 'solid' ? bg : '#00000000');
    if (nativeBackdrop) w.setBackgroundMaterial(m === 'solid' ? 'none' : m);
  } catch {
    try { w.setBackgroundColor(bg); } catch { }
    return 'solid';
  }
  return m;
}

module.exports = { MATERIALS, FIRST_BUILD, windowsBuild, materialSupported, lightGlassSupported, resolveMaterial, preferredMaterial, windowOptions, applyMaterial };
