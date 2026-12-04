'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { linuxChromiumRoots } = require('../lib/linux-browser-profiles');
const { appImageRelaunchArgs, installableUpdateTarget, installAppImage } = require('../lib/install-update');

test('Linux import lists native and sandboxed Chromium profiles separately', () => {
  const home = path.resolve('test-home');
  const config = path.resolve('test-config');
  const roots = new Map(linuxChromiumRoots(home, { XDG_CONFIG_HOME: config })
    .map(([, name, root]) => [name, root()]));
  assert.equal(roots.get('Chromium'), path.join(config, 'chromium'));
  assert.equal(roots.get('Chromium (Snap)'), path.join(home, 'snap', 'chromium', 'current', 'chromium'));
  assert.equal(roots.get('Chromium (Flatpak)'), path.join(home, '.var', 'app', 'org.chromium.Chromium', 'config', 'chromium'));
  assert.equal(roots.get('Brave Browser (Flatpak)'),
    path.join(home, '.var', 'app', 'com.brave.Browser', 'config', 'BraveSoftware', 'Brave-Browser'));
  assert.equal(linuxChromiumRoots(home, { XDG_CONFIG_HOME: 'relative' })[0][2](), path.join(home, '.config', 'google-chrome'));
});

test('AppImage restart retains the display and graphics overrides', () => {
  const switches = { 'ozone-platform': 'x11', 'disable-gpu': '', 'user-data-dir': '/tmp/profile' };
  const commandLine = {
    getSwitchValue: name => switches[name],
    hasSwitch: name => Object.hasOwn(switches, name)
  };
  assert.deepEqual(appImageRelaunchArgs(commandLine), ['--ozone-platform=x11', '--disable-gpu']);
  switches['ozone-platform'] = 'unknown';
  delete switches['disable-gpu'];
  assert.deepEqual(appImageRelaunchArgs(commandLine), []);
});

test('AppImage install requires an existing package and preserves its executable mode', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nexio-install-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const image = path.join(directory, 'Nexio.AppImage');
  const staged = path.join(directory, 'staged.AppImage');
  assert.equal(installableUpdateTarget('linux', { APPIMAGE: image }), null);
  assert.equal(installableUpdateTarget('linux', { APPIMAGE: directory }), null);
  await fs.writeFile(image, 'old');
  await fs.chmod(image, 0o750);
  await fs.writeFile(staged, 'new');
  assert.equal(installableUpdateTarget('linux', { APPIMAGE: image }), 'linux-appimage-x64');
  await installAppImage(staged, image);
  assert.equal(await fs.readFile(image, 'utf8'), 'new');
  await assert.rejects(fs.stat(staged), { code: 'ENOENT' });
  if (process.platform !== 'win32') assert.equal((await fs.stat(image)).mode & 0o777, 0o750);
  if (process.platform === 'linux' && process.getuid() !== 0) {
    await fs.chmod(directory, 0o550);
    try {
      assert.equal(installableUpdateTarget('linux', { APPIMAGE: image }), null);
    } finally {
      await fs.chmod(directory, 0o700);
    }
  }
});
