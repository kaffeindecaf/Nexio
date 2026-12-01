'use strict';

const BOOKMARK_ROOT = '';
const bookmarkId = () => crypto.randomUUID();
const bookmarkFolder = id => S.bookmarkFolders.find(folder => folder.id === id);
const bookmarkEntry = id => S.bookmarks.find(bookmark => bookmark.id === id);
let bookmarkFolderId = BOOKMARK_ROOT;
const collapsedBookmarkFolders = new Set();

function loadBookmarkLibrary(data) {
  const legacy = Array.isArray(data);
  const entries = (legacy ? data : data?.entries) || [];
  const folders = new Map();
  if (Array.isArray(data?.folders)) for (const folder of data.folders) {
    if (typeof folder?.id === 'string' && folder.id && typeof folder.name === 'string') folders.set(folder.id, { ...folder });
  }
  S.bookmarkFolders = [...folders.values()];
  const legacyFolders = new Map();
  for (const folder of S.bookmarkFolders) {
    const visited = new Set([folder.id]);
    let parent = folder.parentId;
    while (parent && folders.has(parent) && !visited.has(parent)) {
      visited.add(parent);
      parent = folders.get(parent).parentId;
    }
    if (parent || !folder.parentId) folder.parentId = BOOKMARK_ROOT;
  }
  const entryIds = new Set();
  S.bookmarks = Array.isArray(entries) ? entries.flatMap((entry, index) => {
    if (typeof entry?.url !== 'string' || !entry.url) return [];
    let parentId = folders.has(entry.parentId) ? entry.parentId : BOOKMARK_ROOT;
    if (legacy && typeof entry.folder === 'string' && entry.folder) {
      if (!legacyFolders.has(entry.folder)) {
        const folder = { id: `legacy-folder-${index}`, name: entry.folder, parentId: BOOKMARK_ROOT };
        S.bookmarkFolders.push(folder);
        legacyFolders.set(entry.folder, folder.id);
      }
      parentId = legacyFolders.get(entry.folder);
    }
    const { folder, ...bookmark } = entry;
    let id = typeof entry.id === 'string' && entry.id ? entry.id : `legacy-bookmark-${index}`;
    while (entryIds.has(id)) id += '-copy';
    entryIds.add(id);
    return [{ ...bookmark, id, parentId, title: typeof entry.title === 'string' ? entry.title : entry.url }];
  }) : [];
  if (!bookmarkFolder(bookmarkFolderId)) bookmarkFolderId = BOOKMARK_ROOT;
}

function bookmarkPath(id) {
  const path = [];
  for (let folder = bookmarkFolder(id); folder; folder = bookmarkFolder(folder.parentId)) path.unshift(folder);
  return path;
}

function bookmarkChildrenIndex() {
  const children = new Map();
  for (const folder of S.bookmarkFolders) {
    if (!children.has(folder.parentId)) children.set(folder.parentId, []);
    children.get(folder.parentId).push(folder);
  }
  return children;
}

function bookmarkFolderScope(id) {
  const scope = new Set([id]);
  const children = bookmarkChildrenIndex();
  const pending = [id];
  for (const parent of pending) {
    for (const child of children.get(parent) || []) {
      if (scope.has(child.id)) continue;
      scope.add(child.id);
      pending.push(child.id);
    }
  }
  return scope;
}

function ensureBookmarkFolder(name, parentId) {
  const existing = S.bookmarkFolders.find(folder => folder.parentId === parentId && folder.name === name);
  if (existing) return existing;
  const folder = { id: bookmarkId(), name, parentId };
  S.bookmarkFolders.push(folder);
  return folder;
}

function bookmarkSaveChanges() {
  saveBookmarks();
  renderBookmarksBar();
  updateNav();
  if (active?.internal === 'bookmarks') refreshBookmarkLibrary();
}

function bookmarkFolderOptions(parentId, excluded = new Set()) {
  return [{ id: BOOKMARK_ROOT, name: 'Bookmarks' }, ...S.bookmarkFolders.filter(folder => !excluded.has(folder.id))]
    .map(folder => `<option value="${esc(folder.id)}" ${folder.id === parentId ? 'selected' : ''}>${esc(bookmarkPath(folder.id).map(item => item.name).join(' / ') || 'Bookmarks')}</option>`).join('');
}

