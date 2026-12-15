'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createEaglerMods, BUILTIN_MODS } = require('../lib/eagler-mods');

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-eagler-mods-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('BUILTIN_MODS includes all 6 expected mods with valid JavaScript syntax', () => {
  const ids = BUILTIN_MODS.map(m => m.id);
  assert.deepEqual(ids, ['skyblock-pack', 'fps-hud', 'keystrokes', 'toggle-sprint', 'quick-zoom', 'lan-helper']);
  for (const mod of BUILTIN_MODS) {
    assert.ok(mod.name && mod.version && mod.author && mod.description && mod.category);
    assert.equal(typeof mod.code, 'string');
    assert.ok(mod.code.length > 50);
    // Compile-check each mod body as valid JavaScript
    assert.doesNotThrow(() => new Function(mod.code), `Mod ${mod.id} has invalid JS syntax`);
  }
});

test('skyblock-pack built-in mod supports all versions, installs cleanly, and appears in enabledScripts()', t => {
  const mod = BUILTIN_MODS.find(m => m.id === 'skyblock-pack');
  assert.ok(mod, 'skyblock-pack should exist in BUILTIN_MODS');
  assert.equal(mod.name, 'SkyBlock Co-op Pack');
  assert.equal(mod.version, '1.0.0');
  assert.equal(mod.author, 'Nexio');
  assert.equal(mod.category, 'gamemode');
  assert.equal(mod.allVersions, true);
  assert.deepEqual(mod.versions, ['1.12.2', '1.8.8', '1.21', '1.5.2', 'custom']);
  assert.equal(mod.code.includes('innerHTML'), false);
  assert.doesNotThrow(() => new Function(mod.code));

  const dir = tempDir(t);
  const mods = createEaglerMods({ dir });

  const catalogItem = mods.list().catalog.find(m => m.id === 'skyblock-pack');
  assert.ok(catalogItem);
  assert.equal(catalogItem.allVersions, true);
  assert.deepEqual(catalogItem.versions, ['1.12.2', '1.8.8', '1.21', '1.5.2', 'custom']);
  assert.equal(Object.hasOwn(catalogItem, 'code'), false);

  const installed = mods.installBuiltin('skyblock-pack');
  assert.equal(installed.ok, true);
  assert.equal(installed.mod.id, 'skyblock-pack');
  assert.equal(installed.mod.enabled, true);
  assert.equal(fs.existsSync(path.join(dir, 'skyblock-pack.js')), true);

  const scripts = mods.enabledScripts();
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].id, 'skyblock-pack');
  assert.equal(scripts[0].name, 'SkyBlock Co-op Pack');
  assert.doesNotThrow(() => new Function(scripts[0].code));
});

test('installBuiltin, toggle, remove, persistence, and catalog shape', t => {
  const dir = tempDir(t);
  const mods = createEaglerMods({ dir });

  const initial = mods.list();
  assert.equal(initial.catalog.length, 6);
  assert.equal(initial.installed.length, 0);
  for (const item of initial.catalog) {
    assert.equal(Object.hasOwn(item, 'code'), false);
    assert.equal(item.installed, false);
    assert.equal(item.enabled, false);
  }

  assert.ok(mods.installBuiltin('does-not-exist').error);

  const installed = mods.installBuiltin('fps-hud');
  assert.equal(installed.ok, true);
  assert.equal(installed.mod.id, 'fps-hud');
  assert.equal(installed.mod.enabled, true);
  assert.equal(installed.installed.length, 1);
  assert.equal(fs.existsSync(path.join(dir, 'fps-hud.js')), true);
  assert.equal(fs.existsSync(path.join(dir, 'manifest.json')), true);

  const fpsCatalog = installed.catalog.find(m => m.id === 'fps-hud');
  assert.equal(fpsCatalog.installed, true);
  assert.equal(fpsCatalog.enabled, true);

  // Toggle off
  const toggled = mods.toggle('fps-hud', false);
  assert.equal(toggled.installed[0].enabled, false);
  assert.equal(toggled.catalog.find(m => m.id === 'fps-hud').enabled, false);
  assert.equal(mods.enabledScripts().length, 0);

  // Reload from disk preserves manifest state
  const reloaded = createEaglerMods({ dir });
  assert.equal(reloaded.list().installed.length, 1);
  assert.equal(reloaded.list().installed[0].enabled, false);

  reloaded.toggle('fps-hud', true);
  assert.equal(reloaded.enabledScripts().length, 1);

  // Remove deletes file and manifest entry
  const afterRemove = reloaded.remove('fps-hud');
  assert.equal(afterRemove.installed.length, 0);
  assert.equal(fs.existsSync(path.join(dir, 'fps-hud.js')), false);
});

