'use strict';

const studyCards = (() => {
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  let preferredDeck = '';

  function open(clip) {
    if (S.win?.incognito || active?.incognito || active?.google) {
      return toast('Open Study Cards from a regular tab.');
    }
    const existing = $('#study-cards');
    if (existing?.open) return;
    existing?.remove();
    const previousFocus = document.activeElement;
    closePop();

    const dialog = document.createElement('dialog');
    dialog.id = 'study-cards';
    dialog.setAttribute('aria-labelledby', 'study-cards-title');
    dialog.innerHTML = '<header class="study-header"><div><h2 id="study-cards-title">Study Cards</h2><p data-study-status role="status"></p></div>' +
      '<button class="icon-btn" type="button" data-action="close" aria-label="Close Study Cards">' + icon('x') + '</button></header>' +
      '<div data-study-body></div><p class="study-error" data-study-error role="alert" hidden></p>';
    const body = $('[data-study-body]', dialog);
    const status = $('[data-study-status]', dialog);
    const error = $('[data-study-error]', dialog);

    let cards = [];
    let deck = preferredDeck;
    let mode = clip ? 'edit' : 'list';
    let selected = null;
    let revealed = false;
    let busy = false;

    const deckNames = () => [...new Set(cards.map(card => card.deck))].sort((a, b) => a.localeCompare(b));
    const visibleCards = () => cards.filter(card => !deck || card.deck === deck);
    const dueCards = () => visibleCards().filter(card => card.dueAt <= Date.now()).sort((a, b) => a.dueAt - b.dueAt);
    const showError = (message = '') => { error.hidden = !message; error.textContent = message; };

    function render(focusSelector) {
      const names = deckNames();
      const options = names.map(name => '<option value="' + esc(name) + '">' + esc(name) + '</option>').join('');
      if (mode === 'edit') {
        const source = selected?.source || clip;
        status.textContent = selected ? 'Edit card' : 'New card from Canvas Clips';
        body.innerHTML = '<form class="study-form"><label>Deck<input class="inp" name="deck" list="study-decks" maxlength="60" required></label>' +
          '<datalist id="study-decks">' + options + '</datalist>' +
          '<label>Question<textarea class="inp" name="question" rows="2" maxlength="300" required placeholder="What do you want to recall?"></textarea></label>' +
          '<label>Answer<textarea class="inp" name="answer" rows="3" maxlength="1600" required></textarea></label>' +
          '<details class="study-source"><summary>Original passage · ' + esc(source.title || hostOf(source.url)) +
          '</summary><blockquote>' + esc(source.quote) + '</blockquote></details>' +
          '<footer class="study-actions"><button class="btn primary" type="submit">Save card</button>' +
          '<button class="btn" type="button" data-action="list">Cancel</button>' +
          (selected ? '<button class="btn danger study-remove" type="button" data-action="delete">Delete card</button>' : '') + '</footer></form>';
        const form = $('form', body);
        form.elements.deck.value = selected?.deck || deck || 'General';
        form.elements.question.value = selected?.question || '';
        form.elements.answer.value = selected?.answer || clip.quote;
      } else if (mode === 'review') {
        const queue = dueCards();
        selected = queue[0] || null;
        status.textContent = selected ? queue.length + ' due · ' + selected.deck : 'Review complete';
        body.innerHTML = selected
          ? '<section class="study-review"><h3>' + esc(selected.question) + '</h3>' + (revealed
            ? '<p class="study-answer">' + esc(selected.answer) + '</p><button class="btn sm" type="button" data-action="source">' +
              icon('link') + 'Find original passage</button>'
            : '') + '</section><footer class="study-actions">' + (revealed
            ? '<button class="btn" type="button" data-action="again">Again in 10 minutes</button><button class="btn primary" type="button" data-action="remembered">Remembered</button>'
            : '<button class="btn primary" type="button" data-action="reveal">Reveal answer</button>') +
            '<button class="btn" type="button" data-action="list">Back to cards</button></footer>'
          : '<p class="study-empty">You’ve reviewed every card due in this deck.</p><button class="btn" type="button" data-action="list">Back to cards</button>';
      } else {
        const visible = visibleCards();
        const due = dueCards().length;
        status.textContent = visible.length + (visible.length === 1 ? ' card' : ' cards') + ' · ' + due + ' due';
        body.innerHTML = (cards.length ? '<div class="study-toolbar"><label>Deck<select class="inp" aria-label="Study deck" data-deck>' +
          '<option value="">All decks</option>' + options + '</select></label>' +
          '<button class="btn primary" type="button" data-action="review"' + (due ? '' : ' disabled') + '>Review due cards</button></div>' : '') +
          (visible.length ? '<ul class="study-list">' + visible.map(card => '<li><button type="button" data-action="edit" data-id="' + card.id +
            '"><strong>' + esc(card.question) + '</strong><span>' + esc(card.deck) + ' · ' +
            (card.dueAt <= Date.now() ? 'Due now' : esc(date.format(card.dueAt))) + '</span></button></li>').join('') + '</ul>'
            : '<p class="study-empty">Select text on a web page and save it to Canvas Clips. Choose Make study card to turn the passage into a question.</p>');
        const select = $('[data-deck]', body);
        if (select) select.value = deck;
      }
      if (focusSelector) $(focusSelector, dialog)?.focus();
    }

    async function mutate(action, change) {
      if (busy) return null;
      busy = true;
      showError();
      const controls = [...body.querySelectorAll('button, input, select, textarea')].filter(el => !el.disabled);
      controls.forEach(el => { el.disabled = true; });
      const result = await api.studyCards.edit(action, change).catch(() => null);
      controls.forEach(el => { el.disabled = false; });
      busy = false;
      if (!dialog.open) return null;
      if (!result?.ok) {
        showError(result?.error || 'Could not save your change.');
        if (result?.conflict && mode !== 'edit') {
          revealed = false;
          void load();
        }
        return null;
      }
      cards = result.cards;
      return result;
    }

    async function load() {
      status.textContent = 'Loading cards…';
      body.replaceChildren();
      const data = await api.studyCards.list().catch(() => null);
      if (!dialog.open) return;
      if (!Array.isArray(data)) {
        status.textContent = '';
        showError('Could not load Study Cards.');
        return;
      }
      cards = data;
      if (!deckNames().includes(deck)) deck = '';
      render(mode === 'edit' ? '[name="question"]' : '[data-action="review"]:enabled, [data-action="reveal"], [data-action="edit"], [data-action="list"]');
    }

    dialog.onchange = event => {
      if (!event.target.matches('[data-deck]')) return;
      preferredDeck = deck = event.target.value;
      render('[data-deck]');
    };
    dialog.onsubmit = async event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.target));
      const result = await mutate(selected ? 'save' : 'add', {
        ...values, clipId: clip?.id, id: selected?.id, revision: selected?.revision
      });
      if (!result) return;
      preferredDeck = deck = result.card.deck;
      mode = 'list';
      render('[data-action="review"]:enabled, [data-action="edit"]');
    };
    dialog.onclick = async event => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const { action, id } = button.dataset;
      if (action === 'close') return dialog.close();
      if (busy) return;
      showError();
      switch (action) {
        case 'list':
          if (mode === 'edit' && !selected && clip) return dialog.close();
          mode = 'list';
          await load();
          break;
        case 'review':
          mode = 'review';
          revealed = false;
          render('[data-action="reveal"], [data-action="list"]');
          break;
        case 'edit':
          selected = cards.find(card => card.id === id);
          if (!selected) return;
          mode = 'edit';
          render('[name="question"]');
          break;
        case 'reveal':
          revealed = true;
          render('[data-action="remembered"]');
          break;
        case 'source':
          dialog.close();
          void canvasClips.openSource(selected.source);
          break;
        case 'again':
        case 'remembered':
          if (!revealed || !selected || !await mutate('review', { id: selected.id, revision: selected.revision, grade: action })) return;
          revealed = false;
          render('[data-action="reveal"], [data-action="list"]');
          break;
        case 'delete':
          if (!await mutate('delete', { id: selected.id, revision: selected.revision })) return;
          if (!deckNames().includes(deck)) preferredDeck = deck = '';
          mode = 'list';
          render('[data-action="edit"], [data-action="close"]');
          break;
      }
    };
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (previousFocus?.isConnected && !previousFocus.closest('.closing')) previousFocus.focus();
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    void load();
  }

  return { open };
})();
