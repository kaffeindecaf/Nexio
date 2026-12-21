'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const STORE_VERSION = 1;
const DEFAULT_FILENAME = 'gaming-friends.json';
const INVITE_PREFIX = 'NEXIO-FR1:';
const MAX_INVITE_LENGTH = 1024;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_FRIENDS = 200;
const MAX_REQUESTS = 100;

const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const JOIN_CODE_RE = /^[A-Za-z0-9_-]{3,24}$/;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;
const CONTROL_CHARS_GLOBAL_RE = /[\x00-\x1f\x7f]/g;
const PROTO_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function writeAtomic(file, data) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const temp = `${file}.${crypto.randomBytes(8).toString('hex')}.tmp`;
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

function sanitizeText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS_GLOBAL_RE, '').trim().slice(0, maxLen);
}

function normName(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validateUsername(value) {
  if (typeof value !== 'string') {
    return { ok: false, error: 'Username must be a string (3-16 letters, numbers, or underscores).' };
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a username (3-16 characters).' };
  }
  if (trimmed.length < 3 || trimmed.length > 16) {
    return { ok: false, error: 'Username must be between 3 and 16 characters.' };
  }
  if (!USERNAME_RE.test(trimmed)) {
    return { ok: false, error: 'Username can only contain letters, numbers, and underscores (_).' };
  }
  return { ok: true, username: trimmed };
}

function generateFriendCode() {
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i += 1) {
    out += FRIEND_CODE_ALPHABET[bytes[i] % FRIEND_CODE_ALPHABET.length];
    if (i === 3) out += '-';
  }
  return out;
}

function validateFriendCode(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value.trim().toUpperCase();
  return /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cleaned) ? cleaned : '';
}

function validateRelayUrl(url) {
  if (typeof url !== 'string' || CONTROL_CHARS_RE.test(url)) return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 512) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'wss:' && parsed.hostname) {
      return parsed.href.length <= 512 ? parsed.href : '';
    }
    if (parsed.protocol === 'ws:') {
      const h = parsed.hostname.toLowerCase();
      const isLocal = h === 'localhost' || h === '127.0.0.1' || h.startsWith('10.') || h.startsWith('192.168.');
      if (isLocal) {
        return parsed.href.length <= 512 ? parsed.href : '';
      }
      if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(h)) {
        return parsed.href.length <= 512 ? parsed.href : '';
      }
    }
  } catch {
    return '';
  }
  return '';
}

function validateJoinCode(code) {
  if (typeof code !== 'string') return '';
  const trimmed = code.trim();
  return JOIN_CODE_RE.test(trimmed) ? trimmed : '';
}

function sanitizeSafeId(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return SAFE_ID_RE.test(trimmed) ? trimmed : '';
}

function createJoinInvite(input = {}, now = Date.now) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Invalid invite payload.' };
  }
  const relayUrl = validateRelayUrl(input.relayUrl);
  const joinCode = validateJoinCode(input.joinCode);
  if (!relayUrl && !joinCode) {
    return { ok: false, error: 'Invite requires a valid relay URL (wss://) or join code.' };
  }

  let hostUsername = '';
  if (input.hostUsername) {
    const uv = validateUsername(input.hostUsername);
    if (uv.ok) hostUsername = uv.username;
  }

  const worldName = sanitizeText(input.worldName, 48);
  const version = sanitizeText(input.version, 16);
  const createdAt = Number.isSafeInteger(input.createdAt) && input.createdAt > 0 ? input.createdAt : now();

  const payload = {
    v: 1,
    ...(hostUsername ? { hostUsername } : {}),
    ...(worldName ? { worldName } : {}),
    ...(relayUrl ? { relayUrl } : {}),
    ...(joinCode ? { joinCode } : {}),
    ...(version ? { version } : {}),
    createdAt
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const invite = INVITE_PREFIX + encoded;
  if (invite.length > MAX_INVITE_LENGTH) {
    return { ok: false, error: 'Invite payload is too large.' };
  }
  return { ok: true, invite, payload };
}

