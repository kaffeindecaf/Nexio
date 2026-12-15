'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { fetchBounded } = require('./bounded-fetch');

const MAX_MOD_BYTES = 512 * 1024;
const MOD_FETCH_TIMEOUT_MS = 15000;
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;
const SAFE_ID_RE = /^[a-z0-9][a-z0-9_-]{1,62}$/;

const BUILTIN_MODS = [
  {
    id: 'fps-hud',
    name: 'FPS & Frame-Time HUD',
    version: '1.0.0',
    author: 'Nexio',
    description: 'Live FPS and frame-time pill overlay in the top-left corner. Press F8 to show or hide.',
    category: 'HUD',
    code: `
const ID = '__nexio_fps_hud__';
const existing = document.getElementById(ID);
if (existing) existing.remove();

const pill = document.createElement('div');
pill.id = ID;
pill.textContent = 'FPS -- | --.- ms';
Object.assign(pill.style, {
  position: 'fixed',
  top: '10px',
  left: '10px',
  zIndex: '2147483640',
  padding: '4px 10px',
  borderRadius: '999px',
  background: 'rgba(15, 18, 26, 0.72)',
  color: '#e5f0ff',
  border: '1px solid rgba(255, 255, 255, 0.14)',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: '12px',
  fontWeight: '600',
  letterSpacing: '0.02em',
  pointerEvents: 'none',
  userSelect: 'none',
  backdropFilter: 'blur(6px)'
});
(document.body || document.documentElement).appendChild(pill);

let visible = true;
let frames = 0;
let lastSample = performance.now();
let lastFrame = lastSample;
let avgMs = 16.7;

window.addEventListener('keydown', e => {
  if (e.key === 'F8') {
    visible = !visible;
    pill.style.display = visible ? 'block' : 'none';
  }
});

function tick(now) {
  const dt = now - lastFrame;
  lastFrame = now;
  if (dt > 0 && dt < 1000) avgMs = avgMs * 0.85 + dt * 0.15;
  frames++;
  const elapsed = now - lastSample;
  if (elapsed >= 400) {
    const fps = Math.round((frames * 1000) / elapsed);
    if (visible) pill.textContent = fps + ' FPS | ' + avgMs.toFixed(1) + ' ms';
    frames = 0;
    lastSample = now;
  }
  if (pill.isConnected) requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
`.trim()
  },
  {
    id: 'keystrokes',
    name: 'Keystrokes Overlay',
    version: '1.0.0',
    author: 'Nexio',
    description: 'Clean translucent WASD, Space, and LMB/RMB keystrokes HUD in the top-right corner.',
    category: 'HUD',
    code: `
const ID = '__nexio_keystrokes__';
const existing = document.getElementById(ID);
if (existing) existing.remove();

const root = document.createElement('div');
root.id = ID;
Object.assign(root.style, {
  position: 'fixed',
  top: '10px',
  right: '10px',
  zIndex: '2147483640',
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 36px)',
  gap: '4px',
  pointerEvents: 'none',
  userSelect: 'none',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: '11px',
  fontWeight: '700'
});

function makeKey(label, colSpan) {
  const el = document.createElement('div');
  el.textContent = label;
  Object.assign(el.style, {
    height: '32px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '6px',
    background: 'rgba(15, 18, 26, 0.68)',
    color: '#e5f0ff',
    border: '1px solid rgba(255, 255, 255, 0.14)',
    transition: 'background 60ms ease, color 60ms ease'
  });
  if (colSpan) el.style.gridColumn = colSpan;
  return el;
}

const spacer = document.createElement('div');
const kW = makeKey('W');
const spacer2 = document.createElement('div');
const kA = makeKey('A');
const kS = makeKey('S');
const kD = makeKey('D');
const kLmb = makeKey('LMB', '1 / span 1');
const kSpace = makeKey('SPACE', '2 / span 1');
const kRmb = makeKey('RMB', '3 / span 1');
kLmb.style.gridColumn = '1 / span 1';
kSpace.style.fontSize = '9px';

const mouseRow = document.createElement('div');
Object.assign(mouseRow.style, {
  gridColumn: '1 / span 3',
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: '4px'
});
const mL = makeKey('LMB');
const mR = makeKey('RMB');
mouseRow.append(mL, mR);

const spaceBar = makeKey('SPACE', '1 / span 3');
spaceBar.style.height = '24px';

root.append(spacer, kW, spacer2, kA, kS, kD, mouseRow, spaceBar);
(document.body || document.documentElement).appendChild(root);

const keyMap = { KeyW: kW, KeyA: kA, KeyS: kS, KeyD: kD, Space: spaceBar };
function setActive(el, active) {
  if (!el) return;
  el.style.background = active ? 'rgba(99, 179, 237, 0.85)' : 'rgba(15, 18, 26, 0.68)';
  el.style.color = active ? '#0b1020' : '#e5f0ff';
}

window.addEventListener('keydown', e => setActive(keyMap[e.code], true));
window.addEventListener('keyup', e => setActive(keyMap[e.code], false));
window.addEventListener('mousedown', e => {
  if (e.button === 0) setActive(mL, true);
  if (e.button === 2) setActive(mR, true);
});
window.addEventListener('mouseup', e => {
  if (e.button === 0) setActive(mL, false);
  if (e.button === 2) setActive(mR, false);
});
window.addEventListener('blur', () => {
  Object.values(keyMap).forEach(el => setActive(el, false));
  setActive(mL, false);
  setActive(mR, false);
});
`.trim()
  },
  {
    id: 'toggle-sprint',
    name: 'Toggle Sprint',
    version: '1.0.0',
    author: 'Nexio',
    description: 'Tap R to toggle sprint (Control) cleanly without interfering with chat or text inputs.',
    category: 'Movement',
    code: `
const ID = '__nexio_toggle_sprint__';
const existing = document.getElementById(ID);
if (existing) existing.remove();

const badge = document.createElement('div');
badge.id = ID;
badge.textContent = 'Sprint: OFF';
Object.assign(badge.style, {
  position: 'fixed',
  bottom: '12px',
  left: '12px',
  zIndex: '2147483640',
  padding: '3px 9px',
  borderRadius: '999px',
  background: 'rgba(15, 18, 26, 0.72)',
  color: '#9fb0cc',
  border: '1px solid rgba(255, 255, 255, 0.14)',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: '11px',
  fontWeight: '600',
  pointerEvents: 'none',
  userSelect: 'none'
});
(document.body || document.documentElement).appendChild(badge);

let sprinting = false;

function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(el.isContentEditable);
}

function dispatchCtrl(type) {
  const target = document.querySelector('canvas') || window;
  const ev = new KeyboardEvent(type, {
    key: 'Control',
    code: 'ControlLeft',
    keyCode: 17,
    which: 17,
    ctrlKey: type === 'keydown',
    bubbles: true,
    cancelable: true
  });
  target.dispatchEvent(ev);
}

function render() {
  badge.textContent = sprinting ? 'Sprint: ON' : 'Sprint: OFF';
  badge.style.color = sprinting ? '#6ee7b7' : '#9fb0cc';
}

window.addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.code === 'KeyR' && !isTyping()) {
    sprinting = !sprinting;
    dispatchCtrl(sprinting ? 'keydown' : 'keyup');
    render();
  }
});

window.addEventListener('blur', () => {
  if (sprinting) {
    sprinting = false;
    dispatchCtrl('keyup');
    render();
  }
});
`.trim()
  },
  {
    id: 'quick-zoom',
    name: 'Quick Zoom',
    version: '1.0.0',
    author: 'Nexio',
    description: 'Hold C for smooth OptiFine-style 2.2x canvas zoom. Resets smoothly on release.',
    category: 'Visual',
    code: `
function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(el.isContentEditable);
}

let zoomed = false;

function applyZoom(active) {
  const canvas = document.querySelector('canvas');
  if (!canvas) return;
  canvas.style.transition = 'transform 120ms ease-out';
  canvas.style.transformOrigin = '50% 50%';
  canvas.style.transform = active ? 'scale(2.2)' : '';
  zoomed = active;
}

window.addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.code === 'KeyC' && !zoomed && !isTyping()) {
    applyZoom(true);
  }
});

window.addEventListener('keyup', e => {
  if (e.code === 'KeyC' && zoomed) {
    applyZoom(false);
  }
});

window.addEventListener('blur', () => {
  if (zoomed) applyZoom(false);
});
`.trim()
  },
  {
    id: 'lan-helper',
    name: 'LAN Join-Code Helper',
    version: '1.0.0',
    author: 'Nexio',
    description: 'Compact corner badge displaying your LAN join code with a quick F6 copy shortcut.',
    category: 'Multiplayer',
    code: `
const ID = '__nexio_lan_helper__';
const existing = document.getElementById(ID);
if (existing) existing.remove();

const badge = document.createElement('div');
badge.id = ID;
Object.assign(badge.style, {
  position: 'fixed',
  bottom: '12px',
  right: '12px',
  zIndex: '2147483640',
  padding: '4px 10px',
  borderRadius: '999px',
  background: 'rgba(15, 18, 26, 0.76)',
  color: '#dbeafe',
  border: '1px solid rgba(99, 179, 237, 0.35)',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: '11px',
  fontWeight: '600',
  pointerEvents: 'none',
  userSelect: 'none'
});
(document.body || document.documentElement).appendChild(badge);

function getCode() {
  if (typeof window.__NEXIO_LAN_CODE__ === 'string' && window.__NEXIO_LAN_CODE__.trim()) {
    return window.__NEXIO_LAN_CODE__.trim();
  }
  try {
    return (localStorage.getItem('nexio_eagler_join_code') || '').trim();
  } catch {
    return '';
  }
}

let flashUntil = 0;
function render(customText) {
  if (customText) {
    badge.textContent = customText;
    return;
  }
  const code = getCode();
  badge.textContent = code ? ('LAN: ' + code + ' (F6 copy)') : 'Nexio LAN Ready (F6)';
}
render();

const timer = setInterval(() => {
  if (!badge.isConnected) {
    clearInterval(timer);
    return;
  }
  if (Date.now() > flashUntil) render();
}, 1500);

window.addEventListener('keydown', async e => {
  if (e.key !== 'F6') return;
  const code = getCode();
  if (!code) {
    flashUntil = Date.now() + 1800;
    render('No LAN join code set');
    return;
  }
  try {
    await navigator.clipboard.writeText(code);
    flashUntil = Date.now() + 1800;
    render('Copied LAN code: ' + code);
  } catch {
    flashUntil = Date.now() + 1800;
    render('LAN code: ' + code);
  }
});
`.trim()
  }
];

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

function validateHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || CONTROL_CHARS_RE.test(rawUrl)) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  const parsed = URL.parse(trimmed);
  if (!parsed || parsed.protocol !== 'https:' || !parsed.hostname) return null;
  return parsed;
}

function isHtmlPayload(buf) {
  const sample = buf.subarray(0, 2048).toString('utf8').trimStart().toLowerCase();
  return sample.startsWith('<!doctype html') || sample.startsWith('<html') || sample.includes('<!doctype html');
}

function sanitizeModName(name, fallback) {
  if (typeof name !== 'string') return fallback;
  const cleaned = name.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 64);
  return cleaned || fallback;
}

function wrapModScript(name, rawCode) {
  return `(function(){\ntry {\n${rawCode}\n} catch (e) {\n  console.warn('[Nexio Mod]', ${JSON.stringify(name)}, e);\n}\n})();`;
}

function createEaglerMods({
  dir,
  fetchFn = typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null,
  log = () => {}
} = {}) {
  if (typeof dir !== 'string' || !dir) {
    throw new Error('Eaglercraft mods manager requires a storage directory');
  }

  const manifestPath = path.join(dir, 'manifest.json');
  const installed = new Map();

  const safeLog = (...args) => {
    try { log(...args); } catch { /* ignore */ }
  };

  function ensureDir() {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }

  function modFilePath(id) {
    if (!SAFE_ID_RE.test(id)) throw new Error('Invalid mod id');
    return path.join(dir, `${id}.js`);
  }

  function loadManifest() {
    let raw;
    try {
      raw = fs.readFileSync(manifestPath, 'utf8');
    } catch (err) {
      if (err && err.code !== 'ENOENT') safeLog('mods manifest read error:', err.message);
      return;
    }
    try {
      const parsed = safeJsonParse(raw);
      if (!parsed || !Array.isArray(parsed.mods)) return;
      for (const item of parsed.mods) {
        if (!item || typeof item !== 'object') continue;
        if (typeof item.id !== 'string' || !SAFE_ID_RE.test(item.id)) continue;
        installed.set(item.id, {
          id: item.id,
          name: sanitizeModName(item.name, item.id),
          version: typeof item.version === 'string' ? item.version.slice(0, 24) : '1.0.0',
          description: typeof item.description === 'string' ? item.description.slice(0, 240) : '',
          source: typeof item.source === 'string' ? item.source.slice(0, 2048) : 'local',
          enabled: Boolean(item.enabled),
          size: Number.isFinite(item.size) && item.size >= 0 ? item.size : 0,
          installedAt: Number.isFinite(item.installedAt) ? item.installedAt : Date.now()
        });
      }
    } catch (err) {
      safeLog('mods manifest parse error:', err && err.message);
    }
  }

  function saveManifest() {
    ensureDir();
    writeAtomic(manifestPath, JSON.stringify({
      version: 1,
      mods: Array.from(installed.values())
    }, null, 2));
  }

  function list() {
    return {
      catalog: BUILTIN_MODS.map(({ code, ...meta }) => {
        const entry = installed.get(meta.id);
        return {
          ...meta,
          installed: Boolean(entry),
          enabled: Boolean(entry && entry.enabled)
        };
      }),
      installed: Array.from(installed.values()).map(m => ({ ...m }))
    };
  }

  function installBuiltin(id) {
    const mod = BUILTIN_MODS.find(m => m.id === id);
    if (!mod) {
      return { error: 'Unknown built-in mod' };
    }
    ensureDir();
    const buf = Buffer.from(mod.code, 'utf8');
    writeAtomic(modFilePath(mod.id), buf);
    const entry = {
      id: mod.id,
      name: mod.name,
      version: mod.version,
      description: mod.description,
      source: 'builtin',
      enabled: true,
      size: buf.length,
      installedAt: Date.now()
    };
    installed.set(mod.id, entry);
    saveManifest();
    return { ok: true, mod: { ...entry }, ...list() };
  }

  async function installFromUrl(rawUrl) {
    const parsed = validateHttpsUrl(rawUrl);
    if (!parsed) {
      return { error: 'Mod URL must be a valid https:// URL (max 2048 characters)' };
    }
    if (typeof fetchFn !== 'function') {
      return { error: 'Network fetch is unavailable' };
    }
    let result;
    try {
      result = await fetchBounded(fetchFn, parsed.href, {
        max: MAX_MOD_BYTES,
        timeoutMs: MOD_FETCH_TIMEOUT_MS
      });
    } catch (err) {
      return { error: (err && err.message) || 'Failed to download mod script' };
    }
    if (!result.response || !result.response.ok) {
      const code = result.response && result.response.status ? result.response.status : 'error';
      return { error: `Mod download failed (HTTP ${code})` };
    }
    if (result.truncated) {
      return { error: 'Mod script exceeds the 512 KB size limit' };
    }
    if (!result.bytes || result.bytes.length === 0 || !result.bytes.toString('utf8').trim()) {
      return { error: 'Downloaded mod script is empty' };
    }
    if (isHtmlPayload(result.bytes)) {
      return { error: 'URL returned an HTML page instead of a JavaScript mod' };
    }

    const hash = crypto.createHash('sha256').update(parsed.href).digest('hex').slice(0, 12);
    const id = `url-${hash}`;
    const base = path.basename(parsed.pathname || '').replace(/\.js$/i, '');
    const name = sanitizeModName(base, id);

    ensureDir();
    writeAtomic(modFilePath(id), result.bytes);
    const entry = {
      id,
      name,
      version: '1.0.0',
      description: `Downloaded from ${parsed.hostname}`,
      source: parsed.href,
      enabled: true,
      size: result.bytes.length,
      installedAt: Date.now()
    };
    installed.set(id, entry);
    saveManifest();
    return { ok: true, mod: { ...entry }, ...list() };
  }

  function installFromFile(filePath) {
    if (typeof filePath !== 'string' || !filePath.trim() || CONTROL_CHARS_RE.test(filePath)) {
      return { error: 'Invalid mod file path' };
    }
    const trimmed = filePath.trim();
    if (!/\.js$/i.test(trimmed)) {
      return { error: 'Mod file must end with .js' };
    }
    let stat;
    try {
      stat = fs.statSync(trimmed);
    } catch {
      return { error: 'Mod file does not exist' };
    }
    if (!stat.isFile()) {
      return { error: 'Mod path is not a regular file' };
    }
    if (stat.size === 0) {
      return { error: 'Mod file is empty' };
    }
    if (stat.size > MAX_MOD_BYTES) {
      return { error: 'Mod file exceeds the 512 KB size limit' };
    }
    let buf;
    try {
      buf = fs.readFileSync(trimmed);
    } catch (err) {
      return { error: (err && err.message) || 'Failed to read mod file' };
    }
    if (!buf.toString('utf8').trim()) {
      return { error: 'Mod file is empty' };
    }

    const baseName = path.basename(trimmed);
    const stem = baseName.replace(/\.js$/i, '');
    const slug = stem.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'mod';
    const hash = crypto.createHash('sha256').update(path.resolve(trimmed)).digest('hex').slice(0, 8);
    const id = `file-${slug}-${hash}`;

    ensureDir();
    writeAtomic(modFilePath(id), buf);
    const entry = {
      id,
      name: sanitizeModName(stem, id),
      version: 'local',
      description: `Imported from ${baseName}`,
      source: 'file',
      enabled: true,
      size: buf.length,
      installedAt: Date.now()
    };
    installed.set(id, entry);
    saveManifest();
    return { ok: true, mod: { ...entry }, ...list() };
  }

  function toggle(id, enabled) {
    const entry = installed.get(id);
    if (entry) {
      entry.enabled = Boolean(enabled);
      saveManifest();
    }
    return list();
  }

  function remove(id) {
    if (installed.has(id)) {
      installed.delete(id);
      try {
        fs.rmSync(modFilePath(id), { force: true });
      } catch (err) {
        safeLog('mod delete error:', err && err.message);
      }
      saveManifest();
    }
    return list();
  }

  function enabledScripts() {
    const scripts = [];
    for (const entry of installed.values()) {
      if (!entry.enabled) continue;
      let raw;
      try {
        raw = fs.readFileSync(modFilePath(entry.id), 'utf8');
      } catch (err) {
        safeLog('mod read error:', entry.id, err && err.message);
        continue;
      }
      scripts.push({
        id: entry.id,
        name: entry.name,
        code: wrapModScript(entry.name, raw)
      });
    }
    return scripts;
  }

  loadManifest();

  return {
    list,
    installBuiltin,
    installFromUrl,
    installFromFile,
    toggle,
    remove,
    enabledScripts
  };
}

module.exports = {
  createEaglerMods,
  BUILTIN_MODS
};
