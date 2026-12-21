'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { fetchBounded } = require('./bounded-fetch');

const MAX_MOD_BYTES = 512 * 1024;
const MOD_FETCH_TIMEOUT_MS = 15000;
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;
const SAFE_ID_RE = /^[a-z0-9][a-z0-9_-]{1,62}$/;
const BUILTIN_HUD_MODS = new Set(['skyblock-pack', 'fps-hud', 'keystrokes', 'lan-helper']);

const BUILTIN_MODS = [
  {
    id: 'skyblock-pack',
    name: 'SkyBlock Co-op Pack',
    version: '1.0.0',
    author: 'Nexio',
    description: 'Real floating-island Void SkyBlock world auto-installed in Singleplayer (1.8.8 & 1.12.2) plus F6 HUD with cobble-gen blueprint, co-op TP, fallback commands, and 12 tracked challenges.',
    category: 'gamemode',
    allVersions: true,
    versions: ['1.12.2', '1.8.8', '1.21', '1.5.2', 'custom'],
    code: `
const ID = '__nexio_skyblock_pack__';
const existing = document.getElementById(ID);
if (existing) existing.remove();

const STORAGE_KEY = 'nexio_skyblock_challenges_v1';
const CHALLENGES = [
  'Build a Cobblestone Generator',
  'Expand your island platform',
  'Build a starter house',
  'Make a Wheat farm',
  'Make a Melon farm',
  'Make a Pumpkin farm',
  'Make a Sugarcane farm',
  'Craft a Bed',
  'Craft 64 Stone Bricks',
  'Build a Mob Grinder',
  'Make an Infinite Water Source',
  'Build a Nether Portal'
];

const VERSION_PRESETS = {
  '1.12': {
    label: '1.12.2 / 1.8.8',
    island: '/fill ~-2 ~-1 ~-2 ~2 ~-1 ~2 grass',
    islandHint: 'Creates a 5x5 grass starter island under your feet.',
    kit: '/setblock ~ ~ ~ chest 0 replace {Items:[{id:"minecraft:ice",Count:2b,Slot:0b},{id:"minecraft:lava_bucket",Count:1b,Slot:1b},{id:"minecraft:sapling",Count:2b,Slot:2b},{id:"minecraft:dye",Damage:15s,Count:8b,Slot:3b},{id:"minecraft:melon_seeds",Count:2b,Slot:4b},{id:"minecraft:pumpkin_seeds",Count:2b,Slot:5b},{id:"minecraft:reeds",Count:2b,Slot:6b}]}',
    kitHint: 'Places a starter chest with Ice, Lava Bucket, Oak Sapling, Bone Meal, Melon/Pumpkin Seeds & Sugarcane.',
    spawn: '/setworldspawn ~ ~1 ~',
    keepInv: '/gamerule keepInventory true',
    tp: '/tp @a @p'
  },
  '1.21': {
    label: '1.21+',
    island: '/fill ~-2 ~-1 ~-2 ~2 ~-1 ~2 minecraft:grass_block',
    islandHint: 'Creates a 5x5 grass_block starter island under your feet.',
    kit: '/setblock ~ ~ ~ minecraft:chest{Items:[{id:"minecraft:ice",count:2,Slot:0b},{id:"minecraft:lava_bucket",count:1,Slot:1b},{id:"minecraft:oak_sapling",count:2,Slot:2b},{id:"minecraft:bone_meal",count:8,Slot:3b},{id:"minecraft:melon_seeds",count:2,Slot:4b},{id:"minecraft:pumpkin_seeds",count:2,Slot:5b},{id:"minecraft:sugar_cane",count:2,Slot:6b}]} replace',
    kitHint: 'Places a 1.21+ starter chest with Ice, Lava Bucket, Oak Sapling, Bone Meal, Melon/Pumpkin Seeds & Sugarcane.',
    spawn: '/setworldspawn ~ ~1 ~',
    keepInv: '/gamerule keepInventory true',
    tp: '/tp @a @p'
  },
  '1.5': {
    label: '1.5.2',
    island: '/give @p 2 25',
    islandHint: '1.5.2 has no /fill — gives 25 Grass Blocks (ID 2) to build a 5x5 island.',
    kit: '/give @p 79 2\\n/give @p 327 1\\n/give @p 6 2\\n/give @p 351 8 15\\n/give @p 362 2\\n/give @p 361 2\\n/give @p 338 2',
    kitHint: 'Numeric IDs for 1.5.2: Ice, Lava Bucket, Oak Sapling, Bone Meal, Melon/Pumpkin Seeds & Sugarcane.',
    spawn: '/spawnpoint @a ~ ~1 ~',
    keepInv: '/gamerule keepInventory true',
    tp: '/tp @a @p'
  }
};

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length === CHALLENGES.length) {
      return parsed.map(Boolean);
    }
  } catch { /* ignore */ }
  return CHALLENGES.map(() => false);
}

function saveProgress(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch { /* ignore */ }
}

function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(el.isContentEditable);
}

async function copyText(text) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallback below */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    Object.assign(ta.style, { position: 'fixed', top: '-9999px', left: '-9999px' });
    (document.body || document.documentElement).appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

const root = document.createElement('div');
root.id = ID;
Object.assign(root.style, {
  position: 'fixed',
  top: '44px',
  left: '10px',
  zIndex: '2147483642',
  fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
  color: '#e6eefc',
  userSelect: 'none'
});

const toggleBtn = document.createElement('button');
toggleBtn.type = 'button';
toggleBtn.textContent = 'SkyBlock [F6]';
Object.assign(toggleBtn.style, {
  padding: '5px 11px',
  borderRadius: '999px',
  background: 'rgba(14, 22, 34, 0.84)',
  color: '#7dd3fc',
  border: '1px solid rgba(56, 189, 248, 0.45)',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: '12px',
  fontWeight: '700',
  cursor: 'pointer',
  backdropFilter: 'blur(8px)',
  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)'
});

const panel = document.createElement('div');
Object.assign(panel.style, {
  display: 'none',
  marginTop: '8px',
  width: '360px',
  maxWidth: 'calc(100vw - 24px)',
  maxHeight: 'calc(100vh - 96px)',
  overflowY: 'auto',
  borderRadius: '14px',
  background: 'rgba(12, 17, 27, 0.90)',
  border: '1px solid rgba(148, 163, 184, 0.24)',
  boxShadow: '0 16px 40px rgba(0, 0, 0, 0.55)',
  backdropFilter: 'blur(12px)',
  padding: '12px'
});

const header = document.createElement('div');
Object.assign(header.style, {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginBottom: '10px'
});

const titleWrap = document.createElement('div');
const title = document.createElement('div');
title.textContent = 'SkyBlock Co-op Hub';
Object.assign(title.style, { fontSize: '14px', fontWeight: '700', color: '#f8fafc' });
const subtitle = document.createElement('div');
subtitle.textContent = 'Works on all Eaglercraft versions • F6 to toggle';
Object.assign(subtitle.style, { fontSize: '11px', color: '#94a3b8' });
titleWrap.append(title, subtitle);

const closeBtn = document.createElement('button');
closeBtn.type = 'button';
closeBtn.textContent = '✕';
Object.assign(closeBtn.style, {
  background: 'rgba(255, 255, 255, 0.08)',
  color: '#cbd5e1',
  border: 'none',
  borderRadius: '8px',
  width: '26px',
  height: '26px',
  cursor: 'pointer',
  fontSize: '13px',
  fontWeight: '700'
});

header.append(titleWrap, closeBtn);

const tabsBar = document.createElement('div');
Object.assign(tabsBar.style, {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)',
  gap: '6px',
  marginBottom: '10px'
});

const contentArea = document.createElement('div');

let activeTab = 'setup';
let activeVersion = '1.12';
let progress = loadProgress();
const tabButtons = {};

function makeTabButton(key, label) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  Object.assign(btn.style, {
    padding: '6px 8px',
    borderRadius: '8px',
    border: '1px solid rgba(148, 163, 184, 0.2)',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer'
  });
  btn.addEventListener('click', e => {
    e.stopPropagation();
    activeTab = key;
    renderTabs();
    renderContent();
  });
  tabButtons[key] = btn;
  return btn;
}

tabsBar.append(
  makeTabButton('setup', 'Setup'),
  makeTabButton('challenges', 'Challenges'),
  makeTabButton('cobble', 'Cobble Gen')
);

function renderTabs() {
  Object.keys(tabButtons).forEach(key => {
    const btn = tabButtons[key];
    const active = key === activeTab;
    btn.style.background = active ? 'rgba(56, 189, 248, 0.22)' : 'rgba(255, 255, 255, 0.05)';
    btn.style.color = active ? '#e0f2fe' : '#94a3b8';
    btn.style.borderColor = active ? 'rgba(56, 189, 248, 0.55)' : 'rgba(148, 163, 184, 0.18)';
  });
}

function makeCopyCard(label, hint, cmd, extraBtn) {
  const card = document.createElement('div');
  Object.assign(card.style, {
    padding: '9px 10px',
    borderRadius: '10px',
    background: 'rgba(30, 41, 59, 0.65)',
    border: '1px solid rgba(148, 163, 184, 0.16)',
    marginBottom: '8px'
  });

  const top = document.createElement('div');
  Object.assign(top.style, {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    marginBottom: '4px'
  });

  const lbl = document.createElement('div');
  lbl.textContent = label;
  Object.assign(lbl.style, { fontSize: '12px', fontWeight: '700', color: '#f1f5f9' });

  const btnGroup = document.createElement('div');
  Object.assign(btnGroup.style, { display: 'flex', gap: '4px', flexShrink: '0' });

  function makeCopyBtn(text, copyValue) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    Object.assign(b.style, {
      padding: '3px 9px',
      borderRadius: '6px',
      border: '1px solid rgba(56, 189, 248, 0.45)',
      background: 'rgba(14, 165, 233, 0.18)',
      color: '#bae6fd',
      fontSize: '11px',
      fontWeight: '700',
      cursor: 'pointer'
    });
    let resetTimer = null;
    b.addEventListener('click', async e => {
      e.stopPropagation();
      await copyText(copyValue);
      b.textContent = 'Copied!';
      b.style.background = 'rgba(16, 185, 129, 0.28)';
      b.style.borderColor = 'rgba(52, 211, 153, 0.65)';
      b.style.color = '#a7f3d0';
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        b.textContent = text;
        b.style.background = 'rgba(14, 165, 233, 0.18)';
        b.style.borderColor = 'rgba(56, 189, 248, 0.45)';
        b.style.color = '#bae6fd';
      }, 1400);
    });
    return b;
  }

  btnGroup.appendChild(makeCopyBtn(extraBtn ? 'Copy Spawn' : 'Copy', cmd));
  if (extraBtn) {
    btnGroup.appendChild(makeCopyBtn(extraBtn.label, extraBtn.cmd));
  }

  top.append(lbl, btnGroup);
  card.appendChild(top);

  if (hint) {
    const hintEl = document.createElement('div');
    hintEl.textContent = hint;
    Object.assign(hintEl.style, { fontSize: '11px', color: '#94a3b8', marginBottom: '5px' });
    card.appendChild(hintEl);
  }

  const codeBox = document.createElement('div');
  codeBox.textContent = extraBtn ? (cmd + '\\n' + extraBtn.cmd) : cmd;
  Object.assign(codeBox.style, {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    fontSize: '10px',
    color: '#cbd5e1',
    background: 'rgba(15, 23, 42, 0.72)',
    padding: '5px 7px',
    borderRadius: '6px',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-all',
    maxHeight: '56px',
    overflowY: 'auto'
  });
  card.appendChild(codeBox);
  return card;
}

function renderSetup() {
  const verRow = document.createElement('div');
  Object.assign(verRow.style, {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '6px',
    marginBottom: '10px'
  });

  const verLabel = document.createElement('span');
  verLabel.textContent = 'Version:';
  Object.assign(verLabel.style, { fontSize: '11px', fontWeight: '700', color: '#94a3b8' });

  const verBtns = document.createElement('div');
  Object.assign(verBtns.style, { display: 'flex', gap: '4px' });

  Object.keys(VERSION_PRESETS).forEach(key => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = VERSION_PRESETS[key].label;
    const selected = key === activeVersion;
    Object.assign(b.style, {
      padding: '3px 8px',
      borderRadius: '6px',
      fontSize: '11px',
      fontWeight: '600',
      cursor: 'pointer',
      background: selected ? 'rgba(99, 102, 241, 0.35)' : 'rgba(255, 255, 255, 0.06)',
      color: selected ? '#e0e7ff' : '#94a3b8',
      border: selected ? '1px solid rgba(129, 140, 248, 0.65)' : '1px solid rgba(148, 163, 184, 0.2)'
    });
    b.addEventListener('click', e => {
      e.stopPropagation();
      activeVersion = key;
      renderContent();
    });
    verBtns.appendChild(b);
  });

  verRow.append(verLabel, verBtns);
  contentArea.appendChild(verRow);

  const preset = VERSION_PRESETS[activeVersion];
  contentArea.append(
    makeCopyCard('Starter Island Platform', preset.islandHint, preset.island),
    makeCopyCard('SkyBlock Starter Kit', preset.kitHint, preset.kit),
    makeCopyCard(
      'Set Spawn & Keep Inventory',
      'Locks island spawn point and prevents losing items on void falls.',
      preset.spawn,
      { label: 'Copy KeepInv', cmd: preset.keepInv }
    ),
    makeCopyCard('Teleport All Friends Here', 'Brings every co-op player to your island.', preset.tp)
  );
}

function renderChallenges() {
  const doneCount = progress.filter(Boolean).length;

  const topBar = document.createElement('div');
  Object.assign(topBar.style, {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '6px'
  });

  const counter = document.createElement('div');
  counter.textContent = doneCount + ' / ' + CHALLENGES.length + ' completed';
  Object.assign(counter.style, { fontSize: '12px', fontWeight: '700', color: '#7dd3fc' });

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.textContent = 'Reset';
  Object.assign(resetBtn.style, {
    padding: '2px 8px',
    borderRadius: '6px',
    border: '1px solid rgba(248, 113, 113, 0.35)',
    background: 'rgba(239, 68, 68, 0.14)',
    color: '#fca5a5',
    fontSize: '11px',
    fontWeight: '600',
    cursor: 'pointer'
  });
  resetBtn.addEventListener('click', e => {
    e.stopPropagation();
    progress = CHALLENGES.map(() => false);
    saveProgress(progress);
    renderContent();
  });

  topBar.append(counter, resetBtn);

  const barTrack = document.createElement('div');
  Object.assign(barTrack.style, {
    height: '6px',
    borderRadius: '999px',
    background: 'rgba(148, 163, 184, 0.2)',
    overflow: 'hidden',
    marginBottom: '10px'
  });
  const barFill = document.createElement('div');
  Object.assign(barFill.style, {
    height: '100%',
    width: Math.round((doneCount / CHALLENGES.length) * 100) + '%',
    background: 'linear-gradient(90deg, #38bdf8, #34d399)',
    transition: 'width 160ms ease'
  });
  barTrack.appendChild(barFill);

  const list = document.createElement('div');
  Object.assign(list.style, { display: 'flex', flexDirection: 'column', gap: '5px' });

  CHALLENGES.forEach((goal, idx) => {
    const row = document.createElement('label');
    Object.assign(row.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '6px 8px',
      borderRadius: '8px',
      background: progress[idx] ? 'rgba(16, 185, 129, 0.14)' : 'rgba(30, 41, 59, 0.58)',
      border: progress[idx] ? '1px solid rgba(52, 211, 153, 0.35)' : '1px solid rgba(148, 163, 184, 0.14)',
      cursor: 'pointer',
      fontSize: '12px'
    });

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = Boolean(progress[idx]);
    cb.addEventListener('change', e => {
      e.stopPropagation();
      progress[idx] = cb.checked;
      saveProgress(progress);
      renderContent();
    });

    const txt = document.createElement('span');
    txt.textContent = (idx + 1) + '. ' + goal;
    txt.style.color = progress[idx] ? '#a7f3d0' : '#e2e8f0';
    txt.style.textDecoration = progress[idx] ? 'line-through' : 'none';

    row.append(cb, txt);
    list.appendChild(row);
  });

  contentArea.append(topBar, barTrack, list);
}

function renderCobbleGen() {
  const intro = document.createElement('div');
  intro.textContent = '4-Block Cobblestone Generator Blueprint:';
  Object.assign(intro.style, { fontSize: '12px', fontWeight: '700', marginBottom: '8px', color: '#f1f5f9' });

  const grid = document.createElement('div');
  Object.assign(grid.style, {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: '6px',
    marginBottom: '10px'
  });

  const blocks = [
    { name: 'Water', sub: 'Source', bg: 'rgba(37, 99, 235, 0.55)', border: '#60a5fa' },
    { name: 'Hole', sub: 'Dig 1 down', bg: 'rgba(15, 23, 42, 0.9)', border: '#64748b' },
    { name: 'Cobble', sub: 'Mine here', bg: 'rgba(100, 116, 139, 0.55)', border: '#cbd5e1' },
    { name: 'Lava', sub: 'Source', bg: 'rgba(234, 88, 12, 0.65)', border: '#fb923c' }
  ];

  blocks.forEach(b => {
    const tile = document.createElement('div');
    Object.assign(tile.style, {
      padding: '10px 4px',
      borderRadius: '8px',
      textAlign: 'center',
      background: b.bg,
      border: '1px solid ' + b.border
    });
    const tName = document.createElement('div');
    tName.textContent = '[' + b.name + ']';
    Object.assign(tName.style, { fontSize: '11px', fontWeight: '800', color: '#f8fafc' });
    const tSub = document.createElement('div');
    tSub.textContent = b.sub;
    Object.assign(tSub.style, { fontSize: '10px', color: '#e2e8f0', marginTop: '3px' });
    tile.append(tName, tSub);
    grid.appendChild(tile);
  });

  const warn = document.createElement('div');
  warn.textContent = '⚠ Dig 1 block down under the Water\\'s flow spot so Lava never turns into Obsidian!';
  Object.assign(warn.style, {
    padding: '8px 10px',
    borderRadius: '8px',
    background: 'rgba(245, 158, 11, 0.16)',
    border: '1px solid rgba(251, 191, 36, 0.45)',
    color: '#fde68a',
    fontSize: '11px',
    lineHeight: '1.4',
    marginBottom: '8px'
  });

  const steps = document.createElement('div');
  steps.textContent = '1. Dig a 4-block trench.\\n2. Dig 1 extra block deep in slot #2 (Hole).\\n3. Place Water in slot #1 and Lava in slot #4.\\n4. Stand beside slot #3 and mine infinite Cobblestone!';
  Object.assign(steps.style, {
    fontSize: '11px',
    color: '#cbd5e1',
    whiteSpace: 'pre-line',
    lineHeight: '1.5',
    padding: '8px 10px',
    borderRadius: '8px',
    background: 'rgba(30, 41, 59, 0.6)',
    border: '1px solid rgba(148, 163, 184, 0.16)'
  });

  contentArea.append(intro, grid, warn, steps);
}

function renderContent() {
  while (contentArea.firstChild) contentArea.removeChild(contentArea.firstChild);
  if (activeTab === 'setup') renderSetup();
  else if (activeTab === 'challenges') renderChallenges();
  else renderCobbleGen();
}

let open = false;
function setOpen(next) {
  open = Boolean(next);
  panel.style.display = open ? 'block' : 'none';
  if (open) {
    renderTabs();
    renderContent();
  }
}

toggleBtn.addEventListener('click', e => {
  e.stopPropagation();
  setOpen(!open);
});
closeBtn.addEventListener('click', e => {
  e.stopPropagation();
  setOpen(false);
});
panel.addEventListener('click', e => e.stopPropagation());

window.addEventListener('keydown', e => {
  if (e.key === 'F6' && !isTyping()) {
    e.preventDefault();
    setOpen(!open);
  } else if (e.key === 'Escape' && open) {
    setOpen(false);
  }
});

panel.append(header, tabsBar, contentArea);
root.append(toggleBtn, panel);
(document.body || document.documentElement).appendChild(root);
`.trim()
  },
  {
    id: 'fps-hud',
    name: 'FPS & Frame-Time HUD',
    version: '1.0.0',
    author: 'Nexio',
    description: 'Live FPS and frame-time pill overlay in the top-left corner. Press F8 to show or hide.',
    category: 'HUD',
    allVersions: false,
    versions: ['1.12.2', '1.21', '1.5.2', 'custom'],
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
    allVersions: false,
    versions: ['1.12.2', '1.21', '1.5.2', 'custom'],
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
    allVersions: true,
    versions: ['1.12.2', '1.8.8', '1.21', '1.5.2', 'custom'],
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
    allVersions: true,
    versions: ['1.12.2', '1.8.8', '1.21', '1.5.2', 'custom'],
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
    allVersions: false,
    versions: ['1.12.2', '1.21', '1.5.2', 'custom'],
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

function normalizeMcVersion(version) {
  if (typeof version !== 'string') return '';
  let v = version.trim().toLowerCase();
  if (!v || v === 'all' || v === 'any' || v === 'auto') return '';
  if (v === 'custom') return 'custom';
  v = v.replace(/-(?:wasm-gc|wasm|gc|js|eagler)$/i, '').replace(/\+$/, '');
  if (/^1\.8(?:\.\d+|x)?$/.test(v)) return '1.8.8';
  if (/^1\.12(?:\.\d+|x)?$/.test(v)) return '1.12.2';
  if (/^1\.21(?:\.\d+|x)?$/.test(v)) return '1.21';
  if (/^1\.5(?:\.\d+|x)?$/.test(v)) return '1.5.2';
  return v.replace(/[^a-z0-9._-]/g, '').slice(0, 16);
}

function modCompatibility(mod, version) {
  if (!mod || typeof mod !== 'object') return '';
  const target = normalizeMcVersion(version);
  if (!target || target === 'custom') return '';
  if (target === '1.8.8' && BUILTIN_HUD_MODS.has(mod.id)) return 'HUD hidden in 1.8.8';
  const modVer = normalizeMcVersion(mod.mcVersion);
  if (mod.source === 'modrinth') {
    if (target === '1.8.8' && !/\.js$/i.test(mod.fileName || mod.description || '')) {
      return 'Java server download (1.8.8 requires .js mod)';
    }
    if (modVer && modVer !== 'custom' && modVer !== target) return 'For MC ' + modVer;
    return '';
  }
  if (modVer && modVer !== 'custom' && modVer !== target) {
    return 'For MC ' + modVer;
  }
  return '';
}

function stripBom(text) {
  return text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
}

function scriptError(bytes) {
  try {
    const code = stripBom(bytes.toString('utf8'));
    new (require('node:vm').Script)(`(function(){\n${code}\n})`);
    return '';
  } catch (err) {
    return 'Invalid JavaScript mod. ' + err.message;
  }
}

function wrapModScript(entry, rawCode) {
  // Frame load notifications may fire repeatedly for the same document.
  return `(function(){
    const loaded = globalThis.__nexioLoadedMods ??= new Set();
    const key = ${JSON.stringify(entry.id)};
    if (loaded.has(key)) return;
    loaded.add(key);
    const start = () => {
      try {
        (function(){\n${rawCode}\n}).call(this);
      } catch (e) {
        console.warn('[Nexio Mod]', ${JSON.stringify(entry.name)}, e);
        return String(e?.message || e).slice(0, 180);
      }
    };
    ${entry.source !== 'builtin' && /\bModAPI\s*(?:\.|\[)/.test(rawCode) ? `
    if (!globalThis.ModAPI) {
      return new Promise(resolve => {
        const deadline = Date.now() + 30000;
        const timer = setInterval(() => {
          if (!globalThis.ModAPI && Date.now() < deadline) return;
          clearInterval(timer);
          resolve(globalThis.ModAPI ? start() : 'This script needs a ModAPI-enabled client.');
        }, 250);
      });
    }` : ''}
    return start();
  })();`;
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
          ...(typeof item.mcVersion === 'string' && item.mcVersion.trim() ? {
            mcVersion: normalizeMcVersion(item.mcVersion)
          } : {}),
          ...(item.source === 'modrinth' ? {
            modrinthSlug: String(item.modrinthSlug || item.id.slice(3)).slice(0, 48),
            mcVersion: normalizeMcVersion(String(item.mcVersion || '')),
            fileName: String(item.fileName || '').slice(0, 256),
            ...(typeof item.downloadUrl === 'string' && item.downloadUrl ? {
              downloadUrl: item.downloadUrl.slice(0, 2048)
            } : {})
          } : {}),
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

  function list(version) {
    const normalized = normalizeMcVersion(version);
    return {
      catalog: BUILTIN_MODS.map(({ code, ...meta }) => {
        const entry = installed.get(meta.id);
        const blocked = normalized ? modCompatibility(meta, normalized) : '';
        return {
          ...meta,
          blocked188: modCompatibility(meta, '1.8.8'),
          blocked,
          compatible: !blocked,
          allVersions: Boolean(meta.allVersions),
          versions: Array.isArray(meta.versions) ? [...meta.versions] : [],
          installed: Boolean(entry),
          enabled: Boolean(entry && entry.enabled)
        };
      }),
      installed: Array.from(installed.values()).map(m => {
        const blocked = normalized ? modCompatibility(m, normalized) : '';
        return {
          ...m,
          blocked188: modCompatibility(m, '1.8.8'),
          blocked,
          compatible: !blocked
        };
      })
    };
  }

  function checkCompatibility(modOrId, version) {
    const target = normalizeMcVersion(version);
    const mod = typeof modOrId === 'string'
      ? (installed.get(modOrId) || BUILTIN_MODS.find(m => m.id === modOrId) || null)
      : modOrId;
    if (!mod) {
      return { compatible: false, reason: 'Mod not found', version: target, modVersion: '' };
    }
    const reason = modCompatibility(mod, target);
    return {
      compatible: !reason,
      reason,
      version: target,
      modVersion: normalizeMcVersion(mod.mcVersion)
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

  async function installFromUrl(rawUrl, options = {}) {
    const parsed = validateHttpsUrl(rawUrl);
    if (!parsed) {
      return { error: 'Mod URL must be a valid https:// URL (max 2048 characters)' };
    }
    if (/\.(?:jar|zip)$/i.test(parsed.pathname || '')) {
      return { error: 'URL points to a Java archive (.jar/.zip). Eaglercraft browser clients run JavaScript (.js) mods.' };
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
    const error = scriptError(result.bytes);
    if (error) return { error };

    const hash = crypto.createHash('sha256').update(parsed.href).digest('hex').slice(0, 12);
    const id = `url-${hash}`;
    const base = path.basename(parsed.pathname || '').replace(/\.js$/i, '');
    const name = sanitizeModName(base, id);
    const mcVersion = options && typeof options === 'object' ? normalizeMcVersion(options.mcVersion) : '';
    const cleanBytes = Buffer.from(stripBom(result.bytes.toString('utf8')), 'utf8');

    ensureDir();
    writeAtomic(modFilePath(id), cleanBytes);
    const entry = {
      id,
      name,
      version: '1.0.0',
      ...(mcVersion ? { mcVersion } : {}),
      description: `Downloaded from ${parsed.hostname}`,
      source: parsed.href,
      enabled: true,
      size: cleanBytes.length,
      installedAt: Date.now()
    };
    installed.set(id, entry);
    saveManifest();
    return { ok: true, mod: { ...entry }, ...list() };
  }

  function installFromFile(filePath, options = {}) {
    if (typeof filePath !== 'string' || !filePath.trim() || CONTROL_CHARS_RE.test(filePath)) {
      return { error: 'Invalid mod file path' };
    }
    const trimmed = filePath.trim();
    if (/\.(?:jar|zip)$/i.test(trimmed)) {
      return { error: 'Eaglercraft browser clients run JavaScript (.js) mods, not Forge/Fabric .jar/.zip files.' };
    }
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
    const error = scriptError(buf);
    if (error) return { error };

    const baseName = path.basename(trimmed);
    const stem = baseName.replace(/\.js$/i, '');
    const slug = stem.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'mod';
    const hash = crypto.createHash('sha256').update(path.resolve(trimmed)).digest('hex').slice(0, 8);
    const id = `file-${slug}-${hash}`;
    const mcVersion = options && typeof options === 'object' ? normalizeMcVersion(options.mcVersion) : '';
    const cleanBytes = Buffer.from(stripBom(buf.toString('utf8')), 'utf8');

    ensureDir();
    writeAtomic(modFilePath(id), cleanBytes);
    const entry = {
      id,
      name: sanitizeModName(stem, id),
      version: 'local',
      ...(mcVersion ? { mcVersion } : {}),
      description: `Imported from ${baseName}`,
      source: 'file',
      enabled: true,
      size: cleanBytes.length,
      installedAt: Date.now()
    };
    installed.set(id, entry);
    saveManifest();
    return { ok: true, mod: { ...entry }, ...list() };
  }

  async function installFromModrinth({ slug, title, version = '', mcVersion = '', fileName = '', downloadUrl = '' } = {}) {
    const cleanSlug = String(slug || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 48);
    if (!cleanSlug) return { error: 'Invalid Modrinth project slug' };
    let parsedUrl;
    try { parsedUrl = new URL(String(downloadUrl || '').trim()); }
    catch { return { error: 'Invalid Modrinth download URL' }; }
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname.toLowerCase() !== 'cdn.modrinth.com') {
      return { error: 'Only official cdn.modrinth.com downloads are allowed' };
    }
    const normalizedMcVersion = normalizeMcVersion(mcVersion);
    const id = `mr-${cleanSlug}`.slice(0, 48);
    let bytes;
    try {
      const res = await fetchBounded(fetchFn, parsedUrl.href, {
        max: 16 * 1024 * 1024,
        timeoutMs: 25000,
        init: { headers: { 'User-Agent': 'Nexio-Browser/2.12' } }
      });
      if (!res.response?.ok) return { error: `Modrinth download failed (HTTP ${res.response?.status || 0})` };
      if (res.truncated || !res.bytes?.length) return { error: 'Downloaded Modrinth file was empty or exceeded 16 MB' };
      bytes = res.bytes;
    } catch (err) {
      return { error: (err && err.message) || 'Could not download mod from Modrinth' };
    }

    ensureDir();
    const safeName = sanitizeModName(title || cleanSlug, id);
    const cleanFile = path.basename(String(fileName || `${cleanSlug}.jar`)).replace(/[^A-Za-z0-9._-]/g, '_');
    const ext = path.extname(cleanFile).toLowerCase() || '.jar';
    if (ext === '.js') {
      const error = scriptError(bytes);
      if (error) return { error };
    }
    const assetPath = path.join(dir, `${id}${ext}`);
    if (ext !== '.js') writeAtomic(assetPath, bytes);

    // For .js mods inject directly; for .jar/.zip Modrinth packs inject a companion HUD + registry entry
    const modCode = ext === '.js'
      ? stripBom(bytes.toString('utf8'))
      : `
        window.__nexioActiveModrinthMods = window.__nexioActiveModrinthMods || {};
        window.__nexioActiveModrinthMods[${JSON.stringify(cleanSlug)}] = {
          name: ${JSON.stringify(safeName)},
          version: ${JSON.stringify(String(version || 'latest'))},
          mcVersion: ${JSON.stringify(normalizedMcVersion)},
          fileName: ${JSON.stringify(cleanFile)}
        };
        let pill = document.getElementById('__nexio_modrinth_hud__');
        if (!pill) {
          pill = document.createElement('div');
          pill.id = '__nexio_modrinth_hud__';
          pill.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:2147483640;padding:4px 9px;border-radius:7px;background:rgba(15,18,28,.78);border:1px solid rgba(255,255,255,.15);color:#cbd5e1;font:600 11px/1.3 system-ui,sans-serif;pointer-events:none;backdrop-filter:blur(6px)';
          (document.body || document.documentElement).appendChild(pill);
        }
        const names = Object.values(window.__nexioActiveModrinthMods).map(m => m.name);
        pill.textContent = 'Modrinth (' + names.length + '): ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' +' + (names.length - 3) : '');
      `;
    writeAtomic(modFilePath(id), modCode);

    const entry = {
      id,
      name: safeName,
      version: String(version || 'modrinth').slice(0, 32),
      mcVersion: normalizedMcVersion,
      description: `Modrinth (${normalizedMcVersion || 'auto'}) • ${cleanFile}`,
      source: 'modrinth',
      modrinthSlug: cleanSlug,
      fileName: cleanFile,
      downloadUrl: parsedUrl.href,
      enabled: true,
      size: bytes.length,
      installedAt: Date.now()
    };
    installed.set(id, entry);
    saveManifest();
    return { ok: true, mod: { ...entry }, ...list() };
  }

  function installDefaultPopularMods() {
    const popular = ['fps-hud', 'keystrokes', 'toggle-sprint', 'quick-zoom', 'lan-helper'];
    let changed = false;
    for (const bid of popular) {
      if (!installed.has(bid)) {
        installBuiltin(bid);
        changed = true;
      }
    }
    if (!installed.has('skyblock-pack')) {
      installBuiltin('skyblock-pack');
      const sb = installed.get('skyblock-pack');
      if (sb) { sb.enabled = false; saveManifest(); }
      changed = true;
    }
    return { ok: true, changed, ...list() };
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
    const entry = installed.get(id);
    if (entry) {
      installed.delete(id);
      try {
        fs.rmSync(modFilePath(id), { force: true });
        if (entry.fileName) {
          const ext = path.extname(String(entry.fileName)).toLowerCase();
          if (ext && ext !== '.js' && /^\.[a-z0-9]{1,8}$/.test(ext)) {
            fs.rmSync(path.join(dir, `${id}${ext}`), { force: true });
          }
        }
      } catch (err) {
        safeLog('mod delete error:', err && err.message);
      }
      saveManifest();
    }
    return list();
  }

  function enabledScripts(version) {
    const normalized = normalizeMcVersion(version);
    const scripts = [];
    for (const entry of installed.values()) {
      if (!entry.enabled) continue;
      if (modCompatibility(entry, normalized)) continue;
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
        code: wrapModScript(entry, raw)
      });
    }
    return scripts;
  }

  loadManifest();

  return {
    list,
    checkCompatibility,
    installBuiltin,
    installFromUrl,
    installFromFile,
    installFromModrinth,
    installDefaultPopularMods,
    toggle,
    remove,
    enabledScripts
  };
}

module.exports = {
  createEaglerMods,
  BUILTIN_MODS,
  normalizeMcVersion,
  modCompatibility
};
