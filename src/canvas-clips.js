'use strict';

const canvasClips = (() => {
  let clips = null, loading = null, generation = 0, jump = 0;
  let tray = null;
  const counts = new Map();
  const normalTab = tab => !tab.incognito && !tab.google && !tab.internal && !tab.closing;
  const count = url => counts.get(url) || 0;

  function refresh() {
    const request = ++generation;
    loading = api.canvasClips.list().then(data => {
      if (request !== generation) return;
      clips = data;
      counts.clear();
      for (const clip of clips || []) counts.set(clip.url, count(clip.url) + 1);
      tabCanvas.schedule();
      if (tray && !tray.dirty) render(tray);
    }).catch(() => {
      if (request === generation && tray && !tray.dirty) render(tray, 'Could not load clips.');
    }).finally(() => { if (request === generation) loading = null; });
    return loading;
  }

  function ensure() {
    if (S.win?.incognito) return;
    return loading || (clips === null ? refresh() : undefined);
  }

  function render(panel, error = '') {
    const { el, url, selected } = panel;
    if (openPop?.el !== el) return;
    const visible = (clips || []).filter(clip => !url || clip.url === url);
    $('[data-all-clips]', el).hidden = !url;
    $('[data-copy-clips]', el).disabled = visible.length === 0;
    const body = $('.canvas-clips-list', el);
    body.innerHTML = visible.map(clip => `
      <article class="canvas-clip" data-clip="${esc(clip.id)}">
        <button class="canvas-clip-source" type="button" data-jump title="Find this passage in the source tab">
          ${icon('link')}<span>${esc(clip.title || hostOf(clip.url))}</span>${icon('fwd')}
        </button>
        <blockquote>${esc(clip.quote)}</blockquote>
        ${selected === clip.id ? `<form>
          <label>Research note<textarea class="inp" maxlength="2000" rows="3">${esc(clip.note)}</textarea></label>
          <div class="canvas-clip-actions"><button class="btn sm primary">Save note</button><button class="btn sm" type="button" data-cancel>Cancel</button></div>
        </form>` : `
          ${clip.note ? `<p class="canvas-clip-note">${esc(clip.note)}</p>` : ''}
          <div class="canvas-clip-actions"><button class="btn sm" type="button" data-note>${clip.note ? 'Edit note' : 'Add note'}</button>
            <button class="btn sm" type="button" data-make-card>Make study card</button>
            <button class="icon-btn" type="button" data-delete aria-label="Remove clip">${icon('x')}</button></div>`}
      </article>`).join('');
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.className = 'canvas-clips-empty';
      empty.textContent = error || (clips === null ? 'Loading clips…' : url ? 'No clips from this page.' : 'Select text on a web page, then right-click and choose Save to Canvas Clips.');
      body.appendChild(empty);
    }

    for (const [index, row] of [...body.children].entries()) {
      const clip = visible[index];
      if (!clip) continue;
      $('[data-jump]', row).onclick = () => openSource(clip);
      const makeCard = $('[data-make-card]', row);
      if (makeCard) makeCard.onclick = () => studyCards.open(clip);
      const note = $('[data-note]', row);
      if (note) note.onclick = () => {
        panel.selected = clip.id;
        panel.dirty = false;
        render(panel);
        $('textarea', el)?.focus();
      };
      const remove = $('[data-delete]', row);
      if (remove) remove.onclick = async () => {
        remove.disabled = true;
        const result = await api.canvasClips.edit('delete', { id: clip.id, revision: clip.revision }).catch(() => null);
        if (!result?.ok) toast(result?.error || 'Could not remove clip.', 'err');
        await refresh();
      };
      const form = $('form', row);
      if (!form) continue;
      const input = $('textarea', form);
      input.oninput = () => { panel.dirty = true; };
      $('[data-cancel]', form).onclick = () => {
        panel.dirty = false;
        panel.selected = '';
        render(panel);
      };
      form.onsubmit = async event => {
        event.preventDefault();
        const button = $('button', form);
        button.disabled = true;
        input.readOnly = true;
        panel.dirty = true;
        const result = await api.canvasClips.edit('note', { id: clip.id, revision: clip.revision, note: input.value }).catch(() => null);
        if (!result?.ok) {
          button.disabled = false;
          input.readOnly = false;
          return toast(result?.error || 'Could not save note.', 'err');
        }
        panel.dirty = false;
        panel.selected = '';
        await refresh();
      };
    }
  }

  function open(anchor = $('#btn-tab-canvas'), url = '', selected = '') {
    if (S.win?.incognito) return toast('Open Canvas Clips from a regular window.');
    const el = popover(anchor, `
      <header class="canvas-clips-head">
        <strong>${icon('bookmark')}Canvas Clips</strong>
        <button class="icon-btn" type="button" data-close-clips aria-label="Close Canvas Clips">${icon('x')}</button>
      </header>
      <div class="canvas-clips-bar">
        <button class="btn sm" type="button" data-all-clips hidden>All clips</button>
        <button class="btn sm" type="button" data-copy-clips>${icon('copy')}Copy research brief</button>
        <button class="btn sm" type="button" data-study-cards>${icon('glasses')}Study Cards</button>
      </div>
      <div class="canvas-clips-list"></div>`, { cls: 'canvas-clips', onClose: () => { tray = null; } });
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Canvas Clips');
    const panel = tray = { el, url, selected, dirty: false };
    $('[data-study-cards]', el).onclick = () => studyCards.open();
    $('[data-close-clips]', el).onclick = () => { closePop(); anchor.focus(); };
    $('[data-all-clips]', el).onclick = () => {
      panel.url = '';
      render(panel);
    };
    $('[data-copy-clips]', el).onclick = async () => {
      if (clips === null) return;
      const visible = clips.filter(clip => !panel.url || panel.url === clip.url);
      try {
        await navigator.clipboard.writeText(researchBrief(visible));
        toast('Research brief copied');
      } catch { toast('Could not copy the research brief.', 'err'); }
    };
    render(panel);
    void ensure();
  }

  function researchBrief(items) {
    const sources = new Map();
    for (const clip of items) {
      if (!sources.has(clip.url)) sources.set(clip.url, []);
      sources.get(clip.url).push(clip);
    }
    const plain = text => text.replace(/[\\`*_{}\[\]<>#!~|+\-]/g, '\\$&');
    const blocks = ['# Research brief'];
    for (const [url, passages] of sources) {
      const title = (passages[0].title || hostOf(url)).replace(/\s+/gu, ' ');
      blocks.push(`## ${plain(title)}\n\nSource: <${url}>\n`);
      for (const clip of passages) {
        blocks.push(`> ${plain(clip.quote)}\n`);
        if (clip.note) blocks.push(`Note: ${plain(clip.note)}\n`);
      }
    }
    return blocks.join('\n') + '\n';
  }

  async function capture({ wcId, clipToken }) {
    const result = await api.canvasClips.capture(wcId, clipToken).catch(() => null);
    if (!result?.clip) return toast(result?.error || 'Could not save this passage.', 'err');
    await refresh();
    open($('#btn-tab-canvas'), result.clip.url, result.clip.id);
  }

  async function openSource(clip) {
    closePop();
    const request = ++jump;
    const tab = tabs.find(tab => normalTab(tab) && tab.url === clip.url) ||
      createTab(clip.url, { afterActive: true, dupCheck: false });
    tabCanvas.openClipTab(tab);
    for (let i = 0; i < 160; i++) {
      if (request !== jump || active !== tab || tab.closing) return;
      if (tab.error || (tab.ready && !tab.loading)) break;
      await new Promise(resolve => setTimeout(resolve, 75));
    }
    if (request !== jump || active !== tab || tab.closing) return;
    if (!tab.ready || tab.loading || tab.error || tab.url !== clip.url) {
      return toast('The original page could not be opened for this clip.', 'err');
    }
    $('#find-input').value = clip.quote;
    openFind();
  }

  api.on('canvas-clips:changed', () => { if (clips !== null || tray) void refresh(); });
  return { capture, count, ensure, open, openSource };
})();
