'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const EAGLER_VERSIONS = Object.freeze({
  '1.12.2': Object.freeze({
    id: '1.12.2',
    shortLabel: '1.12.2',
    badge: 'Newest Stable',
    label: 'Minecraft 1.12.2 (WASM-GC)',
    defaultUrl: 'https://eaglercraft.com/play/game?version=1.12.2-wasm&launch=1',
    mirrors: Object.freeze([
      'https://eaglercraft.com/play/game?version=1.12.2-wasm&launch=1',
      'https://eaglercraft.com/mc/1.12.2-wasm/',
      'https://eaglercraft.com/mc/1.12.2/'
    ]),
    supportsLan: true,
    supportsMods: true
  }),
  '1.8.8': Object.freeze({
    id: '1.8.8',
    shortLabel: '1.8.8',
    badge: 'Best LAN / PvP',
    label: 'Minecraft 1.8.8 (WASM-GC)',
    defaultUrl: 'https://eaglercraft.com/play/game?version=1.8.8-wasm&launch=1',
    mirrors: Object.freeze([
      'https://eaglercraft.com/play/game?version=1.8.8-wasm&launch=1',
      'https://eaglercraft.com/mc/1.8.8-wasm/',
      'https://eaglercraft.com/mc/1.8.8/',
      'https://eaglercraft.q13x.com/'
    ]),
    supportsLan: true,
    supportsMods: true
  }),
  '1.21': Object.freeze({
    id: '1.21',
    shortLabel: '1.21',
    badge: 'Experimental',
    label: 'Minecraft 1.21 (Experimental WASM)',
    defaultUrl: 'https://eaglercraft.dev/',
    mirrors: Object.freeze([
      'https://eaglercraft.dev/'
    ]),
    supportsLan: true,
    supportsMods: false
  }),
  '1.5.2': Object.freeze({
    id: '1.5.2',
    shortLabel: '1.5.2',
    badge: 'Low-RAM',
    label: 'Minecraft 1.5.2 (Classic)',
    defaultUrl: 'https://eaglercraft.com/play/game?version=1.5.2&launch=1',
    mirrors: Object.freeze([
      'https://eaglercraft.com/play/game?version=1.5.2&launch=1',
      'https://eaglercraft.com/mc/1.5.2/'
    ]),
    supportsLan: true,
    supportsMods: false
  }),
  'custom': Object.freeze({
    id: 'custom',
    shortLabel: 'Custom',
    badge: 'Any / Local',
    label: 'Custom URL or Local .html',
    defaultUrl: '',
    mirrors: Object.freeze([]),
    supportsLan: true,
    supportsMods: true
  })
});

const DEFAULT_VERSION = '1.12.2';
const MAX_SERVERS = 40;
const MAX_WORLDS = 20;
const MAX_WORLD_MODS = 20;
const MAX_FILE_BYTES = 1024 * 1024;
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;
const CONTROL_CHARS_GLOBAL_RE = /[\x00-\x1f\x7f]/g;
const JOIN_CODE_RE = /^[A-Za-z0-9_-]{3,24}$/;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MOD_ID_RE = /^[a-z0-9_-]{1,48}$/i;
const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const VALID_GAMEMODES = new Set(['survival', 'creative', 'adventure', 'spectator']);
const VALID_DIFFICULTIES = new Set(['peaceful', 'easy', 'normal', 'hard']);
const VALID_WORLD_TYPES = new Set(['default', 'flat', 'amplified', 'largeBiomes', 'skyblock', 'oneblock', 'pvp-arena', 'bridge-pvp']);
const PROTO_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function createDefaultWorld() {
  return {
    id: 'default-survival',
    name: 'Survival with Friends',
    version: DEFAULT_VERSION,
    gamemode: 'survival',
    difficulty: 'normal',
    renderDistance: 8,
    maxPlayers: 8,
    pvp: true,
    allowCheats: false,
    keepInventory: false,
    worldType: 'default',
    seed: '',
    motd: '',
    mods: [],
    relayUrl: '',
    lastJoinCode: ''
  };
}

