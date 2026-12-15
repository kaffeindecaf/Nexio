'use strict';
/* =====================================================================
   Nexio Gaming Sidebar & Beta/Experimental Settings
   (Eaglercraft 1.8.8 LAN + Mods + School-Network & Roblox Friends)
   ===================================================================== */

Object.assign(I, {
  gamepad: '<rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 11h.01M17 13h.01"/>',
  puzzle: '<path d="M19.4 13a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V20a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H4a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V4a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H20a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  roblox: '<rect x="4.5" y="4.5" width="15" height="15" rx="2" transform="rotate(14 12 12)"/><rect x="10.2" y="10.2" width="3.6" height="3.6" rx=".5" transform="rotate(14 12 12)"/>'
});

const GAMING_SIDEBAR_PANEL = -5;
const EAGLER_DEFAULT_URL = 'https://eaglercraft.com/mc/1.8.8/';
const ROBLOX_LOGIN_URL = 'https://www.roblox.com/login';
const ROBLOX_POLL_MS = 30000;

let nxEaglerState = null;
let gamingSidebar = null;
let nxGamingJoinBannerTimer = null;
let nxGamingTab = 'eagler'; // 'eagler' | 'roblox'

const nxGamingDrafts = {
  worldName: '',
  joinCode: '',
  inviteInput: '',
  directPeerIp: '',
  modUrl: '',
  serverName: '',
  serverAddr: '',
  presetName: ''
};

const nxGamingDrawers = {
  network: false,
  mods: false,
  servers: false,
  robloxOffline: false
};