function parseJoinInvite(rawInvite) {
  if (typeof rawInvite !== 'string') {
    return { ok: false, error: 'Invite code must be a string.' };
  }
  const trimmed = rawInvite.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please paste an invite code.' };
  }
  if (trimmed.length > MAX_INVITE_LENGTH) {
    return { ok: false, error: 'Invite code is too long.' };
  }
  if (!trimmed.startsWith(INVITE_PREFIX)) {
    return { ok: false, error: 'Invalid Nexio invite format (expected NEXIO-FR1:...).' };
  }

  const encoded = trimmed.slice(INVITE_PREFIX.length);
  if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) {
    return { ok: false, error: 'Invite code contains invalid characters.' };
  }

  let decoded;
  try {
    const text = Buffer.from(encoded, 'base64url').toString('utf8');
    decoded = safeJsonParse(text);
  } catch {
    return { ok: false, error: 'Could not decode invite code.' };
  }
  if (!decoded || decoded.v !== 1) {
    return { ok: false, error: 'Unsupported or malformed invite code.' };
  }

  const relayUrl = validateRelayUrl(decoded.relayUrl);
  const joinCode = validateJoinCode(decoded.joinCode);
  if (!relayUrl && !joinCode) {
    return { ok: false, error: 'Invite code is missing a valid relay URL or join code.' };
  }

  let hostUsername = '';
  if (decoded.hostUsername) {
    const uv = validateUsername(decoded.hostUsername);
    if (uv.ok) hostUsername = uv.username;
  }

  const invite = {
    v: 1,
    hostUsername,
    worldName: sanitizeText(decoded.worldName, 48),
    relayUrl,
    joinCode,
    version: sanitizeText(decoded.version, 16),
    createdAt: Number.isSafeInteger(decoded.createdAt) && decoded.createdAt > 0 ? decoded.createdAt : 0
  };
  return { ok: true, invite };
}

function presenceRank(entry) {
  if (entry.hosting) return 0;
  if (entry.status === 'playing') return 1;
  if (entry.online) return 2;
  return 3;
}

