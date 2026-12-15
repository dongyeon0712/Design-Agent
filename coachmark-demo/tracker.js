/* kae.do — Status on each Opportunity Queue card. Your team sets it (kae.do can't see your product's code);
   every card starts as Not started. A card set to Live moves to the Dashboard's History tab.
   Statuses are shared with the team through team sync (key kae.tracker-v1). */
(() => {
  'use strict';
  const KEY = 'kae.tracker-v1';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const day = s => { const t = new Date(s + 'T00:00:00'); return isNaN(t) ? s : t.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
  const STATUS = [['todo', 'Not started'], ['design', 'In design'], ['build', 'In development'], ['live', 'Live'], ['stopped', 'Stopped']];
  const label = s => (STATUS.find(x => x[0] === s) || STATUS[0])[1];
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } };
  const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} };
  const bucket = s => s === 'live' ? 'h' : s === 'design' || s === 'build' ? 'p' : 'q';
  const keyOf = o => o.site + '|' + o.key;
  const get = k => load()[k] || { status: 'todo' };
  const reg = {};
  const CHIP_ON = 'text-blue-600 bg-blue-50 border-blue-100', CHIP_OFF = 'text-gray-600 bg-white border-gray-200';
  const options = it => STATUS.map(([v, l]) => `<option value="${v}"${v === (it.status || 'todo') ? ' selected' : ''}>${v === 'live' && it.liveOn ? 'Live since ' + esc(day(it.liveOn)) : l}</option>`).join('');
  const chip = o => {
    const k = keyOf(o); reg[k] = o;
    const it = get(k), s = it.status || 'todo';
    return `<select data-f="status" data-tk="${esc(k)}" aria-label="Status of: ${esc(o.title)}" class="text-xs rounded-full px-2.5 py-1.5 border ${s === 'live' ? CHIP_ON : CHIP_OFF}">${options(it)}</select>`;
  };

  /* ---------- Record results (cards that are Live) ----------
     The actual result is pulled from the analytics files your team uploaded (Knowledge Base → Data), for the
     date range shown. Change the range and it pulls the matching days. Nothing is typed in, estimated or made up,
     and sample data is never used. The AI's own estimate is shown beside it for comparison. */
  const num = v => { if (v == null) return null; const t = String(v).replace(/[$,%s\s]/g, ''); return t === '' || isNaN(+t) ? null : +t; };
  const fmt = n => n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const pretty = s => String(s).replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
  const isoDate = v => { const t = String(v || '').trim(); return /^\d{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}` : /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; };
  // Totals the team chose to keep out of the numbers shown in kae.do
  const LEFT_OUT = /^(sessions|engaged_sessions|purchases?|transactions?|revenue|total_revenue)$/;
  const files = () => (typeof window.kdMetricData === 'function' ? window.kdMetricData() : []).filter(f => f.headers.includes('date'));
  const choices = () => files().flatMap(f => f.headers.filter(h => h !== 'date' && !LEFT_OUT.test(h)).filter(h => {
    const v = f.rows.map(r => num(r[h])).filter(x => x != null); return v.length >= Math.max(2, f.rows.length * 0.6);
  }).map(h => ({ id: `${f.name}::${h}`, text: `${pretty(h)} (${f.name})` })));
  function series(id) {
    const [name, col] = String(id || '').split('::');
    const f = files().find(x => x.name === name); if (!f || !f.headers.includes(col)) return null;
    const rows = f.rows.map(r => ({ d: isoDate(r.date), v: num(r[col]) })).filter(r => r.d && r.v != null).sort((a, b) => a.d < b.d ? -1 : 1);
    return rows.length ? { name, col, rows } : null;
  }
  const mean = a => a.reduce((s, x) => s + x.v, 0) / a.length;
  const doc = o => get(keyOf(o)).doc || {};
  // the metric (the only one, or the one the team chose) and the dates (live date to the newest day in the file, or the team's own)
  function result(o) {
    const it = get(keyOf(o)), d = it.doc || {}, ch = choices();
    const id = d.metric || (ch.length === 1 ? ch[0].id : '');
    if (!ch.length) return { state: 'nodata', id };
    if (!id) return { state: 'pick', id };
    const s = series(id); if (!s) return { state: 'pick', id: '' };
    const from = d.from || it.liveOn || s.rows[0].d, to = d.to || s.rows[s.rows.length - 1].d;
    const inR = s.rows.filter(r => r.d >= from && r.d <= to);
    if (!inR.length) return { state: 'empty', id, s, from, to };
    const before = s.rows.filter(r => r.d < from).slice(-inR.length);
    const ma = mean(inR), full = inR.length >= 7 && before.length === inR.length;
    const mb = full ? mean(before) : null, change = full && mb ? (ma - mb) / Math.abs(mb) * 100 : null;
    return { state: 'ok', id, s, from, to, n: inR.length, ma, mb, change, full };
  }
  const name = r => r.s ? pretty(r.s.col) : '';
  const headline = r => r.state !== 'ok' ? '' : r.change != null ? `${r.change < 0 ? 'down' : 'up'} ${Math.abs(r.change).toFixed(1)}%` : `${fmt(r.ma)} average`;
  const actual = o => { const r = result(o); return r.state === 'ok' ? `<p class="text-xs text-blue-600" style="font-weight: 500;">Actual: ${headline(r)}${r.change != null ? '' : ' ' + esc(name(r).toLowerCase())}</p>` : ''; };
  const recordBtn = o => `<button type="button" data-rec-toggle="${esc(keyOf(o))}" aria-expanded="${recOpen.has(keyOf(o))}" class="inline-flex items-center gap-1 text-xs border border-gray-200 bg-white rounded px-2.5 py-1.5 text-gray-700 hover:bg-gray-50 [&[aria-expanded=true]_svg]:rotate-180" aria-haspopup="true">Record results <i data-icon="chevron-down" s="12"></i></button>`;
  const recOpen = new Set();
  const tile = (l, v, hot) => `<div class="border border-gray-200 rounded px-3 py-2 bg-gray-50 min-w-0"><p class="text-xs text-gray-400">${l}</p><p class="text-sm ${hot ? 'text-blue-600' : 'text-gray-800'} break-words" style="font-weight: 500;">${v}</p></div>`;
  const rangeText = r => r.from ? `${esc(day(r.from))} to ${esc(day(r.to))}` : '—';
  const actualText = r => r.state !== 'ok' ? '' : `${fmt(r.ma)} ${esc(name(r).toLowerCase())}${r.change != null ? ` (${r.change < 0 ? '' : '+'}${r.change.toFixed(1)}% vs the ${r.n} days before)` : ''}`;
  const why = r => r.state === 'nodata' ? 'Add an analytics file that has a <b>date</b> column under <a href="#/knowledge-base?tab=data" class="text-blue-600 hover:underline">Knowledge Base → Data</a> and the result fills in here.'
    : r.state === 'pick' ? 'Choose the number this change should move and the result fills in.'
    : r.state === 'empty' ? `Your file has no days between ${rangeText(r)}. Pick a range your data covers.` : '';
  const resultTiles = o => { const r = result(o), pred = o.expected ? 'Est. ' + esc(o.expected) : 'No estimate from the AI';
    return `<div data-rec-result class="space-y-2"><div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${tile('AI prediction', pred, false)}${tile('Actual result', r.state === 'ok' ? actualText(r) : 'Not available yet', r.state === 'ok')}</div>
      ${r.state === 'ok' ? `<p class="text-xs text-gray-400">${r.n} days from ${esc(r.s.name)}, ${rangeText(r)}.${r.change != null ? ' Compared with the same number of days right before.' : r.full ? '' : ' Not enough earlier days to compare, so this is the average only.'} Other things can move this number too, so this doesn’t prove the coach mark caused the change.</p>` : `<p class="text-xs text-gray-500">${why(r)}</p>`}</div>`; };
  // the same facts as the form, in one line of tiles, for when the form is closed
  const glance = o => {
    const k = keyOf(o), d = doc(o), it = get(k), r = result(o), has = r.state === 'ok' || d.hypothesis || d.notes;
    return `<div data-glance data-tk="${esc(k)}" class="${has && !recOpen.has(k) ? '' : 'hidden '}border-t border-gray-100 px-4 py-3 space-y-2">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        ${tile('AI predicted', o.expected ? 'Est. ' + esc(o.expected) : 'No estimate', false)}
        ${tile('Actual result', r.state === 'ok' ? actualText(r) : 'Not available yet', r.state === 'ok')}
        ${tile('Measured', r.state === 'ok' ? rangeText(r) : it.liveOn ? 'Live since ' + esc(day(it.liveOn)) : '—', false)}
      </div>
      ${d.hypothesis ? `<p class="text-xs text-gray-500"><span class="text-gray-400">Hypothesis:</span> ${esc(d.hypothesis)}</p>` : ''}
      ${d.notes ? `<p class="text-xs text-gray-500"><span class="text-gray-400">Learned:</span> ${esc(d.notes)}</p>` : ''}
    </div>`;
  };
  const area = (n, label, val, ph) => `<label class="block text-xs text-gray-500">${label}<textarea data-rf="${n}" rows="3" placeholder="${esc(ph)}" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800">${esc(val || '')}</textarea></label>`;
  const record = o => {
    const k = keyOf(o), d = doc(o), it = get(k), r = result(o), ch = choices(), id = r.id || d.metric || '';
    const sel = 'mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800';
    return `<div data-rec data-tk="${esc(k)}" class="${recOpen.has(k) ? '' : 'hidden '}border-t border-gray-100 px-4 py-4 space-y-4 cursor-default">
      <p class="text-xs text-gray-500">One place for what your team expected and what happened after going live${it.liveOn ? ' on ' + esc(day(it.liveOn)) : ''}. The result is pulled from your analytics files for the dates you choose.</p>
      ${area('hypothesis', 'Initial hypothesis: what we expected to happen and why', d.hypothesis, 'For example: a gentler offer will make more people finish sign-up.')}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label class="block text-xs text-gray-500 sm:col-span-2">Number to measure<select data-rf="metric" class="${sel}"><option value="">Choose a number</option>${ch.map(c => `<option value="${esc(c.id)}"${c.id === id ? ' selected' : ''}>${esc(c.text)}</option>`).join('')}</select></label>
        <label class="block text-xs text-gray-500">From<input data-rf="from" type="date" value="${esc(r.from || '')}" class="${sel}"></label>
        <label class="block text-xs text-gray-500">To<input data-rf="to" type="date" value="${esc(r.to || '')}" class="${sel}"></label>
      </div>
      ${resultTiles(o)}
      ${area('notes', 'What the team learned', d.notes, 'What worked, what didn’t, and what to try next.')}
      <p data-rec-msg class="text-xs text-gray-400" aria-live="polite">${d.at ? 'Last saved ' + esc(new Date(d.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + (d.by ? ' by ' + esc(d.by) : '') : 'Saves as you go.'}</p>
    </div>`;
  };
  // update what is already on screen without closing anything or moving the cursor
  function refreshRec(k) {
    const o = reg[k]; if (!o) return;
    document.querySelectorAll('[data-card]').forEach(card => {
      if (card.dataset.tk !== k) return;
      const gl = card.querySelector('[data-glance]'); if (gl) gl.outerHTML = glance(o);
      const a = card.querySelector('[data-actual]'); if (a) a.innerHTML = actual(o);
      const rr = card.querySelector('[data-rec-result]'); if (rr) rr.outerHTML = resultTiles(o);
      const f = card.querySelector('[data-rec] [data-rf="from"]'), t = card.querySelector('[data-rec] [data-rf="to"]'), r = result(o);
      if (f && document.activeElement !== f) f.value = r.from || ''; if (t && document.activeElement !== t) t.value = r.to || '';
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-rec-toggle]'); if (!b) return;
    const k = b.dataset.recToggle, card = b.closest('[data-card]'), p = card && card.querySelector('[data-rec]');
    if (!p) return;
    const open = p.classList.toggle('hidden') === false; b.setAttribute('aria-expanded', open);
    open ? recOpen.add(k) : recOpen.delete(k);
    refreshRec(k);
  });
  document.addEventListener('change', e => {
    const f = e.target.closest && e.target.closest('[data-rf]'), box = f && f.closest('[data-rec]'); if (!f || !box) return;
    const k = box.dataset.tk, all = load(), it = all[k] || { status: 'live' }, me = window.kdTeam && kdTeam.me && kdTeam.me();
    it.doc = { ...(it.doc || {}), [f.dataset.rf]: f.value.trim(), at: Date.now(), by: me ? me.name : '' };
    all[k] = it; save(all);
    const msg = box.querySelector('[data-rec-msg]'); if (msg) msg.textContent = 'Saved';
    refreshRec(k);
  });
  window.addEventListener('kd-metrics', () => Object.keys(reg).forEach(refreshRec));

  document.addEventListener('change', e => {
    const f = e.target.closest && e.target.closest('select[data-f="status"]'); if (!f) return;
    const k = f.dataset.tk, all = load(), it = all[k] || { status: 'todo' };
    const o = reg[k] || { title: '' }, me = window.kdTeam && kdTeam.me && kdTeam.me(), wasLive = it.status === 'live', prev = it.status || 'todo';
    it.status = f.value;
    if (f.value === 'live' && !wasLive) it.liveOn = today();
    it.log = [...(it.log || []), { s: f.value, at: Date.now(), by: me ? me.name : '' }].slice(-30);
    window.kdNotify && kdNotify('alerts', 'Status updated', `${o.title}: ${label(f.value)}${f.value === 'live' ? '. Moved to History' : ['design', 'build'].includes(f.value) ? '. Moved to In progress' : wasLive ? '. Moved back to the queue' : ''}`, '#/', 'View');
    all[k] = it; save(all);
    f.className = f.className.replace(CHIP_ON, '').replace(CHIP_OFF, '').trim() + ' ' + (f.value === 'live' ? CHIP_ON : CHIP_OFF);
    f.innerHTML = options(it);
    if (bucket(prev) !== bucket(f.value)) window.dispatchEvent(new Event('kd-live-change'));
  });
  window.kdTracker = { chip, actual, glance, record, recordBtn, label, status: (site, key) => get(site + '|' + key).status || 'todo' };
})();