function writeAtomic(file, data) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const temp = file + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
  try {
    fs.writeFileSync(temp, data, { mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

function safeJsonParse(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > MAX_FILE_BYTES) return null;
  const parsed = JSON.parse(text, (key, value) => (PROTO_KEYS.has(key) ? undefined : value));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed;
}

function isLanHost(hostname) {
  if (typeof hostname !== 'string' || !hostname) return false;
  const host = hostname.toLowerCase();
  if (host === 'localhost') return true;
  const match = IPV4_RE.exec(host);
  if (!match) return false;
  const a = Number(match[1]);
  const b = Number(match[2]);
  const c = Number(match[3]);
  const d = Number(match[4]);
  if (a > 255 || b > 255 || c > 255 || d > 255) return false;
  if (a === 127 && b === 0 && c === 0 && d === 1) return true;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

function validateServerAddress(addr) {
  if (typeof addr !== 'string' || CONTROL_CHARS_RE.test(addr)) return null;
  const trimmed = addr.trim();
  if (!trimmed || trimmed.length > 512) return null;
  const parsed = URL.parse(trimmed);
  if (!parsed || !parsed.hostname || parsed.href.length > 512) return null;
  if (parsed.protocol === 'wss:') {
    return parsed.href;
  }
  if (parsed.protocol === 'ws:') {
    return isLanHost(parsed.hostname) ? parsed.href : null;
  }
  return null;
}

function validateRelayWssUrl(url) {
  if (typeof url !== 'string' || CONTROL_CHARS_RE.test(url)) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 512) return null;
  const parsed = URL.parse(trimmed);
  if (!parsed || parsed.protocol !== 'wss:' || !parsed.hostname || parsed.href.length > 512) return null;
  return parsed.href;
}

function validateClientUrl(url) {
  if (typeof url !== 'string' || CONTROL_CHARS_RE.test(url)) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  const parsed = URL.parse(trimmed);
  if (!parsed || parsed.href.length > 2048) return null;
  if (parsed.protocol === 'https:') {
    return parsed.hostname ? parsed.href : null;
  }
  if (parsed.protocol === 'file:') {
    return /\.html?$/i.test(parsed.pathname) ? parsed.href : null;
  }
  return null;
}

function sanitizeText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS_GLOBAL_RE, '').trim().slice(0, maxLen);
}

function sanitizeWorldPreset(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const name = sanitizeText(input.name, 40);
  if (!name) return null;

  const version = typeof input.version === 'string' && Object.hasOwn(EAGLER_VERSIONS, input.version)
    ? input.version
    : DEFAULT_VERSION;

  const gamemode = typeof input.gamemode === 'string' && VALID_GAMEMODES.has(input.gamemode)
    ? input.gamemode
    : 'survival';

  const difficulty = typeof input.difficulty === 'string' && VALID_DIFFICULTIES.has(input.difficulty)
    ? input.difficulty
    : 'normal';

  let renderDistance = 8;
  if (input.renderDistance !== undefined && input.renderDistance !== null && input.renderDistance !== '') {
    const parsedRender = Number(input.renderDistance);
    if (Number.isFinite(parsedRender)) {
      renderDistance = Math.round(Math.max(2, Math.min(16, parsedRender)));
    }
  }

  let maxPlayers = 8;
  if (input.maxPlayers !== undefined && input.maxPlayers !== null && input.maxPlayers !== '') {
    const parsedPlayers = Number(input.maxPlayers);
    if (Number.isFinite(parsedPlayers)) {
      maxPlayers = Math.round(Math.max(2, Math.min(20, parsedPlayers)));
    }
  }

  const pvp = typeof input.pvp === 'boolean' ? input.pvp : true;
  const allowCheats = input.allowCheats === true;
  const keepInventory = input.keepInventory === true;

  const worldType = typeof input.worldType === 'string' && VALID_WORLD_TYPES.has(input.worldType)
    ? input.worldType
    : 'default';

  const seed = sanitizeText(input.seed, 64);
  const motd = sanitizeText(input.motd, 80);

  const mods = [];
  if (Array.isArray(input.mods)) {
    const seenMods = new Set();
    for (const item of input.mods) {
      if (mods.length >= MAX_WORLD_MODS) break;
      if (typeof item !== 'string') continue;
      const trimmedMod = item.trim();
      if (!MOD_ID_RE.test(trimmedMod) || seenMods.has(trimmedMod)) continue;
      seenMods.add(trimmedMod);
      mods.push(trimmedMod);
    }
  }

  let relayUrl = '';
  if (typeof input.relayUrl === 'string' && input.relayUrl.trim()) {
    const validRelay = validateServerAddress(input.relayUrl);
    if (validRelay) relayUrl = validRelay;
  }

  let lastJoinCode = '';
  if (typeof input.lastJoinCode === 'string') {
    const trimmedCode = input.lastJoinCode.trim();
    if (JOIN_CODE_RE.test(trimmedCode)) {
      lastJoinCode = trimmedCode;
    }
  }

  return {
    name,
    version,
    gamemode,
    difficulty,
    renderDistance,
    maxPlayers,
    pvp,
    allowCheats,
    keepInventory,
    worldType,
    seed,
    motd,
    mods,
    relayUrl,
    lastJoinCode
  };
}

