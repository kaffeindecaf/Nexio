'use strict';
/* =====================================================================
   Nexio Gaming Sidebar & Beta/Experimental Settings (Eaglercraft 1.8.8 LAN)
   ===================================================================== */

Object.assign(I, {
  gamepad: '<rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 11h.01M17 13h.01"/>'
});

const GAMING_SIDEBAR_PANEL = -5;
const EAGLER_DEFAULT_URL = 'https://eaglercraft.com/mc/1.8.8/';

let nxEaglerState = null;
let gamingSidebar = null;
let nxGamingJoinBannerTimer = null;

const nxGamingDrafts = {
  worldName: '',
  joinCode: '',
  inviteInput: ''
};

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

function nxSortedPeers(peers) {
  const rank = { hosting: 0, playing: 1, online: 2 };
  return (Array.isArray(peers) ? peers.slice() : []).sort((a, b) => {
    const ra = rank[a?.status] ?? 3;
    const rb = rank[b?.status] ?? 3;
    if (ra !== rb) return ra - rb;
    return String(a?.player || '').localeCompare(String(b?.player || ''));
  });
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

/* ------------------------------------------------------------ state sync */
function nxApplyEaglerState(state) {
  if (!state || typeof state !== 'object') return;
  const prev = nxEaglerState;
  nxEaglerState = state;

  const railChanged = !prev || prev.installed !== state.installed || prev.enabled !== state.enabled;
  if (railChanged && typeof nxRenderSidebar === 'function') {
    nxRenderSidebar();
  }

  if (gamingSidebar && gamingSidebar.isConnected) {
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
}

function nxOpenGamingTab() {
  nxLaunchEaglercraft();
  nxClosePanel();
}

function nxCloseGamingSidebar() {
  if (!gamingSidebar) return;
  gamingSidebar.remove();
  gamingSidebar = null;
  $('#sb-rail [data-act="gaming"]')?.setAttribute('aria-expanded', 'false');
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

function nxRenderGamingSidebar(panel) {
  if (!panel) return;
  const focusSnap = nxCaptureSidebarFocus(panel);
  const st = nxEaglerState;

  if (!st) {
    panel.innerHTML = `<div class="gs-scroll">
      <div class="gs-card gs-empty-card">
        <p class="gs-muted" role="status">Loading Gaming hub…</p>
      </div>
    </div>`;
    return;
  }

  if (!st.installed) {
    panel.innerHTML = `<div class="gs-scroll">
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
      <p class="gs-soon">More games (Roblox &amp; more) coming soon</p>
    </footer>`;

    $('.gs-install-btn', panel).onclick = async () => {
      const btn = $('.gs-install-btn', panel);
      btn.disabled = true;
      try {
        const next = await api.eagler.install();
        nxApplyEaglerState(next);
        toast('Eaglercraft 1.8.8 LAN Addon enabled!', 'ok');
      } catch {
        btn.disabled = false;
        toast('Could not install addon.', 'err');
      }
    };
    $('.gs-open-beta', panel).onclick = () => openPage('settings', 'beta');
    return;
  }

  const peers = nxSortedPeers(st.peers);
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

  panel.innerHTML = `<div class="gs-scroll">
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
      <button type="button" class="btn primary wide gs-play-btn">${icon('play')}Play Eaglercraft 1.8.8</button>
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
  </div>
  <footer class="gs-footer">
    <button type="button" class="btn sm wide gs-open-beta">${icon('settings')}Beta Settings</button>
    <p class="gs-soon">More games (Roblox &amp; more) coming soon</p>
  </footer>`;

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

  // Footer
  $('.gs-open-beta', panel).onclick = () => openPage('settings', 'beta');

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

  return `<div class="beta-addon beta-addon-installed">
    <div class="beta-addon-head">
      <div class="beta-addon-title">
        ${icon('gamepad')}
        <div>
          <div class="beta-addon-name-row">
            <strong>Eaglercraft 1.8.8 LAN Addon</strong>
            <span class="beta-badge">Active</span>
          </div>
          <small>Gaming sidebar &amp; automatic LAN discovery are enabled.</small>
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
