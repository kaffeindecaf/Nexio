'use strict';

const limit = (value, min, max, fallback = min) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const key = value => typeof value === 'string' && /^[a-z0-9-]{1,50}$/.test(value);
const colors = new Set(['grey', 'blue', 'green', 'yellow', 'red', 'pink', 'purple', 'cyan', 'orange']);

function sessionURL(value) {
  if (typeof value !== 'string' || value.length > 8192) return '';
  const parsed = URL.parse(value);
  return parsed && ['http:', 'https:', 'file:', 'emi:'].includes(parsed.protocol) &&
    !parsed.username && !parsed.password ? parsed.href : '';
}

function sessionHistory(entries, index, url) {
  if (!Array.isArray(entries) || !Number.isInteger(index) || sessionURL(entries[index]?.url) !== url) return null;
  const start = Math.max(0, index - 100);
  const valid = [];
  let stateBudget = 256 * 1024;
  const activeState = entries[index].pageState;
  const keepActiveState = typeof activeState === 'string' && activeState.length <= stateBudget;
  if (keepActiveState) stateBudget -= activeState.length;
  let activeIndex = 0;
  for (let i = start; i <= index + 100 && i < entries.length; i++) {
    const entry = entries[i];
    const address = sessionURL(entry?.url);
    if (!address || address.startsWith('emi:')) continue;
    if (i === index) activeIndex = valid.length;
    const clean = { url: address, title: typeof entry.title === 'string' ? entry.title.slice(0, 400) : '' };
    if (i === index) {
      if (keepActiveState) clean.pageState = activeState;
    } else if (typeof entry.pageState === 'string' && entry.pageState.length <= stateBudget) {
      clean.pageState = entry.pageState;
      stateBudget -= entry.pageState.length;
    }
    valid.push(clean);
  }
  return valid.length ? { entries: valid, index: activeIndex } : null;
}

function viewport(raw, preset = false) {
  if (!raw || typeof raw !== 'object') return null;
  return preset
    ? { key: String(raw.key || '').slice(0, 30), w: limit(raw.w, 1, 2560), h: limit(raw.h, 1, 2560),
        label: String(raw.label || '').slice(0, 70), flip: raw.flip === true }
    : { width: limit(raw.width, 240, 2560), height: limit(raw.height, 240, 2560) };
}

function readWindowSession(raw, historyFor) {
  if (raw?.version !== 1 || !Array.isArray(raw.tabs)) return null;
  const groups = new Map(), tabs = new Map();
  for (const group of Array.isArray(raw.groups) ? raw.groups.slice(0, 1000) : []) {
    if (!Number.isSafeInteger(group?.id) || group.id < 1 || groups.has(group.id)) continue;
    groups.set(group.id, { id: group.id, name: typeof group.name === 'string' ? group.name.slice(0, 40) : '',
      color: colors.has(group.color) ? group.color : 'grey', collapsed: group.collapsed === true });
  }
  for (const item of raw.tabs.slice(0, 1000)) {
    const url = sessionURL(item?.url);
    if (!url || !key(item.id) || tabs.has(item.id)) continue;
    const history = historyFor ? historyFor(item, url) : sessionHistory(item.history?.entries, item.history?.index, url);
    const favicon = sessionURL(item.favicon);
    const source = sessionURL(item.srcUrl);
    tabs.set(item.id, {
      id: item.id, url, title: typeof item.title === 'string' ? item.title.slice(0, 400) : '',
      favicon: /^https?:/.test(favicon) ? favicon : '',
      pinned: item.pinned === true, muted: item.muted === true, sleeping: item.sleeping === true,
      zoom: limit(item.zoom, .25, 5, 1), group: groups.has(item.group) ? item.group : null,
      viewportPreview: viewport(item.viewportPreview), devVp: viewport(item.devVp, true),
      devUA: typeof item.devUA === 'string' && !/[\r\n]/.test(item.devUA) ? item.devUA.slice(0, 512) : '',
      srcUrl: /^https?:/.test(source) ? source : '',
      subsection: typeof item.subsection === 'string' && /^[a-z-]+$/.test(item.subsection) ? item.subsection.slice(0, 40) : '',
      history
    });
  }
  const active = tabs.has(raw.active) ? raw.active : tabs.keys().next().value;
  if (!active) return null;
  const cells = new Map();
  for (const cell of Array.isArray(raw.canvas?.cards) ? raw.canvas.cards.slice(0, 1000) : []) {
    if (!tabs.has(cell?.id) || cells.has(cell.id)) continue;
    cells.set(cell.id, { id: cell.id, x: limit(cell.x, -1e7, 1e7, 0), y: limit(cell.y, -1e7, 1e7, 0),
      width: limit(cell.width, 260, 1400, 560), height: limit(cell.height, 180, 1040, 356),
      layer: limit(cell.layer, 1, 1e7) });
  }
  const canvas = raw.canvas ? {
    enabled: raw.canvas.enabled === true, expanded: raw.canvas.expanded === true,
    camera: { x: limit(raw.canvas.camera?.x, -1e7, 1e7, 0), y: limit(raw.canvas.camera?.y, -1e7, 1e7, 0),
      scale: limit(raw.canvas.camera?.scale, .02, 3, 1) },
    cards: [...cells.values()]
  } : null;
  const split = raw.split;
  const used = new Set([...tabs.values()].map(tab => tab.group));
  return { version: 1, tabs: [...tabs.values()], active, groups: [...groups.values()].filter(g => used.has(g.id)), canvas,
    split: tabs.has(split?.a) && tabs.has(split?.b) && split.a !== split.b
      ? { a: split.a, b: split.b, ratio: limit(split.ratio, .2, .8, .5) } : null };
}

module.exports = { readWindowSession, sessionHistory };
