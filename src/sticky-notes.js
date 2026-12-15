'use strict';

Object.assign(I, {
  notepad: '<path d="M5 3h14v14l-4 4H5zM15 21v-4h4M8 8h8M8 12h6"/>',
  notelink: '<path d="m10 13 4-4M7 16l-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0M14 8l1-1a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0"/>'
});

let stickyNotes;

function noteWebLink(raw) {
  if (typeof raw !== 'string' || raw.length > 2048) return '';
  const url = URL.parse(raw);
  return url && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
}

function noteEditorRuns(editor) {
  const runs = [];
  function append(text, style) {
    if (!text) return;
    const last = runs.at(-1);
    if (last && last.bold === style.bold && last.underline === style.underline && last.href === style.href) last.text += text;
    else runs.push({ text, ...style });
  }
  function walk(parent, style) {
    let hasPrevious = false, previousBlock = false;
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (previousBlock) append('\n', {});
        append(node.textContent, style);
        hasPrevious = true;
        previousBlock = false;
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const tag = node.tagName;
        const block = tag === 'DIV' || tag === 'P';
        if (hasPrevious && (block || previousBlock)) append('\n', {});
        if (tag === 'BR') {
          if (node.nextSibling || parent.childNodes.length > 1 && node.previousSibling?.nodeName !== 'BR') append('\n', {});
        } else {
          walk(node, { ...style,
            ...(tag === 'B' || tag === 'STRONG' || /^(bold|[6-9]00)$/.test(node.style.fontWeight) ? { bold: true } : {}),
            ...(tag === 'U' || /\bunderline\b/.test(node.style.textDecorationLine) ? { underline: true } : {}),
            ...(tag === 'A' ? { href: noteWebLink(node.getAttribute('href')) || undefined } : {}) });
        }
        hasPrevious = true;
        previousBlock = block;
      }
    }
  }
  walk(editor, {});
  return runs;
}

function renderNoteRuns(editor, runs) {
  editor.replaceChildren();
  for (const run of runs || []) {
    let node = document.createTextNode(run.text);
    const href = noteWebLink(run.href);
    for (const tag of [run.bold && 'strong', run.underline && 'u', href && 'a'].filter(Boolean)) {
      const wrapper = document.createElement(tag);
      if (tag === 'a') { wrapper.href = href; wrapper.title = 'Ctrl+click to open in Nexio'; }
      wrapper.append(node);
      node = wrapper;
    }
    editor.append(node);
  }
}

function replaceNoteText(runs, text) {
  const original = runs.map(run => run.text).join('');
  if (text === original) return runs;
  let start = 0, end = 0;
  const shared = Math.min(text.length, original.length);
  while (start < shared && text[start] === original[start]) start++;
  while (start + end < shared && text[text.length - end - 1] === original[original.length - end - 1]) end++;
  function sliceRuns(from, to) {
    let offset = 0;
    return runs.flatMap(run => {
      const part = run.text.slice(Math.max(0, from - offset), Math.max(0, to - offset));
      offset += run.text.length;
      return part ? [{ ...run, text: part }] : [];
    });
  }
  const inserted = text.slice(start, text.length - end);
  return [...sliceRuns(0, start), ...(inserted ? [{ text: inserted }] : []), ...sliceRuns(original.length - end, original.length)];
}

