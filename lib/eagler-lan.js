'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dgram = require('node:dgram');
const crypto = require('node:crypto');
const { pathToFileURL, fileURLToPath } = require('node:url');
const { fetchBounded } = require('./bounded-fetch');

const DEFAULT_CLIENT_URL = 'https://eaglercraft.com/mc/1.8.8/';
const CLIENT_MIRRORS = [
  'https://eaglercraft.com/mc/1.8.8/',
  'https://eaglercraft.q13x.com/',
  'https://sd592g.github.io/zj684od4lfg/'
];
const DEFAULT_RELAYS = [
  'wss://relay.deev.is/',
  'wss://relay.lax1dude.net/',
  'wss://relay.shhnowisnottheti.me/'
];

const DISCOVERY_PORT = 45888;
const MULTICAST_ADDR = '239.255.45.88';
const BEACON_INTERVAL_MS = 3000;
const PEER_TTL_MS = 12000;
const JOIN_REQUEST_TTL_MS = 60000;
const FRIEND_REQUEST_TTL_MS = 300000;
const MAX_PEERS = 64;
const MAX_PENDING_REQUESTS = 64;
const MAX_DIRECT_PEERS = 16;
const MAX_PACKET_BYTES = 1024;
const MAX_CLIENT_BYTES = 35 * 1024 * 1024;
const CLIENT_DOWNLOAD_TIMEOUT_MS = 60000;

const INVITE_PREFIX = 'NEXIO-MC1:';
const JOIN_CODE_RE = /^[A-Za-z0-9_-]{3,24}$/;
const REQUEST_ID_RE = /^[A-Za-z0-9_-]{4,64}$/;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const FRIEND_CODE_RE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;
const CONTROL_CHARS_GLOBAL_RE = /[\x00-\x1f\x7f]/g;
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
  return name.replace(CONTROL_CHARS_GLOBAL_RE, '').trim().slice(0, 48);
}

const VERSION_TOKEN_RE = /^[A-Za-z0-9._-]{1,16}$/;

function sanitizeVersion(version) {
  if (typeof version !== 'string' || CONTROL_CHARS_RE.test(version)) return '';
  return version.trim().slice(0, 16);
}

function normalizeVersion(version) {
  const clean = sanitizeVersion(version);
  if (!clean) return '';
  const match = clean.match(/[0-9]+\.[0-9]+(?:\.[0-9]+)?/);
  if (match) return match[0].slice(0, 16);
  return VERSION_TOKEN_RE.test(clean) ? clean : '';
}

function versionFamily(version) {
  const norm = normalizeVersion(version);
  if (!norm) return '';
  const m = norm.match(/^(\d+\.\d+)/);
  return m ? m[1] : norm.toLowerCase();
}

function sanitizeGameField(value, maxLen = 32) {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS_GLOBAL_RE, '').trim().slice(0, maxLen);
}

function sanitizeMapId(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(CONTROL_CHARS_GLOBAL_RE, '').trim().replace(/[^A-Za-z0-9._:-]/g, '-').slice(0, 48);
  return cleaned;
}

function sanitizePlayerCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(1000, Math.floor(n));
}

function checkJoinCompatibility(hostInfo, localVersion) {
  const info = hostInfo && typeof hostInfo === 'object' ? hostInfo : {};
  const hostVersion = normalizeVersion(info.version);
  const myVersion = normalizeVersion(localVersion);
  const mapId = sanitizeMapId(info.mapId);
  const mapName = sanitizeWorldName(info.mapName || info.worldName);
  const worldType = sanitizeGameField(info.worldType, 32);
  const gameMode = sanitizeGameField(info.gameMode, 24);
  const playerCount = sanitizePlayerCount(info.playerCount);
  const maxPlayers = sanitizePlayerCount(info.maxPlayers);
  const isFull = maxPlayers > 0 && playerCount >= maxPlayers;
  const versionMismatch = Boolean(hostVersion && myVersion && hostVersion !== myVersion);
  const majorMismatch = Boolean(hostVersion && myVersion && versionFamily(hostVersion) !== versionFamily(myVersion));

  let recommendedAction = 'join';
  let reason = '';
  if (isFull) {
    recommendedAction = 'full';
    reason = `Session is full (${playerCount}/${maxPlayers} players).`;
  } else if (versionMismatch) {
    recommendedAction = 'switch-version';
    reason = majorMismatch
      ? `Host is running ${hostVersion} (you are on ${myVersion}). Switch to ${hostVersion} to join.`
      : `Host is running ${hostVersion} (you are on ${myVersion}).`;
  }

  return {
    ok: !isFull && !versionMismatch,
    compatible: !versionMismatch,
    versionMismatch,
    majorMismatch,
    isFull,
    hostVersion,
    localVersion: myVersion,
    recommendedVersion: hostVersion || myVersion,
    recommendedAction,
    mapId,
    mapName,
    worldType,
    gameMode,
    playerCount,
    maxPlayers,
    reason
  };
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

function validateHttpsUrl(url) {
  if (typeof url !== 'string' || CONTROL_CHARS_RE.test(url)) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  const parsed = URL.parse(trimmed);
  if (!parsed || parsed.protocol !== 'https:' || !parsed.hostname) return null;
  return parsed.href;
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

function validateLanIp(ip) {
  if (typeof ip !== 'string' || CONTROL_CHARS_RE.test(ip)) return null;
  const trimmed = ip.trim();
  if (!trimmed || trimmed.length > 15) return null;
  const value = parseIpv4(trimmed);
  if (value === null) return null;
  const a = (value >>> 24) & 255;
  const b = (value >>> 16) & 255;
  const isPrivate =
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    value === 0x7f000001; // 127.0.0.1
  if (!isPrivate) return null;
  return formatIpv4(value);
}

function normalizeDirectPeers(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const valid = validateLanIp(item);
    if (valid && !seen.has(valid)) {
      seen.add(valid);
      result.push(valid);
      if (result.length >= MAX_DIRECT_PEERS) break;
    }
  }
  return result;
}

function sanitizeInviteMods(mods) {
  if (!Array.isArray(mods)) return [];
  const out = [];
  for (const item of mods.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const id = typeof item.id === 'string' && /^[a-z0-9_-]{1,48}$/i.test(item.id.trim()) ? item.id.trim() : '';
    const slug = typeof item.s === 'string' ? item.s.trim() : (typeof item.modrinthSlug === 'string' ? item.modrinthSlug.trim() : '');
    const cleanSlug = /^[a-z0-9_-]{1,64}$/i.test(slug) ? slug : '';
    const name = typeof item.n === 'string' ? item.n.trim().slice(0, 40) : (typeof item.name === 'string' ? item.name.trim().slice(0, 40) : '');
    const rawUrl = typeof item.u === 'string' ? item.u.trim() : (typeof item.url === 'string' ? item.url.trim() : '');
    const cleanUrl = /^https:\/\/\S{4,240}$/i.test(rawUrl) && !CONTROL_CHARS_RE.test(rawUrl) ? rawUrl : '';
    if (!id && !cleanSlug && !cleanUrl) continue;
    const rec = {};
    if (id) rec.id = id;
    if (cleanSlug) rec.s = cleanSlug;
    if (name && !CONTROL_CHARS_RE.test(name)) rec.n = name;
    if (cleanUrl) rec.u = cleanUrl;
    out.push(rec);
  }
  return out;
}

function createInvite({ worldName = '', joinCode = '', relayUrl = DEFAULT_RELAYS[0], hostName = '', version = '', worldType = '', mods = [] } = {}) {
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
  const cleanVersion = sanitizeVersion(version);
  const cleanWorldType = typeof worldType === 'string' && /^[a-z0-9_-]{1,24}$/i.test(worldType.trim()) ? worldType.trim() : '';
  const cleanMods = sanitizeInviteMods(mods);
  const data = {
    v: 1,
    w: cleanWorld,
    c: cleanCode,
    r: cleanRelay,
    h: cleanHost
  };
  if (cleanVersion) data.ver = cleanVersion;
  if (cleanWorldType) data.wt = cleanWorldType;
  if (cleanMods.length) data.m = cleanMods;
  const payload = JSON.stringify(data);
  const invite = INVITE_PREFIX + Buffer.from(payload, 'utf8').toString('base64url');
  return {
    ok: true,
    invite,
    joinCode: cleanCode,
    relayUrl: cleanRelay,
    worldName: cleanWorld,
    version: cleanVersion,
    worldType: cleanWorldType,
    mods: cleanMods
  };
}

function parseInvite(input) {
  if (typeof input !== 'string' || CONTROL_CHARS_RE.test(input)) return { error: 'Invalid invite code' };
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 2048) {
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
    const cleanVersion = sanitizeVersion(decoded.ver);
    const cleanWorldType = typeof decoded.wt === 'string' && /^[a-z0-9_-]{1,24}$/i.test(decoded.wt.trim()) ? decoded.wt.trim() : '';
    const cleanMods = sanitizeInviteMods(decoded.m);
    const out = {
      ok: true,
      worldName: cleanWorld,
      joinCode: cleanCode,
      relayUrl: cleanRelay,
      hostName: cleanHost,
      version: cleanVersion
    };
    if (cleanWorldType) out.worldType = cleanWorldType;
    if (cleanMods.length) out.mods = cleanMods;
    return out;
  }
  if (validateJoinCode(trimmed)) {
    return {
      ok: true,
      worldName: '',
      joinCode: trimmed,
      relayUrl: DEFAULT_RELAYS[0],
      hostName: '',
      version: ''
    };
  }
  return { error: 'Invalid invite or join code' };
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
    noAdminMode: true,
    lanDiscoveryOptIn: false,
    playerName: defaultPlayerName(),
    clientUrl: DEFAULT_CLIENT_URL,
    localClientFile: '',
    relayUrl: DEFAULT_RELAYS[0],
    directPeers: []
  };
}

