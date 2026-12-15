'use strict';

// URL scheme allowlists for webview attachment, tab navigation, and external launches.

const MAX_URL_LENGTH = 32768;
const MAX_EXTERNAL_URL_LENGTH = 4096;

function isAllowedWebviewUrl(raw, { allowExtension = false } = {}) {
  if (raw === undefined || raw === null || raw === '') return true;
  if (typeof raw !== 'string' || raw.length > MAX_URL_LENGTH) return false;
  if (/[\x00-\x1f\x7f]/.test(raw)) return false;
  if (raw === 'about:blank') return true;
  if (/^view-source:/i.test(raw)) {
    const inner = raw.slice('view-source:'.length);
    const parsed = URL.parse(inner);
    return !!parsed && (parsed.protocol === 'http:' || parsed.protocol === 'https:');
  }
  const parsed = URL.parse(raw);
  if (!parsed) return false;
  if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'file:') {
    return true;
  }
  if (allowExtension && parsed.protocol === 'chrome-extension:') {
    return true;
  }
  return false;
}

function isAllowedTabUrl(raw) {
  if (typeof raw !== 'string' || !raw || raw.length > MAX_URL_LENGTH) return false;
  if (/[\x00-\x1f\x7f]/.test(raw)) return false;
  if (/^emi:\/\//i.test(raw)) return true;
  return isAllowedWebviewUrl(raw, { allowExtension: false });
}

function isAllowedExternalUrl(raw) {
  if (typeof raw !== 'string' || !raw || raw.length > MAX_EXTERNAL_URL_LENGTH) return false;
  if (/[\x00-\x1f\x7f]/.test(raw)) return false;
  const parsed = URL.parse(raw);
  return !!parsed && parsed.protocol === 'mailto:';
}

module.exports = { isAllowedWebviewUrl, isAllowedTabUrl, isAllowedExternalUrl };
