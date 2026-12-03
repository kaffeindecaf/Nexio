'use strict';

const { createHash } = require('node:crypto');
const { execFile } = require('node:child_process');
const { createWriteStream } = require('node:fs');
const { link, mkdtemp, rmdir, unlink, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { promisify } = require('node:util');
const { gt, rcompare, prerelease } = require('semver');
const { isReleaseVersion, releaseTag, releasePackageNames } = require('./release-packages');
const { MAX_METADATA, readReleaseKey, verifyReleaseManifest } = require('./release-verification');
const repository = 'kaffeindecaf/Nexio';
const releases = `https://github.com/${repository}/releases`;
const runFile = promisify(execFile);

function requestReleaseFile(net, session, url, limit, consume, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const request = net.request({ url, session, redirect: 'manual', credentials: 'omit', useSessionCookies: false });
    const controller = new AbortController();
    const timer = setTimeout(() => fail(new Error('Update request timed out')), timeout);
    let redirected = false;
    let settled = false;
    let consumption;
    function fail(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      controller.abort(error);
      request.abort();
      // Wait for an open output stream to close before the caller removes its staging file.
      if (consumption) void consumption.then(() => reject(error), () => reject(error));
      else reject(error);
    }
    request.once('error', fail);
    request.on('redirect', (_status, method, location) => {
      const target = URL.parse(location);
      if (redirected || method !== 'GET' || !url.startsWith(releases + '/download/') ||
          target?.origin !== 'https://release-assets.githubusercontent.com' || target.username || target.password) {
        return fail(new Error('Unexpected release download redirect'));
      }
      redirected = true;
      request.followRedirect();
    });
    request.once('response', async response => {
      try {
        if (response.statusCode !== 200) {
          if (response.headers['x-ratelimit-remaining']?.toString() === '0') {
            throw Object.assign(new Error('GitHub rate limit reached'), { code: 'GITHUB_RATE_LIMIT' });
          }
          throw new Error('Release file is unavailable');
        }
        if (Number(response.headers['content-length']) > limit) throw new Error('Release file is too large');
        consumption = consume(response, controller.signal);
        const result = await consumption;
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      } catch (error) {
        fail(error);
      }
    });
    request.end();
  });
}

function downloadMetadata(net, session, url, limit) {
  return requestReleaseFile(net, session, url, limit, async response => {
    const chunks = [];
    let length = 0;
    for await (const chunk of response) {
      length += chunk.length;
      if (length > limit) throw new Error('Release metadata is too large');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, length);
  });
}

async function checkForUpdate(net, session, current, trust, targets) {
  if (!isReleaseVersion(current)) throw new Error('The installed version is invalid');
  const key = trust ? await readReleaseKey(trust.armoredKey, trust.fingerprint) : null;
  const metadata = await downloadMetadata(net, session, `https://api.github.com/repos/${repository}/releases?per_page=30`, 2 * 1024 * 1024);
  const published = JSON.parse(metadata.toString('utf8'));
  if (!Array.isArray(published)) throw new Error('Invalid GitHub releases response');
  const candidates = [];
  for (const release of published) {
    const tag = release?.tag_name;
    const parsed = releaseTag(tag);
    if (!parsed || release.draft !== false || typeof release.prerelease !== 'boolean' ||
        !Array.isArray(release.assets) || !gt(parsed.version, current)) continue;
    const names = releasePackageNames(parsed.version);
    const uploaded = new Map(release.assets.filter(asset => asset?.state === 'uploaded').map(asset => [asset.name, asset]));
    const packages = targets.filter(target => uploaded.has(names[target]));
    if (packages.length) candidates.push({
      tag, ...parsed, packages, uploaded, prerelease: release.prerelease || !!prerelease(parsed.version)
    });
  }
  candidates.sort((a, b) => rcompare(a.version, b.version) || Number(a.unsigned) - Number(b.unsigned) ||
    Number(a.prerelease) - Number(b.prerelease));
  const release = candidates[0];
  if (!release) return { upToDate: true };

  const { tag, version, unsigned, packages, uploaded } = release;
  const releaseUrl = `${releases}/tag/${tag}`;
  const update = { tag, version, releaseUrl, prerelease: release.prerelease };
  if (key && unsigned) return update;
  if (!key) {
    const names = releasePackageNames(version);
    const assets = {};
    for (const target of packages) {
      const { name, size, digest } = uploaded.get(names[target]);
      if (Number.isSafeInteger(size) && size > 0 && /^sha256:[a-f0-9]{64}$/.test(digest)) {
        assets[target] = { name, size, sha256: digest.slice(7) };
      }
    }
    return { ...update, assets, verification: 'github' };
  }

  const manifestUrl = `${releases}/download/${tag}/update-manifest.json`;
  const bytes = await downloadMetadata(net, session, manifestUrl, MAX_METADATA);
  const signature = await downloadMetadata(net, session, manifestUrl + '.asc', MAX_METADATA);
  const { assets } = await verifyReleaseManifest(bytes, signature.toString('utf8'), key, version);
  return { ...update, assets: Object.fromEntries(packages.filter(target => assets[target]).map(target => [target, assets[target]])),
    verification: 'signature' };
}

async function downloadUpdate(net, session, update, target, destination, onProgress) {
  const asset = update.assets[target];
  const directory = await mkdtemp(path.join(path.dirname(destination), '.nexio-update-'));
  const staging = path.join(directory, 'package');
  try {
    const hash = createHash('sha256');
    let size = 0;
    const verifyBytes = new Transform({
      transform(chunk, _encoding, cb) {
        size += chunk.length;
        if (size > asset.size) return cb(new Error('Update exceeds the expected package size'));
        hash.update(chunk);
        onProgress?.(size, asset.size);
        cb(null, chunk);
      }
    });
    const url = `${releases}/download/${update.tag}/${asset.name}`;
    await requestReleaseFile(net, session, url, asset.size, (response, signal) => pipeline(
      response, verifyBytes, createWriteStream(staging, { flags: 'wx', mode: target === 'linux-appimage-x64' ? 0o700 : 0o600 }),
      { signal }
    ), 15 * 60 * 1000);
    if (size !== asset.size || hash.digest('hex') !== asset.sha256) {
      throw new Error('Package does not match the expected size and SHA-256 checksum');
    }
    if (process.platform === 'win32' && target.startsWith('windows-')) {
      await writeFile(staging + ':Zone.Identifier', '[ZoneTransfer]\r\nZoneId=3\r\n', { flag: 'wx' });
    }
    if (process.platform === 'darwin' && target === 'macos-dmg-universal') {
      const timestamp = Math.floor(Date.now() / 1000).toString(16);
      await runFile('/usr/bin/xattr', ['-w', 'com.apple.quarantine', `0081;${timestamp};Nexio;`, staging]);
    }
    // Publish the verified file in one step without overwriting an existing package.
    await link(staging, destination);
  } finally {
    await unlink(staging).catch(() => {});
    await rmdir(directory).catch(() => {});
  }
}

module.exports = { checkForUpdate, downloadUpdate };