function createGamingFriends(options = {}) {
  const {
    storePath,
    userDataPath,
    dir,
    log = () => {},
    now = () => Date.now(),
    onChange = null
  } = options || {};

  let filePath = '';
  if (typeof storePath === 'string' && storePath.trim()) {
    filePath = storePath.trim();
  } else if (typeof userDataPath === 'string' && userDataPath.trim()) {
    filePath = path.join(userDataPath.trim(), DEFAULT_FILENAME);
  } else if (typeof dir === 'string' && dir.trim()) {
    filePath = path.join(dir.trim(), DEFAULT_FILENAME);
  } else {
    throw new Error('createGamingFriends requires storePath, userDataPath, or dir');
  }

  function createDefaultAccount() {
    const ts = now();
    return {
      accountId: crypto.randomUUID(),
      username: '',
      friendCode: generateFriendCode(),
      createdAt: ts,
      updatedAt: ts
    };
  }

  const state = {
    account: createDefaultAccount(),
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
    updatedAt: now()
  };

  // In-memory live LAN presence map keyed by lowercased username.
  const lanPresence = new Map();
  let lastPresenceSig = '';

  function sanitizeFriendRecord(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const uv = validateUsername(raw.username);
    if (!uv.ok) return null;
    return {
      username: uv.username,
      accountId: sanitizeSafeId(raw.accountId),
      friendCode: validateFriendCode(raw.friendCode),
      addedAt: Number.isSafeInteger(raw.addedAt) && raw.addedAt > 0 ? raw.addedAt : now(),
      lastSeenAt: Number.isSafeInteger(raw.lastSeenAt) && raw.lastSeenAt > 0 ? raw.lastSeenAt : 0,
      lastInvite: typeof raw.lastInvite === 'string' && raw.lastInvite.length <= MAX_INVITE_LENGTH ? raw.lastInvite.trim() : '',
      notes: sanitizeText(raw.notes, 160)
    };
  }

  function sanitizeIncomingRecord(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const uv = validateUsername(raw.fromUsername);
    if (!uv.ok) return null;
    const id = sanitizeSafeId(raw.id) || crypto.randomUUID();
    return {
      id,
      fromUsername: uv.username,
      fromAccountId: sanitizeSafeId(raw.fromAccountId),
      fromFriendCode: validateFriendCode(raw.fromFriendCode),
      fromPeerId: sanitizeSafeId(raw.fromPeerId),
      message: sanitizeText(raw.message, 120),
      createdAt: Number.isSafeInteger(raw.createdAt) && raw.createdAt > 0 ? raw.createdAt : now()
    };
  }

  function sanitizeOutgoingRecord(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const uv = validateUsername(raw.toUsername);
    if (!uv.ok) return null;
    const id = sanitizeSafeId(raw.id) || crypto.randomUUID();
    const deliveryStatus = raw.deliveryStatus === 'sent' || raw.deliveryStatus === 'queued'
      ? raw.deliveryStatus
      : 'pending';
    const createdAt = Number.isSafeInteger(raw.createdAt) && raw.createdAt > 0 ? raw.createdAt : now();
    return {
      id,
      toUsername: uv.username,
      toPeerId: sanitizeSafeId(raw.toPeerId),
      message: sanitizeText(raw.message, 120),
      deliveryStatus,
      createdAt,
      updatedAt: Number.isSafeInteger(raw.updatedAt) && raw.updatedAt > 0 ? raw.updatedAt : createdAt
    };
  }

  function load() {
    let rawText;
    try {
      rawText = fs.readFileSync(filePath, 'utf8');
    } catch (err) {
      if (err && err.code !== 'ENOENT') {
        log(`gaming-friends: failed to read ${filePath}: ${err.message}`);
      }
      return;
    }

    let parsed;
    try {
      parsed = safeJsonParse(rawText);
    } catch (err) {
      log(`gaming-friends: corrupt JSON in ${filePath}: ${err.message}`);
      return;
    }
    if (!parsed) return;

    if (parsed.account && typeof parsed.account === 'object' && !Array.isArray(parsed.account)) {
      const acc = parsed.account;
      const accountId = sanitizeSafeId(acc.accountId) || state.account.accountId;
      const friendCode = validateFriendCode(acc.friendCode) || state.account.friendCode;
      let username = '';
      if (typeof acc.username === 'string' && acc.username.trim()) {
        const uv = validateUsername(acc.username);
        if (uv.ok) username = uv.username;
      }
      const createdAt = Number.isSafeInteger(acc.createdAt) && acc.createdAt > 0 ? acc.createdAt : state.account.createdAt;
      const updatedAt = Number.isSafeInteger(acc.updatedAt) && acc.updatedAt > 0 ? acc.updatedAt : createdAt;
      state.account = { accountId, username, friendCode, createdAt, updatedAt };
    }

    if (Array.isArray(parsed.friends)) {
      const seen = new Set();
      const loaded = [];
      for (const item of parsed.friends) {
        if (loaded.length >= MAX_FRIENDS) break;
        const clean = sanitizeFriendRecord(item);
        if (!clean) continue;
        const key = normName(clean.username);
        if (seen.has(key)) continue;
        seen.add(key);
        loaded.push(clean);
      }
      state.friends = loaded;
    }

    if (Array.isArray(parsed.incomingRequests)) {
      const seen = new Set();
      const loaded = [];
      for (const item of parsed.incomingRequests) {
        if (loaded.length >= MAX_REQUESTS) break;
        const clean = sanitizeIncomingRecord(item);
        if (!clean) continue;
        const key = normName(clean.fromUsername);
        if (seen.has(key)) continue;
        seen.add(key);
        loaded.push(clean);
      }
      state.incomingRequests = loaded;
    }

    if (Array.isArray(parsed.outgoingRequests)) {
      const seen = new Set();
      const loaded = [];
      for (const item of parsed.outgoingRequests) {
        if (loaded.length >= MAX_REQUESTS) break;
        const clean = sanitizeOutgoingRecord(item);
        if (!clean) continue;
        const key = normName(clean.toUsername);
        if (seen.has(key)) continue;
        seen.add(key);
        loaded.push(clean);
      }
      state.outgoingRequests = loaded;
    }

    if (Number.isSafeInteger(parsed.updatedAt) && parsed.updatedAt > 0) {
      state.updatedAt = parsed.updatedAt;
    }
  }

  function save() {
    state.updatedAt = now();
    const payload = JSON.stringify({
      version: STORE_VERSION,
      account: state.account,
      friends: state.friends,
      incomingRequests: state.incomingRequests,
      outgoingRequests: state.outgoingRequests,
      updatedAt: state.updatedAt
    }, null, 2);
    try {
      writeAtomic(filePath, payload);
    } catch (err) {
      log(`gaming-friends: failed to save ${filePath}: ${err.message}`);
    }
  }

  function emitChange() {
    if (typeof onChange === 'function') {
      try {
        onChange(getState());
      } catch (err) {
        log(`gaming-friends: onChange error: ${err?.message || err}`);
      }
    }
  }

  function getAccount() {
    return {
      accountId: state.account.accountId,
      username: state.account.username,
      friendCode: state.account.friendCode,
      isConfigured: Boolean(state.account.username),
      createdAt: state.account.createdAt,
      updatedAt: state.account.updatedAt
    };
  }

  function hydrateFriend(record) {
    const key = normName(record.username);
    const live = lanPresence.get(key) || null;
    const online = Boolean(live);
    const hosting = Boolean(live && live.hosting);
    const status = live ? live.status : 'offline';
    const worldName = live ? live.worldName : '';
    const relayUrl = live ? live.relayUrl : '';
    const joinCode = live ? live.joinCode : '';
    const version = live ? live.version : '';
    const peerId = live ? live.peerId : '';
    const address = live ? live.address : '';
    const lastSeenAt = live && live.lastSeenAt > record.lastSeenAt ? live.lastSeenAt : record.lastSeenAt;
    const canJoin = Boolean(
      (hosting && (relayUrl || joinCode)) ||
      (online && peerId) ||
      record.lastInvite
    );
    return {
      username: record.username,
      accountId: record.accountId,
      friendCode: record.friendCode,
      addedAt: record.addedAt,
      lastSeenAt,
      lastInvite: record.lastInvite,
      notes: record.notes,
      online,
      hosting,
      status,
      worldName,
      relayUrl,
      joinCode,
      version,
      peerId,
      address,
      canJoin
    };
  }

  function listFriends() {
    return state.friends
      .map(hydrateFriend)
      .sort((a, b) => {
        const ra = presenceRank(a);
        const rb = presenceRank(b);
        if (ra !== rb) return ra - rb;
        return a.username.localeCompare(b.username, 'en', { sensitivity: 'base' });
      });
  }

  function getState() {
    const friends = listFriends();
    let onlineCount = 0;
    let hostingCount = 0;
    for (const f of friends) {
      if (f.online) onlineCount += 1;
      if (f.hosting) hostingCount += 1;
    }
    return {
      account: getAccount(),
      friends,
      incomingRequests: state.incomingRequests.map(r => ({ ...r })),
      outgoingRequests: state.outgoingRequests.map(r => ({ ...r })),
      counts: {
        friends: friends.length,
        online: onlineCount,
        hosting: hostingCount,
        incoming: state.incomingRequests.length,
        outgoing: state.outgoingRequests.length
      },
      updatedAt: state.updatedAt
    };
  }

  function setUsername(rawUsername) {
    const check = validateUsername(rawUsername);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    const ts = now();
    state.account.username = check.username;
    state.account.updatedAt = ts;
    save();
    emitChange();
    return { ok: true, account: getAccount(), state: getState() };
  }

  function findFriendIndex(username) {
    const target = normName(username);
    if (!target) return -1;
    return state.friends.findIndex(f => normName(f.username) === target);
  }

  function findIncomingIndex(idOrUsername) {
    if (typeof idOrUsername !== 'string' || !idOrUsername.trim()) return -1;
    const raw = idOrUsername.trim();
    const byId = state.incomingRequests.findIndex(r => r.id === raw);
    if (byId !== -1) return byId;
    const target = normName(raw);
    return state.incomingRequests.findIndex(r => normName(r.fromUsername) === target);
  }

  function findOutgoingIndex(idOrUsername) {
    if (typeof idOrUsername !== 'string' || !idOrUsername.trim()) return -1;
    const raw = idOrUsername.trim();
    const byId = state.outgoingRequests.findIndex(r => r.id === raw);
    if (byId !== -1) return byId;
    const target = normName(raw);
    return state.outgoingRequests.findIndex(r => normName(r.toUsername) === target);
  }

  function upsertFriend(username, meta = {}) {
    const idx = findFriendIndex(username);
    const ts = now();
    const accountId = sanitizeSafeId(meta.accountId);
    const friendCode = validateFriendCode(meta.friendCode);
    const lastInvite = typeof meta.lastInvite === 'string' && meta.lastInvite.length <= MAX_INVITE_LENGTH
      ? meta.lastInvite.trim()
      : '';
    const notes = typeof meta.notes === 'string' ? sanitizeText(meta.notes, 160) : undefined;

    if (idx !== -1) {
      const existing = state.friends[idx];
      if (accountId) existing.accountId = accountId;
      if (friendCode) existing.friendCode = friendCode;
      if (lastInvite) existing.lastInvite = lastInvite;
      if (notes !== undefined) existing.notes = notes;
      existing.lastSeenAt = Math.max(existing.lastSeenAt, ts);
      return existing;
    }

    if (state.friends.length >= MAX_FRIENDS) {
      return null;
    }
    const record = {
      username,
      accountId,
      friendCode,
      addedAt: ts,
      lastSeenAt: Number.isSafeInteger(meta.lastSeenAt) && meta.lastSeenAt > 0 ? meta.lastSeenAt : 0,
      lastInvite,
      notes: notes || ''
    };
    state.friends.push(record);
    return record;
  }

  function sendFriendRequest(targetUsername, meta = {}) {
    if (!state.account.username) {
      return { ok: false, error: 'Set your gaming username first before sending friend requests.' };
    }
    const check = validateUsername(targetUsername);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    const target = check.username;
    const targetKey = normName(target);
    if (targetKey === normName(state.account.username)) {
      return { ok: false, error: 'You cannot send a friend request to yourself.' };
    }
    if (findFriendIndex(target) !== -1) {
      return { ok: false, error: `${target} is already in your friends list.` };
    }

    // Mutual request: auto-accept incoming request from the same player.
    const incIdx = findIncomingIndex(target);
    if (incIdx !== -1) {
      const accepted = acceptFriendRequest(state.incomingRequests[incIdx].id);
      if (!accepted.ok) return accepted;
      return {
        ok: true,
        autoAccepted: true,
        friend: accepted.friend,
        request: accepted.request,
        state: accepted.state
      };
    }

    // Deduplicate existing outgoing request case-insensitively.
    const outIdx = findOutgoingIndex(target);
    const toPeerId = sanitizeSafeId(meta?.toPeerId || meta?.peerId);
    const message = sanitizeText(meta?.message, 120);
    const deliveryStatus = meta?.deliveryStatus === 'sent' || meta?.deliveryStatus === 'queued'
      ? meta.deliveryStatus
      : 'pending';

    if (outIdx !== -1) {
      const existing = state.outgoingRequests[outIdx];
      let changed = false;
      if (toPeerId && existing.toPeerId !== toPeerId) {
        existing.toPeerId = toPeerId;
        changed = true;
      }
      if (message && existing.message !== message) {
        existing.message = message;
        changed = true;
      }
      if (meta?.deliveryStatus && existing.deliveryStatus !== deliveryStatus) {
        existing.deliveryStatus = deliveryStatus;
        changed = true;
      }
      if (changed) {
        existing.updatedAt = now();
        save();
        emitChange();
      }
      return { ok: true, duplicate: true, request: { ...existing }, state: getState() };
    }

    if (state.outgoingRequests.length >= MAX_REQUESTS) {
      return { ok: false, error: `Maximum of ${MAX_REQUESTS} pending outgoing requests reached.` };
    }

    const ts = now();
    const request = {
      id: sanitizeSafeId(meta?.id) || crypto.randomUUID(),
      toUsername: target,
      toPeerId,
      message,
      deliveryStatus,
      createdAt: ts,
      updatedAt: ts
    };
    state.outgoingRequests.push(request);
    save();
    emitChange();
    return { ok: true, request: { ...request }, state: getState() };
  }

  function acceptFriendRequest(requestIdOrUsername) {
    const idx = findIncomingIndex(requestIdOrUsername);
    if (idx === -1) {
      return { ok: false, error: 'Friend request not found.' };
    }
    const [request] = state.incomingRequests.splice(idx, 1);
    const friendRecord = upsertFriend(request.fromUsername, {
      accountId: request.fromAccountId,
      friendCode: request.fromFriendCode,
      lastSeenAt: now()
    });
    if (!friendRecord) {
      state.incomingRequests.splice(idx, 0, request);
      return { ok: false, error: `Maximum of ${MAX_FRIENDS} friends reached.` };
    }
    // Remove any matching outgoing request too.
    const outIdx = findOutgoingIndex(request.fromUsername);
    if (outIdx !== -1) state.outgoingRequests.splice(outIdx, 1);

    save();
    emitChange();
    return {
      ok: true,
      request: { ...request },
      friend: hydrateFriend(friendRecord),
      state: getState()
    };
  }

  function declineFriendRequest(requestIdOrUsername) {
    const idx = findIncomingIndex(requestIdOrUsername);
    if (idx === -1) {
      return { ok: false, error: 'Friend request not found.' };
    }
    const [request] = state.incomingRequests.splice(idx, 1);
    save();
    emitChange();
    return { ok: true, request: { ...request }, state: getState() };
  }

  function cancelFriendRequest(requestIdOrUsername) {
    const idx = findOutgoingIndex(requestIdOrUsername);
    if (idx === -1) {
      return { ok: false, error: 'Outgoing friend request not found.' };
    }
    const [request] = state.outgoingRequests.splice(idx, 1);
    save();
    emitChange();
    return { ok: true, request: { ...request }, state: getState() };
  }

  function removeFriend(username) {
    const idx = findFriendIndex(username);
    if (idx === -1) {
      return { ok: false, error: 'Friend not found.' };
    }
    const [removed] = state.friends.splice(idx, 1);
    save();
    emitChange();
    return { ok: true, removed: { ...removed }, state: getState() };
  }

  function receiveFriendRequest(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, error: 'Invalid incoming friend request payload.' };
    }
    const check = validateUsername(payload.fromUsername || payload.username || payload.player);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    const fromUsername = check.username;
    if (state.account.username && normName(fromUsername) === normName(state.account.username)) {
      return { ok: false, error: 'Ignoring self friend request.' };
    }

    const fromAccountId = sanitizeSafeId(payload.fromAccountId || payload.accountId);
    const fromFriendCode = validateFriendCode(payload.fromFriendCode || payload.friendCode);
    const fromPeerId = sanitizeSafeId(payload.fromPeerId || payload.peerId);
    const message = sanitizeText(payload.message, 120);

    // If already friends, refresh metadata only.
    const existingFriendIdx = findFriendIndex(fromUsername);
    if (existingFriendIdx !== -1) {
      const friendRecord = state.friends[existingFriendIdx];
      let changed = false;
      if (fromAccountId && friendRecord.accountId !== fromAccountId) {
        friendRecord.accountId = fromAccountId;
        changed = true;
      }
      if (fromFriendCode && friendRecord.friendCode !== fromFriendCode) {
        friendRecord.friendCode = fromFriendCode;
        changed = true;
      }
      if (changed) {
        friendRecord.lastSeenAt = now();
        save();
        emitChange();
      }
      return { ok: true, alreadyFriends: true, friend: hydrateFriend(friendRecord), state: getState() };
    }

    // Mutual friend request -> auto-accept!
    const outIdx = findOutgoingIndex(fromUsername);
    if (outIdx !== -1) {
      state.outgoingRequests.splice(outIdx, 1);
      const friendRecord = upsertFriend(fromUsername, {
        accountId: fromAccountId,
        friendCode: fromFriendCode,
        lastSeenAt: now()
      });
      if (!friendRecord) {
        return { ok: false, error: `Maximum of ${MAX_FRIENDS} friends reached.` };
      }
      save();
      emitChange();
      return {
        ok: true,
        autoAccepted: true,
        friend: hydrateFriend(friendRecord),
        state: getState()
      };
    }

    // Deduplicate incoming request case-insensitively.
    const incIdx = findIncomingIndex(fromUsername);
    if (incIdx !== -1) {
      const existing = state.incomingRequests[incIdx];
      let changed = false;
      if (fromAccountId && existing.fromAccountId !== fromAccountId) {
        existing.fromAccountId = fromAccountId;
        changed = true;
      }
      if (fromFriendCode && existing.fromFriendCode !== fromFriendCode) {
        existing.fromFriendCode = fromFriendCode;
        changed = true;
      }
      if (fromPeerId && existing.fromPeerId !== fromPeerId) {
        existing.fromPeerId = fromPeerId;
        changed = true;
      }
      if (message && existing.message !== message) {
        existing.message = message;
        changed = true;
      }
      if (changed) {
        save();
        emitChange();
      }
      return { ok: true, duplicate: true, request: { ...existing }, state: getState() };
    }

    if (state.incomingRequests.length >= MAX_REQUESTS) {
      return { ok: false, error: `Maximum of ${MAX_REQUESTS} incoming friend requests reached.` };
    }

    const request = {
      id: sanitizeSafeId(payload.requestId || payload.id) || crypto.randomUUID(),
      fromUsername,
      fromAccountId,
      fromFriendCode,
      fromPeerId,
      message,
      createdAt: Number.isSafeInteger(payload.timestamp) && payload.timestamp > 0 ? payload.timestamp : now()
    };
    state.incomingRequests.push(request);
    save();
    emitChange();
    return { ok: true, request: { ...request }, state: getState() };
  }

  function receiveFriendResponse(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, error: 'Invalid friend response payload.' };
    }
    const accepted = payload.accepted === true;
    const fromRaw = payload.fromUsername || payload.username || payload.toUsername || payload.player;
    const reqId = sanitizeSafeId(payload.requestId || payload.id);

    let outIdx = reqId ? state.outgoingRequests.findIndex(r => r.id === reqId) : -1;
    if (outIdx === -1 && fromRaw) {
      outIdx = findOutgoingIndex(fromRaw);
    }

    if (outIdx === -1) {
      return { ok: false, error: 'Matching outgoing friend request not found.' };
    }

    const [request] = state.outgoingRequests.splice(outIdx, 1);

    if (!accepted) {
      save();
      emitChange();
      return { ok: true, accepted: false, request: { ...request }, state: getState() };
    }

    const resolvedName = request.toUsername;
    const friendRecord = upsertFriend(resolvedName, {
      accountId: payload.fromAccountId || payload.accountId,
      friendCode: payload.fromFriendCode || payload.friendCode,
      lastSeenAt: now()
    });
    if (!friendRecord) {
      state.outgoingRequests.splice(outIdx, 0, request);
      return { ok: false, error: `Maximum of ${MAX_FRIENDS} friends reached.` };
    }

    save();
    emitChange();
    return {
      ok: true,
      accepted: true,
      request: { ...request },
      friend: hydrateFriend(friendRecord),
      state: getState()
    };
  }

  function setFriendInvite(username, inviteString) {
    const idx = findFriendIndex(username);
    if (idx === -1) {
      return { ok: false, error: 'Friend not found.' };
    }
    if (inviteString === '' || inviteString === null || inviteString === undefined) {
      state.friends[idx].lastInvite = '';
      save();
      emitChange();
      return { ok: true, friend: hydrateFriend(state.friends[idx]), state: getState() };
    }
    const parsed = parseJoinInvite(inviteString);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    state.friends[idx].lastInvite = inviteString.trim();
    save();
    emitChange();
    return { ok: true, friend: hydrateFriend(state.friends[idx]), state: getState() };
  }

  function mergeLanPresence(peers) {
    const next = new Map();
    const list = Array.isArray(peers) ? peers : [];
    const ts = now();

    for (const peer of list) {
      if (!peer || typeof peer !== 'object') continue;
      const rawName = peer.username || peer.player || peer.name || '';
      const uv = validateUsername(rawName);
      if (!uv.ok) continue;
      const key = normName(uv.username);
      if (state.account.username && key === normName(state.account.username)) continue;

      const rawStatus = typeof peer.status === 'string' ? peer.status.toLowerCase() : '';
      const hosting = peer.hosting === true || rawStatus === 'hosting';
      const status = hosting
        ? 'hosting'
        : (rawStatus === 'playing' ? 'playing' : 'online');
      const relayUrl = validateRelayUrl(peer.relayUrl);
      const joinCode = validateJoinCode(peer.joinCode);
      const worldName = sanitizeText(peer.worldName, 48);
      const version = sanitizeText(peer.version, 16);
      const peerId = sanitizeSafeId(peer.peerId || peer.id);
      const address = sanitizeText(peer.address || peer.ip, 64);
      const lastSeenAt = Number.isSafeInteger(peer.lastSeen) && peer.lastSeen > 0
        ? peer.lastSeen
        : (Number.isSafeInteger(peer.lastSeenAt) && peer.lastSeenAt > 0 ? peer.lastSeenAt : ts);

      const prev = next.get(key);
      // If duplicate peer entries share a username, prefer the hosting one or most recently seen.
      if (prev && (prev.hosting && !hosting)) continue;
      if (prev && prev.hosting === hosting && prev.lastSeenAt > lastSeenAt) continue;

      next.set(key, {
        username: uv.username,
        status,
        hosting,
        worldName,
        relayUrl,
        joinCode,
        version,
        peerId,
        address,
        lastSeenAt
      });
    }

    // Check if friend-visible presence changed before replacing.
    const friendKeys = state.friends.map(f => normName(f.username));
    const sigParts = [];
    for (const k of friendKeys) {
      const p = next.get(k);
      if (!p) continue;
      sigParts.push(`${k}|${p.status}|${p.hosting ? 1 : 0}|${p.worldName}|${p.relayUrl}|${p.joinCode}|${p.peerId}|${p.version}`);
    }
    const nextSig = sigParts.sort().join(';');

    lanPresence.clear();
    for (const [k, v] of next.entries()) {
      lanPresence.set(k, v);
    }

    if (nextSig !== lastPresenceSig) {
      lastPresenceSig = nextSig;
      emitChange();
    }

    return listFriends();
  }

  load();

  return {
    getAccount,
    setUsername,
    getState,
    listFriends,
    sendFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    cancelFriendRequest,
    removeFriend,
    receiveFriendRequest,
    receiveFriendResponse,
    mergeLanPresence,
    setFriendInvite,
    createJoinInvite: (input) => createJoinInvite(input, now),
    parseJoinInvite
  };
}

module.exports = {
  createGamingFriends,
  validateUsername,
  createJoinInvite,
  parseJoinInvite,
  INVITE_PREFIX,
  USERNAME_RE
};
