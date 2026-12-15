/* kae.do — Impact tracking inside each Opportunity Queue card: a status chip, the actual result next to the
   expected one, and a Rollout and results tab. Nothing is Live and no result shows until your team sets it.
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

  /* ---------- Pieces used by the cards (agent-demo.js) ---------- */
  const keyOf = o => o.site + '|' + o.key;
  const reg = {};
  const get = k => load()[k] || { status: 'todo' };
  const CHIP_ON = 'text-blue-600 bg-blue-50 border-blue-100', CHIP_OFF = 'text-gray-600 bg-white border-gray-200';
  const statusOptions = it => STATUS.map(([v, l]) => `<option value="${v}"${v === (it.status || 'todo') ? ' selected' : ''}>${v === 'live' && it.liveOn ? 'Live since ' + esc(day(it.liveOn)) : l}</option>`).join('');
  const shipped = o => { const s = (o.solutions || []).find(x => x.id === get(keyOf(o)).shipped); return s ? s.name : ''; };
  const chip = o => {
    const k = keyOf(o); reg[k] = o;
    const s = get(k).status || 'todo';
    return `<select data-f="status" data-tk="${esc(k)}" aria-label="Status of: ${esc(o.title)}" class="text-xs rounded-full px-2.5 py-1.5 border ${s === 'live' ? CHIP_ON : CHIP_OFF}">${statusOptions(get(k))}</select>`;
  };
  // The lines under "Business impact": what you expect, then what your files show once it is live
  const impact = o => {
    const it = get(keyOf(o)), h = it.hyp || {}, r = compare(it);
    const mine = h.target !== '' && h.target != null && h.metric;
    const expected = mine ? `<p class="text-xs text-gray-400">Expected: ${h.dir === 'down' ? 'down' : 'up'} ${esc(h.target)}%</p>`
      : o.expected ? `<p class="text-xs text-blue-600">Est. ${esc(o.expected)}</p>` : '<p class="text-xs text-gray-400">Lift not estimated</p>';
    const real = r.state === 'done' && r.change != null
      ? `<p class="text-xs ${r.verdict === 'wrong' ? 'text-gray-700' : 'text-blue-600'}" style="font-weight: 500;">Actual: ${r.change < 0 ? 'down' : 'up'} ${Math.abs(r.change).toFixed(1)}% (${r.n} days)</p>` : '';
    return expected + real;
  };
  function rollout(o) {
    const k = keyOf(o); reg[k] = o;
    const it = get(k), h = it.hyp || {}, ch = choices(), r = compare(it);
    const result = r.state === 'done' ? `<div class="space-y-2">
        <div class="flex items-end gap-4 flex-wrap">
          <div><p class="text-xs text-gray-400">Before (${r.n} days)</p><p class="text-gray-900 tabular-nums" style="font-weight: 700; font-size: 18px;">${fmt(r.mb)}</p></div>
          <div><p class="text-xs text-gray-400">After (${r.n} days)</p><p class="text-gray-900 tabular-nums" style="font-weight: 700; font-size: 18px;">${fmt(r.ma)}</p></div>
          <div><p class="text-xs text-gray-400">Change</p><p class="tabular-nums text-gray-900" style="font-weight: 700; font-size: 18px;">${r.change == null ? '—' : (r.change > 0 ? '+' : '') + fmt(r.change) + '%'}</p></div>
          ${r.verdict ? `<span class="text-xs rounded-full px-2.5 py-1 border ${r.verdict === 'met' ? CHIP_ON : 'text-gray-600 bg-gray-50 border-gray-200'}">${r.verdict === 'met' ? 'Target reached' : r.verdict === 'short' ? 'Moving the right way, below target' : 'Moved the wrong way'}</span>` : '<span class="text-xs text-gray-400">Set a target to compare</span>'}
        </div>
        ${spark(r, it)}
        <p class="text-xs text-gray-400">Average of ${r.n} days before ${esc(day(it.liveOn))} compared with ${r.n} days from then, from ${esc(r.s.name)}. Other things can move this number too, so this doesn’t prove the coach mark caused the change.</p></div>`
      : r.state === 'early' ? `<p class="text-xs text-gray-500">Too early to compare: ${MIN_DAYS} days of data are needed on each side of the day it went live. Your file has ${r.before} before and ${r.after} after. Add a newer export to keep going.</p>`
      : `<p class="text-xs text-gray-400">${esc(r.why)}</p>`;
    return `<div data-rollout data-tk="${esc(k)}" class="space-y-4">
        ${suggestions(o, it)}
        ${it.status === 'live' ? `<label class="block text-xs text-gray-500">Went live on<input type="date" data-f="liveOn" value="${esc(it.liveOn || '')}" max="${today()}" class="mt-1 w-full sm:w-56 text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800"></label>` : '<p class="text-xs text-gray-400">Set the status on the card to Live when your team ships it, then add the date it went live.</p>'}
        <div>
          <p class="text-xs text-gray-800 mb-2" style="font-weight: 600;">What you expect</p>
          ${ch.length ? `<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label class="block text-xs text-gray-500 sm:col-span-3">Number that should move<select data-f="metric" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800"><option value="">Choose a number</option>${ch.map(c => `<option value="${esc(c.id)}"${c.id === h.metric ? ' selected' : ''}>${esc(c.text)}</option>`).join('')}</select></label>
            <label class="block text-xs text-gray-500">It should<select data-f="dir" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800"><option value="up"${h.dir !== 'down' ? ' selected' : ''}>Go up</option><option value="down"${h.dir === 'down' ? ' selected' : ''}>Go down</option></select></label>
            <label class="block text-xs text-gray-500">By at least (%)<input type="number" min="0" step="any" inputmode="decimal" data-f="target" value="${esc(h.target ?? '')}" placeholder="e.g. 5" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800"></label></div>`
          : '<p class="text-xs text-gray-500">To compare before and after, add a metrics file that has a <b>date</b> column under <a href="#/knowledge-base?tab=data" class="text-blue-600 hover:underline">Knowledge Base → Data</a>.</p>'}
        </div>
        <div><p class="text-xs text-gray-800 mb-2" style="font-weight: 600;">Result</p>${result}</div>
        ${(it.log || []).length ? `<div><p class="text-xs text-gray-800 mb-1" style="font-weight: 600;">Status history</p><ul class="text-xs text-gray-500 space-y-0.5">${it.log.slice().reverse().map(e => `<li>${esc(when(e.at))} · ${esc(label(e.s))}${e.by ? ' · ' + esc(e.by) : ''}</li>`).join('')}</ul></div>` : ''}
        ${load()[k] ? '<button type="button" data-tr-reset class="text-xs text-gray-500 hover:text-red-600 underline py-1">Reset tracking for this problem</button>' : ''}
      </div>`;
  }

  // update what's already on screen without closing any open card
  function refresh(k) {
    const o = reg[k]; if (!o) return;
    document.querySelectorAll('[data-card]').forEach(card => {
      if (card.dataset.tk !== k) return;
      const sel = card.querySelector('select[data-f="status"]');
      if (sel) { const live = (get(k).status || 'todo') === 'live'; sel.value = get(k).status || 'todo'; sel.className = sel.className.replace(CHIP_ON, '').replace(CHIP_OFF, '').trim() + ' ' + (live ? CHIP_ON : CHIP_OFF); }
      const a = card.querySelector('[data-actual]'); if (a) a.innerHTML = impact(o);
      const sh = card.querySelector('[data-shipped]'); if (sh) sh.innerHTML = shipped(o) ? ' · Shipped: ' + esc(shipped(o)) : '';
      if (sel) sel.innerHTML = statusOptions(get(k));
      const p = card.querySelector('[data-rollout]'); if (p) p.outerHTML = rollout(o);
    });
  }
  const refreshAll = () => Object.keys(reg).forEach(refresh);

  document.addEventListener('change', e => {
    const f = e.target.closest && e.target.closest('[data-f]'), box = f && f.closest('[data-tk]'); if (!f || !box) return;
    const k = box.dataset.tk, all = load(), it = all[k] || { status: 'todo' }, name = f.dataset.f;
    const o = reg[k] || { title: '' }, me = window.kdTeam && kdTeam.me && kdTeam.me();
    const wasLive = it.status === 'live';
    if (name === 'status') {
      it.status = f.value;
      if (f.value === 'live' && !it.liveOn) it.liveOn = today();
      it.log = [...(it.log || []), { s: f.value, at: Date.now(), by: me ? me.name : '' }].slice(-30);
      window.kdNotify && kdNotify('alerts', 'Status updated', `${o.title}: ${label(f.value)}${f.value === 'live' ? '. Moved to History' : wasLive ? '. Moved back to the queue' : ''}`, '#/', 'View');
    } else if (name === 'shipped') it.shipped = f.value;
    else if (name === 'liveOn') it.liveOn = f.value;
    else it.hyp = { ...(it.hyp || {}), [name]: name === 'target' ? (f.value === '' ? '' : num(f.value)) : f.value };
    all[k] = it; save(all); refresh(k);
    if (wasLive !== (it.status === 'live')) window.dispatchEvent(new Event('kd-live-change'));
  });
  document.addEventListener('click', e => {
    const box = e.target.closest('[data-rollout]'); if (!box) return;
    const k = box.dataset.tk;
    if (e.target.closest('[data-tr-reset]')) {
      if (!confirm('Reset tracking for this problem? Its status, expected result and history will be cleared.')) return;
      const wasLive = get(k).status === 'live';
      const all = load(); delete all[k]; save(all); refresh(k);
      if (wasLive) window.dispatchEvent(new Event('kd-live-change'));
    } else if (e.target.closest('[data-clear-ship]')) {
      const all = load(); if (all[k]) { delete all[k].shipped; save(all); refresh(k); }
    }
  });
  window.addEventListener('kd-metrics', refreshAll);
  window.kdTracker = { chip, impact, shipped, rollout, label, status: (site, key) => get(site + '|' + key).status || 'todo' };
})();