function resolveLocalFilePath(spec) {
  if (typeof spec !== 'string' || !spec.trim()) return '';
  const trimmed = spec.trim();
  if (/^file:\/\//i.test(trimmed)) {
    try {
      return fileURLToPath(trimmed);
    } catch {
      return '';
    }
  }
  return trimmed;
}

function relayToHttpUrl(relayUrl) {
  const parsed = URL.parse(relayUrl);
  if (!parsed) return null;
  if (parsed.protocol === 'wss:') parsed.protocol = 'https:';
  else if (parsed.protocol === 'ws:') parsed.protocol = 'http:';
  else return null;
  return parsed.href;
}

async function fetchWithTimeout(fetchImpl, url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
  timer.unref?.();
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function createEaglerLan({
  dir,
  canUseLan = () => true,
  onChange = () => {},
  onJoinRequest = null,
  onJoinResponse = null,
  onFriendRequest = null,
  onFriendResponse = null,
  log = () => {},
  fetchFn = typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null,
  port = DISCOVERY_PORT,
  bindAddress,
  peerTtlMs = PEER_TTL_MS,
  beaconIntervalMs = BEACON_INTERVAL_MS,
  disableSocket = false
} = {}) {
  if (typeof dir !== 'string' || !dir) {
    throw new Error('Eaglercraft LAN addon requires a storage directory');
  }

  const effectivePeerTtlMs = (typeof peerTtlMs === 'number' && Number.isFinite(peerTtlMs) && peerTtlMs > 0)
    ? peerTtlMs
    : PEER_TTL_MS;
  const effectiveBeaconIntervalMs = (typeof beaconIntervalMs === 'number' && Number.isFinite(beaconIntervalMs) && beaconIntervalMs > 0)
    ? beaconIntervalMs
    : BEACON_INTERVAL_MS;

  const configPath = path.join(dir, 'config.json');
  const modsDir = path.join(dir, 'mods');
  const clientDir = path.join(dir, 'client');
  const cachedClientFile = path.join(clientDir, 'eaglercraft-1.8.8.html');
  const instanceId = crypto.randomUUID();
  const state = defaultState();
  const presence = {
    status: 'online',
    worldName: '',
    joinCode: '',
    relayUrl: '',
    version: '',
    worldType: '',
    mapId: '',
    mapName: '',
    gameMode: '',
    playerCount: 0,
    maxPlayers: 0,
    mods: []
  };
  const peers = new Map();
  const incomingJoinRequests = new Map();
  const outgoingJoinRequests = new Map();
  const incomingFriendRequests = new Map();
  const joinRequestListeners = new Set();
  const joinResponseListeners = new Set();
  const friendRequestListeners = new Set();
  const friendResponseListeners = new Set();
  if (typeof onJoinRequest === 'function') joinRequestListeners.add(onJoinRequest);
  if (typeof onJoinResponse === 'function') joinResponseListeners.add(onJoinResponse);
  if (typeof onFriendRequest === 'function') friendRequestListeners.add(onFriendRequest);
  if (typeof onFriendResponse === 'function') friendResponseListeners.add(onFriendResponse);

  let socket = null;
  let socketBound = false;
  let socketError = '';
  let beaconTimer = null;
  let sweepTimer = null;
  let closed = false;

  let relayHealth = [];
  let clientReachable = null;
  const diagnosticWarnings = new Map();

  const safeCanUseLan = () => {
    try { return Boolean(canUseLan()); } catch { return false; }
  };

  const safeLog = (...args) => {
    try { log(...args); } catch { /* ignore logger errors */ }
  };

  const emitChange = () => {
    try { onChange(status()); } catch (err) { safeLog('onChange error:', err && err.message); }
  };

  function setWarning(level, code, message) {
    diagnosticWarnings.set(code, { level, code, message });
  }

  function clearWarning(code) {
    diagnosticWarnings.delete(code);
  }

  function hasCachedOffline() {
    try {
      return fs.existsSync(cachedClientFile);
    } catch {
      return false;
    }
  }

  function loadConfig() {
    let raw;
    try {
      raw = fs.readFileSync(configPath, 'utf8');
    } catch (err) {
      if (err && err.code !== 'ENOENT') safeLog('config read error:', err.message);
      return { exists: false, valid: true };
    }
    try {
      const parsed = safeJsonParse(raw);
      if (!parsed) return { exists: true, valid: false };
      state.installed = Boolean(parsed.installed);
      state.enabled = parsed.enabled !== undefined ? Boolean(parsed.enabled) : state.installed;
      // LAN discovery is opt-in so opening a local UDP listener never triggers
      // the Windows Defender Firewall administrator prompt on managed or school
      // networks. Older configs that stored noAdminMode: false without an
      // explicit opt-in are migrated to No-Admin mode.
      state.lanDiscoveryOptIn = parsed.lanDiscoveryOptIn === true;
      state.noAdminMode = !state.lanDiscoveryOptIn;
      state.playerName = sanitizePlayerName(parsed.playerName);
      state.clientUrl = validateClientUrl(parsed.clientUrl) || DEFAULT_CLIENT_URL;
      state.localClientFile = (typeof parsed.localClientFile === 'string' &&
        parsed.localClientFile.length <= 1024 &&
        !CONTROL_CHARS_RE.test(parsed.localClientFile))
        ? parsed.localClientFile.trim()
        : '';
      state.relayUrl = validateRelayUrl(parsed.relayUrl) || DEFAULT_RELAYS[0];
      state.directPeers = normalizeDirectPeers(parsed.directPeers);
      return { exists: true, valid: true };
    } catch (err) {
      safeLog('config parse error:', err && err.message);
      return { exists: true, valid: false };
    }
  }

  function saveConfig() {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeAtomic(configPath, JSON.stringify({
      installed: state.installed,
      enabled: state.enabled,
      noAdminMode: state.noAdminMode,
      lanDiscoveryOptIn: state.lanDiscoveryOptIn,
      playerName: state.playerName,
      clientUrl: state.clientUrl,
      localClientFile: state.localClientFile,
      relayUrl: state.relayUrl,
      directPeers: state.directPeers
    }, null, 2));
  }

  function ensureDependencies() {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(modsDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(clientDir, { recursive: true, mode: 0o700 });

    let repaired = false;
    if (fs.existsSync(configPath)) {
      let valid = false;
      try {
        const raw = fs.readFileSync(configPath, 'utf8');
        valid = Boolean(safeJsonParse(raw));
      } catch {
        valid = false;
      }
      if (!valid) {
        const preservedInstalled = state.installed;
        const preservedEnabled = state.enabled;
        Object.assign(state, defaultState());
        state.installed = preservedInstalled;
        state.enabled = preservedEnabled;
        saveConfig();
        repaired = true;
        setWarning('warn', 'config_repaired', 'Corrupt Eaglercraft config.json was repaired with safe defaults.');
      }
    }
    return { ok: true, repaired };
  }

  function copyPeer(peer) {
    return { ...peer };
  }

  function sweepPeers(now = Date.now(), silent = false) {
    let changed = false;
    for (const [id, peer] of peers) {
      if (now - peer.lastSeen > effectivePeerTtlMs) {
        peers.delete(id);
        changed = true;
      }
    }
    if (changed && !silent) emitChange();
    return changed;
  }

  function pruneJoinRequests(now = Date.now()) {
    for (const [reqId, req] of incomingJoinRequests) {
      if (now - req.timestamp > JOIN_REQUEST_TTL_MS) {
        incomingJoinRequests.delete(reqId);
      }
    }
    for (const [reqId, req] of outgoingJoinRequests) {
      if (now - req.timestamp > JOIN_REQUEST_TTL_MS) {
        outgoingJoinRequests.delete(reqId);
      }
    }
  }

  function pruneFriendRequests(now = Date.now()) {
    for (const [reqId, req] of incomingFriendRequests) {
      if (now - req.timestamp > FRIEND_REQUEST_TTL_MS) {
        incomingFriendRequests.delete(reqId);
      }
    }
  }

  function getPeers() {
    sweepPeers();
    return Array.from(peers.values()).map(copyPeer);
  }

  function getPendingJoinRequests() {
    pruneJoinRequests();
    return Array.from(incomingJoinRequests.values())
      .sort((a, b) => a.timestamp - b.timestamp)
      .map(req => ({
        requestId: req.requestId,
        fromUsername: req.fromUsername,
        fromPeerId: req.fromPeerId,
        fromAddress: req.fromAddress,
        timestamp: req.timestamp
      }));
  }

  function getPort() {
    if (!socket || !socketBound) return 0;
    try { return socket.address().port || 0; } catch { return 0; }
  }

  function sendUdpPacket(payload, targetPort, targetAddr) {
    if (!socket || !socketBound || closed) return false;
    const buf = Buffer.from(JSON.stringify(payload), 'utf8');
    if (buf.length > MAX_PACKET_BYTES) return false;
    try {
      socket.send(buf, 0, buf.length, targetPort, targetAddr, err => {
        if (err) safeLog('udp send error:', targetAddr, err.message);
      });
      return true;
    } catch (err) {
      safeLog('udp send exception:', targetAddr, err && err.message);
      return false;
    }
  }

  function emitJoinRequest(payload) {
    for (const fn of joinRequestListeners) {
      try { fn({ ...payload }); } catch (err) { safeLog('onJoinRequest error:', err && err.message); }
    }
  }

  function emitJoinResponse(payload) {
    for (const fn of joinResponseListeners) {
      try { fn({ ...payload }); } catch (err) { safeLog('onJoinResponse error:', err && err.message); }
    }
  }

  function subscribeJoinRequest(fn) {
    if (typeof fn !== 'function') return () => {};
    joinRequestListeners.add(fn);
    return () => { joinRequestListeners.delete(fn); };
  }

  function subscribeJoinResponse(fn) {
    if (typeof fn !== 'function') return () => {};
    joinResponseListeners.add(fn);
    return () => { joinResponseListeners.delete(fn); };
  }

  function emitFriendRequest(payload) {
    for (const fn of friendRequestListeners) {
      try { fn({ ...payload }); } catch (err) { safeLog('onFriendRequest error:', err && err.message); }
    }
  }

  function emitFriendResponse(payload) {
    for (const fn of friendResponseListeners) {
      try { fn({ ...payload }); } catch (err) { safeLog('onFriendResponse error:', err && err.message); }
    }
  }

  function subscribeFriendRequest(fn) {
    if (typeof fn !== 'function') return () => {};
    friendRequestListeners.add(fn);
    return () => { friendRequestListeners.delete(fn); };
  }

  function subscribeFriendResponse(fn) {
    if (typeof fn !== 'function') return () => {};
    friendResponseListeners.add(fn);
    return () => { friendResponseListeners.delete(fn); };
  }

  function resolvePeerTarget(peerIdOrAddressOrName, opts = {}) {
    if (typeof peerIdOrAddressOrName !== 'string' || !peerIdOrAddressOrName.trim()) {
      return { error: 'Peer ID or LAN address is required' };
    }
    const targetKey = peerIdOrAddressOrName.trim();
    const targetLower = targetKey.toLowerCase();
    sweepPeers();

    let peer = peers.get(targetKey) || null;
    if (!peer) {
      for (const candidate of peers.values()) {
        if (candidate.ip === targetKey || candidate.address === targetKey) {
          peer = candidate;
          break;
        }
      }
    }
    if (!peer) {
      for (const candidate of peers.values()) {
        const cname = String(candidate.username || candidate.player || '').toLowerCase();
        if (cname && cname === targetLower) {
          peer = candidate;
          break;
        }
      }
    }

    const address = peer ? (peer.address || peer.ip) : validateLanIp(targetKey);
    if (!address) {
      return { error: 'Peer not found or invalid LAN address' };
    }

    const explicitPort = opts && typeof opts.port === 'number' && opts.port > 0 && opts.port <= 65535
      ? opts.port
      : 0;
    const targetPort = explicitPort || (peer && peer.port > 0 ? peer.port : (port || getPort()));
    if (!targetPort) {
      return { error: 'No target port available for peer' };
    }

    return { peer, address, targetPort };
  }

  function handleBeaconMessage(data, rinfo) {
    if (!VALID_STATUSES.has(data.status)) return;

    const player = sanitizePlayerName(data.player || data.username);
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

    const version = normalizeVersion(data.version);
    const mapId = sanitizeMapId(data.mapId);
    const mapName = sanitizeWorldName(data.mapName);
    const worldType = sanitizeGameField(data.worldType, 32);
    const gameMode = sanitizeGameField(data.gameMode, 24);
    const playerCount = sanitizePlayerCount(data.playerCount);
    const maxPlayers = sanitizePlayerCount(data.maxPlayers);
    const ip = rinfo && typeof rinfo.address === 'string' ? rinfo.address : '';
    const rinfoPort = rinfo && typeof rinfo.port === 'number' ? rinfo.port : 0;
    const now = Date.now();
    const timestamp = (typeof data.ts === 'number' && Number.isFinite(data.ts) && data.ts > 0) ? data.ts : now;

    peers.set(data.id, {
      id: data.id,
      player,
      username: player,
      status: data.status,
      hosting: data.status === 'hosting',
      worldType,
      worldName,
      mapId,
      mapName,
      gameMode,
      playerCount,
      maxPlayers,
      joinCode,
      relayUrl,
      version,
      ip,
      address: ip,
      port: rinfoPort,
      timestamp,
      lastSeen: now
    });
    emitChange();
  }

  function handleJoinRequestMessage(data, rinfo) {
    if (typeof data.requestId !== 'string' || !REQUEST_ID_RE.test(data.requestId)) return;
    pruneJoinRequests();
    if (!incomingJoinRequests.has(data.requestId) && incomingJoinRequests.size >= MAX_PENDING_REQUESTS) {
      return;
    }
    const fromUsername = sanitizePlayerName(data.fromUsername || data.player);
    const fromAddress = rinfo && typeof rinfo.address === 'string' ? rinfo.address : '';
    const fromPort = rinfo && typeof rinfo.port === 'number' ? rinfo.port : 0;
    const timestamp = (typeof data.ts === 'number' && Number.isFinite(data.ts) && data.ts > 0) ? data.ts : Date.now();

    incomingJoinRequests.set(data.requestId, {
      requestId: data.requestId,
      fromUsername,
      fromPeerId: data.id,
      fromAddress,
      fromPort,
      timestamp
    });

    emitJoinRequest({
      requestId: data.requestId,
      fromUsername,
      fromPeerId: data.id,
      fromAddress,
      timestamp
    });
  }

  function handleJoinResponseMessage(data, rinfo) {
    if (typeof data.requestId !== 'string' || !REQUEST_ID_RE.test(data.requestId)) return;
    if (typeof data.accepted !== 'boolean') return;
    pruneJoinRequests();
    const pending = outgoingJoinRequests.get(data.requestId);
    if (!pending) return;
    if (pending.toPeerId && pending.toPeerId !== data.id) return;
    outgoingJoinRequests.delete(data.requestId);

    const accepted = data.accepted;
    const hostUsername = sanitizePlayerName(data.hostUsername || data.player);
    const relayUrl = accepted ? (validateRelayUrl(data.relayUrl) || '') : '';
    const worldName = accepted ? sanitizeWorldName(data.worldName) : '';
    const joinCode = accepted && typeof data.joinCode === 'string' && validateJoinCode(data.joinCode.trim())
      ? data.joinCode.trim()
      : '';
    const version = accepted ? normalizeVersion(data.version) : '';
    const worldType = accepted ? sanitizeGameField(data.worldType, 32) : '';
    const mapId = accepted ? sanitizeMapId(data.mapId) : '';
    const mapName = accepted ? sanitizeWorldName(data.mapName) : '';
    const gameMode = accepted ? sanitizeGameField(data.gameMode, 24) : '';
    const playerCount = accepted ? sanitizePlayerCount(data.playerCount) : 0;
    const maxPlayers = accepted ? sanitizePlayerCount(data.maxPlayers) : 0;
    const reason = accepted
      ? ''
      : (typeof data.reason === 'string' ? data.reason.replace(CONTROL_CHARS_GLOBAL_RE, '').trim().slice(0, 120) : 'Declined');
    const fromAddress = rinfo && typeof rinfo.address === 'string' ? rinfo.address : '';
    const timestamp = (typeof data.ts === 'number' && Number.isFinite(data.ts) && data.ts > 0) ? data.ts : Date.now();

    emitJoinResponse({
      requestId: data.requestId,
      accepted,
      hostUsername,
      relayUrl,
      worldName,
      joinCode,
      version,
      worldType,
      mapId,
      mapName,
      gameMode,
      playerCount,
      maxPlayers,
      reason,
      fromPeerId: data.id,
      fromAddress,
      timestamp
    });
  }

  function handleFriendRequestMessage(data, rinfo) {
    if (typeof data.requestId !== 'string' || !REQUEST_ID_RE.test(data.requestId)) return;
    pruneFriendRequests();
    if (!incomingFriendRequests.has(data.requestId) && incomingFriendRequests.size >= MAX_PENDING_REQUESTS) {
      return;
    }
    const fromUsername = sanitizePlayerName(data.fromUsername || data.player);
    const fromAccountId = typeof data.fromAccountId === 'string' && SAFE_ID_RE.test(data.fromAccountId.trim())
      ? data.fromAccountId.trim()
      : '';
    const rawCode = typeof data.fromFriendCode === 'string' ? data.fromFriendCode.trim().toUpperCase() : '';
    const fromFriendCode = FRIEND_CODE_RE.test(rawCode) ? rawCode : '';
    const message = typeof data.message === 'string'
      ? data.message.replace(CONTROL_CHARS_GLOBAL_RE, '').trim().slice(0, 120)
      : '';
    const fromAddress = rinfo && typeof rinfo.address === 'string' ? rinfo.address : '';
    const fromPort = rinfo && typeof rinfo.port === 'number' ? rinfo.port : 0;
    const timestamp = (typeof data.ts === 'number' && Number.isFinite(data.ts) && data.ts > 0) ? data.ts : Date.now();

    incomingFriendRequests.set(data.requestId, {
      requestId: data.requestId,
      fromUsername,
      fromPeerId: data.id,
      fromAccountId,
      fromFriendCode,
      fromAddress,
      fromPort,
      timestamp
    });

    emitFriendRequest({
      requestId: data.requestId,
      fromUsername,
      fromPeerId: data.id,
      fromAccountId,
      fromFriendCode,
      fromAddress,
      message,
      timestamp
    });
  }

  function handleFriendResponseMessage(data, rinfo) {
    if (typeof data.accepted !== 'boolean') return;
    const requestId = (typeof data.requestId === 'string' && REQUEST_ID_RE.test(data.requestId))
      ? data.requestId
      : '';
    const fromUsername = sanitizePlayerName(data.fromUsername || data.player);
    const fromAccountId = typeof data.fromAccountId === 'string' && SAFE_ID_RE.test(data.fromAccountId.trim())
      ? data.fromAccountId.trim()
      : '';
    const rawCode = typeof data.fromFriendCode === 'string' ? data.fromFriendCode.trim().toUpperCase() : '';
    const fromFriendCode = FRIEND_CODE_RE.test(rawCode) ? rawCode : '';
    const fromAddress = rinfo && typeof rinfo.address === 'string' ? rinfo.address : '';
    const timestamp = (typeof data.ts === 'number' && Number.isFinite(data.ts) && data.ts > 0) ? data.ts : Date.now();

    emitFriendResponse({
      requestId,
      accepted: data.accepted,
      fromUsername,
      fromPeerId: data.id,
      fromAccountId,
      fromFriendCode,
      fromAddress,
      timestamp
    });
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

    const msgType = data.type || 'beacon';
    if (msgType === 'beacon') {
      handleBeaconMessage(data, rinfo);
    } else if (msgType === 'join-request') {
      handleJoinRequestMessage(data, rinfo);
    } else if (msgType === 'join-response') {
      handleJoinResponseMessage(data, rinfo);
    } else if (msgType === 'friend-request') {
      handleFriendRequestMessage(data, rinfo);
    } else if (msgType === 'friend-response') {
      handleFriendResponseMessage(data, rinfo);
    }
  }

  function sendJoinRequest(peerIdOrAddress, fromUsername, opts = {}) {
    if (closed || state.noAdminMode || !socket || !socketBound || !safeCanUseLan() || !state.installed || !state.enabled) {
      return { ok: false, error: 'LAN discovery is not active' };
    }
    const resolved = resolvePeerTarget(peerIdOrAddress, opts);
    if (resolved.error) {
      return { ok: false, error: resolved.error };
    }
    const { peer, address, targetPort } = resolved;

    pruneJoinRequests();
    const requestId = crypto.randomUUID();
    const cleanFrom = sanitizePlayerName(fromUsername || state.playerName);
    const timestamp = Date.now();
    const sent = sendUdpPacket({
      v: 1,
      app: 'nexio-eagler',
      type: 'join-request',
      id: instanceId,
      requestId,
      fromUsername: cleanFrom,
      ts: timestamp
    }, targetPort, address);

    if (!sent) {
      return { ok: false, error: 'Failed to send join request packet' };
    }

    outgoingJoinRequests.set(requestId, {
      requestId,
      toPeerId: peer ? peer.id : '',
      toAddress: address,
      toPort: targetPort,
      fromUsername: cleanFrom,
      timestamp,
      status: 'pending'
    });

    return {
      ok: true,
      requestId,
      status: 'pending',
      peerId: peer ? peer.id : '',
      address
    };
  }

  function sendFriendRequest(peerIdOrAddressOrName, payload = {}, opts = {}) {
    if (closed || state.noAdminMode || !socket || !socketBound || !safeCanUseLan() || !state.installed || !state.enabled) {
      return { ok: false, error: 'LAN discovery is not active' };
    }
    const resolved = resolvePeerTarget(peerIdOrAddressOrName, opts);
    if (resolved.error) {
      return { ok: false, error: resolved.error };
    }
    const { peer, address, targetPort } = resolved;
    const info = payload && typeof payload === 'object' ? payload : {};
    const rawReqId = typeof (info.requestId || info.id) === 'string' ? String(info.requestId || info.id).trim() : '';
    const requestId = REQUEST_ID_RE.test(rawReqId) ? rawReqId : crypto.randomUUID();
    const fromUsername = sanitizePlayerName(info.fromUsername || state.playerName);
    const fromAccountId = typeof info.fromAccountId === 'string' && SAFE_ID_RE.test(info.fromAccountId.trim())
      ? info.fromAccountId.trim()
      : '';
    const rawCode = typeof info.fromFriendCode === 'string' ? info.fromFriendCode.trim().toUpperCase() : '';
    const fromFriendCode = FRIEND_CODE_RE.test(rawCode) ? rawCode : '';
    const message = typeof info.message === 'string'
      ? info.message.replace(CONTROL_CHARS_GLOBAL_RE, '').trim().slice(0, 120)
      : '';
    const timestamp = Date.now();

    const sent = sendUdpPacket({
      v: 1,
      app: 'nexio-eagler',
      type: 'friend-request',
      id: instanceId,
      requestId,
      fromUsername,
      fromAccountId,
      fromFriendCode,
      message,
      ts: timestamp
    }, targetPort, address);

    if (!sent) {
      return { ok: false, error: 'Failed to send friend request packet' };
    }

    return {
      ok: true,
      requestId,
      peerId: peer ? peer.id : '',
      address
    };
  }

  function sendFriendResponse(requestIdOrPeer, accept, payload = {}, opts = {}) {
    if (closed || state.noAdminMode || !socket || !socketBound || !safeCanUseLan() || !state.installed || !state.enabled) {
      return { ok: false, error: 'LAN discovery is not active' };
    }
    if (typeof requestIdOrPeer !== 'string' || !requestIdOrPeer.trim()) {
      return { ok: false, error: 'Request ID or peer target is required' };
    }
    pruneFriendRequests();
    const key = requestIdOrPeer.trim();
    const keyLower = key.toLowerCase();
    const info = payload && typeof payload === 'object' ? payload : {};

    let remembered = incomingFriendRequests.get(key) || null;
    if (!remembered && typeof info.requestId === 'string' && incomingFriendRequests.has(info.requestId.trim())) {
      remembered = incomingFriendRequests.get(info.requestId.trim());
    }
    if (!remembered) {
      for (const req of incomingFriendRequests.values()) {
        if (req.fromPeerId === key || req.fromUsername.toLowerCase() === keyLower) {
          remembered = req;
          break;
        }
      }
    }

    const explicitPort = opts && typeof opts.port === 'number' && opts.port > 0 && opts.port <= 65535
      ? opts.port
      : 0;
    let address = '';
    let targetPort = 0;
    let requestId = '';

    if (remembered && remembered.fromAddress) {
      address = remembered.fromAddress;
      targetPort = explicitPort || (remembered.fromPort > 0 ? remembered.fromPort : (port || getPort()));
      requestId = remembered.requestId;
    } else {
      const resolved = resolvePeerTarget(key, opts);
      if (resolved.error) {
        return { ok: false, error: resolved.error };
      }
      address = resolved.address;
      targetPort = resolved.targetPort;
      const rawReqId = typeof info.requestId === 'string' ? info.requestId.trim() : '';
      requestId = REQUEST_ID_RE.test(rawReqId) ? rawReqId : '';
    }

    if (!targetPort) {
      return { ok: false, error: 'No target port available for peer' };
    }

    const accepted = Boolean(accept);
    const fromUsername = sanitizePlayerName(info.fromUsername || state.playerName);
    const fromAccountId = typeof info.fromAccountId === 'string' && SAFE_ID_RE.test(info.fromAccountId.trim())
      ? info.fromAccountId.trim()
      : '';
    const rawCode = typeof info.fromFriendCode === 'string' ? info.fromFriendCode.trim().toUpperCase() : '';
    const fromFriendCode = FRIEND_CODE_RE.test(rawCode) ? rawCode : '';

    const sent = sendUdpPacket({
      v: 1,
      app: 'nexio-eagler',
      type: 'friend-response',
      id: instanceId,
      requestId,
      accepted,
      fromUsername,
      fromAccountId,
      fromFriendCode,
      ts: Date.now()
    }, targetPort, address);

    if (!sent) {
      return { ok: false, error: 'Failed to send friend response packet' };
    }

    if (remembered) {
      incomingFriendRequests.delete(remembered.requestId);
    }

    return { ok: true, requestId, accepted, address };
  }

  function respondJoinRequest(requestId, accept, hostInfo = {}) {
    if (typeof requestId !== 'string' || !REQUEST_ID_RE.test(requestId)) {
      return { ok: false, error: 'Invalid request ID' };
    }
    pruneJoinRequests();
    const req = incomingJoinRequests.get(requestId);
    if (!req) {
      return { ok: false, error: 'Join request not found or expired' };
    }
    if (closed || !socket || !socketBound) {
      return { ok: false, error: 'LAN discovery is not active' };
    }

    const accepted = Boolean(accept);
    const info = hostInfo && typeof hostInfo === 'object' ? hostInfo : {};
    const hostUsername = sanitizePlayerName(info.hostUsername || state.playerName);
    const relayUrl = accepted
      ? (validateRelayUrl(info.relayUrl || presence.relayUrl || state.relayUrl) || '')
      : '';
    const worldName = accepted ? sanitizeWorldName(info.worldName ?? presence.worldName) : '';
    const rawCode = info.joinCode ?? presence.joinCode;
    const joinCode = accepted && typeof rawCode === 'string' && validateJoinCode(rawCode.trim())
      ? rawCode.trim()
      : '';
    const version = accepted ? normalizeVersion(info.version || presence.version) : '';
    const worldType = accepted ? sanitizeGameField(info.worldType ?? presence.worldType, 32) : '';
    const mapId = accepted ? sanitizeMapId(info.mapId ?? presence.mapId) : '';
    const mapName = accepted ? sanitizeWorldName(info.mapName ?? presence.mapName) : '';
    const gameMode = accepted ? sanitizeGameField(info.gameMode ?? presence.gameMode, 24) : '';
    const playerCount = accepted ? sanitizePlayerCount(info.playerCount ?? presence.playerCount) : 0;
    const maxPlayers = accepted ? sanitizePlayerCount(info.maxPlayers ?? presence.maxPlayers) : 0;
    const reason = accepted
      ? ''
      : (typeof info.reason === 'string' && info.reason.trim()
        ? info.reason.replace(CONTROL_CHARS_GLOBAL_RE, '').trim().slice(0, 120)
        : 'Declined');
    const targetPort = req.fromPort > 0 ? req.fromPort : (port || getPort());

    const sent = sendUdpPacket({
      v: 1,
      app: 'nexio-eagler',
      type: 'join-response',
      id: instanceId,
      requestId,
      accepted,
      hostUsername,
      relayUrl,
      worldName,
      joinCode,
      version,
      worldType,
      mapId,
      mapName,
      gameMode,
      playerCount,
      maxPlayers,
      reason,
      ts: Date.now()
    }, targetPort, req.fromAddress);

    if (!sent) {
      return { ok: false, error: 'Failed to send join response packet' };
    }

    incomingJoinRequests.delete(requestId);
    return { ok: true, requestId, accepted };
  }

  function sendBeacon() {
    if (closed || state.noAdminMode || !socket || !socketBound || !safeCanUseLan() || !state.installed || !state.enabled) return;
    const packet = {
      v: 1,
      app: 'nexio-eagler',
      type: 'beacon',
      id: instanceId,
      player: state.playerName,
      status: presence.status,
      worldName: presence.worldName,
      worldType: presence.worldType,
      joinCode: presence.status === 'hosting' ? presence.joinCode : '',
      relayUrl: presence.status === 'hosting' ? (presence.relayUrl || state.relayUrl) : '',
      version: normalizeVersion(presence.version),
      ts: Date.now()
    };
    if (presence.mapId) packet.mapId = presence.mapId;
    if (presence.mapName) packet.mapName = presence.mapName;
    if (presence.gameMode) packet.gameMode = presence.gameMode;
    if (presence.playerCount > 0) packet.playerCount = presence.playerCount;
    if (presence.maxPlayers > 0) packet.maxPlayers = presence.maxPlayers;
    const payload = JSON.stringify(packet);
    const buf = Buffer.from(payload, 'utf8');
    if (buf.length > MAX_PACKET_BYTES) return;

    let targetPort = port;
    if (!targetPort) {
      try { targetPort = socket.address().port; } catch { return; }
    }
    const targets = new Set([...broadcastAddresses(), MULTICAST_ADDR, ...state.directPeers]);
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
    if (closed || disableSocket || state.noAdminMode || !state.installed || !state.enabled || !safeCanUseLan()) return;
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
      if (err && (err.code === 'EACCES' || err.code === 'EPERM')) {
        socketError = '';
        setWarning(
          'info',
          'udp_permission_denied',
          'LAN UDP discovery was blocked by OS/firewall permissions (no admin rights). Port 443 Relays & Room Codes continue working normally.'
        );
        safeLog('discovery socket permission denied:', err.code, err.message);
        socketBound = false;
        socket = null;
        try { sock.close(); } catch { /* ignore */ }
        emitChange();
        return;
      }
      socketError = (err && err.message) || 'UDP socket error';
      safeLog('discovery socket error:', socketError);
      if (!socketBound) {
        socket = null;
        try { sock.close(); } catch { /* ignore */ }
        emitChange();
      }
    });

    const onBind = () => {
      if (socket !== sock || closed) {
        try { sock.close(); } catch { /* ignore */ }
        return;
      }
      socketBound = true;
      socketError = '';
      clearWarning('udp_permission_denied');
      try {
        sock.setBroadcast(true);
      } catch (err) {
        safeLog('setBroadcast failed:', err && err.message);
      }
      try {
        sock.addMembership(MULTICAST_ADDR);
        sock.setMulticastTTL(1);
        sock.setMulticastLoopback(true);
      } catch (err) {
        safeLog('multicast setup failed:', err && err.message);
      }
      beaconTimer = setInterval(sendBeacon, effectiveBeaconIntervalMs);
      beaconTimer.unref();
      sweepTimer = setInterval(() => {
        sweepPeers();
        pruneJoinRequests();
        pruneFriendRequests();
      }, effectiveBeaconIntervalMs);
      sweepTimer.unref();
      sendBeacon();
      emitChange();
    };

    try {
      if (bindAddress) sock.bind(bindPort, bindAddress, onBind);
      else sock.bind(bindPort, onBind);
    } catch (err) {
      if (err && (err.code === 'EACCES' || err.code === 'EPERM')) {
        socketError = '';
        setWarning(
          'info',
          'udp_permission_denied',
          'LAN UDP discovery was blocked by OS/firewall permissions (no admin rights). Port 443 Relays & Room Codes continue working normally.'
        );
        safeLog('discovery bind permission denied:', err.code, err.message);
      } else {
        socketError = (err && err.message) || 'UDP bind failed';
        safeLog('discovery bind failed:', socketError);
      }
      if (socket === sock) socket = null;
      try { sock.close(); } catch { /* ignore */ }
      emitChange();
    }
  }

  function startDiscovery() {
    if (closed || disableSocket || state.noAdminMode || socket || !state.installed || !state.enabled || !safeCanUseLan()) return;
    bindSocket(port, true);
  }

  function refreshNetwork() {
    if (closed) return status();
    if (state.installed && state.enabled && !state.noAdminMode && safeCanUseLan()) {
      if (!socket) startDiscovery();
      else sendBeacon();
    } else {
      stopDiscovery();
      peers.clear();
    }
    emitChange();
    return status();
  }

  async function probeSingleRelay(url, timeoutMs) {
    const httpUrl = relayToHttpUrl(url);
    if (!httpUrl || typeof fetchFn !== 'function') {
      return { url, ok: false, latencyMs: 0 };
    }
    const start = Date.now();
    try {
      let res = await fetchWithTimeout(fetchFn, httpUrl, { method: 'HEAD' }, timeoutMs);
      if (res && res.status === 405) {
        res = await fetchWithTimeout(fetchFn, httpUrl, { method: 'GET' }, timeoutMs);
      }
      const latencyMs = Math.max(0, Date.now() - start);
      const ok = Boolean(res && (
        res.ok === true ||
        res.status === 400 ||
        res.status === 404 ||
        res.status === 405 ||
        res.status === 426 ||
        (typeof res.status === 'number' && res.status >= 200 && res.status < 400)
      ));
      return { url, ok, latencyMs };
    } catch {
      return { url, ok: false, latencyMs: Math.max(0, Date.now() - start) };
    }
  }

  async function probeRelays(timeoutMs = 3500) {
    const candidates = Array.from(new Set([state.relayUrl, ...DEFAULT_RELAYS].filter(Boolean)));
    const results = await Promise.all(candidates.map(url => probeSingleRelay(url, timeoutMs)));
    relayHealth = results;

    clearWarning('relay_failover');
    clearWarning('no_relay_reachable');

    const current = results.find(r => r.url === state.relayUrl);
    const healthy = results.filter(r => r.ok).sort((a, b) => a.latencyMs - b.latencyMs);

    if ((!current || !current.ok) && healthy.length > 0) {
      const previous = state.relayUrl;
      state.relayUrl = healthy[0].url;
      if (state.installed) saveConfig();
      setWarning(
        'warn',
        'relay_failover',
        `Switched relay from ${previous} to ${state.relayUrl} (${healthy[0].latencyMs}ms) because the previous relay was unreachable.`
      );
    } else if (healthy.length === 0) {
      setWarning(
        'error',
        'no_relay_reachable',
        'No Eaglercraft relay servers are reachable. Check your internet connection or network firewall.'
      );
    }

    return relayHealth.map(r => ({ ...r }));
  }

  async function checkClientHealth(timeoutMs = 4000) {
    clearWarning('client_file_missing');
    clearWarning('client_unreachable');
    clearWarning('client_using_cache');

    if (state.localClientFile) {
      const localPath = resolveLocalFilePath(state.localClientFile);
      if (localPath && fs.existsSync(localPath)) {
        clientReachable = true;
        return { ok: true, source: 'local', path: localPath };
      }
      setWarning('warn', 'client_file_missing', 'Configured local Eaglercraft client file was not found on disk.');
    }

    if (/^file:\/\//i.test(state.clientUrl)) {
      const localPath = resolveLocalFilePath(state.clientUrl);
      if (localPath && fs.existsSync(localPath)) {
        clientReachable = true;
        return { ok: true, source: 'local', path: localPath };
      }
      clientReachable = false;
      setWarning('warn', 'client_file_missing', 'Configured Eaglercraft client file URL does not exist on disk.');
      return { ok: false, source: 'local', path: localPath };
    }

    let remoteOk = false;
    if (typeof fetchFn === 'function') {
      try {
        let res = await fetchWithTimeout(fetchFn, state.clientUrl, { method: 'HEAD' }, timeoutMs);
        if (res && res.status === 405) {
          res = await fetchWithTimeout(fetchFn, state.clientUrl, { method: 'GET' }, timeoutMs);
        }
        remoteOk = Boolean(res && (
          res.ok === true ||
          (typeof res.status === 'number' && res.status >= 200 && res.status < 400)
        ));
      } catch {
        remoteOk = false;
      }
    }

    if (remoteOk) {
      clientReachable = true;
      return { ok: true, source: 'remote', url: state.clientUrl };
    }

    if (hasCachedOffline()) {
      const cachedUrl = pathToFileURL(cachedClientFile).href;
      if (!state.localClientFile || !fs.existsSync(resolveLocalFilePath(state.localClientFile))) {
        state.localClientFile = cachedUrl;
        if (state.installed) saveConfig();
      }
      clientReachable = true;
      setWarning('info', 'client_using_cache', 'Online Eaglercraft client is unreachable; using cached offline client.');
      return { ok: true, source: 'cache', fileUrl: cachedUrl };
    }

    clientReachable = false;
    setWarning(
      'warn',
      'client_unreachable',
      'Eaglercraft client URL is unreachable and no offline client is cached. Try another mirror or download the offline client.'
    );
    return { ok: false, source: 'remote', url: state.clientUrl };
  }

  async function downloadClient(sourceUrl) {
    const targetUrl = sourceUrl === undefined ? (state.clientUrl || CLIENT_MIRRORS[0]) : sourceUrl;
    const validUrl = validateHttpsUrl(targetUrl);
    if (!validUrl) {
      return { error: 'Client download URL must be a valid https:// URL' };
    }
    if (typeof fetchFn !== 'function') {
      return { error: 'Network fetch is unavailable' };
    }
    let result;
    try {
      result = await fetchBounded(fetchFn, validUrl, {
        max: MAX_CLIENT_BYTES,
        timeoutMs: CLIENT_DOWNLOAD_TIMEOUT_MS
      });
    } catch (err) {
      return { error: (err && err.message) || 'Failed to download Eaglercraft client' };
    }
    if (!result.response || !result.response.ok) {
      const code = result.response && result.response.status ? result.response.status : 'error';
      return { error: `Client download failed (HTTP ${code})` };
    }
    if (result.truncated) {
      return { error: 'Client file exceeds the 35 MB limit' };
    }
    const headerSample = result.bytes.subarray(0, 4096).toString('utf8').toLowerCase();
    if (!headerSample.includes('<html') && !headerSample.includes('<!doctype html')) {
      return { error: 'Downloaded file is not a valid HTML Eaglercraft client' };
    }

    fs.mkdirSync(clientDir, { recursive: true, mode: 0o700 });
    writeAtomic(cachedClientFile, result.bytes);
    const fileUrl = pathToFileURL(cachedClientFile).href;
    state.localClientFile = fileUrl;
    clientReachable = true;
    clearWarning('client_file_missing');
    clearWarning('client_unreachable');
    saveConfig();
    emitChange();
    return { ok: true, fileUrl, size: result.bytes.length };
  }

  async function diagnose() {
    ensureDependencies();
    await checkClientHealth();
    await probeRelays();
    emitChange();
    return status();
  }

  function computeWarnings() {
    const list = [];
    const seen = new Set();
    const push = (level, code, message) => {
      if (seen.has(code)) return;
      seen.add(code);
      list.push({ level, code, message });
    };

    if (state.noAdminMode) {
      push('info', 'no_admin_mode', 'No-Admin School Mode active — using Port 443 Relays & Room Codes (no firewall prompt or admin needed).');
    } else if (state.installed && state.enabled && !safeCanUseLan()) {
      push('info', 'lan_paused_proxy', 'LAN discovery is paused while a proxy or VPN is active.');
    }
    if (socketError) {
      push('warn', 'udp_socket_error', `LAN discovery UDP socket failed: ${socketError}`);
    }
    if (state.localClientFile) {
      const localPath = resolveLocalFilePath(state.localClientFile);
      if (!localPath || !fs.existsSync(localPath)) {
        push('warn', 'client_file_missing', 'Configured local Eaglercraft client file was not found on disk.');
      }
    }
    for (const w of diagnosticWarnings.values()) {
      push(w.level, w.code, w.message);
    }
    return list;
  }

  function currentInvite() {
    if (presence.status !== 'hosting' || !presence.joinCode) return '';
    const res = createInvite({
      worldName: presence.worldName,
      joinCode: presence.joinCode,
      relayUrl: presence.relayUrl || state.relayUrl,
      hostName: state.playerName,
      version: presence.version,
      worldType: presence.worldType,
      mods: presence.mods
    });
    return res.ok ? res.invite : '';
  }

  function status() {
    sweepPeers(Date.now(), true);
    return {
      peerId: instanceId,
      installed: state.installed,
      enabled: state.enabled,
      noAdminMode: state.noAdminMode,
      lanActive: Boolean(!closed && !state.noAdminMode && socket && socketBound && state.installed && state.enabled && safeCanUseLan()),
      playerName: state.playerName,
      username: state.playerName,
      clientUrl: state.clientUrl,
      localClientFile: state.localClientFile,
      relayUrl: state.relayUrl,
      defaultRelays: DEFAULT_RELAYS.slice(),
      clientMirrors: CLIENT_MIRRORS.slice(),
      directPeers: state.directPeers.slice(),
      relayHealth: relayHealth.map(r => ({ ...r })),
      clientReachable,
      cachedOffline: hasCachedOffline(),
      warnings: computeWarnings(),
      presence: { ...presence },
      peers: Array.from(peers.values()).map(copyPeer),
      invite: currentInvite()
    };
  }

  function setUsername(name) {
    return configure({ playerName: name });
  }

  function install() {
    state.installed = true;
    state.enabled = true;
    saveConfig();
    if (!state.noAdminMode && safeCanUseLan()) startDiscovery();
    emitChange();
    return status();
  }

  function uninstall() {
    stopDiscovery();
    peers.clear();
    incomingJoinRequests.clear();
    outgoingJoinRequests.clear();
    incomingFriendRequests.clear();
    fs.rmSync(dir, { recursive: true, force: true });
    Object.assign(state, defaultState());
    presence.status = 'online';
    presence.worldName = '';
    presence.joinCode = '';
    presence.relayUrl = '';
    presence.version = '';
    presence.worldType = '';
    presence.mapId = '';
    presence.mapName = '';
    presence.gameMode = '';
    presence.playerCount = 0;
    presence.maxPlayers = 0;
    presence.mods = [];
    socketError = '';
    relayHealth = [];
    clientReachable = null;
    diagnosticWarnings.clear();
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
    if (Object.hasOwn(patch, 'directPeers') && Array.isArray(patch.directPeers)) {
      state.directPeers = normalizeDirectPeers(patch.directPeers);
    }
    if (Object.hasOwn(patch, 'enabled')) {
      state.enabled = Boolean(patch.enabled);
    }
    if (Object.hasOwn(patch, 'noAdminMode')) {
      state.noAdminMode = Boolean(patch.noAdminMode);
      state.lanDiscoveryOptIn = !state.noAdminMode;
      if (state.noAdminMode) {
        socketError = '';
        clearWarning('udp_permission_denied');
      }
    }

    if (state.installed) saveConfig();

    if (state.installed && state.enabled && !state.noAdminMode && safeCanUseLan()) {
      if (!socket) startDiscovery();
      else sendBeacon();
    } else {
      stopDiscovery();
      peers.clear();
    }

    emitChange();
    return status();
  }

  function addDirectPeer(ip) {
    const valid = validateLanIp(ip);
    if (!valid) {
      return { error: 'Invalid LAN IPv4 address (use 10.x.x.x, 172.16-31.x.x, 192.168.x.x, or 127.0.0.1)' };
    }
    if (!state.directPeers.includes(valid)) {
      if (state.directPeers.length >= MAX_DIRECT_PEERS) {
        return { error: `Maximum of ${MAX_DIRECT_PEERS} direct peers reached` };
      }
      state.directPeers.push(valid);
      if (state.installed) saveConfig();
      sendBeacon();
      emitChange();
    }
    return { ok: true, ip: valid, ...status() };
  }

  function removeDirectPeer(ip) {
    const normalized = validateLanIp(ip) || (typeof ip === 'string' ? ip.trim() : '');
    const idx = state.directPeers.indexOf(normalized);
    if (idx !== -1) {
      state.directPeers.splice(idx, 1);
      if (state.installed) saveConfig();
      emitChange();
    }
    return { ok: true, ...status() };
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
    if (Object.hasOwn(next, 'version')) {
      presence.version = normalizeVersion(next.version);
    }
    if (Object.hasOwn(next, 'worldType')) {
      presence.worldType = sanitizeGameField(next.worldType, 32);
    }
    if (Object.hasOwn(next, 'mapId')) {
      presence.mapId = sanitizeMapId(next.mapId);
    }
    if (Object.hasOwn(next, 'mapName')) {
      presence.mapName = sanitizeWorldName(next.mapName);
    }
    if (Object.hasOwn(next, 'gameMode')) {
      presence.gameMode = sanitizeGameField(next.gameMode, 24);
    }
    if (Object.hasOwn(next, 'playerCount')) {
      presence.playerCount = sanitizePlayerCount(next.playerCount);
    }
    if (Object.hasOwn(next, 'maxPlayers')) {
      presence.maxPlayers = sanitizePlayerCount(next.maxPlayers);
    }
    if (Object.hasOwn(next, 'mods')) {
      presence.mods = Array.isArray(next.mods) ? next.mods.slice(0, 12) : [];
    }

    if (presence.status === 'hosting') {
      if (!presence.relayUrl) presence.relayUrl = state.relayUrl;
    } else {
      presence.joinCode = '';
      presence.worldType = '';
      presence.mapId = '';
      presence.mapName = '';
      presence.gameMode = '';
      presence.playerCount = 0;
      presence.maxPlayers = 0;
      presence.mods = [];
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
    incomingJoinRequests.clear();
    outgoingJoinRequests.clear();
    incomingFriendRequests.clear();
    joinRequestListeners.clear();
    joinResponseListeners.clear();
    friendRequestListeners.clear();
    friendResponseListeners.clear();
  }

  loadConfig();
  if (state.installed && state.enabled && !state.noAdminMode && safeCanUseLan()) {
    startDiscovery();
  }

  return {
    status,
    install,
    uninstall,
    configure,
    setUsername,
    addDirectPeer,
    removeDirectPeer,
    setPresence,
    updatePresence: setPresence,
    getPeers,
    listPeers: getPeers,
    getPort,
    announce: sendBeacon,
    sendJoinRequest,
    respondJoinRequest,
    onJoinRequest: subscribeJoinRequest,
    onJoinResponse: subscribeJoinResponse,
    getPendingJoinRequests,
    sendFriendRequest,
    sendFriendResponse,
    onFriendRequest: subscribeFriendRequest,
    onFriendResponse: subscribeFriendResponse,
    refreshNetwork,
    ensureDependencies,
    probeRelays,
    checkClientHealth,
    downloadClient,
    diagnose,
    createInvite: payload => createInvite({
      hostName: state.playerName,
      relayUrl: state.relayUrl,
      version: presence.version,
      ...(payload && typeof payload === 'object' ? payload : {})
    }),
    parseInvite,
    checkJoinCompatibility,
    close
  };
}

module.exports = {
  createEaglerLan,
  parseInvite,
  createInvite,
  checkJoinCompatibility,
  normalizeVersion,
  sanitizePlayerName,
  validateClientUrl,
  validateRelayUrl,
  validateLanIp,
  broadcastAddresses,
  DEFAULT_CLIENT_URL,
  CLIENT_MIRRORS,
  DEFAULT_RELAYS
};
