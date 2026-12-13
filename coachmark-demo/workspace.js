/* Workspace: where suggestions saved from Coach Mark Studio live. Stored in this browser only (localStorage). */
(function () {
  'use strict';
  const KEY = 'kae.workspace-v1', MAX = 30;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const save = list => { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; } };
  const fmt = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const studioLink = (site, id) => `#/studio?site=${encodeURIComponent(site)}&cm=${encodeURIComponent(id)}`;
  let activeSite = null, tab = 'files';

  /* called by agent-demo.js when the user presses Save to Workspace */
  window.kdWorkspaceSave = function (item) {
    const list = load().filter(x => !(x.site === item.site && x.cmId === item.cmId));
    list.unshift({ ...item, savedAt: Date.now() });
    // keep the newest only, and drop the heavy Figma design from older ones if space runs out
    let out = list.slice(0, MAX);
    if (!save(out)) { out = out.map((x, i) => i ? { ...x, svg: '' } : x); save(out); }
    activeSite = item.site; tab = 'files';
    window.kdNotify && kdNotify('alerts', 'Saved to Workspace', `${item.name} (${item.site})`, '#/workspace', 'View Workspace');
    return out.length;
  };

  function render() {
    const root = $('#ws-root'); if (!root) return;
    const list = load();
    if (!list.length) {
      root.innerHTML = `<div class="p-4 sm:p-6"><div class="bg-white border border-gray-200 rounded px-6 py-10 text-center">
        <div class="w-10 h-10 mx-auto rounded-full bg-gray-50 border border-gray-200 flex items-center justify-center mb-3"><i data-lucide="folder-open" width="18" height="18" class="text-gray-400"></i></div>
        <p class="text-sm text-gray-800" style="font-weight: 600;">Nothing in your Workspace yet</p>
        <p class="text-xs text-gray-400 mt-1 max-w-[380px] mx-auto">Open a suggestion in Coach Mark Studio and press Save to Workspace. Saved suggestions are grouped here by product.</p>
        <a href="#/studio" class="inline-flex items-center gap-1.5 mt-4 text-sm bg-gray-900 text-white rounded px-4 py-2 hover:bg-gray-800">Go to Coach Mark Studio</a>
      </div></div>`;
      window.lucide && lucide.createIcons(); return;
    }
    const sites = [...new Set(list.map(x => x.site))];
    if (!sites.includes(activeSite)) activeSite = sites[0];
    const items = list.filter(x => x.site === activeSite);
    const last = Math.max(...items.map(x => x.savedAt));
    const tabs = [['files', 'Files'], ['comments', 'Comments'], ['history', 'History'], ['approvals', 'Approvals'], ['activity', 'Activity']];
    const empty = t => `<p class="text-sm text-gray-400 py-8 text-center">${t}</p>`;
    let body = '';
    if (tab === 'files') {
      body = `<div class="flex items-center justify-between mb-3"><p class="text-xs text-gray-400 uppercase tracking-wide">Suggestions in this campaign</p><a href="#/studio" class="text-xs text-blue-600 hover:underline">+ Add from Studio</a></div>` +
        items.map((x, i) => `<div class="bg-white border border-gray-200 rounded p-3 mb-2 flex flex-wrap items-center gap-3">
          <span class="w-9 h-9 rounded bg-gray-100 text-gray-500 text-xs flex items-center justify-center flex-shrink-0" style="font-weight: 600;">${esc(String(x.cmId).replace(/^CM-/, ''))}</span>
          <div class="flex-1 min-w-[160px]"><p class="text-sm text-gray-800" style="font-weight: 500;">${esc(x.cmId)} — ${esc(x.name)}</p>
            <p class="text-xs text-gray-400">${esc(x.severity)} · ${esc(x.type)} · ${esc(x.page)} · Saved ${esc(fmt(x.savedAt))}</p></div>
          <a href="${studioLink(x.site, x.cmId)}" class="text-xs border border-gray-200 rounded px-2.5 py-1.5 text-gray-600 hover:bg-gray-50">Edit in Studio</a>
          ${x.svg ? `<button data-ws-figma="${i}" class="text-xs border border-gray-200 rounded px-2.5 py-1.5 text-gray-600 hover:bg-gray-50">Copy to Figma</button>` : ''}
          <button data-ws-del="${esc(x.cmId)}" aria-label="Remove from Workspace" class="text-gray-400 hover:text-red-600 p-1"><i data-lucide="trash-2" width="14" height="14"></i></button>
        </div>`).join('');
    } else if (tab === 'history') {
      body = items.slice().sort((a, b) => b.savedAt - a.savedAt).map(x => `<div class="flex gap-3 py-2 border-b border-gray-100 text-sm"><span class="text-xs text-gray-400 w-28 flex-shrink-0">${esc(fmt(x.savedAt))}</span><span class="text-gray-700">Saved ${esc(x.cmId)} — ${esc(x.name)} from Coach Mark Studio</span></div>`).join('');
    } else body = empty({ comments: 'No comments yet.', approvals: 'Nothing waiting for approval.', activity: 'No activity yet.' }[tab]);

    root.innerHTML = `<div class="flex flex-col md:flex-row md:h-full">
      <div class="md:w-[240px] flex-shrink-0 bg-white border-b md:border-b-0 md:border-r border-gray-200 md:overflow-y-auto">
        <div class="px-4 py-3 border-b border-gray-200"><p class="text-xs text-gray-400 uppercase tracking-wide">Campaigns</p></div>
        <div class="p-2 flex md:block gap-2 overflow-x-auto">${sites.map(s => { const n = list.filter(x => x.site === s).length;
          return `<button data-ws-site="${esc(s)}" class="w-full min-w-[190px] text-left rounded px-3 py-2 mb-1 border ${s === activeSite ? 'bg-blue-50 border-blue-100' : 'border-transparent hover:bg-gray-50'}">
            <p class="text-sm ${s === activeSite ? 'text-blue-600' : 'text-gray-700'}" style="font-weight: 500;">${esc(s)}</p>
            <p class="text-xs text-gray-400 mt-0.5"><span class="rounded px-1.5 py-0.5 bg-gray-100 text-gray-500">Draft</span> · ${n} suggestion${n === 1 ? '' : 's'}</p></button>`; }).join('')}</div>
      </div>
      <div class="flex-1 min-w-0 md:overflow-y-auto p-4 sm:p-6">
        <p class="text-xs text-gray-400">Workspace › ${esc(activeSite)}</p>
        <div class="flex flex-wrap items-center gap-3 mt-1">
          <h1 class="text-gray-900">${esc(activeSite)} · AI suggestions</h1>
          <span class="text-xs rounded px-2 py-0.5 bg-gray-100 text-gray-600">Draft</span>
          <span class="text-xs text-gray-400">Last saved ${esc(fmt(last))}</span>
        </div>
        <div class="flex gap-5 border-b border-gray-200 mt-4 mb-4 overflow-x-auto">${tabs.map(([k, l]) => `<button data-ws-tab="${k}" class="pb-2 text-sm whitespace-nowrap ${k === tab ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-800'}">${l}</button>`).join('')}</div>
        ${body}
      </div></div>`;
    window.lucide && lucide.createIcons();
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-ws-site],[data-ws-tab],[data-ws-del],[data-ws-figma]'); if (!t || !$('#ws-root')?.contains(t)) return;
    if (t.dataset.wsSite) { activeSite = t.dataset.wsSite; tab = 'files'; }
    else if (t.dataset.wsTab) tab = t.dataset.wsTab;
    else if (t.dataset.wsDel) save(load().filter(x => !(x.site === activeSite && x.cmId === t.dataset.wsDel)));
    else if (t.dataset.wsFigma) {
      const x = load().filter(y => y.site === activeSite)[+t.dataset.wsFigma];
      if (x && x.svg) navigator.clipboard.writeText(x.svg).then(() => { t.textContent = 'Copied. Paste in Figma'; }, () => {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([x.svg], { type: 'image/svg+xml' })); a.download = `${x.cmId}.svg`; a.click(); t.textContent = 'Downloaded'; });
      return;
    }
    render();
  });
  const onRoute = () => { if (/^#\/?workspace/.test(location.hash)) render(); };
  window.addEventListener('hashchange', onRoute);
  window.addEventListener('load', onRoute);
})();
