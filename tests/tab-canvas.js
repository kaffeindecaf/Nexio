'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { setTimeout: wait } = require('node:timers/promises');
const electron = require('electron');
const { newGraph } = require('../lib/site-graph');

async function eventually(check, message) {
  for (let i = 0; i < 100; i++) {
    const result = await check();
    if (result) return result;
    await wait(50);
  }
  assert.fail(message);
}

async function launch() {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'nexio-canvas-'));
  try {
    const siteGraph = newGraph();
    for (const host of ['127.0.0.1', 'localhost']) {
      siteGraph.sites[host] = { url: 'http://' + host + '/', visits: 1, last: Date.now(), topics: {} };
    }
    await fs.writeFile(path.join(profile, 'emibroswer-data.json'), JSON.stringify({
      settings: { splash: false, adblock: false, malwareBlock: false, memorySaver: 0, sleepMinutes: 0 },
      siteGraph
    }));
    const child = spawn(electron, [__filename], {
      stdio: 'inherit',
      env: { ...process.env, EMI_PROFILE: profile, EMI_SHOTS: '' }
    });
    const watchdog = setTimeout(() => child.kill(), 35000);
    try {
      const [code] = await once(child, 'exit');
      assert.equal(code, 0, 'Canvas fixture failed');
    } finally { clearTimeout(watchdog); }
  } finally { await fs.rm(profile, { recursive: true, force: true, maxRetries: 5 }); }
}

