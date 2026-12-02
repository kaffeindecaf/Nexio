'use strict';
/* =====================================================================
   Iced look: monochrome themes, acrylic glass, grain and the dot pattern.
   Ported from kaffeinsexecutor/native_workspace, not imitated:
     palettes ............ ui_config.h  palettes[]
     header + dot grid ... experience.h headerForPalette(), paintThemeHeader()
     opening shine ....... experience.h drawHeaderShine()
     acrylic recipe ...... custom_glass.h (blur 28, tint 72%, saturation 125%, grain 25)
     grain tile .......... custom_glass.h grainAt()
   Styles live in iced.css.
   ===================================================================== */

// Iced's monochrome palettes. panel2 = Iced's "soft" surface.
const ICED_THEMES = {
  'iced-graphite': { name: 'Graphite', bg: '#090909', panel: '#111111', panel2: '#202020', border: '#262626', text: '#f2f2f2', muted: '#909090', accent: '#eeeeee' },
  'iced-obsidian': { name: 'Obsidian', bg: '#030303', panel: '#090909', panel2: '#191919', border: '#202020', text: '#f2f2f2', muted: '#8a8a8a', accent: '#ffffff' },
  'iced-slate': { name: 'Slate', bg: '#171717', panel: '#202020', panel2: '#303030', border: '#383838', text: '#eeeeee', muted: '#a0a0a0', accent: '#d6d6d6' },
  'iced-carbon': { name: 'Carbon', bg: '#101010', panel: '#161616', panel2: '#242424', border: '#303030', text: '#e8e8e8', muted: '#969696', accent: '#bdbdbd' },
  'iced-ember': { name: 'Ember', bg: '#090909', panel: '#111111', panel2: '#202020', border: '#262626', text: '#f2f2f2', muted: '#909090', accent: '#ffb071' },
  'iced-frost': { name: 'Frost', bg: '#090909', panel: '#111111', panel2: '#202020', border: '#262626', text: '#f2f2f2', muted: '#909090', accent: '#9dd8ff' },
  'iced-light': { name: 'Light', bg: '#ececec', panel: '#f4f4f4', panel2: '#dedede', border: '#d4d4d4', text: '#181818', muted: '#767676', accent: '#1c1c1c' }
};
// headerTint, headerDots, backdropLift, accentDots: the extra Palette fields in ui_config.h
const ICED_LOOK = {
  'iced-graphite': { tint: .08 }, 'iced-obsidian': { tint: .08 }, 'iced-carbon': { tint: .08 }, 'iced-light': { tint: .08 },
  'iced-slate': { tint: .09, dots: .28, lift: .56 },
  'iced-ember': { tint: .22, dots: .24, accentDots: true },
  'iced-frost': { tint: .22 }
};

// Iced themes go first in the picker.
(() => {
  const rest = Object.entries(THEMES);
  for (const [k] of rest) delete THEMES[k];
  Object.assign(THEMES, ICED_THEMES, Object.fromEntries(rest));
  for (const k of Object.keys(ICED_THEMES)) THEME_STYLES[k] = 'iced';
})();

Object.assign(DEFAULT_SETTINGS, {
  theme: 'iced-graphite', colors: (({ name, ...c }) => c)(ICED_THEMES['iced-graphite']),
  radius: 6, glow: false, ntBlobs: false,
  matWindow: 'mica',     // solid | acrylic | mica (Windows 11 22H2+). Mica samples the wallpaper once; acrylic re-blurs whatever moves behind the window
  win10Glass: false,
  matTint: 72,           // % of the theme color over acrylic (Iced "opacity"); also the menus and dialogs
  matTintMica: 45,       // % over mica. Mica is already a tinted wallpaper colour, so it needs less
  matPopups: true,       // menus, dialogs and dropdowns are glass
  matGrain: 25,          // 0..100
  matPattern: 'theme'    // theme | dots | off
});

