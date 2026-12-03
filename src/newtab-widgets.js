'use strict';

const NX_NEW_TAB_WIDGETS = [
  ['showWeather', 'Weather', 'Current conditions and the daily high and low', 'cloud'],
  ['showClock', 'Clock', 'Local time and date', 'history'],
  ['showFocusWidget', 'Focus timer', 'Start a session or see how much time is left', 'target'],
  ['showBookmarksWidget', 'Bookmarks', 'Saved count and quick access to the bookmark library', 'star'],
  ['jumpBackIn', 'Continue browsing', 'Recent sites and unread items from your reading list', 'glasses'],
  ['showDownloadsWidget', 'Downloads', 'Completed downloads and quick access to your download list', 'download'],
  ['showRatesWidget', 'Exchange rates', 'Daily reference rates for EUR, USD, GBP and JPY', 'globe']
];

function nxNewTabWidgetsAllowed() {
  return !active?.incognito && !active?.google && !$('#content').classList.contains('tab-canvas-mode');
}

function nxWidgetSettings() {
  openPage('settings', 'widgets');
}

function nxWidgetsPicker(anchor) {
  if (!nxNewTabWidgetsAllowed()) return;
  if (anchor.getAttribute('aria-expanded') === 'true') return closePop();
  const tab = active;
  let changed = false;
  const box = popover(anchor, `<div class="nt-widget-picker">
    <h3>Widgets</h3>
    ${NX_NEW_TAB_WIDGETS.map(([key, title, , symbol]) => `<label class="nt-widget-choice"><span>${icon(symbol)}${title}</span>
      <span class="switch"><input type="checkbox" data-widget="${key}" ${S.settings[key] ? 'checked' : ''}><b></b></span></label>`).join('')}
    <div class="nt-widget-picker-actions"><button class="btn sm" type="button" data-widget-settings>Settings</button>
      <button class="btn sm primary" type="button" data-widget-done>Done</button></div></div>`, {
    cls: 'nt-widget-picker-pop',
    onClose: () => {
      anchor.setAttribute('aria-expanded', 'false');
      if (changed && active === tab && active?.internal === 'newtab' && nxNewTabWidgetsAllowed()) renderInternal('newtab');
    }
  });
  anchor.setAttribute('aria-expanded', 'true');
  $$('[data-widget]', box).forEach(input => input.onchange = () => {
    S.settings[input.dataset.widget] = input.checked;
    changed = true;
    saveSettings();
  });
  $('[data-widget-settings]', box).onclick = () => { closePop(); nxWidgetSettings(); };
  $('[data-widget-done]', box).onclick = () => { closePop(); $('#nt-add-widgets')?.focus(); };
  $('input', box)?.focus();
}

function nxMountNewTabWidgets(el) {
  $('#nt-add-widgets', el)?.addEventListener('click', event => nxWidgetsPicker(event.currentTarget));
  $('#nt-downloads-widget', el)?.addEventListener('click', () => openPage('downloads'));
  const rates = $('#nt-rates-widget', el);
  if (rates) {
    rates.innerHTML = '<header><h2>Exchange rates</h2></header><p class="nt-widget-message" role="status">Loading rates…</p>';
    api.widgets.rates().catch(() => ({ error: 'Exchange rates are unavailable.' })).then(result => {
      if (!rates.isConnected) return;
      if (!result?.quotes?.length) { $('p', rates).textContent = result?.error || 'Exchange rates are unavailable.'; return; }
      const date = new Date(result.date + 'T12:00:00');
      rates.innerHTML = `<header><h2>1 EUR</h2><time datetime="${esc(result.date)}">${esc(date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}</time></header>
        <dl>${result.quotes.map(({ code, value }) => `<div><dt>${esc(code)}</dt><dd>${value.toLocaleString(undefined, { maximumFractionDigits: 3 })}</dd></div>`).join('')}</dl>
        <footer>Reference rates · Frankfurter</footer>`;
    });
  }
}
