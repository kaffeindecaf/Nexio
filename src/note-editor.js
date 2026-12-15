'use strict';

function noteLanguageOptions() {
  return Object.entries(NOTE_LANGUAGES).map(([id, label]) => `<option value="${id}">${label}</option>`).join('');
}

function noteIndentEdit(text, start, end, language, outdent) {
  const indent = language === 'plain' ? '\t' : ' '.repeat(language === 'python' ? 4 : 2);
  const lineStart = start === 0 ? 0 : text.lastIndexOf('\n', start - 1) + 1;
  if (!outdent && start === end) {
    const gap = indent === '\t' ? indent : ' '.repeat(indent.length - (start - lineStart) % indent.length);
    return { start, end, replacement: gap, selectionStart: start + gap.length, selectionEnd: start + gap.length };
  }
  const last = text.indexOf('\n', end > start && text[end - 1] === '\n' ? end - 1 : end);
  const lineEnd = last === -1 ? text.length : last;
  const lines = text.slice(lineStart, lineEnd).split('\n');
  if (!outdent) {
    const replacement = lines.map(line => indent + line).join('\n');
    return { start: lineStart, end: lineEnd, replacement, selectionStart: lineStart, selectionEnd: lineStart + replacement.length };
  }
  let firstRemoved = 0;
  const replacement = lines.map((line, index) => {
    const count = line.startsWith('\t') ? 1 : Math.min(indent.length, line.match(/^ */)[0].length);
    if (index === 0) firstRemoved = count;
    return line.slice(count);
  }).join('\n');
  const selectionStart = start === end ? Math.max(lineStart, start - firstRemoved) : lineStart;
  return { start: lineStart, end: lineEnd, replacement, selectionStart,
    selectionEnd: start === end ? selectionStart : lineStart + replacement.length };
}

function bindNoteTextarea(textarea, language) {
  const surface = document.createElement('div');
  surface.className = 'note-code-surface';
  const display = document.createElement('pre');
  display.setAttribute('aria-hidden', 'true');
  const code = document.createElement('code');
  display.append(code);
  textarea.before(surface);
  surface.append(display, textarea);
  let revision = 0;
  let timer;
  let moveFocus = false;
  function syncScroll() {
    display.scrollTop = textarea.scrollTop;
    display.scrollLeft = textarea.scrollLeft;
  }
  function refresh() {
    const mode = language();
    const value = textarea.value;
    const request = ++revision;
    clearTimeout(timer);
    const coding = mode !== 'plain';
    textarea.spellcheck = !coding;
    surface.classList.toggle('code-mode', coding);
    surface.classList.remove('has-highlight');
    if (!coding || !value || value.length > 24_000) return;
    timer = setTimeout(async () => {
      const nodes = await api.notebook.highlight(mode, value).catch(() => null);
      if (!nodes || request !== revision) return;
      function render(node) {
        if (node.type === 'text') return document.createTextNode(node.value);
        const span = document.createElement('span');
        span.className = (node.properties?.className || []).join(' ');
        span.append(...node.children.map(render));
        return span;
      }
      code.replaceChildren(...nodes.map(render), '\n');
      surface.classList.add('has-highlight');
      syncScroll();
    }, 40);
  }
  textarea.addEventListener('input', refresh);
  textarea.addEventListener('scroll', syncScroll);
  textarea.addEventListener('blur', () => { moveFocus = false; });
  textarea.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (!moveFocus) event.stopPropagation();
      moveFocus = true;
      return;
    }
    if (event.key !== 'Tab') { moveFocus = false; return; }
    if (moveFocus || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) { moveFocus = false; return; }
    event.preventDefault();
    event.stopPropagation();
    const edit = noteIndentEdit(textarea.value, textarea.selectionStart, textarea.selectionEnd, language(), event.shiftKey);
    if (textarea.value.slice(edit.start, edit.end) === edit.replacement) return;
    textarea.setSelectionRange(edit.start, edit.end);
    if (!document.execCommand('insertText', false, edit.replacement)) {
      textarea.setRangeText(edit.replacement, edit.start, edit.end);
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }
    textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
  });
  textarea.title = 'Tab indents. Press Esc then Tab to move focus.';
  return { surface, refresh };
}
