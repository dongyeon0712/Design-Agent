/* kae.do — Notification center. Every notification comes from something that really happened in this
   browser: a review arriving, a metrics file added, a connection or the kill switch changing,
   a coach mark saved. Nothing is invented. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = $('#nt-root'); if (!root) return;
  const KEY = 'kae.notifications-v1';
  let items = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(items.slice(0, 60))); } catch (e) {} };
  const TABS = [['all', 'All'], ['unread', 'Unread'], ['approvals', 'Approvals'], ['deployments', 'Deployments'], ['alerts', 'Alerts'], ['expiry', 'Expiry']];
  const ICON = { approvals: 'thumbs-up', deployments: 'rocket', alerts: 'triangle-alert', expiry: 'clock', reviews: 'brain' };
  let tab = 'all';
  const ago = ts => { const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

  // key: the same event is only logged once
  window.kdNotify = (type, title, text, href, action, key) => {
    if (key && items.some(n => n.key === key)) return;
    items.unshift({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), key, type, title, text, href, action, at: Date.now(), read: false });
    items = items.slice(0, 60); save(); draw();
  };
  window.kdReviewAdopted = a => {
    const issues = [...new Set((a.interventions || []).map(c => c.issueId || c.id))];
    const stamp = `${a.site}|${a.analyzedOn}|${(a.interventions || []).length}`;
    const critical = (a.interventions || []).filter((c, i, l) => c.severity === 'Critical' && l.findIndex(o => (o.issueId || o.id) === (c.issueId || c.id)) === i);
    kdNotify('reviews', 'AI review ready', `${a.site}: ${issues.length} problem${issues.length === 1 ? '' : 's'} and ${a.interventions.length} suggestion${a.interventions.length === 1 ? '' : 's'}.`, '#/', 'View opportunities', 'review|' + stamp);
    critical.slice(0, 3).forEach(c => kdNotify('alerts', 'Critical problem found', c.issue || c.name, '#/', 'View on Dashboard', `critical|${stamp}|${c.issueId || c.id}`));
  };

  function badge() {
    const n = items.filter(i => !i.read).length;
    $$('[data-nt-badge]').forEach(b => { b.textContent = n; b.classList.toggle('hidden', !n); });
    $$('[data-nt-dot]').forEach(d => d.classList.toggle('hidden', !n));
  }
  function draw() {
    const unread = items.filter(i => !i.read).length;
    const shown = items.filter(i => tab === 'all' ? true : tab === 'unread' ? !i.read : i.type === tab);
    const empty = { approvals: 'No approval requests yet. They appear when someone asks you to approve a coach mark.', deployments: 'No deployments yet. No coach mark has been published to your site.', expiry: 'Nothing is about to expire.', alerts: 'No alerts.', unread: 'You’re all caught up.' }[tab] || 'Nothing yet. Reviews, alerts and changes to your setup show up here.';
    root.innerHTML = `<div class="flex items-start justify-between gap-3 flex-wrap">
        <div><h1 class="text-gray-900 flex items-center gap-2" style="font-size: 22px; font-weight: 600;">Notifications${unread ? `<span class="text-xs bg-blue-600 text-white rounded-full px-2 py-0.5">${unread} new</span>` : ''}</h1><p class="text-sm text-gray-400 mt-0.5">Approvals, deployments, alerts and reminders</p></div>
        <button type="button" data-readall ${unread ? '' : 'disabled'} class="text-xs border border-gray-200 bg-white rounded px-3 py-1.5 text-gray-700 hover:bg-gray-50 disabled:opacity-40">Mark all read</button></div>
      <div class="bg-white border border-gray-200 rounded p-1 flex gap-1 overflow-x-auto" role="tablist">${TABS.map(([id, label]) => `<button type="button" role="tab" data-nttab="${id}" aria-selected="${id === tab}" class="text-sm rounded px-3 py-1.5 whitespace-nowrap ${id === tab ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:bg-gray-50'}">${label}${id === 'unread' && unread ? ` <span class="text-xs bg-blue-600 text-white rounded-full px-1.5">${unread}</span>` : ''}</button>`).join('')}</div>
      <div class="space-y-3">${shown.map(n => `<div class="bg-white border ${n.read ? 'border-gray-200' : 'border-blue-200'} rounded p-4 flex gap-3">
          <span class="w-8 h-8 rounded-full ${n.read ? 'bg-gray-100 text-gray-500' : 'bg-blue-50 text-blue-600'} flex items-center justify-center shrink-0"><i data-lucide="${ICON[n.type] || 'bell'}" width="15" height="15"></i></span>
          <div class="min-w-0 flex-1"><div class="flex items-start justify-between gap-2"><p class="text-sm text-gray-900" style="font-weight: 600;">${esc(n.title)}</p><span class="text-xs text-gray-400 whitespace-nowrap">${ago(n.at)}${n.read ? '' : ' <span class="inline-block w-1.5 h-1.5 rounded-full bg-blue-600 align-middle"></span><span class="sr-only">Unread</span>'}</span></div>
            <p class="text-xs text-gray-500 mt-0.5">${esc(n.text)}</p>
            <div class="flex gap-2 mt-2">${n.href && /^#\//.test(n.href) ? `<a href="${esc(n.href)}" data-open="${n.id}" class="text-xs bg-blue-600 text-white rounded px-3 py-1.5 hover:bg-blue-700">${esc(n.action || 'View')}</a>` : ''}<button type="button" data-dismiss="${n.id}" class="text-xs border border-gray-200 rounded px-3 py-1.5 text-gray-600 hover:bg-gray-50">Dismiss</button></div></div></div>`).join('')
        || `<div class="bg-white border border-gray-200 rounded px-6 py-10 text-center"><i data-lucide="bell" width="18" height="18" class="text-gray-300 mx-auto mb-2"></i><p class="text-sm text-gray-400">${empty}</p></div>`}</div>`;
    window.lucide && lucide.createIcons();
    badge();
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button, a'); if (!b) return;
    const d = b.dataset;
    if (d.nttab) { tab = d.nttab; draw(); $(`[data-nttab="${tab}"]`, root)?.focus(); }
    else if (d.readall !== undefined) { items.forEach(i => i.read = true); save(); draw(); }
    else if (d.dismiss) { items = items.filter(i => i.id !== d.dismiss); save(); draw(); }
    else if (d.open) { const n = items.find(i => i.id === d.open); if (n) { n.read = true; save(); draw(); } }
  });
  window.addEventListener('hashchange', () => { if (/^#\/notifications/.test(location.hash)) draw(); });
  draw();
})();
