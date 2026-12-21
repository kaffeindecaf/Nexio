'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createEaglerMods, BUILTIN_MODS, normalizeMcVersion, modCompatibility } = require('../lib/eagler-mods');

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

test('1.8.8 skips previously enabled Nexio HUD mods while keeping movement and zoom', t => {
  const dir = tempDir(t);
  const mods = createEaglerMods({ dir });
  for (const { id } of BUILTIN_MODS) mods.installBuiltin(id);
  const restarted = createEaglerMods({ dir });
  assert.deepEqual(restarted.enabledScripts('1.8.8').map(({ id }) => id), ['toggle-sprint', 'quick-zoom']);
  assert.equal(restarted.enabledScripts('1.12.2').length, BUILTIN_MODS.length);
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

test('a late ModAPI starts an imported script once per game document and invalid updates preserve it', async t => {
  const dir = tempDir(t);
  const file = path.join(dir, 'test.js');
  const mods = createEaglerMods({ dir: path.join(dir, 'store') });
  fs.writeFileSync(file, 'ModAPI.starts++');
  assert.ok(mods.installFromFile(file).ok);
  fs.writeFileSync(file, 'function broken(');
  assert.match(mods.installFromFile(file).error, /Invalid JavaScript/);
  const script = new (require('node:vm').Script)(mods.enabledScripts('1.8.8')[0].code);
  const page = { setInterval, clearInterval };
  const pending = script.runInNewContext(page);
  script.runInNewContext(page);
  page.ModAPI = { starts: 0 };
  await pending;
  assert.equal(page.ModAPI.starts, 1);
});

test('Modrinth downloads keep their version and Java files stay out of the 1.8.8 client', async t => {
  const dir = tempDir(t);
  const mods = createEaglerMods({ dir, fetchFn: async () => new Response('console.log(42)') });
  for (const [slug, mcVersion, fileName] of [
    ['server', '1.8.8', 'server.jar'], ['client', '1.8.8', 'client.js'], ['other', '1.12.2', 'other.js']
  ]) {
    const result = await mods.installFromModrinth({
      slug, mcVersion, fileName, downloadUrl: 'https://cdn.modrinth.com/' + fileName
    });
    assert.ok(result.ok, result.error);
  }
  const restarted = createEaglerMods({ dir });
  assert.deepEqual(restarted.enabledScripts('1.8.8').map(mod => mod.id), ['mr-client']);
  assert.equal(restarted.list().installed.find(mod => mod.modrinthSlug === 'client').mcVersion, '1.8.8');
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

test('normalizeMcVersion handles 1.8, 1.12, 1.21+, wasm suffixes, custom, and future versions', () => {
  assert.equal(normalizeMcVersion('1.8'), '1.8.8');
  assert.equal(normalizeMcVersion('1.8.8'), '1.8.8');
  assert.equal(normalizeMcVersion('1.8.8-wasm'), '1.8.8');
  assert.equal(normalizeMcVersion('1.12'), '1.12.2');
  assert.equal(normalizeMcVersion('1.12.1'), '1.12.2');
  assert.equal(normalizeMcVersion('1.12.2-wasm'), '1.12.2');
  assert.equal(normalizeMcVersion('1.21'), '1.21');
  assert.equal(normalizeMcVersion('1.21.1'), '1.21');
  assert.equal(normalizeMcVersion('1.21.4-wasm-gc'), '1.21');
  assert.equal(normalizeMcVersion('1.21+'), '1.21');
  assert.equal(normalizeMcVersion('1.5'), '1.5.2');
  assert.equal(normalizeMcVersion('1.5.2'), '1.5.2');
  assert.equal(normalizeMcVersion('Custom'), 'custom');
  assert.equal(normalizeMcVersion('all'), '');
  assert.equal(normalizeMcVersion(''), '');
  assert.equal(normalizeMcVersion('1.22.1-wasm'), '1.22.1');
});

test('built-in mods work across 1.12, 1.12.2, 1.21, 1.21.4, and custom with list(version) metadata', t => {
  const dir = tempDir(t);
  const mods = createEaglerMods({ dir });
  for (const { id } of BUILTIN_MODS) mods.installBuiltin(id);

  assert.equal(mods.enabledScripts('1.12').length, BUILTIN_MODS.length);
  assert.equal(mods.enabledScripts('1.12.2-wasm').length, BUILTIN_MODS.length);
  assert.equal(mods.enabledScripts('1.21').length, BUILTIN_MODS.length);
  assert.equal(mods.enabledScripts('1.21.4').length, BUILTIN_MODS.length);
  assert.equal(mods.enabledScripts('custom').length, BUILTIN_MODS.length);
  assert.deepEqual(mods.enabledScripts('1.8.8').map(m => m.id), ['toggle-sprint', 'quick-zoom']);

  const list121 = mods.list('1.21');
  assert.ok(list121.catalog.every(m => m.compatible === true && m.blocked === ''));
  assert.ok(list121.installed.every(m => m.compatible === true && m.blocked === ''));

  const list188 = mods.list('1.8.8');
  const fps188 = list188.catalog.find(m => m.id === 'fps-hud');
  assert.equal(fps188.compatible, false);
  assert.match(fps188.blocked, /1\.8\.8/);
  assert.equal(mods.checkCompatibility('fps-hud', '1.8.8').compatible, false);
  assert.equal(mods.checkCompatibility('fps-hud', '1.12.2').compatible, true);
  assert.equal(mods.checkCompatibility('fps-hud', '1.21').compatible, true);
});

test('installFromFile and installFromUrl reject .jar/.zip clearly, strip BOM, and persist mcVersion', async t => {
  const dir = tempDir(t);
  const storeDir = path.join(dir, 'store');
  const mods = createEaglerMods({
    dir: storeDir,
    fetchFn: async () => new Response('\uFEFFwindow.__urlMod = 1;')
  });

  const jarFile = path.join(dir, 'sodium.jar');
  fs.writeFileSync(jarFile, 'not a jar', 'utf8');
  assert.match(mods.installFromFile(jarFile).error, /\.js/);

  const zipUrlRes = await mods.installFromUrl('https://mods.example.com/pack.zip');
  assert.match(zipUrlRes.error, /\.js/);

  const bomFile = path.join(dir, 'bom-mod.js');
  fs.writeFileSync(bomFile, '\uFEFFwindow.__bomOk = true;', 'utf8');
  const fileRes = mods.installFromFile(bomFile, { mcVersion: '1.21.4' });
  assert.equal(fileRes.ok, true);
  assert.equal(fileRes.mod.mcVersion, '1.21');

  const urlRes = await mods.installFromUrl('https://mods.example.com/hud.js', { mcVersion: '1.12' });
  assert.equal(urlRes.ok, true);
  assert.equal(urlRes.mod.mcVersion, '1.12.2');

  const reloaded = createEaglerMods({ dir: storeDir });
  assert.deepEqual(reloaded.enabledScripts('1.21').map(m => m.id), [fileRes.mod.id]);
  assert.deepEqual(reloaded.enabledScripts('1.12.2').map(m => m.id), [urlRes.mod.id]);
  assert.equal(reloaded.enabledScripts('custom').length, 2);
});

test('Modrinth normalizes 1.12/1.21 versions, safely attaches companion HUD, and remove cleans up .jar assets', async t => {
  const dir = tempDir(t);
  const mods = createEaglerMods({
    dir,
    fetchFn: async () => new Response('fake-jar-bytes')
  });

  const r12 = await mods.installFromModrinth({
    slug: 'opt-pack',
    title: 'Opt Pack',
    mcVersion: '1.12',
    fileName: 'opt-pack.jar',
    downloadUrl: 'https://cdn.modrinth.com/opt-pack.jar'
  });
  assert.equal(r12.ok, true);
  assert.equal(r12.mod.mcVersion, '1.12.2');

  const r21 = await mods.installFromModrinth({
    slug: 'modern-pack',
    title: 'Modern Pack',
    mcVersion: '1.21.4',
    fileName: 'modern-pack.jar',
    downloadUrl: 'https://cdn.modrinth.com/modern-pack.jar'
  });
  assert.equal(r21.ok, true);
  assert.equal(r21.mod.mcVersion, '1.21');

  const s12 = mods.enabledScripts('1.12.2-wasm');
  assert.deepEqual(s12.map(m => m.id), ['mr-opt-pack']);
  assert.ok(s12[0].code.includes('document.body || document.documentElement'));

  const s21 = mods.enabledScripts('1.21');
  assert.deepEqual(s21.map(m => m.id), ['mr-modern-pack']);

  assert.equal(modCompatibility({ source: 'modrinth', mcVersion: '1.12.2', fileName: 'a.jar' }, '1.12'), '');
  assert.match(modCompatibility({ source: 'modrinth', mcVersion: '1.21', fileName: 'a.jar' }, '1.12.2'), /For MC 1\.21/);

  const jarPath = path.join(dir, 'mr-opt-pack.jar');
  assert.equal(fs.existsSync(jarPath), true);
  mods.remove('mr-opt-pack');
  assert.equal(fs.existsSync(jarPath), false);
  assert.equal(fs.existsSync(path.join(dir, 'mr-opt-pack.js')), false);
});
