'use strict';

const { isIP } = require('node:net');
const snowflake = require('./snowflake-bridges.json');
const { obfs4, meek_lite } = require('./tor-fallback-bridges.json');

const direct = { id: 'direct', key: 'direct', label: 'Direct Tor', timeout: 30000 };
const builtIn = [
  { id: 'snowflake', key: 'snowflake', label: 'Snowflake bridge', bridges: snowflake.slice(0, 1), timeout: 65000 },
  { id: 'snowflake', key: 'snowflake-alt', label: 'Snowflake alternate bridge', bridges: snowflake.slice(1), timeout: 65000 },
  { id: 'obfs4', key: 'obfs4', label: 'obfs4 bridge', bridges: obfs4, timeout: 75000 },
  { id: 'meek_lite', key: 'meek_lite', label: 'meek HTTPS tunnel', bridges: meek_lite, timeout: 100000 }
];

function customBridges(text = '') {
  if (typeof text !== 'string' || text.length > 12000) throw new Error('Paste up to 20 Tor bridge lines.');
  const lines = text.split(/\r?\n/);
  const seen = new Set();
  const routes = new Map();
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim().replace(/^Bridge[ \t]+/i, '').replace(/[ \t]+/g, ' ');
    if (!line || seen.has(line)) continue;
    seen.add(line);
    if (seen.size > 20) throw new Error('Paste up to 20 Tor bridge lines.');
    const [type, address, fingerprint, ...options] = line.split(' ');
    const endpoint = /^(\[[0-9a-f:.]+\]|[\d.]+):(\d{1,5})$/i.exec(address || '');
    const validEndpoint = endpoint && isIP(endpoint[1].replace(/^\[|\]$/g, '')) &&
      Number(endpoint[2]) > 0 && Number(endpoint[2]) <= 65535;
    const args = new Map(options.map(option => {
      const equals = option.indexOf('=');
      return [option.slice(0, equals), option.slice(equals + 1)];
    }));
    const url = type === 'webtunnel' && URL.parse(args.get('url') || '');
    const validTransport = type === 'obfs4' ? /^[a-z\d+/]{70}={0,2}$/i.test(args.get('cert') || '') &&
      /^[012]$/.test(args.get('iat-mode') || '') :
      type === 'webtunnel' && url?.protocol === 'https:' && !url.username && !url.password && !url.hash;
    if (!validEndpoint || !/^[a-f\d]{40}$/i.test(fingerprint || '') || !validTransport ||
        !options.every(option => /^[a-z\d_-]+=[!-~]+$/i.test(option) && !/["'\\;#]/.test(option)) ||
        options.length !== args.size) {
      throw new Error(`Invalid bridge on line ${index + 1}. Use an obfs4 or WebTunnel line from the Tor Project.`);
    }
    if (!routes.has(type)) {
      routes.set(type, { id: type, key: 'custom-' + type, label: type === 'obfs4' ? 'Custom obfs4 bridge' : 'WebTunnel bridge',
        bridges: [], timeout: 75000 });
    }
    routes.get(type).bridges.push(line);
  }
  return [...routes.values()];
}

function torAttempts(mode, text, lastRoute) {
  if (mode === 'direct') return [direct];
  if (mode === 'bridge') return prefer(builtIn.filter(route => route.id === 'snowflake'), lastRoute);
  const builtInRoute = builtIn.find(route => route.key === mode);
  if (builtInRoute) return [builtInRoute];
  const custom = customBridges(text);
  if (mode === 'restricted') {
    // HTTPS transports use a placeholder Bridge address. Only obfs4
    // connects to the literal port in the bridge line.
    const https = custom.filter(route => route.id === 'webtunnel');
    const tcp = [...custom, ...builtIn].filter(route => route.id === 'obfs4')
      .map(route => ({ ...route, key: route.key + '-443', label: route.label + ' (443)',
        bridges: route.bridges.filter(line => line.split(' ')[1].endsWith(':443')) }))
      .filter(route => route.bridges.length);
    if (custom.length && !https.length && !tcp.some(route => route.key.startsWith('custom-'))) {
      throw new Error('Use a WebTunnel bridge or an obfs4 bridge on port 443 in restricted mode.');
    }
    return [...https, ...tcp.filter(route => route.key.startsWith('custom-')),
      ...builtIn.filter(route => route.id === 'meek_lite'),
      ...tcp.filter(route => !route.key.startsWith('custom-'))];
  }
  if (mode === 'custom') {
    if (!custom.length) throw new Error('Paste a custom Tor bridge first.');
    return custom;
  }
  if (mode === 'webtunnel') {
    const route = custom.find(attempt => attempt.id === 'webtunnel');
    if (!route) throw new Error('Paste a WebTunnel bridge first.');
    return [route];
  }
  if (mode === 'bridges') return prefer([...custom, ...builtIn], lastRoute);
  const automatic = [{ ...direct, timeout: 15000 }, ...custom, ...builtIn];
  return prefer(automatic, lastRoute);
}

function prefer(attempts, key) {
  const preferred = attempts.find(route => route.key === key);
  if (!preferred) return attempts;
  return [preferred, ...attempts.filter(route => route !== preferred)];
}

// Give a slow download its full budget once the relay handshake succeeds.
// Only shorten stalled attempts when another route is available.
function bootstrapBudget(attempt, hasNext, progress, elapsed) {
  const limit = attempt.key === 'direct' && progress >= 15 ? 30000 : attempt.timeout;
  const early = hasNext && progress < 15;
  const deadline = early ? Math.min(limit, attempt.key === 'direct' ? 12000 : 35000) : limit;
  const remaining = Math.max(0, deadline - elapsed);
  const action = hasNext ? 'Next route' : 'Timeout';
  const phase = progress >= 10 ? 'Waiting for relay handshake' : 'Connecting';
  return { remaining, hint: progress < 15 && elapsed >= 5000
    ? phase + ' · ' + action + ' in ' + Math.ceil(remaining / 1000) + 's' : '' };
}

module.exports = { torAttempts, bootstrapBudget };
