'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { windowsBuild, materialSupported, lightGlassSupported, wallpaperGlassSupported, resolveMaterial, preferredMaterial, windowOptions, applyMaterial } = require('../lib/window-material');

const win11 = { platform: 'win32', release: '10.0.26100' };
const win11first = { platform: 'win32', release: '10.0.22621' };
const win11old = { platform: 'win32', release: '10.0.22000' };
const win10 = { platform: 'win32', release: '10.0.19045' };
const linux = { platform: 'linux', release: '6.8.0-45-generic' };
const mac = { platform: 'darwin' };

test('reads the Windows build number', () => {
  assert.equal(windowsBuild('10.0.26100'), 26100);
  assert.equal(windowsBuild('6.8.0-45-generic'), 0);
  assert.equal(windowsBuild(''), 0);
});

test('materials need Windows 11 22H2 or newer', () => {
  assert.equal(materialSupported(win11), true);
  assert.equal(materialSupported(win11first), true);
  assert.equal(materialSupported(win11old), false);
  assert.equal(materialSupported(win10), false);
  assert.equal(materialSupported(linux), false);
});

test('falls back to solid when unsupported or unknown', () => {
  assert.equal(resolveMaterial('acrylic', win11), 'acrylic');
  assert.equal(resolveMaterial('mica', win11), 'mica');
  assert.equal(resolveMaterial('acrylic', win10), 'solid');
  assert.equal(resolveMaterial('acrylic', linux), 'solid');
  assert.equal(resolveMaterial('tabbed', win11), 'solid');
  assert.equal(resolveMaterial(undefined, win11), 'solid');
});

test('Windows 10 can use the renderer effect without invoking the native backdrop API', () => {
  assert.equal(lightGlassSupported(win10), true);
  assert.ok([win10, win11old, win11].every(env => wallpaperGlassSupported(env)));
  assert.equal(wallpaperGlassSupported(linux), false);
  for (const env of [win11, win11old, linux, { platform: 'win32', release: '6.3.9600' }]) {
    assert.equal(lightGlassSupported(env), false);
  }
  const colors = [];
  const w = { isDestroyed: () => false, setBackgroundColor: color => colors.push(color),
    setBackgroundMaterial: () => assert.fail('Windows 10 should not use native desktop backdrops') };
  assert.equal(applyMaterial(w, 'mica', '#111111', win10), 'solid');
  assert.deepEqual(colors, ['#111111']);
});

test('window options: transparent background only with a material', () => {
  assert.deepEqual(windowOptions('acrylic', '#090909', win11), { backgroundColor: '#00000000', backgroundMaterial: 'acrylic' });
  assert.deepEqual(windowOptions('acrylic', '#090909', linux), { backgroundColor: '#090909' });
  assert.deepEqual(windowOptions('solid', '#090909', win11), { backgroundColor: '#090909' });
});

test('heavy can switch back to Mica and respects solid fills and Extreme mode', () => {
  const settings = { matWindow: 'mica', blur: 'heavy' };
  const choice = appearance => preferredMaterial({ ...settings, ...appearance }, 'win32');
  assert.equal(choice(), 'acrylic');
  assert.equal(choice({ blur: 'light' }), 'mica');
  assert.equal(choice({ blur: 'off' }), 'solid');
  assert.equal(choice({ blur: 'clear' }), 'solid');
  assert.equal(choice({ matWindow: 'wallpaper' }), 'solid');
  assert.equal(choice({ perfMode: 'extreme' }), 'solid');
  assert.equal(choice({ reducedTransparency: true }), 'solid');
  assert.equal(choice({ matWindow: 'solid' }), 'solid');
  assert.equal(choice({ bgType: 'color', bgScope: 'everywhere' }), 'solid');
});

test('switching a live window sets color and material together', () => {
  const calls = [];
  const w = { isDestroyed: () => false, setBackgroundColor: c => calls.push(['color', c]), setBackgroundMaterial: m => calls.push(['material', m]) };
  assert.equal(applyMaterial(w, 'mica', '#111111', win11), 'mica');
  assert.equal(applyMaterial(w, 'solid', '#111111', win11), 'solid');
  assert.deepEqual(calls, [['color', '#00000000'], ['material', 'mica'], ['color', '#111111'], ['material', 'none']]);
});

test('a closed window or a failing call reports solid', () => {
  assert.equal(applyMaterial({ isDestroyed: () => true }, 'acrylic', '#000', win11), 'solid');
  const broken = { isDestroyed: () => false, setBackgroundColor() { }, setBackgroundMaterial() { throw new Error('DWM'); } };
  assert.equal(applyMaterial(broken, 'acrylic', '#000', win11), 'solid');
});

test('macOS uses one native vibrancy material and an opaque Extreme mode', () => {
  const calls = [];
  const w = {
    isDestroyed: () => false,
    setBackgroundColor: color => calls.push(['color', color]),
    setVibrancy: material => calls.push(['vibrancy', material])
  };
  assert.deepEqual(windowOptions('mica', '#111111', mac), {
    backgroundColor: '#00000000', vibrancy: 'under-window'
  });
  assert.equal(applyMaterial(w, 'mica', '#111111', mac), 'vibrancy');
  const extreme = preferredMaterial({ matWindow: 'mica', perfMode: 'extreme' }, mac.platform);
  assert.equal(applyMaterial(w, extreme, '#111111', mac), 'solid');
  assert.deepEqual(calls, [
    ['color', '#00000000'], ['vibrancy', 'under-window'],
    ['color', '#111111'], ['vibrancy', null]
  ]);
});
