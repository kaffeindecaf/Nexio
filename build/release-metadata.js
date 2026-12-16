'use strict';
// made by kaffein your local tech furry dude

const { createHash } = require('node:crypto');
const { createReadStream, existsSync } = require('node:fs');
const { writeFile } = require('node:fs/promises');
const path = require('node:path');
const { isReleaseVersion, releaseTag, releasePackageNames } = require('../lib/release-packages');

async function writeReleaseMetadata(directory, version, tag) {
  if (!isReleaseVersion(version) || tag !== 'v' + version || releaseTag(tag).unsigned) {
    throw new Error('The release tag must match the version in package.json');
  }

  const packages = Object.entries(releasePackageNames(version));
  const assets = {};
  for (const [target, name] of packages) {
    const filePath = path.join(directory, name);
    if (target === 'macos-dmg-universal' && !existsSync(filePath)) continue;
    const stream = createReadStream(filePath);
    const hash = createHash('sha256');
    for await (const chunk of stream) hash.update(chunk);
    if (stream.bytesRead === 0) throw new Error('Empty release artifact: ' + name);
    assets[target] = { name, size: stream.bytesRead, sha256: hash.digest('hex') };
  }

  const manifest = { schema: 1, version, assets };
  const sums = Object.values(assets).map(({ name, sha256 }) => sha256 + '  ' + name).join('\n');
  await writeFile(path.join(directory, 'update-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  await writeFile(path.join(directory, 'SHA256SUMS'), sums + '\n');
}

if (require.main === module) {
  const { version } = require('../package.json');
  writeReleaseMetadata(process.cwd(), version, process.argv[2]).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { writeReleaseMetadata };
