'use strict';
// made by kaffein your local tech furry dude

const { isIP } = require('node:net');
const pacNames = new Map([['http', 'PROXY'], ['https', 'HTTPS'], ['socks4', 'SOCKS'], ['socks5', 'SOCKS5']]);

function proxyEndpoint(type, host, port) {
  if (!pacNames.has(type) || typeof host !== 'string' ||
      !['string', 'number'].includes(typeof port) || !/^\d{1,5}$/.test(String(port)) ||
      Number(port) < 1 || Number(port) > 65535) return null;

  let name = host.trim().toLowerCase();
  const address = name.startsWith('[') && name.endsWith(']') ? name.slice(1, -1) : name;
  if (isIP(address) === 6) {
    try { name = new URL('http://[' + address + ']').hostname; } catch { return null; }
  } else {
    const labels = (name.endsWith('.') ? name.slice(0, -1) : name).split('.');
    if (name.length > 254 || labels.some(label => !/^[a-z\d_](?:[a-z\d_-]{0,61}[a-z\d_])?$/.test(label))) return null;
    try { if (new URL('http://' + name).hostname !== name) return null; } catch { return null; }
  }

  const authority = name + ':' + Number(port);
  return { rules: type + '://' + authority, route: pacNames.get(type) + ' ' + authority };
}

function matchesProxyChallenge(endpoint, challenge) {
  if (!endpoint || challenge?.isProxy !== true) return false;
  const type = endpoint.rules.split(':', 1)[0];
  if (type !== 'http' && type !== 'https') return false;
  return proxyEndpoint(type, challenge.host, challenge.port)?.rules === endpoint.rules;
}

async function setFixedProxy(sessions, endpoint, bypass) {
  const config = {
    mode: 'fixed_servers',
    proxyRules: endpoint.rules,
    proxyBypassRules: '<-loopback>'
  };
  for (const session of sessions) {
    // Check Chromium's fallback route before adding the user's direct exceptions.
    await session.setProxy(config);
    for (const url of ['http://127.0.0.1/', 'https://[::1]/', 'https://nexio-proxy-check.invalid/']) {
      if (await session.resolveProxy(url) !== endpoint.route) {
        throw new Error('Chromium did not apply the configured proxy');
      }
    }
    if (bypass) await session.setProxy({ ...config, proxyBypassRules: config.proxyBypassRules + ';' + bypass });
    await session.closeAllConnections();
  }
}

module.exports = { proxyEndpoint, matchesProxyChallenge, setFixedProxy };
