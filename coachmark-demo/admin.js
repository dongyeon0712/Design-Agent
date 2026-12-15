/* kae.do — Administration: who is on the team, what each role is, what happened, and account settings.
   Everything listed is real (from the agent computer). Things kae.do can't do yet say so instead of
   showing made-up entries or buttons that do nothing. */
(() => {
  'use strict';
  const root = document.querySelector('#ad-root');
  if (!root) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ROLES = [
    ['Admin', 'Changes roles and removes people.'],
    ['Product Manager', 'Strategy, approvals and analytics.'],
    ['Product Designer', 'Coach Mark Studio, Workspace and review.'],
    ['UX Writer', 'Wording, tone of voice and comments.'],
    ['Developer', 'SDK, releases and Platform Setup.'],
    ['Growth Manager', 'Analytics, experiments and campaign review.'],
  ];
  const TABS = [['users', 'Users'], ['roles', 'Roles'], ['audit', 'Audit Logs'], ['keys', 'API Keys'], ['sso', 'SSO'], ['spaces', 'Workspaces']];
  const openRoles = new Set();
  let tab = 'users', q = '', roleFilter = '', kind = '', days = 30, message = '';

  const team = () => window.kdTeam;
  const me = () => team() && team().me();
  const members = () => (me() ? team().members() : []);
  const canManage = () => !!me() && (me().role === 'Admin' || !members().some(m => m.role === 'Admin'));
  const inputCls = 'border border-gray-200 rounded px-3 py-2 text-sm text-gray-700 bg-white outline-none focus:border-blue-300';
  const note = text => `<p class="text-xs text-gray-500">${text}</p>`;
  const initials = n => String(n).trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';
  const day = at => at ? new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
  const when = at => at ? new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
  const signIn = what => `<div class="text-center py-8"><p class="text-sm text-gray-800" style="font-weight: 600;">Sign in to see ${what}</p><p class="text-xs text-gray-400 mt-1">It’s kept on the agent computer for your team.</p><a href="#/signup?mode=signin" class="inline-block mt-3 text-sm bg-gray-900 text-white rounded px-4 py-2">Sign in</a></div>`;

  function rows() {
    const list = members().filter(m => (!roleFilter || m.role === roleFilter) && (m.name + ' ' + m.email).toLowerCase().includes(q.toLowerCase()));
    if (!list.length) return '<li class="text-xs text-gray-400 px-3 py-6 text-center">Nobody matches.</li>';
    const admin = canManage();
    return list.map(m => {
      const mine = m.email === me().email;
      return `<li class="flex flex-col md:grid md:grid-cols-[minmax(0,2fr)_170px_110px_110px_80px] md:items-center gap-2 px-3 py-3 border-b border-gray-50">
        <div class="flex items-center gap-2.5 min-w-0"><span class="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-xs text-gray-600 shrink-0">${esc(initials(m.name))}</span><span class="min-w-0"><span class="block text-sm text-gray-800 truncate">${esc(m.name)}${mine ? ' (you)' : ''}</span><span class="block text-xs text-gray-400 truncate">${esc(m.email)}</span></span></div>
        ${admin ? `<select data-role="${esc(m.email)}" aria-label="Role for ${esc(m.name)}" class="${inputCls} py-1.5 text-xs">${ROLES.map(([r]) => `<option${r === m.role ? ' selected' : ''}>${r}</option>`).join('')}</select>` : `<span class="text-xs text-gray-600">${esc(m.role)}</span>`}
        <span class="text-xs text-gray-400"><span class="md:hidden">Last sign-in: </span>${esc(when(m.last))}</span>
        <span class="text-xs text-gray-400"><span class="md:hidden">Joined: </span>${esc(day(m.joined))}</span>
        <span>${admin && !mine ? `<button type="button" data-remove="${esc(m.email)}" data-name="${esc(m.name)}" class="text-xs border border-gray-200 rounded px-2.5 py-1 text-red-600 hover:bg-red-50">Remove</button>` : ''}</span></li>`;
    }).join('');
  }

  const PANELS = {
    users: () => !me() ? signIn('your team') : `<div class="flex flex-col sm:flex-row gap-2 mb-3">
        <input data-search type="search" value="${esc(q)}" placeholder="Search users..." aria-label="Search users" class="${inputCls} sm:w-[220px]">
        <select data-filter aria-label="Show role" class="${inputCls}"><option value="">All roles</option>${ROLES.map(([r]) => `<option${r === roleFilter ? ' selected' : ''}>${r}</option>`).join('')}</select>
        <button type="button" data-invite class="sm:ml-auto text-sm bg-blue-600 text-white rounded px-4 py-2 hover:bg-blue-700">Copy invite link</button></div>
      <p data-msg class="text-xs text-gray-600 mb-2 break-all" role="status">${esc(message)}</p>
      <div class="hidden md:grid grid-cols-[minmax(0,2fr)_170px_110px_110px_80px] gap-2 px-3 py-2 bg-gray-50 border-b border-gray-100 text-xs text-gray-400"><span>Name</span><span>Role</span><span>Last sign-in</span><span>Joined</span><span>Actions</span></div>
      <ul data-rows>${rows()}</ul>
      <div class="mt-3">${note(canManage() ? 'Send teammates the invite link and the team password. Someone you remove is signed out, but can join again while they know the password, so change it on the agent computer too.' : 'Only an Admin can change roles or remove people.')}</div>`,

    roles: () => { const A = window.kdAccess, edit = canManage();
      return `<p class="text-xs text-gray-500 mb-3">Choose what each role can do on each page. <b>Hidden</b> removes the page for them, <b>View only</b> lets them look but not change anything, and <b>Can edit</b> lets them do everything. Admin can always do everything.</p>
      <ul class="space-y-2">${ROLES.map(([r, about]) => {
        const n = members().filter(m => m.role === r).length, adm = r === 'Admin';
        const lv = A.PAGES.map(([p]) => A.level(r, p)), c = k => lv.filter(x => x === k).length;
        return `<li><details data-r="${esc(r)}" class="border border-gray-200 rounded"${openRoles.has(r) ? ' open' : ''}>
          <summary class="px-4 py-3 cursor-pointer flex items-center justify-between gap-3 flex-wrap"><span class="min-w-0"><span class="block text-sm text-gray-900" style="font-weight: 600;">${r}</span><span class="block text-xs text-gray-500">${about}</span></span>
            <span class="text-xs text-gray-400">${adm ? 'Everything' : `Edit ${c('edit')} · View ${c('view')} · Hidden ${c('none')}`}${me() ? ` · ${n} ${n === 1 ? 'person' : 'people'}` : ''}</span></summary>
          <div class="border-t border-gray-100 px-4 py-3 space-y-2">${A.PAGES.map(([p, label]) => `<label class="flex items-center justify-between gap-3 text-sm text-gray-700"><span>${label}</span>
            ${adm ? '<span class="text-xs text-gray-400">Can edit</span>' : `<select data-access="${esc(r)}|${p}" aria-label="${esc(label)} for ${esc(r)}" class="${inputCls} py-1.5 text-xs"${edit ? '' : ' disabled'}>${A.LEVELS.map(([v, l]) => `<option value="${v}"${A.level(r, p) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`}</label>`).join('')}
            <p class="text-xs text-gray-400">Administration is only for Admin.</p>
            ${!adm && edit && !A.isDefault(r) ? `<button type="button" data-access-reset="${esc(r)}" class="text-xs text-blue-600 hover:underline">Back to the suggested access</button>` : ''}</div></details></li>`; }).join('')}</ul>
      <div class="mt-3">${note(edit ? 'This changes what people see in kae.do. It does not lock the files kept on the agent computer.' : 'Only an Admin can change this.')}</div>`; },

    audit: () => {
      if (!me()) return signIn('the activity log');
      const all = team().audit();
      if (!all) return note('The activity log appears after the agent computer is updated.');
      const since = days === 1 ? new Date().setHours(0, 0, 0, 0) : Date.now() - days * 864e5;
      const list = all.filter(a => a.at >= since && (!kind || a.kind === kind));
      return `<div class="flex flex-col sm:flex-row gap-2 mb-3"><select data-kind aria-label="Show" class="${inputCls}">${[['', 'All actions'], ['team', 'People'], ['change', 'Changes to shared work']].map(([v, l]) => `<option value="${v}"${v === kind ? ' selected' : ''}>${l}</option>`).join('')}</select>
          <select data-days aria-label="Date range" class="${inputCls}">${[[30, 'Last 30 days'], [7, 'Last 7 days'], [1, 'Today']].map(([v, l]) => `<option value="${v}"${v === days ? ' selected' : ''}>${l}</option>`).join('')}</select>
          <span class="sm:ml-auto text-xs text-gray-400 self-center">${list.length} ${list.length === 1 ? 'entry' : 'entries'}</span></div>
        <ul class="divide-y divide-gray-50 border border-gray-200 rounded">${list.map(a => `<li class="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3"><span class="text-sm text-gray-800 sm:w-[140px] truncate">${esc(a.who)}</span><span class="text-xs text-gray-600 flex-1 min-w-0">${esc(a.action)}${a.target ? ` · ${esc(a.target)}` : ''}</span><span class="text-xs text-gray-400">${esc(when(a.at))}</span></li>`).join('') || '<li class="text-xs text-gray-400 px-3 py-6 text-center">Nothing in this period.</li>'}</ul>`;
    },

    keys: () => `${note('An API key is a password that lets your app talk to kae.do.')}<div class="border border-dashed border-gray-200 rounded px-4 py-6 mt-3 text-center"><p class="text-sm text-gray-800" style="font-weight: 600;">No API keys yet</p><p class="text-xs text-gray-400 mt-1">kae.do doesn’t issue keys yet, so there is nothing to rotate or revoke.</p><a href="#/platform-setup" class="inline-block mt-3 text-xs text-blue-600 hover:underline">See Platform Setup</a></div>`,

    sso: () => `${note('SSO (single sign-on) lets people use their work login, such as Okta or Google, instead of a separate password.')}<div class="border border-dashed border-gray-200 rounded px-4 py-6 mt-3 text-center"><p class="text-sm text-gray-800" style="font-weight: 600;">Not set up</p><p class="text-xs text-gray-400 mt-1">SSO isn’t built yet. Your team signs in with email and the team password.</p></div>`,

    spaces: () => {
      let site = ''; try { site = localStorage.getItem('kae.product') || ''; } catch (e) {}
      const n = members().length;
      return `<div class="border border-gray-200 rounded px-4 py-3 flex items-center gap-3 flex-wrap"><span class="w-9 h-9 rounded bg-gray-900 text-white flex items-center justify-center text-sm shrink-0">k</span><span class="min-w-0 flex-1"><span class="block text-sm text-gray-900" style="font-weight: 600;">Your team’s workspace</span><span class="block text-xs text-gray-400 break-all">${esc(site || 'No website added yet')}${me() ? ` · ${n} ${n === 1 ? 'member' : 'members'}` : ''}</span></span><a href="#/settings?tab=org" class="text-xs border border-gray-200 rounded px-3 py-1.5 text-gray-700 hover:bg-gray-50">Manage</a></div>
        <div class="mt-3">${note('There is one workspace for now. Creating more isn’t built yet.')}</div>`;
    },
  };

  const keepOpen = () => { openRoles.clear(); root.querySelectorAll('details[open][data-r]').forEach(x => openRoles.add(x.dataset.r)); };
  function draw() {
    const held = document.activeElement && root.contains(document.activeElement) && document.activeElement.matches('[data-search]');
    root.innerHTML = `<div><h1 class="text-gray-900" style="font-size: 22px; font-weight: 600;">Administration</h1><p class="text-sm text-gray-400 mt-0.5">User management, access control, audit logs</p></div>
      <div class="bg-white border border-gray-200 rounded">
        <div class="flex border-b border-gray-200 overflow-x-auto" role="tablist">${TABS.map(([id, label]) => `<button type="button" role="tab" data-adtab="${id}" aria-selected="${id === tab}" class="px-4 py-3 text-sm border-b-2 whitespace-nowrap ${id === tab ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}" style="font-weight: 500;">${label}</button>`).join('')}</div>
        <div class="p-4" role="tabpanel">${PANELS[tab]()}</div></div>`;
    if (held) { const s = root.querySelector('[data-search]'); s.focus(); s.setSelectionRange(q.length, q.length); }
  }

  const WHY = { admins_only: 'Only an Admin can do that.', last_admin: 'The team needs at least one Admin. Make someone else an Admin first.', needs_update: 'The agent computer needs an update before this works.', not_member: 'That person is no longer on the team.' };
  async function change(body, done) {
    const error = await team().changeMember(body);
    message = error ? WHY[error] || 'That didn’t go through. Check that the agent computer is on.' : done;
    draw();
  }

  root.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.adtab) { tab = d.adtab; message = ''; draw(); root.querySelector(`[data-adtab="${tab}"]`).focus(); }
    else if (d.accessReset) { kdAccess.reset(d.accessReset); keepOpen(); draw(); }
    else if (d.remove) { if (confirm(`Remove ${d.name} from the team?`)) change({ email: d.remove, remove: true }, `${d.name} was removed.`); }
    else if (d.invite !== undefined) {
      const link = location.origin + location.pathname + '#/signup';
      try { await navigator.clipboard.writeText(link); message = 'Invite link copied. Send it with the team password.'; }
      catch (x) { message = 'Copy this link: ' + link; }
      draw();
    }
  });
  root.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.access) { const [r, p] = t.dataset.access.split('|'); kdAccess.setLevel(r, p, t.value); message = ''; keepOpen(); draw(); }
    else if (t.dataset.role) change({ email: t.dataset.role, role: t.value }, 'Role changed.');
    else if (t.matches('[data-filter]')) { roleFilter = t.value; root.querySelector('[data-rows]').innerHTML = rows(); }
    else if (t.matches('[data-kind]')) { kind = t.value; draw(); }
    else if (t.matches('[data-days]')) { days = Number(t.value); draw(); }
  });
  root.addEventListener('input', e => { if (e.target.matches('[data-search]')) { q = e.target.value; root.querySelector('[data-rows]').innerHTML = rows(); } });

  // don't redraw under someone's hands: only when the team data changes and no control here is in use
  window.addEventListener('kd-team', () => { if (!(root.contains(document.activeElement) && document.activeElement.matches('select, input'))) draw(); });
  window.addEventListener('hashchange', () => { if (/^#\/administration/.test(location.hash)) { message = ''; draw(); team() && team().refresh(); } });
  draw();
  if (/^#\/administration/.test(location.hash) && team()) team().refresh();
})();