class StickyNotesPanel {
  constructor() {
    this.root = document.createElement('aside');
    this.root.id = 'sticky-notepad';
    this.root.hidden = true;
    this.root.setAttribute('aria-labelledby', 'sticky-notepad-title');
    this.root.innerHTML = `<header class="note-head"><h2 id="sticky-notepad-title">${icon('notepad')}Notepad</h2>
      <label class="note-opacity" title="Notepad opacity"><span>Opacity</span><input type="range" min="48" max="100" value="88" aria-label="Notepad opacity"></label>
      <button class="icon-btn" type="button" data-note="hide" aria-label="Hide notepad" title="Hide notepad">${icon('x')}</button></header>
      <div class="note-strip"><div role="tablist" aria-label="Notes"></div><button class="icon-btn" type="button" data-note="add" aria-label="New note" title="New note">${icon('plus')}</button></div>
      <div id="note-sheet" role="tabpanel" hidden>
        <div class="note-tools"><input type="text" maxlength="60" class="note-title" placeholder="Untitled note" aria-label="Note title">
          <button type="button" class="icon-btn" data-note="bold" aria-label="Bold" aria-pressed="false" title="Bold (Ctrl+B)"><b>B</b></button>
          <button type="button" class="icon-btn" data-note="underline" aria-label="Underline" aria-pressed="false" title="Underline (Ctrl+U)"><u>U</u></button>
          <button type="button" class="icon-btn" data-note="link" aria-label="Add link" title="Add link (Ctrl+K)">${icon('notelink')}</button>
          <button type="button" class="icon-btn" data-note="delete" aria-label="Delete note" title="Delete note">${icon('trash')}</button></div>
        <div class="note-mode"><label>Language <select class="note-language">${noteLanguageOptions()}</select></label></div>
        <div class="note-editor" role="textbox" aria-label="Note text" aria-multiline="true" contenteditable="true" spellcheck="true"></div>
        <textarea class="note-source" aria-label="Note code" placeholder="Write code…" rows="8"></textarea>
      </div>
      <p class="note-empty" hidden>Create a note to start writing.</p>
      <footer class="note-status"><span role="status" aria-live="polite"></span><button class="btn sm" type="button" data-note="copy" hidden>Save a copy</button></footer>`;
    this.editor = $('.note-editor', this.root);
    this.source = $('.note-source', this.root);
    this.language = $('.note-language', this.root);
    this.codeEditor = bindNoteTextarea(this.source, () => this.language.value);
    this.language.onchange = () => {
      if (this.mode === 'plain') this.codeRuns = noteEditorRuns(this.editor);
      this.showMode(this.language.value, this.readRuns());
      this.queueSave();
    };
    this.source.oninput = () => this.queueSave();
    this.title = $('.note-title', this.root);
    this.tabs = $('[role=tablist]', this.root);
    this.status = $('[role=status]', this.root);
    this.copy = $('[data-note=copy]', this.root);
    this.opacity = $('.note-opacity input', this.root);
    this.notes = [];
    this.title.oninput = () => { this.updateTabTitle(); this.queueSave(); };
    this.editor.oninput = () => this.queueSave();
    this.editor.onpaste = event => {
      event.preventDefault();
      document.execCommand('insertText', false, event.clipboardData?.getData('text/plain') || '');
    };
    this.editor.ondrop = event => event.preventDefault();
    this.opacity.oninput = () => this.setOpacity(Number(this.opacity.value));
    this.opacity.onchange = () => this.change('opacity', { opacity: Number(this.opacity.value) });
    this.root.addEventListener('pointerdown', event => {
      if (event.target.closest('[data-note=bold], [data-note=underline], [data-note=link]')) event.preventDefault();
    });
    this.root.addEventListener('click', event => { void this.click(event); });
    this.root.addEventListener('keydown', event => { void this.keydown(event); });
    document.addEventListener('selectionchange', () => this.updateFormat());
    document.body.append(this.root);
  }

  setOpacity(value) {
    this.opacity.value = value;
    this.opacity.setAttribute('aria-valuetext', `${value}%`);
    this.root.style.setProperty('--note-opacity', `${value}%`);
  }

  async open(trigger) {
    if (!this.root.hidden) { this.hide(); return; }
    const request = this.request = {};
    this.trigger = trigger;
    if (!this.dirty && !this.saving) {
      const book = await api.notebook.list().catch(() => null);
      if (this.request !== request || !stickyNotesAllowed()) return;
      if (!book) return toast('Could not open the notepad.', 'err');
      this.notes = book.notes;
      this.setOpacity(book.opacity);
      if (this.notes.length) this.select(this.notes.find(note => note.id === this.selected?.id) || this.notes[0]);
      else if (!this.initialized) {
        const result = await this.change('add', { title: '', runs: [] });
        if (result?.note) { this.notes.push(result.note); this.select(result.note); }
        else this.select(null);
      } else this.select(null);
    }
    if (this.request !== request || !stickyNotesAllowed()) return;
    this.initialized = true;
    this.root.hidden = false;
    (this.selected ? (this.mode === 'plain' ? this.editor : this.source) : $('[data-note=add]', this.root)).focus({ preventScroll: true });
  }

