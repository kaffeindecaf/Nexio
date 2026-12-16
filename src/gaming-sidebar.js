'use strict';
/* =====================================================================
   Nexio Gaming Sidebar & Beta/Experimental Settings
   (Eaglercraft 1.8.8 LAN + Mods + School-Network & Roblox Friends)
   ===================================================================== */

Object.assign(I, {
  gamepad: '<rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 11h.01M17 13h.01"/>',
  puzzle: '<path d="M19.4 13a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V20a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H4a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V4a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H20a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  roblox: '<rect x="4.5" y="4.5" width="15" height="15" rx="2" transform="rotate(14 12 12)"/><rect x="10.2" y="10.2" width="3.6" height="3.6" rx=".5" transform="rotate(14 12 12)"/>',
  lanHost: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1"/>',
  lanJoin: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/>',
  terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>'
});

const GAMING_SIDEBAR_PANEL = -5;
const EAGLER_DEFAULT_URL = 'https://eaglercraft.com/mc/1.8.8/';
const ROBLOX_LOGIN_URL = 'https://www.roblox.com/login';
const ROBLOX_POLL_MS = 30000;

let nxEaglerState = null;
let gamingSidebar = null;
let nxGamingJoinBannerTimer = null;
let nxGamingTab = 'eagler'; // 'eagler' | 'roblox'
let nxGamingMode = 'none'; // 'none' | 'host' | 'join'
let nxHostStage = 'setup'; // 'setup' | 'waiting' (waiting for Eaglercraft Open-to-LAN code)
let nxModsView = 'installed'; // 'installed' | 'browse'
let nxAutoSharing = false;
let nxActiveInvite = '';
let nxActiveHostMeta = null;

const nxGamingDrafts = {
  worldName: '',
  joinCode: '',
  inviteInput: '',
  directPeerIp: '',
  modUrl: '',
  modrinthQuery: '',
  serverName: '',
  serverAddr: '',
  presetName: '',
  customUrl: '',
  renderDistance: 8,
  gamemode: 'survival',
  difficulty: 'normal',
  maxPlayers: 8,
  worldType: 'default',
  pvp: true,
  allowCheats: false,
  keepInventory: false,
  seed: '',
  motd: ''
};

const nxGamingDrawers = {
  network: false,
  mods: false,
  modrinth: false,
  servers: false,
  robloxOffline: false,
  hostAdvanced: false,
  hostExtras: false,
  hostManualCode: false,
  modsCustom: false
};

const EAGLER_VERSION_META = {
  '1.12.2': { title: '1.12.2', badge: 'Newest Stable' },
  '1.8.8': { title: '1.8.8', badge: 'Best LAN/PvP' },
  '1.21': { title: '1.21', badge: 'Experimental' },
  '1.5.2': { title: '1.5.2', badge: 'Low-RAM' },
  'custom': { title: 'Custom', badge: 'URL / .html' }
};
const EAGLER_VERSION_ORDER = ['1.12.2', '1.8.8', '1.21', '1.5.2', 'custom'];

const nxEaglerProfilesState = {
  loaded: false,
  selectedVersion: '1.8.8',
  customUrls: {},
  versions: {
    '1.12.2': { id: '1.12.2', label: 'Eaglercraft 1.12.2 (Newest Stable)' },
    '1.8.8': { id: '1.8.8', label: 'EaglercraftX 1.8.8 (Best LAN/PvP)' },
    '1.21': { id: '1.21', label: 'Eaglercraft 1.21 (Experimental)' },
    '1.5.2': { id: '1.5.2', label: 'Eaglercraft 1.5.2 (Low-RAM)' },
    'custom': { id: 'custom', label: 'Custom Build (URL / .html)' }
  },
  servers: [],
  worlds: []
};

const nxEaglerModsState = {
  loading: false,
  loaded: false,
  error: '',
  catalog: [],
  installed: []
};

const nxModrinthState = {
  loading: false,
  loaded: false,
  version: '',
  query: '',
  warning: '',
  mods: []
};

const nxRobloxState = {
  loading: false,
  loaded: false,
  signedIn: false,
  user: null,
  friends: [],
  counts: { inGame: 0, inStudio: 0, online: 0, offline: 0, total: 0 },
  warning: '',
  error: '',
  fetchedAt: 0
};

let nxRobloxPollTimer = null;
let nxRobloxReqSeq = 0;

/* ------------------------------------------------------------ helpers */
function nxEaglerTargetUrl() {
  const st = nxEaglerState;
  const raw = st?.localClientFile || st?.clientUrl || EAGLER_DEFAULT_URL;
  return String(raw || EAGLER_DEFAULT_URL).trim() || EAGLER_DEFAULT_URL;
}

function nxNormalizeEaglerUrl(url) {
  try {
    const u = new URL(url);
    return (u.origin + u.pathname).replace(/\/+$/, '').toLowerCase();
  } catch {
    return String(url || '').replace(/\/+$/, '').toLowerCase();
  }
}

function nxFindEaglerTab(targetUrl) {
  if (!Array.isArray(tabs)) return null;
  const want = nxNormalizeEaglerUrl(targetUrl);
  const wantIsEaglerHost = /^https?:\/\/(?:www\.)?eaglercraft\.com\//i.test(want);
  return tabs.find(t => {
    if (!t || t.incognito || t.google || !t.url) return false;
    const cur = nxNormalizeEaglerUrl(t.url);
    if (wantIsEaglerHost && /^https?:\/\/(?:www\.)?eaglercraft\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:play|mc\/)/i.test(cur)) return true;
    return cur === want || (want.startsWith('http') && cur.startsWith(want));
  }) || null;
}

async function nxCopyText(text) {
  try {
    await navigator.clipboard.writeText(String(text));
    return true;
  } catch {
    return false;
  }
}

