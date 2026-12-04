'use strict';

const path = require('node:path');

function linuxChromiumRoots(home, env = process.env) {
  const config = [env.CHROME_CONFIG_HOME, env.XDG_CONFIG_HOME].find(dir => dir && path.isAbsolute(dir))
    || path.join(home, '.config');
  const native = [
    ['chrome', 'Google Chrome', 'google-chrome'],
    ['chromium', 'Chromium', 'chromium'],
    ['edge', 'Microsoft Edge', 'microsoft-edge'],
    ['brave', 'Brave Browser', 'BraveSoftware/Brave-Browser'],
    ['vivaldi', 'Vivaldi', 'vivaldi'],
    ['opera', 'Opera', 'opera', true]
  ];
  const flatpak = (id, dir) => path.join(home, '.var', 'app', id, 'config', dir);
  return [
    ...native.map(([id, name, dir, single]) => [id, name, () => path.join(config, dir), single]),
    ['chromium', 'Chromium (Snap)', () => path.join(home, 'snap', 'chromium', 'current', 'chromium')],
    ['chromium', 'Chromium (Flatpak)', () => flatpak('org.chromium.Chromium', 'chromium')],
    ['brave', 'Brave Browser (Flatpak)', () => flatpak('com.brave.Browser', 'BraveSoftware/Brave-Browser')]
  ];
}

module.exports = { linuxChromiumRoots };
