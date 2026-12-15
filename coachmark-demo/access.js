/* kae.do — Who can open and change which page. The Admin sets it for each role in Administration → Roles;
   it is shared with the team (key kae.access-v1). Each page is Hidden, View only or Can edit.
   This shapes what each person sees and can do in kae.do. It doesn't lock the data on the agent computer. */
(() => {
  'use strict';
  const KEY = 'kae.access-v1';
  const PAGES = [['dashboard', 'Dashboard'], ['studio', 'Coach Mark Studio'], ['workspace', 'Workspace'], ['analytics', 'Analytics'],
    ['knowledge-base', 'Knowledge Base'], ['platform-setup', 'Platform Setup'], ['notifications', 'Notifications'], ['settings', 'Settings'], ['trash', 'Trash']];
  const LEVELS = [['none', 'Hidden'], ['view', 'View only'], ['edit', 'Can edit']];
  const D = { // what each role gets until the Admin changes it: order follows PAGES
    'Product Manager':  'e e e e e v e e e',
    'Product Designer': 'v e e v e n e v e',
    'UX Writer':        'v e e n e n e v v',
    'Developer':        'v v v v v e e v v',
    'Growth Manager':   'e v v e v n e v v',
  };
  const L = { n: 'none', v: 'view', e: 'edit' };
  const defaults = role => D[role] ? Object.fromEntries(PAGES.map(([p], i) => [p, L[D[role].split(' ')[i]]])) : null;
  const stored = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } };
  const me = () => window.kdTeam && kdTeam.signedIn() && kdTeam.me();
  const hasAdmin = () => kdTeam.members().some(m => m.role === 'Admin');
  const level = (role, page) => {
    if (role === 'Admin') return 'edit';
    const l = (stored()[role] || {})[page] || (defaults(role) || {})[page];
    return LEVELS.some(x => x[0] === l) ? l : 'edit'; // unknown roles are not locked out
  };
  const adminOnly = page => page === 'administration';
  const mine = page => {
    const m = me(); if (!m) return 'edit';
    if (adminOnly(page)) return m.role === 'Admin' || !hasAdmin() ? 'edit' : 'none';
    return level(m.role, page);
  };
  const setLevel = (role, page, l) => {
    const all = stored(), cur = { ...(defaults(role) || {}), ...(all[role] || {}) };
    cur[page] = l; all[role] = cur; localStorage.setItem(KEY, JSON.stringify(all));
  };
  const reset = role => { const all = stored(); delete all[role]; localStorage.setItem(KEY, JSON.stringify(all)); };
  window.kdAccess = { PAGES, LEVELS, level, setLevel, reset, mine, isDefault: role => !stored()[role] };

  /* ---------- Applying it to the page ---------- */
  const pageKey = () => location.hash.replace(/^#\/?/, '').split('?')[0] || 'dashboard';
  const sections = page => [...document.querySelectorAll('section[data-page]')].filter(s => s.dataset.page === page || (page === 'studio' && s.dataset.page === 'studio-empty'));
  const KEEP = '[role="tab"], [data-tab], [data-adtab], [data-qview], [data-view-menu], [data-qf], [data-filter], [data-kind], [data-days], [data-search], [type="search"], summary, a[href]';
  let toastT;
  const toast = msg => {
    let t = document.getElementById('ac-toast');
    if (!t) { t = document.createElement('div'); t.id = 'ac-toast'; t.setAttribute('role', 'status'); t.className = 'fixed left-1/2 -translate-x-1/2 bottom-4 z-50 bg-gray-900 text-white text-xs rounded px-3 py-2 max-w-[90vw]'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 3500);
  };
  let viewing = null; // the section that is read-only right now
  const lock = root => {
    root.querySelectorAll('input, textarea, select').forEach(el => { if (!el.matches(KEEP) && !el.closest(KEEP.replace(', a[href]', ''))) { el.disabled = true; el.dataset.acLocked = '1'; } });
  };
  const unlock = root => root.querySelectorAll('[data-ac-locked]').forEach(el => { el.disabled = false; delete el.dataset.acLocked; });
  const mo = new MutationObserver(() => { if (viewing) lock(viewing); });
  function banner(sec, on) {
    let b = sec.querySelector(':scope > [data-ac-banner]');
    if (!on) { b && b.remove(); return; }
    if (!b) { b = document.createElement('p'); b.dataset.acBanner = ''; b.className = 'text-xs text-gray-600 bg-gray-50 border-b border-gray-200 px-4 py-2'; b.textContent = 'View only. Your role can look at this page but not change it. Ask an Admin if you need to edit.'; sec.prepend(b); }
  }
  function apply() {
    const m = me();
    document.querySelectorAll('#nav a[data-route]').forEach(a => {
      const p = a.dataset.route; a.classList.toggle('hidden', !!m && mine(p) === 'none');
    });
    const page = pageKey();
    if (m && mine(page) === 'none' && !['signup'].includes(page)) {
      const first = [...PAGES.map(x => x[0]), 'administration'].find(p => mine(p) !== 'none');
      if (first && first !== page) { location.replace('#/' + (first === 'dashboard' ? '' : first)); return; }
    }
    const want = m && mine(page) === 'view' ? sections(page)[0] : null;
    document.querySelectorAll('section[data-page]').forEach(s => banner(s, s === want));
    if (viewing && viewing !== want) { unlock(viewing); mo.disconnect(); }
    viewing = want || null;
    if (viewing) { lock(viewing); mo.observe(viewing, { childList: true, subtree: true }); }
  }
  // View only: stop buttons that change things (tabs, filters, links and opening a card still work)
  document.addEventListener('click', e => {
    if (!viewing || !viewing.contains(e.target)) return;
    const b = e.target.closest('button, label[data-upload], [data-del], [data-generate]');
    if (!b || b.matches(KEEP) || b.closest(KEEP)) return;
    e.preventDefault(); e.stopPropagation(); toast('View only: your role can’t change this page.');
  }, true);
  document.addEventListener('submit', e => { if (viewing && viewing.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } }, true);
  ['hashchange', 'kd-team'].forEach(ev => window.addEventListener(ev, () => setTimeout(apply)));
  window.addEventListener('storage', apply);
  setTimeout(apply); setTimeout(apply, 1500);
})();
