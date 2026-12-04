'use strict';

function nxFirstRunTour(onDone) {
  if ($('#first-run-tour')) return;
  const steps = [
    {
      title: 'Search or go anywhere', key: 'Ctrl+L',
      body: 'Type a website or a search in the address bar. Press Enter to open it.',
      targets: ['#omnibox', '#nt-form'], demo: 'Focus address bar', run: focusOmni
    },
    {
      title: 'Keep favorites on New Tab',
      body: 'Use Add favorite for the sites you want one click away.',
      targets: ['#nt-add', '#newtab-btn'], demo: 'Show favorites', run: () => openPage('newtab')
    },
    {
      title: 'Organize your bookmarks', key: 'Ctrl+Shift+O',
      body: 'Save a page with the star. In the library, sort bookmarks into folders or search across them.',
      targets: ['#btn-star', '#btn-menu'], detail: '.library-search', demo: 'Open library', run: openBookmarkLibrary
    },
    {
      title: 'Find tools by name', key: 'Ctrl+Shift+P',
      body: 'Use the command palette to switch tabs or find tools such as Study Cards and Settings.',
      targets: ['#btn-menu'], detail: '#palette:not(.out) #pal-q', demo: 'Open palette', run: () => {
        if ($('#palette:not(.out)')) return $('#pal-q')?.focus();
        $('#palette.out')?.remove();
        openPalette();
        const palette = $('#palette');
        return () => { if (palette === $('#palette:not(.out)')) closePalette(); };
      }
    },
    {
      title: 'Spread out your tabs',
      body: 'Use Tab Canvas to arrange open pages and compare them side by side. Double-click a card to focus on it.',
      targets: ['#btn-tab-canvas'], detail: '.tab-canvas-tools:not([hidden]) [data-fit]', demo: 'Open canvas', run: () => {
        if ($('#content').classList.contains('tab-canvas-expanded')) $('[data-overview]').click();
        else if ($('#btn-tab-canvas').getAttribute('aria-pressed') !== 'true') $('#btn-tab-canvas').click();
      }
    },
    {
      title: 'See how sites connect', key: 'Ctrl+Alt+G',
      body: 'The Site Graph connects related sites you visit. Browse a bookmark folder as a graph or make a graph of your own.',
      targets: ['#sb-rail [data-act="site-graph"]', '#btn-menu'],
      detail: '.site-graph .graph-board-row', demo: 'Open Site Graph', run: () => nxOpenSiteGraph()
    }
  ];
  const previous = document.activeElement;
  const tour = document.createElement('div');
  tour.id = 'first-run-tour';
  tour.className = 'nx-tour';
  tour.setAttribute('role', 'dialog');
  tour.setAttribute('aria-label', 'Nexio feature tour');
  tour.innerHTML = '<div class="nxt-veil" aria-hidden="true" hidden></div><div class="nxt-spotlight" aria-hidden="true" hidden></div>' +
    '<section class="nxt-card"><header class="nxt-head"><span class="nxt-progress"></span><span class="nxt-track" aria-hidden="true"></span>' +
    '<button type="button" class="icon-btn nxt-x" aria-label="Close tour">' + icon('x') + '</button></header>' +
    '<div class="nxt-stage" aria-live="polite"><h2></h2><p></p><kbd class="k" hidden></kbd></div>' +
    '<footer class="nxt-foot"><button type="button" class="btn nxt-skip">Skip tour</button>' +
    '<button type="button" class="btn nxt-try"></button><div class="nxt-navigation">' +
    '<button type="button" class="btn nxt-back">Back</button><button type="button" class="btn primary nxt-next"></button></div></footer></section>';
  document.body.append(tour);

  const veil = $('.nxt-veil', tour);
  const spotlight = $('.nxt-spotlight', tour);
  const card = $('.nxt-card', tour);
  const stage = $('.nxt-stage', tour);
  const track = $('.nxt-track', tour);
  const progress = steps.map(() => document.createElement('i'));
  track.append(...progress);
  const next = $('.nxt-next', tour), back = $('.nxt-back', tour), demo = $('.nxt-try', tour);
  const app = $('#app');
  let i = 0, tried = false, frame = 0, target = null, cleanupDemo, contentMotion, cardMotion, closing = false;
  const motion = () => Math.min(dur(240), 275);

  // CSS support alone doesn't say whether Chromium has a working hardware compositor.
  void api.graphics().then(graphics => {
    if (!closing && !graphics.software && graphics.compositing?.startsWith('enabled')) {
      tour.classList.add('nxt-accelerated');
    }
  }).catch(() => {});

  function visibleRect(selector) {
    const element = $(selector);
    if (!element?.checkVisibility({ visibilityProperty: true })) return null;
    const rect = element.getBoundingClientRect();
    return rect.width && rect.height && rect.right > 0 && rect.left < innerWidth &&
      rect.bottom > 0 && rect.top < innerHeight ? { element, rect } : null;
  }

  function position() {
    frame = 0;
    const step = steps[i];
    const selectors = tried && step.detail ? [step.detail, ...step.targets] : step.targets;
    let match;
    for (const selector of selectors) {
      match = visibleRect(selector);
      if (match) break;
    }
    const element = match?.element || null;
    if (element !== target) {
      if (target) resize.unobserve(target);
      target = element;
      if (target) resize.observe(target);
    }
    veil.hidden = spotlight.hidden = !match;
    if (!match) { tour.classList.remove('nxt-above'); return; }
    const { rect } = match;
    const left = Math.max(2, rect.left - 5), top = Math.max(2, rect.top - 5);
    const right = Math.min(innerWidth - 2, rect.right + 5), bottom = Math.min(innerHeight - 2, rect.bottom + 5);
    const roomAbove = top - 18;
    const roomBelow = innerHeight - bottom - 18;
    const above = roomBelow < card.offsetHeight + 18 && roomAbove > roomBelow;
    const before = tour.classList.contains('nxt-above') !== above && tour.classList.contains('nxt-open')
      ? card.getBoundingClientRect().top : null;
    for (const [edge, value] of Object.entries({ left, top, right, bottom })) {
      tour.style.setProperty('--nxt-' + edge, value + 'px');
    }
    tour.classList.toggle('nxt-above', above);
    if (before !== null && motion()) {
      cardMotion?.cancel();
      const offset = before - card.getBoundingClientRect().top;
      cardMotion = card.animate([{ translate: '0 ' + offset + 'px' }, { translate: '0 0' }],
        { duration: motion(), easing: 'cubic-bezier(.22, 1, .36, 1)' });
    }
  }

  function schedulePosition() {
    if (!frame && !closing) frame = requestAnimationFrame(position);
  }

  const resize = new ResizeObserver(schedulePosition);
  resize.observe(card);
  resize.observe(app);
  const changes = new MutationObserver(records => {
    if (records.some(record => !tour.contains(record.target))) schedulePosition();
  });
  changes.observe(document.body, { childList: true, subtree: true });
  const visibility = new MutationObserver(schedulePosition);
  visibility.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  visibility.observe($('#internal'), { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', schedulePosition);
  window.addEventListener('scroll', schedulePosition, true);
  document.addEventListener('transitionend', schedulePosition);

  function closeDemo() {
    cleanupDemo?.();
    cleanupDemo = null;
  }
  function show(index) {
    closeDemo();
    const direction = Math.sign(index - i);
    i = index;
    tried = false;
    const step = steps[i];
    tour.dataset.step = i;
    tour.style.setProperty('--nxt-motion', motion() + 'ms');
    $('.nxt-progress', tour).textContent = 'Nexio tour · ' + (i + 1) + ' of ' + steps.length;
    progress.forEach((segment, index) => {
      segment.classList.toggle('nxt-complete', index < i);
      segment.classList.toggle('nxt-current', index === i);
    });
    $('h2', stage).textContent = step.title;
    $('p', stage).textContent = step.body;
    const shortcut = $('kbd', stage);
    shortcut.hidden = !step.key;
    shortcut.textContent = step.key || '';
    demo.textContent = step.demo;
    back.hidden = i === 0;
    next.textContent = i === steps.length - 1 ? 'Done' : 'Next';
    contentMotion?.cancel();
    if (direction && motion()) contentMotion = stage.animate(
      [{ opacity: .5, transform: 'translateX(' + direction * 7 + 'px)' }, { opacity: 1, transform: 'none' }],
      { duration: motion(), easing: 'ease-out' }
    );
    schedulePosition();
  }

  function finish() {
    if (closing) return;
    closing = true;
    closeDemo();
    resize.disconnect();
    changes.disconnect();
    visibility.disconnect();
    window.removeEventListener('resize', schedulePosition);
    window.removeEventListener('scroll', schedulePosition, true);
    document.removeEventListener('transitionend', schedulePosition);
    cancelAnimationFrame(frame);
    contentMotion?.cancel();
    cardMotion?.cancel();
    const restoreFocus = tour.contains(document.activeElement);
    tour.classList.remove('nxt-open');
    card.inert = true;
    const remove = () => {
      tour.remove();
      if (restoreFocus && previous?.isConnected && !previous.closest('.out, .closing')) previous.focus();
      onDone?.();
    };
    if (motion()) setTimeout(remove, 165);
    else remove();
  }

  tour._close = finish;
  $('.nxt-x', tour).onclick = finish;
  $('.nxt-skip', tour).onclick = finish;
  back.onclick = () => { show(i - 1); if (back.hidden) next.focus(); };
  next.onclick = () => i === steps.length - 1 ? finish() : show(i + 1);
  demo.onclick = () => {
    tried = true;
    const cleanup = steps[i].run();
    if (typeof cleanup === 'function') cleanupDemo = cleanup;
    schedulePosition();
  };
  show(0);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!closing) tour.classList.add('nxt-open');
  }));
  next.focus({ preventScroll: true });
}
