'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { EventEmitter } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { test } = require('node:test');
const { createMessage, generateKey, readKey, readPrivateKey, sign } = require('openpgp');
const { checkForUpdate, downloadUpdate } = require('../lib/update-check');
const { updatePackages } = require('../lib/release-packages');

const version = '2.9.1';
const tag = 'v' + version;
const installer = Buffer.from('signed fixture');
const digest = createHash('sha256').update(installer).digest('hex');
const payload = Buffer.from(JSON.stringify({
  schema: 1, version,
  assets: Object.fromEntries([
    ['windows-nsis-x64', 'Nexio-Setup.exe'],
    ['linux-appimage-x64', `Nexio-${version}.AppImage`],
    ['linux-tar-x64', `Nexio-${version}.tar.gz`],
    ['macos-dmg-universal', `Nexio-${version}-mac.dmg`]
  ].map(([target, name]) => [target, { name, size: installer.length, sha256: digest }]))
}));
const allTargets = Object.keys(JSON.parse(payload).assets);
const entry = (tagName = tag, properties = {}) => ({
  tag_name: tagName, prerelease: false, draft: false,
  assets: Object.values(JSON.parse(payload).assets).map(({ name, size }) => ({
    name, size, state: 'uploaded', digest: 'sha256:' + digest
  })),
  ...properties
});
const list = (...entries) => Buffer.from(JSON.stringify(entries));
const latest = list(entry());
const check = (net, session, current, trust, targets = allTargets) => checkForUpdate(net, session, current, trust, targets);

async function signingFixture() {
  const { publicKey, privateKey } = await generateKey({ userIDs: [{ name: 'Update Test' }], curve: 'curve25519' });
  const key = await readKey({ armoredKey: publicKey });
  const signature = await sign({
    message: await createMessage({ binary: payload }),
    signingKeys: await readPrivateKey({ armoredKey: privateKey }),
    detached: true
  });
  return { trust: { armoredKey: publicKey, fingerprint: key.getFingerprint() }, signature: Buffer.from(signature) };
}

function transport(responses) {
  const requested = [];
  const net = {
    request(options) {
      assert.equal(options.credentials, 'omit');
      assert.equal(options.useSessionCookies, false);
      requested.push(options.url);
      const result = responses.shift();
      assert.ok(result);
      const request = new EventEmitter();
      const respond = () => request.emit('response', Object.assign(Readable.from(result.chunks || [result.bytes || result]), {
        statusCode: 200, headers: {}
      }));
      request.end = () => queueMicrotask(() => {
        if (result.redirect) request.emit('redirect', 302, 'GET', result.redirect);
        else respond();
      });
      request.followRedirect = respond;
      request.abort = () => {};
      return request;
    }
  };
  return { net, requested };
}

test('offers a newer release only after verifying its signed metadata', async () => {
  const { trust, signature } = await signingFixture();
  const { net, requested } = transport([latest,
    { redirect: 'https://release-assets.githubusercontent.com/asset', bytes: payload }, signature]);
  assert.deepEqual(await check(net, {}, '2.8.0', trust), {
    tag, version, prerelease: false, verification: 'signature',
    assets: JSON.parse(payload).assets, releaseUrl: 'https://github.com/kaffeindecaf/Nexio/releases/tag/' + tag
  });
  assert.deepEqual(requested, [
    'https://api.github.com/repos/kaffeindecaf/Nexio/releases?per_page=30',
    `https://github.com/kaffeindecaf/Nexio/releases/download/${tag}/update-manifest.json`,
    `https://github.com/kaffeindecaf/Nexio/releases/download/${tag}/update-manifest.json.asc`
  ]);
  const same = transport([latest]);
  assert.deepEqual(await check(same.net, {}, version, trust), { upToDate: true });
  assert.equal(same.requested.length, 1);
});

test('offers GitHub-checksummed prerelease assets on unsigned installations', async () => {
  const { trust } = await signingFixture();
  const unsignedTag = tag + '-unsigned';
  const unsigned = list(entry(unsignedTag, { prerelease: true }));
  const link = { tag: unsignedTag, version, prerelease: true, releaseUrl: 'https://github.com/kaffeindecaf/Nexio/releases/tag/' + unsignedTag };
  assert.deepEqual(await check(transport([unsigned]).net, {}, '2.8.0', trust), link);
  assert.deepEqual(await check(transport([unsigned]).net, {}, '2.10.0', trust), { upToDate: true });
  assert.deepEqual(await check(transport([unsigned]).net, {}, '2.8.0', null), {
    ...link, verification: 'github', assets: JSON.parse(payload).assets
  });
});

