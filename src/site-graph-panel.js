'use strict';

Object.assign(I, { network: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="19" cy="18" r="2"/><path d="m6.6 7.3 3.8 3.4m3-0.1 4-4.2m-7 7.1-3.1 4m6.3-4.4 3.7 3.6"/>' });

class SiteGraphPanel {
  async open(parent) {
    this.root = document.createElement('section');
    this.root.className = 'site-graph';
    this.root.setAttribute('aria-label', 'Site graph');
    this.root.innerHTML = `
      <div class="graph-board-row"><nav aria-label="Graph tabs" class="graph-boards"></nav><button class="icon-btn" data-graph="new-board" aria-label="New graph tab" title="New graph tab">${icon('plus')}</button></div>
      <div class="graph-toolbar"><label class="graph-search">${icon('search')}<input class="inp" type="search" placeholder="Find in graph" aria-label="Find in graph"></label><button class="btn sm graph-add" data-graph="add-node" hidden>${icon('plus')}Site</button><button class="icon-btn" data-graph-notes aria-label="Open notepad" title="Notepad">${icon('notepad')}</button><button class="icon-btn" data-graph="controls" aria-label="Graph controls" aria-expanded="false" title="Graph controls">${icon('settings')}</button><button class="icon-btn" data-graph="options" aria-label="Graph options" title="Graph options">${icon('menu')}</button></div>
      <section class="graph-controls" aria-label="Graph controls" hidden></section>
      <div class="graph-folder-bar" hidden></div>
      <div class="graph-stage"><canvas tabindex="0" aria-label="Relationship map. Arrow keys pan, plus and minus zoom, zero fits."></canvas><div class="graph-empty" role="status"></div>
        <div class="graph-zoom"><button class="icon-btn" data-graph="zoom-out" aria-label="Zoom out">${icon('zoomout')}</button><button class="icon-btn" data-graph="fit" aria-label="Fit entire graph" title="Fit entire graph">${icon('expand')}</button><button class="icon-btn" data-graph="zoom-in" aria-label="Zoom in">${icon('plus')}</button></div></div>
      <div class="graph-inspector"></div>`;
    this.selected = null;
    this.view = null;
    this.params = siteGraphParams();
    this.controlSection = 'Filters';
    $('.graph-empty', this.root).textContent = 'Loading graph…';
    parent.append(this.root);
    this.canvas = new SiteGraphCanvas($('canvas', this.root), id => this.select(id), id => this.openSite(id), (id, point) => this.edit('position-node', { id, x: point.x, y: point.y }));
    this.root.addEventListener('click', e => this.click(e));
    $('[data-graph-notes]', this.root).onclick = event => toggleStickyNotes(event.currentTarget);
    $('.graph-controls', this.root).addEventListener('input', e => this.controlInput(e.target));
    $('.graph-folder-bar', this.root).addEventListener('change', e => {
      if (e.target.matches('select')) this.switchBoard('bm:' + e.target.value);
    });
    $('.graph-search input', this.root).addEventListener('input', () => this.renderInspector());
    this.refreshTimer = setInterval(() => {
      if (!document.hidden && this.view?.kind !== 'board') this.switchBoard(this.boardId || '', false);
    }, 60_000);
    await this.switchBoard(this.boardId || '');
  }

  close() {
    clearTimeout(this.filterTimer);
    clearInterval(this.refreshTimer);
    this.root?.remove();
    this.canvas?.destroy();
    this.root = this.canvas = this.view = null;
    this.request = null;
  }

  async switchBoard(boardId, reset = true) {
    if (!this.root) return;
    this.boardId = boardId;
    if (reset) { this.selected = null; this.showSites = false; $('.graph-search input', this.root).value = ''; }
    const request = this.request = {};
    try {
      const view = await api.siteGraph.view(boardId, this.filterOptions());
      if (!this.root || request !== this.request) return;
      this.apply(view);
    } catch {
      if (this.root && request === this.request) {
        const status = $('.graph-empty', this.root);
        status.hidden = false;
        status.textContent = 'Could not load this graph.';
      }
    }
  }

  async edit(action, option = {}, boardId = this.boardId) {
    const root = this.root;
    const activeBoard = this.boardId;
    try {
      const data = await api.siteGraph.edit(boardId, action, option, this.filterOptions());
      if (!data) { toast('Could not apply the change. Check the address or whether it is already in this graph.', 'err'); return; }
      if (this.root !== root || !root || this.boardId !== activeBoard) return;
      this.request = null;
      if (data.boardId !== this.boardId) {
        this.selected = null;
        $('.graph-search input', root).value = '';
      }
      this.apply(data);
    } catch { toast('Could not save the graph', 'err'); }
  }

  apply(view) {
    const kindChanged = this.view?.kind !== view.kind;
    this.boardId = view.boardId;
    this.view = view;
    if (!this.node(this.selected)) this.selected = null;
    const boards = $('.graph-boards', this.root);
    const scroll = boards.scrollLeft;
    const focused = boards.contains(document.activeElement) ? document.activeElement.dataset.board : null;
    boards.innerHTML = [{ id: '', name: 'Auto' }, { id: 'bm:', name: 'Bookmarks' }, ...view.boards].map(board => {
      const selected = board.id === view.boardId || (board.id === 'bm:' && view.kind === 'bookmarks');
      return `<button class="graph-tab" data-board="${esc(board.id)}" aria-pressed="${selected}" title="${esc(board.name)}">${board.id === 'bm:' ? icon('bookmark') : board.id ? '' : '<i aria-hidden="true"></i>'}<span>${esc(board.name)}</span></button>`;
    }).join('');
    const current = $('[aria-pressed=true]', boards);
    if (focused !== null) $$('.graph-tab', boards).find(tab => tab.dataset.board === focused)?.focus({ preventScroll: true });
    boards.scrollLeft = scroll;
    if (current && current.offsetLeft + current.offsetWidth > boards.clientWidth + scroll) boards.scrollLeft = current.offsetLeft + current.offsetWidth - boards.clientWidth;
    $('.graph-add', this.root).hidden = view.kind !== 'board';
    this.renderFolderBar();
    if (kindChanged && !$('.graph-controls', this.root).hidden) this.renderControls();
    const empty = $('.graph-empty', this.root);
    empty.hidden = view.nodes.length > 0;
    empty.innerHTML = view.nodes.length ? '' : view.kind === 'board' ? `<div class="graph-empty-icon">${icon('network')}</div><b>Start with a site</b><p>Add sites to this graph, then select one to link it to another.</p><button class="btn sm primary" data-graph="add-node">${icon('plus')}Add site</button>` : view.kind === 'bookmarks' ?
      `<div class="graph-empty-icon">${icon('bookmark')}</div><b>No bookmarks in this folder</b><button class="btn sm" data-graph="open-library">Open Bookmark Library</button>` :
      `<div class="graph-empty-icon">${icon('network')}</div><b>${view.tracked ? 'No visible connections yet' : view.learning ? 'Learning your connections' : 'Learning is paused'}</b><p>${view.tracked ? 'Try showing unconnected sites or adjust the filters.' : view.learning ? 'Related sites appear here after enough repeated use.' : 'Resume learning in Graph options or create a graph tab.'}</p>`;
    this.renderInspector();
  }

  node(id) { return this.view?.nodes.find(node => node.id === id); }
  group(id) { return this.view?.groups.find(group => group.members.includes(id)); }
  openSite(id) {
    const node = this.node(id);
    if (node?.kind === 'folder') openBookmarkFolder(node.folderId);
    else if (node?.url) createTab(node.url, { afterActive: true });
  }
  select(id) { this.selected = id; this.renderInspector(); }

  filterOptions() {
    return Object.fromEntries(SITE_GRAPH_SERVER_KEYS.map(key => [key, this.params?.[key]]));
  }

  syncSettings() {
    if (!this.root) return;
    const params = siteGraphParams();
    const filtersChanged = SITE_GRAPH_SERVER_KEYS.some(key => params[key] !== this.params[key]);
    if (Object.keys(params).some(key => params[key] !== this.params[key])) {
      this.params = params;
      this.canvas.setParams(params);
      if (!$('.graph-controls', this.root).hidden) this.renderControls();
      if (filtersChanged) this.switchBoard(this.boardId || '', false);
    }
    this.canvas.resize();
  }

  renderControls() {
    const controls = $('.graph-controls', this.root);
    const selected = this.controlSection;
    const kind = this.view.kind;
    const relevant = kind === 'auto' ? SITE_GRAPH_CONTROLS.Filters.filter(([key]) => key !== 'learned')
      : kind === 'bookmarks' ? SITE_GRAPH_CONTROLS.Filters.filter(([key]) => ['days', 'minStrength', 'learned', 'collections'].includes(key))
      : SITE_GRAPH_CONTROLS.Filters.filter(([key]) => ['groupBy', 'tightness'].includes(key));
    const fields = selected === 'Filters' ? relevant : SITE_GRAPH_CONTROLS[selected];
    controls.innerHTML = `<nav class="graph-control-tabs" aria-label="Control sections">${Object.keys(SITE_GRAPH_CONTROLS).map(section => `<button data-control-section="${section}" aria-pressed="${section === selected}">${section}</button>`).join('')}</nav>
      <div class="graph-control-fields">${fields.map(([key, title, min, max, step, unit = '']) => {
      const value = this.params[key];
      if (Array.isArray(min)) return `<label><span>${title}</span><select class="inp" data-param="${key}">${min.filter(([option]) => kind !== 'board' || option !== 'folder').map(([option, name]) => `<option value="${option}" ${option === value ? 'selected' : ''}>${name}</option>`).join('')}</select></label>`;
      if (min === undefined) return `<label><span>${title}</span><input type="checkbox" data-param="${key}" ${value ? 'checked' : ''}></label>`;
      return `<label class="graph-range"><span>${title}</span><output>${value}${unit}</output><input type="range" data-param="${key}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
    }).join('')}</div><div class="graph-control-actions"><button class="btn sm" data-graph="reset-controls">Reset defaults</button><button class="btn sm" data-graph="restart-layout">Reflow graph</button></div>`;
  }

  controlInput(input) {
    const key = input.dataset.param;
    if (!key) return;
    this.params[key] = input.type === 'checkbox' ? input.checked : input.type === 'range' ? input.valueAsNumber : input.value;
    if (input.type === 'range') $('output', input.closest('label')).textContent = input.value + input.dataset.unit;
    S.settings.siteGraph = { ...this.params };
    saveSettings();
    if (!SITE_GRAPH_SERVER_KEYS.includes(key)) return this.canvas.setParams(this.params);
    clearTimeout(this.filterTimer);
    this.filterTimer = setTimeout(() => this.switchBoard(this.boardId || '', false), input.type === 'range' ? 100 : 0);
  }

  renderFolderBar() {
    const bar = $('.graph-folder-bar', this.root);
    bar.hidden = this.view.kind !== 'bookmarks';
    if (bar.hidden) { bar.replaceChildren(); return; }
    const folder = this.view.boardId.slice(3);
    const options = bookmarkFolderOptions(folder);
    if ($('select', bar)?.value === folder && this.folderOptions === options) return;
    this.folderOptions = options;
    bar.innerHTML = `<select class="inp" aria-label="Bookmark folder">${options}</select><button class="icon-btn" data-graph="open-library" aria-label="Open in Bookmark Library" title="Open in Bookmark Library">${icon('bookmark')}</button>`;
  }

  renderInspector() {
    if (!this.root || !this.view) return;
    const query = $('.graph-search input', this.root).value.trim().toLowerCase();
    const target = $('.graph-inspector', this.root);
    const node = this.node(this.selected);
    const matches = query ? this.view.nodes.filter(item => [item.title, item.url, this.group(item.id)?.title].some(value => value?.toLowerCase().includes(query))) : null;
    this.canvas.update(this.view, { selected: node?.id, matches: matches && new Set(matches.map(item => item.id)) });
    if (matches || this.showSites) {
      const sites = matches || this.view.nodes;
      target.innerHTML = sites.length ? `<div class="graph-list">${sites.map(item => `<button data-node="${esc(item.id)}">${icon(item.kind === 'folder' ? 'folder' : item.kind === 'bookmark' ? 'bookmark' : 'globe')}<span>${esc(item.title)}</span></button>`).join('')}</div>` : '<p class="graph-footnote">No matches.</p>';
      if (this.showSites) target.insertAdjacentHTML('afterbegin', '<button class="btn sm" data-graph="list-sites">Hide node list</button>');
      return;
    }
    if (!node) {
      const groups = this.view.groups.filter(group => group.title);
      target.innerHTML = groups.length ? `<div class="graph-topics">${groups.map(group => `<button data-node="${esc(group.members[0])}" style="--topic-color:${SITE_GRAPH_COLORS[group.color]}"><i></i><span>${esc(group.title)}</span><small>${group.members.length}</small></button>`).join('')}</div>` : '';
      const { kind, nodes, links, tracked, learning, shownBookmarks, totalBookmarks } = this.view;
      const status = kind === 'bookmarks' ? `${shownBookmarks}${shownBookmarks < totalBookmarks ? ` of ${totalBookmarks}` : ''} bookmarks · ${nodes.length - shownBookmarks} folders`
        : kind === 'board' ? `${nodes.length} sites · ${links.length} links` : `${nodes.length} shown · ${tracked} observed · ${learning ? 'Learning on' : 'Learning paused'}`;
      target.innerHTML += `<div class="graph-status"><p class="graph-footnote">${status}</p>${nodes.length ? `<button class="btn sm" data-graph="list-sites">${kind === 'bookmarks' ? 'Nodes' : 'Sites'}</button>` : ''}</div>`;
      return;
    }
    const group = this.group(node.id);
    const links = this.view.links.filter(link => link.a === node.id || link.b === node.id);
    const connected = links.map(link => ({ link, other: this.node(link.a === node.id ? link.b : link.a) })).filter(({ other }) => other);
    const editable = this.view.kind !== 'bookmarks';
    const choices = editable ? this.view.nodes.filter(item => item.id !== node.id && !connected.some(({ other }) => other.id === item.id)) : [];
    const details = node.kind === 'folder' ? `${node.count} visible bookmarks` : [group?.title || hostOf(node.url) || (node.kind === 'bookmark' ? 'Local file' : ''), node.visits ? `${node.visits} recorded visits` : '', node.bookmarked ? 'Bookmarked' : ''].filter(Boolean).join(' · ');
    target.innerHTML = `<div class="graph-site"><div class="graph-site-title"><b>${esc(node.title)}</b><small>${esc(details)}</small></div><button class="btn sm" data-graph="open-site">${node.kind === 'folder' ? 'Open folder' : 'Open'}</button><button class="icon-btn" data-graph="node-options" aria-label="Node options">${icon('menu')}</button></div>
      ${choices.length ? `<div class="graph-link-form"><select class="inp" aria-label="Site to link to"><option value="">Choose a site…</option>${choices.map(item => `<option value="${esc(item.id)}">${esc(item.title)}</option>`).join('')}</select><button class="btn sm" data-graph="add-link">Link</button></div>` : ''}
      ${connected.length ? `<div class="graph-list graph-edges">${connected.map(({ link, other }) => `<div><button data-node="${esc(other.id)}" title="${esc(link.reason)}"><span>${esc(other.title)}</span><small>${esc(link.reason)}</small></button>${editable ? `<button class="icon-btn" data-remove-link="${esc(link.id)}" aria-label="${this.view.kind === 'board' ? 'Remove' : 'Hide'} connection to ${esc(other.title)}">${icon('x')}</button>` : ''}</div>`).join('')}</div>` : '<p class="graph-footnote">No connections yet.</p>'}`;
  }

  async click(e) {
    const button = e.target.closest('button');
    if (!button || !this.view) return;
    if (button.hasAttribute('data-board')) return this.switchBoard(button.dataset.board);
    if (button.dataset.controlSection) {
      this.controlSection = button.dataset.controlSection;
      this.renderControls();
      $(`[data-control-section="${this.controlSection}"]`, this.root)?.focus();
      return;
    }
    if (button.dataset.node) {
      $('.graph-search input', this.root).value = '';
      this.showSites = false;
      return this.select(button.dataset.node);
    }
    if (button.dataset.removeLink) return this.edit('remove-link', { id: button.dataset.removeLink });
    switch (button.dataset.graph) {
      case 'new-board': return this.nameBoard('new-board');
      case 'controls': {
        const controls = $('.graph-controls', this.root);
        controls.hidden = !controls.hidden;
        button.setAttribute('aria-expanded', String(!controls.hidden));
        if (!controls.hidden) this.renderControls();
        return;
      }
      case 'reset-controls': {
        clearTimeout(this.filterTimer);
        this.params = { ...SITE_GRAPH_DEFAULTS };
        S.settings.siteGraph = { ...this.params };
        saveSettings();
        this.canvas.setParams(this.params);
        this.renderControls();
        return this.switchBoard(this.boardId || '', false);
      }
      case 'restart-layout': return this.canvas.restart();
      case 'options': return this.options(button);
      case 'add-node': return this.editSite();
      case 'open-site': return this.openSite(this.selected);
      case 'open-library': return openBookmarkFolder(this.view.kind === 'bookmarks' ? this.view.boardId.slice(3) : '');
      case 'node-options': return this.nodeOptions(button);
      case 'list-sites': this.showSites = !this.showSites; this.selected = null; return this.renderInspector();
      case 'add-link': {
        const target = $('.graph-link-form select', this.root).value;
        if (target) return this.edit('add-link', { id: this.selected, target });
        return;
      }
      case 'zoom-out': return this.canvas.zoom(.83);
      case 'zoom-in': return this.canvas.zoom(1.2);
      case 'fit': return this.canvas.fit();
    }
  }

  async nameBoard(action) {
    const boardId = this.boardId;
    const board = this.view.boards.find(item => item.id === boardId);
    const result = await modal(action === 'new-board' ? 'New graph tab' : 'Rename graph tab', [{ label: 'Name', value: action === 'rename-board' ? board?.name : '', placeholder: 'Study resources' }], 'Save');
    if (result?.[0]) await this.edit(action, { title: result[0] }, boardId);
  }

  async editSite(node, destination = this.boardId) {
    const starter = node || (active && !active.incognito && !active.google && !active.internal && /^https?:/i.test(active.url) ? active : null);
    const result = await modal(node ? 'Edit site' : 'Add site to graph', [{ label: 'Name', value: starter?.title, placeholder: 'Optional' }, { label: 'Address', value: starter?.url, placeholder: 'example.com' }], 'Save');
    if (!result?.[1]) return;
    const url = /^[a-z][a-z\d+.-]*:\/\//i.test(result[1]) ? result[1] : `https://${result[1]}`;
    return this.edit(node ? 'edit-node' : 'add-node', { id: node?.id, title: result[0], url }, destination);
  }

  options(anchor) {
    const { learning, hiddenCount, boardId, kind } = this.view;
    const items = kind === 'bookmarks' ? [
      { icon: 'bookmark', label: 'Open in Bookmark Library', run: () => openBookmarkFolder(boardId.slice(3)) },
      { icon: 'info', label: 'About bookmark links…', run: () => this.explain() }
    ] : kind === 'board' ? [
      { icon: 'edit', label: 'Rename graph tab…', run: () => this.nameBoard('rename-board') },
      { icon: 'trash', label: 'Delete graph tab…', danger: true, run: async () => { if (await modal('Delete this graph tab and its links?', [], 'Delete')) this.edit('delete-board', {}, boardId); } }
    ] : [
      { icon: 'network', label: learning ? 'Pause learning' : 'Resume learning', run: () => this.edit('learning', { enabled: !learning }) },
      ...(hiddenCount ? [{ icon: 'restore', label: 'Restore hidden connections', run: () => this.edit('restore-hidden') }] : []),
      { icon: 'info', label: 'What the graph learns…', run: () => this.explain() },
      { icon: 'trash', label: 'Clear learned connections…', danger: true, run: async () => { if (await modal('Clear learned sites and connections? Your graph tabs will be kept.', [], 'Clear')) this.edit('clear'); } }
    ];
    showMenu(anchor, items);
  }

  nodeOptions(anchor) {
    const node = this.node(this.selected);
    if (!node) return;
    const { boardId, boards, kind } = this.view;
    const items = kind === 'board' ? [
      { icon: 'edit', label: 'Edit site…', run: () => this.editSite(node, boardId) },
      ...(node.position ? [{ icon: 'restore', label: 'Reset site position', run: () => this.edit('reset-position', { id: node.id }, boardId) }] : []),
      { icon: 'trash', label: 'Remove site and links', danger: true, run: () => this.edit('remove-node', { id: node.id }, boardId) }
    ] : [
      ...boards.map(board => ({ icon: 'newtab', label: `Add to ${board.name}`, run: () => this.edit('add-node', node, board.id) })),
      ...(boards.length ? [] : [{ icon: 'newtab', label: 'Create a graph tab…', run: () => this.nameBoard('new-board') }])
    ];
    if (node.kind === 'folder') {
      items.splice(0, items.length,
        { icon: 'folder', label: 'Open in Bookmark Library', run: () => openBookmarkFolder(node.folderId) },
        { icon: 'network', label: 'Focus graph on this folder', run: () => this.switchBoard('bm:' + node.folderId) });
    } else if (node.kind === 'bookmark') {
      items.unshift({ icon: 'folder', label: 'Show containing folder', run: () => openBookmarkFolder(node.folderId) });
      if (bookmarkEntry(node.bookmarkId)) items.unshift({ icon: 'bookmark', label: 'Move bookmark to folder…', run: () => chooseBookmarkDestination([node.bookmarkId], node.folderId) });
    } else if (kind === 'auto' && node.bookmarked) {
      items.unshift({ icon: 'bookmark', label: 'Find in Bookmark Library', run: () => {
        openBookmarkLibrary();
        const search = $('.library-search input');
        if (search) { search.value = node.host; search.dispatchEvent(new Event('input')); }
      } });
    }
    const communitiesShown = this.params.groupBy === 'community' || (kind === 'board' && this.params.groupBy === 'folder');
    if (kind !== 'bookmarks' && communitiesShown && this.group(node.id)) items.unshift({ icon: 'palette', label: 'Edit group name and color…', run: () => this.groupDialog(node, boardId) });
    showMenu(anchor, items);
  }

  groupDialog(node, boardId) {
    const group = this.group(node.id);
    if (!group) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'modal graph-dialog';
    dialog.innerHTML = `<form method="dialog"><h3>Edit group</h3><label>Group name<input class="inp" name="title" value="${esc(group.title)}" maxlength="80"></label><label>Color<select class="inp" name="color">${Object.keys(SITE_GRAPH_COLORS).map(color => `<option value="${color}" ${color === group.color ? 'selected' : ''}>${color[0].toUpperCase() + color.slice(1)}</option>`).join('')}</select></label><div class="row"><button class="btn" value="cancel">Cancel</button><button class="btn primary" value="save">Save</button></div></form>`;
    dialog.addEventListener('close', () => {
      if (dialog.returnValue === 'save') this.edit('label-group', { id: node.id, ...Object.fromEntries(new FormData($('form', dialog))) }, boardId);
      dialog.remove();
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
  }

  explain() {
    const content = this.view.kind === 'bookmarks'
      ? '<b>Bookmark connections</b><p>Squares are folders. Solid lines show where bookmarks and subfolders are saved. Dotted lines show related sites. Change a bookmark from its node menu or the Bookmark Library.</p>'
      : '<b>Learning stays on this device</b><p>Nexio learns from tab use, split view, topics, and saved collections. Dotted lines in Auto suggest a connection through shared neighbors. Old signals fade as your browsing changes.</p><p>Incognito, Google-session tabs, and local addresses are skipped. Nexio keeps topic scores and discards raw page titles. Clearing browsing history clears learned connections. Graph tabs you create stay saved.</p>';
    popover($('[data-graph=options]', this.root), `<div class="graph-explain">${content}</div>`, { align: 'left' });
  }
}

const siteGraphPanel = new SiteGraphPanel();
const SITE_GRAPH_PANEL = -3;

function nxToggleSiteGraph() {
  if (nxPanel === SITE_GRAPH_PANEL) return nxClosePanel();
  return nxOpenSiteGraph();
}

function nxOpenSiteGraph(boardId) {
  if (boardId !== undefined) siteGraphPanel.boardId = boardId;
  if (nxPanel === SITE_GRAPH_PANEL && siteGraphPanel.root) return siteGraphPanel.switchBoard(siteGraphPanel.boardId || '');
  nxClosePanel();
  if (!S.settings.sidebar) { S.settings.sidebar = true; saveSettings(); nxRenderSidebar(); }
  nxPanel = SITE_GRAPH_PANEL;
  $('#sb-panel-title').textContent = 'Site graph';
  $('#sb-panel-pop').hidden = true;
  $('#sb-rail [data-act="site-graph"]')?.classList.add('on');
  document.body.classList.add('sb-open', 'site-graph-open');
  return siteGraphPanel.open($('#sb-views'));
}

function reportSiteGraphVisit(tab, mode = 'active') {
  if (!tab || tab.internal || tab.incognito || tab.google) {
    if (mode === 'active') api.siteGraph.visit(null, mode);
    return;
  }
  if (!tab.ready || !tab.view || !/^https?:/i.test(tab.url) || tab.error) return;
  try { api.siteGraph.visit(tab.view.getWebContentsId(), mode); } catch { /* Guest may have just closed. */ }
}

function reportSiteGraphSplit() {
  if (!nxSplit || !document.body.classList.contains('split-on')) return;
  const { a, b } = nxSplit;
  if ([a, b].some(tab => !tab.ready || !tab.view || tab.loading || tab.error || tab.incognito || tab.google || tab.internal)) return;
  try { api.siteGraph.split(a.view.getWebContentsId(), b.view.getWebContentsId()); } catch { /* A pane may have just closed. */ }
}

api.on('site-graph:changed', () => { if (siteGraphPanel.root) siteGraphPanel.switchBoard(siteGraphPanel.boardId || '', false); });