  hide(restoreFocus = true) {
    this.request = null;
    if (this.root.hidden) return;
    void this.save();
    this.root.hidden = true;
    if (restoreFocus && this.trigger?.isConnected) this.trigger.focus({ preventScroll: true });
  }

  select(note) {
    this.selected = note;
    const sheet = $('#note-sheet', this.root);
    sheet.hidden = !note;
    $('.note-empty', this.root).hidden = !!note;
    this.title.value = note?.title || '';
    this.showMode(note?.language || 'plain', note?.runs || []);
    this.tabs.innerHTML = this.notes.map(item => `<button role="tab" type="button" id="note-tab-${esc(item.id)}" aria-controls="note-sheet" aria-selected="${item === note}"
      tabindex="${item === note ? '0' : '-1'}" data-note-tab="${esc(item.id)}">${esc(item.title || 'Untitled')}</button>`).join('');
    if (note) sheet.setAttribute('aria-labelledby', `note-tab-${note.id}`);
    this.copy.hidden = true;
    this.status.textContent = '';
  }

  readRuns() {
    return this.mode === 'plain' ? noteEditorRuns(this.editor) : replaceNoteText(this.codeRuns, this.source.value);
  }

  showMode(mode, runs) {
    this.mode = this.language.value = mode;
    const coding = mode !== 'plain';
    this.editor.hidden = coding;
    this.codeEditor.surface.hidden = !coding;
    for (const button of $$('[data-note=bold], [data-note=underline], [data-note=link]', this.root)) button.disabled = coding;
    if (coding) {
      this.codeRuns = runs;
      this.source.value = runs.map(run => run.text).join('');
      this.codeEditor.refresh();
    } else renderNoteRuns(this.editor, runs);
  }

  updateTabTitle() {
    const button = $('[aria-selected=true]', this.tabs);
    if (button) button.textContent = this.title.value.trim() || 'Untitled';
  }

  updateFormat() {
    if (this.root.hidden) return;
    const selection = getSelection();
    const inEditor = this.editor.contains(selection?.anchorNode);
    for (const format of ['bold', 'underline']) {
      $(`[data-note=${format}]`, this.root).setAttribute('aria-pressed', String(inEditor && document.queryCommandState(format)));
    }
  }

  async change(action, data) {
    const result = await api.notebook.edit(action, data).catch(() => null);
    if (!result?.ok) this.status.textContent = result?.error || 'Could not save your note.';
    return result;
  }

