'use strict';

const MODRINTH_API_BASE = 'https://api.modrinth.com/v2';
const USER_AGENT = 'Nexio-Browser/2.10 (https://github.com/kaffein)';
const FETCH_TIMEOUT_MS = 10_000;
const CACHE_TTL_MS = 60_000;
const CACHE_MAX_ENTRIES = 40;
const MAX_QUERY_LEN = 120;
const MIN_LIMIT = 1;
const MAX_LIMIT = 25;
const DEFAULT_LIMIT = 12;

const VERSION_RE = /^\d+\.\d+(?:\.\d+)?$/;
const SLUG_RE = /^[a-zA-Z0-9_-]{1,100}$/;
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/g;

function sanitizeText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS_RE, '').trim().slice(0, maxLen);
}

function sanitizeHttpsUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password) return '';
    return parsed.href;
  } catch {
    return '';
  }
}

function sanitizeCdnUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:') return '';
    if (parsed.hostname.toLowerCase() !== 'cdn.modrinth.com') return '';
    if (parsed.username || parsed.password) return '';
    return parsed.href;
  } catch {
    return '';
  }
}

function sanitizeFileName(value, fallbackSlug) {
  const cleaned = sanitizeText(value, 180).replace(/[/\\]+/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return `${fallbackSlug}.jar`;
  }
  return cleaned;
}

function normalizeModrinthVersion(version) {
  if (typeof version !== 'string') return [];
  const trimmed = version.trim();
  if (!trimmed || trimmed.toLowerCase() === 'custom') return [];
  if (trimmed === '1.8.8' || trimmed === '1.8.9') return ['1.8.8', '1.8.9'];
  if (trimmed === '1.12.2') return ['1.12.2'];
  if (trimmed === '1.21') return ['1.21', '1.21.1', '1.21.4'];
  if (trimmed === '1.5.2') return ['1.5.2'];
  if (VERSION_RE.test(trimmed)) return [trimmed];
  return [];
}

function formatDownloads(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num < 0) return '0';
  if (num >= 1_000_000_000) {
    return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  }
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (num >= 1_000) {
    return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(Math.round(num));
}

function clampLimit(limit) {
  const n = Number(limit);
  if (!Number.isFinite(n)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(MIN_LIMIT, Math.floor(n)));
}

function normalizeHit(hit, versionQuery) {
  if (!hit || typeof hit !== 'object') return null;
  const id = sanitizeText(hit.project_id, 100);
  const slug = sanitizeText(hit.slug, 100);
  if (!id && !slug) return null;

  const downloads = Number.isFinite(Number(hit.downloads)) && Number(hit.downloads) >= 0
    ? Math.floor(Number(hit.downloads))
    : 0;

  const rawCategories = Array.isArray(hit.categories) ? hit.categories : [];
  const categories = [];
  for (const cat of rawCategories) {
    const clean = sanitizeText(cat, 48);
    if (clean && !categories.includes(clean)) {
      categories.push(clean);
      if (categories.length >= 4) break;
    }
  }

  return {
    id,
    slug,
    title: sanitizeText(hit.title, 200) || slug || id,
    description: sanitizeText(hit.description, 500),
    author: sanitizeText(hit.author, 100),
    iconUrl: sanitizeHttpsUrl(hit.icon_url),
    downloads,
    downloadsText: formatDownloads(downloads),
    categories,
    url: slug ? `https://modrinth.com/mod/${encodeURIComponent(slug)}` : '',
    versionQuery
  };
}

function cloneSearchResult(result) {
  return {
    ...result,
    mods: result.mods.map(mod => ({
      ...mod,
      categories: [...mod.categories]
    }))
  };
}

