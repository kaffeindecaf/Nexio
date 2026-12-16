'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { writeReleaseMetadata } = require('../build/release-metadata');

const version = '2.9.1';
const assets = {
  'windows-nsis-x64': 'Nexio-Setup.exe',
  'windows-portable-x64': 'Nexio.exe',
  'linux-appimage-x64': 'Nexio-2.9.1.AppImage',
  'linux-tar-x64': 'Nexio-2.9.1.tar.gz',
  'macos-dmg-universal': 'Nexio-2.9.1-mac.dmg'
};

async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nexio-release-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  for (const name of Object.values(assets)) await fs.writeFile(path.join(directory, name), name);
  return directory;
}

test('the manifest binds a release version to every platform package digest', async t => {
  const directory = await fixture(t);
  await writeReleaseMetadata(directory, version, 'v' + version);
  const manifest = JSON.parse(await fs.readFile(path.join(directory, 'update-manifest.json'), 'utf8'));
  assert.equal(manifest.schema, 1);
  assert.equal(manifest.version, version);
  const checksums = await fs.readFile(path.join(directory, 'SHA256SUMS'), 'utf8');
  for (const [target, name] of Object.entries(assets)) {
    const sha256 = createHash('sha256').update(name).digest('hex');
    assert.deepEqual(manifest.assets[target], { name, size: Buffer.byteLength(name), sha256 });
    assert.ok(checksums.includes(sha256 + '  ' + name + '\n'));
  }
});

test('a mistagged release or incomplete package set cannot produce metadata', async t => {
  const directory = await fixture(t);
  await assert.rejects(writeReleaseMetadata(directory, version, 'v2.9.0'), /tag must match/);
  await fs.writeFile(path.join(directory, assets['windows-nsis-x64']), '');
  await assert.rejects(writeReleaseMetadata(directory, version, 'v' + version), /Empty release artifact/);
  await fs.unlink(path.join(directory, assets['windows-nsis-x64']));
  await assert.rejects(writeReleaseMetadata(directory, version, 'v' + version), { code: 'ENOENT' });
  await assert.rejects(fs.access(path.join(directory, 'update-manifest.json')), { code: 'ENOENT' });
});

test('a prerelease tag binds the prerelease versions in the package names', async t => {
  const directory = await fixture(t);
  const preview = version + '-rc.2';
  for (const name of Object.values(assets)) {
    if (name.includes(version)) await fs.rename(path.join(directory, name), path.join(directory, name.replace(version, preview)));
  }
  await writeReleaseMetadata(directory, preview, 'v' + preview);
  const manifest = JSON.parse(await fs.readFile(path.join(directory, 'update-manifest.json'), 'utf8'));
  assert.equal(manifest.version, preview);
  assert.equal(manifest.assets['macos-dmg-universal'].name, `Nexio-${preview}-mac.dmg`);
});

test('windows and linux releases omit macos-dmg-universal when macOS build is disabled', async t => {
  const directory = await fixture(t);
  await fs.unlink(path.join(directory, assets['macos-dmg-universal']));
  await writeReleaseMetadata(directory, version, 'v' + version);
  const manifest = JSON.parse(await fs.readFile(path.join(directory, 'update-manifest.json'), 'utf8'));
  assert.equal(manifest.assets['macos-dmg-universal'], undefined);
  assert.equal(manifest.assets['windows-nsis-x64'].name, 'Nexio-Setup.exe');
  assert.equal(manifest.assets['windows-portable-x64'].name, 'Nexio.exe');
  assert.equal(manifest.assets['linux-appimage-x64'].name, `Nexio-${version}.AppImage`);
  assert.equal(manifest.assets['linux-tar-x64'].name, `Nexio-${version}.tar.gz`);
});