function moveBookmarkItems(ids, folderId) {
  if (folderId && !bookmarkFolder(folderId)) return false;
  const entries = ids.map(bookmarkEntry).filter(Boolean);
  if (!entries.some(entry => entry.parentId !== folderId)) return false;
  entries.forEach(entry => { entry.parentId = folderId; });
  bookmarkSaveChanges();
  return true;
}

function reorderBookmark(id, offset) {
  const entry = bookmarkEntry(id);
  if (!entry) return;
  const siblings = S.bookmarks.filter(item => item.parentId === entry.parentId);
  const neighbor = siblings[siblings.indexOf(entry) + offset];
  if (!neighbor) return;
  const from = S.bookmarks.indexOf(entry);
  const to = S.bookmarks.indexOf(neighbor);
  [S.bookmarks[from], S.bookmarks[to]] = [S.bookmarks[to], S.bookmarks[from]];
  bookmarkSaveChanges();
}

function moveBookmarkFolder(id, parentId) {
  const folder = bookmarkFolder(id);
  if (!folder || folder.parentId === parentId || (parentId && !bookmarkFolder(parentId))) return false;
  if (bookmarkFolderScope(id).has(parentId)) return false;
  folder.parentId = parentId;
  bookmarkSaveChanges();
  return true;
}

function saveFolderFromTabs(openTabs, name = '', includeGroups = true) {
  const eligible = openTabs.filter(t => !t.incognito && !t.google && !t.internal && /^(https?|file):/i.test(t.url)).map(tab => ({
    url: tab.url, title: tab.title || tab.url, fav: tab.favicon, group: includeGroups ? nxGroupOf(tab)?.name : null
  }));
  if (!eligible.length) return toast('No regular web or file tabs to save');
  return bookmarkDialog('Save tabs to a folder', 'Save tabs', [{ name: 'name', label: 'Folder name', value: name, placeholder: 'Project research' }], bookmarkFolderId).then(result => {
    if (!result) return;
    if (result.folder && !bookmarkFolder(result.folder)) return;
    const folder = ensureBookmarkFolder(result.name, result.folder);
    for (const tab of eligible) {
      const target = tab.group ? ensureBookmarkFolder(tab.group, folder.id) : folder;
      if (S.bookmarks.some(entry => entry.parentId === target.id && entry.url === tab.url)) continue;
      S.bookmarks.push({ id: bookmarkId(), parentId: target.id, url: tab.url, title: tab.title, fav: tab.fav, time: Date.now() });
    }
    bookmarkSaveChanges();
    openBookmarkFolder(folder.id);
  });
}

function openBookmarksAsGroup(entries, name) {
  openBookmarkGroups([{ name, entries }]);
}

function openBookmarkGroups(groups) {
  let background = false;
  const opened = [];
  for (const { name, entries } of groups) {
    const urls = new Set(entries.map(entry => entry.url).filter(url => /^(https?|file):/i.test(url)));
    if (!urls.size) continue;
    const members = [];
    for (const url of urls) {
      members.push(createTab(url, { background, lazy: background, dupCheck: false }));
      background = true;
    }
    opened.push({ name, members });
  }
  if (!opened.length) return toast('No web or file bookmarks to open');
  for (const { name, members } of opened) {
    const group = nxMakeGroup(name);
    members.forEach(tab => { tab.group = group.id; });
  }
  nxRenderGroups(); nxSaveGroups();
}

function openBookmarkTreeGroups(id) {
  if (!bookmarkFolder(id)) return;
  const scope = bookmarkFolderScope(id);
  const groups = new Map([...scope].map(folderId => [folderId, { name: bookmarkFolder(folderId).name, entries: [] }]));
  for (const entry of S.bookmarks) groups.get(entry.parentId)?.entries.push(entry);
  openBookmarkGroups(groups.values());
}

