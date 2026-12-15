'use strict';
// made by ur local weird furry tech dude — coded by kaffein (fork changes)
/* =====================================================================
   Nexio 2.10 — tidy Settings. The settings page used to stack every one
   of its ~20 sections in one long side list. Now the sections are sorted
   into a handful of groups; the side rail shows the groups, and only the
   sections of the group you're in are on screen. Open a specific section
   (e.g. from the sidebar's gear, or the dev kit) and the right group
   opens with it.
   ===================================================================== */

// [group id, icon, label, [section ids, in order]]
const NX_SET_GROUPS = [
  ['look', 'palette', 'Look & feel', ['appearance', 'background', 'fonts', 'studio', 'animations']],
  ['layout', 'layout', 'Layout', ['layout', 'sidebar', 'newtab']],
  ['browsing', 'compass', 'Browsing', ['browsing', 'performance', 'developer']],
  ['privacy', 'shield', 'Privacy & security', ['security', 'passwords', 'vpn', 'data']],
  ['account', 'user', 'Account & data', ['account', 'import', 'plugins']],
  ['beta', 'sparkle', 'Beta & Experimental', ['beta']],
  ['advanced', 'code', 'Advanced', ['css', 'shortcuts', 'about']]
];
// every section that doesn't claim a group falls here, so a new section
// added by a later layer never disappears.
const NX_SET_FALLBACK = 'advanced';
const NX_SET_SEC_GROUP = (() => {
  const m = {};
  NX_SET_GROUPS.forEach(([gid, , , secs]) => secs.forEach(s => { m[s] = gid; }));
  return m;
})();
const nxSecGroup = id => NX_SET_SEC_GROUP[id] || NX_SET_FALLBACK;

// which group is open — kept across the many small re-renders the
// settings page does (editing a shortcut, saving a theme, …).
let nxSetGroup = null;

function nxShowSetGroup(gid, resetScroll) {
  if (!NX_SET_GROUPS.some(g => g[0] === gid)) gid = NX_SET_GROUPS[0][0];
  nxSetGroup = gid;
  const root = $('#internal');
  if (!root) return;
  $$('.set-body > section.card[data-set-group]', root).forEach(sec => {
    sec.classList.toggle('nx-set-hidden', sec.dataset.setGroup !== gid);
  });
  $$('.set-nav button[data-group]', root).forEach(b => {
    const current = b.dataset.group === gid;
    b.classList.toggle('on', current);
    if (current) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  });
  if (resetScroll) root.scrollTop = 0;
}

function nxGroupSettings(el, pendingSub) {
  const nav = $('.set-nav', el);
  const body = $('.set-body', el);
  if (!nav || !body) return;

  // tag every section card with the group it belongs to
  $$('section.card[id^="sec-"]', body).forEach(sec => { sec.dataset.setGroup = nxSecGroup(sec.id.slice(4)); });

  // the side rail now lists groups instead of every section
  nav.innerHTML = NX_SET_GROUPS.map(([gid, ic, label], i) =>
    `<button data-group="${gid}" style="animation-delay:${dur(i * 25)}ms">${icon(ic)}${label}</button>`).join('');
  $$('.set-nav button[data-group]', nav).forEach(b => b.addEventListener('click', () => nxShowSetGroup(b.dataset.group, true)));

  // open the group that holds a requested section, otherwise stay where we were
  const wanted = (pendingSub && nxSecGroup(pendingSub))
    || (NX_SET_GROUPS.some(g => g[0] === nxSetGroup) ? nxSetGroup : null)
    || NX_SET_GROUPS[0][0];
  // when a section was requested, the base render schedules a scroll to it —
  // don't fight that by resetting the scroll position here.
  nxShowSetGroup(wanted, !pendingSub);
}

const nxRenderSettings11 = renderSettings;
renderSettings = function (el) {
  const pendingSub = active && active.subsection ? active.subsection : null;
  nxRenderSettings11(el);
  nxGroupSettings(el, pendingSub);
};

// jumping to a section first opens its group, then scrolls to it
scrollToSection = function (id) {
  nxShowSetGroup(nxSecGroup(id), false);
  const c = $('#sec-' + id);
  if (!c) return;
  c.scrollIntoView({ behavior: +S.settings.animSpeed === 0 ? 'auto' : 'smooth', block: 'start' });
  c.animate([{ boxShadow: '0 0 0 2px rgba(var(--accent-rgb), .6)' }, { boxShadow: '0 0 0 0 rgba(var(--accent-rgb), 0)' }],
    { duration: dur(1200) + 1, easing: 'ease-out' });
};
