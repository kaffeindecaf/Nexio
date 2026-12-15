'use strict';

const AI_SIDEBAR_PANEL = -4;
const AI_SIDEBAR_PROVIDERS = new Map([
  ['chatgpt', { name: 'ChatGPT', url: 'https://chatgpt.com/' }],
  ['gemini', { name: 'Gemini', url: 'https://gemini.google.com/app' }],
  ['deepseek', { name: 'DeepSeek', url: 'https://chat.deepseek.com/' }]
]);
const AI_SIDEBAR_ORIGINS = new Set(Array.from(AI_SIDEBAR_PROVIDERS.values(), provider => new URL(provider.url).origin));
let aiSidebar;

function nxToggleAiSidebar() {
  if (nxPanel === AI_SIDEBAR_PANEL) {
    nxClosePanel();
    $('#sb-rail [data-act="ai-chat"]')?.focus();
    return;
  }
  if (!S.settings || S.win?.incognito || active?.incognito || active?.google) {
    return toast('Open AI chat from a regular tab.');
  }
  nxClosePanel();
  if (!S.settings.sidebar) {
    S.settings.sidebar = true;
    saveSettings();
    nxRenderSidebar();
  }

  const panel = document.createElement('section');
  panel.className = 'ai-sidebar';
  panel.setAttribute('aria-labelledby', 'sb-panel-title');
  panel.innerHTML = `<div class="ai-sidebar-toolbar">
    <select class="inp" aria-label="AI chat provider">
      <option value="" selected disabled>Choose a provider</option>
      ${Array.from(AI_SIDEBAR_PROVIDERS, ([value, provider]) => `<option value="${value}">${provider.name}</option>`).join('')}
    </select>
    <span class="ai-sidebar-origin" aria-label="Website"></span>
  </div>
  <div class="ai-sidebar-page">
    <p class="ai-sidebar-status" role="status">Choose ChatGPT, Gemini, or DeepSeek to open its web chat.</p>
    <button class="btn sm ai-sidebar-retry" type="button" hidden>Retry</button>
  </div>`;
  aiSidebar = panel;
  nxPanel = AI_SIDEBAR_PANEL;
  $('#sb-panel-title').textContent = 'AI chat';
  $('#sb-panel-pop').hidden = true;
  const button = $('#sb-rail [data-act="ai-chat"]');
  button?.classList.add('on');
  button?.setAttribute('aria-expanded', 'true');
  $('#sb-views').appendChild(panel);
  document.body.classList.add('sb-open');

  const select = $('select', panel);
  select.addEventListener('change', () => nxLoadAiProvider(panel));
  $('.ai-sidebar-retry', panel).onclick = () => nxLoadAiProvider(panel);
  select.focus();
}

function nxLoadAiProvider(panel) {
  const provider = AI_SIDEBAR_PROVIDERS.get($('select', panel).value);
  if (panel !== aiSidebar || !provider) return;
  $('webview', panel)?.remove();
  $('#sb-panel-pop').hidden = false;
  const status = $('.ai-sidebar-status', panel);
  const retry = $('.ai-sidebar-retry', panel);
  const origin = $('.ai-sidebar-origin', panel);
  function setStatus(message = '', failed = false) {
    status.hidden = !message;
    status.textContent = message;
    retry.hidden = !failed;
  }
  origin.textContent = new URL(provider.url).hostname;
  origin.title = provider.url;
  setStatus(`Loading ${provider.name}…`);

  const view = document.createElement('webview');
  view.className = 'ai-sidebar-guest';
  view.hidden = true;
  view.setAttribute('aria-label', `${provider.name} web chat`);
  view.setAttribute('partition', 'persist:emi');
  view.setAttribute('allowpopups', '');
  view.setAttribute('webpreferences', 'contextIsolation=yes, sandbox=yes, nexioAiSidebar=yes');
  let responseError;
  view.addEventListener('did-navigate', event => {
    const url = URL.parse(event.url);
    origin.textContent = url?.host || url?.protocol || '';
    origin.title = url?.origin || '';
    responseError = event.httpResponseCode >= 400 ? `${provider.name} returned HTTP ${event.httpResponseCode}.` : '';
    if (responseError) setStatus(responseError, true);
  });
  view.addEventListener('dom-ready', () => {
    setStatus(responseError, !!responseError);
    view.hidden = false;
  });
  function showFailure() {
    view.hidden = true;
    setStatus(`Couldn’t load ${provider.name}. Try again or open it in a tab.`, true);
  }
  view.addEventListener('did-fail-load', event => {
    if (event.isMainFrame && event.errorCode !== -3) showFailure();
  });
  view.addEventListener('render-process-gone', showFailure);
  view.src = provider.url;
  $('.ai-sidebar-page', panel).appendChild(view);
}

function nxOpenAiProviderTab() {
  const provider = aiSidebar && AI_SIDEBAR_PROVIDERS.get($('select', aiSidebar).value);
  if (!provider) return;
  createTab(provider.url, { afterActive: true });
  nxClosePanel();
}

function nxCloseAiSidebar() {
  if (!aiSidebar) return;
  aiSidebar.remove();
  aiSidebar = null;
  $('#sb-rail [data-act="ai-chat"]')?.setAttribute('aria-expanded', 'false');
}

SC['ctrl+alt+a'] = nxToggleAiSidebar;