async function probe() {
  const { app, BrowserWindow } = electron;
  assert.match(path.basename(process.env.EMI_PROFILE || ''), /^nexio-canvas-/);
  require('../main');
  const server = http.createServer((request, response) => {
    const heading = request.url === '/first' ? 'Field journal' : request.url === '/second' ? 'Field reading notes' :
      request.url === '/research' ? 'Research source' : 'Saved page';
    response.writeHead(200, { 'Content-Type': 'text/html' });
    response.end(`<!doctype html><title>${heading}</title><style>
      body { margin: 0; padding: 48px; color: #242d35; background: #edf2f2; font: 20px system-ui; }
      article { padding: 32px; border: 1px solid #c8d7d9; border-radius: 16px; background: #fff; }
      h1 { margin: 0 0 18px; font-size: 42px; } input { font: inherit; max-width: 100%; }
      </style><article><h1>${heading}</h1><label>Draft <input id="state" value="Initial"></label>
      <p id="quote">Wetland plants filter runoff before it reaches the river.</p></article>`);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  await app.whenReady();
  const win = await eventually(() => BrowserWindow.getAllWindows().find(w =>
    w.webContents.getURL().endsWith('/src/index.html') && !w.webContents.isLoading()), 'Browser chrome did not load');
  const run = script => win.webContents.executeJavaScript(script);
  const settleCanvas = () => run('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
  await eventually(() => run("typeof active !== 'undefined' && !!active"), 'Browser did not start');
  const base = `http://127.0.0.1:${server.address().port}`;
  const secondURL = `http://localhost:${server.address().port}/second`;
  await run(`
    window.canvasFirst = createTab(${JSON.stringify(base + '/first')});
    window.canvasSecond = createTab(${JSON.stringify(secondURL)}, { background: true });
    window.canvasSleeping = createTab(${JSON.stringify(base + '/sleeping')}, { background: true, lazy: true });
    void 0;
  `);
  await eventually(() => run('canvasFirst.ready && !canvasFirst.loading && canvasSecond.ready && !canvasSecond.loading'), 'Fixture pages did not load');
  await run(`
    window.firstView = canvasFirst.view;
    window.secondView = canvasSecond.view;
    nxSetViewport(canvasSecond, 'phone');
    canvasSecond.view.executeJavaScript("document.querySelector('#state').value = 'Kept'");
  `);
  await run(`(() => {
    window.canvasStrokes = [];
    for (const method of ['clearRect', 'moveTo', 'lineTo', 'stroke']) {
      const original = CanvasRenderingContext2D.prototype[method];
      CanvasRenderingContext2D.prototype[method] = function (...args) {
        if (this.canvas.classList.contains('tab-canvas-links')) {
          if (method === 'clearRect') window.canvasStrokes = [];
          if (method === 'moveTo') this.start = args;
          if (method === 'lineTo') this.end = args;
          if (method === 'stroke') canvasStrokes.push({ alpha: this.globalAlpha, start: this.start, end: this.end });
        }
        return original.apply(this, args);
      };
    }
  })()`);
  await run("document.querySelector('#btn-tab-canvas').click()");
  await eventually(() => run("document.querySelectorAll('.canvas-page-visible').length === 2"), 'Both live pages should appear on the canvas');
  await settleCanvas();
  assert.equal(await run("canvasSecond.view.style.getPropertyValue('--canvas-page-width')"), '375px');
  assert.equal(await run("canvasSleeping.sleeping && !canvasSleeping.view"), true);
  const firstStrokes = await run('canvasStrokes');
  assert.equal(firstStrokes.length, 6, 'Four canvas cards should draw six links');
  assert.ok(firstStrokes.at(-1).alpha > firstStrokes[0].alpha, 'Matching keywords should increase link opacity');
  const positions = await run("[...document.querySelectorAll('.tab-canvas-card')].map(card => [card.offsetLeft, card.offsetTop])");
  assert.ok(new Set(positions.map(([, y]) => y)).size >= 3, 'New cards should have staggered positions');
  assert.ok(await run("api.siteGraph.edit('', 'add-link', { id: '127.0.0.1', target: 'localhost' })"));
  await eventually(async () => await run('canvasStrokes.at(-1)?.alpha') > .8, 'A Site Graph edit should strengthen existing canvas links');
  win.focus();
  win.webContents.focus();
  await checkCanvasThemes(run, win);
  if (process.env.NEXIO_CANVAS_SCREENSHOT) {
    const image = await win.webContents.capturePage();
    await fs.writeFile(process.env.NEXIO_CANVAS_SCREENSHOT, image.toPNG());
  }
  const cardPoint = () => run(`(() => {
    const card = document.querySelector('[aria-label="Expand Field reading notes"]').closest('.tab-canvas-card');
    const rect = card.getBoundingClientRect();
    return { x: Math.round(rect.left + rect.width * .5), y: Math.round(rect.top + rect.height * .6) };
  })()`);
  const camera = () => run("document.querySelector('#views').style.getPropertyValue('--canvas-camera')");
  const send = (type, position, extra = {}) => win.webContents.sendInputEvent({ type, ...position, ...extra });
  const dragFrom = (position, dx, dy, modifiers = []) => {
    const end = { x: position.x + dx, y: position.y + dy };
    send('mouseDown', position, { button: 'left', clickCount: 1, modifiers });
    send('mouseMove', end, { button: 'left', modifiers: [...modifiers, 'leftButtonDown'] });
    send('mouseUp', end, { button: 'left', clickCount: 1, modifiers });
  };
  const secondPosition = () => run("document.querySelector('[aria-label=\"Expand Field reading notes\"]').closest('.tab-canvas-card').style.left");
  const backdropPoint = () => run(`(() => {
    const rect = document.querySelector('#tab-canvas-backdrop').getBoundingClientRect();
    for (let x = Math.ceil(rect.left + 8); x < rect.right - 60; x += 20) {
      for (let y = Math.ceil(rect.top + 8); y < rect.bottom - 60; y += 20) {
        if (document.elementFromPoint(x, y)?.closest('#tab-canvas-backdrop')) return { x, y };
      }
    }
    return null;
  })()`);
  win.focus();
  win.webContents.focus();
  const beforeDrag = await camera();
  const blank = await backdropPoint();
  assert.ok(blank, 'Canvas should expose a backdrop hit target');
  dragFrom(blank, 40, 26);
  await settleCanvas();
  assert.equal(await camera(), beforeDrag, 'Plain drag on the backdrop should leave the camera still');
  const beforeCard = await secondPosition();
  dragFrom(await cardPoint(), 42, 23);
  await eventually(async () => await secondPosition() !== beforeCard, 'Plain drag on a card body should move that card');
  assert.equal(await camera(), beforeDrag, 'Moving a tab should leave the camera still');
  const movedCard = await secondPosition();
  dragFrom(await cardPoint(), 64, 30, ['control']);
  await eventually(async () => await camera() !== beforeDrag, 'Ctrl+left-drag should pan the canvas');
  assert.equal(await secondPosition(), movedCard, 'Panning over a tab should leave its canvas coordinates unchanged');
  const beforeZoom = await run("document.querySelector('.tab-canvas-tools output').value");
  const wheel = await backdropPoint();
  assert.ok(wheel, 'Canvas should expose a wheel hit target');
  win.webContents.debugger.attach();
  try {
    await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseWheel', ...wheel, deltaX: 0, deltaY: -120 });
  } finally { win.webContents.debugger.detach(); }
  await eventually(async () => await run("document.querySelector('.tab-canvas-tools output').value") !== beforeZoom,
    'Wheel should zoom the canvas');
  const zoomedIn = await run("parseInt(document.querySelector('.tab-canvas-tools output').value)");
  assert.ok(zoomedIn > parseInt(beforeZoom));
  await run("document.querySelector('[data-zoom-out]').click()");
  await eventually(async () => await run("parseInt(document.querySelector('.tab-canvas-tools output').value)") < zoomedIn,
    'Zoom out should reduce the canvas scale');
  await wait(250);
  await run("document.querySelector('[data-fit]').click()");
  await settleCanvas();
  const expandPoint = await cardPoint();
  send('mouseDown', expandPoint, { button: 'left', clickCount: 1 });
  send('mouseUp', expandPoint, { button: 'left', clickCount: 1 });
  send('mouseDown', expandPoint, { button: 'left', clickCount: 2 });
  send('mouseUp', expandPoint, { button: 'left', clickCount: 2 });
  await eventually(() => run("active === canvasSecond && document.querySelector('#content').classList.contains('tab-canvas-expanded')"),
    'Double-click should expand the selected website');
  assert.equal(await run("active.view === secondView && !secondView.classList.contains('canvas-page')"), true);
  assert.equal(await run("!!document.querySelector('.tab-canvas-scene .nt-live')"), false, 'Expansion should release the canvas animation');
  assert.equal(await run(`(() => {
    const page = secondView.getBoundingClientRect();
    const content = document.querySelector('#content').getBoundingClientRect();
    return page.width > content.width - 4 && page.height > content.height - 4;
  })()`), true, 'Expanded page should fill the browser content area');
  assert.equal(await run(`secondView.executeJavaScript("document.querySelector('#state').value")`), 'Kept');
  await run("document.querySelector('[data-overview]').click()");
  await eventually(() => run("document.querySelectorAll('.canvas-page-visible').length === 2"), 'Back should return to both cards');
  await run("document.querySelector('#btn-tab-canvas').click()");
  assert.equal(await run("!document.querySelector('#content').classList.contains('tab-canvas-mode') && active.view === secondView && secondView.classList.contains('rsp')"), true);
  assert.equal(await run('canvasFirst.view === firstView'), true);

  await run("document.querySelector('#btn-tab-canvas').click()");
  await eventually(() => run("document.querySelectorAll('.tab-canvas-card:not([hidden])').length >= 3"), 'Canvas cards did not return');
  const bounds = selector => run(`(() => {
    const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: Math.round(rect.left + rect.width * .35), y: Math.round(rect.top + rect.height / 2),
      width: rect.width, height: rect.height };
  })()`);
  const drag = (from, dx, dy) => {
    const { x, y } = from;
    send('mouseDown', { x, y }, { button: 'left', clickCount: 1 });
    send('mouseMove', { x: x + Math.round(dx / 3), y: y + Math.round(dy / 3) }, { button: 'left', modifiers: ['leftButtonDown'] });
    send('mouseMove', { x: x + dx, y: y + dy }, { button: 'left', modifiers: ['leftButtonDown'] });
    send('mouseUp', { x: x + dx, y: y + dy }, { button: 'left', clickCount: 1 });
  };
  const header = '.tab-canvas-card:has([aria-label="Resize Field reading notes"]) header';
  const resize = '[aria-label="Resize Field reading notes"]';
  const headerBefore = await bounds(header);
  const canvasBefore = await camera();
  const linksBefore = await run('JSON.stringify(canvasStrokes)');
  drag(headerBefore, -65, -38);
  await eventually(async () => (await bounds(header)).x < headerBefore.x - 45, 'Header drag should move only the card');
  assert.equal(await camera(), canvasBefore);
  await eventually(async () => await run('JSON.stringify(canvasStrokes)') !== linksBefore, 'Lines should follow moved cards');
  const resizeBefore = await bounds(header);
  drag(await bounds(resize), -45, 50);
  await eventually(async () => (await bounds(header)).width < resizeBefore.width - 30, 'Corner drag should resize the card');
  assert.equal(await run("canvasSecond.view.style.getPropertyValue('--canvas-page-width')"), '375px', 'A Dev Kit preset keeps its viewport size');
  await run("document.querySelector('#btn-tab-canvas').click(); document.querySelector('#btn-tab-canvas').click()");
  await settleCanvas();
  assert.ok(Math.abs((await bounds(header)).width - resizeBefore.width + 45) < 3, 'Card size should survive switching modes');
  await run("document.querySelector('[aria-label=\"Close Field journal\"]').click()");
  assert.equal(await run('!tabs.includes(canvasFirst) && tabs.includes(canvasSecond)'), true);
  await run("document.querySelector('[aria-label=\"Expand 127.0.0.1\"]').click()");
  await eventually(() => run('active === canvasSleeping && canvasSleeping.ready'), 'Opening a sleeping card should load it');
  await run("document.querySelector('[data-close-expanded]').click()");
  assert.equal(await run("!tabs.includes(canvasSleeping) && document.querySelector('#content').classList.contains('tab-canvas-overview')"), true);
  await run(`window.canvasNew = createTab(${JSON.stringify(base + '/new')}, { background: true }); void 0;`);
  await eventually(() => run("document.querySelector('[aria-label=\"Expand Saved page\"]') && canvasNew.ready"), 'New tab should have a card');
  await run("document.querySelector('[data-fit]').click()");
  await eventually(() => run("canvasNew.ready && canvasNew.view.classList.contains('canvas-page-visible')"), 'New tabs should join an open canvas');
  await checkCanvasClips(run, base, process.env.EMI_PROFILE, win);
  server.close();
  console.log('TAB-CANVAS-PASS');
}

async function checkCanvasThemes(run, win) {
  const mismatches = await run(`(() => {
    window.canvasThemeSettings = { ...S.settings };
    const surface = document.querySelector('.tab-canvas-scene');
    const reference = document.createElement('div');
    reference.className = 'nt';
    document.getElementById('internal').appendChild(reference);
    S.settings.bgType = 'none';
    S.settings.liveWallpaper = 'auto';
    S.settings.animSpeed = 1;
    S.settings.perfMode = 'silky';
    const unexpected = [];
    for (const theme of Object.keys(THEMES)) {
      selectThemePreset(theme);
      applySettings();
      const style = getComputedStyle(surface), normal = getComputedStyle(reference);
      const wallpaper = surface.querySelector('.nt-live')?.dataset.scene;
      const expected = NX_SCENE_OF[THEME_STYLES[theme]] || 'constellation';
      if (wallpaper !== expected || style.background !== normal.background || style.filter !== 'blur(5px)') unexpected.push(theme);
    }
    reference.remove();
    selectThemePreset('vice');
    applySettings();
    return unexpected;
  })()`);
  assert.deepEqual(mismatches, [], 'Every built-in theme should carry its artwork and live scene onto the canvas');
  const frame = () => run("document.querySelector('.tab-canvas-scene .nt-live')?.toDataURL()");
  const firstFrame = await frame();
  await eventually(async () => await frame() !== firstFrame, 'The blurred theme should draw animated frames');
  if (process.env.NEXIO_CANVAS_THEME_SCREENSHOT) {
    const image = await win.webContents.capturePage();
    await fs.writeFile(process.env.NEXIO_CANVAS_THEME_SCREENSHOT, image.toPNG());
  }
  assert.equal(await run(`(() => {
    S.settings.liveWallpaper = 'off';
    S.settings.bgType = 'gradient';
    S.settings.bgScope = 'newtab';
    S.settings.bgValue = 'aurora';
    applySettings();
    const scene = document.querySelector('.tab-canvas-scene');
    return !scene.querySelector('.nt-live') && !!scene.querySelector('.nt-bgimg')?.style.background.includes('radial-gradient');
  })()`), true, 'Canvas should keep custom art when live wallpaper is disabled');
  assert.equal(await run(`(() => {
    S.settings.bgScope = 'everywhere';
    applySettings();
    const backdrop = document.querySelector('#tab-canvas-backdrop');
    return !backdrop.querySelector('.nt-bgimg') && getComputedStyle(backdrop).backdropFilter === 'blur(5px)';
  })()`), true, 'An app-wide wallpaper should be blurred without making a duplicate layer');
  assert.equal(await run(`(() => {
    S.settings = { ...canvasThemeSettings, liveWallpaper: 'auto', animSpeed: 0 };
    applySettings();
    return !document.querySelector('.tab-canvas-scene .nt-live');
  })()`), true, 'The canvas should honor disabled animations');
  await run("S.settings = canvasThemeSettings; applySettings()");
  assert.equal(await run(`(() => {
    const previous = active;
    const toggle = document.querySelector('#btn-tab-canvas');
    activate(tabs.find(tab => tab.internal === 'newtab'));
    toggle.click();
    const released = !document.querySelector('.tab-canvas-scene .nt-live') && !!document.querySelector('#internal .nt-live');
    toggle.click();
    activate(previous);
    return released && !!document.querySelector('.tab-canvas-scene .nt-live');
  })()`), true, 'Leaving the canvas for a New Tab should hand its wallpaper back to the New Tab');
}

async function checkCanvasClips(run, base, profile, win) {
  const url = base + '/research';
  await run(`
    window.clipSource = createTab(${JSON.stringify(url)}, { afterActive: true });
    tabCanvas.openClipTab(clipSource);
    void 0;
  `);
  const id = await eventually(() => run('clipSource.ready && !clipSource.loading && clipSource.view.getWebContentsId()'),
    'Research source did not load');
  assert.ok((await run(`api.canvasClips.capture(${id}, 'invented-token')`)).error);
  const guest = electron.webContents.fromId(id);
  const point = await guest.executeJavaScript(`(() => {
    const quote = document.querySelector('#quote');
    const range = document.createRange();
    range.selectNodeContents(quote);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    const box = range.getBoundingClientRect();
    return { x: Math.round(box.left + 20), y: Math.round(box.top + 8) };
  })()`);
  guest.focus();
  guest.sendInputEvent({ type: 'mouseDown', button: 'right', clickCount: 1, ...point });
  guest.sendInputEvent({ type: 'mouseUp', button: 'right', clickCount: 1, ...point });
  await eventually(() => run("[...document.querySelectorAll('.ctx-menu .mi')].some(item => item.textContent.includes('Save to Canvas Clips'))"),
    'Selected text should offer Save to Canvas Clips');
  await run("[...document.querySelectorAll('.ctx-menu .mi')].find(item => item.textContent.includes('Save to Canvas Clips')).click()");
  await eventually(() => run("document.querySelector('.canvas-clips textarea')"), 'Saving the selection should open its note');
  await run(`(() => {
    const input = document.querySelector('.canvas-clips textarea');
    input.value = 'Use this for the watershed brief.';
    input.dispatchEvent(new Event('input'));
    input.form.requestSubmit();
  })()`);
  await eventually(() => run("document.querySelector('.canvas-clip-note')?.textContent === 'Use this for the watershed brief.'"),
    'Clip note did not save');
  const stored = JSON.parse(await fs.readFile(path.join(profile, 'emibroswer-data.json'), 'utf8'));
  assert.equal(stored.canvasClips[0].note, 'Use this for the watershed brief.');
  assert.equal(stored.canvasClips[0].url, url);
  assert.equal(stored.canvasClips[0].quote, 'Wetland plants filter runoff before it reaches the river.');
  assert.equal(await run("api.storeGet().then(profile => Object.hasOwn(profile, 'canvasClips'))"), false);
  if (process.env.NEXIO_CLIPS_SCREENSHOT) {
    const image = await win.webContents.capturePage();
    await fs.writeFile(process.env.NEXIO_CLIPS_SCREENSHOT, image.toPNG());
  }
  const brief = await run(`(async () => {
    const clipboard = navigator.clipboard;
    const original = clipboard.writeText;
    let copied;
    try {
      clipboard.writeText = async value => { copied = value; };
      await document.querySelector('[data-copy-clips]').onclick();
      return copied;
    } finally { clipboard.writeText = original; }
  })()`);
  assert.ok(brief.includes('Source: <' + url + '>') && brief.includes('> Wetland plants') && brief.includes('Note: Use this'));
  await run("document.querySelector('[data-make-card]').click()");
  await eventually(() => run("!!document.querySelector('#study-cards textarea[name=question]')"), 'Clip should open the study card editor');
  await run(`(() => {
    const form = document.querySelector('#study-cards form');
    form.elements.deck.value = 'Ecology';
    form.elements.question.value = 'How do wetlands help rivers?';
    form.requestSubmit();
  })()`);
  const studyAction = action => run(`document.querySelector('#study-cards [data-action="${action}"]').click()`);
  await eventually(() => run("Boolean(document.querySelector('#study-cards [data-action=review]:enabled'))"), 'New card should be due');
  await studyAction('review');
  assert.equal(await run("document.querySelector('#study-cards .study-review h3').textContent"), 'How do wetlands help rivers?');
  assert.equal(await run("Boolean(document.querySelector('#study-cards .study-answer'))"), false);
  await studyAction('reveal');
  assert.equal(await run("document.querySelector('#study-cards .study-answer').textContent"), stored.canvasClips[0].quote);
  await studyAction('source');
  await eventually(() => run("document.querySelector('#find-count').textContent === '1/1'"), 'Card should find its original passage');
  await run("paletteCommands().find(command => command.label === 'Study Cards').run()");
  await eventually(() => run("Boolean(document.querySelector('#study-cards [data-action=review]:enabled'))"), 'Study Cards should open from the palette');
  await studyAction('review');
  await studyAction('reveal');
  await studyAction('remembered');
  await eventually(() => run("document.querySelector('#study-cards [data-study-status]').textContent === 'Review complete'"),
    'Remembered card should leave the due queue');
  await studyAction('close');
  const withCards = JSON.parse(await fs.readFile(path.join(profile, 'emibroswer-data.json'), 'utf8'));
  assert.equal(withCards.studyCards[0].source.url, url);
  assert.equal(withCards.studyCards[0].stage, 1);
  assert.ok(withCards.studyCards[0].dueAt > Date.now());
  assert.equal(await run("api.storeGet().then(profile => Object.hasOwn(profile, 'studyCards'))"), false);
  await run("closePop(); document.querySelector('[data-overview]').click()");
  await eventually(() => run("!!document.querySelector('[aria-label=\"Show clips from Research source\"]:not([hidden])')"),
    'A saved source should show a clip count on its card');
  await run(`closeTab(clipSource, { immediate: true }); document.querySelector('.tab-canvas-tools [data-clips]').click()`);
  await eventually(() => run("!!document.querySelector('.canvas-clips [data-jump]')"), 'Clips tray should keep closed sources');
  await run("document.querySelector('.canvas-clips [data-jump]').click()");
  await eventually(() => run("active !== clipSource && active.ready && document.querySelector('#find-count').textContent === '1/1'"),
    'Opening a clip should reopen its source and find the passage');
  await run("api.newWindow({ incognito: true })");
  const privateWindow = await eventually(() => electron.BrowserWindow.getAllWindows().find(w =>
    w !== win && w.webContents.getURL().endsWith('/src/index.html') && !w.webContents.isLoading()),
    'Private window should open');
  await eventually(() => privateWindow.webContents.executeJavaScript('typeof S !== "undefined" && S.win?.incognito'),
    'Private window should finish starting');
  assert.equal(await privateWindow.webContents.executeJavaScript('api.canvasClips.list()'), null);
  assert.equal(await privateWindow.webContents.executeJavaScript('api.studyCards.list()'), null);
}

if (typeof electron === 'string') {
  launch().catch(error => { console.error(error); process.exitCode = 1; });
} else {
  probe().then(() => electron.app.exit(0), error => { console.error(error); electron.app.exit(1); });
}
