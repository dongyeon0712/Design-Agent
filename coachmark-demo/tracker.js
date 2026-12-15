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
  window.kdTracker = { chip, label, status: (site, key) => get(site + '|' + key).status || 'todo' };
})();
