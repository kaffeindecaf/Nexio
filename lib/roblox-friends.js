'use strict';

const PRESENCE_TYPES = Object.freeze({
  0: 'offline',
  1: 'online',
  2: 'ingame',
  3: 'studio'
});

const STATUS_PRIORITY = Object.freeze({
  ingame: 0,
  studio: 1,
  online: 2,
  offline: 3
});

const CACHE_TTL_MS = 15_000;
const RATE_LIMIT_BACKOFF_MS = 60_000;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_FRIENDS = 200;
const PRESENCE_BATCH_SIZE = 50;
const AVATAR_BATCH_SIZE = 50;

const WARN_PAUSED = 'Roblox friends check is paused while proxy/Tor is active.';
const WARN_RATE_LIMITED = 'Roblox rate-limited requests. Trying again shortly.';
const WARN_NETWORK = 'Could not reach Roblox. Check your network connection.';

function parsePositiveId(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^[1-9]\d*$/.test(trimmed)) return null;
    const num = Number(trimmed);
    return Number.isSafeInteger(num) && num > 0 && String(num) === trimmed ? num : null;
  }
  return null;
}

function cleanText(value, maxLen = 100) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, maxLen);
}

function safeHttpsUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function robloxJoinUrl(placeId, _gameId) {
  const validId = parsePositiveId(placeId);
  if (validId === null) return null;
  return `https://www.roblox.com/games/${validId}`;
}

function sortFriends(list) {
  if (!Array.isArray(list)) return [];
  return list.slice().sort((a, b) => {
    const pa = STATUS_PRIORITY[a?.status] ?? STATUS_PRIORITY.offline;
    const pb = STATUS_PRIORITY[b?.status] ?? STATUS_PRIORITY.offline;
    if (pa !== pb) return pa - pb;
    const nameA = String(a?.displayName || a?.name || '');
    const nameB = String(b?.displayName || b?.name || '');
    return nameA.localeCompare(nameB, 'en', { sensitivity: 'base' });
  });
}