const nxEaglerProfilesState = {
  loaded: false,
  selectedVersion: '1.8.8',
  versions: {
    '1.8.8': { id: '1.8.8', label: 'EaglercraftX 1.8.8 (Recommended)' },
    '1.12.2': { id: '1.12.2', label: 'Eaglercraft 1.12.2 (Newer)' },
    '1.5.2': { id: '1.5.2', label: 'Eaglercraft 1.5.2 (Classic)' }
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
  return tabs.find(t => {
    if (!t || t.incognito || t.google || !t.url) return false;
    const cur = nxNormalizeEaglerUrl(t.url);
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
      <p class="gjb-hint">Paste the code in <b>Multiplayer &rarr; Join Shared World</b>.</p>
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

function nxLaunchEaglercraft({ joinCode, relayUrl, worldName, hostName } = {}) {
  const url = nxEaglerTargetUrl();
  const existing = nxFindEaglerTab(url);
  if (existing) {
    activate(existing);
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
      if (res.versions) nxEaglerProfilesState.versions = res.versions;
      nxEaglerProfilesState.servers = Array.isArray(res.servers) ? res.servers : [];
      nxEaglerProfilesState.worlds = Array.isArray(res.worlds) ? res.worlds : [];
    }
  } catch { }
  if (gamingSidebar && gamingSidebar.isConnected && nxGamingTab === 'eagler') {
    nxRenderGamingSidebar(gamingSidebar);
  }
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

if (typeof api !== 'undefined' && api?.eagler?.status) {
  api.eagler.status().then(nxApplyEaglerState).catch(() => {});
}
if (typeof api !== 'undefined' && api?.on) {
  api.on('eagler:state', nxApplyEaglerState);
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
      ${icon('gamepad')}<span>Eaglercraft 1.8.8</span>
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
      <span class="gs-drawer-meta">${esc(nxShortRelayHost(st.relayUrl || '')) || 'Auto'}</span>
    </summary>
    <div class="gs-drawer-body">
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
            <strong>${esc(c.name || inst.name || id)}</strong>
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
          <strong>${esc(c.name || id)}</strong>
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

  return `<details class="gs-drawer" data-drawer="mods"${nxGamingDrawers.mods ? ' open' : ''}>
    <summary class="gs-drawer-sum">
      <span class="gs-drawer-title">${icon('puzzle')}<span>Client Mods</span></span>
      <span class="gs-drawer-meta">${esc(badgeText)}</span>
    </summary>
    <div class="gs-drawer-body">
      ${listHtml}
      <div class="gs-sub-block">
        <div class="gs-sub-label">Install mod from URL</div>
        <div class="gs-inline-row">
          <input type="url" class="inp sm" data-field="modUrl" value="${esc(nxGamingDrafts.modUrl)}" placeholder="https://…/mod.js" aria-label="Install mod from URL">
          <button type="button" class="btn sm primary gs-mod-install-url">Install</button>
        </div>
        <button type="button" class="btn sm wide gs-mod-import-file">${icon('upload')}Import .js file…</button>
      </div>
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
  const lanLabel = st.lanActive
    ? `LAN active · ${peers.length} online`
    : 'LAN paused (proxy active)';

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
        const statusText = p.status === 'playing' ? 'Playing 1.8.8' : 'Online';
        return `<div class="gs-peer gs-peer-row">
          <span class="gs-dot ${p.status === 'playing' ? 'playing' : 'online'}" aria-hidden="true"></span>
          <span class="gs-peer-name">${esc(p.player || 'Player')}</span>
          <span class="gs-peer-status">${esc(statusText)}</span>
        </div>`;
      }).join('')
    : `<div class="gs-empty">
        <p>No friends found on your LAN yet.</p>
        <small>Open Nexio on another device on the same Wi-Fi to see friends and shared worlds here.</small>
      </div>`;

  const hostHtml = isHosting
    ? `<div class="gs-hosting-active">
        <div class="gs-hosting-badge">
          <span class="gs-dot hosting" aria-hidden="true"></span>
          <div class="gs-hosting-info">
            <strong>${esc(st.presence?.worldName || 'Shared World')}</strong>
            <small>Visible to friends on your LAN</small>
          </div>
          ${st.presence?.joinCode ? `<code class="gs-code">${esc(st.presence.joinCode)}</code>` : ''}
        </div>
        <div class="gs-btn-row">
          <button type="button" class="btn sm primary gs-copy-invite">${icon('copy')}Copy Invite</button>
          <button type="button" class="btn sm gs-copy-code">${icon('copy')}Copy Code</button>
          <button type="button" class="btn sm danger gs-stop-host">Stop Sharing</button>
        </div>
      </div>`
    : `<div class="gs-form">
        <input type="text" class="inp sm" data-field="worldName" value="${esc(nxGamingDrafts.worldName)}" placeholder="My Survival World" aria-label="World name" maxlength="48">
        <input type="text" class="inp sm gs-mono" data-field="joinCode" value="${esc(nxGamingDrafts.joinCode)}" placeholder="5-letter code from Open to LAN" aria-label="LAN join code" maxlength="24">
        <button type="button" class="btn sm primary wide gs-share-world">Share World on LAN</button>
      </div>`;

  panel.innerHTML = `${tabsHtml}
  <div class="gs-scroll">
    ${nxRenderWarningsHtml(st)}

    <div class="gs-card gs-hero">
      <div class="gs-status-row">
        <span class="gs-pill ${st.lanActive ? 'active' : 'paused'}">
          <span class="gs-dot ${st.lanActive ? 'online' : 'paused'}" aria-hidden="true"></span>
          <span>${esc(lanLabel)}</span>
        </span>
      </div>
      <label class="gs-name-row">
        <span class="gs-name-lbl">Player</span>
        <input type="text" class="inp sm gs-name-inp" data-field="playerName" value="${esc(st.playerName || '')}" placeholder="Player name" aria-label="Player name" maxlength="24">
      </label>
      <label class="gs-name-row">
        <span class="gs-name-lbl">Version</span>
        <select class="inp sm gs-version-sel" aria-label="Eaglercraft version">
          ${Object.values(nxEaglerProfilesState.versions || {}).map(v => `<option value="${esc(v.id)}"${nxEaglerProfilesState.selectedVersion === v.id ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}
        </select>
      </label>
      <button type="button" class="btn primary wide gs-play-btn">${icon('play')}Play Eaglercraft ${esc(nxEaglerProfilesState.selectedVersion || '1.8.8')}</button>
    </div>

    <div class="gs-section">
      <div class="gs-sec-head">
        <h4>Friends &amp; LAN Worlds</h4>
        <span class="gs-count">${peers.length}</span>
      </div>
      <div class="gs-peer-list">${peersHtml}</div>
    </div>

    <div class="gs-section">
      <div class="gs-sec-head">
        <h4>Host &amp; Invite Friends</h4>
      </div>
      <div class="gs-card">${hostHtml}</div>
    </div>

    <div class="gs-section">
      <div class="gs-sec-head">
        <h4>Join by Invite / Code</h4>
      </div>
      <div class="gs-card gs-join-row">
        <input type="text" class="inp sm gs-mono" data-field="inviteInput" value="${esc(nxGamingDrafts.inviteInput)}" placeholder="NEXIO-MC1:... or 5-letter code" aria-label="Invite or join code">
        <button type="button" class="btn sm primary gs-join-invite-btn">Join</button>
      </div>
    </div>

    ${nxRenderNetworkDrawerHtml(st)}
    ${nxRenderModsDrawerHtml()}
    ${nxRenderServersDrawerHtml()}
  </div>
  <footer class="gs-footer">
    <button type="button" class="btn sm wide gs-open-beta">${icon('settings')}Beta Settings</button>
  </footer>`;

  wireTabsAndFooter();

  // Warnings Check & Auto-Fix button
  const diagBtn = $('.gs-diagnose-btn', panel);
  if (diagBtn) diagBtn.onclick = () => nxRunEaglerDiagnose(diagBtn);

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

  // Wire peer Join buttons
  $$('.gs-peer-join', panel).forEach(btn => {
    btn.onclick = () => {
      const p = peers[+btn.dataset.peerIdx];
      if (!p) return;
      nxLaunchEaglercraft({
        joinCode: p.joinCode,
        relayUrl: p.relayUrl,
        worldName: p.worldName,
        hostName: p.player
      });
    };
  });

  // Wire Host & Invite controls
  if (isHosting) {
    $('.gs-copy-invite', panel).onclick = async () => {
      let inviteStr = st.invite;
      if (!inviteStr && api.eagler?.createInvite) {
        const res = await api.eagler.createInvite({
          worldName: st.presence?.worldName || 'Shared World',
          joinCode: st.presence?.joinCode || '',
          relayUrl: st.presence?.relayUrl || st.relayUrl
        }).catch(() => null);
        if (res?.ok && res.invite) inviteStr = res.invite;
      }
      if (!inviteStr) return toast('No invite available to copy.', 'err');
      const ok = await nxCopyText(inviteStr);
      toast(ok ? 'Invite copied to clipboard!' : 'Could not copy invite.', ok ? 'ok' : 'err');
    };
    $('.gs-copy-code', panel).onclick = async () => {
      const code = st.presence?.joinCode;
      if (!code) return toast('No join code set.', 'err');
      const ok = await nxCopyText(code);
      toast(ok ? `Join code ${code} copied!` : 'Could not copy join code.', ok ? 'ok' : 'err');
    };
    $('.gs-stop-host', panel).onclick = async () => {
      try {
        const next = await api.eagler.setPresence({ status: 'online' });
        nxApplyEaglerState(next);
        toast('Stopped sharing world on LAN.');
      } catch {
        toast('Could not stop sharing.', 'err');
      }
    };
  } else {
    const worldInp = $('[data-field="worldName"]', panel);
    const codeInp = $('[data-field="joinCode"]', panel);
    worldInp.addEventListener('input', () => { nxGamingDrafts.worldName = worldInp.value; });
    codeInp.addEventListener('input', () => { nxGamingDrafts.joinCode = codeInp.value; });

    const shareWorld = async () => {
      const worldName = worldInp.value.trim() || 'My Survival World';
      const joinCode = codeInp.value.trim();
      if (!joinCode) {
        codeInp.focus();
        return toast('Enter the 5-letter join code from Open to LAN.', 'err');
      }
      try {
        await api.eagler.createInvite({ worldName, joinCode, relayUrl: st.relayUrl }).catch(() => null);
        const next = await api.eagler.setPresence({
          status: 'hosting',
          worldName,
          joinCode,
          relayUrl: st.relayUrl
        });
        nxGamingDrafts.worldName = '';
        nxGamingDrafts.joinCode = '';
        nxApplyEaglerState(next);
        toast(`Sharing "${worldName}" on LAN!`, 'ok');
      } catch {
        toast('Could not share world on LAN.', 'err');
      }
    };
    $('.gs-share-world', panel).onclick = shareWorld;
    codeInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); shareWorld(); } });
  }

  // Wire Join by Invite / Code
  const inviteInp = $('[data-field="inviteInput"]', panel);
  inviteInp.addEventListener('input', () => { nxGamingDrafts.inviteInput = inviteInp.value; });
  const joinByInvite = async () => {
    const raw = inviteInp.value.trim();
    if (!raw) {
      inviteInp.focus();
      return toast('Paste an invite or 5-letter join code.', 'err');
    }
    try {
      const parsed = await api.eagler.parseInvite(raw);
      if (!parsed || parsed.error || !parsed.ok) {
        return toast(parsed?.error || 'Invalid invite or join code.', 'err');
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
  $('.gs-join-invite-btn', panel).onclick = joinByInvite;
  inviteInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); joinByInvite(); } });

  // Wire School-Network & Relays drawer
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

  // Wire Version Selector
  const verSel = $('.gs-version-sel', panel);
  if (verSel) {
    verSel.addEventListener('change', async () => {
      if (!api.eagler?.setVersion) return;
      try {
        const res = await api.eagler.setVersion(verSel.value);
        if (res && typeof res === 'object') {
          nxEaglerProfilesState.selectedVersion = res.selectedVersion || verSel.value;
          nxEaglerProfilesState.loaded = true;
          toast(`Switched to Eaglercraft ${nxEaglerProfilesState.selectedVersion}`, 'ok');
          if (api.eagler?.status) api.eagler.status().then(nxApplyEaglerState).catch(() => {});
          else if (gamingSidebar && gamingSidebar.isConnected) nxRenderGamingSidebar(gamingSidebar);
        }
      } catch {
        toast('Could not switch Eaglercraft version.', 'err');
      }
    });
  }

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
      if (srv.version && srv.version !== nxEaglerProfilesState.selectedVersion && api.eagler?.setVersion) {
        await api.eagler.setVersion(srv.version).catch(() => {});
        nxEaglerProfilesState.selectedVersion = srv.version;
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
      nxGamingDrafts.worldName = w.name;
      if (w.lastJoinCode) nxGamingDrafts.joinCode = w.lastJoinCode;
      if (w.version && w.version !== nxEaglerProfilesState.selectedVersion && api.eagler?.setVersion) {
        await api.eagler.setVersion(w.version).catch(() => {});
        nxEaglerProfilesState.selectedVersion = w.version;
      }
      toast(`Loaded "${w.name}" (${w.gamemode}, ${w.difficulty}) into Host form`, 'ok');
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
        <b>School Network &amp; Offline Cache</b>
        <small>Test relays for firewall blocks and cache Eaglercraft 1.8.8 HTML for offline play.</small>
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