// Iced themes are calm: no animated scene on "Auto", the dot pattern does that job.
const nxLiveKindIced = nxLiveKind;
nxLiveKind = function () {
  const s = S.settings;
  if (s && ICED_LOOK[s.theme] && (s.liveWallpaper || 'auto') === 'auto') return null;
  return nxLiveKindIced();
};

/* ------------------------------------------------------------ grain */
// The same 64x64 table as grainAt(): a hashed value in -7..8 per pixel, times grain/100
// (integer division, like the C++), added to every channel.
let nxGrainKey = '';
function nxIcedGrain(grain) {
  const dpr = devicePixelRatio || 1, key = grain + '@' + dpr, root = document.documentElement.style;
  if (key === nxGrainKey) return;
  nxGrainKey = key;
  if (!(grain > 0)) { root.setProperty('--mat-grain', 'none'); return; }
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d'), img = g.createImageData(64, 64);
  for (let i = 0; i < 4096; i++) {
    let h = Math.imul(i, 374761393) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    const v = Math.trunc(((h & 15) - 7) * grain / 100);
    const o = i * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = v > 0 ? 255 : 0;
    // +v levels on a dark surface is white at alpha v/255. Taking v levels off a dark surface
    // needs proportionally more black, so darkening is weighted up.
    img.data[o + 3] = Math.min(255, Math.abs(v) * (v > 0 ? 1 : 6));
  }
  g.putImageData(img, 0, 0);
  root.setProperty('--mat-grain', `url("${cv.toDataURL()}")`);
  root.setProperty('--mat-grain-size', 64 / dpr + 'px'); // one tile pixel per screen pixel
}

/* ------------------------------------------------------------ apply */
let nxMaterial = { material: 'solid', supported: false };
let nxMaterialRequest = null;
let nxWallpaperSample;
const nxReducedTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
nxReducedTransparency.addEventListener('change', nxIcedApply);

async function nxBuildWallpaperGlass() {
  const wallpaper = await api.lightGlassWallpaper();
  if (!wallpaper) return;
  const worker = new Worker('glass-wallpaper-worker.js');
  try {
    const variants = await new Promise(resolve => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onerror = () => resolve(null);
      worker.onmessageerror = () => resolve(null);
      worker.postMessage(new Blob([wallpaper.bytes], { type: wallpaper.type }));
    });
    for (const [mode, blob] of Object.entries(variants || {})) {
      document.documentElement.style.setProperty('--glass-image-' + mode, `url("${URL.createObjectURL(blob)}")`);
    }
  } finally {
    worker.terminate();
  }
}

