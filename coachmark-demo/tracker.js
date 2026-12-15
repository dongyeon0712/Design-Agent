/* kae.do — Impact tracker (Dashboard): follow each suggestion from idea to live, and compare your own numbers
   from before and after it went live against what you expected.
   Rules: only numbers from the metrics files you uploaded are used. Nothing is estimated. Sample data is never used.
   The status is set by your team (kae.do can't see your product's code). Statuses are shared through team sync. */
(() => {
  'use strict';
  const KEY = 'kae.tracker-v1', MIN_DAYS = 7, MAX_DAYS = 28;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { if (v == null) return null; const t = String(v).replace(/[$,%s\s]/g, ''); return t === '' || isNaN(+t) ? null : +t; };
  const fmt = (n, d = 1) => n == null ? '—' : n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d });
  const pretty = s => String(s).replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const when = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const day = s => { const t = new Date(s + 'T00:00:00'); return isNaN(t) ? s : t.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };

  const STATUS = [
    ['todo', 'Not started'], ['design', 'In design'], ['build', 'In development'], ['live', 'Live'], ['stopped', 'Stopped'],
  ];
  const label = s => (STATUS.find(x => x[0] === s) || STATUS[0])[1];
  // Totals the team chose to keep out of the numbers shown in kae.do
  const LEFT_OUT = /^(sessions|engaged_sessions|purchases?|transactions?|revenue|total_revenue)$/;

  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } };
  const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} };
  const open = new Set();
  const jget = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
  // which suggestions were sent to Studio, and which were saved to the Workspace
  const sentToStudio = site => (jget('kae.generated-v1')[site] || []);
  const inWorkspace = site => { try { return (JSON.parse(localStorage.getItem('kae.workspace-v1')) || []).filter(x => x.site === site).map(x => x.cmId); } catch (e) { return []; } };

  /* ---------- Your numbers ---------- */
  const isoDate = v => { const t = String(v || '').trim(); return /^\d{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}` : /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; };
  const files = () => (typeof window.kdMetricData === 'function' ? window.kdMetricData() : []).filter(f => f.headers.includes('date'));
  // every number column in a file that has dates
  function choices() {
    return files().flatMap(f => f.headers.filter(h => h !== 'date' && !LEFT_OUT.test(h)).filter(h => {
      const v = f.rows.map(r => num(r[h])).filter(x => x != null); return v.length >= Math.max(2, f.rows.length * 0.6);
    }).map(h => ({ id: `${f.name}::${h}`, text: `${pretty(h)} (${f.name})` })));
  }
  function series(id) {
    const [name, col] = String(id || '').split('::');
    const f = files().find(x => x.name === name); if (!f || !f.headers.includes(col)) return null;
    const rows = f.rows.map(r => ({ d: isoDate(r.date), v: num(r[col]) })).filter(r => r.d && r.v != null).sort((a, b) => a.d < b.d ? -1 : 1);
    return rows.length ? { name, col, rows } : null;
  }
  const mean = a => a.reduce((s, x) => s + x.v, 0) / a.length;

  // Before and after, using the same number of days on each side of the day it went live
  function compare(it) {
    const h = it.hyp || {};
    if (it.status !== 'live' || !it.liveOn) return { state: 'wait', why: it.status === 'live' ? 'Add the date it went live.' : 'Results show once it is Live.' };
    if (!h.metric) return { state: 'wait', why: 'Choose which number you expect to move.' };
    const s = series(h.metric); if (!s) return { state: 'wait', why: 'That metrics file is no longer added. Choose a number again.' };
    const before = s.rows.filter(r => r.d < it.liveOn), after = s.rows.filter(r => r.d >= it.liveOn);
    const n = Math.min(before.length, after.length, MAX_DAYS);
    if (n < MIN_DAYS) return { state: 'early', s, before: before.length, after: after.length };
    const b = before.slice(-n), a = after.slice(0, n), mb = mean(b), ma = mean(a);
    const change = mb ? (ma - mb) / Math.abs(mb) * 100 : null;
    let verdict = '';
    const target = num(h.target);
    if (change != null && target != null) {
      const gain = h.dir === 'down' ? -change : change;
      verdict = gain >= target ? 'met' : gain > 0 ? 'short' : 'wrong';
    }
    return { state: 'done', s, n, b, a, mb, ma, change, verdict, target };
  }

  function spark(r, it) {
    const rows = r.s.rows.slice(-120); if (rows.length < 2) return '';
    const W = 300, H = 56, p = 3, vs = rows.map(x => x.v), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
    const x = i => p + i / (rows.length - 1) * (W - 2 * p), y = v => H - p - (v - lo) / span * (H - 2 * p);
    const at = rows.findIndex(q => q.d >= it.liveOn);
    const line = rows.map((q, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(q.v).toFixed(1)}`).join('');
    const mark = at > 0 ? `<line x1="${x(at)}" x2="${x(at)}" y1="2" y2="${H - 2}" stroke="#2563eb" stroke-width="1.5" stroke-dasharray="3 3"/>` : '';
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none" role="img" aria-label="${esc(pretty(r.s.col))} over time, with a dashed line on ${esc(day(it.liveOn))}, the day it went live">
      <path d="${line}" fill="none" stroke="#6b7280" stroke-width="1.5" vector-effect="non-scaling-stroke"/>${mark}</svg>`;
  }

  /* ---------- The coach mark suggestions under one problem ---------- */
  function suggestions(o, it) {
    const sols = o.solutions || []; if (!sols.length) return '';
    const sent = sentToStudio(o.site), saved = inWorkspace(o.site), name = 'ship-' + o.key;
    const tag = t => `<span class="text-xs text-gray-500 bg-gray-50 border border-gray-100 rounded-full px-2 py-0.5">${t}</span>`;
    return `<fieldset><legend class="text-xs text-gray-800 mb-1" style="font-weight: 600;">Suggestions for this problem</legend>
      <p class="text-xs text-gray-400 mb-2">${sols.length > 1 ? 'Mark the one your team shipped.' : 'Mark it when your team ships it.'} Its “how it influences behavior” line is the hypothesis you are testing.</p>
      <div class="space-y-2">${sols.map(s => `<label class="flex items-start gap-2.5 border ${it.shipped === s.id ? 'border-blue-200 bg-blue-50' : 'border-gray-200'} rounded p-2.5 cursor-pointer">
        <input type="radio" name="${esc(name)}" data-f="shipped" value="${esc(s.id)}"${it.shipped === s.id ? ' checked' : ''} class="mt-1 shrink-0">
        <span class="min-w-0 text-xs text-gray-700 leading-snug"><span class="block text-sm text-gray-900" style="font-weight: 500;">${esc(s.name)}</span>
          ${s.page ? `<span class="block text-gray-500 mt-0.5">Shows on: ${esc(s.page)}</span>` : ''}
          ${s.how ? `<span class="block mt-1"><span class="text-gray-400">How it influences behavior: </span>${esc(s.how)}</span>` : ''}
          <span class="flex gap-1.5 flex-wrap mt-1.5">${sent.includes(s.id) ? tag('Sent to Studio') : ''}${saved.includes(s.id) ? tag('Saved to Workspace') : ''}${it.shipped === s.id ? '<span class="text-xs text-blue-600 bg-white border border-blue-100 rounded-full px-2 py-0.5">Shipped</span>' : ''}</span></span></label>`).join('')}
        ${it.shipped ? `<button type="button" data-clear-ship class="text-xs text-blue-600 hover:underline py-1">Clear the shipped choice</button>` : ''}</div></fieldset>`;
  }

  /* ---------- One suggestion ---------- */
  function row(o, it) {
    const k = o.site + '|' + o.key, h = it.hyp || {}, ch = choices(), r = compare(it);
    const last = (it.log || []).at(-1);
    const result = r.state === 'done' ? `<div class="space-y-2">
        <div class="flex items-end gap-4 flex-wrap">
          <div><p class="text-xs text-gray-400">Before (${r.n} days)</p><p class="text-gray-900 tabular-nums" style="font-weight: 700; font-size: 18px;">${fmt(r.mb)}</p></div>
          <div><p class="text-xs text-gray-400">After (${r.n} days)</p><p class="text-gray-900 tabular-nums" style="font-weight: 700; font-size: 18px;">${fmt(r.ma)}</p></div>
          <div><p class="text-xs text-gray-400">Change</p><p class="tabular-nums ${r.change == null ? 'text-gray-400' : 'text-gray-900'}" style="font-weight: 700; font-size: 18px;">${r.change == null ? '—' : (r.change > 0 ? '+' : '') + fmt(r.change) + '%'}</p></div>
          ${r.verdict ? `<span class="text-xs rounded-full px-2.5 py-1 border ${r.verdict === 'met' ? 'text-blue-600 bg-blue-50 border-blue-100' : 'text-gray-600 bg-gray-50 border-gray-200'}">${r.verdict === 'met' ? 'Target reached' : r.verdict === 'short' ? 'Moving the right way, below target' : 'Moved the wrong way'}</span>` : '<span class="text-xs text-gray-400">Set a target to compare</span>'}
        </div>
        ${spark(r, it)}
        <p class="text-xs text-gray-400">Average of ${r.n} days before ${esc(day(it.liveOn))} compared with ${r.n} days from then, from ${esc(r.s.name)}. Other things can move this number too, so this doesn’t prove the coach mark caused the change.</p></div>`
      : r.state === 'early' ? `<p class="text-xs text-gray-500">Too early to compare: ${MIN_DAYS} days of data are needed on each side of the day it went live. Your file has ${r.before} before and ${r.after} after. Add a newer export to keep going.</p>`
      : `<p class="text-xs text-gray-400">${esc(r.why)}</p>`;
    return `<details data-t="${esc(k)}" class="border border-gray-200 rounded"${open.has(k) ? ' open' : ''}>
      <summary class="flex items-start gap-3 p-3 sm:p-4 cursor-pointer list-none">
        <div class="min-w-0 flex-1"><p class="text-sm text-gray-900" style="font-weight: 600;">${esc(o.title)}</p>
          <p class="text-xs text-gray-400 mt-0.5">${o.kpi ? esc(o.kpi.split(/[(;:]/)[0].trim()) : 'No business goal tied yet'}${o.expected ? ' · AI estimate: ' + esc(o.expected) : ''}</p>
          ${(() => { const s = (o.solutions || []).find(x => x.id === it.shipped); return s ? `<p class="text-xs text-gray-600 mt-0.5">Shipped: ${esc(s.name)}</p>` : ''; })()}${last ? `<p class="text-xs text-gray-400 mt-0.5">Status set ${esc(when(last.at))}${last.by ? ' · ' + esc(last.by) : ''}</p>` : ''}</div>
        <span class="shrink-0 text-xs rounded-full px-2.5 py-1 border ${it.status === 'live' ? 'text-blue-600 bg-blue-50 border-blue-100' : 'text-gray-600 bg-gray-50 border-gray-200'}">${esc(label(it.status))}</span>
      </summary>
      <div class="px-3 sm:px-4 pb-4 space-y-4 border-t border-gray-100 pt-3">
        ${suggestions(o, it)}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label class="block text-xs text-gray-500">Status<select data-f="status" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800">${STATUS.map(([v, l]) => `<option value="${v}"${v === it.status ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          ${it.status === 'live' ? `<label class="block text-xs text-gray-500">Went live on<input type="date" data-f="liveOn" value="${esc(it.liveOn || '')}" max="${today()}" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800"></label>` : ''}
        </div>
        <div>
          <p class="text-xs text-gray-800 mb-2" style="font-weight: 600;">What you expect</p>
          ${ch.length ? `<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label class="block text-xs text-gray-500 sm:col-span-3">Number that should move<select data-f="metric" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800"><option value="">Choose a number</option>${ch.map(c => `<option value="${esc(c.id)}"${c.id === h.metric ? ' selected' : ''}>${esc(c.text)}</option>`).join('')}</select></label>
            <label class="block text-xs text-gray-500">It should<select data-f="dir" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800"><option value="up"${h.dir !== 'down' ? ' selected' : ''}>Go up</option><option value="down"${h.dir === 'down' ? ' selected' : ''}>Go down</option></select></label>
            <label class="block text-xs text-gray-500">By at least (%)<input type="number" min="0" step="any" inputmode="decimal" data-f="target" value="${esc(h.target ?? '')}" placeholder="e.g. 5" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800"></label></div>`
          : '<p class="text-xs text-gray-500">To compare before and after, add a metrics file that has a <b>date</b> column under <a href="#/knowledge-base?tab=data" class="text-blue-600 hover:underline">Knowledge Base → Data</a>.</p>'}
        </div>
        <div><p class="text-xs text-gray-800 mb-2" style="font-weight: 600;">Result</p>${result}</div>
        ${(it.log || []).length ? `<div><p class="text-xs text-gray-800 mb-1" style="font-weight: 600;">History</p><ul class="text-xs text-gray-500 space-y-0.5">${it.log.slice().reverse().map(e => `<li>${esc(when(e.at))} · ${esc(label(e.s))}${e.by ? ' · ' + esc(e.by) : ''}</li>`).join('')}</ul></div>` : ''}
      </div></details>`;
  }

  /* ---------- The card ---------- */
  function render() {
    const root = $('#tracker-card'); if (!root) return;
    const opps = typeof window.kdOpportunities === 'function' ? window.kdOpportunities() : [];
    if (!opps.length) { root.classList.add('hidden'); root.innerHTML = ''; return; }
    root.classList.remove('hidden');
    const all = load(), items = opps.map(o => [o, all[o.site + '|' + o.key] || { status: 'todo' }]);
    const counts = STATUS.map(([v, l]) => [l, items.filter(([, it]) => (it.status || 'todo') === v).length]);
    const results = items.map(([, it]) => compare(it)).filter(r => r.state === 'done' && r.verdict);
    const met = results.filter(r => r.verdict === 'met').length;
    root.innerHTML = `<div class="bg-white border border-gray-200 rounded">
      <div class="px-4 py-3 border-b border-gray-200"><div class="flex items-center gap-2"><i data-lucide="activity" width="15" height="15" class="text-blue-600"></i><span class="text-sm text-gray-900" style="font-weight: 600;">Impact tracker</span></div>
        <p class="text-xs text-gray-400 mt-1">Follow each suggestion from idea to live, then compare your numbers from before and after it went live with what you expected. Status is set by your team and updates for everyone within about 20 seconds.</p></div>
      <div class="px-4 py-3 border-b border-gray-100 flex flex-wrap gap-x-4 gap-y-1">${counts.map(([l, n]) => `<span class="text-xs ${n ? 'text-gray-800' : 'text-gray-400'}"><b class="tabular-nums" style="font-weight: 600;">${n}</b> ${l}</span>`).join('')}
        <span class="text-xs text-gray-500 sm:ml-auto">${results.length ? `Targets reached: <b class="tabular-nums" style="font-weight: 600;">${met}</b> of ${results.length} measured` : 'No results measured yet'}</span></div>
      <div class="p-3 sm:p-4 space-y-2">${items.map(([o, it]) => row(o, it)).join('')}</div></div>`;
    window.lucide && lucide.createIcons();
  }

  function change(e) {
    const f = e.target.closest('[data-f]'), box = f && f.closest('[data-t]'); if (!f || !box) return;
    const key = box.dataset.t, all = load(), it = all[key] || { status: 'todo' }, name = f.dataset.f;
    const title = box.querySelector('summary p').textContent, me = window.kdTeam && kdTeam.me && kdTeam.me();
    if (name === 'status') {
      it.status = f.value;
      if (f.value === 'live' && !it.liveOn) it.liveOn = today();
      it.log = [...(it.log || []), { s: f.value, at: Date.now(), by: me ? me.name : '' }].slice(-30);
      window.kdNotify && kdNotify('alerts', 'Status updated', `${title}: ${label(f.value)}`, '#/', 'View');
    } else if (name === 'shipped') it.shipped = f.value;
    else if (name === 'liveOn') it.liveOn = f.value;
    else { it.hyp = { ...(it.hyp || {}), [name]: name === 'target' ? (f.value === '' ? '' : num(f.value)) : f.value }; }
    all[key] = it; save(all); open.add(key); render();
  }
  const rootEl = $('#tracker-card');
  if (rootEl) {
    rootEl.addEventListener('change', change);
    rootEl.addEventListener('click', e => {
      if (!e.target.closest('[data-clear-ship]')) return;
      const box = e.target.closest('[data-t]'), all = load(), it = all[box.dataset.t]; if (!it) return;
      delete it.shipped; save(all); open.add(box.dataset.t); render();
    });
    rootEl.addEventListener('toggle', e => { const b = e.target.closest && e.target.closest('[data-t]'); if (b) b.open ? open.add(b.dataset.t) : open.delete(b.dataset.t); }, true);
  }
  ['kd-opportunities', 'kd-metrics'].forEach(n => window.addEventListener(n, render));
  render();
})();