function buildWorldCommands(world) {
  if (!world || typeof world !== 'object' || Array.isArray(world)) return [];
  const difficulty = typeof world.difficulty === 'string' && VALID_DIFFICULTIES.has(world.difficulty)
    ? world.difficulty
    : 'normal';
  const gamemode = typeof world.gamemode === 'string' && VALID_GAMEMODES.has(world.gamemode)
    ? world.gamemode
    : 'survival';
  const commands = [
    `/difficulty ${difficulty}`,
    `/defaultgamemode ${gamemode}`
  ];
  if (world.keepInventory === true) {
    commands.push('/gamerule keepInventory true');
  }
  return commands;
}

function sanitizeServerEntry(raw, fallbackVersion = DEFAULT_VERSION) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const name = sanitizeText(raw.name, 48);
  const address = validateServerAddress(raw.address);
  if (!name || !address) return null;
  const version = typeof raw.version === 'string' && Object.hasOwn(EAGLER_VERSIONS, raw.version)
    ? raw.version
    : fallbackVersion;
  const notes = sanitizeText(raw.notes, 200);
  const favorite = raw.favorite === true;
  const addedAt = Number.isSafeInteger(raw.addedAt) && raw.addedAt > 0 ? raw.addedAt : Date.now();
  return { name, address, version, notes, favorite, addedAt };
}

