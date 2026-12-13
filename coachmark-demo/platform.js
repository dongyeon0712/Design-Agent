/* kae.do — Platform Setup: integrations, keys, SDK, webhooks, environments, permissions, organization.
   Demo screen: connections are remembered in this browser. No outside service is contacted, and no real keys exist. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = $('#ps-root'); if (!root) return;
  const KEY = 'kae.platform-v1';
  const INTEGRATIONS = [
    { id: 'ga4', name: 'Google Analytics 4', about: 'Visitors, funnels and devices', on: true },
    { id: 'hotjar', name: 'Hotjar', about: 'Session recordings. Hotjar can’t be connected: record the visits you want reviewed and upload the videos.', upload: true },
    { id: 'amplitude', name: 'Amplitude', about: 'Product events' },
    { id: 'segment', name: 'Segment', about: 'Customer data' },
    { id: 'mixpanel', name: 'Mixpanel', about: 'Product events' },
    { id: 'sdk', name: 'Custom SDK', about: 'Your own events. An SDK is a small piece of code added to your app.' },
  ];
  const state = (() => { try { return { connected: {}, org: {}, webhooks: [], custom: [], ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { connected: {}, org: {}, webhooks: [], custom: [] }; } })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
  const all = () => [...INTEGRATIONS, ...state.custom];
  const isOn = id => { const i = all().find(x => x.id === id) || {}; return !i.upload && (state.connected[id] ?? !!i.on); }; // upload-only tools are never connected
  window.kdPlatform = { connected: isOn, name: id => (all().find(i => i.id === id) || {}).name || id, list: () => all().map(i => ({ ...i, on: isOn(i.id) })) };

  const TABS = [['integrations', 'Integrations'], ['keys', 'API Keys'], ['sdk', 'SDK Setup'], ['webhooks', 'Webhooks'], ['envs', 'Environments'], ['perms', 'Permissions'], ['org', 'Organization']];
  let tab = 'integrations';
  const ic = (n, s = 14, c = '') => `<i data-lucide="${n}" width="${s}" height="${s}" class="${c} shrink-0"></i>`;
  const inputCls = 'w-full min-w-0 border border-gray-200 rounded px-3 py-2 text-sm text-gray-800 bg-white outline-none focus:border-blue-400';
  const btn = (attrs, label, kind = 'plain', off = false) => `<button type="button" ${attrs}${off ? ' disabled' : ''} class="text-xs rounded px-3 py-1.5 border ${off ? 'border-gray-100 text-gray-300 cursor-not-allowed' : kind === 'blue' ? 'border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}">${label}</button>`;
  const demo = text => `<p class="text-xs text-gray-500 flex items-start gap-1.5">${ic('info', 13, 'mt-0.5 text-gray-400')}<span>${text}</span></p>`;

  const PANELS = {
    integrations: () => `<div class="space-y-3">${all().map(i => { const on = isOn(i.id); if (i.upload) return `
      <div class="border border-gray-200 rounded px-4 py-3 flex items-center gap-3 flex-wrap">
        <span class="w-2 h-2 rounded-full bg-gray-200" aria-hidden="true"></span>
        <div class="min-w-0 flex-1" style="min-width: 160px;"><p class="text-sm text-gray-900" style="font-weight: 600;">${esc(i.name)}</p><p class="text-xs text-gray-400">${esc(i.about)}</p></div>
        <a href="#/knowledge-base?tab=product" class="text-xs rounded px-3 py-1.5 border border-gray-200 text-gray-700 hover:bg-gray-50">Upload recordings</a>
      </div>`; return `
      <div class="border border-gray-200 rounded px-4 py-3 flex items-center gap-3 flex-wrap">
        <span class="w-2 h-2 rounded-full ${on ? 'bg-blue-600' : 'bg-gray-200'}" aria-hidden="true"></span>
        <div class="min-w-0 flex-1" style="min-width: 160px;"><p class="text-sm text-gray-900" style="font-weight: 600;">${esc(i.name)}</p><p class="text-xs text-gray-400">${esc(i.about)}</p></div>
        <span class="text-xs inline-flex items-center gap-1 ${on ? 'text-blue-600' : 'text-gray-400'}">${on ? ic('circle-check', 12) + 'Connected' : 'Not connected'}</span>
        <div class="flex gap-2">${btn(`data-connect="${i.id}" aria-label="Connect ${esc(i.name)}"`, 'Connect', 'blue', on)}${btn(`data-disconnect="${i.id}" aria-label="Disconnect ${esc(i.name)}"`, 'Disconnect', 'plain', !on)}</div>
      </div>`; }).join('')}
      <form data-custom class="border border-dashed border-gray-200 rounded px-4 py-3 flex items-center gap-2 flex-wrap"><input name="name" required maxlength="40" placeholder="Name of another tool" aria-label="Name of another tool" class="${inputCls}" style="max-width: 260px;"><button class="text-xs border border-gray-200 rounded px-3 py-2 text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5">${ic('plus', 12)}Add custom integration</button></form>
      ${demo('Demo: connections are remembered in this browser. Live syncing with these tools isn’t built yet, so Analytics shows the files you export from them.')}</div>`,

    keys: () => `<div class="space-y-3"><p class="text-sm text-gray-600">An API key is a password that lets your app talk to kae.do.</p>
      <div class="overflow-x-auto"><table class="w-full" style="min-width: 420px;"><thead><tr class="border-b border-gray-100 bg-gray-50">${['Name', 'Environment', 'Key'].map(h => `<th class="text-left text-xs text-gray-400 px-3 py-2">${h}</th>`).join('')}</tr></thead>
      <tbody>${['Production', 'Staging', 'Development'].map(e => `<tr class="border-b border-gray-50"><td class="px-3 py-2.5 text-sm text-gray-800">${e} key</td><td class="px-3 py-2.5 text-xs text-gray-600">${e}</td><td class="px-3 py-2.5 text-xs text-gray-400">Not created</td></tr>`).join('')}</tbody></table></div>
      ${demo('Keys are not issued in the demo.')}</div>`,

    sdk: () => `<div class="space-y-3"><p class="text-sm text-gray-600">An SDK is a small piece of code your developer adds so coach marks can show in your app.</p>
      ${[['1. Install', 'npm install @kae-do/sdk'], ['2. Start it when your app opens', "import { kaedo } from '@kae-do/sdk';\nkaedo.init({ apiKey: 'YOUR_KEY', env: 'production' });"]].map(([t, c]) => `<div><p class="text-xs text-gray-500 mb-1" style="font-weight: 600;">${t}</p><pre class="bg-gray-900 text-gray-100 text-xs rounded p-3 overflow-x-auto">${esc(c)}</pre></div>`).join('')}
      ${demo('Example only: the package is not published yet.')}</div>`,

    webhooks: () => `<div class="space-y-3"><p class="text-sm text-gray-600">A webhook is a web address that gets a message when something happens, such as a coach mark being switched off.</p>
      ${state.webhooks.map((u, i) => `<div class="border border-gray-200 rounded px-3 py-2 flex items-center justify-between gap-2"><span class="text-xs text-gray-700 truncate">${esc(u)}</span>${btn(`data-unhook="${i}" aria-label="Remove webhook ${esc(u)}"`, 'Remove')}</div>`).join('') || '<p class="text-xs text-gray-400">No webhooks yet.</p>'}
      <form data-hook class="flex gap-2 flex-wrap"><input name="url" type="url" required placeholder="https://..." aria-label="Webhook address" class="${inputCls}" style="max-width: 360px;"><button class="text-xs bg-blue-600 text-white rounded px-3 py-2 hover:bg-blue-700">Add webhook</button></form>
      ${demo('Saved in this browser. Nothing is sent to the address in the demo.')}</div>`,

    envs: () => `<div class="grid grid-cols-1 md:grid-cols-3 gap-3">${[['Production', 'What your customers see'], ['Staging', 'A rehearsal copy of your product'], ['Development', 'Your developers’ own computers']].map(([n, a]) => `<div class="border border-gray-200 rounded p-4"><p class="text-sm text-gray-900" style="font-weight: 600;">${n}</p><p class="text-xs text-gray-500 mt-1">${a}</p><p class="text-xs text-gray-400 mt-3">0 live coach marks</p></div>`).join('')}</div>`,

    perms: () => { const roles = ['Admin', 'PM', 'Designer', 'Writer', 'Developer']; const rows = [['Create coach marks', [1, 1, 1, 0, 0]], ['Edit coach marks', [1, 1, 1, 1, 0]], ['Delete coach marks', [1, 1, 0, 0, 0]], ['Publish to customers', [1, 1, 0, 0, 1]], ['Use the kill switch', [1, 1, 0, 0, 1]], ['View analytics', [1, 1, 1, 1, 1]], ['Edit the Knowledge Base', [1, 1, 1, 1, 0]], ['Change platform setup', [1, 0, 0, 0, 1]]];
      return `<div class="overflow-x-auto"><table class="w-full" style="min-width: 560px;"><thead><tr class="border-b border-gray-100 bg-gray-50"><th class="text-left text-xs text-gray-400 px-3 py-2">What</th>${roles.map(r => `<th class="text-center text-xs text-gray-400 px-3 py-2">${r}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(([n, v]) => `<tr class="border-b border-gray-50"><td class="px-3 py-2 text-sm text-gray-800">${n}</td>${v.map((x, i) => `<td class="px-3 py-2 text-center">${x ? `<span class="inline-flex text-blue-600" title="${roles[i]}: yes">${ic('check', 14)}<span class="sr-only">Yes</span></span>` : '<span class="text-gray-300">—<span class="sr-only">No</span></span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; },

    org: () => `<form data-org class="space-y-3" style="max-width: 460px;">${[['name', 'Organization name'], ['domain', 'Main website'], ['region', 'Where AI data is processed'], ['sso', 'Single sign-on provider (one login for work tools)']].map(([k, l]) => `<label class="block"><span class="text-xs text-gray-400 block mb-1">${l}</span><input name="${k}" value="${esc(state.org[k] || '')}" class="${inputCls}"></label>`).join('')}
      <div class="flex items-center gap-3"><button class="text-sm bg-gray-900 text-white rounded px-4 py-2 hover:bg-gray-800">Save</button><span data-org-msg class="text-xs text-gray-500" role="status"></span></div></form>`,
  };

  function draw(focus) {
    root.innerHTML = `<div><h1 class="text-gray-900" style="font-size: 22px; font-weight: 600;">Platform Setup</h1><p class="text-sm text-gray-400 mt-0.5">Connect your tools and set up your workspace</p></div>
      <div class="bg-white border border-gray-200 rounded">
        <div class="flex border-b border-gray-200 overflow-x-auto" role="tablist">${TABS.map(([id, label]) => `<button type="button" role="tab" data-pstab="${id}" aria-selected="${id === tab}" class="px-4 py-3 text-sm border-b-2 whitespace-nowrap ${id === tab ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}">${label}</button>`).join('')}</div>
        <div class="p-4" role="tabpanel">${PANELS[tab]()}</div></div>`;
    window.lucide && lucide.createIcons();
    if (focus) $(focus, root)?.focus({ preventScroll: true });
  }
  function set(id, on) {
    state.connected[id] = on; save(); draw(`[data-${on ? 'disconnect' : 'connect'}="${CSS.escape(id)}"]`);
    window.dispatchEvent(new Event('kd-platform'));
    const name = window.kdPlatform.name(id);
    window.kdNotify && kdNotify('alerts', `${name} ${on ? 'connected' : 'disconnected'}`, on ? 'Its data shows in Analytics.' : 'Analytics no longer shows its data.', '#/platform-setup', 'View integrations');
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.pstab) { tab = d.pstab; draw(`[data-pstab="${tab}"]`); }
    else if (d.connect) set(d.connect, true);
    else if (d.disconnect) { if (confirm(`Disconnect ${window.kdPlatform.name(d.disconnect)}?`)) set(d.disconnect, false); }
    else if (d.unhook !== undefined) { state.webhooks.splice(+d.unhook, 1); save(); draw(); }
  });
  root.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target, v = Object.fromEntries(new FormData(f));
    if (f.matches('[data-custom]')) { const name = String(v.name || '').trim(); if (!name) return; state.custom.push({ id: 'c' + Date.now(), name, about: 'Added by you' }); save(); draw(); }
    else if (f.matches('[data-hook]')) { state.webhooks.push(String(v.url)); save(); draw(); }
    else if (f.matches('[data-org]')) { state.org = v; save(); $('[data-org-msg]', root).textContent = 'Saved.'; }
  });
  draw();
})();
