'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dgram = require('node:dgram');
const crypto = require('node:crypto');

const DEFAULT_CLIENT_URL = 'https://eaglercraft.com/mc/1.8.8/';
const DEFAULT_RELAYS = [
  'wss://relay.deev.is/',
  'wss://relay.lax1dude.net/',
  'wss://relay.shhnowisnottheti.me/'
];

const DISCOVERY_PORT = 45888;
const BEACON_INTERVAL_MS = 3000;
const PEER_TTL_MS = 12000;
const MAX_PEERS = 64;
const MAX_PACKET_BYTES = 1024;

const INVITE_PREFIX = 'NEXIO-MC1:';
const JOIN_CODE_RE = /^[A-Za-z0-9_-]{3,24}$/;
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;
const VALID_STATUSES = new Set(['online', 'playing', 'hosting']);

function writeAtomic(file, data) {
  const temp = file + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
  try {
    fs.writeFileSync(temp, data, { mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

function safeJsonParse(text) {
  const parsed = JSON.parse(text, (key, value) =>
    ['__proto__', 'prototype', 'constructor'].includes(key) ? undefined : value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed;
}

function sanitizePlayerName(name) {
  if (typeof name !== 'string') return 'Player';
  const cleaned = name.trim().replace(/[^A-Za-z0-9_]/g, '_').slice(0, 16);
  return cleaned || 'Player';
}

function sanitizeWorldName(name) {
  if (typeof name !== 'string') return '';
  return name.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 48);
}

function validateJoinCode(code) {
  return typeof code === 'string' && JOIN_CODE_RE.test(code);
}

function validateClientUrl(url) {
  if (typeof url !== 'string' || CONTROL_CHARS_RE.test(url)) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  const parsed = URL.parse(trimmed);
  if (!parsed) return null;
  if (parsed.protocol === 'https:') {
    return parsed.hostname ? parsed.href : null;
  }
  if (parsed.protocol === 'file:') {
    return /\.html?$/i.test(parsed.pathname) ? parsed.href : null;
  }
  return null;
}

function validateRelayUrl(url) {
  if (typeof url !== 'string' || CONTROL_CHARS_RE.test(url)) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 512) return null;
  const parsed = URL.parse(trimmed);
  if (!parsed) return null;
  if (parsed.protocol === 'wss:') {
    return parsed.hostname ? parsed.href : null;
  }
  if (parsed.protocol === 'ws:') {
    return (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') ? parsed.href : null;
  }
  return null;
}

function createInvite({ worldName = '', joinCode = '', relayUrl = DEFAULT_RELAYS[0], hostName = '' } = {}) {
  const cleanCode = typeof joinCode === 'string' ? joinCode.trim() : '';
  if (!validateJoinCode(cleanCode)) {
    return { error: 'Invalid join code (use 3-24 letters, numbers, _ or -)' };
  }
  const cleanRelay = validateRelayUrl(relayUrl || DEFAULT_RELAYS[0]);
  if (!cleanRelay) {
    return { error: 'Invalid relay URL' };
  }
  const cleanWorld = sanitizeWorldName(worldName);
  const cleanHost = typeof hostName === 'string' && hostName.trim() ? sanitizePlayerName(hostName) : '';
  const payload = JSON.stringify({
    v: 1,
    w: cleanWorld,
    c: cleanCode,
    r: cleanRelay,
    h: cleanHost
  });
  const invite = INVITE_PREFIX + Buffer.from(payload, 'utf8').toString('base64url');
  return {
    ok: true,
    invite,
    joinCode: cleanCode,
    relayUrl: cleanRelay,
    worldName: cleanWorld
  };
}

function parseInvite(input) {
  if (typeof input !== 'string' || CONTROL_CHARS_RE.test(input)) return { error: 'Invalid invite code' };
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 1024) {
    return { error: 'Invalid invite code' };
  }
  if (trimmed.startsWith(INVITE_PREFIX)) {
    const encoded = trimmed.slice(INVITE_PREFIX.length);
    if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) {
      return { error: 'Malformed invite payload' };
    }
    let decoded;
    try {
      decoded = safeJsonParse(Buffer.from(encoded, 'base64url').toString('utf8'));
    } catch {
      return { error: 'Malformed invite payload' };
    }
    if (!decoded || decoded.v !== 1) {
      return { error: 'Unsupported invite version' };
    }
    const cleanCode = typeof decoded.c === 'string' ? decoded.c.trim() : '';
    if (!validateJoinCode(cleanCode)) {
      return { error: 'Invalid join code in invite' };
    }
    const cleanRelay = validateRelayUrl(decoded.r);
    if (!cleanRelay) {
      return { error: 'Invalid relay URL in invite' };
    }
    const cleanWorld = sanitizeWorldName(decoded.w);
    const cleanHost = typeof decoded.h === 'string' && decoded.h.trim() ? sanitizePlayerName(decoded.h) : '';
    return {
      ok: true,
      worldName: cleanWorld,
      joinCode: cleanCode,
      relayUrl: cleanRelay,
      hostName: cleanHost
    };
  }
  if (validateJoinCode(trimmed)) {
    return {
      ok: true,
      worldName: '',
      joinCode: trimmed,
      relayUrl: DEFAULT_RELAYS[0],
      hostName: ''
    };
  }
  return { error: 'Invalid invite or join code' };
}

function parseIpv4(ip) {
  if (typeof ip !== 'string') return null;
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    value = ((value << 8) | n) >>> 0;
  }
  return value;
}

function formatIpv4(int) {
  return [
    (int >>> 24) & 255,
    (int >>> 16) & 255,
    (int >>> 8) & 255,
    int & 255
  ].join('.');
}

function broadcastAddresses(interfaces = os.networkInterfaces()) {
  const result = new Set();
  if (interfaces && typeof interfaces === 'object') {
    for (const entries of Object.values(interfaces)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (!entry || entry.internal) continue;
        if (entry.family !== 'IPv4' && entry.family !== 4) continue;
        const ip = parseIpv4(entry.address);
        const mask = parseIpv4(entry.netmask);
        if (ip === null || mask === null) continue;
        const broadcast = (ip | (~mask >>> 0)) >>> 0;
        result.add(formatIpv4(broadcast));
      }
    }
  }
  result.add('255.255.255.255');
  return Array.from(result);
}