test('chooses by SemVer, skips drafts and selects a published package for each platform', async () => {
  const packageFor = name => ({ name, state: 'uploaded', size: installer.length, digest: 'sha256:' + digest });
  const previews = list(
    entry('v2.10.0-rc.2', { prerelease: true, assets: [packageFor('Nexio-2.10.0-rc.2-mac.dmg')] }),
    entry('v9.0.0', { draft: true }),
    entry('v2.10.0-rc.10', { prerelease: true, assets: [packageFor('Nexio-Setup.exe'), packageFor('Nexio-2.10.0-rc.10.AppImage')] }),
    entry('v2.11.0', { assets: [{ ...packageFor('Nexio-Setup.exe'), state: 'new' }] }),
    entry('v2.10.0-rc.3', { prerelease: true, assets: [packageFor('Nexio-Setup.exe')] })
  );
  for (const [platform, arch, env, target, suffix] of [
    ['darwin', 'arm64', {}, 'macos-dmg-universal', 'rc.2'],
    ['darwin', 'x64', {}, 'macos-dmg-universal', 'rc.2'],
    ['win32', 'x64', { PORTABLE_EXECUTABLE_FILE: '1' }, 'windows-nsis-x64', 'rc.10'],
    ['linux', 'x64', { APPIMAGE: '1' }, 'linux-appimage-x64', 'rc.10']
  ]) {
    const targets = updatePackages(platform, arch, env).map(([id]) => id);
    const update = await check(transport([previews]).net, {}, '2.9.9', null, targets);
    assert.equal(update.version, '2.10.0-' + suffix);
    assert.equal(update.prerelease, true);
    assert.deepEqual(Object.keys(update.assets), [target]);
  }
  assert.deepEqual(await check(transport([previews]).net, {}, '2.10.0', null), { upToDate: true });
  const stable = await check(transport([list(entry('v2.10.0'))]).net, {}, '2.10.0-rc.10', null);
  assert.equal(stable.version, '2.10.0');
});

test('saves packages from the exact published tag for each platform', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nexio-package-check-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const unsignedTag = tag + '-unsigned';
  const update = await check(transport([list(entry(unsignedTag, { prerelease: true }))]).net, {}, '2.8.0', null);
  for (const [target, { name }] of Object.entries(update.assets)) {
    const destination = path.join(directory, name);
    const { net, requested } = transport([installer]);
    await downloadUpdate(net, {}, update, target, destination);
    assert.deepEqual(await fs.readFile(destination), installer);
    assert.equal(requested[0], `https://github.com/kaffeindecaf/Nexio/releases/download/${unsignedTag}/${name}`);
    if (process.platform !== 'win32' && target === 'linux-appimage-x64') assert.ok((await fs.stat(destination)).mode & 0o100);
  }
});

test('publishes only matching packages and never replaces an existing file', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nexio-update-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const { trust, signature } = await signingFixture();
  const update = await check(transport([latest, payload, signature]).net, {}, '2.8.0', trust);
  const target = 'windows-nsis-x64';
  const name = 'Nexio-Setup.exe';
  const destination = path.join(directory, name);
  const download = (bytes, progress) => downloadUpdate(transport([bytes]).net, {}, update, target, destination, progress);

  for (const corrupt of [Buffer.alloc(installer.length), installer.subarray(1), Buffer.concat([installer, Buffer.alloc(1)])]) {
    await assert.rejects(download(corrupt), /expected/);
    assert.deepEqual(await fs.readdir(directory), []);
  }
  async function* interrupted() {
    yield installer.subarray(0, 3);
    throw new Error('Connection lost');
  }
  await assert.rejects(download({ chunks: interrupted() }), /Connection lost/);
  assert.deepEqual(await fs.readdir(directory), []);

  const progress = [];
  await download(installer, (bytes, total) => progress.push([bytes, total]));
  assert.deepEqual(progress.at(-1), [installer.length, installer.length]);
  assert.deepEqual(await fs.readdir(directory), [name]);
  assert.deepEqual(await fs.readFile(destination), installer);
  if (process.platform === 'win32') {
    assert.match(await fs.readFile(destination + ':Zone.Identifier', 'utf8'), /ZoneId=3/);
  }
  await fs.writeFile(destination, 'keep this file');
  await assert.rejects(download(installer), { code: 'EEXIST' });
  assert.deepEqual(await fs.readdir(directory), [name]);
  assert.equal(await fs.readFile(destination, 'utf8'), 'keep this file');
});

test('rejects altered metadata, untrusted keys, and redirects off the release CDN', async () => {
  const { trust, signature } = await signingFixture();
  const edited = Buffer.concat([payload, Buffer.from(' ')]);
  const bad = transport([latest, edited, signature]);
  await assert.rejects(check(bad.net, {}, '2.8.0', trust));
  const redirected = transport([latest, { redirect: 'https://not-github.example/asset', bytes: payload }]);
  await assert.rejects(check(redirected.net, {}, '2.8.0', trust), /Unexpected release download redirect/);
  const wrong = transport([]);
  await assert.rejects(check(wrong.net, {}, '2.8.0', { ...trust, fingerprint: '0'.repeat(40) }), /fingerprint/);
  assert.equal(wrong.requested.length, 0);
});