function nxShortFileName(fileUrl) {
  if (!fileUrl) return '';
  try {
    const clean = decodeURIComponent(String(fileUrl).replace(/^file:\/\//i, ''));
    const parts = clean.split(/[\\/]/).filter(Boolean);
    return parts[parts.length - 1] || clean;
  } catch {
    return String(fileUrl);
  }
}

function nxShortRelayHost(url) {
  try {
    return new URL(String(url)).host;
  } catch {
    return String(url || '').replace(/^wss?:\/\//i, '').replace(/\/+$/, '');
  }
}

function nxSafeHttpUrl(url) {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s) ? s : '';
}

function nxInitials(name) {
  const clean = String(name || '?').trim();
  if (!clean) return '?';
  const parts = clean.split(/[\s_-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function nxSortedPeers(peers) {
  const rank = { hosting: 0, playing: 1, online: 2 };
  return (Array.isArray(peers) ? peers.slice() : []).sort((a, b) => {
    const ra = rank[a?.status] ?? 3;
    const rb = rank[b?.status] ?? 3;
    if (ra !== rb) return ra - rb;
    return String(a?.player || '').localeCompare(String(b?.player || ''));
  });
}

function nxNormalizeWarnings(warnings) {
  if (!Array.isArray(warnings)) return [];
  return warnings.map(w => {
    if (typeof w === 'string') return { level: 'warn', message: w };
    if (!w || typeof w !== 'object') return null;
    const levelRaw = String(w.level || w.severity || w.type || 'warn').toLowerCase();
    const level = levelRaw === 'error' || levelRaw === 'err' ? 'error'
      : levelRaw === 'info' ? 'info' : 'warn';
    const message = String(w.message || w.text || w.title || w.code || '').trim();
    if (!message) return null;
    return { level, message, detail: w.detail ? String(w.detail) : '' };
  }).filter(Boolean);
}

function nxNormalizeRelayHealth(st) {
  const rh = st?.relayHealth;
  const list = [];
  const seen = new Set();

  const pushEntry = (url, info) => {
    const u = String(url || '').trim();
    if (!u || seen.has(u)) return;
    seen.add(u);
    const obj = info && typeof info === 'object' ? info : {};
    const ok = typeof obj.ok === 'boolean'
      ? obj.ok
      : (typeof obj.reachable === 'boolean' ? obj.reachable : (obj.status === 'ok' ? true : (obj.status === 'error' || obj.status === 'blocked' ? false : null)));
    const latency = typeof obj.latencyMs === 'number'
      ? obj.latencyMs
      : (typeof obj.latency === 'number' ? obj.latency : (typeof obj.ms === 'number' ? obj.ms : null));
    list.push({
      url: u,
      ok,
      latency: latency !== null && Number.isFinite(latency) ? Math.round(latency) : null,
      error: obj.error ? String(obj.error) : ''
    });
  };

  if (Array.isArray(rh)) {
    rh.forEach(item => pushEntry(item?.url || item?.relayUrl, item));
  } else if (rh && typeof rh === 'object') {
    Object.keys(rh).forEach(url => pushEntry(url, rh[url]));
  }

  const defaults = Array.isArray(st?.defaultRelays) ? st.defaultRelays : [];
  defaults.forEach(u => pushEntry(u, null));
  if (st?.relayUrl) pushEntry(st.relayUrl, null);
  return list;
}

function nxNormalizeDirectPeers(st) {
  const raw = st?.directPeers;
  if (!Array.isArray(raw)) return [];
  return raw.map(item => {
    if (typeof item === 'string') return item.trim();
    if (item && typeof item === 'object') return String(item.ip || item.host || item.address || '').trim();
    return '';
  }).filter(Boolean);
}

/* ------------------------------------------------------------ join banner & launch */
function nxDismissJoinBanner() {
  clearTimeout(nxGamingJoinBannerTimer);
  nxGamingJoinBannerTimer = null;
  const existing = $('.gaming-join-banner');
  if (!existing) return;
  existing.classList.add('out');
  setTimeout(() => existing.remove(), (typeof dur === 'function' ? dur(220) : 220) + 20);
}

function nxShowJoinBanner({ joinCode, relayUrl, worldName, hostName } = {}) {
  if (!joinCode) return;
  clearTimeout(nxGamingJoinBannerTimer);
  $('.gaming-join-banner')?.remove();

  const el = document.createElement('div');
  el.className = 'toast has-actions gaming-join-banner';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');

  const titleText = worldName ? `Join ${worldName}` : 'Join Shared World';
  const hostLine = hostName ? `Hosted by ${hostName}` : 'Code copied to clipboard';

  el.innerHTML = `
    <div class="gjb-head">
      <div class="gjb-title">
        ${icon('gamepad')}
        <div>
          <strong>${esc(titleText)}</strong>
          <small>${esc(hostLine)}</small>
        </div>
      </div>
      <button type="button" class="icon-btn gjb-close" aria-label="Dismiss join banner">${icon('x')}</button>
    </div>
    <div class="gjb-body">
      <div class="gjb-code-row">
        <span class="gjb-label">Join code</span>
        <code class="gs-code">${esc(joinCode)}</code>
        <button type="button" class="btn sm primary gjb-copy-code">${icon('copy')}Copy code</button>
      </div>
      ${relayUrl ? `<div class="gjb-relay">
        <span class="gjb-label">Relay</span>
        <span class="gjb-relay-url" title="${esc(relayUrl)}">${esc(relayUrl)}</span>
        <button type="button" class="btn sm gjb-copy-relay" aria-label="Copy relay URL">${icon('copy')}</button>
      </div>` : ''}
      <p class="gjb-hint">1. Click <b>Multiplayer &rarr; Join Shared World</b><br>2. Press <b>Ctrl+V</b> to paste the code &rarr; <b>Join</b>${relayUrl ? ' (relay synced automatically)' : ''}</p>
    </div>`;

  $('.gjb-close', el).onclick = nxDismissJoinBanner;
  $('.gjb-copy-code', el).onclick = async () => {
    const ok = await nxCopyText(joinCode);
    toast(ok ? `Join code ${joinCode} copied!` : 'Could not copy join code.', ok ? 'ok' : 'err');
  };
  const copyRelayBtn = $('.gjb-copy-relay', el);
  if (copyRelayBtn && relayUrl) {
    copyRelayBtn.onclick = async () => {
      const ok = await nxCopyText(relayUrl);
      toast(ok ? 'Relay URL copied!' : 'Could not copy relay URL.', ok ? 'ok' : 'err');
    };
  }

  if (typeof nxToastSlot === 'function') {
    nxToastSlot(el, 'eagler:join-banner');
  } else {
    ($('#toasts') || document.body).appendChild(el);
  }
  nxGamingJoinBannerTimer = setTimeout(nxDismissJoinBanner, 25000);
}

function nxBuildEaglerLaunchUrl(baseUrl) {
  const raw = String(baseUrl || '').trim();
  if (!raw) return raw;
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    if (host === 'eaglercraft.com' || host === 'www.eaglercraft.com') {
      const ver = nxEaglerProfilesState.selectedVersion === '1.12.2' ? '1.12.2-wasm'
        : (nxEaglerProfilesState.selectedVersion === '1.5.2' ? '1.5.2' : '1.8.8-wasm');
      const playUrl = new URL('https://eaglercraft.com/play/game');
      playUrl.searchParams.set('version', ver);
      playUrl.searchParams.set('launch', '1');
      return playUrl.toString();
    }
  } catch { /* fallback to baseUrl */ }
  return raw;
}

function nxCurrentWorldInstallOpts(worldNameOverride = '') {
  const resolvedType = nxGamingDrafts.worldType || 'default';
  const cleanName = String(worldNameOverride || nxGamingDrafts.worldName || '').trim();
  return {
    worldType: resolvedType,
    worldName: cleanName,
    version: nxEaglerProfilesState.selectedVersion,
    gamemode: nxGamingDrafts.gamemode || 'survival',
    difficulty: nxGamingDrafts.difficulty || 'normal',
    allowCheats: Boolean(nxGamingDrafts.allowCheats),
    keepInventory: Boolean(nxGamingDrafts.keepInventory),
    seed: nxGamingDrafts.seed || '',
    overwrite: false
  };
}

async function nxLaunchEaglercraft({ joinCode, relayUrl, worldName, hostName, forceNavigate = false, installWorld = false } = {}) {
  const baseUrl = nxEaglerTargetUrl();
  const url = nxBuildEaglerLaunchUrl(baseUrl);
  const existing = nxFindEaglerTab(url);
  // Sync host relay into Eaglercraft's _eaglercraftX.r before booting/reloading for a join.
  if (api.eagler?.prepareJoin) {
    await api.eagler.prepareJoin(joinCode ? (relayUrl || '') : '').catch(() => {});
  }
  let installedFresh = false;
  if (!joinCode && installWorld && api.eagler?.installWorld) {
    const opts = nxCurrentWorldInstallOpts(worldName);
    if (opts.worldName) {
      const res = await api.eagler.installWorld(opts).catch(() => ({ ok: false }));
      if (res?.installed || res?.pending) installedFresh = true;
    }
  }
  // Reload an already-open Eaglercraft tab after installing a new world so WASM re-reads worlds_list.txt from IndexedDB.
  const needsNav = Boolean(forceNavigate || installedFresh || (joinCode && relayUrl) || (existing && existing.url !== url && !String(existing.url || '').includes(`version=${nxEaglerProfilesState.selectedVersion}`)));
  if (existing && !needsNav) {
    activate(existing);
  } else if (existing && needsNav) {
    activate(existing);
    if (existing.view?.loadURL) existing.view.loadURL(url).catch(() => {});
  } else {
    createTab(url, { afterActive: true });
  }

  if (nxEaglerState?.presence?.status !== 'hosting') {
    api.eagler?.setPresence({ status: 'playing' }).then(nxApplyEaglerState).catch(() => {});
  }

  if (joinCode) {
    navigator.clipboard?.writeText(String(joinCode)).catch(() => {});
    nxShowJoinBanner({ joinCode, relayUrl, worldName, hostName });
  }
}

/* ------------------------------------------------------------ diagnostics, cache & mods actions */
async function nxRunEaglerDiagnose(btn, busyLabel = 'Checking…') {
  if (!api.eagler?.diagnose) {
    toast('Diagnostics are not available in this build.', 'err');
    return null;
  }
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = busyLabel;
  }
  try {
    const res = await api.eagler.diagnose();
    if (res?.state && typeof res.state === 'object') {
      nxApplyEaglerState(res.state);
    } else if (res && typeof res === 'object' && 'installed' in res) {
      nxApplyEaglerState(res);
    } else if (api.eagler?.status) {
      api.eagler.status().then(nxApplyEaglerState).catch(() => {});
    }
    if (res?.ok === false) {
      toast(res.error || res.message || 'Network check found issues.', 'err');
    } else {
      const msg = res?.summary || res?.message
        || (res?.bestRelay ? `Best relay selected: ${nxShortRelayHost(res.bestRelay)}` : 'Network check & auto-fix complete.');
      toast(msg, 'ok');
    }
    return res;
  } catch {
    toast('Could not run network diagnostics.', 'err');
    return null;
  } finally {
    if (btn && btn.isConnected) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

async function nxRunDownloadClient(btn) {
  if (!api.eagler?.downloadClient) {
    toast('Offline client caching is not available in this build.', 'err');
    return null;
  }
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Caching…';
  }
  try {
    const res = await api.eagler.downloadClient();
    if (res?.state && typeof res.state === 'object') {
      nxApplyEaglerState(res.state);
    } else if (res && typeof res === 'object' && 'installed' in res) {
      nxApplyEaglerState(res);
    } else if (api.eagler?.status) {
      api.eagler.status().then(nxApplyEaglerState).catch(() => {});
    }
    if (res?.ok === false) {
      toast(res.error || 'Could not cache offline client.', 'err');
    } else {
      toast(res?.message || 'Offline Eaglercraft client cached!', 'ok');
    }
    return res;
  } catch {
    toast('Could not cache offline client.', 'err');
    return null;
  } finally {
    if (btn && btn.isConnected) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

function nxApplyModsResult(res) {
  if (!res || typeof res !== 'object') return false;
  if (Array.isArray(res.catalog) || Array.isArray(res.installed)) {
    if (Array.isArray(res.catalog)) nxEaglerModsState.catalog = res.catalog;
    if (Array.isArray(res.installed)) nxEaglerModsState.installed = res.installed;
    nxEaglerModsState.loaded = true;
    nxEaglerModsState.loading = false;
    nxEaglerModsState.error = '';
    return true;
  }
  return false;
}

async function nxFetchEaglerMods(force = false) {
  if (!api.eagler?.modsList) return;
  if (nxEaglerModsState.loading && !force) return;
  nxEaglerModsState.loading = true;
  nxEaglerModsState.error = '';
  try {
    const res = await api.eagler.modsList();
    if (!nxApplyModsResult(res)) {
      nxEaglerModsState.loaded = true;
      nxEaglerModsState.loading = false;
    }
  } catch {
    nxEaglerModsState.loading = false;
    nxEaglerModsState.loaded = true;
    nxEaglerModsState.error = 'Could not load mods list.';
  }
  if (gamingSidebar && gamingSidebar.isConnected && nxGamingTab === 'eagler') {
    nxRenderGamingSidebar(gamingSidebar);
  }
}

async function nxFetchEaglerProfiles() {
  if (!api.eagler?.profiles) return;
  try {
    const res = await api.eagler.profiles();
    if (res && typeof res === 'object') {
      nxEaglerProfilesState.loaded = true;
      nxEaglerProfilesState.selectedVersion = res.selectedVersion || '1.8.8';
      if (res.versions && typeof res.versions === 'object') {
        nxEaglerProfilesState.versions = res.versions;
      }
      if (res.customUrls && typeof res.customUrls === 'object') {
        nxEaglerProfilesState.customUrls = res.customUrls;
      }
      nxEaglerProfilesState.servers = Array.isArray(res.servers) ? res.servers : [];
      nxEaglerProfilesState.worlds = Array.isArray(res.worlds) ? res.worlds : [];
    }
  } catch { }
  if (gamingSidebar && gamingSidebar.isConnected && nxGamingTab === 'eagler') {
    nxRenderGamingSidebar(gamingSidebar);
  }
}

function nxGetVersionPills() {
  const raw = nxEaglerProfilesState.versions || {};
  const map = new Map();
  Object.values(raw).forEach(v => {
    if (v && v.id) map.set(String(v.id), v);
  });
  const list = [];
  const seen = new Set();
  for (const id of EAGLER_VERSION_ORDER) {
    if (map.has(id) || id === 'custom') {
      const v = map.get(id) || { id, label: EAGLER_VERSION_META[id]?.title || id };
      const meta = EAGLER_VERSION_META[id] || {};
      list.push({
        id,
        title: v.shortLabel || meta.title || id,
        badge: v.badge || meta.badge || '',
        label: v.label || meta.title || id
      });
      seen.add(id);
    }
  }
  for (const [id, v] of map.entries()) {
    if (seen.has(id)) continue;
    list.push({
      id,
      title: v.shortLabel || id,
      badge: v.badge || '',
      label: v.label || id
    });
  }
  return list;
}

function nxFormatVersionShort(verId) {
  const id = String(verId || nxEaglerProfilesState.selectedVersion || '1.8.8');
  return id === 'custom' ? 'Custom' : id;
}

function nxBuildSetupCommands(cfg = {}) {
  const diff = cfg.difficulty || nxGamingDrafts.difficulty || 'normal';
  const gm = cfg.gamemode || nxGamingDrafts.gamemode || 'survival';
  const keepInv = cfg.keepInventory !== undefined ? !!cfg.keepInventory : !!nxGamingDrafts.keepInventory;
  const pvp = cfg.pvp !== undefined ? !!cfg.pvp : !!nxGamingDrafts.pvp;
  const cmds = [
    `/difficulty ${diff}`,
    `/defaultgamemode ${gm}`,
    `/gamerule keepInventory ${keepInv ? 'true' : 'false'}`
  ];
  if (!pvp) cmds.push('/gamerule pvp false');
  return cmds.join('\n');
}

function nxBuildHostSummary(st) {
  const p = st?.presence || {};
  const m = nxActiveHostMeta || {};
  const ver = nxFormatVersionShort(p.version || m.version || nxEaglerProfilesState.selectedVersion);
  const gmRaw = p.gamemode || m.gamemode || nxGamingDrafts.gamemode || 'survival';
  const gm = gmRaw.charAt(0).toUpperCase() + gmRaw.slice(1);
  const diffRaw = p.difficulty || m.difficulty || nxGamingDrafts.difficulty || 'normal';
  const diff = diffRaw.charAt(0).toUpperCase() + diffRaw.slice(1);
  const rd = Number(p.renderDistance || m.renderDistance || nxGamingDrafts.renderDistance || 8);
  const parts = [ver, gm, diff, `${rd} chunks`];
  if (m.keepInventory || p.keepInventory) parts.push('KeepInv');
  if (m.pvp === false || p.pvp === false) parts.push('No PvP');
  return parts.join(' · ');
}

async function nxSwitchEaglerVersion(verId, { silent = false } = {}) {
  if (!verId) return false;
  if (verId === 'custom' && (!nxEaglerProfilesState.versions || !nxEaglerProfilesState.versions.custom)) {
    nxEaglerProfilesState.selectedVersion = 'custom';
    if (!silent) toast('Selected Custom build — enter a URL or pick a .html file.');
    if (gamingSidebar && gamingSidebar.isConnected && nxGamingTab === 'eagler') {
      nxRenderGamingSidebar(gamingSidebar);
    }
    return true;
  }
  if (!api.eagler?.setVersion) {
    nxEaglerProfilesState.selectedVersion = verId;
    if (gamingSidebar && gamingSidebar.isConnected && nxGamingTab === 'eagler') {
      nxRenderGamingSidebar(gamingSidebar);
    }
    return true;
  }
  try {
    const res = await api.eagler.setVersion(verId);
    if (res && typeof res === 'object') {
      nxEaglerProfilesState.selectedVersion = res.selectedVersion || verId;
      if (res.versions && typeof res.versions === 'object') nxEaglerProfilesState.versions = res.versions;
      if (res.customUrls && typeof res.customUrls === 'object') nxEaglerProfilesState.customUrls = res.customUrls;
      nxEaglerProfilesState.loaded = true;
    } else {
      nxEaglerProfilesState.selectedVersion = verId;
    }
    if (!silent) toast(`Switched to Eaglercraft ${nxFormatVersionShort(nxEaglerProfilesState.selectedVersion)}`, 'ok');
    if (api.eagler?.status) {
      const nextSt = await api.eagler.status().catch(() => null);
      if (nextSt) nxApplyEaglerState(nextSt);
      else if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
    } else if (gamingSidebar && gamingSidebar.isConnected) {
      nxRenderGamingSidebar(gamingSidebar);
    }
    return true;
  } catch {
    if (!silent) toast('Could not switch Eaglercraft version.', 'err');
    return false;
  }
}

async function nxFetchModrinthMods(force = false) {
  if (!api.modrinth?.search) return;
  const version = nxEaglerProfilesState.selectedVersion || '1.12.2';
  const query = String(nxGamingDrafts.modrinthQuery || '').trim();
  if (!force && nxModrinthState.loaded && nxModrinthState.version === version && nxModrinthState.query === query) return;
  nxModrinthState.loading = true;
  nxModrinthState.version = version;
  nxModrinthState.query = query;
  nxModrinthState.warning = '';
  if (gamingSidebar && gamingSidebar.isConnected && nxGamingTab === 'eagler') nxRenderGamingSidebar(gamingSidebar);
  try {
    const res = await api.modrinth.search({ query, version, limit: 10 });
    nxModrinthState.loading = false;
    nxModrinthState.loaded = true;
    nxModrinthState.mods = Array.isArray(res?.mods) ? res.mods : [];
    nxModrinthState.warning = res?.warning || (!res?.ok ? 'Could not reach Modrinth.' : '');
  } catch {
    nxModrinthState.loading = false;
    nxModrinthState.loaded = true;
    nxModrinthState.warning = 'Could not reach Modrinth.';
  }
  if (gamingSidebar && gamingSidebar.isConnected && nxGamingTab === 'eagler') nxRenderGamingSidebar(gamingSidebar);
}

/* ------------------------------------------------------------ Roblox Friends state & polling */
function nxStopRobloxPolling() {
  if (nxRobloxPollTimer) {
    clearInterval(nxRobloxPollTimer);
    nxRobloxPollTimer = null;
  }
}

function nxStartRobloxPolling() {
  nxStopRobloxPolling();
  nxRobloxPollTimer = setInterval(() => {
    if (!gamingSidebar || !gamingSidebar.isConnected || nxGamingTab !== 'roblox') {
      nxStopRobloxPolling();
      return;
    }
    nxFetchRobloxFriends(false, { silent: true });
  }, ROBLOX_POLL_MS);
}

function nxNormalizeRobloxCounts(friends, counts) {
  if (counts && typeof counts === 'object' && (typeof counts.inGame === 'number' || typeof counts.ingame === 'number')) {
    const inGame = counts.inGame ?? counts.ingame ?? 0;
    const inStudio = counts.inStudio ?? counts.studio ?? 0;
    const online = counts.online || 0;
    const total = counts.total ?? friends.length;
    const offline = counts.offline ?? Math.max(0, total - inGame - inStudio - online);
    return { inGame, inStudio, online, offline, total };
  }
  let inGame = 0, inStudio = 0, online = 0, offline = 0;
  for (const f of friends) {
    const st = String(f?.status || f?.presence || '').toLowerCase();
    if (st === 'ingame' || st === 'in_game' || st === 'in-game' || f?.presenceType === 2) inGame++;
    else if (st === 'instudio' || st === 'in_studio' || st === 'in-studio' || f?.presenceType === 3) inStudio++;
    else if (st === 'online' || f?.presenceType === 1) online++;
    else offline++;
  }
  return { inGame, inStudio, online, offline, total: friends.length };
}

function nxRobloxFriendBucket(f) {
  const st = String(f?.status || f?.presence || '').toLowerCase();
  if (st === 'ingame' || st === 'in_game' || st === 'in-game' || f?.presenceType === 2) return 'inGame';
  if (st === 'instudio' || st === 'in_studio' || st === 'in-studio' || f?.presenceType === 3) return 'inStudio';
  if (st === 'online' || f?.presenceType === 1) return 'online';
  return 'offline';
}

async function nxFetchRobloxFriends(force = false, { silent = false } = {}) {
  if (!api.roblox?.friends) {
    nxRobloxState.loaded = true;
    nxRobloxState.loading = false;
    nxRobloxState.error = 'Roblox Friends integration is unavailable in this build.';
    if (gamingSidebar && gamingSidebar.isConnected && nxGamingTab === 'roblox') {
      nxRenderGamingSidebar(gamingSidebar);
    }
    return;
  }
  const seq = ++nxRobloxReqSeq;
  if (!silent) {
    nxRobloxState.loading = true;
    nxRobloxState.error = '';
    if (gamingSidebar && gamingSidebar.isConnected && nxGamingTab === 'roblox') {
      nxRenderGamingSidebar(gamingSidebar);
    }
  }
  try {
    const res = await api.roblox.friends(!!force);
    if (seq !== nxRobloxReqSeq) return;
    const friends = Array.isArray(res?.friends) ? res.friends : [];
    nxRobloxState.loaded = true;
    nxRobloxState.loading = false;
    nxRobloxState.signedIn = !!res?.signedIn;
    nxRobloxState.user = res?.user || null;
    nxRobloxState.friends = friends;
    nxRobloxState.counts = nxNormalizeRobloxCounts(friends, res?.counts);
    nxRobloxState.warning = res?.warning ? String(res.warning) : '';
    nxRobloxState.error = res?.error ? String(res.error) : '';
    nxRobloxState.fetchedAt = res?.fetchedAt || Date.now();
  } catch {
    if (seq !== nxRobloxReqSeq) return;
    nxRobloxState.loaded = true;
    nxRobloxState.loading = false;
    if (!silent) nxRobloxState.error = 'Could not fetch Roblox friends.';
  }
  if (gamingSidebar && gamingSidebar.isConnected) {
    nxRenderGamingSidebar(gamingSidebar);
  }
}

/* ------------------------------------------------------------ state sync */
function nxApplyEaglerState(state) {
  if (!state || typeof state !== 'object') return;
  const prev = nxEaglerState;
  nxEaglerState = state;

  const railChanged = !prev || prev.installed !== state.installed || prev.enabled !== state.enabled;
  if (railChanged && typeof nxRenderSidebar === 'function') {
    nxRenderSidebar();
  }

  if (gamingSidebar && gamingSidebar.isConnected && nxGamingTab === 'eagler') {
    nxRenderGamingSidebar(gamingSidebar);
  }

  const betaSec = $('#sec-beta');
  if (betaSec && betaSec.isConnected) {
    const activeEl = document.activeElement;
    const typingInBeta = activeEl && betaSec.contains(activeEl) && /^(INPUT|TEXTAREA|SELECT)$/.test(activeEl.tagName);
    if (!typingInBeta || railChanged || prev?.localClientFile !== state.localClientFile) {
      nxRefreshBetaSettingsCard(betaSec);
    }
  }
}

async function nxShareHostedWorld({ joinCode, relayUrl = '', worldNameOverride = '', auto = false } = {}) {
  const cleanCode = String(joinCode || '').trim();
  if (!/^[A-Za-z0-9_-]{3,24}$/.test(cleanCode)) {
    if (!auto) toast('Open Eaglercraft → Esc → Open to LAN, then enter the 5-letter code.', 'err');
    return false;
  }
  const worldOpts = nxCurrentWorldInstallOpts(worldNameOverride);
  const worldName = worldOpts.worldName || 'Shared World';
  if (worldOpts.worldName) nxGamingDrafts.worldName = worldOpts.worldName;
  const effectiveRelay = String(relayUrl || nxGamingDrafts.capturedRelayUrl || nxEaglerState?.relayUrl || '').trim();
  const enabledModsForInvite = (nxEaglerModsState.installed || [])
    .filter(m => m.enabled)
    .slice(0, 12)
    .map(m => ({ id: m.id, s: m.modrinthSlug || '', n: m.name || '', u: m.sourceUrl || '' }));
  const hostMeta = {
    worldName,
    joinCode: cleanCode,
    relayUrl: effectiveRelay,
    version: nxEaglerProfilesState.selectedVersion,
    gamemode: nxGamingDrafts.gamemode,
    difficulty: nxGamingDrafts.difficulty,
    maxPlayers: nxGamingDrafts.maxPlayers,
    renderDistance: nxGamingDrafts.renderDistance,
    worldType: worldOpts.worldType,
    pvp: nxGamingDrafts.pvp,
    allowCheats: nxGamingDrafts.allowCheats,
    keepInventory: nxGamingDrafts.keepInventory,
    seed: nxGamingDrafts.seed,
    motd: nxGamingDrafts.motd,
    mods: enabledModsForInvite
  };
  try {
    const invRes = await api.eagler.createInvite(hostMeta).catch(() => null);
    if (invRes?.ok && invRes.invite) nxActiveInvite = invRes.invite;
    nxActiveHostMeta = hostMeta;
    const next = await api.eagler.setPresence({ status: 'hosting', ...hostMeta });
    nxGamingDrafts.joinCode = '';
    nxHostStage = 'setup';
    nxGamingMode = 'host';
    nxApplyEaglerState(next);
    toast(auto ? `LAN code "${cleanCode}" detected! Click Copy Invite for Friends.` : `Hosting "${worldName}"! Share your invite with friends.`, 'ok', 5500);
    return true;
  } catch {
    if (!auto) toast('Could not share world on LAN.', 'err');
    return false;
  }
}

if (typeof api !== 'undefined' && api?.eagler?.status) {
  api.eagler.status().then(nxApplyEaglerState).catch(() => {});
}
if (typeof api !== 'undefined' && api?.on) {
  api.on('eagler:state', nxApplyEaglerState);
  api.on('eagler:client-event', ev => {
    if (!ev || typeof ev !== 'object') return;
    if (ev.type === 'join-code' && typeof ev.code === 'string' && /^[A-Za-z0-9_-]{3,24}$/.test(ev.code.trim())) {
      const code = ev.code.trim();
      const relayUrl = typeof ev.relayUrl === 'string' ? ev.relayUrl.trim() : '';
      if (relayUrl) nxGamingDrafts.capturedRelayUrl = relayUrl;
      if (nxEaglerState?.presence?.status === 'hosting' && nxEaglerState.presence.joinCode === code) return;
      nxGamingDrafts.joinCode = code;
      const codeInp = gamingSidebar?.querySelector?.('[data-field="joinCode"]');
      if (codeInp) codeInp.value = code;
      if (!nxAutoSharing) {
        nxAutoSharing = true;
        nxShareHostedWorld({ joinCode: code, relayUrl, auto: true }).finally(() => { nxAutoSharing = false; });
      }
    }
  });
}

/* ------------------------------------------------------------ sidebar panel */
function nxToggleGamingSidebar() {
  if (nxPanel === GAMING_SIDEBAR_PANEL) {
    nxClosePanel();
    $('#sb-rail [data-act="gaming"]')?.focus();
    return;
  }
  if (!S.settings || S.win?.incognito || active?.incognito || active?.google) {
    return toast('Open Gaming sidebar from a regular tab.');
  }
  nxClosePanel();
  if (!S.settings.sidebar) {
    S.settings.sidebar = true;
    saveSettings();
    nxRenderSidebar();
  }

  const panel = document.createElement('section');
  panel.className = 'gaming-sidebar';
  panel.setAttribute('aria-labelledby', 'sb-panel-title');

  gamingSidebar = panel;
  nxPanel = GAMING_SIDEBAR_PANEL;
  $('#sb-panel-title').textContent = 'Gaming';
  $('#sb-panel-pop').hidden = false;

  const button = $('#sb-rail [data-act="gaming"]');
  button?.classList.add('on');
  button?.setAttribute('aria-expanded', 'true');

  $('#sb-views').appendChild(panel);
  document.body.classList.add('sb-open');

  nxRenderGamingSidebar(panel);
  if (!nxEaglerState && api.eagler?.status) {
    api.eagler.status().then(nxApplyEaglerState).catch(() => {});
  }
  if (nxGamingTab === 'eagler' && !nxEaglerModsState.loaded) {
    nxFetchEaglerMods(false);
  }
  if (nxGamingTab === 'eagler' && !nxEaglerProfilesState.loaded) {
    nxFetchEaglerProfiles();
  } else if (nxGamingTab === 'roblox') {
    nxFetchRobloxFriends(false);
    nxStartRobloxPolling();
  }
}

function nxOpenGamingTab() {
  nxLaunchEaglercraft();
  nxClosePanel();
}

function nxCloseGamingSidebar() {
  nxStopRobloxPolling();
  if (!gamingSidebar) return;
  gamingSidebar.remove();
  gamingSidebar = null;
  $('#sb-rail [data-act="gaming"]')?.setAttribute('aria-expanded', 'false');
}

function nxSetGamingTab(tab) {
  const next = tab === 'roblox' ? 'roblox' : 'eagler';
  if (nxGamingTab === next) return;
  nxGamingTab = next;
  if (next === 'roblox') {
    nxFetchRobloxFriends(false);
    nxStartRobloxPolling();
  } else {
    nxStopRobloxPolling();
    if (!nxEaglerModsState.loaded) nxFetchEaglerMods(false);
  }
  if (gamingSidebar && gamingSidebar.isConnected) {
    nxRenderGamingSidebar(gamingSidebar, { resetScroll: true });
  }
}

function nxCaptureSidebarFocus(panel) {
  const activeEl = document.activeElement;
  if (!activeEl || !panel.contains(activeEl)) return null;
  const field = activeEl.dataset?.field;
  if (!field) return null;
  return {
    field,
    value: activeEl.value,
    start: typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null,
    end: typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null
  };
}

function nxRestoreSidebarFocus(panel, snap) {
  if (!snap) return;
  const input = $(`[data-field="${snap.field}"]`, panel);
  if (!input) return;
  if (snap.field === 'playerName') input.value = snap.value;
  input.focus();
  if (snap.start !== null && snap.end !== null && typeof input.setSelectionRange === 'function') {
    try { input.setSelectionRange(snap.start, snap.end); } catch { }
  }
}

/* ------------------------------------------------------------ render helpers */
function nxRenderTabBarHtml() {
  const inGame = nxRobloxState.signedIn ? (nxRobloxState.counts?.inGame || 0) : 0;
  return `<div class="gs-tabs" role="tablist" aria-label="Gaming hub tabs">
    <button type="button" class="gs-tab${nxGamingTab === 'eagler' ? ' on' : ''}" role="tab" aria-selected="${nxGamingTab === 'eagler'}" data-tab="eagler">
      ${icon('gamepad')}<span>Eaglercraft</span>
    </button>
    <button type="button" class="gs-tab${nxGamingTab === 'roblox' ? ' on' : ''}" role="tab" aria-selected="${nxGamingTab === 'roblox'}" data-tab="roblox">
      ${icon('roblox')}<span>Roblox Friends</span>
      ${inGame > 0 ? `<span class="gs-tab-badge" aria-label="${inGame} in game">${inGame}</span>` : ''}
    </button>
  </div>`;
}

function nxRenderWarningsHtml(st) {
  const warnings = nxNormalizeWarnings(st?.warnings);
  if (!warnings.length) return '';
  const hasError = warnings.some(w => w.level === 'error');
  const hasWarn = warnings.some(w => w.level === 'warn');
  const tone = hasError ? 'error' : (hasWarn ? 'warn' : 'info');

  return `<div class="gs-warn-banner ${tone}" role="status">
    <div class="gs-warn-list">
      ${warnings.map(w => `<div class="gs-warn-item ${w.level}">
        ${icon(w.level === 'info' ? 'info' : 'alert')}
        <div class="gs-warn-text">
          <span>${esc(w.message)}</span>
          ${w.detail ? `<small>${esc(w.detail)}</small>` : ''}
        </div>
      </div>`).join('')}
    </div>
    <button type="button" class="btn sm primary wide gs-diagnose-btn">${icon('shieldcheck')}Check &amp; Auto-Fix</button>
  </div>`;
}

function nxRenderNetworkDrawerHtml(st) {
  const relays = nxNormalizeRelayHealth(st);
  const directPeers = nxNormalizeDirectPeers(st);
  const localFileLabel = nxShortFileName(st.localClientFile);

  const relayPillsHtml = relays.length
    ? `<div class="gs-relay-grid">
        ${relays.map((r, idx) => {
          const isCurrent = st.relayUrl === r.url;
          const statusCls = r.ok === true ? 'ok' : (r.ok === false ? 'bad' : 'unknown');
          const latencyText = r.ok === true
            ? (r.latency !== null ? `${r.latency} ms` : 'OK')
            : (r.ok === false ? 'Blocked' : 'Untested');
          return `<button type="button" class="gs-relay-pill ${statusCls}${isCurrent ? ' current' : ''}" data-relay-idx="${idx}" title="${esc(r.url)}${r.error ? ' — ' + esc(r.error) : ''}">
            <span class="gs-dot ${r.ok === true ? 'online' : (r.ok === false ? 'error' : 'paused')}" aria-hidden="true"></span>
            <span class="gs-relay-host">${esc(nxShortRelayHost(r.url))}</span>
            <span class="gs-relay-ms">${esc(latencyText)}</span>
          </button>`;
        }).join('')}
      </div>`
    : `<p class="gs-muted">Run a check to test which relays work on your school network.</p>`;

  const directListHtml = directPeers.length
    ? `<div class="gs-chip-list">
        ${directPeers.map((ip, idx) => `<span class="gs-ip-chip">
          <span class="gs-mono">${esc(ip)}</span>
          <button type="button" class="gs-chip-x gs-remove-direct-peer" data-ip-idx="${idx}" aria-label="Remove ${esc(ip)}">${icon('x')}</button>
        </span>`).join('')}
      </div>`
    : '';

  return `<details class="gs-drawer" data-drawer="network"${nxGamingDrawers.network ? ' open' : ''}>
    <summary class="gs-drawer-sum">
      <span class="gs-drawer-title">${icon('globe')}<span>School Network &amp; Relays</span></span>
      <span class="gs-drawer-meta">${st.noAdminMode ? 'Port 443' : (esc(nxShortRelayHost(st.relayUrl || '')) || 'Auto')}</span>
    </summary>
    <div class="gs-drawer-body">
      <label class="gs-noadmin-box">
        <div class="gs-noadmin-top">
          <input type="checkbox" class="gs-noadmin-chk"${st.noAdminMode ? ' checked' : ''}>
          <strong>No-Admin School Mode (Port 443 only — recommended)</strong>
        </div>
        <small>On by default, so Windows Firewall never asks for Administrator permission. Skips local UDP sockets and uses Port 443 Relays &amp; Room Codes. Uncheck to enable LAN discovery (Windows may ask for firewall permission).</small>
      </label>

      <div class="gs-sub-block">
        <div class="gs-sub-label">Relay Health</div>
        ${relayPillsHtml}
        <div class="gs-btn-row">
          <button type="button" class="btn sm primary gs-test-relays-btn">${icon('gauge')}Test &amp; Pick Best Relay</button>
          <button type="button" class="btn sm gs-cache-client-btn">${icon('download')}${st.localClientFile ? 'Update Offline Client' : 'Cache Offline Client'}</button>
        </div>
        ${st.localClientFile ? `<small class="gs-cache-note">Cached offline: <span class="gs-mono">${esc(localFileLabel)}</span></small>` : ''}
      </div>

      <div class="gs-sub-block">
        <div class="gs-sub-label">Direct Friend LAN IP</div>
        <p class="gs-muted">If school Ethernet blocks UDP broadcast, add a friend's local IP directly.</p>
        <div class="gs-inline-row">
          <input type="text" class="inp sm gs-mono" data-field="directPeerIp" value="${esc(nxGamingDrafts.directPeerIp)}" placeholder="e.g. 10.0.1.42" aria-label="Direct friend LAN IP" maxlength="64">
          <button type="button" class="btn sm primary gs-add-direct-peer">Add</button>
        </div>
        ${directListHtml}
      </div>
    </div>
  </details>`;
}

function nxRenderHostModChipsHtml() {
  const catalog = Array.isArray(nxEaglerModsState.catalog) ? nxEaglerModsState.catalog : [];
  const installed = Array.isArray(nxEaglerModsState.installed) ? nxEaglerModsState.installed : [];
  const installedByKey = new Map();
  installed.forEach(m => {
    if (!m) return;
    if (m.id) installedByKey.set(String(m.id), m);
    if (m.builtinId) installedByKey.set(String(m.builtinId), m);
  });
  const catalogIds = new Set(catalog.map(c => String(c?.id || '')));
  const customInstalled = installed.filter(m => {
    const id = String(m?.id || '');
    const bid = String(m?.builtinId || '');
    return !catalogIds.has(id) && !catalogIds.has(bid);
  });

  const chips = [];
  catalog.forEach(c => {
    const id = String(c.id || '');
    const inst = installedByKey.get(id);
    const name = c.name || inst?.name || id;
    if (inst) {
      const isOn = inst.enabled !== false;
      chips.push(`<button type="button" class="gs-mod-chip${isOn ? ' on' : ''}" data-host-mod-id="${esc(inst.id)}" data-enabled="${isOn ? '1' : '0'}" title="${esc(c.description || name)}">${isOn ? '✓ ' : ''}${esc(name)}</button>`);
    } else {
      chips.push(`<button type="button" class="gs-mod-chip avail" data-host-builtin-id="${esc(id)}" title="Click to download ${esc(name)}">+ ${esc(name)}</button>`);
    }
  });
  customInstalled.forEach(m => {
    const isOn = m.enabled !== false;
    const name = m.name || m.id || 'Custom Mod';
    chips.push(`<button type="button" class="gs-mod-chip${isOn ? ' on' : ''}" data-host-mod-id="${esc(m.id)}" data-enabled="${isOn ? '1' : '0'}" title="${esc(m.description || name)}">${isOn ? '✓ ' : ''}${esc(name)}</button>`);
  });

  if (!chips.length) {
    return `<p class="gs-muted">${nxEaglerModsState.loading ? 'Loading mods…' : 'No mods available yet.'}</p>`;
  }
  return `<div class="gs-mod-chips">${chips.join('')}</div>`;
}

const NX_WORLD_TILES = [
  { type: 'default', emoji: '🌲', title: 'Survival', sub: 'Classic world' },
  { type: 'flat', emoji: '🧱', title: 'Creative', sub: 'Flat build world' },
  { type: 'skyblock', emoji: '🏝️', title: 'SkyBlock', sub: 'Original 2.1 map' },
  { type: 'oneblock', emoji: '🟫', title: 'OneBlock', sub: 'One block island' },
  { type: 'pvp-arena', emoji: '⚔️', title: 'PvP Duels', sub: 'Arena map' },
  { type: 'bridge-pvp', emoji: '🌉', title: 'Bridge PvP', sub: 'SkyWars bridges' }
];
const NX_WORLD_DEFAULT_NAMES = {
  default: 'Survival with Friends',
  flat: 'Creative Build',
  skyblock: 'SkyBlock 2.1',
  oneblock: 'OneBlock SkyBlock',
  'pvp-arena': 'PvP Duels Arena',
  'bridge-pvp': 'Bridge PvP'
};

function nxRenderHostPanelHtml(st, isHosting) {
  if (isHosting) {
    const code = st.presence?.joinCode || '';
    const inviteStr = st.invite || nxActiveInvite || '';
    const summary = nxBuildHostSummary(st);
    return `<div class="gs-section gs-host-panel">
      <div class="gs-card gs-room-card">
        <div class="gs-room-head">
          <span class="gs-pill active"><span class="gs-dot hosting" aria-hidden="true"></span>Hosting</span>
          <strong class="gs-room-world">${esc(st.presence?.worldName || 'Shared World')}</strong>
          <small class="gs-muted">${esc(summary)}</small>
        </div>
        ${code ? `<div class="gs-room-bigcode" title="5-letter LAN code">${esc(code)}</div>` : ''}
        <button type="button" class="btn primary wide gs-copy-invite">${icon('copy')}Copy Invite for Friends</button>
        <p class="gs-muted gs-room-tip">Friends paste it in Nexio → <b>Join</b>. Their version, mods and relay are set up automatically.</p>
        <div class="gs-btn-row">
          <button type="button" class="btn sm gs-copy-code">${icon('copy')}Copy Code</button>
          <button type="button" class="btn sm danger gs-stop-host">Stop Hosting</button>
        </div>
        <details class="gs-adv-details" data-drawer="hostExtras"${nxGamingDrawers.hostExtras ? ' open' : ''}>
          <summary class="gs-adv-sum">Friend not using Nexio?</summary>
          <div class="gs-adv-body">
            <p class="gs-muted">In Eaglercraft they open <b>Multiplayer → Join Shared World</b> and type code <b class="gs-mono">${esc(code || '—')}</b>. Their relay list must include <span class="gs-mono">${esc(nxShortRelayHost(st.presence?.relayUrl || st.relayUrl || '') || 'the same relay')}</span>.</p>
            ${inviteStr ? `<code class="gs-room-invite-str" title="${esc(inviteStr)}">${esc(inviteStr)}</code>` : ''}
            <button type="button" class="btn sm wide gs-copy-cmds">${icon('terminal')}Copy World Rule Commands</button>
          </div>
        </details>
      </div>
    </div>`;
  }

  const d = nxGamingDrafts;
  const rd = Math.max(2, Math.min(16, Number(d.renderDistance) || 8));
  const worlds = nxEaglerProfilesState.worlds || [];
  const waiting = nxHostStage === 'waiting';
  const placeholderName = NX_WORLD_DEFAULT_NAMES[d.worldType] || 'Survival with Friends';
  const activeTile = NX_WORLD_TILES.some(t => t.type === d.worldType) ? d.worldType : 'default';

  const tilesHtml = NX_WORLD_TILES.map(t => `<button type="button" class="gs-wtile${activeTile === t.type ? ' on' : ''}" data-wtype="${esc(t.type)}" aria-pressed="${activeTile === t.type}">
      <span class="gs-wtile-emoji" aria-hidden="true">${t.emoji}</span>
      <span class="gs-wtile-title">${esc(t.title)}</span>
      <span class="gs-wtile-sub">${esc(t.sub)}</span>
    </button>`).join('');

  const stepCls = n => {
    const cur = waiting ? 2 : 1;
    return n < cur ? ' done' : (n === cur ? ' cur' : '');
  };

  return `<div class="gs-section gs-host-panel">
    <div class="gs-sec-head">
      <h4>Host a World</h4>
      <button type="button" class="icon-btn gs-close-mode" aria-label="Close host panel" title="Close">${icon('x')}</button>
    </div>
    <ol class="gs-steps" aria-label="Hosting steps">
      <li class="gs-step${stepCls(1)}"><span>1</span>Pick world</li>
      <li class="gs-step${stepCls(2)}"><span>2</span>Open to LAN</li>
      <li class="gs-step${stepCls(3)}"><span>3</span>Invite friends</li>
    </ol>
    <div class="gs-card gs-host-card">
      ${waiting ? `<div class="gs-wait-box" role="status">
          <div class="gs-wait-spin" aria-hidden="true"></div>
          <div class="gs-wait-text">
            <strong>Waiting for your LAN code…</strong>
            <small>In Eaglercraft: <b>Singleplayer → “${esc(d.worldName || placeholderName)}” → Play</b>, then <b>Esc → Open to LAN → Start</b>. Nexio grabs the code automatically.</small>
          </div>
        </div>
        <details class="gs-adv-details" data-drawer="hostManualCode"${nxGamingDrawers.hostManualCode ? ' open' : ''}>
          <summary class="gs-adv-sum">Code not detected? Enter it manually</summary>
          <div class="gs-adv-body">
            <div class="gs-inline-row">
              <input type="text" class="inp sm gs-mono" data-field="joinCode" value="${esc(d.joinCode)}" placeholder="5-letter code" aria-label="LAN join code" maxlength="24">
              <button type="button" class="btn sm primary gs-share-world">Share</button>
            </div>
          </div>
        </details>
        <div class="gs-btn-row">
          <button type="button" class="btn sm gs-launch-host-btn">${icon('play')}Reopen Game</button>
          <button type="button" class="btn sm gs-host-back">Change World</button>
        </div>`
      : `<div class="gs-wtile-grid" role="group" aria-label="World type">${tilesHtml}</div>
        <label class="gs-field-col">
          <span class="gs-sub-label">World Name <span aria-hidden="true" style="color:var(--accent)">*</span></span>
          <input type="text" class="inp sm" data-field="worldName" value="${esc(d.worldName)}" placeholder="Enter world name (e.g. ${esc(placeholderName)})" aria-label="World name (required)" maxlength="48" required>
        </label>
        <button type="button" class="btn primary wide gs-launch-host-btn"${d.worldName.trim() ? '' : ' disabled'}>${icon('play')}Start World</button>

        <details class="gs-adv-details" data-drawer="hostAdvanced"${nxGamingDrawers.hostAdvanced ? ' open' : ''}>
          <summary class="gs-adv-sum">More options</summary>
          <div class="gs-adv-body">
            <div class="gs-rules-grid">
              <label class="gs-field-col">
                <span class="gs-sub-label">Gamemode</span>
                <select class="inp sm gs-host-gm" aria-label="Gamemode">
                  <option value="survival"${d.gamemode === 'survival' ? ' selected' : ''}>Survival</option>
                  <option value="creative"${d.gamemode === 'creative' ? ' selected' : ''}>Creative</option>
                  <option value="adventure"${d.gamemode === 'adventure' ? ' selected' : ''}>Adventure</option>
                  <option value="spectator"${d.gamemode === 'spectator' ? ' selected' : ''}>Spectator</option>
                </select>
              </label>
              <label class="gs-field-col">
                <span class="gs-sub-label">Difficulty</span>
                <select class="inp sm gs-host-diff" aria-label="Difficulty">
                  <option value="peaceful"${d.difficulty === 'peaceful' ? ' selected' : ''}>Peaceful</option>
                  <option value="easy"${d.difficulty === 'easy' ? ' selected' : ''}>Easy</option>
                  <option value="normal"${d.difficulty === 'normal' ? ' selected' : ''}>Normal</option>
                  <option value="hard"${d.difficulty === 'hard' ? ' selected' : ''}>Hard</option>
                </select>
              </label>
              <label class="gs-field-col">
                <span class="gs-sub-label">Max Players</span>
                <input type="number" class="inp sm gs-host-maxp" min="2" max="20" value="${Math.max(2, Math.min(20, Number(d.maxPlayers) || 8))}" aria-label="Max players">
              </label>
              <label class="gs-field-col">
                <span class="gs-sub-label">Terrain</span>
                <select class="inp sm gs-host-wtype" aria-label="Terrain type">
                  ${['default', 'flat', 'amplified', 'largebiomes', 'skyblock', 'oneblock', 'pvp-arena', 'bridge-pvp'].map(v => {
                    const labels = { default: 'Default', flat: 'Flat', amplified: 'Amplified', largebiomes: 'Large Biomes', skyblock: 'SkyBlock 2.1', oneblock: 'OneBlock', 'pvp-arena': 'PvP Arena', 'bridge-pvp': 'Bridge PvP' };
                    return `<option value="${v}"${d.worldType === v ? ' selected' : ''}>${labels[v]}</option>`;
                  }).join('')}
                </select>
              </label>
            </div>

            <div class="gs-rd-block">
              <div class="gs-rd-head">
                <span class="gs-sub-label">Render Distance</span>
                <strong class="gs-rd-val">${rd} chunks</strong>
              </div>
              <input type="range" class="gs-rd-slider" min="2" max="16" step="1" value="${rd}" aria-label="Render distance in chunks">
              <div class="gs-rd-presets">
                <button type="button" class="gs-chip-btn${rd === 6 ? ' on' : ''}" data-rd="6">School PC (6)</button>
                <button type="button" class="gs-chip-btn${rd === 8 ? ' on' : ''}" data-rd="8">Balanced (8)</button>
                <button type="button" class="gs-chip-btn${rd === 12 ? ' on' : ''}" data-rd="12">Far (12)</button>
              </div>
            </div>

            <div class="gs-toggle-chips">
              <label class="gs-rule-chip${d.pvp ? ' on' : ''}">
                <input type="checkbox" class="gs-rule-chk" data-rule="pvp"${d.pvp ? ' checked' : ''}>
                <span>PvP</span>
              </label>
              <label class="gs-rule-chip${d.allowCheats ? ' on' : ''}">
                <input type="checkbox" class="gs-rule-chk" data-rule="allowCheats"${d.allowCheats ? ' checked' : ''}>
                <span>Allow Cheats</span>
              </label>
              <label class="gs-rule-chip${d.keepInventory ? ' on' : ''}">
                <input type="checkbox" class="gs-rule-chk" data-rule="keepInventory"${d.keepInventory ? ' checked' : ''}>
                <span>Keep Inventory</span>
              </label>
            </div>

            <div class="gs-sub-block">
              <div class="gs-sub-label">Mods for this world</div>
              ${nxRenderHostModChipsHtml()}
              <small class="gs-muted">Enabled mods are sent to friends with your invite.</small>
            </div>

            <input type="text" class="inp sm gs-mono" data-field="seed" value="${esc(d.seed)}" placeholder="World seed (optional)" aria-label="World seed" maxlength="64">
            <input type="text" class="inp sm" data-field="motd" value="${esc(d.motd)}" placeholder="Server MOTD (optional)" aria-label="Server MOTD" maxlength="80">
            ${worlds.length ? `<select class="inp sm gs-host-preset-sel" aria-label="Load saved preset">
                <option value="">Load saved preset…</option>
                ${worlds.map(w => `<option value="${esc(w.id)}">${esc(w.name)} (${esc(w.version || '1.8.8')})</option>`).join('')}
              </select>` : ''}
            <div class="gs-btn-row">
              <button type="button" class="btn sm gs-host-save-preset">Save as Preset</button>
              <button type="button" class="btn sm gs-skyblock-reset" title="Overwrite the saved world with a fresh copy">Reset Map</button>
            </div>
          </div>
        </details>`}
    </div>
  </div>`;
}

function nxRenderJoinPanelHtml() {
  return `<div class="gs-section gs-join-panel">
    <div class="gs-sec-head">
      <h4>Join by Code</h4>
      <button type="button" class="icon-btn gs-close-mode" aria-label="Close join panel" title="Close">${icon('x')}</button>
    </div>
    <div class="gs-card gs-form">
      <p class="gs-muted">Paste the invite your friend copied from Nexio. Version, mods and relay are matched automatically.</p>
      <input type="text" class="inp sm gs-mono" data-field="inviteInput" value="${esc(nxGamingDrafts.inviteInput)}" placeholder="Paste invite (NEXIO-MC1:…) or 5-letter code" aria-label="Invite or join code">
      <button type="button" class="btn primary wide gs-join-invite-btn">${icon('lanJoin')}Join Friend</button>
    </div>
  </div>`;
}

function nxRenderModsDrawerHtml() {
  const catalog = Array.isArray(nxEaglerModsState.catalog) ? nxEaglerModsState.catalog : [];
  const installed = Array.isArray(nxEaglerModsState.installed) ? nxEaglerModsState.installed : [];

  const installedByKey = new Map();
  installed.forEach(m => {
    if (!m) return;
    if (m.id) installedByKey.set(String(m.id), m);
    if (m.builtinId) installedByKey.set(String(m.builtinId), m);
  });

  const catalogIds = new Set(catalog.map(c => String(c?.id || '')));
  const customInstalled = installed.filter(m => {
    const id = String(m?.id || '');
    const bid = String(m?.builtinId || '');
    return !catalogIds.has(id) && !catalogIds.has(bid);
  });

  const enabledCount = installed.filter(m => m?.enabled !== false).length;
  const badgeText = installed.length ? `${enabledCount}/${installed.length} on` : '0 installed';

  let listHtml = '';
  if (nxEaglerModsState.loading && !nxEaglerModsState.loaded) {
    listHtml = `<p class="gs-muted" role="status">Loading mods…</p>`;
  } else if (nxEaglerModsState.error) {
    listHtml = `<p class="gs-muted">${esc(nxEaglerModsState.error)}</p>`;
  } else {
    const builtinHtml = catalog.map(c => {
      const id = String(c.id || '');
      const inst = installedByKey.get(id);
      if (inst) {
        const isOn = inst.enabled !== false;
        return `<div class="gs-mod-row">
          <div class="gs-mod-info">
            <div class="gs-mod-name-line">
              <strong>${esc(c.name || inst.name || id)}</strong>
              ${c.allVersions ? '<span class="gs-tag">All Versions</span>' : ''}
            </div>
            ${c.description ? `<small>${esc(c.description)}</small>` : ''}
          </div>
          <div class="gs-mod-actions">
            <button type="button" class="btn sm gs-mod-toggle${isOn ? ' on' : ''}" data-mod-id="${esc(inst.id)}" data-enabled="${isOn ? '1' : '0'}" aria-pressed="${isOn}">${isOn ? 'On' : 'Off'}</button>
            <button type="button" class="icon-btn gs-mod-remove" data-mod-id="${esc(inst.id)}" aria-label="Remove ${esc(c.name || id)}" title="Remove mod">${icon('trash')}</button>
          </div>
        </div>`;
      }
      return `<div class="gs-mod-row">
        <div class="gs-mod-info">
          <div class="gs-mod-name-line">
            <strong>${esc(c.name || id)}</strong>
            ${c.allVersions ? '<span class="gs-tag">All Versions</span>' : ''}
          </div>
          ${c.description ? `<small>${esc(c.description)}</small>` : ''}
        </div>
        <div class="gs-mod-actions">
          <button type="button" class="btn sm primary gs-mod-install-builtin" data-builtin-id="${esc(id)}">${icon('download')}Download</button>
        </div>
      </div>`;
    }).join('');

    const customHtml = customInstalled.map(m => {
      const isOn = m.enabled !== false;
      const srcTag = m.source === 'url' ? 'URL' : (m.source === 'file' ? 'File' : 'Custom');
      return `<div class="gs-mod-row">
        <div class="gs-mod-info">
          <div class="gs-mod-name-line">
            <strong>${esc(m.name || m.id || 'Custom Mod')}</strong>
            <span class="gs-tag">${esc(srcTag)}</span>
          </div>
          ${m.description ? `<small>${esc(m.description)}</small>` : ''}
        </div>
        <div class="gs-mod-actions">
          <button type="button" class="btn sm gs-mod-toggle${isOn ? ' on' : ''}" data-mod-id="${esc(m.id)}" data-enabled="${isOn ? '1' : '0'}" aria-pressed="${isOn}">${isOn ? 'On' : 'Off'}</button>
          <button type="button" class="icon-btn gs-mod-remove" data-mod-id="${esc(m.id)}" aria-label="Remove ${esc(m.name || m.id)}" title="Remove mod">${icon('trash')}</button>
        </div>
      </div>`;
    }).join('');

    listHtml = (builtinHtml || customHtml)
      ? `<div class="gs-mod-list">${builtinHtml}${customHtml}</div>`
      : `<p class="gs-muted">No mods available yet.</p>`;
  }

  const ver = nxEaglerProfilesState.selectedVersion || '1.8.8';
  const verLabel = ver === 'custom' ? 'All versions' : `MC ${ver}`;
  const isBrowse = nxModsView === 'browse';

  let browseHtml = '';
  if (isBrowse) {
    const ms = nxModrinthState;
    let mrList = '';
    if (ms.loading) {
      mrList = `<p class="gs-muted" role="status">Searching Modrinth for ${esc(verLabel)}…</p>`;
    } else if (ms.warning) {
      mrList = `<p class="gs-muted">${esc(ms.warning)}</p>`;
    } else if (!ms.loaded) {
      mrList = `<p class="gs-muted">Search Modrinth mods for ${esc(verLabel)}.</p>`;
    } else if (!ms.mods.length) {
      mrList = `<p class="gs-muted">No Modrinth mods found for ${esc(verLabel)}.</p>`;
    } else {
      mrList = `<div class="gs-mod-list">${ms.mods.map(m => {
        const iconUrl = nxSafeHttpUrl(m.iconUrl);
        return `<div class="gs-mod-row">
          ${iconUrl ? `<img class="gs-mr-ico" src="${esc(iconUrl)}" alt="" width="28" height="28" style="border-radius:6px;object-fit:cover;flex-shrink:0">` : ''}
          <div class="gs-mod-info">
            <div class="gs-mod-name-line">
              <strong>${esc(m.title)}</strong>
              <span class="gs-tag">${esc(m.downloadsText || '')}</span>
            </div>
            <small>${esc(m.description || '')}</small>
          </div>
          <div class="gs-mod-actions">
            <button type="button" class="btn sm primary gs-mr-dl" data-mr-slug="${esc(m.slug)}" data-mr-title="${esc(m.title)}" title="Install mod for ${esc(verLabel)}">${(nxEaglerModsState.installed || []).some(im => im.modrinthSlug === m.slug) ? 'Installed ✓' : icon('download')}</button>
            <button type="button" class="icon-btn gs-mr-open" data-mr-url="${esc(m.url)}" title="Open on Modrinth">${icon('globe')}</button>
          </div>
        </div>`;
      }).join('')}</div>`;
    }
    browseHtml = `<div class="gs-inline-row">
        <input type="search" class="inp sm" data-field="modrinthQuery" value="${esc(nxGamingDrafts.modrinthQuery)}" placeholder="Search Modrinth (${esc(verLabel)})…" aria-label="Search Modrinth mods">
        <button type="button" class="btn sm primary gs-mr-search">Search</button>
      </div>
      ${mrList}`;
  }

  return `<details class="gs-drawer" data-drawer="mods"${nxGamingDrawers.mods ? ' open' : ''}>
    <summary class="gs-drawer-sum">
      <span class="gs-drawer-title">${icon('puzzle')}<span>Mods</span></span>
      <span class="gs-drawer-meta">${esc(badgeText)}</span>
    </summary>
    <div class="gs-drawer-body">
      <div class="gs-seg" role="tablist" aria-label="Mods view">
        <button type="button" class="gs-seg-btn${!isBrowse ? ' on' : ''}" role="tab" aria-selected="${!isBrowse}" data-mods-view="installed">Installed (${installed.length})</button>
        <button type="button" class="gs-seg-btn${isBrowse ? ' on' : ''}" role="tab" aria-selected="${isBrowse}" data-mods-view="browse">Modrinth · ${esc(verLabel)}</button>
      </div>
      ${isBrowse ? browseHtml : `${listHtml}
      <details class="gs-adv-details" data-drawer="modsCustom"${nxGamingDrawers.modsCustom ? ' open' : ''}>
        <summary class="gs-adv-sum">Add custom .js mod or URL</summary>
        <div class="gs-adv-body">
          <div class="gs-inline-row">
            <input type="url" class="inp sm" data-field="modUrl" value="${esc(nxGamingDrafts.modUrl)}" placeholder="https://…/mod.js" aria-label="Install mod from URL">
            <button type="button" class="btn sm primary gs-mod-install-url">Install</button>
          </div>
          <button type="button" class="btn sm wide gs-mod-import-file">${icon('upload')}Import .js file…</button>
        </div>
      </details>`}
    </div>
  </details>`;
}

function nxRenderModrinthDrawerHtml() {
  const ms = nxModrinthState;
  const ver = nxEaglerProfilesState.selectedVersion || '1.12.2';
  const verLabel = ver === 'custom' ? 'All versions' : `MC ${ver}`;

  let listHtml = '';
  if (ms.loading) {
    listHtml = `<p class="gs-muted" role="status">Searching Modrinth for ${esc(verLabel)}…</p>`;
  } else if (ms.warning) {
    listHtml = `<p class="gs-muted">${esc(ms.warning)}</p>`;
  } else if (!ms.loaded) {
    listHtml = `<p class="gs-muted">Click Search to browse Modrinth mods for ${esc(verLabel)}.</p>`;
  } else if (!ms.mods.length) {
    listHtml = `<p class="gs-muted">No Modrinth mods found for ${esc(verLabel)}.</p>`;
  } else {
    listHtml = `<div class="gs-mod-list">${ms.mods.map(m => {
      const iconUrl = nxSafeHttpUrl(m.iconUrl);
      return `<div class="gs-mod-row">
        ${iconUrl ? `<img class="gs-mr-ico" src="${esc(iconUrl)}" alt="" width="28" height="28" style="border-radius:6px;object-fit:cover;flex-shrink:0">` : ''}
        <div class="gs-mod-info">
          <div class="gs-mod-name-line">
            <strong>${esc(m.title)}</strong>
            <span class="gs-tag">${esc(m.downloadsText || '')}</span>
          </div>
          <small>${esc(m.description || '')}</small>
        </div>
        <div class="gs-mod-actions">
          <button type="button" class="btn sm primary gs-mr-dl" data-mr-slug="${esc(m.slug)}" data-mr-title="${esc(m.title)}" title="Install mod for ${esc(verLabel)}">${(nxEaglerModsState.installed || []).some(im => im.modrinthSlug === m.slug) ? 'Installed ✓' : icon('download')}</button>
          <button type="button" class="icon-btn gs-mr-open" data-mr-url="${esc(m.url)}" title="Open on Modrinth">${icon('globe')}</button>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  return `<details class="gs-drawer" data-drawer="modrinth"${nxGamingDrawers.modrinth ? ' open' : ''}>
    <summary class="gs-drawer-sum">
      <span class="gs-drawer-title">${icon('search')}<span>Modrinth Mods</span></span>
      <span class="gs-drawer-meta">${esc(verLabel)}</span>
    </summary>
    <div class="gs-drawer-body">
      <div class="gs-inline-row">
        <input type="search" class="inp sm" data-field="modrinthQuery" value="${esc(nxGamingDrafts.modrinthQuery)}" placeholder="Search Modrinth (${esc(verLabel)})…" aria-label="Search Modrinth mods">
        <button type="button" class="btn sm primary gs-mr-search">Search</button>
      </div>
      <small class="gs-muted" style="display:block;margin:4px 0 6px">Modrinth .jar mods are for Minecraft / Eaglercraft Java servers. Browser-native JS mods (including SkyBlock Co-op Pack) are in Client Mods above.</small>
      ${listHtml}
    </div>
  </details>`;
}

function nxRenderServersDrawerHtml() {
  const ps = nxEaglerProfilesState;
  const servers = ps.servers || [];
  const worlds = ps.worlds || [];
  const total = servers.length + worlds.length;

  const serversHtml = servers.length
    ? servers.map(srv => `<div class="gs-mod-row">
        <div class="gs-mod-info">
          <div class="gs-mod-name-line">
            <strong>${esc(srv.name)}</strong>
            <span class="gs-tag">${esc(srv.version || '1.8.8')}</span>
          </div>
          <small class="gs-mono">${esc(srv.address)}</small>
        </div>
        <div class="gs-mod-actions">
          <button type="button" class="btn sm primary gs-srv-join" data-srv-id="${esc(srv.id)}">Join</button>
          <button type="button" class="icon-btn gs-srv-del" data-srv-id="${esc(srv.id)}" title="Remove server">${icon('trash')}</button>
        </div>
      </div>`).join('')
    : `<p class="gs-muted">No saved servers yet. Add any wss:// or LAN ws:// Eaglercraft server below.</p>`;

  const worldsHtml = worlds.length
    ? worlds.map(w => `<div class="gs-mod-row">
        <div class="gs-mod-info">
          <div class="gs-mod-name-line">
            <strong>${esc(w.name)}</strong>
            <span class="gs-tag">${esc(w.version || '1.8.8')}</span>
          </div>
          <small>${esc(w.gamemode)} · ${esc(w.difficulty)} · ${esc(w.maxPlayers)}p${w.allowCheats ? ' · cheats' : ''}</small>
        </div>
        <div class="gs-mod-actions">
          <button type="button" class="btn sm gs-world-use" data-world-id="${esc(w.id)}">Use</button>
          <button type="button" class="icon-btn gs-world-del" data-world-id="${esc(w.id)}" title="Remove preset">${icon('trash')}</button>
        </div>
      </div>`).join('')
    : `<p class="gs-muted">No saved world presets yet.</p>`;

  return `<details class="gs-drawer" data-drawer="servers"${nxGamingDrawers.servers ? ' open' : ''}>
    <summary class="gs-drawer-sum">
      <span class="gs-drawer-title">${icon('globe')}<span>Servers &amp; Worlds</span></span>
      <span class="gs-drawer-meta">${total} saved</span>
    </summary>
    <div class="gs-drawer-body">
      <div class="gs-sub-block">
        <div class="gs-sub-label">Saved Multiplayer Servers</div>
        <div class="gs-mod-list">${serversHtml}</div>
        <div class="gs-form" style="margin-top:6px">
          <input type="text" class="inp sm" data-field="serverName" value="${esc(nxGamingDrafts.serverName)}" placeholder="Server name (e.g. ArchMC)" aria-label="Server name" maxlength="40">
          <div class="gs-inline-row">
            <input type="text" class="inp sm gs-mono" data-field="serverAddr" value="${esc(nxGamingDrafts.serverAddr)}" placeholder="wss://mc.example.com" aria-label="Server WebSocket address">
            <button type="button" class="btn sm primary gs-srv-add">Add</button>
          </div>
        </div>
      </div>
      <div class="gs-sub-block">
        <div class="gs-sub-label">World Hosting Presets</div>
        <div class="gs-mod-list">${worldsHtml}</div>
        <div class="gs-form" style="margin-top:6px">
          <input type="text" class="inp sm" data-field="presetName" value="${esc(nxGamingDrafts.presetName)}" placeholder="Preset name (e.g. Hardcore SMP)" aria-label="World preset name" maxlength="40">
          <div class="gs-inline-row">
            <select class="inp sm gs-preset-gm" aria-label="Gamemode">
              <option value="survival">Survival</option>
              <option value="creative">Creative</option>
              <option value="adventure">Adventure</option>
            </select>
            <select class="inp sm gs-preset-diff" aria-label="Difficulty">
              <option value="normal" selected>Normal</option>
              <option value="peaceful">Peaceful</option>
              <option value="easy">Easy</option>
              <option value="hard">Hard</option>
            </select>
            <button type="button" class="btn sm primary gs-world-add">Save</button>
          </div>
        </div>
      </div>
    </div>
  </details>`;
}

function nxRenderRobloxAvatarHtml(userOrFriend, sizeClass = '') {
  const name = userOrFriend?.displayName || userOrFriend?.name || '?';
  const avatarUrl = nxSafeHttpUrl(userOrFriend?.avatar || userOrFriend?.avatarUrl || userOrFriend?.thumbnailUrl || '');
  const initials = nxInitials(name);
  if (avatarUrl) {
    return `<span class="gs-avatar ${sizeClass}">
      <img src="${esc(avatarUrl)}" alt="" loading="lazy" data-fallback="${esc(initials)}">
      <span class="gs-avatar-fb" aria-hidden="true">${esc(initials)}</span>
    </span>`;
  }
  return `<span class="gs-avatar ${sizeClass} is-fb" aria-hidden="true">
    <span class="gs-avatar-fb">${esc(initials)}</span>
  </span>`;
}

function nxRenderRobloxTabHtml() {
  const rs = nxRobloxState;

  if (rs.loading && !rs.loaded) {
    return `<div class="gs-card gs-empty-card">
      <p class="gs-muted" role="status">Checking Roblox session…</p>
    </div>`;
  }

  if (!rs.signedIn) {
    return `<div class="gs-card gs-hero gs-rbx-signin">
      <div class="gs-hero-head">
        ${icon('roblox')}
        <div>
          <h3>Roblox Friends</h3>
          <p class="gs-muted">Sign in to Roblox in Nexio to see who is online and join friends' games in one click.</p>
        </div>
      </div>
      ${rs.warning ? `<p class="gs-rbx-note">${esc(rs.warning)}</p>` : ''}
      ${rs.error ? `<p class="gs-rbx-note err">${esc(rs.error)}</p>` : ''}
      <div class="gs-btn-row">
        <button type="button" class="btn primary gs-rbx-login-btn">${icon('user')}Sign in to Roblox</button>
        <button type="button" class="btn sm gs-rbx-refresh-btn"${rs.loading ? ' disabled' : ''}>${icon('reload')}${rs.loading ? 'Checking…' : 'Refresh'}</button>
      </div>
    </div>`;
  }

  const friends = Array.isArray(rs.friends) ? rs.friends : [];
  const inGame = [];
  const inStudio = [];
  const online = [];
  const offline = [];

  friends.forEach((f, idx) => {
    const item = { f, idx };
    const bucket = nxRobloxFriendBucket(f);
    if (bucket === 'inGame') inGame.push(item);
    else if (bucket === 'inStudio') inStudio.push(item);
    else if (bucket === 'online') online.push(item);
    else offline.push(item);
  });

  const c = rs.counts || { inGame: inGame.length, inStudio: inStudio.length, online: online.length, offline: offline.length };
  const onlineTotal = (c.inGame || 0) + (c.inStudio || 0) + (c.online || 0);
  const countParts = [`${c.inGame || 0} in game`, `${onlineTotal} online`];
  if (c.inStudio > 0) countParts.push(`${c.inStudio} in studio`);

  const userDisplay = rs.user?.displayName || rs.user?.name || 'Roblox Player';
  const userHandle = rs.user?.name && rs.user?.displayName && rs.user.name !== rs.user.displayName
    ? `@${rs.user.name}` : '';

  const inGameHtml = inGame.length
    ? `<div class="gs-section">
        <div class="gs-sec-head">
          <h4>In Game</h4>
          <span class="gs-count">${inGame.length}</span>
        </div>
        <div class="gs-peer-list">
          ${inGame.map(({ f, idx }) => {
            const dName = f.displayName || f.name || 'Friend';
            const game = f.gameName || f.lastLocation || 'Playing Roblox';
            return `<div class="gs-peer gs-rbx-ingame">
              <div class="gs-rbx-row">
                ${nxRenderRobloxAvatarHtml(f)}
                <div class="gs-peer-info">
                  <strong>${esc(dName)}</strong>
                  <small class="gs-rbx-game" title="${esc(game)}">${esc(game)}</small>
                </div>
                <button type="button" class="btn sm primary gs-rbx-join" data-friend-idx="${idx}">Join</button>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>`
    : '';

  const activeOthers = [...inStudio, ...online];
  const onlineHtml = activeOthers.length
    ? `<div class="gs-section">
        <div class="gs-sec-head">
          <h4>Online &amp; Studio</h4>
          <span class="gs-count">${activeOthers.length}</span>
        </div>
        <div class="gs-peer-list">
          ${activeOthers.map(({ f }) => {
            const dName = f.displayName || f.name || 'Friend';
            const isStudio = nxRobloxFriendBucket(f) === 'inStudio';
            const statusText = isStudio ? (f.lastLocation || 'In Studio') : 'Online';
            return `<div class="gs-peer gs-peer-row gs-rbx-compact">
              ${nxRenderRobloxAvatarHtml(f, 'sm')}
              <span class="gs-dot ${isStudio ? 'studio' : 'rbx-online'}" aria-hidden="true"></span>
              <span class="gs-peer-name">${esc(dName)}</span>
              <span class="gs-peer-status">${esc(statusText)}</span>
            </div>`;
          }).join('')}
        </div>
      </div>`
    : '';

  const offlineHtml = offline.length
    ? `<details class="gs-drawer gs-rbx-offline" data-drawer="robloxOffline"${nxGamingDrawers.robloxOffline ? ' open' : ''}>
        <summary class="gs-drawer-sum">
          <span class="gs-drawer-title"><span class="gs-dot" aria-hidden="true"></span><span>Offline</span></span>
          <span class="gs-drawer-meta">${offline.length}</span>
        </summary>
        <div class="gs-drawer-body gs-rbx-offline-list">
          ${offline.map(({ f }) => {
            const dName = f.displayName || f.name || 'Friend';
            return `<div class="gs-rbx-offline-row">
              ${nxRenderRobloxAvatarHtml(f, 'xs')}
              <span class="gs-peer-name">${esc(dName)}</span>
            </div>`;
          }).join('')}
        </div>
      </details>`
    : '';

  const emptyFriendsHtml = !friends.length
    ? `<div class="gs-empty">
        <p>No Roblox friends found.</p>
        <small>Add friends on Roblox and they'll appear here automatically.</small>
      </div>`
    : '';

  return `<div class="gs-card gs-hero gs-rbx-user-card">
      <div class="gs-rbx-user-row">
        ${nxRenderRobloxAvatarHtml(rs.user || { displayName: userDisplay })}
        <div class="gs-peer-info">
          <strong>${esc(userDisplay)}</strong>
          ${userHandle ? `<small>${esc(userHandle)}</small>` : `<small>${esc(countParts.join(' · '))}</small>`}
        </div>
        <button type="button" class="icon-btn gs-rbx-refresh-btn" title="Refresh Roblox friends" aria-label="Refresh Roblox friends"${rs.loading ? ' disabled' : ''}>${icon('reload')}</button>
      </div>
      ${userHandle ? `<div class="gs-rbx-counts">${esc(countParts.join(' · '))}</div>` : ''}
      ${rs.warning ? `<p class="gs-rbx-note">${esc(rs.warning)}</p>` : ''}
      ${rs.error ? `<p class="gs-rbx-note err">${esc(rs.error)}</p>` : ''}
    </div>
    ${inGameHtml}
    ${onlineHtml}
    ${emptyFriendsHtml}
    ${offlineHtml}`;
}

/* ------------------------------------------------------------ main sidebar render */
function nxRenderGamingSidebar(panel, { resetScroll = false } = {}) {
  if (!panel) return;
  const focusSnap = nxCaptureSidebarFocus(panel);
  const prevScroll = resetScroll ? 0 : ($('.gs-scroll', panel)?.scrollTop || 0);
  const st = nxEaglerState;
  const tabsHtml = nxRenderTabBarHtml();

  const wireTabsAndFooter = () => {
    $$('.gs-tab', panel).forEach(btn => {
      btn.onclick = () => nxSetGamingTab(btn.dataset.tab);
    });
    const openBeta = $('.gs-open-beta', panel);
    if (openBeta) openBeta.onclick = () => openPage('settings', 'beta');

    $$('details[data-drawer]', panel).forEach(det => {
      det.addEventListener('toggle', () => {
        nxGamingDrawers[det.dataset.drawer] = det.open;
      });
    });

    $$('.gs-avatar img', panel).forEach(img => {
      img.addEventListener('error', () => {
        img.parentElement?.classList.add('is-fb');
        img.remove();
      });
    });

    const scrollEl = $('.gs-scroll', panel);
    if (scrollEl && prevScroll > 0) scrollEl.scrollTop = prevScroll;
  };

  /* ---- Roblox Friends tab ---- */
  if (nxGamingTab === 'roblox') {
    panel.innerHTML = `${tabsHtml}
      <div class="gs-scroll">${nxRenderRobloxTabHtml()}</div>
      <footer class="gs-footer">
        <button type="button" class="btn sm wide gs-open-beta">${icon('settings')}Beta Settings</button>
      </footer>`;

    wireTabsAndFooter();

    const loginBtn = $('.gs-rbx-login-btn', panel);
    if (loginBtn) {
      loginBtn.onclick = () => {
        createTab(ROBLOX_LOGIN_URL, { afterActive: true });
        toast('Sign in to Roblox, then click Refresh in Gaming sidebar.');
      };
    }

    const refreshBtn = $('.gs-rbx-refresh-btn', panel);
    if (refreshBtn) {
      refreshBtn.onclick = () => nxFetchRobloxFriends(true);
    }

    $$('.gs-rbx-join', panel).forEach(btn => {
      btn.onclick = () => {
        const f = nxRobloxState.friends[+btn.dataset.friendIdx];
        if (!f) return;
        const joinUrl = nxSafeHttpUrl(f.joinUrl)
          || (f.id ? `https://www.roblox.com/users/${encodeURIComponent(String(f.id))}/profile` : '');
        if (!joinUrl) return toast('No join link available for this friend.', 'err');
        createTab(joinUrl, { afterActive: true });
        toast(`Joining ${f.displayName || f.name || 'friend'}${f.gameName ? ` in ${f.gameName}` : ''}…`, 'ok');
      };
    });
    return;
  }

  /* ---- Eaglercraft 1.8.8 tab ---- */
  if (!st) {
    panel.innerHTML = `${tabsHtml}
      <div class="gs-scroll">
        <div class="gs-card gs-empty-card">
          <p class="gs-muted" role="status">Loading Gaming hub…</p>
        </div>
      </div>`;
    wireTabsAndFooter();
    return;
  }

  if (!st.installed) {
    panel.innerHTML = `${tabsHtml}
      <div class="gs-scroll">
        <div class="gs-card gs-hero">
          <div class="gs-hero-head">
            ${icon('gamepad')}
            <div>
              <h3>Eaglercraft 1.8.8 LAN</h3>
              <p class="gs-muted">Play Minecraft 1.8.8 in Nexio and join friends on your local network in one click.</p>
            </div>
          </div>
          <button type="button" class="btn primary wide gs-install-btn">${icon('download')}Download &amp; Enable Addon</button>
        </div>
      </div>
      <footer class="gs-footer">
        <button type="button" class="btn sm wide gs-open-beta">${icon('settings')}Beta Settings</button>
      </footer>`;

    wireTabsAndFooter();
    $('.gs-install-btn', panel).onclick = async () => {
      const btn = $('.gs-install-btn', panel);
      btn.disabled = true;
      try {
        const next = await api.eagler.install();
        nxApplyEaglerState(next);
        nxFetchEaglerMods(false);
        toast('Eaglercraft 1.8.8 LAN Addon enabled!', 'ok');
      } catch {
        btn.disabled = false;
        toast('Could not install addon.', 'err');
      }
    };
    return;
  }

  const peers = nxSortedPeers(st.peers);
  const relays = nxNormalizeRelayHealth(st);
  const directPeers = nxNormalizeDirectPeers(st);
  const isHosting = st.presence?.status === 'hosting';
  const showHostPanel = isHosting || nxGamingMode === 'host';
  const showJoinPanel = nxGamingMode === 'join';
  const selVer = nxEaglerProfilesState.selectedVersion || '1.8.8';
  const selVerShort = nxFormatVersionShort(selVer);
  const versionPills = nxGetVersionPills();
  const isCustomVer = selVer === 'custom';
  const customUrlVal = nxGamingDrafts.customUrl || nxEaglerProfilesState.customUrls?.custom || st.localClientFile || (isCustomVer ? st.clientUrl : '') || '';
  const localFileLabel = nxShortFileName(st.localClientFile);

  const lanLabel = st.noAdminMode
    ? 'School Mode (Port 443)'
    : (st.lanActive ? `LAN active · ${peers.length} online` : 'LAN paused (proxy active)');
  const lanPillCls = (st.lanActive || st.noAdminMode) ? 'active' : 'paused';
  const lanDotCls = (st.lanActive || st.noAdminMode) ? 'online' : 'paused';

  const peersHtml = peers.length
    ? peers.map((p, idx) => {
        if (p.status === 'hosting') {
          return `<div class="gs-peer gs-peer-host" data-peer-idx="${idx}">
            <div class="gs-peer-top">
              <span class="gs-dot hosting" aria-hidden="true"></span>
              <div class="gs-peer-info">
                <strong>${esc(p.worldName || 'Shared World')}</strong>
                <small>${esc(p.player || 'Player')}${p.version ? ` · ${esc(p.version)}` : ''}</small>
              </div>
              <button type="button" class="btn sm primary gs-peer-join" data-peer-idx="${idx}">Join</button>
            </div>
            ${p.joinCode ? `<div class="gs-peer-meta"><span class="gs-code-pill">${esc(p.joinCode)}</span></div>` : ''}
          </div>`;
        }
        const statusText = p.status === 'playing' ? `Playing ${p.version || 'MC'}` : 'Online';
        return `<div class="gs-peer gs-peer-row">
          <span class="gs-dot ${p.status === 'playing' ? 'playing' : 'online'}" aria-hidden="true"></span>
          <span class="gs-peer-name">${esc(p.player || 'Player')}</span>
          <span class="gs-peer-status">${esc(statusText)}</span>
        </div>`;
      }).join('')
    : `<div class="gs-empty">
        <p>No friends found on your LAN yet.</p>
        <small>${st.noAdminMode ? 'No-Admin School Mode uses Room Codes & Port 443 Relays — share or paste a code above.' : 'Open Nexio on another device on the same Wi-Fi, or share a Room Code above.'}</small>
      </div>`;

  const versionGridHtml = `<div class="gs-ver-wrap">
      <div class="gs-ver-grid gs-ver-compact" role="radiogroup" aria-label="Minecraft version">
        ${versionPills.map(v => {
          const active = selVer === v.id;
          return `<button type="button" class="gs-ver-pill${active ? ' on' : ''}" role="radio" aria-checked="${active}" data-ver-id="${esc(v.id)}" title="${esc(v.label)}">
            <span class="gs-ver-num">${esc(v.title)}</span>
          </button>`;
        }).join('')}
      </div>
      ${isCustomVer ? `<div class="gs-custom-build">
        <div class="gs-inline-row">
          <input type="url" class="inp sm gs-mono" data-field="customUrl" value="${esc(customUrlVal)}" placeholder="https://…/eaglercraft/ or custom build URL" aria-label="Custom Eaglercraft URL">
          <button type="button" class="btn sm gs-custom-pick-html" title="Pick offline .html build">Pick .html</button>
        </div>
        ${st.localClientFile ? `<small class="gs-cache-note">Using local file: <span class="gs-mono">${esc(localFileLabel)}</span></small>` : ''}
      </div>` : ''}
    </div>`;

  panel.innerHTML = `${tabsHtml}
  <div class="gs-scroll">
    ${nxRenderWarningsHtml(st)}

    <div class="gs-card gs-hero">
      <label class="gs-name-row">
        <span class="gs-name-lbl">Player</span>
        <input type="text" class="inp sm gs-name-inp" data-field="playerName" value="${esc(st.playerName || '')}" placeholder="Player name" aria-label="Player name" maxlength="24">
      </label>

      ${versionGridHtml}

      <div class="gs-action-pair">
        <button type="button" class="btn primary gs-mode-host-btn${showHostPanel ? ' active' : ''}" aria-expanded="${showHostPanel}">
          ${icon('lanHost')}<span>${isHosting ? 'Hosting' : 'Host World'}</span>
        </button>
        <button type="button" class="btn gs-mode-join-btn${showJoinPanel ? ' active' : ''}" aria-expanded="${showJoinPanel}">
          ${icon('lanJoin')}<span>Join Friend</span>
        </button>
      </div>

      <button type="button" class="btn sm wide gs-play-btn">${icon('play')}Play Solo · MC ${esc(selVerShort)}</button>
    </div>

    ${showHostPanel ? nxRenderHostPanelHtml(st, isHosting) : ''}
    ${showJoinPanel ? nxRenderJoinPanelHtml() : ''}

    ${peers.length ? `<div class="gs-section">
      <div class="gs-sec-head">
        <h4>Friends on LAN</h4>
        <span class="gs-count">${peers.length}</span>
      </div>
      <div class="gs-peer-list">${peersHtml}</div>
    </div>` : ''}

    ${nxRenderModsDrawerHtml()}
    ${nxRenderServersDrawerHtml()}
    ${nxRenderNetworkDrawerHtml(st)}
  </div>
  <footer class="gs-footer">
    <button type="button" class="btn sm wide gs-open-beta">${icon('settings')}Beta Settings</button>
  </footer>`;

  wireTabsAndFooter();

  // Warnings Check & Auto-Fix button
  const diagBtn = $('.gs-diagnose-btn', panel);
  if (diagBtn) diagBtn.onclick = () => nxRunEaglerDiagnose(diagBtn);

  // Wire Version Choice Menu pills
  $$('.gs-ver-pill', panel).forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.verId;
      if (!id) return;
      if (id !== nxEaglerProfilesState.selectedVersion) {
        await nxSwitchEaglerVersion(id);
      }
      if (id !== 'custom' || nxGamingDrafts.customUrl || nxEaglerState?.localClientFile) {
        nxLaunchEaglercraft({ forceNavigate: true });
      }
    };
  });

  // Wire Custom build URL + Pick .html
  const customUrlInp = $('[data-field="customUrl"]', panel);
  if (customUrlInp) {
    customUrlInp.addEventListener('input', () => { nxGamingDrafts.customUrl = customUrlInp.value; });
    const saveCustomUrl = async () => {
      const url = customUrlInp.value.trim();
      if (!url) return;
      try {
        if (api.eagler?.setVersionUrl) {
          const res = await api.eagler.setVersionUrl('custom', url).catch(() => null);
          if (res?.customUrls) nxEaglerProfilesState.customUrls = res.customUrls;
        }
        const next = await api.eagler.configure({ clientUrl: url, localClientFile: '' });
        nxApplyEaglerState(next);
        toast('Custom Eaglercraft URL saved.', 'ok');
      } catch {
        toast('Could not save custom URL.', 'err');
      }
    };
    customUrlInp.addEventListener('change', saveCustomUrl);
    customUrlInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); customUrlInp.blur(); } });
  }
  const customPickBtn = $('.gs-custom-pick-html', panel);
  if (customPickBtn) {
    customPickBtn.onclick = async () => {
      if (!api.eagler?.pickClientFile) return toast('Local .html picker is unavailable.', 'err');
      try {
        const fileUrl = await api.eagler.pickClientFile();
        if (!fileUrl) return;
        nxGamingDrafts.customUrl = fileUrl;
        if (api.eagler?.setVersionUrl) {
          await api.eagler.setVersionUrl('custom', fileUrl).catch(() => null);
        }
        const next = await api.eagler.configure({ localClientFile: fileUrl });
        nxApplyEaglerState(next);
        toast('Custom .html build loaded!', 'ok');
      } catch {
        toast('Could not pick local .html file.', 'err');
      }
    };
  }

  // Wire 2-Button Host / Join System
  const hostModeBtn = $('.gs-mode-host-btn', panel);
  if (hostModeBtn) {
    hostModeBtn.onclick = () => {
      if (isHosting) {
        nxGamingMode = 'host';
        $('.gs-host-panel', panel)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return;
      }
      nxGamingMode = nxGamingMode === 'host' ? 'none' : 'host';
      nxRenderGamingSidebar(panel);
      if (nxGamingMode === 'host') {
        $('[data-field="worldName"]', panel)?.focus();
      }
    };
  }
  const joinModeBtn = $('.gs-mode-join-btn', panel);
  if (joinModeBtn) {
    joinModeBtn.onclick = () => {
      nxGamingMode = nxGamingMode === 'join' ? 'none' : 'join';
      nxRenderGamingSidebar(panel);
      if (nxGamingMode === 'join') {
        $('[data-field="inviteInput"]', panel)?.focus();
      }
    };
  }
  $$('.gs-close-mode', panel).forEach(btn => {
    btn.onclick = () => {
      nxGamingMode = 'none';
      nxRenderGamingSidebar(panel);
    };
  });

  // Wire hero controls
  const nameInp = $('[data-field="playerName"]', panel);
  const savePlayerName = () => {
    const val = nameInp.value.trim();
    if (!val || val === st.playerName) return;
    api.eagler.configure({ playerName: val }).then(nxApplyEaglerState).catch(() => toast('Could not update player name.', 'err'));
  };
  nameInp.addEventListener('blur', savePlayerName);
  nameInp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); nameInp.blur(); }
  });

  $('.gs-play-btn', panel).onclick = () => nxLaunchEaglercraft();

  // Wire peer Join buttons (auto-switch version if host is on a different version)
  $$('.gs-peer-join', panel).forEach(btn => {
    btn.onclick = async () => {
      const p = peers[+btn.dataset.peerIdx];
      if (!p) return;
      if (p.version && p.version !== nxEaglerProfilesState.selectedVersion) {
        await nxSwitchEaglerVersion(p.version, { silent: true });
        toast(`Switched to Eaglercraft ${nxFormatVersionShort(p.version)} to match host`, 'ok');
      }
      nxLaunchEaglercraft({
        joinCode: p.joinCode,
        relayUrl: p.relayUrl,
        worldName: p.worldName,
        hostName: p.player
      });
    };
  });

  // Wire Host & Configure World / Active Room Code Card
  if (isHosting) {
    $('.gs-copy-invite', panel).onclick = async () => {
      let inviteStr = nxActiveInvite || st.invite;
      if (!inviteStr && api.eagler?.createInvite) {
        const res = await api.eagler.createInvite({
          worldName: st.presence?.worldName || 'Shared World',
          joinCode: st.presence?.joinCode || '',
          relayUrl: st.presence?.relayUrl || st.relayUrl,
          version: st.presence?.version || nxActiveHostMeta?.version || nxEaglerProfilesState.selectedVersion,
          worldType: st.presence?.worldType || nxActiveHostMeta?.worldType || '',
          mods: st.presence?.mods || nxActiveHostMeta?.mods || []
        }).catch(() => null);
        if (res?.ok && res.invite) {
          inviteStr = res.invite;
          nxActiveInvite = res.invite;
        }
      }
      if (!inviteStr) return toast('No invite available to copy.', 'err');
      const ok = await nxCopyText(inviteStr);
      toast(ok ? 'Invite copied! Send it to friends to join.' : 'Could not copy invite.', ok ? 'ok' : 'err');
    };
    const copyCmdsBtn = $('.gs-copy-cmds', panel);
    if (copyCmdsBtn) {
      copyCmdsBtn.onclick = async () => {
        const cmds = nxBuildSetupCommands(nxActiveHostMeta || st.presence || {});
        const ok = await nxCopyText(cmds);
        toast(ok ? 'Setup commands copied! Paste in Minecraft chat.' : 'Could not copy setup commands.', ok ? 'ok' : 'err');
      };
    }
    $('.gs-copy-code', panel).onclick = async () => {
      const code = st.presence?.joinCode;
      if (!code) return toast('No join code set.', 'err');
      const ok = await nxCopyText(code);
      toast(ok ? `5-letter code ${code} copied!` : 'Could not copy join code.', ok ? 'ok' : 'err');
    };
    $('.gs-stop-host', panel).onclick = async () => {
      try {
        nxActiveInvite = '';
        nxActiveHostMeta = null;
        nxHostStage = 'setup';
        nxGamingMode = 'none';
        const next = await api.eagler.setPresence({ status: 'online' });
        nxApplyEaglerState(next);
        toast('Stopped hosting world.');
      } catch {
        toast('Could not stop hosting.', 'err');
      }
    };
  } else if (showHostPanel) {
    const worldInp = $('[data-field="worldName"]', panel);
    const codeInp = $('[data-field="joinCode"]', panel);
    const seedInp = $('[data-field="seed"]', panel);
    const motdInp = $('[data-field="motd"]', panel);
    const launchHostBtn = $('.gs-launch-host-btn', panel);
    if (worldInp) {
      worldInp.addEventListener('input', () => {
        nxGamingDrafts.worldName = worldInp.value;
        if (launchHostBtn && nxHostStage !== 'waiting') {
          launchHostBtn.disabled = !worldInp.value.trim();
        }
      });
    }
    if (codeInp) codeInp.addEventListener('input', () => { nxGamingDrafts.joinCode = codeInp.value; });
    if (seedInp) seedInp.addEventListener('input', () => { nxGamingDrafts.seed = seedInp.value; });
    if (motdInp) motdInp.addEventListener('input', () => { nxGamingDrafts.motd = motdInp.value; });

    const selectWorldType = async type => {
      if (!type) return;
      nxGamingDrafts.worldType = type;
      if (type === 'flat') nxGamingDrafts.gamemode = 'creative';
      else if (['default', 'skyblock', 'oneblock', 'pvp-arena', 'bridge-pvp'].includes(type)) nxGamingDrafts.gamemode = 'survival';

      // Keep skyblock-pack mod strictly in sync with SkyBlock/OneBlock world types so picking Survival never leaves SkyBlock mode on.
      const isSkyBlockType = type === 'skyblock' || type === 'oneblock';
      const sbMod = (nxEaglerModsState.installed || []).find(m => m.id === 'skyblock-pack');
      if (isSkyBlockType) {
        if (!sbMod && api.eagler?.modsInstallBuiltin) {
          const res = await api.eagler.modsInstallBuiltin('skyblock-pack').catch(() => null);
          if (res?.list) nxEaglerModsState = res.list;
        } else if (sbMod && !sbMod.enabled && api.eagler?.modsToggle) {
          const res = await api.eagler.modsToggle('skyblock-pack', true).catch(() => null);
          if (!nxApplyModsResult(res)) await nxFetchEaglerMods(true);
        }
      } else if (sbMod && sbMod.enabled && api.eagler?.modsToggle) {
        const res = await api.eagler.modsToggle('skyblock-pack', false).catch(() => null);
        if (!nxApplyModsResult(res)) await nxFetchEaglerMods(true);
      }
      if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
    };

    $$('.gs-wtile', panel).forEach(tile => {
      tile.onclick = () => selectWorldType(tile.dataset.wtype);
    });

    const hostBackBtn = $('.gs-host-back', panel);
    if (hostBackBtn) {
      hostBackBtn.onclick = () => {
        nxHostStage = 'setup';
        nxRenderGamingSidebar(panel);
      };
    }

    // Render Distance slider & preset chips
    const rdSlider = $('.gs-rd-slider', panel);
    const rdValEl = $('.gs-rd-val', panel);
    const rdChips = $$('.gs-rd-presets .gs-chip-btn', panel);
    const applyRd = val => {
      const n = Math.max(2, Math.min(16, Math.round(Number(val) || 8)));
      nxGamingDrafts.renderDistance = n;
      if (rdSlider) rdSlider.value = String(n);
      if (rdValEl) rdValEl.textContent = `${n} chunks`;
      rdChips.forEach(c => c.classList.toggle('on', Number(c.dataset.rd) === n));
    };
    if (rdSlider) rdSlider.addEventListener('input', () => applyRd(rdSlider.value));
    rdChips.forEach(chip => { chip.onclick = () => applyRd(chip.dataset.rd); });

    // Core Rules Grid
    const gmSel = $('.gs-host-gm', panel);
    const diffSel = $('.gs-host-diff', panel);
    const maxpInp = $('.gs-host-maxp', panel);
    const wtypeSel = $('.gs-host-wtype', panel);
    if (gmSel) gmSel.addEventListener('change', () => { nxGamingDrafts.gamemode = gmSel.value; });
    if (diffSel) diffSel.addEventListener('change', () => { nxGamingDrafts.difficulty = diffSel.value; });
    if (maxpInp) maxpInp.addEventListener('input', () => {
      const n = Math.max(2, Math.min(20, Math.round(Number(maxpInp.value) || 8)));
      nxGamingDrafts.maxPlayers = n;
    });
    if (wtypeSel) wtypeSel.addEventListener('change', () => selectWorldType(wtypeSel.value));

    const sbLaunchBtn = $('.gs-skyblock-launch', panel);
    if (sbLaunchBtn) {
      sbLaunchBtn.onclick = async () => {
        const opts = nxCurrentWorldInstallOpts(worldInp?.value);
        nxGamingDrafts.worldName = opts.worldName;
        const res = await api.eagler?.installWorld?.({ ...opts, overwrite: false }).catch(() => ({ ok: false }));
        nxLaunchEaglercraft({ worldName: opts.worldName });
        if (res?.installed) toast(`"${opts.worldName}" installed! Open Singleplayer → "${opts.worldName}".`, 'ok', 6000);
        else if (res?.alreadyExists) toast(`"${opts.worldName}" is ready in Singleplayer!`, 'ok', 5000);
        else if (res?.pending) toast(`Launching Eaglercraft — "${opts.worldName}" will auto-install in Singleplayer.`, 'ok', 6000);
      };
    }

    const sbResetBtn = $('.gs-skyblock-reset', panel);
    if (sbResetBtn) {
      sbResetBtn.onclick = async () => {
        const opts = nxCurrentWorldInstallOpts(worldInp?.value);
        if (!opts.worldName) {
          worldInp?.focus();
          return toast('Enter the world name to reset first!', 'err');
        }
        const res = await api.eagler?.installWorld?.({ ...opts, overwrite: true }).catch(() => ({ ok: false, error: 'Could not reset map.' }));
        if (res?.ok) {
          toast(res.pending ? `Fresh "${opts.worldName}" queued — open Eaglercraft to apply.` : `Reset "${opts.worldName}" to a fresh map!`, 'ok');
          if (!res.pending) await nxLaunchEaglercraft({ forceNavigate: true });
        } else {
          toast(res?.error || 'Could not reset map.', 'err');
        }
      };
    }

    // Rule Toggles Row
    $$('.gs-rule-chk', panel).forEach(chk => {
      chk.addEventListener('change', () => {
        const key = chk.dataset.rule;
        if (!key) return;
        nxGamingDrafts[key] = chk.checked;
        chk.closest('.gs-rule-chip')?.classList.toggle('on', chk.checked);
      });
    });

    // Optional Advanced: Load preset dropdown & Save as Preset
    const presetSel = $('.gs-host-preset-sel', panel);
    if (presetSel) {
      presetSel.addEventListener('change', async () => {
        const w = (nxEaglerProfilesState.worlds || []).find(x => x.id === presetSel.value);
        if (!w) return;
        nxGamingDrafts.worldName = w.name || '';
        if (w.lastJoinCode) nxGamingDrafts.joinCode = w.lastJoinCode;
        if (w.gamemode) nxGamingDrafts.gamemode = w.gamemode;
        if (w.difficulty) nxGamingDrafts.difficulty = w.difficulty;
        if (w.maxPlayers) nxGamingDrafts.maxPlayers = w.maxPlayers;
        if (w.renderDistance) nxGamingDrafts.renderDistance = w.renderDistance;
        if (w.worldType) nxGamingDrafts.worldType = w.worldType;
        if (typeof w.pvp === 'boolean') nxGamingDrafts.pvp = w.pvp;
        if (typeof w.allowCheats === 'boolean') nxGamingDrafts.allowCheats = w.allowCheats;
        if (typeof w.keepInventory === 'boolean') nxGamingDrafts.keepInventory = w.keepInventory;
        if (typeof w.seed === 'string') nxGamingDrafts.seed = w.seed;
        if (typeof w.motd === 'string') nxGamingDrafts.motd = w.motd;
        if (w.version && w.version !== nxEaglerProfilesState.selectedVersion) {
          await nxSwitchEaglerVersion(w.version, { silent: true });
        }
        toast(`Loaded preset "${w.name}"`, 'ok');
        if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
      });
    }
    const savePresetBtn = $('.gs-host-save-preset', panel);
    if (savePresetBtn) {
      savePresetBtn.onclick = async () => {
        const name = (worldInp?.value || nxGamingDrafts.worldName || '').trim();
        if (!name) {
          worldInp?.focus();
          return toast('Enter a world name first to save as a preset.', 'err');
        }
        const res = await api.eagler?.saveWorld({
          name,
          version: nxEaglerProfilesState.selectedVersion,
          gamemode: nxGamingDrafts.gamemode,
          difficulty: nxGamingDrafts.difficulty,
          maxPlayers: nxGamingDrafts.maxPlayers,
          renderDistance: nxGamingDrafts.renderDistance,
          worldType: nxGamingDrafts.worldType,
          pvp: nxGamingDrafts.pvp,
          allowCheats: nxGamingDrafts.allowCheats,
          keepInventory: nxGamingDrafts.keepInventory,
          seed: nxGamingDrafts.seed,
          motd: nxGamingDrafts.motd,
          relayUrl: st.relayUrl || ''
        }).catch(() => ({ error: 'Could not save preset.' }));
        if (!res?.ok) return toast(res?.error || 'Could not save world preset.', 'err');
        if (res.state) nxEaglerProfilesState.worlds = res.state.worlds || [];
        toast(`Saved preset "${name}"`, 'ok');
        if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
      };
    }

    // Inline Server / World Mod chips
    $$('.gs-mod-chip[data-host-builtin-id]', panel).forEach(chip => {
      chip.onclick = async () => {
        const id = chip.dataset.hostBuiltinId;
        if (!id || !api.eagler?.modsInstallBuiltin) return;
        chip.disabled = true;
        try {
          const res = await api.eagler.modsInstallBuiltin(id);
          if (res?.ok === false) {
            toast(res.error || 'Could not download mod.', 'err');
            chip.disabled = false;
            return;
          }
          if (!nxApplyModsResult(res)) await nxFetchEaglerMods(true);
          else if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
          toast('Mod installed & enabled!', 'ok');
        } catch {
          toast('Could not download mod.', 'err');
          chip.disabled = false;
        }
      };
    });
    $$('.gs-mod-chip[data-host-mod-id]', panel).forEach(chip => {
      chip.onclick = async () => {
        const id = chip.dataset.hostModId;
        const nextEnabled = chip.dataset.enabled !== '1';
        if (!id || !api.eagler?.modsToggle) return;
        chip.disabled = true;
        try {
          const res = await api.eagler.modsToggle(id, nextEnabled);
          if (res?.ok === false) {
            toast(res.error || 'Could not update mod.', 'err');
            chip.disabled = false;
            return;
          }
          if (!nxApplyModsResult(res)) await nxFetchEaglerMods(true);
          else if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
        } catch {
          toast('Could not toggle mod.', 'err');
          chip.disabled = false;
        }
      };
    });

    if (launchHostBtn) {
      launchHostBtn.onclick = async () => {
        const chosenName = (worldInp?.value || nxGamingDrafts.worldName || '').trim();
        if (!chosenName) {
          worldInp?.focus();
          return toast('Enter a world name first!', 'err');
        }
        nxGamingDrafts.worldName = chosenName;
        nxHostStage = 'waiting';
        launchHostBtn.disabled = true;
        await nxLaunchEaglercraft({ worldName: chosenName, installWorld: true });
        if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
        toast(`"${chosenName}" installed! Open Singleplayer → "${chosenName}" → Esc → Open to LAN.`, 'ok', 6500);
      };
    }

    const shareWorld = async () => {
      const joinCode = (codeInp?.value || nxGamingDrafts.joinCode || '').trim();
      if (!joinCode) {
        codeInp?.focus();
        return toast('Open Eaglercraft → Esc → Open to LAN, then enter the 5-letter code.', 'err');
      }
      await nxShareHostedWorld({ joinCode, worldNameOverride: worldInp?.value || '' });
    };
    const shareBtn = $('.gs-share-world', panel);
    if (shareBtn) shareBtn.onclick = shareWorld;
    if (codeInp) codeInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); shareWorld(); } });
  }

  // Wire Smart Join by Invite / Code
  const inviteInp = $('[data-field="inviteInput"]', panel);
  if (inviteInp) {
    inviteInp.addEventListener('input', () => { nxGamingDrafts.inviteInput = inviteInp.value; });
    const joinByInvite = async () => {
      const raw = inviteInp.value.trim();
      if (!raw) {
        inviteInp.focus();
        return toast('Paste a NEXIO-MC1:... room code or 5-letter join code.', 'err');
      }
      try {
        const parsed = await api.eagler.parseInvite(raw);
        if (!parsed || parsed.error || !parsed.ok) {
          return toast(parsed?.error || 'Invalid invite or join code.', 'err');
        }
        if (parsed.version && parsed.version !== nxEaglerProfilesState.selectedVersion) {
          await nxSwitchEaglerVersion(parsed.version, { silent: true });
          toast(`Auto-switched to Eaglercraft ${nxFormatVersionShort(parsed.version)}`, 'ok');
        }
        if (Array.isArray(parsed.mods) && parsed.mods.length && api.eagler?.modsSyncInvite) {
          toast(`Syncing ${parsed.mods.length} mod(s) from host…`);
          const syncRes = await api.eagler.modsSyncInvite(parsed.mods, parsed.version || nxEaglerProfilesState.selectedVersion).catch(() => null);
          if (syncRes?.list) nxEaglerModsState = syncRes.list;
          if (syncRes?.synced) toast(`Auto-installed ${syncRes.synced} host mod(s) for ${nxFormatVersionShort(parsed.version || nxEaglerProfilesState.selectedVersion)}!`, 'ok');
        }
        nxGamingDrafts.inviteInput = '';
        inviteInp.value = '';
        nxLaunchEaglercraft({
          joinCode: parsed.joinCode,
          relayUrl: parsed.relayUrl,
          worldName: parsed.worldName,
          hostName: parsed.hostName
        });
      } catch {
        toast('Could not parse invite.', 'err');
      }
    };
    const joinBtn = $('.gs-join-invite-btn', panel);
    if (joinBtn) joinBtn.onclick = joinByInvite;
    inviteInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); joinByInvite(); } });
  }

  // Wire School-Network & Relays drawer
  const noAdminChk = $('.gs-noadmin-chk', panel);
  if (noAdminChk) {
    noAdminChk.addEventListener('change', async () => {
      const checked = noAdminChk.checked;
      try {
        const next = await api.eagler.configure({ noAdminMode: checked });
        nxApplyEaglerState(next);
        toast(checked ? 'No-Admin School Mode enabled (Port 443 only).' : 'LAN discovery enabled — Windows Firewall may ask for permission.', 'ok');
      } catch {
        noAdminChk.checked = !checked;
        toast('Could not update School Mode.', 'err');
      }
    });
  }
  $$('.gs-relay-pill', panel).forEach(btn => {
    btn.onclick = async () => {
      const entry = relays[+btn.dataset.relayIdx];
      if (!entry?.url || entry.url === st.relayUrl) return;
      try {
        const next = await api.eagler.configure({ relayUrl: entry.url });
        nxApplyEaglerState(next);
        toast(`Relay switched to ${nxShortRelayHost(entry.url)}`, 'ok');
      } catch {
        toast('Could not switch relay.', 'err');
      }
    };
  });

  const testRelaysBtn = $('.gs-test-relays-btn', panel);
  if (testRelaysBtn) testRelaysBtn.onclick = () => nxRunEaglerDiagnose(testRelaysBtn, 'Testing…');

  const cacheClientBtn = $('.gs-cache-client-btn', panel);
  if (cacheClientBtn) cacheClientBtn.onclick = () => nxRunDownloadClient(cacheClientBtn);

  const directIpInp = $('[data-field="directPeerIp"]', panel);
  if (directIpInp) {
    directIpInp.addEventListener('input', () => { nxGamingDrafts.directPeerIp = directIpInp.value; });
    const addDirectPeer = async () => {
      const ip = directIpInp.value.trim();
      if (!ip) {
        directIpInp.focus();
        return toast('Enter a friend\'s local IP address.', 'err');
      }
      if (!api.eagler?.addDirectPeer) return toast('Direct LAN peers are unavailable.', 'err');
      try {
        const res = await api.eagler.addDirectPeer(ip);
        if (res?.ok === false) return toast(res.error || 'Invalid IP address.', 'err');
        nxGamingDrafts.directPeerIp = '';
        if (res?.state) nxApplyEaglerState(res.state);
        else if (res && 'installed' in res) nxApplyEaglerState(res);
        else api.eagler?.status?.().then(nxApplyEaglerState).catch(() => {});
        toast(`Added direct LAN peer ${ip}`, 'ok');
      } catch {
        toast('Could not add direct LAN peer.', 'err');
      }
    };
    $('.gs-add-direct-peer', panel).onclick = addDirectPeer;
    directIpInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addDirectPeer(); } });
  }

  $$('.gs-remove-direct-peer', panel).forEach(btn => {
    btn.onclick = async () => {
      const ip = directPeers[+btn.dataset.ipIdx];
      if (!ip || !api.eagler?.removeDirectPeer) return;
      try {
        const res = await api.eagler.removeDirectPeer(ip);
        if (res?.state) nxApplyEaglerState(res.state);
        else if (res && 'installed' in res) nxApplyEaglerState(res);
        else api.eagler?.status?.().then(nxApplyEaglerState).catch(() => {});
        toast(`Removed ${ip}`);
      } catch {
        toast('Could not remove direct peer.', 'err');
      }
    };
  });

  // Wire Mods drawer
  $$('.gs-mod-install-builtin', panel).forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.builtinId;
      if (!id || !api.eagler?.modsInstallBuiltin) return;
      btn.disabled = true;
      btn.textContent = 'Installing…';
      try {
        const res = await api.eagler.modsInstallBuiltin(id);
        if (res?.ok === false) {
          toast(res.error || 'Could not download mod.', 'err');
          btn.disabled = false;
          btn.innerHTML = `${icon('download')}Download`;
          return;
        }
        if (!nxApplyModsResult(res)) await nxFetchEaglerMods(true);
        else if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
        toast('Mod installed! Reload Eaglercraft tab to apply.', 'ok');
      } catch {
        toast('Could not download mod.', 'err');
        btn.disabled = false;
        btn.innerHTML = `${icon('download')}Download`;
      }
    };
  });

  $$('.gs-mod-toggle', panel).forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.modId;
      const nextEnabled = btn.dataset.enabled !== '1';
      if (!id || !api.eagler?.modsToggle) return;
      btn.disabled = true;
      try {
        const res = await api.eagler.modsToggle(id, nextEnabled);
        if (res?.ok === false) {
          toast(res.error || 'Could not update mod.', 'err');
          btn.disabled = false;
          return;
        }
        if (!nxApplyModsResult(res)) await nxFetchEaglerMods(true);
        else if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
      } catch {
        toast('Could not toggle mod.', 'err');
        btn.disabled = false;
      }
    };
  });

  $$('.gs-mod-remove', panel).forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.modId;
      if (!id || !api.eagler?.modsRemove) return;
      btn.disabled = true;
      try {
        const res = await api.eagler.modsRemove(id);
        if (res?.ok === false) {
          toast(res.error || 'Could not remove mod.', 'err');
          btn.disabled = false;
          return;
        }
        if (!nxApplyModsResult(res)) await nxFetchEaglerMods(true);
        else if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
        toast('Mod removed.');
      } catch {
        toast('Could not remove mod.', 'err');
        btn.disabled = false;
      }
    };
  });

  const modUrlInp = $('[data-field="modUrl"]', panel);
  if (modUrlInp) {
    modUrlInp.addEventListener('input', () => { nxGamingDrafts.modUrl = modUrlInp.value; });
    const installModUrl = async () => {
      const url = modUrlInp.value.trim();
      if (!url) {
        modUrlInp.focus();
        return toast('Enter a .js mod URL.', 'err');
      }
      if (!api.eagler?.modsInstallUrl) return toast('URL mod install is unavailable.', 'err');
      const btn = $('.gs-mod-install-url', panel);
      if (btn) { btn.disabled = true; btn.textContent = 'Installing…'; }
      try {
        const res = await api.eagler.modsInstallUrl(url);
        if (res?.ok === false) {
          toast(res.error || 'Could not install mod from URL.', 'err');
          if (btn) { btn.disabled = false; btn.textContent = 'Install'; }
          return;
        }
        nxGamingDrafts.modUrl = '';
        if (!nxApplyModsResult(res)) await nxFetchEaglerMods(true);
        else if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
        toast('Mod installed from URL!', 'ok');
      } catch {
        toast('Could not install mod from URL.', 'err');
        if (btn) { btn.disabled = false; btn.textContent = 'Install'; }
      }
    };
    $('.gs-mod-install-url', panel).onclick = installModUrl;
    modUrlInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); installModUrl(); } });
  }

  const importModBtn = $('.gs-mod-import-file', panel);
  if (importModBtn) {
    importModBtn.onclick = async () => {
      if (!api.eagler?.modsImportFile) return toast('Mod file import is unavailable.', 'err');
      importModBtn.disabled = true;
      try {
        const res = await api.eagler.modsImportFile();
        if (!res || res.canceled) {
          importModBtn.disabled = false;
          return;
        }
        if (res.ok === false) {
          toast(res.error || 'Could not import mod file.', 'err');
          importModBtn.disabled = false;
          return;
        }
        if (!nxApplyModsResult(res)) await nxFetchEaglerMods(true);
        else if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
        toast('Mod imported!', 'ok');
      } catch {
        toast('Could not import mod file.', 'err');
        importModBtn.disabled = false;
      }
    };
  }

  // Wire unified Mods view toggle (Installed vs Browse Modrinth)
  $$('.gs-seg-btn[data-mods-view]', panel).forEach(btn => {
    btn.onclick = () => {
      const next = btn.dataset.modsView;
      if (!next || next === nxModsView) return;
      nxModsView = next;
      nxRenderGamingSidebar(panel);
      if (next === 'browse' && (!nxModrinthState.loaded || nxModrinthState.version !== (nxEaglerProfilesState.selectedVersion || '1.8.8'))) {
        nxFetchModrinthMods(false);
      }
    };
  });
  const mrInp = $('[data-field="modrinthQuery"]', panel);
  if (mrInp) {
    mrInp.addEventListener('input', () => { nxGamingDrafts.modrinthQuery = mrInp.value; });
    mrInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nxFetchModrinthMods(true); } });
  }
  const mrSearchBtn = $('.gs-mr-search', panel);
  if (mrSearchBtn) mrSearchBtn.onclick = () => nxFetchModrinthMods(true);
  $$('.gs-mr-open', panel).forEach(btn => {
    btn.onclick = () => {
      const u = nxSafeHttpUrl(btn.dataset.mrUrl);
      if (u) createTab(u, { afterActive: true });
    };
  });
  $$('.gs-mr-dl', panel).forEach(btn => {
    btn.onclick = async () => {
      const slug = btn.dataset.mrSlug;
      const title = btn.dataset.mrTitle || slug;
      const ver = nxEaglerProfilesState.selectedVersion || '1.8.8';
      if (!slug || !api.eagler?.modsInstallModrinth) return;
      btn.disabled = true;
      btn.textContent = '…';
      try {
        const res = await api.eagler.modsInstallModrinth({ slug, title, version: ver });
        if (!res?.ok) return toast(res?.error || `No Modrinth build found for ${ver}.`, 'err');
        if (!nxApplyModsResult(res)) await nxFetchEaglerMods(true);
        else if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
        toast(`Installed "${title}" for ${ver} — toggle it in World Setup or Client Mods!`, 'ok', 5000);
      } catch {
        toast('Could not install Modrinth mod.', 'err');
      } finally {
        if (btn.isConnected) btn.disabled = false;
      }
    };
  });

  // Wire Servers & Worlds drawer
  const srvNameInp = $('[data-field="serverName"]', panel);
  const srvAddrInp = $('[data-field="serverAddr"]', panel);
  if (srvNameInp) srvNameInp.addEventListener('input', () => { nxGamingDrafts.serverName = srvNameInp.value; });
  if (srvAddrInp) srvAddrInp.addEventListener('input', () => { nxGamingDrafts.serverAddr = srvAddrInp.value; });
  const addSrvBtn = $('.gs-srv-add', panel);
  if (addSrvBtn && srvAddrInp) {
    const addServer = async () => {
      const address = srvAddrInp.value.trim();
      const name = (srvNameInp?.value || '').trim() || nxShortRelayHost(address) || 'Eaglercraft Server';
      if (!address) { srvAddrInp.focus(); return toast('Enter a wss:// or LAN ws:// server address.', 'err'); }
      const res = await api.eagler?.saveServer({ name, address, version: nxEaglerProfilesState.selectedVersion }).catch(() => ({ error: 'Could not save server.' }));
      if (!res?.ok) return toast(res?.error || 'Invalid server address.', 'err');
      nxGamingDrafts.serverName = '';
      nxGamingDrafts.serverAddr = '';
      if (res.state) {
        nxEaglerProfilesState.servers = res.state.servers || [];
        nxEaglerProfilesState.worlds = res.state.worlds || [];
      }
      toast(`Saved server "${name}"`, 'ok');
      if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
    };
    addSrvBtn.onclick = addServer;
    srvAddrInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addServer(); } });
  }
  $$('.gs-srv-join', panel).forEach(btn => {
    btn.onclick = async () => {
      const srv = (nxEaglerProfilesState.servers || []).find(s => s.id === btn.dataset.srvId);
      if (!srv) return;
      if (srv.version && srv.version !== nxEaglerProfilesState.selectedVersion) {
        await nxSwitchEaglerVersion(srv.version, { silent: true });
      }
      await nxCopyText(srv.address);
      nxLaunchEaglercraft();
      toast(`Copied ${srv.address} — paste in Multiplayer → Add/Direct Connect`, 'ok', 5000);
    };
  });
  $$('.gs-srv-del', panel).forEach(btn => {
    btn.onclick = async () => {
      const res = await api.eagler?.removeServer(btn.dataset.srvId).catch(() => null);
      if (res?.servers) nxEaglerProfilesState.servers = res.servers;
      if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
    };
  });

  const presetInp = $('[data-field="presetName"]', panel);
  if (presetInp) presetInp.addEventListener('input', () => { nxGamingDrafts.presetName = presetInp.value; });
  const addWorldBtn = $('.gs-world-add', panel);
  if (addWorldBtn && presetInp) {
    addWorldBtn.onclick = async () => {
      const name = presetInp.value.trim();
      if (!name) { presetInp.focus(); return toast('Enter a world preset name.', 'err'); }
      const gamemode = $('.gs-preset-gm', panel)?.value || 'survival';
      const difficulty = $('.gs-preset-diff', panel)?.value || 'normal';
      const res = await api.eagler?.saveWorld({
        name, version: nxEaglerProfilesState.selectedVersion, gamemode, difficulty,
        relayUrl: st.relayUrl || ''
      }).catch(() => ({ error: 'Could not save preset.' }));
      if (!res?.ok) return toast(res?.error || 'Could not save world preset.', 'err');
      nxGamingDrafts.presetName = '';
      if (res.state) nxEaglerProfilesState.worlds = res.state.worlds || [];
      toast(`Saved preset "${name}"`, 'ok');
      if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
    };
  }
  $$('.gs-world-use', panel).forEach(btn => {
    btn.onclick = async () => {
      const w = (nxEaglerProfilesState.worlds || []).find(x => x.id === btn.dataset.worldId);
      if (!w) return;
      nxGamingDrafts.worldName = w.name || '';
      if (w.lastJoinCode) nxGamingDrafts.joinCode = w.lastJoinCode;
      if (w.gamemode) nxGamingDrafts.gamemode = w.gamemode;
      if (w.difficulty) nxGamingDrafts.difficulty = w.difficulty;
      if (w.maxPlayers) nxGamingDrafts.maxPlayers = w.maxPlayers;
      if (w.renderDistance) nxGamingDrafts.renderDistance = w.renderDistance;
      if (w.worldType) nxGamingDrafts.worldType = w.worldType;
      if (typeof w.pvp === 'boolean') nxGamingDrafts.pvp = w.pvp;
      if (typeof w.allowCheats === 'boolean') nxGamingDrafts.allowCheats = w.allowCheats;
      if (typeof w.keepInventory === 'boolean') nxGamingDrafts.keepInventory = w.keepInventory;
      if (typeof w.seed === 'string') nxGamingDrafts.seed = w.seed;
      if (typeof w.motd === 'string') nxGamingDrafts.motd = w.motd;
      nxGamingMode = 'host';
      if (w.version && w.version !== nxEaglerProfilesState.selectedVersion) {
        await nxSwitchEaglerVersion(w.version, { silent: true });
      }
      toast(`Loaded "${w.name}" (${w.gamemode || 'survival'}, ${w.difficulty || 'normal'}) into Host form`, 'ok');
      if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
    };
  });
  $$('.gs-world-del', panel).forEach(btn => {
    btn.onclick = async () => {
      const res = await api.eagler?.removeWorld(btn.dataset.worldId).catch(() => null);
      if (res?.worlds) nxEaglerProfilesState.worlds = res.worlds;
      if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
    };
  });

  if (!nxEaglerModsState.loaded && !nxEaglerModsState.loading) {
    nxFetchEaglerMods(false);
  }
  if (!nxEaglerProfilesState.loaded) {
    nxFetchEaglerProfiles();
  }

  nxRestoreSidebarFocus(panel, focusSnap);
}