function defaultPlayerName() {
  try {
    return sanitizePlayerName(os.userInfo().username || 'Player');
  } catch {
    return 'Player';
  }
}

function defaultState() {
  return {
    installed: false,
    enabled: false,
    playerName: defaultPlayerName(),
    clientUrl: DEFAULT_CLIENT_URL,
    localClientFile: '',
    relayUrl: DEFAULT_RELAYS[0]
  };
}

function createEaglerLan({
  dir,
  canUseLan = () => true,
  onChange = () => {},
  log = () => {},
  port = DISCOVERY_PORT,
  disableSocket = false
} = {}) {
  if (typeof dir !== 'string' || !dir) {
    throw new Error('Eaglercraft LAN addon requires a storage directory');
  }

  const configPath = path.join(dir, 'config.json');
  const instanceId = crypto.randomUUID();
  const state = defaultState();
  const presence = {
    status: 'online',
    worldName: '',
    joinCode: '',
    relayUrl: ''
  };
  const peers = new Map();

  let socket = null;
  let socketBound = false;
  let beaconTimer = null;
  let sweepTimer = null;
  let closed = false;

  const safeCanUseLan = () => {
    try { return Boolean(canUseLan()); } catch { return false; }
  };

  const safeLog = (...args) => {
    try { log(...args); } catch { /* ignore logger errors */ }
  };

  const emitChange = () => {
    try { onChange(status()); } catch (err) { safeLog('onChange error:', err && err.message); }
  };

  function loadConfig() {
    let raw;
    try {
      raw = fs.readFileSync(configPath, 'utf8');
    } catch (err) {
      if (err && err.code !== 'ENOENT') safeLog('config read error:', err.message);
      return;
    }
    try {
      const parsed = safeJsonParse(raw);
      if (!parsed) return;
      state.installed = Boolean(parsed.installed);
      state.enabled = parsed.enabled !== undefined ? Boolean(parsed.enabled) : state.installed;
      state.playerName = sanitizePlayerName(parsed.playerName);
      state.clientUrl = validateClientUrl(parsed.clientUrl) || DEFAULT_CLIENT_URL;
      state.localClientFile = (typeof parsed.localClientFile === 'string' &&
        parsed.localClientFile.length <= 1024 &&
        !CONTROL_CHARS_RE.test(parsed.localClientFile))
        ? parsed.localClientFile.trim()
        : '';
      state.relayUrl = validateRelayUrl(parsed.relayUrl) || DEFAULT_RELAYS[0];
    } catch (err) {
      safeLog('config parse error:', err && err.message);
    }
  }

  function saveConfig() {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeAtomic(configPath, JSON.stringify({
      installed: state.installed,
      enabled: state.enabled,
      playerName: state.playerName,
      clientUrl: state.clientUrl,
      localClientFile: state.localClientFile,
      relayUrl: state.relayUrl
    }, null, 2));
  }

  function sweepPeers() {
    const now = Date.now();
    let changed = false;
    for (const [id, peer] of peers) {
      if (now - peer.lastSeen > PEER_TTL_MS) {
        peers.delete(id);
        changed = true;
      }
    }
    if (changed) emitChange();
  }

  function handleMessage(msg, rinfo) {
    if (closed || !Buffer.isBuffer(msg) || msg.length === 0 || msg.length > MAX_PACKET_BYTES) return;
    let data;
    try {
      data = safeJsonParse(msg.toString('utf8'));
    } catch {
      return;
    }
    if (!data || data.v !== 1 || data.app !== 'nexio-eagler') return;
    if (typeof data.id !== 'string' || data.id.length < 4 || data.id.length > 64 ||
      CONTROL_CHARS_RE.test(data.id) || data.id === instanceId) return;
    if (!VALID_STATUSES.has(data.status)) return;

    const player = sanitizePlayerName(data.player);
    const worldName = sanitizeWorldName(data.worldName);
    let joinCode = '';
    let relayUrl = '';

    if (data.status === 'hosting') {
      const code = typeof data.joinCode === 'string' ? data.joinCode.trim() : '';
      const relay = validateRelayUrl(data.relayUrl);
      if (!validateJoinCode(code) || !relay) return;
      joinCode = code;
      relayUrl = relay;
    } else if (data.relayUrl) {
      relayUrl = validateRelayUrl(data.relayUrl) || '';
    }

    if (!peers.has(data.id) && peers.size >= MAX_PEERS) {
      sweepPeers();
      if (peers.size >= MAX_PEERS) return;
    }

    const version = (typeof data.version === 'string' && !CONTROL_CHARS_RE.test(data.version))
      ? data.version.trim().slice(0, 16) || '1.8.8'
      : '1.8.8';
    const ip = rinfo && typeof rinfo.address === 'string' ? rinfo.address : '';

    peers.set(data.id, {
      id: data.id,
      player,
      status: data.status,
      worldName,
      joinCode,
      relayUrl,
      version,
      ip,
      lastSeen: Date.now()
    });
    emitChange();
  }

  function sendBeacon() {
    if (closed || !socket || !socketBound || !safeCanUseLan() || !state.installed || !state.enabled) return;
    const payload = JSON.stringify({
      v: 1,
      app: 'nexio-eagler',
      id: instanceId,
      player: state.playerName,
      status: presence.status,
      worldName: presence.worldName,
      joinCode: presence.status === 'hosting' ? presence.joinCode : '',
      relayUrl: presence.status === 'hosting' ? (presence.relayUrl || state.relayUrl) : '',
      version: '1.8.8'
    });
    const buf = Buffer.from(payload, 'utf8');
    if (buf.length > MAX_PACKET_BYTES) return;

    let targetPort = port;
    if (!targetPort) {
      try { targetPort = socket.address().port; } catch { return; }
    }
    const targets = broadcastAddresses();
    for (const addr of targets) {
      try {
        socket.send(buf, 0, buf.length, targetPort, addr, err => {
          if (err) safeLog('beacon send error:', addr, err.message);
        });
      } catch (err) {
        safeLog('beacon send exception:', addr, err && err.message);
      }
    }
  }

  function stopDiscovery() {
    if (beaconTimer) {
      clearInterval(beaconTimer);
      beaconTimer = null;
    }
    if (sweepTimer) {
      clearInterval(sweepTimer);
      sweepTimer = null;
    }
    socketBound = false;
    if (socket) {
      const current = socket;
      socket = null;
      try { current.close(); } catch { /* ignore close errors */ }
    }
  }

  function bindSocket(bindPort, allowFallback) {
    if (closed || disableSocket || !state.installed || !state.enabled || !safeCanUseLan()) return;
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    socket = sock;

    sock.on('message', handleMessage);

    sock.on('error', err => {
      if (socket !== sock) return;
      if (!socketBound && allowFallback && err && err.code === 'EADDRINUSE' && bindPort !== 0) {
        safeLog('discovery port in use, falling back to ephemeral port');
        socket = null;
        try { sock.close(); } catch { /* ignore */ }
        bindSocket(0, false);
        return;
      }
      safeLog('discovery socket error:', err && err.message);
      if (!socketBound) {
        socket = null;
        try { sock.close(); } catch { /* ignore */ }
      }
    });

    try {
      sock.bind(bindPort, () => {
        if (socket !== sock || closed) {
          try { sock.close(); } catch { /* ignore */ }
          return;
        }
        socketBound = true;
        try {
          sock.setBroadcast(true);
        } catch (err) {
          safeLog('setBroadcast failed:', err && err.message);
        }
        beaconTimer = setInterval(sendBeacon, BEACON_INTERVAL_MS);
        beaconTimer.unref();
        sweepTimer = setInterval(sweepPeers, BEACON_INTERVAL_MS);
        sweepTimer.unref();
        sendBeacon();
        emitChange();
      });
    } catch (err) {
      safeLog('discovery bind failed:', err && err.message);
      if (socket === sock) socket = null;
      try { sock.close(); } catch { /* ignore */ }
    }
  }

  function startDiscovery() {
    if (closed || disableSocket || socket || !state.installed || !state.enabled || !safeCanUseLan()) return;
    bindSocket(port, true);
  }

  function refreshNetwork() {
    if (closed) return status();
    if (state.installed && state.enabled && safeCanUseLan()) {
      startDiscovery();
    } else {
      stopDiscovery();
      peers.clear();
    }
    emitChange();
    return status();
  }

  function currentInvite() {
    if (presence.status !== 'hosting' || !presence.joinCode) return '';
    const res = createInvite({
      worldName: presence.worldName,
      joinCode: presence.joinCode,
      relayUrl: presence.relayUrl || state.relayUrl,
      hostName: state.playerName
    });
    return res.ok ? res.invite : '';
  }

  function status() {
    return {
      installed: state.installed,
      enabled: state.enabled,
      lanActive: Boolean(!closed && socket && socketBound && state.installed && state.enabled && safeCanUseLan()),
      playerName: state.playerName,
      clientUrl: state.clientUrl,
      localClientFile: state.localClientFile,
      relayUrl: state.relayUrl,
      defaultRelays: DEFAULT_RELAYS.slice(),
      presence: { ...presence },
      peers: Array.from(peers.values()).map(peer => ({ ...peer })),
      invite: currentInvite()
    };
  }

  function install() {
    state.installed = true;
    state.enabled = true;
    saveConfig();
    if (safeCanUseLan()) startDiscovery();
    emitChange();
    return status();
  }

  function uninstall() {
    stopDiscovery();
    peers.clear();
    fs.rmSync(dir, { recursive: true, force: true });
    Object.assign(state, defaultState());
    presence.status = 'online';
    presence.worldName = '';
    presence.joinCode = '';
    presence.relayUrl = '';
    emitChange();
    return status();
  }

  function configure(patch) {
    if (!patch || typeof patch !== 'object') return status();
    if (Object.hasOwn(patch, 'playerName')) {
      state.playerName = sanitizePlayerName(patch.playerName);
    }
    if (Object.hasOwn(patch, 'clientUrl')) {
      if (patch.clientUrl === '' || patch.clientUrl === null) {
        state.clientUrl = DEFAULT_CLIENT_URL;
      } else {
        const valid = validateClientUrl(patch.clientUrl);
        if (valid) state.clientUrl = valid;
      }
    }
    if (Object.hasOwn(patch, 'localClientFile')) {
      if (patch.localClientFile === '' || patch.localClientFile === null) {
        state.localClientFile = '';
      } else if (typeof patch.localClientFile === 'string' &&
        patch.localClientFile.length <= 1024 &&
        !CONTROL_CHARS_RE.test(patch.localClientFile)) {
        state.localClientFile = patch.localClientFile.trim();
      }
    }
    if (Object.hasOwn(patch, 'relayUrl')) {
      if (patch.relayUrl === '' || patch.relayUrl === null) {
        state.relayUrl = DEFAULT_RELAYS[0];
      } else {
        const valid = validateRelayUrl(patch.relayUrl);
        if (valid) state.relayUrl = valid;
      }
    }
    if (Object.hasOwn(patch, 'enabled')) {
      state.enabled = Boolean(patch.enabled);
    }

    if (state.installed) saveConfig();

    if (state.installed && state.enabled && safeCanUseLan()) {
      if (!socket) startDiscovery();
      else sendBeacon();
    } else {
      stopDiscovery();
      peers.clear();
    }

    emitChange();
    return status();
  }

  function setPresence(next) {
    if (!next || typeof next !== 'object') return status();
    if (Object.hasOwn(next, 'status') && VALID_STATUSES.has(next.status)) {
      presence.status = next.status;
    }
    if (Object.hasOwn(next, 'worldName')) {
      presence.worldName = sanitizeWorldName(next.worldName);
    }
    if (Object.hasOwn(next, 'joinCode')) {
      const code = typeof next.joinCode === 'string' ? next.joinCode.trim() : '';
      presence.joinCode = validateJoinCode(code) ? code : '';
    }
    if (Object.hasOwn(next, 'relayUrl')) {
      presence.relayUrl = validateRelayUrl(next.relayUrl) || '';
    }

    if (presence.status === 'hosting') {
      if (!presence.relayUrl) presence.relayUrl = state.relayUrl;
    } else {
      presence.joinCode = '';
      if (presence.status === 'online' && !Object.hasOwn(next, 'worldName')) {
        presence.worldName = '';
      }
    }

    sendBeacon();
    emitChange();
    return status();
  }

  function close() {
    closed = true;
    stopDiscovery();
    peers.clear();
  }

  loadConfig();
  if (state.installed && state.enabled && safeCanUseLan()) {
    startDiscovery();
  }

  return {
    status,
    install,
    uninstall,
    configure,
    setPresence,
    refreshNetwork,
    createInvite: payload => createInvite({
      hostName: state.playerName,
      relayUrl: state.relayUrl,
      ...(payload && typeof payload === 'object' ? payload : {})
    }),
    parseInvite,
    close
  };
}

module.exports = {
  createEaglerLan,
  parseInvite,
  createInvite,
  sanitizePlayerName,
  validateClientUrl,
  validateRelayUrl,
  broadcastAddresses,
  DEFAULT_CLIENT_URL,
  DEFAULT_RELAYS
};
