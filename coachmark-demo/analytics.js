/* kae.do — Company metrics: read uploaded CSV files in the browser and show them under Analytics.
   Only numbers that are in the files are shown. Nothing is estimated or made up.
   Files are kept in this browser (localStorage) so they survive a page reload. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'kd-metrics-v1';

  /* ---------- Reading CSV ---------- */
  function parseCSV(text) {
    const rows = []; let row = [], cell = '', q = false;
    text = text.replace(/^﻿/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some(v => v.trim() !== '')) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell); if (row.some(v => v.trim() !== '')) rows.push(row);
    if (rows.length < 2) return null;
    const headers = rows[0].map(h => h.trim().toLowerCase());
    return { headers, rows: rows.slice(1).map(r => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()]))) };
  }
  // "63.8%" → 63.8, "82s" → 82, "$1,290.30" → 1290.3, "" → null
  const num = v => { if (v == null) return null; const t = String(v).replace(/[$,%s\s]/g, ''); if (t === '' || isNaN(+t)) return null; return +t; };
  const fmt = (n, d = 0) => n == null ? '—' : n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pretty = s => String(s).replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
  const sum = (rows, k) => rows.reduce((a, r) => a + (num(r[k]) || 0), 0);

  /* What kind of export a file is, from its column names */
  const KINDS = [
    { id: 'funnel', title: 'Checkout funnel', test: h => h.includes('step') && h.includes('event') && h.includes('sessions') },
    { id: 'daily', title: 'Daily overview', test: h => h.includes('date') && h.includes('sessions') },
    { id: 'form_errors', title: 'Checkout form errors', test: h => h.includes('field') && h.includes('error') },
    { id: 'devices', title: 'Devices', test: h => h.includes('device_category') },
    { id: 'pages', title: 'Pages', test: h => h.includes('page_path') },
    { id: 'traffic', title: 'Traffic sources', test: h => h.includes('channel_group') || h.includes('source_medium') },
    { id: 'products', title: 'Products', test: h => h.includes('item_name') },
    { id: 'geo', title: 'Locations', test: h => h.includes('country') },
    { id: 'retention', title: 'Retention by sign-up month', test: h => h.includes('signup_month') },
    { id: 'complaints', title: 'Main complaints', test: h => h.includes('complaint') && h.includes('mentions') },
  ];
  const kindOf = h => KINDS.find(k => k.test(h)) || { id: 'other', title: 'Table' };

  /* ---------- Storage ---------- */
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  const save = files => { try { localStorage.setItem(KEY, JSON.stringify(files)); } catch (e) {} };
  let files = load();
  const byKind = id => cur().find(f => f.kind === id);
  // For agent-demo.js: the metrics files as CSV text, to send to the agent with Review with AI
  const csvCell = v => /[",\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  window.kdMetricsFiles = () => files.map(f => ({ name: f.name, csv: [f.headers.join(','), ...f.rows.map(r => f.headers.map(h => csvCell(r[h] ?? '')).join(','))].join('\n') + '\n' }));
  const changed = () => { save(files); renderList(); renderAnalytics(); renderDashboard(); };

  /* ---------- Knowledge Base → Company metrics upload ---------- */
  const box = $('#metrics-upload');
  const err = $('#metrics-error');
  const showErr = msg => { err.textContent = msg; err.classList.toggle('hidden', !msg); };
  async function addFiles(list) {
    const problems = [];
    for (const f of [...list]) {
      if (!/\.csv$/i.test(f.name)) { problems.push(`${f.name} is not a CSV file.`); continue; }
      const parsed = parseCSV(await f.text());
      if (!parsed) { problems.push(`Couldn't find any rows in ${f.name}.`); continue; }
      const k = kindOf(parsed.headers);
      files = files.filter(x => x.name !== f.name);
      files.push({ name: f.name, kind: k.id, title: k.title, at: Date.now(), headers: parsed.headers, rows: parsed.rows });
    }
    showErr(problems.join(' '));
    changed();
  }
  function renderList() {
    $('#metrics-list').innerHTML = files.map((f, i) => `
      <li class="flex items-center gap-2 border border-gray-200 rounded px-2.5 py-1.5 bg-white">
        <i data-lucide="sheet" width="13" height="13" class="text-gray-400 shrink-0"></i>
        <span class="flex-1 min-w-0"><span class="block text-xs text-gray-700 truncate">${esc(f.name)}</span><span class="block text-xs text-gray-400">${f.rows.length} rows · ${f.kind === 'other' ? 'Shown as a table' : 'Read as ' + esc(f.title)}</span></span>
        <button type="button" data-remove="${i}" class="p-1 -mr-1 rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100" aria-label="Remove ${esc(f.name)}"><i data-lucide="x" width="12" height="12"></i></button>
      </li>`).join('');
    lucide.createIcons();
  }
  if (box) {
    const drop = $('[data-drop]', box), input = $('input[type=file]', box);
    input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('!border-blue-400', '!bg-blue-50'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('!border-blue-400', '!bg-blue-50'); }));
    drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));
    $('#metrics-list').addEventListener('click', e => { const b = e.target.closest('[data-remove]'); if (b) { files.splice(+b.dataset.remove, 1); changed(); } });
  }

  /* ---------- What the numbers show (computed only from the files) ---------- */
  function findings() {
    const out = [];
    const f = byKind('funnel');
    if (f) {
      const steps = f.rows.map(r => ({ ev: r.event, s: num(r.sessions) })).filter(x => x.s != null);
      const drops = steps.slice(1).map((x, i) => ({ from: steps[i], to: x, d: steps[i].s ? 1 - x.s / steps[i].s : 0 }))
        .filter(x => x.from.ev !== 'session_start').sort((a, b) => b.d - a.d).slice(0, 2);
      drops.forEach(x => out.push({ text: `<b>${fmt(x.d * 100, 1)}%</b> of sessions that reached “${esc(pretty(x.from.ev))}” didn't reach “${esc(pretty(x.to.ev))}”.`, src: f.name }));
    }
    const fe = byKind('form_errors');
    if (fe && fe.headers.includes('abandoned_after_error')) {
      const top = [...fe.rows].sort((a, b) => (num(b.abandoned_after_error) || 0) - (num(a.abandoned_after_error) || 0))[0];
      if (top) out.push({ text: `After a <b>${esc(top.field)}</b> field error (${esc(top.error)}), <b>${esc(top.abandoned_after_error)}</b> of checkouts were abandoned${top.pct_of_checkouts ? `. It happened in ${esc(top.pct_of_checkouts)} of checkouts` : ''}.`, src: fe.name });
      const common = [...fe.rows].sort((a, b) => (num(b.pct_of_checkouts) || 0) - (num(a.pct_of_checkouts) || 0))[0];
      if (common && common !== top) out.push({ text: `The most common error is <b>${esc(common.field)}</b> (${esc(common.error)}): ${esc(common.pct_of_checkouts)} of checkouts, ${esc(common.abandoned_after_error)} abandoned after it.`, src: fe.name });
    }
    const dv = byKind('devices');
    if (dv && dv.headers.includes('conversion_rate')) {
      const g = {};
      dv.rows.forEach(r => { const k = r.device_category, s = num(r.sessions) || 0; g[k] = g[k] || { s: 0, c: 0 }; g[k].s += s; g[k].c += s * (num(r.conversion_rate) || 0) / 100; });
      const total = Object.values(g).reduce((a, x) => a + x.s, 0);
      if (g.mobile && g.desktop) out.push({ text: `Phones bring <b>${fmt(g.mobile.s / total * 100)}%</b> of sessions but convert at <b>${fmt(g.mobile.c / g.mobile.s * 100, 1)}%</b>, against <b>${fmt(g.desktop.c / g.desktop.s * 100, 1)}%</b> on desktop.`, src: dv.name });
    }
    const pg = byKind('pages');
    if (pg && pg.headers.includes('avg_engagement_time')) {
      const top = [...pg.rows].sort((a, b) => (num(b.avg_engagement_time) || 0) - (num(a.avg_engagement_time) || 0))[0];
      if (top) out.push({ text: `People spend the longest on <b>${esc(top.page_title || top.page_path)}</b> (${esc(top.avg_engagement_time)} on average)${top.exit_rate ? `, and ${esc(top.exit_rate)} leave the site from there` : ''}.`, src: pg.name });
    }
    const tr = byKind('traffic');
    if (tr && tr.headers.includes('conversion_rate')) {
      const s = [...tr.rows].filter(r => num(r.conversion_rate) != null).sort((a, b) => num(b.conversion_rate) - num(a.conversion_rate));
      if (s.length > 1) out.push({ text: `<b>${esc(s[0].channel_group || s[0].source_medium)}</b> converts best (${esc(s[0].conversion_rate)}); <b>${esc(s.at(-1).channel_group || s.at(-1).source_medium)}</b> converts least (${esc(s.at(-1).conversion_rate)}).`, src: tr.name });
    }
    return out;
  }

  /* ---------- Analytics page ---------- */
  const card = (title, body, extra = '') => `<div class="bg-white border border-gray-200 rounded min-w-0">
    <div class="flex items-center justify-between gap-2 px-4 py-3 border-b border-gray-200 flex-wrap"><span class="text-sm text-gray-900" style="font-weight: 600;">${title}</span>${extra}</div>${body}</div>`;
  const srcTag = arg => { const m = typeof arg === 'string' ? fileMeta(cur().find(f => f.name === arg) || { name: arg, headers: [], rows: [] }) : fileMeta(arg);
    return `<span class="text-xs text-gray-400 inline-flex items-center gap-1 flex-wrap"><i data-lucide="sheet" width="11" height="11"></i><span>${esc(m.src)}</span><span aria-hidden="true">·</span><span>${esc(m.period)}</span><span aria-hidden="true">·</span><span>${esc(m.updated)}</span></span>`; };

  function table(f, sortKey) {
    let rows = f.rows;
    if (sortKey && f.headers.includes(sortKey)) rows = [...rows].sort((a, b) => (num(b[sortKey]) || 0) - (num(a[sortKey]) || 0));
    const isNum = h => rows.every(r => r[h] === '' || num(r[h]) != null);
    return `<div class="overflow-x-auto"><table class="w-full">
      <thead><tr class="border-b border-gray-100 bg-gray-50">${f.headers.map(h => `<th class="${isNum(h) ? 'text-right' : 'text-left'} text-xs text-gray-400 px-3 py-2 whitespace-nowrap" style="font-weight: 500;">${esc(pretty(h))}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr class="border-b border-gray-50">${f.headers.map(h => `<td class="${isNum(h) ? 'text-right tabular-nums' : 'text-left'} text-xs text-gray-700 px-3 py-2 whitespace-nowrap">${esc(r[h])}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  }

  function funnel(f) {
    const steps = f.rows.map(r => ({ ev: r.event, s: num(r.sessions) })).filter(x => x.s != null);
    const max = Math.max(...steps.map(x => x.s));
    let worst = -1, worstD = -1;
    steps.forEach((x, i) => { if (i > 1) { const d = 1 - x.s / steps[i - 1].s; if (d > worstD) { worstD = d; worst = i; } } });
    return `<div class="p-4 space-y-3">${steps.map((x, i) => {
      const d = i ? 1 - x.s / steps[i - 1].s : null;
      return `<div>
        <div class="flex items-baseline justify-between gap-2 text-xs mb-1"><span class="text-gray-700 truncate">${i + 1}. ${esc(pretty(x.ev))}</span>
          <span class="text-gray-500 tabular-nums whitespace-nowrap">${fmt(x.s)} · ${fmt(x.s / steps[0].s * 100, 1)}%</span></div>
        <div class="h-2.5 bg-gray-100 rounded-full overflow-hidden"><div class="h-full rounded-full ${i === worst ? 'bg-blue-700' : 'bg-blue-500'}" style="width: ${Math.max(x.s / max * 100, 0.8)}%"></div></div>
        ${d != null ? `<p class="text-xs mt-1 ${i === worst ? 'text-gray-800' : 'text-gray-400'}">${i === worst ? '<b>Biggest drop:</b> ' : ''}${fmt(d * 100, 1)}% didn't continue from the step before</p>` : ''}
      </div>`; }).join('')}</div>`;
  }

  /* =====================================================================
     Analytics page: glance, dig in, add more.
     Everything shown comes from the uploaded files (or the clearly labelled
     Sample data). Missing data shows a dash. Sessions, purchases and revenue
     are left out for now.
     ===================================================================== */
  const ST_KEY = 'kae.analytics-v1';
  const ST_DEF = { source: 'browser', sample: false, range: 28, compare: false, tab: 'struggle', activation: '', conversion: '', pins: {}, status: {}, by: {}, preview: 'normal', trend: 'active_users' };
  const st = (() => { try { return { ...ST_DEF, ...JSON.parse(localStorage.getItem(ST_KEY) || '{}') }; } catch (e) { return { ...ST_DEF }; } })();
  // A link like #/analytics?sample=1&state=failed&tab=who opens the page in sample mode (handy for demos and screenshots)
  (() => { const q = new URLSearchParams((location.hash.split('?')[1] || '')); if (q.get('sample') === '1') { st.sample = true; if (q.get('state')) st.preview = q.get('state'); if (q.get('tab')) st.tab = q.get('tab'); } })();
  const saveSt = () => { try { localStorage.setItem(ST_KEY, JSON.stringify(st)); } catch (e) {} };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ago = ts => { const m = Math.max(1, Math.round((Date.now() - ts) / 60000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  const mean = (rows, k) => { const v = rows.map(r => num(r[k])).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const groupSum = (rows, k, v = 'sessions') => { const g = {}; rows.forEach(r => { const key = r[k] || '(none)'; g[key] = (g[key] || 0) + (num(r[v]) || 0); }); return Object.entries(g).map(([name, s]) => ({ name, s })).sort((a, b) => b.s - a.s); };

  /* ---------- Sample data (invented, always labelled) ---------- */
  let _sample;
  function sampleFiles() {
    if (_sample) return _sample;
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const mk = (kind, title, headers, rows) => ({ name: kind + '_sample.csv', kind, title, sample: true, at: Date.now() - 2 * 3600e3, headers, rows: rows.map(r => Object.fromEntries(headers.map((h, i) => [h, String(r[i] ?? '')]))) });
    const end = new Date('2025-12-10T00:00:00'), daily = [];
    for (let i = 55; i >= 0; i--) {
      const d = new Date(end); d.setDate(end.getDate() - i);
      const users = 220 + Math.round(rnd() * 60) + (i < 28 ? 30 : 0), eng = 58 + rnd() * 6 + (i < 28 ? 2 : 0);
      daily.push([iso(d), users, Math.round(users * .6), Math.round(users * 1.3), Math.round(users * 1.3 * eng / 100), eng.toFixed(1) + '%', Math.round(70 + rnd() * 20) + 's']);
    }
    return (_sample = [
      mk('daily', 'Daily overview', ['date', 'active_users', 'new_users', 'sessions', 'engaged_sessions', 'engagement_rate', 'avg_engagement_time'], daily),
      mk('traffic', 'Traffic sources', ['channel_group', 'source_medium', 'users', 'sessions', 'engagement_rate', 'conversion_rate'], [
        ['Organic Search', 'google / organic', 3100, 4200, '64%', '3.4%'], ['Direct', '(direct) / (none)', 1900, 2500, '60%', '2.9%'], ['Paid Search', 'google / cpc', 1100, 1500, '55%', '2.2%'], ['Email', 'newsletter / email', 700, 900, '70%', '4.6%'], ['Social', 'instagram / social', 500, 700, '48%', '1.1%']]),
      mk('devices', 'Devices', ['device_category', 'browser', 'sessions', 'engagement_rate', 'conversion_rate'], [
        ['mobile', 'Safari', 3400, '58%', '1.9%'], ['mobile', 'Chrome', 1900, '56%', '1.7%'], ['desktop', 'Chrome', 2300, '66%', '4.1%'], ['desktop', 'Safari', 800, '65%', '3.8%'], ['tablet', 'Safari', 400, '61%', '2.8%']]),
      mk('geo', 'Locations', ['country', 'region', 'sessions'], [['United States', 'California', 2600], ['United States', 'Texas', 1500], ['Canada', 'Ontario', 900], ['United Kingdom', 'England', 800], ['Australia', 'New South Wales', 400]]),
      mk('pages', 'Pages', ['page_path', 'page_title', 'views', 'users', 'avg_engagement_time', 'exit_rate'], [['/', 'Home', 5200, 3400, '41s', '32%'], ['/shop', 'Shop', 3600, 2400, '64s', '28%'], ['/cart', 'Cart', 1500, 1100, '52s', '41%'], ['/checkout', 'Checkout', 1100, 900, '95s', '47%']]),
      mk('products', 'Products', ['item_name', 'item_variant', 'item_views', 'add_to_carts'], [['Everyday kibble', '2 kg', 2100, 330], ['Salmon treats', '200 g', 1700, 250], ['Chew toy', 'Blue', 900, 90]]),
      mk('funnel', 'Checkout funnel', ['step', 'event', 'sessions'], [[1, 'session_start', 8000], [2, 'view_item', 4300], [3, 'add_to_cart', 1400], [4, 'begin_checkout', 900], [5, 'add_shipping_info', 600], [6, 'add_payment_info', 480], [7, 'purchase', 310]]),
      mk('form_errors', 'Checkout form errors', ['field', 'error', 'event_count', 'sessions_affected', 'pct_of_checkouts', 'abandoned_after_error'], [
        ['phone', 'wrong_format', 120, 96, '20%', '37%'], ['zip', 'not_5_digits', 40, 35, '7%', '21%'], ['state', 'empty', 60, 52, '11%', '46%'], ['email', 'empty', 20, 20, '4%', '14%']]),
      mk('retention', 'Retention by sign-up month', ['signup_month', 'users', 'week_1', 'week_4'], [['2025-09', 420, '38%', '17%'], ['2025-10', 510, '41%', '19%'], ['2025-11', 560, '43%', '21%']]),
      mk('complaints', 'Main complaints', ['complaint', 'mentions', 'source'], [['Couldn’t tell what phone format was wanted', 31, 'Support inbox (sample)'], ['Delivery estimate unclear', 22, 'Support inbox (sample)'], ['Promo code field hard to find', 14, 'Support inbox (sample)']]),
    ]);
  }
  // The files the page is showing right now (real ones, or sample, or a sample state preview)
  function cur() {
    if (!st.sample) return st.source === 'shared' ? sharedFiles() : files;
    const all = sampleFiles(), p = st.preview;
    if (p === 'empty') return [];
    if (p === 'one') return all.filter(f => f.kind === 'traffic');
    if (p === 'thin') return all.map(f => f.kind === 'daily' ? { ...f, rows: f.rows.slice(-3) } : { ...f, rows: f.rows.slice(0, 1) });
    if (p === 'noerrors') return all.map(f => f.kind === 'form_errors' ? { ...f, rows: [] } : f);
    return all;
  }

  /* ---------- Date range ---------- */
  function dailyRange() {
    const f = byKind('daily'); if (!f) return { rows: [], prev: [] };
    const all = f.rows.filter(r => r.date).sort((a, b) => a.date < b.date ? -1 : 1);
    if (!all.length) return { rows: [], prev: [] };
    const n = +st.range; if (!n) return { rows: all, prev: [] };
    const end = new Date(all.at(-1).date + 'T00:00:00');
    const s = new Date(end); s.setDate(end.getDate() - (n - 1));
    const ps = new Date(s); ps.setDate(s.getDate() - n);
    const a = iso(s), b = iso(ps), prev = all.filter(r => r.date >= b && r.date < a);
    return { rows: all.filter(r => r.date >= a), prev: prev.length >= n ? prev : [] };
  }
  const engRate = rows => { const e = sum(rows, 'engaged_sessions'), s = sum(rows, 'sessions'); return s && rows.some(r => r.engaged_sessions) ? e / s * 100 : mean(rows, 'engagement_rate'); };
  const compareOk = () => +st.range > 0 && dailyRange().prev.length > 0;

  /* ---------- The data layer: every number carries its source, its period and its update time ---------- */
  const niceDate = d => { const t = new Date(d + 'T00:00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const span = dates => { const d = dates.filter(Boolean).sort(); return d.length ? (d[0] === d.at(-1) ? niceDate(d[0]) : `${niceDate(d[0])} – ${niceDate(d.at(-1))}`) : ''; };
  function fileMeta(f) {
    const dated = f.headers && f.headers.includes('date') && f.rows && f.rows.length;
    return { src: f.name, period: dated ? span(f.rows.map(r => r.date)) : 'whole export', at: f.at || null, sample: !!f.sample,
      updated: f.at ? (f.sample ? 'sample, ' : '') + 'updated ' + ago(f.at) : 'uploaded earlier' };
  }
  // Provenance for one number. rows = the dated rows it was computed from (for numbers that follow the date range).
  const prov = (f, rows) => { const m = fileMeta(f); if (rows && rows.length && f.headers.includes('date')) m.period = span(rows.map(r => r.date)); return { src: m.src, period: m.period, updated: m.updated, at: m.at, sample: m.sample }; };
  const provLine = m => `${m.src} · ${m.period} · ${m.updated}`;

  /* ---------- Numbers shown on the cards and in "Add metric" ---------- */
  function derive() {
    const T = byKind('traffic'), D = byKind('devices'), G = byKind('geo'), F = byKind('funnel'), E = byKind('form_errors'), P = byKind('pages'), PR = byKind('products'), R = byKind('retention'), C = byKind('complaints');
    const r = dailyRange(), d = {};
    const pct = (n, t) => t ? fmt(n / t * 100, 1) + '%' : null;
    if (T && T.rows.length) {
      const g = groupSum(T.rows, T.headers.includes('channel_group') ? 'channel_group' : 'source_medium'), tot = g.reduce((a, x) => a + x.s, 0);
      if (tot) d.topSource = { value: g[0].name, note: pct(g[0].s, tot) + ' of sessions', ...prov(T) };
      const best = [...T.rows].filter(x => num(x.conversion_rate) != null).sort((a, b) => num(b.conversion_rate) - num(a.conversion_rate))[0];
      if (best) d.bestSource = { value: best.channel_group || best.source_medium, note: best.conversion_rate + ' conversion rate', ...prov(T) };
    }
    if (D && D.rows.length) {
      const g = groupSum(D.rows, 'device_category'), tot = g.reduce((a, x) => a + x.s, 0), m = g.find(x => /mobile|phone/i.test(x.name));
      if (tot && m) d.phone = { value: pct(m.s, tot), note: 'of sessions are on phones', ...prov(D) };
      if (D.headers.includes('browser')) { const b = groupSum(D.rows, 'browser'); if (tot && b[0]) d.topBrowser = { value: b[0].name, note: pct(b[0].s, tot) + ' of sessions', ...prov(D) }; }
    }
    if (G && G.rows.length) {
      const g = groupSum(G.rows, 'country'), tot = g.reduce((a, x) => a + x.s, 0);
      if (tot) d.topCountry = { value: g[0].name, note: pct(g[0].s, tot) + ' of sessions', ...prov(G) };
    }
    if (r.rows.length >= 7 && r.rows.some(x => num(x.active_users) != null)) {
      const v = mean(r.rows, 'active_users'), pv = r.prev.length ? mean(r.prev, 'active_users') : null;
      d.visitors = { value: fmt(v), note: 'a day, on average', cur: v, prev: pv, ...prov(byKind('daily'), r.rows) };
      const e = engRate(r.rows); if (e != null) d.engRate = { value: fmt(e, 1) + '%', note: 'of visits were engaged', cur: e, prev: r.prev.length ? engRate(r.prev) : null, pts: true, ...prov(byKind('daily'), r.rows) };
      const t = mean(r.rows, 'avg_engagement_time'); if (t != null) d.engTime = { value: fmt(t) + 's', note: 'average of daily values', ...prov(byKind('daily'), r.rows) };
    }
    if (F && F.rows.length > 1) {
      const steps = F.rows.map(x => ({ ev: x.event, s: num(x.sessions) })).filter(x => x.s != null);
      const rate = ev => { const x = steps.find(y => y.ev === ev); return x && steps[0].s ? fmt(x.s / steps[0].s * 100, 1) + '%' : null; };
      if (st.activation && rate(st.activation)) d.act = { value: rate(st.activation), note: 'reached “' + pretty(st.activation) + '”', ...prov(F) };
      if (st.conversion && rate(st.conversion)) d.conv = { value: rate(st.conversion), note: 'reached “' + pretty(st.conversion) + '”', ...prov(F) };
      const drops = steps.slice(1).map((x, i) => ({ from: steps[i], to: x, d: steps[i].s ? 1 - x.s / steps[i].s : 0 })).filter(x => x.from.ev !== 'session_start').sort((a, b) => b.d - a.d)[0];
      if (drops) d.drop = { value: fmt(drops.d * 100, 1) + '%', note: pretty(drops.from.ev) + ' → ' + pretty(drops.to.ev), ...prov(F) };
    }
    if (PR && PR.rows.length) {
      const v = sum(PR.rows, 'item_views'), a = sum(PR.rows, 'add_to_carts');
      if (v) d.atc = { value: fmt(a / v * 100, 1) + '%', note: 'of product views added to cart', ...prov(PR) };
      const top = [...PR.rows].sort((x, y) => (num(y.item_views) || 0) - (num(x.item_views) || 0))[0];
      if (top) d.topProduct = { value: top.item_name, note: fmt(num(top.item_views)) + ' views', ...prov(PR) };
    }
    if (E && E.rows.length) {
      d.formErr = { value: fmt(sum(E.rows, 'event_count')), note: 'form errors in this period', ...prov(E) };
      const w = errorsList()[0]; if (w) d.worstErr = { value: pretty(w.field), note: w.sev + ' · ' + fmt(w.affected) + ' people', ...prov(E) };
    }
    if (P && P.rows.length && P.headers.includes('exit_rate')) {
      const top = [...P.rows].sort((a, b) => (num(b.exit_rate) || 0) - (num(a.exit_rate) || 0))[0];
      if (top) d.exitPage = { value: top.page_title || top.page_path, note: top.exit_rate + ' leave from here', ...prov(P) };
    }
    if (R && R.rows.length && R.headers.includes('week_4')) {
      const u = sum(R.rows, 'users'); if (u) d.ret4 = { value: fmt(R.rows.reduce((a, x) => a + (num(x.users) || 0) * (num(x.week_4) || 0), 0) / u, 1) + '%', note: 'still active after 4 weeks', ...prov(R) };
    }
    if (C && C.rows.length) { const top = [...C.rows].sort((a, b) => (num(b.mentions) || 0) - (num(a.mentions) || 0))[0]; if (top) d.topComplaint = { value: top.complaint, note: fmt(num(top.mentions)) + ' mentions', ...prov(C) }; }
    return d;
  }

  /* ---------- Errors (one real source today: checkout form errors) ---------- */
  const SEV = ['Critical', 'High', 'Medium', 'Low'];
  const sevOf = lost => lost >= 40 ? 'Critical' : lost >= 30 ? 'High' : lost >= 20 ? 'Medium' : 'Low';
  function errorsList() {
    const E = byKind('form_errors'); if (!E) return [];
    return E.rows.map(r => {
      const lost = num(r.abandoned_after_error);
      return { id: r.field, field: r.field, err: r.error, count: num(r.event_count), affected: num(r.sessions_affected), share: r.pct_of_checkouts, lost, sev: lost == null ? 'Low' : sevOf(lost), src: E.name };
    }).sort((a, b) => SEV.indexOf(a.sev) - SEV.indexOf(b.sev) || (b.affected || 0) - (a.affected || 0));
  }
  const SEV_CLS = { Critical: 'bg-gray-900 text-white', High: 'bg-gray-200 text-gray-900', Medium: 'bg-gray-100 text-gray-700', Low: 'bg-white border border-gray-200 text-gray-500' };
  const sevBadge = s => `<span class="inline-block text-[11px] rounded px-1.5 py-0.5 ${SEV_CLS[s]}">${s}</span>`;
  const STATUSES = ['New', 'Checking', 'Resolved', 'Ignored'];

  /* ---------- Add metric catalog ---------- */
  const OFF = 'Left out for now';
  const GROUPS = ['Acquisition', 'Audience', 'Behaviour', 'Product use', 'Retention and money', 'Experience and quality', 'Voice of customer'];
  const CATALOG = [
    ['Acquisition', 'Top traffic source', 'topSource'], ['Acquisition', 'Best-converting source', 'bestSource'], ['Acquisition', 'Campaign performance', null, 'Google Ads'], ['Acquisition', 'Cost to win a customer', null, OFF],
    ['Audience', 'Phone share', 'phone'], ['Audience', 'Top country', 'topCountry'], ['Audience', 'Top browser', 'topBrowser'], ['Audience', 'Visitors per day', 'visitors'],
    ['Behaviour', 'Engagement rate', 'engRate'], ['Behaviour', 'Time engaged per day', 'engTime'], ['Behaviour', 'Page people leave most', 'exitPage'], ['Behaviour', 'Rage clicks', null, 'Hotjar'], ['Behaviour', 'Dead clicks', null, 'Hotjar'],
    ['Product use', 'Activation rate', 'act'], ['Product use', 'Conversion rate', 'conv'], ['Product use', 'Add-to-cart rate', 'atc'], ['Product use', 'Most viewed product', 'topProduct'], ['Product use', 'Feature adoption', null, 'Mixpanel'],
    ['Retention and money', 'Retention after 4 weeks', 'ret4'], ['Retention and money', 'Repeat purchase rate', null, 'Stripe'], ['Retention and money', 'Revenue', null, OFF], ['Retention and money', 'Order value', null, OFF], ['Retention and money', 'Lifetime value', null, OFF],
    ['Experience and quality', 'Form errors', 'formErr'], ['Experience and quality', 'Worst form error', 'worstErr'], ['Experience and quality', 'Page speed', null, 'PageSpeed Insights'], ['Experience and quality', 'JavaScript errors', null, 'Sentry'],
    ['Voice of customer', 'Satisfaction score', null, 'a survey tool'], ['Voice of customer', 'Top complaint', 'topComplaint'], ['Voice of customer', 'Support tickets', null, 'Zendesk'],
  ].map(([group, label, key, tool]) => ({ group, label, key, tool, id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-') }));

  /* ---------- Small pieces ---------- */
  const chg = (c, p, o = {}) => {
    if (!st.compare) return '';
    if (c == null || p == null || !p) return '<p class="text-xs text-gray-400">No earlier period</p>';
    const diff = o.pts ? c - p : (c - p) / p * 100;
    if (Math.abs(diff) < 0.05) return '<p class="text-xs text-gray-500">No change</p>';
    const up = diff > 0, better = up === (o.good !== 'down');
    return `<p class="text-xs inline-flex items-center gap-1 ${better ? 'text-green-700' : 'text-red-700'}"><i data-lucide="${up ? 'trending-up' : 'trending-down'}" width="12" height="12"></i>${up ? '+' : '−'}${fmt(Math.abs(diff), 1)}${o.pts ? ' pts' : '%'} · ${better ? 'better' : 'worse'}</p>`;
  };
  const connect = tool => tool === '__choose' ? '<span class="text-xs text-gray-400">Choose a step inside</span>' : tool === OFF ? `<span class="text-xs text-gray-400">${OFF}</span>` : `<span class="text-xs text-blue-600 underline decoration-dotted" title="Connectors arrive in a later step">Connect ${esc(tool)}</span>`;
  const stat = (label, m, tool, o = {}) => `<div class="min-w-0"><p class="text-xs text-gray-500 truncate">${esc(label)}</p>
    <p class="text-lg text-gray-900 tabular-nums truncate" style="font-weight: 600;" ${m ? `title="${esc(m.value + ' · ' + provLine(m))}"` : ''}>${m ? esc(m.value) : '—'}</p>
    <p class="text-xs text-gray-400 truncate">${m ? esc(m.note) : tool ? connect(tool) : 'Not in your files'}</p>${m && m.cur != null ? chg(m.cur, m.prev, { pts: m.pts, good: o.good }) : m && st.compare ? '<p class="text-xs text-gray-400">No earlier period</p>' : ''}</div>`;
  const note = (icon, text) => `<div class="px-4 py-8 text-center"><i data-lucide="${icon}" width="18" height="18" class="text-gray-300 mx-auto mb-2"></i><p class="text-sm text-gray-500 max-w-[420px] mx-auto">${text}</p></div>`;
  const thin = what => note('hourglass', `Not enough data yet. ${what}`);
  const select = (attr, val, opts, label) => `<select ${attr} aria-label="${esc(label)}" class="border border-gray-200 rounded px-2 py-1 text-xs bg-white text-gray-700">${opts.map(o => `<option value="${esc(o.id)}" ${o.id === val ? 'selected' : ''} ${o.ok === false ? 'disabled' : ''}>${esc(o.label)}${o.ok === false ? ' (not in your files)' : ''}</option>`).join('')}</select>`;
  const breakBy = (panel, opts, def) => {
    let v = st.by[panel] || def; if (!(opts.find(o => o.id === v) || {}).ok) v = (opts.find(o => o.ok) || opts[0]).id;
    return { v, html: `<label class="text-xs text-gray-500 flex items-center gap-2">Break down by ${select(`data-by="${panel}"`, v, opts, 'Break down by')}</label>` };
  };

  /* ---------- Panels ---------- */
  function dimRows(kind) {
    const mk = (rows, key, label) => groupSum(rows, key).map(g => { const sub = rows.filter(r => (r[key] || '(none)') === g.name); const w = k => { const v = sub.filter(r => num(r[k]) != null); const t = v.reduce((a, r) => a + (num(r.sessions) || 0), 0); return t ? v.reduce((a, r) => a + (num(r.sessions) || 0) * num(r[k]), 0) / t : null; }; return { name: g.name, s: g.s, eng: w('engagement_rate'), conv: w('conversion_rate') }; });
    const T = byKind('traffic'), D = byKind('devices'), G = byKind('geo');
    if (kind === 'source' && T) return mk(T.rows, T.headers.includes('channel_group') ? 'channel_group' : 'source_medium');
    if (kind === 'device' && D) return mk(D.rows, 'device_category');
    if (kind === 'browser' && D && D.headers.includes('browser')) return mk(D.rows, 'browser');
    if (kind === 'location' && G) return groupSum(G.rows, 'country').map(g => ({ name: g.name, s: g.s, eng: null, conv: null }));
    return null;
  }
  function dimTable(rows, srcName) {
    const tot = rows.reduce((a, x) => a + x.s, 0), hasE = rows.some(x => x.eng != null), hasC = rows.some(x => x.conv != null);
    return `<div class="overflow-x-auto"><table class="w-full"><caption class="sr-only">Breakdown from ${esc(srcName)}</caption>
      <thead><tr class="border-b border-gray-100 bg-gray-50"><th class="text-left text-xs text-gray-400 px-3 py-2" style="font-weight: 500;">Name</th><th class="text-right text-xs text-gray-400 px-3 py-2" style="font-weight: 500;">Share of sessions</th>${hasE ? '<th class="text-right text-xs text-gray-400 px-3 py-2" style="font-weight: 500;">Engagement rate</th>' : ''}${hasC ? '<th class="text-right text-xs text-gray-400 px-3 py-2" style="font-weight: 500;">Conversion rate</th>' : ''}</tr></thead>
      <tbody>${rows.slice(0, 10).map(x => `<tr class="border-b border-gray-50"><td class="text-xs text-gray-700 px-3 py-2">${esc(pretty(x.name))}</td><td class="text-right text-xs text-gray-700 px-3 py-2 tabular-nums">${tot ? fmt(x.s / tot * 100, 1) + '%' : '—'}</td>${hasE ? `<td class="text-right text-xs text-gray-700 px-3 py-2 tabular-nums">${x.eng == null ? '—' : fmt(x.eng, 1) + '%'}</td>` : ''}${hasC ? `<td class="text-right text-xs text-gray-700 px-3 py-2 tabular-nums">${x.conv == null ? '—' : fmt(x.conv, 1) + '%'}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
  }
  const have = (k, c) => { const f = byKind(k); return !!(f && (!c || f.headers.includes(c))); };

  function panelWho() {
    const daily = byKind('daily'), r = dailyRange();
    const SER = [{ key: 'active_users', label: 'Visitors' }, { key: 'new_users', label: 'New visitors' }, { key: 'engagement_rate', label: 'Engagement rate' }].filter(s => daily && daily.headers.includes(s.key));
    const trend = !daily ? note('line-chart', 'No daily numbers yet. Upload a daily overview file to see the trend.') : r.rows.length < 7 ? thin('A trend needs at least 7 days.')
      : card('Trend', `<div class="relative px-3 pt-3 pb-1" id="an-trend"></div>`, `<div class="flex gap-1">${SER.map(s => `<button type="button" data-trend="${s.key}" class="text-xs border rounded px-2.5 py-1">${esc(s.label)}</button>`).join('')}</div>`);
    const b = breakBy('who', [{ id: 'source', label: 'Traffic source', ok: have('traffic') }, { id: 'device', label: 'Device', ok: have('devices', 'device_category') }, { id: 'browser', label: 'Browser', ok: have('devices', 'browser') }, { id: 'location', label: 'Location', ok: have('geo') }], 'source');
    const rows = dimRows(b.v), srcName = { source: 'traffic', device: 'devices', browser: 'devices', location: 'geo' }[b.v];
    const f = byKind(srcName);
    const tbl = !rows ? note('table', 'This breakdown needs a file we don’t have yet.') : !rows.length || rows.reduce((a, x) => a + x.s, 0) === 0 ? thin('This file has no rows to break down.')
      : card('Who is coming', dimTable(rows, f.name), `<span class="flex items-center gap-3 flex-wrap">${b.html}${srcTag(f.name)}</span>`) + `<p class="text-xs text-gray-400 px-1">Drop-off and errors by ${esc(b.v)} need a tool that records them per visitor.</p>`;
    return trend + tbl;
  }
  function panelDo() {
    const F = byKind('funnel');
    const b = breakBy('do', [{ id: 'funnel', label: 'Funnel step', ok: !!F }, { id: 'product', label: 'Product', ok: have('products', 'item_views') }], 'funnel');
    let body;
    if (b.v === 'product') {
      const P = byKind('products');
      body = !P.rows.length ? thin('The products file has no rows.') : card('Products', `<div class="overflow-x-auto"><table class="w-full"><thead><tr class="border-b border-gray-100 bg-gray-50"><th class="text-left text-xs text-gray-400 px-3 py-2" style="font-weight: 500;">Product</th><th class="text-right text-xs text-gray-400 px-3 py-2" style="font-weight: 500;">Views</th><th class="text-right text-xs text-gray-400 px-3 py-2" style="font-weight: 500;">Added to cart</th><th class="text-right text-xs text-gray-400 px-3 py-2" style="font-weight: 500;">Add-to-cart rate</th></tr></thead><tbody>${P.rows.map(x => `<tr class="border-b border-gray-50"><td class="text-xs text-gray-700 px-3 py-2">${esc(x.item_name)}${x.item_variant ? ` <span class="text-gray-400">· ${esc(x.item_variant)}</span>` : ''}</td><td class="text-right text-xs tabular-nums px-3 py-2">${fmt(num(x.item_views))}</td><td class="text-right text-xs tabular-nums px-3 py-2">${fmt(num(x.add_to_carts))}</td><td class="text-right text-xs tabular-nums px-3 py-2">${num(x.item_views) ? fmt(num(x.add_to_carts) / num(x.item_views) * 100, 1) + '%' : '—'}</td></tr>`).join('')}</tbody></table></div><p class="text-xs text-gray-400 px-4 py-2">Errors per product need a tool that records them.</p>`, `<span class="flex items-center gap-3 flex-wrap">${b.html}${srcTag(P.name)}</span>`);
    } else if (!F) body = note('filter', 'No funnel yet. Upload an ecommerce funnel file to see where people drop off.');
    else if (F.rows.length < 2) body = thin('A funnel needs at least two steps.');
    else {
      const steps = F.rows.map(x => x.event).filter(e => e && e !== F.rows[0].event);
      const opt = [{ id: '', label: 'Not chosen yet' }, ...steps.map(e => ({ id: e, label: pretty(e) }))];
      body = `<div class="bg-white border border-gray-200 rounded px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2"><label class="text-xs text-gray-500 flex items-center gap-2">Which step counts as activation? ${select('data-act', st.activation, opt, 'Activation step')}</label><label class="text-xs text-gray-500 flex items-center gap-2">Which step counts as conversion? ${select('data-conv', st.conversion, opt, 'Conversion step')}</label><span class="text-xs text-gray-400">Rates stay a dash until you choose.</span></div>` + card('Checkout funnel', funnel(F), `<span class="flex items-center gap-3 flex-wrap">${b.html}${srcTag(F.name)}</span>`);
    }
    return body;
  }
  function panelStruggle() {
    const E = byKind('form_errors'), P = byKind('pages');
    const b = breakBy('struggle', [{ id: 'error', label: 'Error', ok: !!E }, { id: 'page', label: 'Page', ok: have('pages', 'exit_rate') }], 'error');
    if (b.v === 'page') return card('Pages people leave', table({ headers: ['page_path', 'page_title', 'views', 'exit_rate'].filter(h => P.headers.includes(h)), rows: P.rows }, 'exit_rate'), `<span class="flex items-center gap-3 flex-wrap">${b.html}${srcTag(P.name)}</span>`);
    if (!E) return note('triangle-alert', 'No error data yet. Upload a form-errors file, or connect a tool that records errors.');
    const list = errorsList();
    if (!list.length) return card('Errors', note('circle-check', 'No errors in this period.'), `<span class="flex items-center gap-3 flex-wrap">${b.html}${srcTag(E.name)}</span>`);
    const th = (t, r) => `<th class="${r ? 'text-right' : 'text-left'} text-xs text-gray-400 px-3 py-2 whitespace-nowrap" style="font-weight: 500;">${t}</th>`;
    return card('Errors', `<div class="overflow-x-auto"><table class="w-full" style="min-width: 760px;"><caption class="sr-only">Errors sorted by severity</caption><thead><tr class="border-b border-gray-100 bg-gray-50">${th('Severity')}${th('Error')}${th('Page')}${th('People affected', 1)}${th('Device')}${th('Last seen')}${th('Status')}</tr></thead>
      <tbody>${list.map(e => `<tr class="border-b border-gray-50 align-top"><td class="px-3 py-2.5">${sevBadge(e.sev)}</td>
        <td class="px-3 py-2.5 max-w-[320px]"><button type="button" data-err="${esc(e.id)}" class="text-left rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"><span class="block text-sm text-gray-900" style="font-weight: 500;">${esc(pretty(e.field))}: ${esc(e.err)}</span><span class="block text-xs text-gray-500 mt-0.5">Seen ${fmt(e.count)} times. ${e.lost != null ? fmt(e.lost) + '% of those people left after it.' : ''}</span></button></td>
        <td class="text-xs text-gray-700 px-3 py-2.5">Checkout <span class="text-gray-400">(form)</span></td><td class="text-right text-xs tabular-nums text-gray-700 px-3 py-2.5">${fmt(e.affected)}</td><td class="text-xs text-gray-400 px-3 py-2.5">—</td><td class="text-xs text-gray-400 px-3 py-2.5">—</td>
        <td class="px-3 py-2.5">${select(`data-status="${esc(e.id)}"`, st.status[e.id] || 'New', STATUSES.map(s => ({ id: s, label: s })), 'Status of ' + e.field)}</td></tr>`).join('')}</tbody></table></div>
      <p class="text-xs text-gray-400 px-4 py-3 border-t border-gray-100">Type: form error. Severity is set by how many affected people left: Critical 40%+, High 30–39%, Medium 20–29%, Low under 20%. Device, last seen and source need a tool that records them.</p>`, `<span class="flex items-center gap-3 flex-wrap">${b.html}${srcTag(E.name)}</span>`);
  }
  function panelBack() {
    const R = byKind('retention'), C = byKind('complaints');
    const b = breakBy('back', [{ id: 'retention', label: 'Sign-up month', ok: !!R }, { id: 'complaints', label: 'Complaints', ok: !!C }], 'retention');
    if (!R && !C) return note('repeat', `Nothing about people coming back yet. Upload a retention or complaints CSV, or connect ${connect('Stripe').replace(/<[^>]+>/g, '')} or Shopify.`);
    if (b.v === 'complaints') return card('Main complaints', C.rows.length ? `<ul class="divide-y divide-gray-50">${[...C.rows].sort((x, y) => (num(y.mentions) || 0) - (num(x.mentions) || 0)).map(x => `<li class="px-4 py-3 flex items-start gap-3"><p class="flex-1 text-sm text-gray-700">${esc(x.complaint)}</p><span class="text-xs text-gray-500 tabular-nums whitespace-nowrap">${fmt(num(x.mentions))} mentions</span></li>`).join('')}</ul>` : thin('No complaints in the file.'), `<span class="flex items-center gap-3 flex-wrap">${b.html}${srcTag(C.name)}</span>`);
    return card('Retention by sign-up month', R.rows.length ? table({ headers: R.headers, rows: R.rows }, null) : thin('No rows in the retention file.'), `<span class="flex items-center gap-3 flex-wrap">${b.html}${srcTag(R.name)}</span>`);
  }
  const panelWorth = () => card('What it’s worth', note('eye-off', 'Revenue, order value and cost to win a customer are left out for now.'));

  const TABS = [
    { id: 'who', title: 'Who’s coming', icon: 'users', panel: panelWho, stats: d => [['Visitors', d.visitors, null, {}], ['Top source', d.topSource, 'Google Analytics'], ['Phone share', d.phone, 'Google Analytics']] },
    { id: 'do', title: 'What they do', icon: 'mouse-pointer-click', panel: panelDo, stats: d => [['Activation rate', d.act, '__choose', {}], ['Conversion rate', d.conv, '__choose', {}], ['Biggest drop', d.drop, 'Google Analytics', { good: 'down' }]] },
    { id: 'struggle', title: 'Where they struggle', icon: 'triangle-alert', panel: panelStruggle, stats: d => [['Form errors', d.formErr, 'Google Analytics', { good: 'down' }], ['Rage and dead clicks', null, 'Hotjar'], ['Page speed', null, 'PageSpeed Insights']] },
    { id: 'back', title: 'Do they come back', icon: 'repeat', panel: panelBack, stats: d => [['Retention', d.ret4, null, {}], ['Repeat purchases', null, 'Stripe'], ['Satisfaction', null, 'a survey tool']] },
    { id: 'worth', title: 'What it’s worth', icon: 'wallet', panel: panelWorth, stats: () => [['Revenue', null, OFF], ['Order value', null, OFF], ['Cost to win a customer', null, OFF]] },
  ];

  /* ---------- Trend chart (one series, one axis) ---------- */
  function drawTrend() {
    const host = $('#an-trend'); const f = byKind('daily');
    if (!host || !f) return;
    const SER = [{ key: 'active_users', label: 'Visitors', f: v => fmt(v), unit: '' }, { key: 'new_users', label: 'New visitors', f: v => fmt(v), unit: '' }, { key: 'engagement_rate', label: 'Engagement rate', f: v => fmt(v, 1) + '%', unit: '%' }].filter(s => f.headers.includes(s.key));
    const ser = SER.find(s => s.key === st.trend) || SER[0]; if (!ser) return;
    const pts = dailyRange().rows.map(r => ({ d: r.date, v: num(r[ser.key]) })).filter(p => p.v != null);
    if (pts.length < 2) { host.innerHTML = ''; return; }
    const W = Math.max(host.clientWidth, 260), H = 200, L = 44, R = 12, T = 12, B = 26;
    const maxV = Math.max(...pts.map(p => p.v)) || 1;
    const step = Math.pow(10, Math.floor(Math.log10(maxV))); const top = Math.ceil(maxV / step) * step;
    const x = i => L + (pts.length < 2 ? 0 : i / (pts.length - 1) * (W - L - R));
    const y = v => T + (1 - v / top) * (H - T - B);
    const ticks = [0, .25, .5, .75, 1].map(t => t * top);
    const dateLbl = d => { const t = new Date(d + 'T00:00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
    const xIdx = [0, Math.round((pts.length - 1) / 3), Math.round((pts.length - 1) * 2 / 3), pts.length - 1];
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    host.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(ser.label)} per day" class="block overflow-visible">
      ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#f3f4f6"/><text x="${L - 6}" y="${y(t) + 3}" text-anchor="end" font-size="10" fill="#9ca3af">${fmt(t)}${ser.unit}</text>`).join('')}
      ${xIdx.map(i => `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}" font-size="10" fill="#9ca3af">${esc(dateLbl(pts[i].d))}</text>`).join('')}
      <path d="${line}L${x(pts.length - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="#2563eb" opacity="0.06"/>
      <path d="${line}" fill="none" stroke="#2563eb" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <g id="an-hover" style="display:none"><line y1="${T}" y2="${H - B}" stroke="#9ca3af" stroke-dasharray="3 3"/><circle r="4.5" fill="#2563eb" stroke="#fff" stroke-width="2"/></g>
      <rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent" id="an-hit"/>
    </svg><div id="an-tip" class="hidden absolute pointer-events-none bg-gray-900 text-white text-xs rounded px-2 py-1 whitespace-nowrap"></div>`;
    const hit = $('#an-hit', host), g = $('#an-hover', host), tip = $('#an-tip', host);
    const move = e => {
      const r = hit.getBoundingClientRect();
      const i = Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - r.left) / r.width * (pts.length - 1))));
      g.style.display = ''; g.querySelector('line').setAttribute('x1', x(i)); g.querySelector('line').setAttribute('x2', x(i));
      g.querySelector('circle').setAttribute('cx', x(i)); g.querySelector('circle').setAttribute('cy', y(pts[i].v));
      tip.innerHTML = `${esc(dateLbl(pts[i].d))} · <b>${esc(ser.f(pts[i].v))}</b> ${esc(ser.label.toLowerCase())}`;
      tip.classList.remove('hidden');
      tip.style.left = Math.min(Math.max(x(i) - tip.offsetWidth / 2, 0), W - tip.offsetWidth) + 'px'; tip.style.top = Math.max(y(pts[i].v) - 34, 0) + 'px';
    };
    hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', () => { g.style.display = 'none'; tip.classList.add('hidden'); });
    $$('[data-trend]').forEach(b => { const on = b.dataset.trend === ser.key; b.className = `text-xs border rounded px-2.5 py-1 ${on ? 'bg-blue-50 border-blue-200 text-blue-600' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`; b.setAttribute('aria-pressed', on); });
  }


  /* ---------- Shared storage on the agent computer (gaji) ---------- */
  const SH_KEY = 'kae.analytics-shared-v1';
  const AGENT = String(window.KAE_AGENT_URL || '').trim().replace(/\/+$/, '');
  let shared = (() => { try { return JSON.parse(localStorage.getItem(SH_KEY) || 'null') || { files: [], site: '' }; } catch (e) { return { files: [], site: '' }; } })();
  let sync = { mode: '', busy: false, msg: '', err: '' }, syncPass = '';  // the password stays in memory only, never saved
  const wsSite = () => { const v = (localStorage.getItem('kae.product') || '').trim().toLowerCase(); try { return (new URL(v.includes('://') ? v : 'http://' + v).hostname || '').replace(/^www\./, ''); } catch (e) { return ''; } };
  const sharedFiles = () => shared.site && shared.site === wsSite() ? shared.files : [];
  function syncStrip() {
    if (!AGENT || st.sample) return '';
    const site = wsSite(), nS = sharedFiles().length, nL = files.length, at = nS ? Math.max(...sharedFiles().map(f => f.at || 0)) : 0;
    const seg = (id, label, sub, off) => `<label class="inline-flex items-center gap-1.5 text-xs ${off ? 'text-gray-400' : 'text-gray-700'}"><input type="radio" name="an-src" data-source value="${id}" ${st.source === id ? 'checked' : ''} ${off ? 'disabled' : ''}> ${label} <span class="text-gray-400">${sub}</span></label>`;
    const btn = (k, label, off) => `<button type="button" data-sync="${k}" ${off ? 'disabled' : ''} class="text-xs border rounded px-3 py-1.5 ${off ? 'border-gray-100 text-gray-300 cursor-not-allowed' : 'border-gray-200 text-gray-700 hover:bg-gray-50 bg-white'}">${label}</button>`;
    return `<div role="group" aria-label="Where these numbers are stored" class="bg-white border border-gray-200 rounded px-3 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
      <span class="text-xs text-gray-500">Stored in</span>
      ${seg('browser', 'This browser', nL + ' file' + (nL === 1 ? '' : 's'))}
      ${seg('shared', 'Shared (agent computer)', nS ? `${nS} file${nS === 1 ? '' : 's'} · saved ${ago(at)}` : 'nothing saved yet', !nS)}
      <span class="flex flex-wrap gap-2 sm:ml-auto">${btn('save', 'Save this browser’s files to shared', !nL || !site)}${btn('load', 'Load shared data', !site)}</span>
      ${sync.mode ? `<form data-sync-form class="w-full flex flex-wrap items-end gap-2 pt-1"><label class="text-xs text-gray-500">Demo password <input id="sync-pass" type="password" autocomplete="off" class="block border border-gray-200 rounded px-2.5 py-1.5 text-sm w-48 mt-1 outline-none focus:border-blue-300"></label><button type="submit" class="text-sm bg-gray-900 text-white rounded px-4 py-1.5 hover:bg-gray-800">${sync.mode === 'save' ? 'Save' : 'Load'}</button><button type="button" data-sync="cancel" class="text-sm text-gray-500 hover:text-gray-800 px-2 py-1.5">Cancel</button></form>` : ''}
      ${sync.busy ? '<p role="status" class="w-full text-xs text-gray-500">Working…</p>' : ''}
      ${sync.msg ? `<p role="status" class="w-full text-xs text-green-700">${esc(sync.msg)}</p>` : ''}
      ${sync.err ? `<p role="alert" class="w-full text-xs text-red-700">${esc(sync.err)}</p>` : ''}
      ${site ? '' : '<p class="w-full text-xs text-gray-400">Add your website on the Knowledge Base page first. Shared numbers are saved under that name.</p>'}</div>`;
  }
  async function doSync(mode, pass) {
    sync = { mode: '', busy: true, msg: '', err: '' }; renderAnalytics();
    const site = wsSite();
    try {
      if (mode === 'save') {
        const r = await fetch(AGENT + '/analytics/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pass, site, files: files.map(({ name, kind, title, headers, rows }) => ({ name, kind, title, headers, rows })) }) });
        const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'failed');
      }
      const r2 = await fetch(`${AGENT}/analytics/${encodeURIComponent(site)}`, { headers: { 'X-Demo-Password': pass } });
      const j2 = await r2.json().catch(() => ({})); if (!r2.ok) throw new Error(j2.error || 'failed');
      syncPass = pass; shared = { files: j2.files, site };
      try { localStorage.setItem(SH_KEY, JSON.stringify(shared)); } catch (e) {}
      st.source = j2.files.length ? 'shared' : 'browser';
      sync = { mode: '', busy: false, msg: mode === 'save' ? `Saved ${files.length} file${files.length === 1 ? '' : 's'}. Now showing the shared copy.` : j2.files.length ? `Loaded ${j2.files.length} shared file${j2.files.length === 1 ? '' : 's'}.` : 'Nothing is saved to shared yet for this website.', err: '' };
    } catch (e) {
      const map = { wrong_password: 'Wrong demo password.', too_many_attempts: 'Too many tries. Wait a little while.', too_big: 'These files are too big to save (limit 4 MB).', bad_files: 'These files could not be saved.', bad_site: 'That website name isn’t valid.' };
      if (e.message === 'wrong_password') syncPass = '';
      sync = { mode: '', busy: false, msg: '', err: map[e.message] || 'Couldn’t reach the agent computer. The numbers in this browser are unchanged.' };
    }
    rerender();
  }

  /* ---------- The page ---------- */
  let openChip = '', openErr = '', addOpen = false, lastFocus = '';
  const PREVIEWS = [['normal', 'Everything connected'], ['empty', 'Nothing connected'], ['one', 'One source only'], ['loading', 'Loading'], ['failed', 'Update failed'], ['thin', 'Too little data'], ['noerrors', 'No errors']];

  function chips(list) {
    return `<div class="flex flex-wrap gap-2" role="group" aria-label="Where these numbers come from">${list.map(f => `<button type="button" data-chip="${esc(f.name)}" aria-expanded="${openChip === f.name}" class="inline-flex items-center gap-1.5 text-xs border rounded-full px-3 py-1.5 bg-white ${openChip === f.name ? 'border-blue-300 text-blue-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}"><i data-lucide="sheet" width="12" height="12"></i>${esc(f.name)} <span class="text-gray-400 hidden sm:inline">· ${f.sample ? 'Sample · ' : ''}${f.at ? 'updated ' + ago(f.at) : 'uploaded earlier'}</span></button>`).join('')}</div>`
      + list.filter(f => f.name === openChip).map(f => { const dates = f.headers.includes('date') ? f.rows.map(r => r.date).filter(Boolean).sort() : []; return `<div class="bg-white border border-gray-200 rounded px-4 py-3 text-xs text-gray-600 space-y-1"><p><b>${esc(f.title)}</b> · ${fmt(f.rows.length)} rows</p><p>Columns: ${esc(f.headers.join(', '))}</p>${dates.length ? `<p>Dates: ${esc(dates[0])} to ${esc(dates.at(-1))}</p>` : '<p>Dates: the whole period of the export (this file has no date column)</p>'}</div>`; }).join('');
  }
  function drawer() {
    const e = errorsList().find(x => x.id === openErr); if (!e) return '';
    const site = localStorage.getItem('kae.product') || '';
    const opp = Object.values(window.KAE_ANALYSES || {}).flatMap(a => (a.interventions || []).map(i => ({ ...i, site: a.site }))).find(i => i.site === site && new RegExp('\\b' + e.field + '\\b', 'i').test([i.issue, i.name, i.issueLocation].join(' ')));
    const row = (l, v) => `<div class="flex justify-between gap-4 py-2 border-b border-gray-50 text-sm"><dt class="text-gray-500">${l}</dt><dd class="text-gray-900 text-right tabular-nums">${v}</dd></div>`;
    return `<div class="fixed inset-0 z-50 flex justify-end"><div class="absolute inset-0 bg-gray-900/30" data-close="drawer"></div>
      <aside role="dialog" aria-modal="true" aria-labelledby="drw-t" class="relative bg-white w-full max-w-[420px] h-full overflow-y-auto shadow-xl p-5 space-y-4">
        <div class="flex items-start justify-between gap-3"><div>${sevBadge(e.sev)}<h2 id="drw-t" class="text-base text-gray-900 mt-2" style="font-weight: 600;">${esc(pretty(e.field))}: ${esc(e.err)}</h2><p class="text-xs text-gray-400 mt-0.5">Form error · Checkout</p></div><button type="button" data-close="drawer" id="drw-x" class="p-1.5 rounded text-gray-500 hover:bg-gray-100" aria-label="Close"><i data-lucide="x" width="16" height="16"></i></button></div>
        <dl>${row('Times seen', fmt(e.count))}${row('People affected', fmt(e.affected))}${row('Share of checkouts', esc(e.share || '—'))}${row('Left after the error', e.lost == null ? '—' : fmt(e.lost) + '%')}${row('First seen', '—')}${row('Trend', '—')}${row('Device and browser split', '—')}${row('Traffic source', '—')}${row('Matching recordings', '—')}</dl>
        <p class="text-xs text-gray-400">A dash means this file doesn’t say. A connected tool would fill it in.</p>
        <div class="border-t border-gray-100 pt-3"><p class="text-xs text-gray-500 mb-1">Related opportunity</p>${opp ? `<a href="#/" class="text-sm text-blue-600 hover:underline" data-close="drawer">${esc(opp.issue || opp.name)} (on the Dashboard)</a>` : '<p class="text-sm text-gray-400">None yet. Run a review to get one.</p>'}</div>
        <p class="text-xs text-gray-400">Source: ${srcTag(e.src)}</p></aside></div>`;
  }
  function addModal() {
    return `<div class="fixed inset-0 z-50 flex items-start justify-center p-4 sm:pt-16"><div class="absolute inset-0 bg-gray-900/30" data-close="add"></div>
      <div role="dialog" aria-modal="true" aria-labelledby="am-t" class="relative bg-white rounded-lg shadow-xl w-full max-w-[560px] max-h-[80vh] flex flex-col">
        <div class="flex items-center justify-between gap-3 px-4 py-3 border-b border-gray-100"><h2 id="am-t" class="text-sm text-gray-900" style="font-weight: 600;">Add a metric to “${esc(TABS.find(t => t.id === st.tab).title)}”</h2><button type="button" data-close="add" class="p-1.5 rounded text-gray-500 hover:bg-gray-100" aria-label="Close"><i data-lucide="x" width="16" height="16"></i></button></div>
        <div class="px-4 py-3 border-b border-gray-100"><input id="am-q" type="search" placeholder="Search metrics" aria-label="Search metrics" class="w-full border border-gray-200 rounded px-3 py-2 text-sm outline-none focus:border-blue-300"></div>
        <div id="am-list" class="overflow-y-auto px-4 py-2"></div></div></div>`;
  }
  function addList(q) {
    const d = derive(), pinned = st.pins[st.tab] || [], s = (q || '').trim().toLowerCase();
    const items = CATALOG.filter(m => !s || (m.label + ' ' + m.group).toLowerCase().includes(s));
    $('#am-list').innerHTML = items.length ? GROUPS.map(g => { const list = items.filter(m => m.group === g); return list.length ? `<h3 class="text-xs text-gray-400 uppercase tracking-wide mt-3 mb-1" style="font-weight: 500;">${g}</h3><ul>${list.map(m => { const v = m.key && d[m.key], on = pinned.includes(m.id);
      return `<li class="flex items-center justify-between gap-3 py-2 border-b border-gray-50"><div class="min-w-0"><p class="text-sm text-gray-800">${esc(m.label)}</p><p class="text-xs text-gray-400 truncate">${v ? esc(v.value) + ' · ' + esc(v.note) + ' · ' + esc(provLine(v)) : m.tool === OFF ? OFF : m.key ? 'Not in your files yet' : 'Needs ' + esc(m.tool)}</p></div>
      ${v ? `<button type="button" data-pin="${m.id}" aria-pressed="${on}" class="text-xs border rounded px-2.5 py-1 whitespace-nowrap ${on ? 'bg-blue-50 border-blue-200 text-blue-700' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}">${on ? 'Pinned' : 'Pin'}</button>` : m.tool === OFF ? `<span class="text-xs text-gray-400">${OFF}</span>` : m.key ? '<span class="text-xs text-gray-400">No data</span>' : connect(m.tool)}</li>`; }).join('')}</ul>` : ''; }).join('') : '<p class="text-sm text-gray-400 py-6 text-center">No metric matches “' + esc(q) + '”.</p>';
  }

  function renderAnalytics(focusSel) {
    const root = $('#an-root'); if (!root) return;
    if (!compareOk()) st.compare = false;
    const list = cur(), head = `<div class="flex items-start justify-between gap-3 flex-wrap"><div><h1 class="text-gray-900">Analytics</h1><p class="text-sm text-gray-400 mt-0.5">What your tools know about your users, in one place</p></div>
      <div class="flex items-center gap-4 flex-wrap"><label class="inline-flex items-center gap-2 text-xs text-gray-600"><input type="checkbox" role="switch" data-smp ${st.sample ? 'checked' : ''}> Sample data</label>
      ${st.sample ? `<label class="inline-flex items-center gap-2 text-xs text-gray-500">Preview a state ${select('data-preview', st.preview, PREVIEWS.map(([id, label]) => ({ id, label })), 'Preview a state')}</label>` : ''}</div></div>
      ${st.sample ? '<div role="note" class="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-900 rounded px-3 py-2 text-sm"><i data-lucide="flask-conical" width="15" height="15" class="mt-0.5 shrink-0"></i><span><b>Sample data.</b> These numbers are made up for demos. They are not from your company.</span></div>' : ''}`;
    if (!list.length) {
      root.innerHTML = head + syncStrip() + `<div class="bg-white border border-gray-200 rounded px-6 py-10 text-center"><div class="w-10 h-10 mx-auto rounded-full bg-gray-50 border border-gray-200 flex items-center justify-center mb-3"><i data-lucide="trending-up" width="18" height="18" class="text-gray-400"></i></div>
        <p class="text-sm text-gray-800" style="font-weight: 600;">Nothing connected yet</p>
        <p class="text-xs text-gray-500 mt-1 max-w-[440px] mx-auto">This page brings the numbers from your tools into one view: who is coming, what they do, where they struggle, whether they come back. Every number shows where it came from, and missing numbers show a dash.</p>
        <div class="flex flex-wrap justify-center gap-2 mt-4"><a href="#/knowledge-base" class="inline-flex items-center gap-1.5 text-sm bg-gray-900 text-white rounded px-4 py-2 hover:bg-gray-800"><i data-lucide="upload" width="13" height="13"></i> Upload CSV files</a>
        <button type="button" disabled title="Connectors arrive in a later step" class="inline-flex items-center gap-1.5 text-sm border border-gray-200 text-gray-400 rounded px-4 py-2 cursor-not-allowed"><i data-lucide="plug" width="13" height="13"></i> Connect a tool · coming soon</button>
        ${st.sample ? '' : '<button type="button" data-smp-on class="inline-flex items-center gap-1.5 text-sm border border-gray-200 text-gray-700 rounded px-4 py-2 hover:bg-gray-50">Try sample data</button>'}</div></div>`;
      lucide.createIcons(); return;
    }
    const loading = st.sample && st.preview === 'loading', failed = st.sample && st.preview === 'failed';
    const last = Math.max(...list.map(f => f.at || 0));
    const d = derive(), ok = compareOk(), tab = TABS.find(t => t.id === st.tab) || TABS[2];
    const bar = `<div role="group" aria-label="Date range and filters" class="bg-white border border-gray-200 rounded px-3 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
      <label class="text-xs text-gray-500 flex items-center gap-2">Date range ${select('data-range', String(st.range), [{ id: '7', label: 'Last 7 days' }, { id: '28', label: 'Last 28 days' }, { id: '0', label: 'All data in the files' }], 'Date range')}</label>
      <label class="text-xs flex items-center gap-2 ${ok ? 'text-gray-600' : 'text-gray-400'}" ${ok ? '' : 'title="Needs at least twice the date range in your daily file"'}><input type="checkbox" data-compare ${st.compare && ok ? 'checked' : ''} ${ok ? '' : 'disabled'}> Compare with previous period${ok ? '' : ' <span class="text-gray-400">(not enough earlier days)</span>'}</label>
      <span class="flex flex-wrap items-center gap-2 text-xs text-gray-400" title="Filters need row-level data from a connected tool"><i data-lucide="lock" width="11" height="11"></i>Filters: ${['Device', 'Page or journey', 'Traffic source', 'Location'].map(l => `<select disabled aria-label="${l}" class="border border-gray-100 rounded px-2 py-1 text-xs bg-gray-50 text-gray-400"><option>${l}</option></select>`).join('')}</span></div>`;
    const summary = (st.preview === 'thin' && st.sample) ? '' : findings()[0];
    const miss = ['funnel', 'form_errors', 'daily', 'devices', 'pages'].filter(k => !byKind(k)).map(k => ({ funnel: 'where people drop off', form_errors: 'errors', daily: 'a daily trend', devices: 'device splits', pages: 'page exits' }[k]));
    const pins = (st.pins[tab.id] || []).map(id => CATALOG.find(m => m.id === id)).filter(m => m && d[m.key]);
    root.innerHTML = head + syncStrip()
      + (failed ? `<div role="alert" class="flex items-center justify-between gap-3 flex-wrap bg-red-50 border border-red-200 text-red-900 rounded px-3 py-2 text-sm"><span class="flex items-start gap-2"><i data-lucide="circle-alert" width="15" height="15" class="mt-0.5 shrink-0"></i>We couldn’t update just now. Showing the last good numbers from ${esc(new Date(last).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}.</span><button type="button" data-retry class="text-sm border border-red-300 rounded px-3 py-1 bg-white hover:bg-red-100">Retry</button></div>` : '')
      + (loading ? `<div role="status" class="bg-white border border-gray-200 rounded px-3 py-2.5"><p class="text-sm text-gray-700">Updating your numbers… <span class="text-gray-400">Last update ${esc(ago(last))}</span></p><div class="h-1.5 bg-gray-100 rounded-full overflow-hidden mt-2"><div class="h-full w-1/3 bg-blue-500 rounded-full animate-pulse"></div></div></div>` : '')
      + bar + chips(list)
      + `<div class="bg-white border border-gray-200 rounded px-4 py-3"><p class="text-xs text-gray-400 mb-0.5">The one thing to know</p>${loading ? '<div class="h-5 bg-gray-100 rounded w-2/3 animate-pulse"></div>' : summary ? `<p class="text-base text-gray-900 leading-snug">${summary.text} ${srcTag(summary.src)}</p>` : '<p class="text-base text-gray-500">Not enough data yet to say what matters most.</p>'}</div>`
      + (list.length === 1 && !loading ? `<p class="text-xs text-gray-500 flex items-start gap-2"><i data-lucide="info" width="13" height="13" class="mt-0.5 shrink-0"></i>One source so far (${esc(list[0].name)}). Another one would add ${esc(miss.slice(0, 3).join(', '))}.</p>` : '')
      + `<div role="tablist" aria-label="Analytics sections" class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">${TABS.map(t => `<button type="button" role="tab" id="tab-${t.id}" data-tab="${t.id}" aria-selected="${t.id === tab.id}" aria-controls="an-panel" tabindex="${t.id === tab.id ? 0 : -1}" class="text-left bg-white border rounded px-4 py-3 space-y-2.5 min-w-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 ${t.id === tab.id ? 'border-blue-500 ring-1 ring-blue-500' : 'border-gray-200 hover:border-gray-300'}">
        <span class="flex items-center gap-2 text-sm text-gray-900" style="font-weight: 600;"><i data-lucide="${t.icon}" width="14" height="14" class="text-gray-500"></i>${t.title}</span>
        ${loading ? '<span class="block space-y-2"><span class="block h-4 bg-gray-100 rounded animate-pulse"></span><span class="block h-4 bg-gray-100 rounded w-2/3 animate-pulse"></span></span>' : `<span class="block space-y-2">${t.stats(d).map(([l, m, tool, o]) => stat(l, m, tool, o || {})).join('')}</span>`}
        ${loading ? '' : `<span class="block text-xs text-gray-400 break-words">${[...new Set(t.stats(d).map(s => s[1] && s[1].src ? s[1].src + ' · ' + s[1].period : '').filter(Boolean))].map(esc).join('; ') || 'No source yet'}</span>`}</button>`).join('')}</div>`
      + `<section id="an-panel" role="tabpanel" aria-labelledby="tab-${tab.id}" class="space-y-3"><div class="flex items-center justify-between gap-2 flex-wrap"><h2 class="text-base text-gray-900" style="font-weight: 600;">${tab.title}</h2><button type="button" data-addmetric class="inline-flex items-center gap-1.5 text-xs border border-gray-200 rounded px-3 py-1.5 bg-white text-gray-700 hover:bg-gray-50"><i data-lucide="plus" width="12" height="12"></i> Add metric</button></div>
        ${pins.length ? `<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">${pins.map(m => `<div class="bg-white border border-gray-200 rounded px-4 py-3 min-w-0">${stat(m.label, d[m.key], null, {})}<p class="text-xs text-gray-400 mt-1 break-words">${esc(provLine(d[m.key]))}</p><button type="button" data-pin="${m.id}" class="text-xs text-gray-400 hover:text-gray-700 mt-1">Unpin</button></div>`).join('')}</div>` : ''}
        ${loading ? '<div class="bg-white border border-gray-200 rounded p-4 space-y-3"><div class="h-4 bg-gray-100 rounded w-1/3 animate-pulse"></div><div class="h-32 bg-gray-100 rounded animate-pulse"></div></div>' : tab.panel()}</section>`
      + (openErr ? drawer() : '') + (addOpen ? addModal() : '');
    lucide.createIcons();
    if (addOpen) { addList($('#am-q') && $('#am-q').value); }
    drawTrend();
    if (focusSel) { const el = root.querySelector(focusSel); if (el) el.focus(); }
  }
  const rerender = f => { saveSt(); renderAnalytics(f); };

  /* ---------- Events (attached once; the page is re-drawn from state) ---------- */
  (() => {
    const root = $('#an-root'); if (!root) return;
    root.addEventListener('click', e => {
      const t = e.target.closest('[data-tab],[data-chip],[data-err],[data-close],[data-addmetric],[data-pin],[data-trend],[data-retry],[data-smp-on],[data-sync]'); if (!t) return;
      if (t.dataset.sync) { const m = t.dataset.sync; if (m === 'cancel') { sync.mode = ''; renderAnalytics(); } else if (syncPass) doSync(m, syncPass); else { sync = { mode: m, busy: false, msg: '', err: '' }; renderAnalytics('#sync-pass'); } }
      else if (t.dataset.tab) { st.tab = t.dataset.tab; rerender('#tab-' + st.tab); }
      else if (t.dataset.chip !== undefined) { openChip = openChip === t.dataset.chip ? '' : t.dataset.chip; renderAnalytics(`[data-chip="${CSS.escape(t.dataset.chip)}"]`); }
      else if (t.dataset.err) { lastFocus = `[data-err="${CSS.escape(t.dataset.err)}"]`; openErr = t.dataset.err; renderAnalytics('#drw-x'); }
      else if (t.dataset.close) { openErr = ''; addOpen = false; renderAnalytics(lastFocus); }
      else if (t.dataset.addmetric !== undefined) { lastFocus = '[data-addmetric]'; addOpen = true; renderAnalytics('#am-q'); }
      else if (t.dataset.pin) { const a = st.pins[st.tab] = st.pins[st.tab] || []; const i = a.indexOf(t.dataset.pin); i < 0 ? a.push(t.dataset.pin) : a.splice(i, 1); saveSt(); if (addOpen) renderPinsOnly(t.dataset.pin); else renderAnalytics(); }
      else if (t.dataset.trend) { st.trend = t.dataset.trend; saveSt(); drawTrend(); }
      else if (t.dataset.retry !== undefined) { st.preview = 'loading'; rerender(); setTimeout(() => { if (st.preview === 'loading') { st.preview = 'normal'; rerender(); } }, 1500); }
      else if (t.dataset.smpOn !== undefined) { st.sample = true; st.preview = 'normal'; rerender('[data-smp]'); }
    });
    // keep the page behind the add-metric dialog in step with the pins, without losing the search text
    const renderPinsOnly = id => { const q = $('#am-q').value; renderAnalytics(); $('#am-q').value = q; addList(q); const b = $(`#am-list [data-pin="${id}"]`); if (b) b.focus(); };
    root.addEventListener('submit', e => { if (!e.target.matches('[data-sync-form]')) return; e.preventDefault(); const pw = ($('#sync-pass') || {}).value || ''; if (!pw) { sync.err = 'Enter the demo password.'; renderAnalytics('#sync-pass'); return; } doSync(sync.mode, pw); });
    root.addEventListener('change', e => {
      const t = e.target;
      if (t.matches('[data-source]')) { st.source = t.value; rerender('[data-source]:checked'); }
      else if (t.matches('[data-smp]')) { st.sample = t.checked; if (!t.checked) st.preview = 'normal'; rerender('[data-smp]'); }
      else if (t.matches('[data-preview]')) { st.preview = t.value; rerender('[data-preview]'); }
      else if (t.matches('[data-range]')) { st.range = +t.value; if (!compareOk()) st.compare = false; rerender('[data-range]'); }
      else if (t.matches('[data-compare]')) { st.compare = t.checked; rerender('[data-compare]'); }
      else if (t.matches('[data-by]')) { st.by[t.dataset.by] = t.value; rerender(`[data-by="${t.dataset.by}"]`); }
      else if (t.matches('[data-status]')) { st.status[t.dataset.status] = t.value; saveSt(); }
      else if (t.matches('[data-act]')) { st.activation = t.value; rerender('[data-act]'); }
      else if (t.matches('[data-conv]')) { st.conversion = t.value; rerender('[data-conv]'); }
    });
    root.addEventListener('input', e => { if (e.target.id === 'am-q') addList(e.target.value); });
    root.addEventListener('keydown', e => {
      const tab = e.target.closest('[role=tab]');
      if (tab && ['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
        e.preventDefault(); const ids = TABS.map(t => t.id), i = ids.indexOf(tab.dataset.tab);
        st.tab = ids[e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length]; rerender('#tab-' + st.tab);
      }
      const dlg = e.target.closest('[role=dialog]');
      if (dlg && e.key === 'Tab') { // keep focus inside the open dialog
        const f = [...dlg.querySelectorAll('button,input,select,a[href]')].filter(x => !x.disabled && x.offsetParent !== null); if (!f.length) return;
        const first = f[0], last = f.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && (openErr || addOpen) && /^#\/analytics/.test(location.hash)) { openErr = ''; addOpen = false; renderAnalytics(lastFocus); } });
  })();

  /* ---------- Dashboard: hide the empty state once something real exists ---------- */
  function renderDashboard() {
    const rows = $$('#live-rows tr').length;
    $('#live-card')?.classList.toggle('hidden', !rows);
    $('#dash-empty')?.classList.toggle('hidden', !!rows);
  }
  const lr = $('#live-rows'); if (lr) new MutationObserver(renderDashboard).observe(lr, { childList: true });

  // Every number the page shows, with where it came from. check() lists any number that is missing its source, period or update time.
  window.kdAnalytics = {
    metrics: () => derive(),
    check: () => { const d = derive(); return { numbers: Object.keys(d).length, missing: Object.entries(d).filter(([, m]) => !(typeof m.src === 'string' && m.period && m.updated)).map(([k]) => k) }; },
  };

  renderList(); renderAnalytics(); renderDashboard();
  // Redraw the chart when Analytics opens (it needs its real width) and when the window resizes
  window.addEventListener('hashchange', () => { if (/^#\/analytics/.test(location.hash)) drawTrend(); });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawTrend, 150); });
})();