/* ------------------------------------------------------------ Beta / Experimental Settings */
function nxBetaAddonInnerHtml(st) {
  if (!st) {
    return `<div class="beta-addon">
      <div class="beta-addon-head">
        <div class="beta-addon-title">
          ${icon('gamepad')}
          <div>
            <strong>Eaglercraft 1.8.8 LAN Addon</strong>
            <small>Loading addon status…</small>
          </div>
        </div>
      </div>
    </div>`;
  }

  if (!st.installed) {
    return `<div class="beta-addon">
      <div class="beta-addon-head">
        <div class="beta-addon-title">
          ${icon('gamepad')}
          <div>
            <strong>Eaglercraft 1.8.8 LAN Addon</strong>
            <small>Launch Eaglercraft 1.8.8 in one click, discover friends on your Wi-Fi automatically, and share LAN worlds with invite codes.</small>
          </div>
        </div>
      </div>
      <div class="beta-addon-actions">
        <button type="button" class="btn primary beta-install-btn">${icon('download')}Download &amp; Enable Addon</button>
      </div>
    </div>`;
  }

  const relays = Array.isArray(st.defaultRelays) && st.defaultRelays.length
    ? st.defaultRelays
    : ['wss://relay.deev.is/', 'wss://relay.lax1dude.net/', 'wss://relay.shhnowisnottheti.me/'];
  const currentRelay = st.relayUrl || relays[0];
  const isCustomRelay = !relays.includes(currentRelay);
  const localFileLabel = nxShortFileName(st.localClientFile);
  const warnCount = nxNormalizeWarnings(st.warnings).length;

  return `<div class="beta-addon beta-addon-installed">
    <div class="beta-addon-head">
      <div class="beta-addon-title">
        ${icon('gamepad')}
        <div>
          <div class="beta-addon-name-row">
            <strong>Eaglercraft 1.8.8 LAN Addon</strong>
            <span class="beta-badge">Active</span>
            ${warnCount > 0 ? `<span class="beta-badge warn">${warnCount} notice${warnCount === 1 ? '' : 's'}</span>` : ''}
          </div>
          <small>Gaming sidebar, Roblox Friends, client mods &amp; automatic LAN discovery are enabled.</small>
        </div>
      </div>
      <button type="button" class="btn sm primary beta-open-sidebar">Open Gaming Sidebar</button>
    </div>

    <div class="opt">
      <div class="ol">
        <b>Player Name</b>
        <small>Shown to friends on your local network.</small>
      </div>
      <div class="oc">
        <input type="text" class="inp beta-player-name" value="${esc(st.playerName || '')}" placeholder="Player name" maxlength="24" aria-label="Player name">
      </div>
    </div>

    <div class="opt">
      <div class="ol">
        <b>Eaglercraft 1.8.8 URL</b>
        <small>${st.localClientFile
          ? `Using local file: <span class="beta-file-tag" title="${esc(st.localClientFile)}">${esc(localFileLabel)}</span>`
          : 'Web client URL or pick an offline .html client file.'}</small>
      </div>
      <div class="oc beta-url-ctl">
        <input type="url" class="inp beta-client-url" value="${esc(st.clientUrl || EAGLER_DEFAULT_URL)}" placeholder="${esc(EAGLER_DEFAULT_URL)}" aria-label="Eaglercraft 1.8.8 URL">
        <button type="button" class="btn sm beta-pick-file">Use local .html file…</button>
        ${st.localClientFile ? '<button type="button" class="btn sm beta-clear-file">Use URL</button>' : ''}
      </div>
    </div>

    <div class="opt">
      <div class="ol">
        <b>Shared World Relay</b>
        <small>WebSocket relay used when sharing or joining worlds.</small>
      </div>
      <div class="oc beta-relay-ctl">
        <select class="inp beta-relay-select" aria-label="Shared World Relay">
          ${relays.map(r => `<option value="${esc(r)}"${!isCustomRelay && currentRelay === r ? ' selected' : ''}>${esc(r)}</option>`).join('')}
          <option value="__custom__"${isCustomRelay ? ' selected' : ''}>Custom relay…</option>
        </select>
        <input type="url" class="inp beta-relay-custom"${isCustomRelay ? '' : ' hidden'} value="${esc(isCustomRelay ? currentRelay : '')}" placeholder="wss://relay.example.com/" aria-label="Custom relay URL">
      </div>
    </div>

    <div class="opt">
      <div class="ol">
        <b>No-Admin School Mode (Port 443 only)</b>
        <small>On by default. Skips local UDP sockets so Windows Firewall never asks for Administrator login. Uncheck to allow LAN discovery.</small>
      </div>
      <div class="oc">
        <label class="beta-noadmin-toggle">
          <input type="checkbox" class="beta-noadmin-chk"${st.noAdminMode ? ' checked' : ''}>
          <span>${st.noAdminMode ? 'Enabled' : 'Disabled'}</span>
        </label>
      </div>
    </div>

    <div class="opt">
      <div class="ol">
        <b>School Network &amp; Offline Cache</b>
        <small>Test relays for firewall blocks and cache Eaglercraft HTML for offline play.</small>
      </div>
      <div class="oc beta-net-ctl">
        <button type="button" class="btn sm beta-diagnose-btn">${icon('shieldcheck')}Run Network Check</button>
        <button type="button" class="btn sm beta-cache-client-btn">${icon('download')}Cache Offline HTML</button>
      </div>
    </div>

    <div class="opt">
      <div class="ol">
        <b>Remove addon</b>
        <small>Disable LAN discovery and hide the Gaming sidebar button.</small>
      </div>
      <div class="oc">
        <button type="button" class="btn sm danger beta-uninstall-btn">Uninstall addon</button>
      </div>
    </div>
  </div>`;
}