function createRobloxFriends(options = {}) {
  const {
    fetchFn,
    canFetch = () => true,
    log = () => {},
    now = () => Date.now()
  } = options || {};

  let cachedResult = null;
  let cachedAt = 0;
  let rateLimitedUntil = 0;

  async function fetchWithTimeout(url, init = {}) {
    if (typeof fetchFn !== 'function') {
      throw new Error('fetchFn is not available');
    }
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error('timeout'));
    }, REQUEST_TIMEOUT_MS);
    timer.unref?.();
    try {
      return await fetchFn(url, {
        ...init,
        credentials: 'include',
        signal: controller.signal
      });
    } catch (error) {
      if (timedOut) throw new Error('Request timed out');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  function makeRateLimitResponse(timestamp) {
    if (cachedResult) {
      return { ...cachedResult, warning: WARN_RATE_LIMITED };
    }
    return {
      signedIn: false,
      user: null,
      friends: [],
      warning: WARN_RATE_LIMITED,
      fetchedAt: timestamp
    };
  }

  function recordRateLimit(timestamp) {
    rateLimitedUntil = timestamp + RATE_LIMIT_BACKOFF_MS;
    return makeRateLimitResponse(timestamp);
  }

  async function getFriends({ force = false } = {}) {
    const startedAt = now();

    let allowed = false;
    try {
      allowed = Boolean(canFetch());
    } catch {
      allowed = false;
    }
    if (!allowed) {
      return {
        signedIn: false,
        user: null,
        friends: [],
        warning: WARN_PAUSED,
        fetchedAt: startedAt
      };
    }

    if (!force && startedAt < rateLimitedUntil) {
      return makeRateLimitResponse(startedAt);
    }

    if (!force && cachedResult && startedAt - cachedAt < CACHE_TTL_MS) {
      return cachedResult;
    }

    try {
      // Step 1: Check authenticated user
      const authRes = await fetchWithTimeout('https://users.roblox.com/v1/users/authenticated', {
        method: 'GET',
        headers: { Accept: 'application/json' }
      });

      if (authRes.status === 401 || authRes.status === 403) {
        const signedOut = {
          signedIn: false,
          user: null,
          friends: [],
          fetchedAt: now()
        };
        cachedResult = signedOut;
        cachedAt = signedOut.fetchedAt;
        return signedOut;
      }

      if (authRes.status === 429) {
        return recordRateLimit(now());
      }

      if (!authRes.ok) {
        throw new Error(`Authenticated user request failed (${authRes.status})`);
      }

      const authData = await authRes.json();
      const userId = parsePositiveId(authData?.id);
      const userName = cleanText(authData?.name, 80);
      if (userId === null || !userName) {
        throw new Error('Invalid authenticated user payload');
      }
      const user = {
        id: userId,
        name: userName,
        displayName: cleanText(authData?.displayName, 80) || userName
      };

      // Step 2: Fetch friends list (up to 200)
      const friendsRes = await fetchWithTimeout(`https://friends.roblox.com/v1/users/${user.id}/friends`, {
        method: 'GET',
        headers: { Accept: 'application/json' }
      });

      if (friendsRes.status === 401 || friendsRes.status === 403) {
        const signedOut = {
          signedIn: false,
          user: null,
          friends: [],
          fetchedAt: now()
        };
        cachedResult = signedOut;
        cachedAt = signedOut.fetchedAt;
        return signedOut;
      }

      if (friendsRes.status === 429) {
        return recordRateLimit(now());
      }

      if (!friendsRes.ok) {
        throw new Error(`Friends list request failed (${friendsRes.status})`);
      }

      const friendsPayload = await friendsRes.json();
      const rawFriends = Array.isArray(friendsPayload?.data) ? friendsPayload.data : [];
      const seenIds = new Set();
      const baseFriends = [];
      for (const entry of rawFriends) {
        if (baseFriends.length >= MAX_FRIENDS) break;
        const id = parsePositiveId(entry?.id);
        const name = cleanText(entry?.name, 80);
        if (id === null || !name || seenIds.has(id)) continue;
        seenIds.add(id);
        baseFriends.push({
          id,
          name,
          displayName: cleanText(entry?.displayName, 80) || name
        });
      }

      // Step 3: Batch presence lookup in chunks of 50
      const presenceById = new Map();
      for (let i = 0; i < baseFriends.length; i += PRESENCE_BATCH_SIZE) {
        const chunk = baseFriends.slice(i, i + PRESENCE_BATCH_SIZE);
        const userIds = chunk.map(f => f.id);
        const presRes = await fetchWithTimeout('https://presence.roblox.com/v1/presence/users', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ userIds })
        });

        if (presRes.status === 429) {
          return recordRateLimit(now());
        }

        if (!presRes.ok) {
          throw new Error(`Presence request failed (${presRes.status})`);
        }

        const presPayload = await presRes.json();
        const entries = Array.isArray(presPayload?.userPresences) ? presPayload.userPresences : [];
        for (const p of entries) {
          const id = parsePositiveId(p?.userId);
          if (id === null) continue;
          const rawType = Number(p?.userPresenceType);
          const presenceType = Object.prototype.hasOwnProperty.call(PRESENCE_TYPES, rawType) ? rawType : 0;
          presenceById.set(id, {
            presenceType,
            lastLocation: cleanText(p?.lastLocation, 120) || null,
            placeId: parsePositiveId(p?.placeId),
            rootPlaceId: parsePositiveId(p?.rootPlaceId),
            gameId: typeof p?.gameId === 'string' && p.gameId.trim() ? cleanText(p.gameId, 120) : null
          });
        }
      }

      // Build preliminary friend objects (without avatars yet)
      const preliminary = baseFriends.map(f => {
        const p = presenceById.get(f.id);
        const presenceType = p ? p.presenceType : 0;
        const status = PRESENCE_TYPES[presenceType] || 'offline';
        const resolvedPlaceId = p ? (p.placeId ?? p.rootPlaceId ?? null) : null;
        const gameName = (status === 'ingame' || status === 'studio') ? (p?.lastLocation || null) : null;
        return {
          id: f.id,
          name: f.name,
          displayName: f.displayName,
          avatar: null,
          presenceType,
          status,
          gameName,
          placeId: resolvedPlaceId,
          joinUrl: robloxJoinUrl(resolvedPlaceId, p?.gameId)
        };
      });

      const sorted = sortFriends(preliminary);

      // Step 4: Best-effort avatar headshots for online/ingame/studio friends (up to 50)
      const activeIds = sorted
        .filter(f => f.status !== 'offline')
        .slice(0, AVATAR_BATCH_SIZE)
        .map(f => f.id);

      if (activeIds.length > 0) {
        try {
          const thumbUrl = `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${activeIds.join(',')}&size=100x100&format=Png&isCircular=true`;
          const thumbRes = await fetchWithTimeout(thumbUrl, {
            method: 'GET',
            headers: { Accept: 'application/json' }
          });
          if (thumbRes.ok) {
            const thumbPayload = await thumbRes.json();
            const items = Array.isArray(thumbPayload?.data) ? thumbPayload.data : [];
            const avatarById = new Map();
            for (const item of items) {
              const id = parsePositiveId(item?.targetId);
              const url = safeHttpsUrl(item?.imageUrl);
              if (id !== null && url) avatarById.set(id, url);
            }
            for (const friend of sorted) {
              if (avatarById.has(friend.id)) {
                friend.avatar = avatarById.get(friend.id);
              }
            }
          }
        } catch (err) {
          log('roblox-friends: avatar fetch failed', err?.message || err);
        }
      }

      const counts = { ingame: 0, online: 0, studio: 0, total: sorted.length };
      for (const friend of sorted) {
        if (friend.status === 'ingame') counts.ingame += 1;
        else if (friend.status === 'online') counts.online += 1;
        else if (friend.status === 'studio') counts.studio += 1;
      }

      const fetchedAt = now();
      const result = {
        signedIn: true,
        user,
        friends: sorted,
        counts,
        fetchedAt,
        warning: null
      };

      cachedResult = result;
      cachedAt = fetchedAt;
      return result;
    } catch (err) {
      log('roblox-friends: fetch failed', err?.message || err);
      return {
        signedIn: false,
        user: null,
        friends: [],
        warning: WARN_NETWORK,
        fetchedAt: now()
      };
    }
  }

  return { getFriends };
}

module.exports = {
  createRobloxFriends,
  PRESENCE_TYPES,
  robloxJoinUrl,
  sortFriends
};
