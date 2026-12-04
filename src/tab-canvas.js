'use strict';

const tabCanvas = (() => {
  const content = $('#content');
  const views = $('#views');
  const toggle = $('#btn-tab-canvas');
  const cards = new Map();
  const cardsByNode = new WeakMap();
  const camera = { x: 0, y: 0, scale: 1 };
  const cardWidth = 560, cardHeight = 356, gap = 36, headerHeight = 40;
  content.style.setProperty('--canvas-card-header', headerHeight + 'px');
  let enabled = false, expanded = false, frame = 0, dirty = true, drag = null, topLayer = 0;
  let suppressDoubleClick = false;
  let graphStrengths = new Map(), links = [], linksDirty = true;
  let graphTimer = null, readingGraph = false, graphChanged = false;

  const backdrop = document.createElement('div');
  backdrop.id = 'tab-canvas-backdrop';
  backdrop.hidden = true;
  backdrop.setAttribute('aria-hidden', 'true');
  const scene = document.createElement('div');
  scene.className = 'nt tab-canvas-scene';
  backdrop.appendChild(scene);
  let artwork = null;
  views.before(backdrop);
  const linkLayer = document.createElement('canvas');
  linkLayer.className = 'tab-canvas-links';
  linkLayer.setAttribute('aria-hidden', 'true');
  linkLayer.hidden = true;
  views.before(linkLayer);
  const ink = linkLayer.getContext('2d');
  const toolbar = document.createElement('div');
  toolbar.className = 'tab-canvas-tools chrome';
  toolbar.hidden = true;
  toolbar.setAttribute('role', 'group');
  toolbar.setAttribute('aria-label', 'Tab canvas controls');
  toolbar.innerHTML = `
    <button class="icon-btn" type="button" data-zoom-out aria-label="Zoom canvas out">${icon('min')}</button>
    <output aria-label="Canvas zoom"></output>
    <button class="icon-btn" type="button" data-zoom-in aria-label="Zoom canvas in">${icon('plus')}</button>
    <button class="btn sm" type="button" data-fit>Fit tabs</button>
    <button class="btn sm" type="button" data-clips>${icon('bookmark')}Clips</button>
    <button class="btn sm" type="button" data-overview>Back to canvas</button>
    <button class="icon-btn" type="button" data-close-expanded aria-label="Close expanded tab">${icon('x')}</button>`;
  content.appendChild(toolbar);

  const overview = () => enabled && !expanded;

  function syncBackdrop() {
    if (!overview()) {
      if (artwork === null) return;
      const live = $('.nt-live', scene);
      if (live) FX.stopLive(live);
      scene.replaceChildren();
      artwork = null;
      if (active?.internal === 'newtab') nxMountLiveWallpaper($('#internal .nt'));
      return;
    }

    // Both surfaces use the same theme, but only the visible one needs to animate.
    const newTabLive = $('#internal .nt-live');
    if (newTabLive) FX.stopLive(newTabLive);
    const background = ntBackgroundHtml();
    if (background !== artwork) {
      const live = $('.nt-live', scene);
      if (live) FX.stopLive(live);
      scene.innerHTML = background;
      artwork = background;
    }
    nxMountLiveWallpaper(scene, { soft: true });
    const video = $('video', scene);
    if (video) {
      if (dur(1) && S.settings.perfMode !== 'extreme' && !document.body.classList.contains('idle') && !document.hidden) {
        if (video.paused) video.play().catch(() => {});
      } else video.pause();
    }
  }

  function scheduleCamera() {
    if (overview() && !frame) frame = requestAnimationFrame(render);
  }

  function schedule() {
    dirty = true;
    scheduleCamera();
  }

  function removeViewStyles(view) {
    if (!view) return;
    view.classList.remove('canvas-page', 'canvas-page-visible');
    for (const name of ['x', 'y', 'width', 'height', 'scale', 'layer']) view.style.removeProperty('--canvas-page-' + name);
  }

  function forget(tab) {
    const card = cards.get(tab);
    if (!card) return;
    removeViewStyles(card.view);
    card.node.remove();
    cards.delete(tab);
    linksDirty = true;
  }

  function spawnPosition() {
    const nearby = [...cards.values()].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
    if (!nearby.length) return { x: 0, y: 0 };
    const jitter = span => (Math.random() - .5) * span;
    const candidates = nearby.slice(0, 16).flatMap(card => [
      { x: card.x + card.width + gap, y: card.y + (card.height - cardHeight) / 2 + jitter(170) },
      { x: card.x - cardWidth - gap, y: card.y + (card.height - cardHeight) / 2 + jitter(170) },
      { x: card.x + (card.width - cardWidth) / 2 + jitter(210), y: card.y + card.height + gap },
      { x: card.x + (card.width - cardWidth) / 2 + jitter(210), y: card.y - cardHeight - gap }
    ]).map(point => ({ ...point, score: Math.hypot(point.x, point.y * 1.15) + jitter(190) }));
    candidates.sort((a, b) => a.score - b.score);
    return candidates.find(({ x, y }) => nearby.every(card =>
      x + cardWidth + gap / 2 <= card.x || x >= card.x + card.width + gap / 2 ||
      y + cardHeight + gap / 2 <= card.y || y >= card.y + card.height + gap / 2
    )) || { x: Math.max(...nearby.map(card => card.x + card.width)) + gap, y: jitter(170) };
  }

  function createCard(tab, saved) {
    const node = document.createElement('article');
    node.className = 'tab-canvas-card';
    node.innerHTML = `
      <header>
        <span class="tab-canvas-title"></span>
        <button class="tab-canvas-clips-count" type="button" data-card-clips hidden>${icon('bookmark')}<span></span></button>
        <button class="icon-btn" type="button" data-open aria-label="Expand tab">${icon('expand')}</button>
        <button class="icon-btn" type="button" data-close aria-label="Close tab">${icon('x')}</button>
      </header>
      <div class="tab-canvas-page-label"></div>
      <button class="tab-canvas-resize" type="button" aria-label="Resize tab" title="Drag or use arrow keys to resize"></button>`;
    const card = saved
      ? { node, x: saved.x, y: saved.y, width: saved.width, height: saved.height, layer: saved.layer, view: null }
      : { node, ...spawnPosition(), width: cardWidth, height: cardHeight, layer: ++topLayer, view: null };
    topLayer = Math.max(topLayer, card.layer);
    cardsByNode.set(node, card);
    const handle = $('.tab-canvas-resize', node);
    handle.onkeydown = event => {
      const step = event.shiftKey ? 60 : 20;
      const offsets = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (!Object.hasOwn(offsets, event.key)) return;
      event.preventDefault();
      const [dx, dy] = offsets[event.key];
      resizeCard(card, card.width + dx, card.height + dy);
      scheduleCamera();
      saveSession();
    };
    $('[data-open]', node).onclick = () => expand(tab);
    $('[data-card-clips]', node).onclick = event => canvasClips.open(event.currentTarget, tab.url);
    $('[data-close]', node).onclick = () => closeTab(tab, { keepWindow: true });
    node.ondblclick = event => {
      if (!event.ctrlKey && !suppressDoubleClick && !event.target.closest('button')) expand(tab);
    };
    views.appendChild(node);
    return card;
  }

  function positionCard(card) {
    const { node, view, x, y, width, height, layer } = card;
    Object.assign(node.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px', zIndex: layer * 2 + 1 });
    if (!view) return;
    const w = card.viewport?.width || Math.round(width * 960 / cardWidth);
    const h = card.viewport?.height || Math.round((height - headerHeight) * 960 / cardWidth);
    const fit = Math.min(width / w, (height - headerHeight) / h);
    view.style.setProperty('--canvas-page-x', x + (width - w * fit) / 2 + 'px');
    view.style.setProperty('--canvas-page-y', y + headerHeight + (height - headerHeight - h * fit) / 2 + 'px');
    view.style.setProperty('--canvas-page-width', w + 'px');
    view.style.setProperty('--canvas-page-height', h + 'px');
    view.style.setProperty('--canvas-page-scale', fit);
    view.style.setProperty('--canvas-page-layer', layer * 2);
  }

  function resizeCard(card, width, height) {
    card.width = Math.max(260, Math.min(1400, width));
    card.height = Math.max(180, Math.min(1040, height));
    positionCard(card);
  }

  const commonWords = new Set('about after again article browser could from have home into more news page posts read site that their them there these they this today what when where which will with your'.split(' '));
  const pairKey = (a, b) => JSON.stringify([a, b].sort());

  function signals(address, title, card) {
    const url = URL.parse(address);
    if (!url || !['https:', 'http:'].includes(url.protocol)) return { card, host: '', words: new Set() };
    let path = url.pathname.slice(0, 256);
    try { path = decodeURIComponent(path); } catch { /* Leave malformed escapes as submitted. */ }
    const text = (title.slice(0, 256) + ' ' + path).normalize('NFKC').toLowerCase();
    const words = new Set((text.match(/\p{L}{4,}/gu) || []).filter(word => !commonWords.has(word)));
    return { card, host: url.hostname.replace(/^www\./, '').replace(/\.$/, ''), words };
  }

  function affinity(a, b) {
    const learned = a.host && b.host ? graphStrengths.get(pairKey(a.host, b.host)) || 0 : 0;
    let overlap = 0;
    for (const word of a.words) if (b.words.has(word)) overlap++;
    const union = a.words.size + b.words.size - overlap;
    const keywords = union ? overlap / (union + 1) : 0;
    return 1 - (1 - learned) * (1 - keywords);
  }

  function refreshLinks() {
    linksDirty = false;
    const items = [...cards.values()].map(card => card.signals);
    links = [];
    for (let i = 1; i < items.length; i++) {
      const current = items[i];
      const neighbors = items.slice(0, i).map(other => ({
        a: current.card, b: other.card, strength: affinity(current, other)
      }));
      if (items.length <= 8) { links.push(...neighbors); continue; }
      // Keep every card connected in large collections, with room for its strongest ties.
      const distance = edge => Math.hypot(edge.a.x - edge.b.x, edge.a.y - edge.b.y);
      const nearest = neighbors.reduce((best, edge) => distance(edge) < distance(best) ? edge : best);
      links.push(nearest, ...neighbors.filter(edge => edge !== nearest && edge.strength >= .25)
        .sort((a, b) => b.strength - a.strength).slice(0, 2));
    }
    links.sort((a, b) => a.strength - b.strength);
  }

  function drawLinks(width, height) {
    const dpr = devicePixelRatio;
    const pixelWidth = Math.round(width * dpr), pixelHeight = Math.round(height * dpr);
    if (linkLayer.width !== pixelWidth) linkLayer.width = pixelWidth;
    if (linkLayer.height !== pixelHeight) linkLayer.height = pixelHeight;
    ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink.clearRect(0, 0, width, height);
    ink.strokeStyle = getComputedStyle(content).getPropertyValue('--text').trim();
    ink.lineWidth = 1;
    const { x, y, scale } = camera;

    for (const { a, b, strength } of links) {
      const ax = a.x + a.width / 2, ay = a.y + a.height / 2;
      const bx = b.x + b.width / 2, by = b.y + b.height / 2;
      const dx = bx - ax, dy = by - ay;
      const start = Math.min(a.width / (2 * Math.abs(dx)), a.height / (2 * Math.abs(dy)));
      const end = Math.min(b.width / (2 * Math.abs(dx)), b.height / (2 * Math.abs(dy)));
      if (start + end >= 1) continue;

      const x1 = x + (ax + dx * start) * scale, y1 = y + (ay + dy * start) * scale;
      const x2 = x + (bx - dx * end) * scale, y2 = y + (by - dy * end) * scale;
      if (Math.max(x1, x2) < 0 || Math.min(x1, x2) > width ||
        Math.max(y1, y2) < 0 || Math.min(y1, y2) > height) continue;
      ink.globalAlpha = .2 + strength * .7;
      ink.beginPath();
      ink.moveTo(x1, y1);
      ink.lineTo(x2, y2);
      ink.stroke();
    }
  }

  function queueGraph() {
    if (!overview() || graphTimer !== null) return;
    if (readingGraph) { graphChanged = true; return; }
    graphTimer = setTimeout(async () => {
      graphTimer = null;
      if (!overview()) return;
      readingGraph = true;
      try {
        const graph = await api.siteGraph.view('', { linksPerSite: 12, maxSites: 120 });
        if (overview() && graph) {
          graphStrengths = new Map(graph.links.map(({ a, b, strength }) => [pairKey(a, b), strength]));
          linksDirty = true;
          scheduleCamera();
        }
      } catch {
        // Keyword links remain available if the Site Graph cannot be read.
      } finally {
        readingGraph = false;
        if (graphChanged) { graphChanged = false; queueGraph(); }
      }
    }, 140);
  }
  api.on('site-graph:changed', queueGraph);

  function render() {
    frame = 0;
    if (!overview()) return;
    const { x, y, scale } = camera;
    const width = content.clientWidth, height = content.clientHeight;
    views.style.setProperty('--canvas-camera', `translate(${x}px, ${y}px) scale(${scale})`);
    backdrop.style.setProperty('--canvas-grid-position', `${x}px ${y}px`);
    const gridSize = Math.max(8, 24 * scale);
    backdrop.style.setProperty('--canvas-grid-size', `${gridSize}px`);
    $('output', toolbar).value = Math.round(scale * 100) + '%';

    if (dirty) refreshCards();
    if (linksDirty) refreshLinks();
    for (const card of cards.values()) {
      const visible = x + (card.x + card.width) * scale > 0 && x + card.x * scale < width &&
        y + (card.y + card.height) * scale > 0 && y + card.y * scale < height;
      if (card.node.hidden === visible) card.node.hidden = !visible;
      card.view?.classList.toggle('canvas-page-visible', visible);
    }
    drawLinks(width, height);
  }

  function refreshCards() {
    dirty = false;
    for (const tab of tabs) {
      if (tab.closing) continue;
      let card = cards.get(tab);
      if (!card) cards.set(tab, card = createCard(tab));
      card.node.classList.toggle('selected', tab === active);
      const title = tab.title || 'New Tab';
      const address = tab.incognito || tab.google || tab.internal ? '' : tab.url || '';
      const linkTitle = address ? title : '';
      if (card.linkAddress !== address || card.linkTitle !== linkTitle) {
        card.linkAddress = address;
        card.linkTitle = linkTitle;
        card.signals = signals(address, linkTitle, card);
        linksDirty = true;
      }
      $('.tab-canvas-title', card.node).textContent = title;
      $('[data-open]', card.node).setAttribute('aria-label', 'Expand ' + title);
      const clipButton = $('[data-card-clips]', card.node);
      const clipsCount = !tab.incognito && !tab.google ? canvasClips.count(tab.url) : 0;
      clipButton.hidden = !clipsCount;
      $('span', clipButton).textContent = String(clipsCount);
      clipButton.setAttribute('aria-label', `Show clips from ${title}`);
      $('[data-close]', card.node).setAttribute('aria-label', 'Close ' + title);
      $('.tab-canvas-resize', card.node).setAttribute('aria-label', 'Resize ' + title);

      const view = !tab.internal && tab.ready && !tab.error ? tab.view : null;
      if (card.view !== view) removeViewStyles(card.view);
      card.view = view;
      const label = $('.tab-canvas-page-label', card.node);
      label.hidden = !!view;
      label.textContent = tab.sleeping ? 'Sleeping · open to load' : tab.error ? 'Page unavailable' :
        tab.internal ? title : 'Loading…';
      card.viewport = tab.viewportPreview || (tab.devVp && { width: tab.devVp.w, height: tab.devVp.h });
      view?.classList.add('canvas-page');
      positionCard(card);
    }
  }

  function sync() {
    const showingCanvas = overview();
    content.classList.toggle('tab-canvas-mode', enabled);
    content.classList.toggle('tab-canvas-overview', showingCanvas);
    content.classList.toggle('tab-canvas-expanded', enabled && expanded);
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.title = enabled ? 'Switch to normal view' : 'Switch to tab canvas';
    toolbar.hidden = !enabled;
    backdrop.hidden = !showingCanvas;
    syncBackdrop();
    linkLayer.hidden = !showingCanvas;
    $('[data-clips]', toolbar).hidden = !!S.win?.incognito;
    if (showingCanvas) {
      queueGraph();
      void canvasClips.ensure();
    }
    if (!showingCanvas) {
      for (const card of cards.values()) {
        card.node.hidden = true;
        removeViewStyles(card.view);
      }
      views.style.removeProperty('--canvas-camera');
    }
    nxLayoutSplit();
    nxApplyViewport();
    schedule();
  }

  function fitTabs() {
    if (!cards.size) return;
    const all = [...cards.values()];
    const left = Math.min(...all.map(card => card.x));
    const top = Math.min(...all.map(card => card.y));
    const w = Math.max(...all.map(card => card.x + card.width)) - left;
    const h = Math.max(...all.map(card => card.y + card.height)) - top;
    const width = content.clientWidth, height = content.clientHeight;
    camera.scale = Math.min(1.25, Math.max(.02, Math.min((width - 72) / w, (height - 110) / h)));
    camera.x = (width - w * camera.scale) / 2 - left * camera.scale;
    camera.y = (height - h * camera.scale - 30) / 2 - top * camera.scale;
    scheduleCamera();
    saveSession();
  }

  function expand(tab) {
    if (!overview() || !tabs.includes(tab) || tab.closing) return;
    expanded = true;
    sync();
    activate(tab);
    $('[data-overview]', toolbar).focus();
  }

  function zoom(factor, x = content.clientWidth / 2, y = content.clientHeight / 2) {
    const scale = Math.max(.02, Math.min(3, camera.scale * factor));
    const ratio = scale / camera.scale;
    camera.x = x - (x - camera.x) * ratio;
    camera.y = y - (y - camera.y) * ratio;
    camera.scale = scale;
    scheduleCamera();
    saveSession();
  }

  function endDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    content.classList.remove('tab-canvas-dragging');
    if (suppressDoubleClick) saveSession();
  }

  content.addEventListener('pointerdown', event => {
    if (!overview() || event.button !== 0 || !event.isPrimary || drag ||
      !event.target.closest('#tab-canvas-backdrop, .tab-canvas-card')) return;
    const handle = event.target.closest('.tab-canvas-resize');
    if (!handle && event.target.closest('button')) return;
    const card = cardsByNode.get(event.target.closest('.tab-canvas-card'));
    const mode = event.ctrlKey ? 'pan' : handle ? 'resize' : card ? 'move' : null;
    if (!mode) return;
    suppressDoubleClick = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, mode, card,
      startX: mode === 'pan' ? camera.x : card.x, startY: mode === 'pan' ? camera.y : card.y,
      width: card?.width, height: card?.height, scale: camera.scale };
  });
  content.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.mode === 'pan' && !event.ctrlKey) { endDrag(event); return; }
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!suppressDoubleClick && Math.hypot(dx, dy) < 4) return;
    if (!content.hasPointerCapture(event.pointerId)) content.setPointerCapture(event.pointerId);
    if (!suppressDoubleClick && drag.mode !== 'pan') drag.card.layer = ++topLayer;
    suppressDoubleClick = true;
    content.classList.add('tab-canvas-dragging');
    if (drag.mode === 'resize') {
      resizeCard(drag.card, drag.width + dx / drag.scale, drag.height + dy / drag.scale);
    } else if (drag.mode === 'move') {
      drag.card.x = drag.startX + dx / drag.scale;
      drag.card.y = drag.startY + dy / drag.scale;
      positionCard(drag.card);
    } else {
      camera.x = drag.startX + dx;
      camera.y = drag.startY + dy;
    }
    scheduleCamera();
  });
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  content.addEventListener('lostpointercapture', endDrag);
  for (const type of ['keydown', 'keyup']) {
    window.addEventListener(type, event => content.classList.toggle('tab-canvas-pan-ready', event.ctrlKey));
  }
  window.addEventListener('blur', () => content.classList.remove('tab-canvas-pan-ready'));
  content.addEventListener('wheel', event => {
    if (!overview() || !event.target.closest('#tab-canvas-backdrop, .tab-canvas-card')) return;
    event.preventDefault();
    if (drag) return;
    const bounds = content.getBoundingClientRect();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 200 : 1);
    zoom(Math.exp(-Math.max(-120, Math.min(120, delta)) / 500),
      event.clientX - bounds.left, event.clientY - bounds.top);
  }, { passive: false });
  $('[data-zoom-out]', toolbar).onclick = () => zoom(1 / 1.25);
  $('[data-zoom-in]', toolbar).onclick = () => zoom(1.25);
  $('[data-fit]', toolbar).onclick = fitTabs;
  $('[data-clips]', toolbar).onclick = event => canvasClips.open(event.currentTarget);
  $('[data-overview]', toolbar).onclick = () => {
    expanded = false;
    closeFind();
    sync();
    toggle.focus();
    saveSession();
  };
  $('[data-close-expanded]', toolbar).onclick = () => {
    const tab = active;
    $('[data-overview]', toolbar).click();
    closeTab(tab, { keepWindow: true });
  };
  toggle.onclick = () => {
    closePop();
    closeFind();
    enabled = !enabled;
    expanded = false;
    drag = null;
    content.classList.remove('tab-canvas-dragging');
    const firstOpen = enabled && !cards.size;
    sync();
    if (active?.internal === 'newtab') renderInternal('newtab');
    if (firstOpen) requestAnimationFrame(fitTabs);
    saveSession();
  };
  new ResizeObserver(scheduleCamera).observe(content);
  document.body.addEventListener('transitionend', event => {
    if (event.target === document.body && event.propertyName === '--text') scheduleCamera();
  });
  function snapshot(tabs) {
    return {
      enabled, expanded, camera: { ...camera },
      cards: tabs.flatMap(tab => {
        const card = cards.get(tab);
        if (!card) return [];
        const { x, y, width, height, layer } = card;
        return [{ id: tab.sessionId, x, y, width, height, layer }];
      })
    };
  }
  function restore(saved, tabs) {
    if (!saved) return;
    Object.assign(camera, saved.camera);
    enabled = saved.enabled;
    expanded = saved.expanded;
    for (const cell of saved.cards) {
      const tab = tabs.get(cell.id);
      if (tab) cards.set(tab, createCard(tab, cell));
    }
    sync();
  }
  return { schedule, forget, syncBackdrop, snapshot, restore, openClipTab: tab => overview() ? expand(tab) : activate(tab) };
})();

