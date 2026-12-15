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

  /* ---------- Results record (cards that are Live) ----------
     The team writes down what it expected and what it measured. Every figure is typed by your team: kae.do
     doesn't calculate or guess a result. The AI's own estimate is shown beside it for comparison. */
  const doc = o => get(keyOf(o)).doc || {};
  const money = d => d.actual ? `${esc(d.actual)}${d.unit ? ' ' + esc(d.unit) : ''}` : '';
  const actual = o => { const d = doc(o); return d.actual ? `<p class="text-xs text-blue-600" style="font-weight: 500;">Actual: ${money(d)}</p>` : ''; };
  const recordBtn = o => `<button type="button" data-rec-toggle="${esc(keyOf(o))}" aria-expanded="${recOpen.has(keyOf(o))}" class="inline-flex items-center gap-1 text-xs border border-gray-200 bg-white rounded px-2.5 py-1.5 text-gray-700 hover:bg-gray-50 [&[aria-expanded=true]_svg]:rotate-180" aria-haspopup="true">Record results <i data-icon="chevron-down" s="12"></i></button>`;
  const recOpen = new Set();
  const field = (name, label, val, kind, ph) => `<label class="block text-xs text-gray-500">${label}${kind === 'area'
    ? `<textarea data-rf="${name}" rows="3" placeholder="${esc(ph || '')}" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800">${esc(val || '')}</textarea>`
    : `<input data-rf="${name}" type="${kind}" value="${esc(val || '')}" placeholder="${esc(ph || '')}" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800">`}</label>`;
  // the same facts as the form, in one line of tiles, for when the form is closed
  const glance = o => {
    const k = keyOf(o), d = doc(o), it = get(k), has = d.actual || d.hypothesis || d.source || d.notes;
    const period = d.from || d.to ? [d.from, d.to].filter(Boolean).map(x => esc(day(x))).join(' to ') : '';
    const tile = (l, v, hot) => `<div class="border border-gray-200 rounded px-3 py-2 bg-gray-50 min-w-0"><p class="text-xs text-gray-400">${l}</p><p class="text-sm ${hot ? 'text-blue-600' : 'text-gray-800'} break-words" style="font-weight: 500;">${v}</p></div>`;
    return `<div data-glance data-tk="${esc(k)}" class="${has && !recOpen.has(k) ? '' : 'hidden '}border-t border-gray-100 px-4 py-3 space-y-2">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        ${tile('AI predicted', o.expected ? 'Est. ' + esc(o.expected) : 'No estimate', false)}
        ${tile('Actual result', d.actual ? money(d) : 'Not recorded yet', !!d.actual)}
        ${tile('Measured', period || (it.liveOn ? 'Live since ' + esc(day(it.liveOn)) : '—'), false)}
      </div>
      ${d.hypothesis ? `<p class="text-xs text-gray-500"><span class="text-gray-400">Hypothesis:</span> ${esc(d.hypothesis)}</p>` : ''}
      ${d.source ? `<p class="text-xs text-gray-500"><span class="text-gray-400">Source:</span> ${esc(d.source)}</p>` : ''}
    </div>`;
  };
  const record = o => {
    const k = keyOf(o), d = doc(o), it = get(k), pred = o.expected ? 'Est. ' + esc(o.expected) : 'No estimate from the AI';
    return `<div data-rec data-tk="${esc(k)}" class="${recOpen.has(k) ? '' : 'hidden '}border-t border-gray-100 px-4 py-4 space-y-4 cursor-default">
      <p class="text-xs text-gray-500">One place for what your team expected and what it measured after going live${it.liveOn ? ' on ' + esc(day(it.liveOn)) : ''}. Type your own figures. kae.do doesn’t calculate or estimate them.</p>
      ${field('hypothesis', 'Initial hypothesis: what we expected to happen and why', d.hypothesis, 'area', 'For example: a gentler offer will make more people finish sign-up.')}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="border border-gray-200 rounded px-3 py-2 bg-gray-50"><p class="text-xs text-gray-400">AI prediction</p><p class="text-sm text-gray-800" style="font-weight: 500;">${pred}</p></div>
        <div class="border border-gray-200 rounded px-3 py-2 bg-gray-50"><p class="text-xs text-gray-400">Actual result</p><p class="text-sm ${d.actual ? 'text-blue-600' : 'text-gray-400'}" style="font-weight: 500;">${d.actual ? money(d) : 'Not recorded yet'}</p></div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        ${field('actual', 'Actual result (your measured figure)', d.actual, 'text', 'For example: +$12,400 or +4.2%')}
        ${field('unit', 'What the figure measures', d.unit, 'text', 'For example: revenue per month')}
        ${field('from', 'Measured from', d.from, 'date')}
        ${field('to', 'Measured to', d.to, 'date')}
      </div>
      ${field('source', 'Where the figure comes from', d.source, 'text', 'For example: Google Analytics report, Dec 1 to Dec 28')}
      ${field('notes', 'What the team learned', d.notes, 'area', 'What worked, what didn’t, and what to try next.')}
      <p data-rec-msg class="text-xs text-gray-400" aria-live="polite">${d.at ? 'Last saved ' + esc(new Date(d.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + (d.by ? ' by ' + esc(d.by) : '') : 'Saves as you type.'}</p>
    </div>`;
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-rec-toggle]'); if (!b) return;
    const k = b.dataset.recToggle, card = b.closest('[data-card]'), p = card && card.querySelector('[data-rec]');
    if (!p) return;
    const open = p.classList.toggle('hidden') === false; b.setAttribute('aria-expanded', open);
    open ? recOpen.add(k) : recOpen.delete(k);
    const gl = card.querySelector('[data-glance]'); if (gl && reg[k]) gl.outerHTML = glance(reg[k]);
  });
  document.addEventListener('change', e => {
    const f = e.target.closest && e.target.closest('[data-rf]'), box = f && f.closest('[data-rec]'); if (!f || !box) return;
    const k = box.dataset.tk, all = load(), it = all[k] || { status: 'live' }, me = window.kdTeam && kdTeam.me && kdTeam.me();
    it.doc = { ...(it.doc || {}), [f.dataset.rf]: f.value.trim(), at: Date.now(), by: me ? me.name : '' };
    all[k] = it; save(all);
    const msg = box.querySelector('[data-rec-msg]'); if (msg) msg.textContent = 'Saved';
    const card = box.closest('[data-card]'), a = card && card.querySelector('[data-actual]');
    const gl = card && card.querySelector('[data-glance]'); if (gl && reg[k]) gl.outerHTML = glance(reg[k]);
    if (a && reg[k]) a.innerHTML = actual(reg[k]);
    const tiles = box.querySelectorAll('.bg-gray-50 p:last-child'); if (tiles[1]) { const d = it.doc; tiles[1].textContent = d.actual ? money(d).replace(/&amp;/g, '&') : 'Not recorded yet'; tiles[1].className = 'text-sm ' + (d.actual ? 'text-blue-600' : 'text-gray-400'); }
  });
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