function openBookmarkFolder(id = BOOKMARK_ROOT) {
  bookmarkFolderId = bookmarkFolder(id) ? id : BOOKMARK_ROOT;
  bookmarkPath(bookmarkFolderId).forEach(folder => collapsedBookmarkFolders.delete(folder.id));
  openPage('bookmarks');
}

function openBookmarkLibrary() {
  openPage('bookmarks');
  $('.library-search input')?.focus();
}

function bookmarkDialog(title, action, fields, parentId, excluded) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal bookmark-dialog';
  dialog.setAttribute('aria-labelledby', 'bookmark-dialog-title');
  dialog.innerHTML = `<form method="dialog"><h3 id="bookmark-dialog-title">${esc(title)}</h3>
    ${fields.map(f => `<label>${esc(f.label)}<input class="inp" name="${f.name}" value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}" maxlength="${f.name === 'url' ? 8192 : 150}" ${f.optional ? '' : 'required'}></label>`).join('')}
    <label>Folder<select class="inp" name="folder">${bookmarkFolderOptions(parentId, excluded)}</select></label>
    <div class="row"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="apply">${esc(action)}</button></div></form>`;
  const form = $('form', dialog);
  form.addEventListener('submit', e => {
    if (e.submitter?.value === 'cancel') return;
    for (const field of fields) {
      if (field.optional || form.elements[field.name].value.trim()) continue;
      e.preventDefault();
      form.elements[field.name].focus();
      break;
    }
  });
  document.body.append(dialog);
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => {
    const result = dialog.returnValue === 'apply' ? Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()])) : null;
    dialog.remove();
    resolve(result);
  }, { once: true }));
}

async function createBookmarkFolder(parentId) {
  const result = await bookmarkDialog('New folder', 'Create folder', [{ name: 'name', label: 'Folder name' }], parentId);
  if (!result || (result.folder && !bookmarkFolder(result.folder))) return;
  const folder = ensureBookmarkFolder(result.name, result.folder);
  openBookmarkFolder(folder.id);
  bookmarkSaveChanges();
}

async function changeBookmarkFolder(id) {
  const folder = bookmarkFolder(id);
  if (!folder) return;
  const result = await bookmarkDialog('Edit folder', 'Save', [{ name: 'name', label: 'Folder name', value: folder.name }], folder.parentId, bookmarkFolderScope(id));
  const current = bookmarkFolder(id);
  if (!result || !current || (result.folder && !bookmarkFolder(result.folder)) || bookmarkFolderScope(id).has(result.folder)) return;
  current.name = result.name;
  current.parentId = result.folder;
  bookmarkSaveChanges();
}

async function deleteBookmarkFolder(id) {
  const folder = bookmarkFolder(id);
  if (!folder) return;
  const scope = bookmarkFolderScope(id);
  const count = S.bookmarks.filter(entry => scope.has(entry.parentId)).length;
  const approved = await modal(`Delete “${folder.name}”, its subfolders and ${count} ${count === 1 ? 'bookmark' : 'bookmarks'}?`, [], 'Delete folder');
  if (!approved || !bookmarkFolder(id)) return;
  const parent = bookmarkFolder(id).parentId;
  const currentScope = bookmarkFolderScope(id);
  if (currentScope.has(bookmarkFolderId)) bookmarkFolderId = parent;
  S.bookmarkFolders = S.bookmarkFolders.filter(item => !currentScope.has(item.id));
  S.bookmarks = S.bookmarks.filter(entry => !currentScope.has(entry.parentId));
  bookmarkSaveChanges();
}

let bookmarkDrag = null;
let bookmarkLimit = 100;
const selectedBookmarks = new Set();
const folderChildren = parentId => S.bookmarkFolders.filter(folder => folder.parentId === parentId);

function bookmarkTreeHtml(children, parentId = BOOKMARK_ROOT) {
  const folders = children.get(parentId) || [];
  if (!folders.length) return '';
  return `<ul>${folders.map(folder => {
    const hasChildren = children.has(folder.id);
    const expanded = !collapsedBookmarkFolders.has(folder.id);
    return `<li><div class="library-node" data-folder="${esc(folder.id)}" draggable="true">
      ${hasChildren ? `<button class="library-disclosure" data-disclose aria-label="Toggle ${esc(folder.name)}" aria-expanded="${expanded}">${icon(expanded ? 'down' : 'fwd')}</button>` : '<span class="library-disclosure" aria-hidden="true"></span>'}
      <button class="library-folder" data-select-folder ${bookmarkFolderId === folder.id ? 'aria-current="true"' : ''} title="${esc(folder.name)}">${icon('folder')}<span>${esc(folder.name)}</span></button>
      <button class="library-more icon-btn" data-folder-menu aria-label="Options for ${esc(folder.name)}">${icon('menu')}</button></div>
      ${hasChildren && expanded ? bookmarkTreeHtml(children, folder.id) : ''}</li>`;
  }).join('')}</ul>`;
}

function renderBookmarks(el) {
  selectedBookmarks.clear();
  bookmarkLimit = 100;
  el.innerHTML = `<div class="bookmark-library">
    <header class="library-header"><h1>Bookmarks</h1><div class="library-actions">
      <button type="button" class="btn" data-library="notes">${icon('notepad')}Notes</button>
      <button type="button" class="btn" data-library="save-tabs">${icon('tabs')}Save open tabs</button>
      <button type="button" class="btn" data-library="new-bookmark">${icon('bookmark')}New bookmark</button>
      <button type="button" class="btn primary" data-library="new-folder">${icon('plus')}New folder</button></div></header>
    <div class="library-layout">
      <nav class="library-sidebar" aria-label="Bookmark folders"><div data-library-tree></div></nav>
      <section class="library-content" aria-label="Folder contents">
        <div class="library-toolbar"><label class="library-search">${icon('search')}<input class="inp" type="search" placeholder="Search all bookmarks" aria-label="Search all bookmarks"></label>
          <select class="inp library-sort" aria-label="Sort bookmarks"><option value="saved">Saved order</option><option value="name">Name</option><option value="recent">Recently added</option></select></div>
        <div data-library-results></div>
      </section>
    </div></div>`;
  const library = $('.bookmark-library', el);
  const search = $('input[type=search]', library);
  search.oninput = () => { selectedBookmarks.clear(); bookmarkLimit = 100; renderBookmarkResults(library); };
  $('.library-sort', library).onchange = () => { bookmarkLimit = 100; renderBookmarkResults(library); };
  library.onclick = handleBookmarkLibraryClick;
  library.addEventListener('change', e => {
    if (!e.target.matches('[data-pick-entry], [data-pick-all]')) return;
    const picks = e.target.matches('[data-pick-all]') ? $$('[data-pick-entry]', library) : [e.target];
    for (const pick of picks) {
      pick.checked = e.target.checked;
      if (pick.checked) selectedBookmarks.add(pick.value); else selectedBookmarks.delete(pick.value);
    }
    renderBookmarkSelection(library);
    if (e.target.matches('[data-pick-all]')) $('[data-pick-all]', library)?.focus();
  });
  library.oncontextmenu = e => {
    const row = e.target.closest('[data-folder], [data-entry]');
    if (!row) return;
    e.preventDefault();
    if (row.dataset.entry) bookmarkContext(bookmarkEntry(row.dataset.entry), e);
    else if (row.dataset.folder) bookmarkFolderMenu(row.dataset.folder, null, e);
  };
  bindBookmarkDrag(library);
  refreshBookmarkLibrary();
}

function refreshBookmarkLibrary() {
  const library = $('.bookmark-library', $('#internal'));
  if (!library) return;
  $('[data-library-tree]', library).innerHTML = `<div class="library-node library-root" data-folder=""><button class="library-folder" data-select-folder ${!bookmarkFolderId ? 'aria-current="true"' : ''}>${icon('bookmark')}<span>Bookmarks</span></button></div>${bookmarkTreeHtml(bookmarkChildrenIndex())}`;
  renderBookmarkResults(library);
}

function renderBookmarkResults(library) {
  const keyword = $('input[type=search]', library).value.trim().toLowerCase();
  const sort = $('.library-sort', library).value;
  const paths = new Map();
  const path = id => {
    if (!paths.has(id)) paths.set(id, bookmarkPath(id).map(folder => folder.name).join(' / '));
    return paths.get(id);
  };
  const children = keyword ? [] : folderChildren(bookmarkFolderId);
  const entries = S.bookmarks.filter(entry => keyword
    ? [entry.title, entry.url, path(entry.parentId)].some(value => String(value || '').toLowerCase().includes(keyword))
    : entry.parentId === bookmarkFolderId);
  if (sort === 'name') entries.sort((a, b) => (a.title || a.url).localeCompare(b.title || b.url));
  if (sort === 'recent') entries.sort((a, b) => (b.time || 0) - (a.time || 0));
  const visible = entries.slice(0, bookmarkLimit);
  const visibleIds = new Set(visible.map(entry => entry.id));
  for (const id of selectedBookmarks) if (!visibleIds.has(id)) selectedBookmarks.delete(id);
  const crumbs = [{ id: BOOKMARK_ROOT, name: 'Bookmarks' }, ...bookmarkPath(bookmarkFolderId)];
  const title = keyword ? 'Search results' : crumbs.at(-1).name;
  $('[data-library-results]', library).innerHTML = `<div class="library-heading">
    ${!keyword && crumbs.length > 1 ? `<nav class="library-crumbs" aria-label="Folder path">${crumbs.slice(0, -1).map(folder => `<button data-jump="${esc(folder.id)}">${esc(folder.name)}</button><span aria-hidden="true">/</span>`).join('')}</nav>` : ''}
    <div class="library-heading-row"><div><h2>${esc(title)}</h2><span class="library-count">${entries.length} ${entries.length === 1 ? 'bookmark' : 'bookmarks'}${children.length ? ` · ${children.length} ${children.length === 1 ? 'folder' : 'folders'}` : ''}</span></div>
    ${!keyword ? `<div class="library-heading-actions"><button class="btn sm" data-library="graph">${icon('network')}Graph view</button>${bookmarkFolderId ? `<button class="btn sm" data-library="open-group">${icon('tabs')}Open as tab group</button><button class="icon-btn" data-library="folder-options" aria-label="Folder options">${icon('menu')}</button>` : ''}</div>` : ''}</div></div>
    ${children.length ? `<ul class="library-folder-list">${children.map(folder => `<li class="library-folder-card" data-folder="${esc(folder.id)}" draggable="true"><button data-select-folder>${icon('folder')}<span>${esc(folder.name)}</span></button><button class="icon-btn library-more" data-folder-menu aria-label="Options for ${esc(folder.name)}">${icon('menu')}</button></li>`).join('')}</ul>` : ''}
    ${entries.length ? `<div class="library-selection" data-selection></div><ul class="library-entries">${visible.map(entry => `<li class="library-entry" data-entry="${esc(entry.id)}" draggable="true">
      <input type="checkbox" value="${esc(entry.id)}" data-pick-entry aria-label="Select ${esc(entry.title || entry.url)}" ${selectedBookmarks.has(entry.id) ? 'checked' : ''}>
      <button class="library-link" data-open-entry title="${esc(entry.url)}">${favImg(entry.fav, entry.url, 'globe')}<span><b>${esc(entry.title || entry.url)}</b><small>${esc(hostOf(entry.url) || entry.url)}${keyword && entry.parentId ? ' · ' + esc(path(entry.parentId)) : ''}</small></span></button>
      <button class="icon-btn" data-entry-menu aria-label="Options for ${esc(entry.title || entry.url)}">${icon('menu')}</button></li>`).join('')}</ul>
      ${entries.length > bookmarkLimit ? `<button class="btn sm library-show-more" data-library="more">Show more</button>` : ''}` :
      `<div class="library-empty">${icon(keyword ? 'search' : 'bookmark')}<p>${keyword ? 'No bookmarks match your search.' : children.length ? 'No bookmarks saved directly in this folder.' : 'This folder is empty.'}</p>${keyword ? '' : '<button class="btn sm" data-library="new-bookmark">Add a bookmark</button>'}</div>`}`;
  fixImgFallbacks(library);
  renderBookmarkSelection(library);
}

function renderBookmarkSelection(library) {
  const bar = $('[data-selection]', library);
  if (!bar) return;
  const visible = $$('[data-pick-entry]', library);
  const count = visible.filter(pick => pick.checked).length;
  bar.innerHTML = `<label><input type="checkbox" data-pick-all ${count && count === visible.length ? 'checked' : ''}>${count ? `${count} selected` : 'Select displayed'}</label>
    ${count ? `<button class="btn sm" data-library="move-selected">Move</button><button class="btn sm" data-library="group-selected">Open as group</button><button class="btn sm danger" data-library="delete-selected">Delete</button>` : ''}`;
  $('[data-pick-all]', bar).indeterminate = count > 0 && count < visible.length;
}

function selectBookmarkFolder(id, library) {
  bookmarkFolderId = id;
  bookmarkPath(id).forEach(folder => collapsedBookmarkFolders.delete(folder.id));
  $('input[type=search]', library).value = '';
  selectedBookmarks.clear();
  bookmarkLimit = 100;
  refreshBookmarkLibrary();
  const selected = $$('[data-library-tree] [data-select-folder]', library).find(button => button.closest('[data-folder]').dataset.folder === id);
  selected?.focus({ preventScroll: true });
}

function bookmarkFolderMenu(id, anchor, event) {
  const folder = bookmarkFolder(id);
  if (!folder) return;
  const scope = bookmarkFolderScope(id);
  const entries = S.bookmarks.filter(entry => scope.has(entry.parentId));
  showMenu(anchor, [
    { icon: 'folder', label: 'Open folder', run: () => openBookmarkFolder(id) },
    { icon: 'network', label: 'Open in Site graph', run: () => nxOpenSiteGraph('bm:' + id) },
    { icon: 'plus', label: 'New subfolder', run: () => createBookmarkFolder(id) },
    ...(entries.length ? [{ icon: 'tabs', label: 'Open as tab group', run: () => openBookmarksAsGroup(entries, folder.name) }] : []),
    ...(entries.some(entry => entry.parentId !== id) ? [{ icon: 'layers', label: 'Open folders as separate tab groups', run: () => openBookmarkTreeGroups(id) }] : []),
    { icon: 'edit', label: 'Rename or move…', run: () => changeBookmarkFolder(id) },
    { icon: 'trash', label: 'Delete folder…', danger: true, run: () => deleteBookmarkFolder(id) }
  ], event ? { at: { x: event.clientX, y: event.clientY } } : {});
}

function handleBookmarkLibraryClick(e) {
  const library = e.currentTarget;
  const button = e.target.closest('button');
  if (!button) return;
  const folder = button.closest('[data-folder]')?.dataset.folder;
  const entry = bookmarkEntry(button.closest('[data-entry]')?.dataset.entry);
  if (button.hasAttribute('data-select-folder') || button.hasAttribute('data-jump')) return selectBookmarkFolder(button.dataset.jump ?? folder, library);
  if (button.hasAttribute('data-disclose')) {
    if (collapsedBookmarkFolders.has(folder)) collapsedBookmarkFolders.delete(folder); else collapsedBookmarkFolders.add(folder);
    refreshBookmarkLibrary();
    $$('[data-disclose]', library).find(item => item.closest('[data-folder]').dataset.folder === folder)?.focus();
    return;
  }
  if (button.hasAttribute('data-folder-menu')) return bookmarkFolderMenu(folder, button);
  if (button.hasAttribute('data-entry-menu') && entry) return bookmarkContext(entry, null, button);
  if (button.hasAttribute('data-open-entry') && entry) return createTab(entry.url, { background: e.ctrlKey || e.metaKey });
  const selected = [...selectedBookmarks];
  const current = bookmarkFolder(bookmarkFolderId);
  switch (button.dataset.library) {
    case 'notes': return toggleStickyNotes(button);
    case 'save-tabs': return saveFolderFromTabs(tabs);
    case 'new-folder': return createBookmarkFolder(bookmarkFolderId);
    case 'new-bookmark': return editLibraryBookmark(null, bookmarkFolderId);
    case 'folder-options': return bookmarkFolderMenu(bookmarkFolderId, button);
    case 'graph': return nxOpenSiteGraph('bm:' + bookmarkFolderId);
    case 'open-group': {
      const scope = bookmarkFolderScope(bookmarkFolderId);
      return openBookmarksAsGroup(S.bookmarks.filter(item => scope.has(item.parentId)), current?.name || 'Bookmarks');
    }
    case 'move-selected': return chooseBookmarkDestination(selected);
    case 'group-selected': return openBookmarksAsGroup(selected.map(bookmarkEntry).filter(Boolean), current?.name || 'Bookmarks');
    case 'delete-selected': return deleteSelectedBookmarks(selected);
    case 'more': bookmarkLimit += 100; return renderBookmarkResults(library);
  }
}

async function chooseBookmarkDestination(ids, current = bookmarkFolderId) {
  const result = await bookmarkDialog('Move bookmarks', 'Move', [], current);
  if (result && moveBookmarkItems(ids, result.folder)) {
    selectedBookmarks.clear();
    if (active?.internal === 'bookmarks') refreshBookmarkLibrary();
  }
}

async function deleteSelectedBookmarks(ids) {
  if (!ids.length || !await modal(`Delete ${ids.length} selected bookmarks?`, [], 'Delete')) return;
  const selected = new Set(ids);
  S.bookmarks = S.bookmarks.filter(entry => !selected.has(entry.id));
  selectedBookmarks.clear();
  bookmarkSaveChanges();
}

async function editLibraryBookmark(id, parentId, tab = null) {
  const current = id ? bookmarkEntry(id) : tab;
  const fields = [{ name: 'name', label: 'Name', value: current?.title, optional: true }, { name: 'url', label: 'Address', value: current?.url, placeholder: 'example.com' }];
  const result = await bookmarkDialog(id ? 'Edit bookmark' : 'New bookmark', id ? 'Save' : 'Add bookmark', fields, parentId);
  if (!result || (result.folder && !bookmarkFolder(result.folder))) return;
  const url = resolveInput(result.url);
  if (!/^(https?|file|ftp):/i.test(url)) return toast('Enter a web or file address', 'err');
  const bookmark = id ? bookmarkEntry(id) : { id: bookmarkId(), time: Date.now() };
  if (!bookmark) return;
  if (url !== bookmark.url) bookmark.fav = current?.url === url ? current.favicon || null : null;
  Object.assign(bookmark, { title: result.name || hostOf(url) || url, url, parentId: result.folder });
  if (!id) S.bookmarks.push(bookmark);
  bookmarkSaveChanges();
}

function bindBookmarkDrag(library) {
  library.ondragstart = e => {
    const row = e.target.closest('[data-entry], [data-folder]');
    if (!row) return;
    const { entry, folder } = row.dataset;
    bookmarkDrag = entry ? { entries: selectedBookmarks.has(entry) ? [...selectedBookmarks] : [entry] } : { folder };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/x-nexio-bookmark', 'move');
  };
  library.ondragover = e => {
    const target = e.target.closest('[data-folder]');
    if (!bookmarkDrag || !target) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    $('.library-drop', library)?.classList.remove('library-drop');
    target.classList.add('library-drop');
  };
  library.ondragleave = e => {
    const target = e.target.closest('.library-drop');
    if (target && !target.contains(e.relatedTarget)) target.classList.remove('library-drop');
  };
  library.ondrop = e => {
    const target = e.target.closest('[data-folder]');
    if (!bookmarkDrag || !target) return;
    e.preventDefault();
    const id = target.dataset.folder;
    const moved = bookmarkDrag.entries ? moveBookmarkItems(bookmarkDrag.entries, id) : moveBookmarkFolder(bookmarkDrag.folder, id);
    if (!moved) toast('These items are already here or cannot be moved into this folder');
    bookmarkDrag = null;
    target.classList.remove('library-drop');
  };
  library.ondragend = () => { bookmarkDrag = null; $('.library-drop', library)?.classList.remove('library-drop'); };
}