  queueSave() {
    this.dirty = true;
    this.status.textContent = 'Saving…';
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.save(); }, 280);
  }

  draft() { return { title: this.title.value, language: this.mode, runs: this.readRuns() }; }

  async save() {
    clearTimeout(this.timer);
    if (this.saving && !await this.saving) return false;
    if (!this.dirty || !this.selected) return true;
    const { id, revision } = this.selected;
    this.dirty = false;
    this.saving = this.change('save', { id, revision, ...this.draft() }).then(result => {
      if (result?.ok) {
        Object.assign(this.selected, result.note);
        this.copy.hidden = true;
        if (!this.dirty) this.status.textContent = 'Saved';
      } else {
        this.dirty = true;
        this.copy.hidden = !result?.conflict;
      }
      return !!result?.ok;
    }).finally(() => { this.saving = null; });
    return this.saving;
  }

  async selectTab(id) {
    const note = this.notes.find(item => item.id === id);
    if (!note || note === this.selected || !await this.save()) return;
    this.select(note);
    $('[aria-selected=true]', this.tabs)?.focus();
  }

  async add(copy = false) {
    if (!copy && !await this.save()) return;
    const draft = copy ? this.draft() : { title: '', runs: [] };
    if (copy) draft.title = `${draft.title.trim().slice(0, 52) || 'Untitled'} (copy)`;
    const result = await this.change('add', draft);
    if (!result?.ok) return;
    if (copy) {
      const latest = await api.notebook.list().catch(() => null);
      this.notes = latest ? latest.notes.filter(note => note.id !== result.note.id) : this.notes;
      this.dirty = false;
    }
    this.notes.push(result.note);
    this.select(result.note);
    this.title.focus();
  }

  async remove() {
    if (!this.selected || !await this.save()) return;
    const { id, revision, title } = this.selected;
    if (!await modal(`Delete “${title || 'Untitled'}”?`, [], 'Delete note')) return;
    const result = await this.change('delete', { id, revision });
    if (!result?.ok) return;
    const index = this.notes.findIndex(note => note.id === id);
    this.notes.splice(index, 1);
    this.select(this.notes[Math.min(index, this.notes.length - 1)] || null);
    ($('[aria-selected=true]', this.tabs) || $('[data-note=add]', this.root)).focus();
  }

  async insertLink() {
    const note = this.selected;
    if (!note) return;
    this.editor.focus({ preventScroll: true });
    const selection = getSelection();
    const current = selection.rangeCount ? selection.getRangeAt(0) : null;
    const range = current && this.editor.contains(current.commonAncestorContainer) ? current.cloneRange() : null;
    const result = await modal('Add a link', [{ label: 'Web address', placeholder: 'https://example.com' }], 'Add link');
    if (!result || note !== this.selected || this.root.hidden) return;
    const href = noteWebLink(result[0].trim());
    if (!href) { this.status.textContent = 'Enter a complete HTTP or HTTPS address.'; return; }
    this.editor.focus({ preventScroll: true });
    if (range) { selection.removeAllRanges(); selection.addRange(range); }
    if (range && !range.collapsed) document.execCommand('createLink', false, href);
    else document.execCommand('insertHTML', false, `<a href="${esc(href)}">${esc(href)}</a>`);
    this.queueSave();
  }

  openLink(anchor) {
    const href = noteWebLink(anchor?.getAttribute('href'));
    if (href && stickyNotesAllowed()) createTab(href, { afterActive: true });
  }

  async click(event) {
    const anchor = event.target.closest('.note-editor a');
    if (anchor) { event.preventDefault(); if (event.ctrlKey || event.metaKey) this.openLink(anchor); return; }
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.noteTab) return this.selectTab(button.dataset.noteTab);
    switch (button.dataset.note) {
      case 'hide': this.hide(); break;
      case 'add': await this.add(); break;
      case 'copy': await this.add(true); break;
      case 'delete': await this.remove(); break;
      case 'link': await this.insertLink(); break;
      case 'bold':
      case 'underline':
        this.editor.focus({ preventScroll: true });
        document.execCommand(button.dataset.note);
        this.queueSave();
        this.updateFormat();
        break;
    }
  }

  async keydown(event) {
    if (event.key === 'Escape') { event.stopPropagation(); this.hide(); return; }
    const tab = event.target.closest('[role=tab]');
    if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      const at = this.notes.findIndex(note => note.id === tab.dataset.noteTab);
      const length = this.notes.length;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? length - 1 : (at + (event.key === 'ArrowLeft' ? -1 : 1) + length) % length;
      return this.selectTab(this.notes[next].id);
    }
    if (event.target !== this.editor) return;
    if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      document.execCommand('insertText', false, '\t');
      return;
    }
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === 'b' || key === 'u') event.stopPropagation();
    if (key === 'k') { event.preventDefault(); event.stopPropagation(); await this.insertLink(); }
    if (event.key === 'Enter') {
      const anchor = getSelection()?.anchorNode?.parentElement?.closest('a');
      if (anchor && this.editor.contains(anchor)) { event.preventDefault(); event.stopPropagation(); this.openLink(anchor); }
    }
  }
}

function stickyNotesAllowed() {
  return !S.win?.incognito && !active?.incognito && !active?.google;
}

function toggleStickyNotes(trigger) {
  if (!stickyNotesAllowed()) return toast('Open the notepad from a regular tab.');
  stickyNotes ||= new StickyNotesPanel();
  return stickyNotes.open(trigger);
}

window.addEventListener('beforeunload', () => { void stickyNotes?.save(); });