test('enabledScripts() wraps scripts in a crash-safe IIFE', t => {
  const dir = tempDir(t);
  const srcFile = path.join(dir, 'buggy.js');
  fs.writeFileSync(srcFile, 'throw new Error("boom from mod");', 'utf8');

  const modsDir = path.join(dir, 'store');
  const mods = createEaglerMods({ dir: modsDir });
  const res = mods.installFromFile(srcFile);
  assert.equal(res.ok, true);

  const scripts = mods.enabledScripts();
  assert.equal(scripts.length, 1);
  assert.ok(scripts[0].code.startsWith('(function(){'));
  assert.ok(scripts[0].code.includes('[Nexio Mod]'));

  // Executing the wrapped script must NOT throw and should log via console.warn
  const warnings = [];
  const fn = new Function('console', scripts[0].code);
  assert.doesNotThrow(() => fn({ warn: (...args) => warnings.push(args) }));
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0][0], '[Nexio Mod]');
  assert.equal(warnings[0][1], 'buggy');
});

test('installFromUrl validates HTTPS, enforces 512 KB cap, rejects HTML/empty, and installs valid JS', async t => {
  const dir = tempDir(t);
  const hugePayload = Buffer.alloc(600 * 1024, 'a');

  const mockFetch = async url => {
    if (url === 'https://mods.example.com/crosshair.js') {
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        arrayBuffer: async () => Buffer.from('console.log("crosshair loaded");', 'utf8')
      };
    }
    if (url === 'https://mods.example.com/error.html') {
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        arrayBuffer: async () => Buffer.from('<!DOCTYPE html><html><body>404</body></html>', 'utf8')
      };
    }
    if (url === 'https://mods.example.com/empty.js') {
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        arrayBuffer: async () => Buffer.from('   \n  ', 'utf8')
      };
    }
    if (url === 'https://mods.example.com/huge.js') {
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        arrayBuffer: async () => hugePayload
      };
    }
    return { ok: false, status: 500, headers: new Map(), arrayBuffer: async () => Buffer.alloc(0) };
  };

  const mods = createEaglerMods({ dir, fetchFn: mockFetch });

  assert.ok((await mods.installFromUrl('http://mods.example.com/crosshair.js')).error);
  assert.ok((await mods.installFromUrl('https://mods.example.com/error.html')).error);
  assert.ok((await mods.installFromUrl('https://mods.example.com/empty.js')).error);
  assert.ok((await mods.installFromUrl('https://mods.example.com/huge.js')).error);
  assert.ok((await mods.installFromUrl('https://mods.example.com/fail.js')).error);

  const ok = await mods.installFromUrl('https://mods.example.com/crosshair.js');
  assert.equal(ok.ok, true);
  assert.ok(ok.mod.id.startsWith('url-'));
  assert.equal(ok.mod.name, 'crosshair');
  assert.equal(ok.mod.enabled, true);
  assert.equal(fs.existsSync(path.join(dir, `${ok.mod.id}.js`)), true);
  assert.equal(mods.enabledScripts().length, 1);
});

test('installFromFile validates extension, existence, size cap, and copies into mods dir', t => {
  const dir = tempDir(t);
  const storeDir = path.join(dir, 'mods');
  const mods = createEaglerMods({ dir: storeDir });

  // Reject non-.js
  const txtFile = path.join(dir, 'readme.txt');
  fs.writeFileSync(txtFile, 'hello', 'utf8');
  assert.ok(mods.installFromFile(txtFile).error);

  // Reject missing file
  assert.ok(mods.installFromFile(path.join(dir, 'missing.js')).error);

  // Reject oversized file (> 512 KB)
  const bigFile = path.join(dir, 'big.js');
  fs.writeFileSync(bigFile, 'x'.repeat(600 * 1024), 'utf8');
  assert.ok(mods.installFromFile(bigFile).error);

  // Valid .js file
  const goodFile = path.join(dir, 'my-overlay.js');
  fs.writeFileSync(goodFile, 'window.__myOverlay = true;', 'utf8');
  const res = mods.installFromFile(goodFile);
  assert.equal(res.ok, true);
  assert.equal(res.mod.name, 'my-overlay');
  assert.equal(res.mod.source, 'file');
  assert.equal(res.mod.enabled, true);
  assert.equal(fs.existsSync(path.join(storeDir, `${res.mod.id}.js`)), true);
  assert.equal(mods.enabledScripts().length, 1);
});
