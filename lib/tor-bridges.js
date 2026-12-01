'use strict';

const { isIP } = require('node:net');
const snowflake = require('./snowflake-bridges.json');
const { obfs4, meek_lite } = require('./tor-fallback-bridges.json');

const direct = { id: 'direct', label: 'Direct Tor', timeout: 30000 };
const builtIn = [
  { id: 'snowflake', label: 'Snowflake bridge', bridges: snowflake, timeout: 90000 },
  { id: 'obfs4', label: 'obfs4 bridge', bridges: obfs4, timeout: 75000 },
  { id: 'meek_lite', label: 'meek HTTPS tunnel', bridges: meek_lite, timeout: 100000 }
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
      routes.set(type, { id: type, label: type === 'obfs4' ? 'Custom obfs4 bridge' : 'WebTunnel bridge',
        custom: true, bridges: [], timeout: 75000 });
    }
    routes.get(type).bridges.push(line);
  }
  return [...routes.values()];
}

function torAttempts(mode, text) {
  if (mode === 'direct') return [direct];
  if (mode === 'bridge') return [builtIn[0]];
  const builtInRoute = builtIn.find(route => route.id === mode);
  if (builtInRoute) return [builtInRoute];
  const custom = customBridges(text);
  if (mode === 'custom') {
    if (!custom.length) throw new Error('Paste a custom Tor bridge first.');
    return custom;
  }
  if (mode === 'bridges') return [...custom, ...builtIn];
  return [direct, ...custom, ...builtIn];
}

module.exports = { torAttempts };