function nxIcedApply() {
  const s = S.settings;
  if (!s || !s.colors) return;
  const b = document.body, root = document.documentElement.style, c = s.colors;
  const look = ICED_LOOK[s.theme], L = look || { tint: .08 };
  const soft = c.panel2 || c.panel || c.bg;
  const mix = (x, y, t) => { const A = hexToRgb(x), B = hexToRgb(y); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(', ')})`; };
  root.setProperty('--hdr-top', mix(soft, c.accent, L.tint));
  root.setProperty('--hdr-bottom', mix(c.bg, c.accent, L.tint * .25));
  root.setProperty('--field-top', mix(c.bg, soft, L.lift || 0));
  const dots = s.matPattern === 'off' ? 0 : s.matPattern === 'dots' ? (L.dots || .24) : (L.dots || 0);
  root.setProperty('--hdr-dots', dots);
  // Iced's wallpaper grid is 52% of the header's; themes without dots get a faint one unless the pattern is off
  root.setProperty('--nt-dots', s.matPattern === 'off' ? 0 : dots ? dots * .52 : .08);
  root.setProperty('--dot-ink', L.accentDots ? c.accent : c.text);
  const frost = v => Math.min(95, Math.max(20, +v || 0));
  root.setProperty('--mat-tint', frost(s.matTint || 72) + '%');
  // The operating system draws the backdrop using its own light or dark mode.
  // A dark theme over a light backdrop (or the other way round) looks washed out, so cover more of it.
  const { material } = nxMaterial;
  const macGlass = material === 'vibrancy';
  let body = material === 'mica' || macGlass ? frost(s.matTintMica ?? 45) : frost(s.matTint || 72);
  if (nxMaterial.osDark !== undefined && nxMaterial.osDark === b.classList.contains('light')) body = Math.max(body, 86);
  root.setProperty('--mat-body-tint', body + '%');
  b.classList.toggle('mat-header', !!look);
  b.classList.toggle('mat-dots', dots > 0);
  b.classList.toggle('mat-window', material !== 'solid');
  b.classList.toggle('mac-glass', macGlass);
  const wallpaperChoice = nxMaterial.lightGlass ? s.win10Glass === true :
    s.matWindow === 'wallpaper' || (s.matWindow !== 'solid' && s.blur === 'clear');
  const wallpaperGlass = nxMaterial.wallpaper && material === 'solid' && wallpaperChoice && s.blur !== 'off' &&
    s.perfMode !== 'extreme' && !b.classList.contains('has-bg') && !nxReducedTransparency.matches;
  b.classList.toggle('win10-ui', !!nxMaterial.lightGlass);
  b.classList.toggle('wallpaper-glass', !!wallpaperGlass);
  if (wallpaperGlass) {
    b.dataset.glassBlur = ['clear', 'heavy'].includes(s.blur) ? s.blur : 'light';
    if (!nxWallpaperSample) nxWallpaperSample = nxBuildWallpaperGlass().catch(() => {});
  } else delete b.dataset.glassBlur;
  b.classList.toggle('mat-acrylic', !['off', 'clear'].includes(s.blur) && s.matPopups !== false && s.perfMode !== 'extreme');
  b.classList.toggle('acrylic-heavy', material === 'acrylic' && s.blur === 'heavy' &&
    s.perfMode !== 'extreme' && s.matWindow !== 'solid' && s.bgType !== 'color');
  nxIcedGrain(s.perfMode === 'extreme' ? 0 : +(s.matGrain ?? 25));
  // the window material is applied by the main process; ask once per setting change
  const { matWindow, blur, perfMode, bgType, bgScope } = s;
  const appearance = { matWindow, blur, perfMode, bgType, bgScope, reducedTransparency: nxReducedTransparency.matches };
  const key = JSON.stringify(appearance);
  if (nxMaterialRequest?.key !== key) {
    const request = { key };
    nxMaterialRequest = request;
    api.windowMaterial(appearance).then(st => {
      if (nxMaterialRequest !== request) return;
      nxMaterial = st;
      nxIcedApply();
    }).catch(() => {
      if (nxMaterialRequest === request) nxMaterialRequest = null;
    });
  }
}
api.on('os-theme', st => { if (st) { nxMaterial.osDark = !!st.osDark; nxIcedApply(); } });

const nxApplySettingsIced = applySettings;
applySettings = function () { nxApplySettingsIced(); nxIcedApply(); };

/* ------------------------------------------------------------ header height + opening shine */
function nxIcedMeasure() {
  const app = $('#app'), tb = $('#toolbar');
  if (!app || !tb) return;
  const h = Math.round(tb.getBoundingClientRect().bottom - app.getBoundingClientRect().top);
  if (h > 0) document.documentElement.style.setProperty('--hdr-h', h + 'px');
}
// A 650 ms light sweep along the bottom edge of the header, once after the intro and on theme
// changes. Skipped on light themes, like Iced.
function nxIcedShine() {
  const tb = $('#toolbar'), b = document.body;
  if (!tb || b.classList.contains('light') || b.classList.contains('no-anim') || !b.classList.contains('mat-header')) return;
  tb.classList.remove('mat-shine'); void tb.offsetWidth; tb.classList.add('mat-shine');
  clearTimeout(nxIcedShine.t);
  nxIcedShine.t = setTimeout(() => tb.classList.remove('mat-shine'), 700);
}
(() => {
  const start = () => {
    nxIcedMeasure();
    if (window.ResizeObserver) { const ro = new ResizeObserver(nxIcedMeasure); [$('#titlebar'), $('#toolbar')].forEach(el => el && ro.observe(el)); }
    // shine once the intro is out of the way
    const t0 = Date.now(), wait = setInterval(() => {
      const sp = $('#splash');
      if (!sp || sp.classList.contains('hide') || Date.now() - t0 > 10000) { clearInterval(wait); setTimeout(nxIcedShine, 250); }
    }, 100);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
const nxApplyThemeIced = applyTheme;
applyTheme = function (k) { nxApplyThemeIced(k); setTimeout(nxIcedShine, 60); };

/* ------------------------------------------------------------ settings */
const nxMacMaterial = navigator.platform.startsWith('Mac');
const nxMicaFrost = s => !['solid', 'wallpaper'].includes(s.matWindow) &&
  (nxMacMaterial || !['clear', 'off', 'heavy'].includes(s.blur));
const nxFrostValue = s => nxMicaFrost(s) ? +(s.matTintMica ?? 45) : +(s.matTint || 72);
const nxRenderSettingsIced = renderSettings;
renderSettings = function (el) {
  nxRenderSettingsIced(el);
  const ap = $('#sec-appearance', el);
  if (!ap) return;
  const s = S.settings;
  let nativeBackdrop = nxMaterial.supported;
  let canUseLightGlass = nxMaterial.lightGlass;
  let canUseWallpaper = nxMaterial.wallpaper;
  const opt = (title, desc, ctl) => `<div class="opt"><div class="ol"><b>${title}</b><small>${desc}</small></div><div class="oc">${ctl}</div></div>`;
  const sel = (id, cur, list) => `<select class="inp" id="${id}">${list.map(([v, l]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const range = (id, min, max, v, unit) => `<input type="range" id="${id}" min="${min}" max="${max}" value="${v}"><span class="rv" id="${id}-v">${v}${unit}</span>`;
  ap.insertAdjacentHTML('beforeend', `<h3 class="mat-h">Glass</h3>` +
    opt('Window material', '', sel('mat-win', s.matWindow, [['solid', 'Solid'], ['mica', 'Adaptive'], ['wallpaper', 'Cached wallpaper']])) +
    opt('Wallpaper glass (Windows 10)', 'Uses your wallpaper for Clear, Light and Heavy. Paused in Extreme mode, with a whole-window background, or when reduced transparency is on.',
      `<label class="switch"><input type="checkbox" id="mat-win10-glass" aria-label="Wallpaper glass (Windows 10)" ${s.win10Glass === true ? 'checked' : ''}><b></b></label>`) +
    opt('Frost', 'How much of the theme color covers the glass. Mica and acrylic each keep their own.', range('mat-tint', 20, 95, nxFrostValue(s), '%')) +
    opt('Glass menus and dialogs', 'Menus, dialogs, toasts and the address bar dropdown blur what’s behind them.',
      `<label class="switch"><input type="checkbox" id="mat-pop" ${s.matPopups !== false ? 'checked' : ''}><b></b></label>`) +
    opt('Grain', 'A fixed noise texture over glass and panels, like the noise layer in Windows acrylic.', range('mat-grain', 0, 100, +(s.matGrain ?? 25), '%')) +
    opt('Pattern', 'Dots in the title bar and behind the new tab page. Slate and Ember have them by default.',
      sel('mat-pat', s.matPattern || 'theme', [['theme', 'Theme default'], ['dots', 'Dots'], ['off', 'Off']])));
  const save = () => { saveSettings(); nxIcedApply(); };
  const frostSync = () => {
    const v = nativeBackdrop ? nxFrostValue(s) : +(s.matTint || 72), r = $('#mat-tint', el);
    r.value = v; $('#mat-tint-v', el).textContent = v + '%';
    const frost = r.closest('.opt');
    const wallpaper = canUseLightGlass ? s.win10Glass === true :
      canUseWallpaper && (s.matWindow === 'wallpaper' || (s.matWindow !== 'solid' && s.blur === 'clear'));
    frost.querySelector('b').textContent = wallpaper ? 'Wallpaper glass tint' :
      !nativeBackdrop ? 'Menu and dialog frost' : !nxMacMaterial && nxMicaFrost(s) ? 'Frost (Mica)' : 'Frost';
    frost.querySelector('small').textContent = wallpaper ? 'Lower the tint to show more of the wallpaper.' :
      nxMacMaterial || nativeBackdrop ? 'How much of the theme color covers the glass.' : 'Adjust the tint of in-app glass.';
  };
  const materialSync = () => {
    const input = $('#mat-win', el);
    if (!input) return;
    const acrylic = $('[data-key="blur"]', el);
    const heavyAvailable = !!canUseWallpaper;
    if (canUseWallpaper && !acrylic.querySelector('[value="clear"]')) {
      acrylic.add(new Option('Clear', 'clear'), 1);
    }
    $('option[value="heavy"]', acrylic).disabled = !heavyAvailable;
    acrylic.value = !heavyAvailable && ['heavy', 'clear'].includes(s.blur) ? 'light' : s.blur;
    $('option[value="wallpaper"]', input).hidden = !canUseWallpaper || canUseLightGlass;
    $('option[value="mica"]', input).disabled = !nativeBackdrop;
    input.closest('.opt').hidden = canUseLightGlass || (!nativeBackdrop && !canUseWallpaper);
    input.value = s.matWindow === 'wallpaper' && canUseWallpaper ? 'wallpaper' : nativeBackdrop && s.matWindow !== 'solid' ? 'mica' : 'solid';
    input.closest('.opt').querySelector('small').textContent = nxMacMaterial
      ? 'Adaptive uses macOS vibrancy and glass search fields. Extreme mode and whole-window colors use a solid backdrop.'
      : nativeBackdrop
      ? 'Adaptive uses Mica for Light and live Acrylic for Heavy. Clear and Cached wallpaper use a static wallpaper layer.'
      : 'Cached wallpaper offers Clear, Light and Heavy glass.';
    acrylic.closest('.opt').querySelector('small').textContent = canUseLightGlass
      ? 'Enable Wallpaper glass below to use Clear, Light or Heavy behind the interface.'
      : canUseWallpaper ? 'Clear shows sharp wallpaper. Light softens the backdrop. Heavy gives the strongest blur.'
        : 'Light frosts menus and dialogs where supported.';
    frostSync();
  };
  const lightGlassControl = $('#mat-win10-glass', el);
  lightGlassControl.closest('.opt').hidden = !nxMaterial.lightGlass;
  lightGlassControl.onchange = () => { s.win10Glass = lightGlassControl.checked; frostSync(); save(); };
  materialSync();
  $('[data-key="blur"]', el).addEventListener('change', frostSync);
  $('#mat-win', el).onchange = e => { s.matWindow = e.target.value; frostSync(); save(); };
  $('#mat-tint', el).oninput = e => {
    const v = +e.target.value;
    if (nativeBackdrop && nxMicaFrost(s)) s.matTintMica = v; else s.matTint = v;
    $('#mat-tint-v', el).textContent = v + '%';
    save();
  };
  $('#mat-pop', el).onchange = e => { s.matPopups = e.target.checked; save(); };
  $('#mat-grain', el).oninput = e => { s.matGrain = +e.target.value; $('#mat-grain-v', el).textContent = s.matGrain + '%'; save(); };
  $('#mat-pat', el).onchange = e => { s.matPattern = e.target.value; save(); if (active && active.internal === 'newtab') renderInternal('newtab'); };
  api.windowMaterial().then(st => {
    if (!st || !ap.isConnected) return;
    nativeBackdrop = st.supported;
    canUseLightGlass = st.lightGlass;
    canUseWallpaper = st.wallpaper;
    lightGlassControl.closest('.opt').hidden = !st.lightGlass;
    materialSync();
  }).catch(() => { });
};