function nxRenderBetaSettingsSection() {
  return `<section class="card" id="sec-beta">
    <h2>${icon('gamepad')}Beta &amp; Experimental</h2>
    <p class="d">Early-access features and optional browser addons.</p>
    <div class="beta-addon-slot">${nxBetaAddonInnerHtml(nxEaglerState)}</div>
  </section>`;
}

function nxRefreshBetaSettingsCard(secEl) {
  const sec = secEl || $('#sec-beta');
  if (!sec) return;
  const slot = $('.beta-addon-slot', sec);
  if (!slot) return;
  slot.innerHTML = nxBetaAddonInnerHtml(nxEaglerState);
  nxBindBetaSettings(sec);
}

function nxBindBetaSettings(el) {
  const sec = el?.id === 'sec-beta' ? el : $('#sec-beta', el);
  if (!sec) return;

  if (!nxEaglerState && api.eagler?.status) {
    api.eagler.status().then(nxApplyEaglerState).catch(() => {});
    return;
  }

  const installBtn = $('.beta-install-btn', sec);
  if (installBtn) {
    installBtn.onclick = async () => {
      installBtn.disabled = true;
      try {
        const next = await api.eagler.install();
        nxApplyEaglerState(next);
        toast('Eaglercraft 1.8.8 LAN Addon enabled!', 'ok');
      } catch {
        installBtn.disabled = false;
        toast('Could not install addon.', 'err');
      }
    };
    return;
  }

  const openSbBtn = $('.beta-open-sidebar', sec);
  if (openSbBtn) openSbBtn.onclick = () => nxToggleGamingSidebar();

  const nameInp = $('.beta-player-name', sec);
  if (nameInp) {
    const saveName = () => {
      const playerName = nameInp.value.trim();
      if (!playerName || playerName === nxEaglerState?.playerName) return;
      api.eagler.configure({ playerName }).then(next => {
        nxApplyEaglerState(next);
        toast('Player name updated.', 'ok');
      }).catch(() => toast('Could not save player name.', 'err'));
    };
    nameInp.addEventListener('change', saveName);
    nameInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nameInp.blur(); } });
  }

  const urlInp = $('.beta-client-url', sec);
  if (urlInp) {
    const saveUrl = () => {
      const clientUrl = urlInp.value.trim() || EAGLER_DEFAULT_URL;
      if (clientUrl === nxEaglerState?.clientUrl) return;
      api.eagler.configure({ clientUrl }).then(next => {
        nxApplyEaglerState(next);
        toast('Client URL saved.', 'ok');
      }).catch(() => toast('Could not save client URL.', 'err'));
    };
    urlInp.addEventListener('change', saveUrl);
    urlInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); urlInp.blur(); } });
  }

  const pickFileBtn = $('.beta-pick-file', sec);
  if (pickFileBtn) {
    pickFileBtn.onclick = async () => {
      try {
        const fileUrl = await api.eagler.pickClientFile();
        if (!fileUrl) return;
        const next = await api.eagler.configure({ localClientFile: fileUrl });
        nxApplyEaglerState(next);
        toast('Local Eaglercraft .html file selected.', 'ok');
      } catch {
        toast('Could not pick local client file.', 'err');
      }
    };
  }

  const clearFileBtn = $('.beta-clear-file', sec);
  if (clearFileBtn) {
    clearFileBtn.onclick = async () => {
      try {
        const next = await api.eagler.configure({ localClientFile: '' });
        nxApplyEaglerState(next);
        toast('Switched back to web client URL.');
      } catch {
        toast('Could not clear local file.', 'err');
      }
    };
  }

  const relaySel = $('.beta-relay-select', sec);
  const relayCustom = $('.beta-relay-custom', sec);
  if (relaySel && relayCustom) {
    relaySel.addEventListener('change', () => {
      if (relaySel.value === '__custom__') {
        relayCustom.hidden = false;
        relayCustom.focus();
      } else {
        relayCustom.hidden = true;
        api.eagler.configure({ relayUrl: relaySel.value }).then(next => {
          nxApplyEaglerState(next);
          toast('Shared World Relay updated.', 'ok');
        }).catch(() => toast('Could not update relay.', 'err'));
      }
    });
    const saveCustomRelay = () => {
      const relayUrl = relayCustom.value.trim();
      if (!relayUrl || relayUrl === nxEaglerState?.relayUrl) return;
      api.eagler.configure({ relayUrl }).then(next => {
        nxApplyEaglerState(next);
        toast('Custom relay saved.', 'ok');
      }).catch(() => toast('Could not save custom relay.', 'err'));
    };
    relayCustom.addEventListener('change', saveCustomRelay);
    relayCustom.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); relayCustom.blur(); } });
  }

  const noAdminBeta = $('.beta-noadmin-chk', sec);
  if (noAdminBeta) {
    noAdminBeta.addEventListener('change', async () => {
      const checked = noAdminBeta.checked;
      try {
        const next = await api.eagler.configure({ noAdminMode: checked });
        nxApplyEaglerState(next);
        toast(checked ? 'No-Admin School Mode enabled (Port 443 only).' : 'LAN discovery enabled — Windows Firewall may ask for permission.', 'ok');
      } catch {
        noAdminBeta.checked = !checked;
        toast('Could not update School Mode.', 'err');
      }
    });
  }

  const diagBtn = $('.beta-diagnose-btn', sec);
  if (diagBtn) diagBtn.onclick = () => nxRunEaglerDiagnose(diagBtn);

  const cacheBtn = $('.beta-cache-client-btn', sec);
  if (cacheBtn) cacheBtn.onclick = () => nxRunDownloadClient(cacheBtn);

  const uninstallBtn = $('.beta-uninstall-btn', sec);
  if (uninstallBtn) {
    uninstallBtn.onclick = async () => {
      uninstallBtn.disabled = true;
      try {
        if (nxPanel === GAMING_SIDEBAR_PANEL) nxClosePanel();
        const next = await api.eagler.uninstall();
        nxApplyEaglerState(next);
        toast('Eaglercraft 1.8.8 LAN Addon uninstalled.');
      } catch {
        uninstallBtn.disabled = false;
        toast('Could not uninstall addon.', 'err');
      }
    };
  }
}

if (typeof renderSettings === 'function') {
  const nxRenderSettingsBeta = renderSettings;
  renderSettings = function (el) {
    nxRenderSettingsBeta(el);
    const body = $('.set-body', el);
    if (!body || $('#sec-beta', body)) return;
    body.insertAdjacentHTML('beforeend', nxRenderBetaSettingsSection());
    nxBindBetaSettings($('#sec-beta', body));
  };
}

SC['ctrl+alt+e'] = nxToggleGamingSidebar;