const canvasUpdateTab = updateTab;
updateTab = function (tab) {
  canvasUpdateTab(tab);
  tabCanvas.schedule();
};
const canvasCloseTab = closeTab;
closeTab = function (tab, options) {
  canvasCloseTab(tab, options);
  if (tab?.closing) tabCanvas.forget(tab);
  tabCanvas.schedule();
};
const canvasShowActive = showActive;
showActive = function () {
  canvasShowActive();
  tabCanvas.syncBackdrop();
  tabCanvas.schedule();
};
const canvasApplySettings = applySettings;
applySettings = function () {
  canvasApplySettings();
  tabCanvas.syncBackdrop();
  tabCanvas.schedule();
};
const canvasUpdateIdle = updateIdle;
updateIdle = function () {
  canvasUpdateIdle();
  tabCanvas.syncBackdrop();
};
// The focus and visibility listeners retain the original renderer callback.
window.addEventListener('focus', tabCanvas.syncBackdrop);
window.addEventListener('blur', () => setTimeout(tabCanvas.syncBackdrop, 60));
document.addEventListener('visibilitychange', tabCanvas.syncBackdrop);
const canvasSetViewport = nxSetViewport;
nxSetViewport = function (tab, key, rotate) {
  canvasSetViewport(tab, key, rotate);
  tabCanvas.schedule();
  saveSession();
};
