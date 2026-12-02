'use strict';

const { valid, prerelease } = require('semver');

function isReleaseVersion(version) {
  return typeof version === 'string' && version === valid(version);
}

function releaseTag(tag) {
  if (typeof tag !== 'string' || !tag.startsWith('v')) return null;
  const raw = tag.slice(1);
  const base = raw.replace(/-unsigned$/, '');
  const unsigned = base !== raw && isReleaseVersion(base) && !prerelease(base);
  const version = unsigned ? base : raw;
  return isReleaseVersion(version) ? { version, unsigned } : null;
}

function releasePackageNames(version) {
  return {
    'windows-nsis-x64': 'Nexio-Setup.exe',
    'linux-appimage-x64': `Nexio-${version}.AppImage`,
    'linux-tar-x64': `Nexio-${version}.tar.gz`,
    'macos-dmg-universal': `Nexio-${version}-mac.dmg`,
    'windows-portable-x64': 'Nexio.exe'
  };
}

function updatePackages(platform, arch, env = process.env) {
  if (platform === 'darwin' && ['arm64', 'x64'].includes(arch)) return [['macos-dmg-universal', 'macOS disk image']];
  if (arch !== 'x64') return [];
  if (platform === 'win32') {
    const installer = ['windows-nsis-x64', 'Windows installer'];
    return env.PORTABLE_EXECUTABLE_FILE ? [['windows-portable-x64', 'Portable executable'], installer] : [installer];
  }
  if (platform === 'linux') {
    const packages = [['linux-appimage-x64', 'AppImage'], ['linux-tar-x64', 'Tar archive']];
    return env.APPIMAGE ? packages : packages.reverse();
  }
  return [];
}

module.exports = { isReleaseVersion, releaseTag, releasePackageNames, updatePackages };