function createModrinthClient({
  fetchFn = globalThis.fetch,
  canFetch = () => true,
  log = () => {},
  now = () => Date.now()
} = {}) {
  const cache = new Map();

  async function fetchJson(url) {
    if (typeof fetchFn !== 'function') {
      throw new Error('Fetch implementation is not available.');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    if (typeof timer.unref === 'function') timer.unref();

    try {
      const response = await fetchFn(url, {
        method: 'GET',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json'
        },
        signal: controller.signal
      });
      if (!response) {
        return { status: 0, ok: false, data: null };
      }
      const status = Number(response.status) || 0;
      if (!response.ok) {
        return { status, ok: false, data: null };
      }
      const data = await response.json();
      return { status, ok: true, data };
    } finally {
      clearTimeout(timer);
    }
  }

  function readCache(key) {
    const entry = cache.get(key);
    if (!entry) return null;
    if (now() - entry.cachedAt >= CACHE_TTL_MS) {
      cache.delete(key);
      return null;
    }
    return cloneSearchResult(entry.value);
  }

  function writeCache(key, value) {
    if (cache.has(key)) {
      cache.delete(key);
    } else if (cache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }
    cache.set(key, { cachedAt: now(), value: cloneSearchResult(value) });
  }

  async function search({ query = '', version = '1.12.2', limit = DEFAULT_LIMIT } = {}) {
    if (!canFetch()) {
      return {
        ok: false,
        mods: [],
        warning: 'Modrinth search is paused while proxy is blocked.'
      };
    }

    const cleanQuery = sanitizeText(query, MAX_QUERY_LEN);
    const versionStr = typeof version === 'string' ? version.trim() : '';
    const clampedLimit = clampLimit(limit);
    const cacheKey = `${cleanQuery}\0${versionStr}\0${clampedLimit}`;

    const cached = readCache(cacheKey);
    if (cached) return cached;

    const facets = [['project_type:mod']];
    const versionFilter = normalizeModrinthVersion(versionStr);
    if (versionFilter.length > 0) {
      facets.push(versionFilter.map(v => `versions:${v}`));
    }

    const url = new URL(`${MODRINTH_API_BASE}/search`);
    url.searchParams.set('query', cleanQuery);
    url.searchParams.set('facets', JSON.stringify(facets));
    url.searchParams.set('limit', String(clampedLimit));
    url.searchParams.set('index', 'downloads');

    try {
      const res = await fetchJson(url.href);
      if (res.status === 429) {
        return {
          ok: false,
          mods: [],
          warning: 'Modrinth rate-limited requests. Try again shortly.'
        };
      }
      if (!res.ok || !res.data || typeof res.data !== 'object') {
        log('modrinth search failed', { status: res.status });
        return {
          ok: false,
          mods: [],
          warning: 'Could not reach Modrinth.'
        };
      }

      const rawHits = Array.isArray(res.data.hits) ? res.data.hits : [];
      const mods = [];
      for (const hit of rawHits) {
        const normalized = normalizeHit(hit, versionStr);
        if (normalized) mods.push(normalized);
      }

      const totalHits = Number.isFinite(Number(res.data.total_hits)) && Number(res.data.total_hits) >= 0
        ? Math.floor(Number(res.data.total_hits))
        : mods.length;

      const result = {
        ok: true,
        mods,
        totalHits,
        version: versionStr,
        fetchedAt: now()
      };
      writeCache(cacheKey, result);
      return result;
    } catch (err) {
      log('modrinth search error', err && err.message ? err.message : String(err));
      return {
        ok: false,
        mods: [],
        warning: 'Could not reach Modrinth.'
      };
    }
  }

  async function getDownloadUrl(slug, version) {
    if (!canFetch()) {
      return {
        ok: false,
        error: 'Modrinth download is paused while proxy is blocked.'
      };
    }

    const cleanSlug = typeof slug === 'string' ? slug.trim() : '';
    if (!SLUG_RE.test(cleanSlug)) {
      return { ok: false, error: 'Invalid Modrinth project slug.' };
    }

    const baseUrl = `${MODRINTH_API_BASE}/project/${encodeURIComponent(cleanSlug)}/version`;
    const versionFilter = normalizeModrinthVersion(version);

    try {
      let res;
      if (versionFilter.length > 0) {
        const filteredUrl = new URL(baseUrl);
        filteredUrl.searchParams.set('game_versions', JSON.stringify(versionFilter));
        res = await fetchJson(filteredUrl.href);
        if (res.status === 429) {
          return { ok: false, error: 'Modrinth rate-limited requests. Try again shortly.' };
        }
        if (!res.ok) {
          log('modrinth version lookup failed', { slug: cleanSlug, status: res.status });
          return { ok: false, error: 'Modrinth version lookup failed.' };
        }
        if (!Array.isArray(res.data) || res.data.length === 0) {
          if (version === '1.8.8') return { ok: false, error: 'No matching 1.8.x build on Modrinth.' };
          res = await fetchJson(baseUrl);
        }
      } else {
        res = await fetchJson(baseUrl);
      }

      if (res.status === 429) {
        return { ok: false, error: 'Modrinth rate-limited requests. Try again shortly.' };
      }
      if (!res.ok || !Array.isArray(res.data)) {
        log('modrinth version lookup failed', { slug: cleanSlug, status: res.status });
        return { ok: false, error: 'Modrinth version lookup failed.' };
      }

      if (res.data.length === 0) {
        return { ok: false, error: 'No downloadable versions found on Modrinth.' };
      }

      for (const ver of res.data) {
        if (!ver || typeof ver !== 'object' || !Array.isArray(ver.files)) continue;
        const files = ver.files.filter(f => f && typeof f === 'object');
        const ordered = [
          ...files.filter(f => f.primary === true),
          ...files.filter(f => f.primary !== true)
        ];

        for (const file of ordered) {
          const downloadUrl = sanitizeCdnUrl(file.url);
          if (!downloadUrl) continue;

          const gameVersions = Array.isArray(ver.game_versions)
            ? ver.game_versions
              .map(v => sanitizeText(v, 32))
              .filter(Boolean)
              .slice(0, 20)
            : [];
          const loaders = Array.isArray(ver.loaders)
            ? ver.loaders
              .map(l => sanitizeText(l, 32))
              .filter(Boolean)
              .slice(0, 10)
            : [];

          return {
            ok: true,
            fileName: sanitizeFileName(file.filename, cleanSlug),
            downloadUrl,
            versionNumber: sanitizeText(ver.version_number, 64),
            gameVersions,
            loaders
          };
        }
      }

      return { ok: false, error: 'No valid Modrinth CDN download URL found.' };
    } catch (err) {
      log('modrinth download url error', err && err.message ? err.message : String(err));
      return { ok: false, error: 'Could not reach Modrinth.' };
    }
  }

  return { search, getDownloadUrl };
}

module.exports = {
  createModrinthClient,
  normalizeModrinthVersion,
  formatDownloads
};
