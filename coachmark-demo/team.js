/* kae.do — Team: sign up, sign in, and share work with teammates through the agent computer.
   Signed out, everything stays in this browser as before. Signed in, the saved work listed in SHARED
   is kept on the agent computer: changes are sent as you make them, and teammates see them when they
   open or refresh a page. The team password is never stored here, only a sign-in that lasts 12 hours. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const AGENT = String(window.KAE_AGENT_URL || '').trim().replace(/\/+$/, '');
  const SHARED = new Set(['kae.product', 'kae.kb-v1', 'kae.generated-v1', 'kae.trash-v1', 'kae.restored-v1',
    'kae.variants-v1', 'kae.workspace-v1', 'kd-metrics-v1', 'kae.notifications-v1', 'kae.platform-v1', 'kae.tracker-v1', 'kae.access-v1', 'kae.kpicase-v1']);
  const SESSION = 'kae.team-session', META = 'kae.team-meta', NOTICE = 'kae.team-notice';
  const set0 = Storage.prototype.setItem, rm0 = Storage.prototype.removeItem;
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const put = (k, v) => { try { set0.call(localStorage, k, v); } catch (e) {} };
  const drop = k => { try { rm0.call(localStorage, k); } catch (e) {} };
  let session = read(SESSION, null);
  const meta = read(META, { revs: {}, dirty: [], members: [] });
  const saveMeta = () => put(META, JSON.stringify(meta));

  async function call(path, body) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const headers = {};
      if (body) headers['Content-Type'] = 'application/json';
      if (session) headers['X-Team-Token'] = session.token;
      const r = await fetch(AGENT + path, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined, headers, signal: ctl.signal });
      let out = {}; try { out = await r.json(); } catch (e) {}
      return { status: r.status, body: out };
    } catch (e) { return { status: 0, body: {} }; } finally { clearTimeout(timer); }
  }

  /* ---------- Sending changes ---------- */
  let timer, pushing = null;
  function mark(k) {
    if (!session) return;
    if (!meta.dirty.includes(k)) meta.dirty.push(k);
    saveMeta(); clearTimeout(timer); timer = setTimeout(push, 700);
  }
  Storage.prototype.setItem = function (k, v) {
    const changed = this === localStorage && SHARED.has(k) && this.getItem(k) !== String(v);
    set0.call(this, k, v);
    if (changed) mark(k);
  };
  Storage.prototype.removeItem = function (k) {
    const changed = this === localStorage && SHARED.has(k) && this.getItem(k) !== null;
    rm0.call(this, k);
    if (changed) mark(k);
  };
  // Lists that two people can safely add to are combined instead of one replacing the other
  const MERGE = {
    'kae.notifications-v1': x => x.key || x.id,
    'kae.workspace-v1': x => x.site + '|' + x.cmId,
  };
  function merged(k, mine, theirs) {
    try {
      const out = new Map();
      [...JSON.parse(theirs || '[]'), ...JSON.parse(mine || '[]')].forEach(x => { const id = MERGE[k](x); if (!out.has(id)) out.set(id, x); });
      return JSON.stringify([...out.values()].sort((a, b) => (b.at || b.savedAt || 0) - (a.at || a.savedAt || 0)).slice(0, 60));
    } catch (e) { return theirs; }
  }
  async function push() {
    if (pushing) await pushing;
    if (!session || !meta.dirty.length) return true;
    return (pushing = (async () => {
      const sent = meta.dirty.map(k => ({ key: k, value: localStorage.getItem(k), baseRev: meta.revs[k] || 0 }));
      const r = await call('/team/state', { changes: sent });
      if (r.status === 401) return expired();
      if (r.status !== 200) { banner(r.status === 413 ? 'One change is too big to share with your team.' : 'Your changes haven’t reached your team yet. Check that the agent computer is on.', 'Try again', () => push()); return false; }
      let lost = '', again = false;
      for (const c of sent) {
        const k = c.key;
        if (k in (r.body.applied || {})) {
          meta.revs[k] = r.body.applied[k];
          if (localStorage.getItem(k) === c.value) meta.dirty = meta.dirty.filter(x => x !== k); else again = true;
        } else if (k in (r.body.conflicts || {})) {
          const theirs = r.body.conflicts[k];
          meta.revs[k] = theirs.rev;
          if (MERGE[k]) { put(k, merged(k, c.value, theirs.value)); again = true; }
          else { theirs.value == null ? drop(k) : put(k, theirs.value); meta.dirty = meta.dirty.filter(x => x !== k); lost = theirs.by; }
        }
      }
      saveMeta();
      if (lost) { try { sessionStorage.setItem(NOTICE, `${lost} changed this just before you did, so your last change wasn’t saved. You’re now seeing theirs.`); } catch (e) {} location.reload(); return false; }
      if (again) { clearTimeout(timer); timer = setTimeout(push, 300); }
      return true;
    })().finally(() => { pushing = null; }));
  }

  /* ---------- Getting teammates' changes ---------- */
  async function pull() {
    const r = await call('/team/state');
    if (r.status === 401) { expired(); return false; }
    if (r.status !== 200) return false;
    const items = r.body.items || {};
    let changed = false;
    roster(r.body);
    for (const k of SHARED) {
      const item = items[k], mine = localStorage.getItem(k);
      if (!item) { if (mine !== null && !meta.dirty.includes(k)) meta.dirty.push(k); continue; } // the team doesn't have it yet: share ours
      if (meta.revs[k] === item.rev || meta.dirty.includes(k)) continue;
      let value = item.value;
      if (MERGE[k] && meta.revs[k] === undefined && mine !== null) { value = merged(k, mine, item.value); if (value !== item.value) meta.dirty.push(k); }
      meta.revs[k] = item.rev;
      if (value !== mine) { value == null ? drop(k) : put(k, value); changed = true; }
    }
    saveMeta();
    return changed;
  }
  // the member list and activity, as the agent computer last sent them
  function roster(body) {
    meta.members = body.members || [];
    if (body.audit) meta.audit = body.audit;
    const me = session && meta.members.find(m => m.email === session.member.email);
    if (me) { session.member = { ...session.member, name: me.name, role: me.role }; put(SESSION, JSON.stringify(session)); }
    account(); teamList();
    window.dispatchEvent(new Event('kd-team'));
  }
  async function changeMember(change) {
    const r = await call('/team/member', change);
    if (r.status === 401) { expired(); return 'sign_in'; }
    if (r.status !== 200) return r.status === 404 && r.body.error === 'not_found' ? 'needs_update' : r.body.error || 'failed';
    await watch();
    return '';
  }
  async function watch() {
    if (!session || document.hidden) return;
    const r = await call('/team/state');
    if (r.status === 401) return expired();
    if (r.status !== 200) return;
    roster(r.body); saveMeta();
    const items = r.body.items || {};
    if (Object.keys(items).some(k => SHARED.has(k) && !meta.dirty.includes(k) && meta.revs[k] !== items[k].rev)) banner('Your team made changes.', 'Refresh', () => location.reload());
  }
  function expired() {
    session = null; drop(SESSION); account(); teamList(); window.dispatchEvent(new Event('kd-team'));
    gate();
    banner('Your sign-in ran out. Sign in again.');
    return false;
  }

  // The website can only be viewed signed in. Opening index.html straight from a folder is the
  // offline demo: it can't reach the agent computer to sign in, so it stays open.
  function gate() {
    if (session || !AGENT || location.protocol === 'file:' || /^#\/?signup\b/.test(location.hash)) return;
    location.replace('#/signup?mode=signin');
  }

  /* ---------- On screen ---------- */
  function banner(text, action, run) {
    let b = $('#team-banner');
    if (!b) { b = document.createElement('div'); b.id = 'team-banner'; b.setAttribute('role', 'status'); b.className = 'fixed left-1/2 -translate-x-1/2 bottom-4 flex items-center gap-3 bg-gray-900 text-white text-sm rounded px-4 py-2.5 shadow-lg'; b.style.cssText = 'z-index: 90; width: max-content; max-width: calc(100vw - 24px);'; document.body.appendChild(b); }
    b.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button" data-act class="text-sm text-blue-300 hover:text-white whitespace-nowrap">${esc(action)}</button>` : ''}<button type="button" data-x class="text-gray-400 hover:text-white" aria-label="Dismiss">✕</button>`;
    $('[data-x]', b).onclick = () => b.remove();
    if (action) $('[data-act]', b).onclick = () => { b.remove(); run(); };
  }
  const initials = n => String(n).trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';
  function account() {
    const m = session && session.member;
    $$('[data-user-name]').forEach(e => e.textContent = m ? m.name : 'Not signed in');
    $$('[data-user-role]').forEach(e => e.innerHTML = m ? esc(m.role) : '<a href="#/signup" class="text-blue-600 hover:underline">Sign in to share</a>');
    $$('[data-user-initials]').forEach(e => e.textContent = m ? initials(m.name) : '?');
    $$('[data-signout]').forEach(e => e.classList.toggle('hidden', !m));
    // the Profile tab shows the demo person until someone signs in
    const panel = $('[data-panel="set:profile"]');
    if (!m || !panel) return;
    const [first, ...last] = m.name.split(/\s+/);
    const head = panel.firstElementChild, inputs = $$('input', panel), role = $('select', panel);
    head.firstElementChild.textContent = initials(m.name);
    const [name, line] = $$('p', head);
    name.textContent = m.name; line.textContent = `${m.role} · ${m.email}`;
    if (inputs.length >= 3) { inputs[0].value = first; inputs[1].value = last.join(' '); inputs[2].value = m.email; }
    if (role && [...role.options].some(o => o.text === m.role)) role.value = m.role;
  }
  function teamList() {
    const box = $('#team-box'); if (!box) return;
    box.innerHTML = `<p class="text-sm text-gray-700" style="font-weight: 600;">Team</p>` + (session
      ? `<p class="text-xs text-gray-400 mb-2">Everyone here sees the same website, Knowledge Base, suggestions, Workspace and analytics files. Admins can change roles and remove people in <a href="#/administration" class="text-blue-600 hover:underline">Administration</a>.</p>
        <ul class="divide-y divide-gray-50 border border-gray-200 rounded">${(meta.members || []).map(m => `<li class="flex items-center gap-2 px-3 py-2"><span class="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center text-xs text-gray-600 shrink-0">${esc(initials(m.name))}</span><span class="min-w-0"><span class="block text-sm text-gray-800 truncate">${esc(m.name)}${m.email === session.member.email ? ' (you)' : ''}</span><span class="block text-xs text-gray-400 truncate">${esc(m.role)} · ${esc(m.email)}</span></span></li>`).join('')}</ul>`
      : `<p class="text-xs text-gray-500">You’re not signed in, so your work stays in this browser. <a href="#/signup" class="text-blue-600 hover:underline">Join your team</a></p>`);
  }

  /* ---------- Sign up and sign in ---------- */
  const form = $('#signup-form');
  $$('#su-role option').forEach(o => { if (o.text === 'Admin') o.remove(); }); // the first person to join is the Admin
  let joining = true;
  function mode() {
    joining = !/mode=signin/.test(location.hash);
    $('#su-title').textContent = joining ? 'Join your team' : 'Sign in';
    $$('[data-join-only]').forEach(e => e.classList.toggle('hidden', !joining));
    $('#su-submit').textContent = joining ? 'Create account' : 'Sign in';
    $('#su-switch').innerHTML = joining ? 'Already joined? <a href="#/signup?mode=signin" class="text-blue-600 hover:underline">Sign in</a>' : 'New here? <a href="#/signup" class="text-blue-600 hover:underline">Create your account</a>';
    $('#su-error').textContent = '';
  }
  const WHY = {
    wrong_password: 'That’s not the team password.', too_many_attempts: 'Too many tries. Wait a while and try again.',
    already_joined: 'That email has already joined. Use Sign in instead.', not_member: 'That email hasn’t joined yet. Create your account first.',
    bad_email: 'Enter a valid email address.', bad_name: 'Enter your name.', team_full: 'The team is full.',
  };
  async function submit(e) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form)), err = $('#su-error'), btn = $('#su-submit');
    const name = String(v.name || '').trim(), email = String(v.email || '').trim(), password = String(v.password || '');
    if (joining && !name) { err.textContent = WHY.bad_name; $('#su-name').focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = WHY.bad_email; $('#su-email').focus(); return; }
    if (!password) { err.textContent = 'Enter the team password.'; $('#su-password').focus(); return; }
    btn.disabled = true; err.textContent = '';
    session = null;
    const r = await call(joining ? '/team/signup' : '/team/signin', { name, email, role: v.role, password });
    btn.disabled = false;
    if (r.status !== 200 || !r.body.token) {
      err.textContent = WHY[r.body.error] || (r.status === 0 ? 'Can’t reach the agent computer. Check that it’s on, then try again.' : r.status === 404 ? 'The agent computer needs an update before sign-up works.' : 'Something went wrong. Try again.');
      return;
    }
    session = { token: r.body.token, member: r.body.member };
    put(SESSION, JSON.stringify(session));
    meta.revs = {}; meta.dirty = []; saveMeta();
    await pull(); await push();
    form.reset(); location.hash = '#/'; location.reload();
  }
  async function signOut() {
    const sent = await push();
    if (!sent && meta.dirty.length && !confirm('Your latest changes haven’t reached your team. Sign out anyway and lose them?')) return;
    await call('/team/signout', {});
    session = null;
    // a shared computer shouldn't keep the team's work after someone leaves
    [...SHARED, SESSION, META, 'kae.job'].forEach(drop);
    location.hash = '#/signup?mode=signin'; location.reload();
  }

  if (form) { form.addEventListener('submit', submit); window.addEventListener('hashchange', mode); mode(); }
  $$('[data-signout]').forEach(b => b.addEventListener('click', signOut));
  const eye = $('#su-toggle-pw');
  if (eye) eye.addEventListener('click', () => { const pw = $('#su-password'), show = pw.type === 'password'; pw.type = show ? 'text' : 'password'; eye.textContent = show ? 'Hide' : 'Show'; });

  window.kdTeam = { token: () => session && session.token, signedIn: () => !!session, push, pull, refresh: watch, changeMember,
    me: () => session && session.member, members: () => meta.members || [], audit: () => meta.audit || null };
  account(); teamList();
  window.addEventListener('hashchange', gate); gate();
  window.addEventListener('hashchange', () => { if (/^#\/settings/.test(location.hash)) watch(); });
  document.addEventListener('visibilitychange', watch);
  let notice = ''; try { notice = sessionStorage.getItem(NOTICE) || ''; sessionStorage.removeItem(NOTICE); } catch (e) {}
  if (notice) banner(notice);
  if (session) {
    // send anything left over, then pick up what teammates did; redraw once if something is different
    (async () => { await push(); const changed = await pull(); teamList(); if (changed) location.reload(); else push(); })();
    setInterval(watch, 20000);
  }
})();
