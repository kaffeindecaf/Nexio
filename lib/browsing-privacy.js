'use strict';

const BASIC_UA_HINTS = new Set(['sec-ch-ua', 'sec-ch-ua-mobile', 'sec-ch-ua-platform']);

function isDetailedUAHint(name) {
  const key = name.toLowerCase();
  return key.startsWith('sec-ch-ua-') && !BASIC_UA_HINTS.has(key);
}

function trimReferrer(referrer, destination, sameOriginOnly = false) {
  let source, target;
  try {
    source = new URL(referrer);
    target = new URL(destination);
  } catch {
    return '';
  }
  if (source.protocol !== 'http:' && source.protocol !== 'https:') return '';
  if (source.protocol === 'https:' && ['http:', 'ws:'].includes(target.protocol)) return '';
  return source.origin === target.origin ? referrer : sameOriginOnly ? '' : source.origin + '/';
}

module.exports = { trimReferrer, isDetailedUAHint };
