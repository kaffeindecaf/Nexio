'use strict';

// Per-session in-memory TLS certificate exception store.
// Exceptions are never persisted to disk and are disallowed in private, Tor,
// and Google sessions.

const MAX_EXCEPTIONS = 200;

function normalizeHost(host) {
  if (typeof host !== 'string') return '';
  const cleaned = host.trim().toLowerCase().replace(/\.+$/, '');
  if (!cleaned || cleaned.length > 255 || /[\s/\\@:?#]/.test(cleaned)) return '';
  return cleaned;
}

function hostFromHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length > 32768) return '';
  const parsed = URL.parse(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'wss:')) return '';
  return normalizeHost(parsed.hostname);
}

function canBypassCertificate({ privateSession = false, google = false, tor = false } = {}) {
  return !privateSession && !google && !tor;
}

function createCertExceptions() {
  const entries = new Map(); // host -> { fingerprint, error }

  function allow(urlOrHost, fingerprint, error) {
    const host = /^https?:|^wss?:/i.test(String(urlOrHost || ''))
      ? hostFromHttpsUrl(urlOrHost)
      : normalizeHost(urlOrHost);
    if (!host || typeof fingerprint !== 'string' || !fingerprint.trim() || fingerprint.length > 256) {
      return false;
    }
    const err = typeof error === 'string' ? error.slice(0, 120) : '';
    entries.delete(host);
    entries.set(host, { fingerprint: fingerprint.trim(), error: err });
    if (entries.size > MAX_EXCEPTIONS) {
      entries.delete(entries.keys().next().value);
    }
    return true;
  }

  function isAllowed(url, fingerprint, error) {
    const host = hostFromHttpsUrl(url);
    if (!host || typeof fingerprint !== 'string') return false;
    const saved = entries.get(host);
    if (!saved) return false;
    if (saved.fingerprint !== fingerprint.trim()) return false;
    if (saved.error && typeof error === 'string' && saved.error !== error) return false;
    return true;
  }

  function clear() {
    entries.clear();
  }

  return { allow, isAllowed, clear, size: () => entries.size };
}

module.exports = { createCertExceptions, canBypassCertificate, normalizeHost, hostFromHttpsUrl };