function createEaglerProfiles({ dir, log = () => {} } = {}) {
  if (typeof dir !== 'string' || !dir.trim()) {
    throw new Error('createEaglerProfiles requires a non-empty dir path');
  }
  const filePath = path.join(dir, 'profiles.json');

  const state = {
    selectedVersion: DEFAULT_VERSION,
    customUrls: {},
    servers: [],
    worlds: [createDefaultWorld()]
  };

  function load() {
    let rawText;
    try {
      rawText = fs.readFileSync(filePath, 'utf8');
    } catch (err) {
      if (err && err.code !== 'ENOENT') {
        log(`eagler-profiles: failed to read ${filePath}: ${err.message}`);
      }
      return;
    }

    let parsed;
    try {
      parsed = safeJsonParse(rawText);
    } catch (err) {
      log(`eagler-profiles: corrupt JSON in ${filePath}: ${err.message}`);
      return;
    }
    if (!parsed) return;

    if (typeof parsed.selectedVersion === 'string' && Object.hasOwn(EAGLER_VERSIONS, parsed.selectedVersion)) {
      state.selectedVersion = parsed.selectedVersion;
    }

    if (parsed.customUrls && typeof parsed.customUrls === 'object' && !Array.isArray(parsed.customUrls)) {
      const urls = {};
      for (const versionId of Object.keys(EAGLER_VERSIONS)) {
        const clean = validateClientUrl(parsed.customUrls[versionId]);
        if (clean) urls[versionId] = clean;
      }
      state.customUrls = urls;
    }

    if (Array.isArray(parsed.servers)) {
      const servers = [];
      const seenIds = new Set();
      for (const item of parsed.servers) {
        if (servers.length >= MAX_SERVERS) break;
        if (typeof item?.id !== 'string' || !SAFE_ID_RE.test(item.id) || seenIds.has(item.id)) continue;
        const clean = sanitizeServerEntry(item, state.selectedVersion);
        if (!clean) continue;
        seenIds.add(item.id);
        servers.push({ id: item.id, ...clean });
      }
      state.servers = servers;
    }

    if (Array.isArray(parsed.worlds)) {
      const worlds = [];
      const seenIds = new Set();
      for (const item of parsed.worlds) {
        if (worlds.length >= MAX_WORLDS) break;
        if (typeof item?.id !== 'string' || !SAFE_ID_RE.test(item.id) || seenIds.has(item.id)) continue;
        const clean = sanitizeWorldPreset(item);
        if (!clean) continue;
        seenIds.add(item.id);
        worlds.push({ id: item.id, ...clean });
      }
      state.worlds = worlds;
    }
  }

  function save() {
    const payload = JSON.stringify({
      selectedVersion: state.selectedVersion,
      customUrls: state.customUrls,
      servers: state.servers,
      worlds: state.worlds
    }, null, 2);
    try {
      writeAtomic(filePath, payload);
    } catch (err) {
      log(`eagler-profiles: failed to save ${filePath}: ${err.message}`);
    }
  }

  function getState() {
    const base = EAGLER_VERSIONS[state.selectedVersion] || EAGLER_VERSIONS[DEFAULT_VERSION];
    const customUrl = state.customUrls[base.id] || '';
    const activeVersionInfo = {
      ...base,
      mirrors: [...base.mirrors],
      customUrl,
      effectiveUrl: customUrl || base.defaultUrl
    };
    return {
      selectedVersion: state.selectedVersion,
      versions: EAGLER_VERSIONS,
      activeVersionInfo,
      customUrls: { ...state.customUrls },
      servers: state.servers.map(s => ({ ...s })),
      worlds: state.worlds.map(w => ({ ...w, mods: Array.isArray(w.mods) ? [...w.mods] : [] }))
    };
  }

  function setVersion(versionId) {
    if (typeof versionId !== 'string' || !Object.hasOwn(EAGLER_VERSIONS, versionId)) {
      return getState();
    }
    state.selectedVersion = versionId;
    save();
    return getState();
  }

  function setVersionUrl(versionId, url) {
    if (typeof versionId !== 'string' || !Object.hasOwn(EAGLER_VERSIONS, versionId)) {
      return getState();
    }
    if (url === '' || url === null || url === undefined || (typeof url === 'string' && !url.trim())) {
      if (Object.hasOwn(state.customUrls, versionId)) {
        delete state.customUrls[versionId];
        save();
      }
      return getState();
    }
    const clean = validateClientUrl(url);
    if (!clean) {
      return getState();
    }
    state.customUrls[versionId] = clean;
    save();
    return getState();
  }

  function saveServer(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return { error: 'Invalid server payload' };
    }
    const name = sanitizeText(input.name, 48);
    if (!name) {
      return { error: 'Server name is required' };
    }
    const address = validateServerAddress(input.address);
    if (!address) {
      return { error: 'Invalid server address (must be wss:// or local LAN ws://)' };
    }
    const version = typeof input.version === 'string' && Object.hasOwn(EAGLER_VERSIONS, input.version)
      ? input.version
      : state.selectedVersion;
    const notes = sanitizeText(input.notes, 200);
    const favorite = input.favorite === true;

    const requestedId = typeof input.id === 'string' ? input.id.trim() : '';
    const existingIndex = requestedId ? state.servers.findIndex(s => s.id === requestedId) : -1;

    let server;
    if (existingIndex !== -1) {
      const existing = state.servers[existingIndex];
      server = {
        id: existing.id,
        name,
        address,
        version,
        notes,
        favorite,
        addedAt: existing.addedAt
      };
      state.servers[existingIndex] = server;
    } else {
      if (state.servers.length >= MAX_SERVERS) {
        return { error: `Maximum of ${MAX_SERVERS} saved servers reached` };
      }
      const id = requestedId && SAFE_ID_RE.test(requestedId) ? requestedId : crypto.randomUUID();
      server = {
        id,
        name,
        address,
        version,
        notes,
        favorite,
        addedAt: Date.now()
      };
      state.servers.push(server);
    }

    save();
    return { ok: true, server: { ...server }, state: getState() };
  }

  function removeServer(id) {
    if (typeof id !== 'string' || !id) return getState();
    const prevLen = state.servers.length;
    state.servers = state.servers.filter(s => s.id !== id);
    if (state.servers.length !== prevLen) {
      save();
    }
    return getState();
  }

  function saveWorld(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return { error: 'Invalid world preset payload' };
    }
    const preset = sanitizeWorldPreset(input);
    if (!preset) {
      return { error: 'Invalid world preset (name must be 1-40 characters)' };
    }

    const requestedId = typeof input.id === 'string' ? input.id.trim() : '';
    const existingIndex = requestedId ? state.worlds.findIndex(w => w.id === requestedId) : -1;

    let world;
    if (existingIndex !== -1) {
      world = { id: state.worlds[existingIndex].id, ...preset };
      state.worlds[existingIndex] = world;
    } else {
      if (state.worlds.length >= MAX_WORLDS) {
        return { error: `Maximum of ${MAX_WORLDS} world presets reached` };
      }
      const id = requestedId && SAFE_ID_RE.test(requestedId) ? requestedId : crypto.randomUUID();
      world = { id, ...preset };
      state.worlds.push(world);
    }

    save();
    return { ok: true, world: { ...world, mods: [...world.mods] }, state: getState() };
  }

  function removeWorld(id) {
    if (typeof id !== 'string' || !id) return getState();
    const prevLen = state.worlds.length;
    state.worlds = state.worlds.filter(w => w.id !== id);
    if (state.worlds.length !== prevLen) {
      save();
    }
    return getState();
  }

  load();

  return {
    getState,
    setVersion,
    setVersionUrl,
    saveServer,
    removeServer,
    saveWorld,
    removeWorld
  };
}

module.exports = {
  createEaglerProfiles,
  EAGLER_VERSIONS,
  validateServerAddress,
  sanitizeWorldPreset,
  buildWorldCommands
};
