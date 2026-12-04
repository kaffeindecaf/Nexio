'use strict';

const VIEWPORT_PRESETS = {
  phone: { width: 390, height: 844 },
  tablet: { width: 768, height: 1024 },
  desktop: { width: 1280, height: 800 }
};

const viewportControls = document.createElement('form');
viewportControls.id = 'viewport-controls';
viewportControls.className = 'chrome';
viewportControls.hidden = true;
viewportControls.setAttribute('aria-label', 'Responsive viewport');
viewportControls.innerHTML = `
  <span class="viewport-title">${icon('layout')}<strong>Responsive viewport</strong></span>
  <select class="inp" aria-label="Viewport preset">
    <option value="custom">Custom</option><option value="phone">Phone</option>
    <option value="tablet">Tablet</option><option value="desktop">Desktop</option>
  </select>
  <div class="viewport-size">
    <input class="inp" type="number" name="width" aria-label="Viewport width in CSS pixels" min="240" max="2560" required>
    <span aria-hidden="true">×</span>
    <input class="inp" type="number" name="height" aria-label="Viewport height in CSS pixels" min="240" max="2560" required>
    <span aria-hidden="true">px</span>
  </div>
  <button class="btn sm" type="button" data-rotate title="Swap width and height">${icon('swap')}Rotate</button>
  <button class="icon-btn viewport-close" type="button" aria-label="Close responsive viewport" title="Close responsive viewport (Ctrl+Shift+M)">${icon('x')}</button>`;
$('#views').before(viewportControls);

const viewportPreset = $('select', viewportControls);
const viewportWidth = viewportControls.elements.width;
const viewportHeight = viewportControls.elements.height;
let shownViewport = null;

function canPreviewViewport(t) {
  return !!(t?.view && !t.internal && /^(https?|file):/i.test(t.url) && !isPdfUrl(t.url));
}

function syncViewportPreview() {
  const content = $('#content');
  const views = $('#views');
  const preview = canPreviewViewport(active) && !content.classList.contains('tab-canvas-mode') &&
    !document.body.matches('.split-on, .html-fs') ? active.viewportPreview ?? null : null;
  if (preview !== shownViewport) {
    shownViewport = preview;
    viewportControls.hidden = !preview;
    content.classList.toggle('viewport-preview', !!preview);
    views.scrollTo(0, 0);
    if (preview) updateViewportControls(preview);
  }
  if (preview) {
    views.style.setProperty('--preview-width', `${Math.round(preview.width * active.zoom)}px`);
    views.style.setProperty('--preview-height', `${Math.round(preview.height * active.zoom)}px`);
  }
}

function updateViewportControls(preview) {
  viewportWidth.value = preview.width;
  viewportHeight.value = preview.height;
  viewportPreset.value = Object.keys(VIEWPORT_PRESETS).find(key => {
    const preset = VIEWPORT_PRESETS[key];
    return preview.width === preset.width && preview.height === preset.height;
  }) || 'custom';
}

function toggleViewportPreview() {
  if ($('#content').classList.contains('tab-canvas-mode')) return toast('Switch to normal view to edit the responsive viewport');
  if (active?.viewportPreview && shownViewport) {
    active.viewportPreview = null;
    syncViewportPreview();
    saveSession();
    active.view.focus();
    return;
  }
  if (!canPreviewViewport(active)) return toast('Open a web page to preview its layout');
  if (document.body.matches('.split-on, .html-fs')) return toast('Exit split view or page full screen to preview the viewport');
  active.viewportPreview = { ...VIEWPORT_PRESETS.phone };
  syncViewportPreview();
  saveSession();
  viewportPreset.focus();
}

function applyViewportDimensions(width, height) {
  if (!shownViewport) return;
  Object.assign(shownViewport, { width, height });
  updateViewportControls(shownViewport);
  syncViewportPreview();
  saveSession();
}

viewportPreset.addEventListener('change', () => {
  const preset = VIEWPORT_PRESETS[viewportPreset.value];
  if (preset) applyViewportDimensions(preset.width, preset.height);
  else { viewportWidth.focus(); viewportWidth.select(); }
});
for (const input of [viewportWidth, viewportHeight]) {
  input.addEventListener('change', () => {
    if (!shownViewport) return;
    if (viewportControls.checkValidity()) applyViewportDimensions(viewportWidth.valueAsNumber, viewportHeight.valueAsNumber);
    else updateViewportControls(shownViewport);
  });
}
viewportControls.addEventListener('submit', e => {
  e.preventDefault();
  applyViewportDimensions(viewportWidth.valueAsNumber, viewportHeight.valueAsNumber);
});
viewportControls.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    e.stopPropagation();
    toggleViewportPreview();
  } else if (e.key === 'Enter' && e.target.matches('input')) {
    e.preventDefault();
    viewportControls.requestSubmit();
  }
});
$('[data-rotate]', viewportControls).onclick = () => {
  if (shownViewport) applyViewportDimensions(shownViewport.height, shownViewport.width);
};
$('.viewport-close', viewportControls).onclick = toggleViewportPreview;
