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
  // For agent-demo.js: the metrics files as CSV text, to send to the agent with Review with AI
  const csvCell = v => /[",\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  window.kdMetricsFiles = () => files.map(f => ({ name: f.name, csv: [f.headers.join(','), ...f.rows.map(r => f.headers.map(h => csvCell(r[h] ?? '')).join(','))].join('\n') + '\n' }));
  // Real files only (never the sample), for the Impact tracker
  window.kdMetricData = () => files.map(f => ({ name: f.name, headers: f.headers, rows: f.rows }));
  const changed = () => { save(files); renderList(); renderAnalytics(); renderDashboard(); window.dispatchEvent(new Event('kd-metrics')); };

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
      window.kdNotify && kdNotify('alerts', 'Metrics file added', `${f.name} now feeds Analytics.`, '#/analytics', 'View Analytics');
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
  /* =====================================================================
     Analytics page: headline numbers, a trend and a device comparison,
     from the connected source (Google Analytics exports). Without your own
     files it shows clearly labelled sample data. Missing data shows a dash.
     Sessions, purchases and revenue totals are left out for now.
     ===================================================================== */
  const ST_KEY = 'kae.analytics-v2';
  const st = (() => { try { return { range: 28, trend: 'active_users', ...JSON.parse(localStorage.getItem(ST_KEY) || '{}') }; } catch (e) { return { range: 28, trend: 'active_users' }; } })();
  const saveSt = () => { try { localStorage.setItem(ST_KEY, JSON.stringify(st)); } catch (e) {} };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const mean = (rows, k) => { const v = rows.map(r => num(r[k])).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const gaOn = () => !window.kdPlatform || kdPlatform.connected('ga4');
  const usingSample = () => !files.length;
  const cur = () => !gaOn() ? [] : usingSample() ? sampleFiles() : files;
  const byKind = id => cur().find(f => f.kind === id);
  const niceDate = d => { const t = new Date(d + 'T00:00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const span = rows => rows.length ? `${niceDate(rows[0].date)} – ${niceDate(rows.at(-1).date)}` : '';

  function dailyRange() {
    const f = byKind('daily'); if (!f) return { rows: [], prev: [] };
    const all = f.rows.filter(r => r.date).sort((a, b) => a.date < b.date ? -1 : 1);
    if (!all.length) return { rows: [], prev: [] };
    const n = +st.range, end = new Date(all.at(-1).date + 'T00:00:00');
    const s = new Date(end); s.setDate(end.getDate() - (n - 1));
    const ps = new Date(s); ps.setDate(s.getDate() - n);
    const a = iso(s), b = iso(ps), prev = all.filter(r => r.date >= b && r.date < a);
    return { rows: all.filter(r => r.date >= a), prev: prev.length >= n ? prev : [] };
  }
  const engRate = rows => { const e = sum(rows, 'engaged_sessions'), s = sum(rows, 'sessions'); return s && rows.some(r => r.engaged_sessions) ? e / s * 100 : mean(rows, 'engagement_rate'); };
  const stepCount = ev => { const f = byKind('funnel'); const r = f && f.rows.find(x => x.event === ev); return r ? num(r.sessions) : null; };

  function metrics() {
    const { rows, prev } = dailyRange(), when = span(rows), dash = '—';
    // change against the period just before, only when the files hold enough earlier days
    const change = (now, before, unit, lowerIsBetter) => {
      if (now == null || before == null || !prev.length) return null;
      const d = unit === 'pts' ? now - before : before ? (now - before) / before * 100 : null;
      return d == null ? null : { text: `${d > 0 ? '+' : ''}${fmt(d, 1)}${unit === 'pts' ? ' pts' : '%'} vs. previous`, up: d >= 0, good: lowerIsBetter ? d <= 0 : d >= 0 };
    };
    const daily = byKind('daily'), whole = k => (byKind(k) || {}).name || '';
    const viewed = stepCount('view_item'), added = stepCount('add_to_cart'), began = stepCount('begin_checkout'), bought = stepCount('purchase');
    const fe = byKind('form_errors');
    const top = fe && fe.rows.filter(r => num(r.pct_of_checkouts) != null).sort((a, b) => num(b.pct_of_checkouts) - num(a.pct_of_checkouts))[0];
    const v = (k, col) => rows.length && daily.headers.includes(col) ? mean(rows, col) : null;
    return [
      { label: 'Daily visitors', value: v('daily', 'active_users') == null ? dash : fmt(v('daily', 'active_users')), change: change(v('daily', 'active_users'), prev.length ? mean(prev, 'active_users') : null, '%'), note: when },
      { label: 'Engagement rate', value: rows.length && engRate(rows) != null ? fmt(engRate(rows), 1) + '%' : dash, change: change(rows.length ? engRate(rows) : null, prev.length ? engRate(prev) : null, 'pts'), note: when },
      { label: 'Avg. engagement time', value: v('daily', 'avg_engagement_time') == null ? dash : fmt(v('daily', 'avg_engagement_time')) + 's', change: change(v('daily', 'avg_engagement_time'), prev.length ? mean(prev, 'avg_engagement_time') : null, '%'), note: when },
      { label: 'Add-to-cart rate', value: viewed && added != null ? fmt(added / viewed * 100, 1) + '%' : dash, note: whole('funnel') },
      { label: 'Checkout abandonment', value: began && bought != null ? fmt((1 - bought / began) * 100, 1) + '%' : dash, note: whole('funnel') },
      { label: 'Top form error', value: top ? esc(top.pct_of_checkouts) : dash, note: top ? `${pretty(top.field)}: ${pretty(top.error)}` : '' },
    ];
  }

  const card = (title, body, extra = '') => `<div class="bg-white border border-gray-200 rounded min-w-0">
    <div class="flex items-center justify-between gap-2 flex-wrap px-4 py-3 border-b border-gray-200"><h2 class="text-sm text-gray-900" style="font-weight: 600;">${title}</h2>${extra}</div>${body}</div>`;
  const nothing = text => `<p class="px-4 py-10 text-center text-sm text-gray-400">${text}</p>`;
  const TRENDS = [['active_users', 'Visitors'], ['new_users', 'New visitors'], ['engagement_rate', 'Engagement rate']];

  function devices() {
    const f = byKind('devices'); if (!f || !f.headers.includes('conversion_rate')) return null;
    const g = {};
    f.rows.forEach(r => {
      const k = r.device_category, s = num(r.sessions) || 0; if (!k || !s) return;
      const x = g[k] = g[k] || { name: pretty(k), s: 0, e: 0, c: 0 };
      x.s += s; x.e += s * (num(r.engagement_rate) || 0); x.c += s * (num(r.conversion_rate) || 0);
    });
    const all = Object.values(g).reduce((a, x) => a + x.s, 0);
    return Object.values(g).sort((a, b) => b.s - a.s).map(x => ({ name: x.name, share: x.s / all * 100, eng: x.e / x.s, conv: x.c / x.s }));
  }
  function deviceCard() {
    const d = devices();
    if (!d) return card('Device comparison', nothing('Add a devices export to compare phones and computers.'));
    const top = Math.max(1, ...d.flatMap(x => [x.eng, x.conv]));
    const bar = (v, cls, label) => `<div class="w-6 sm:w-8 rounded-t ${cls}" style="height:${Math.max(2, v / top * 140)}px" title="${label}: ${fmt(v, 1)}%"></div>`;
    return card('Device comparison', `<div class="p-4">
      <div class="flex gap-4 text-xs text-gray-500 mb-3"><span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-gray-300"></span>Engagement rate</span><span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-gray-700"></span>Conversion rate</span></div>
      <div class="flex items-end justify-around border-b border-gray-200" style="height:150px" aria-hidden="true">${d.map(x => `<div class="flex items-end gap-0.5">${bar(x.eng, 'bg-gray-300', x.name + ' engagement rate')}${bar(x.conv, 'bg-gray-700', x.name + ' conversion rate')}</div>`).join('')}</div>
      <div class="flex justify-around mt-1.5" aria-hidden="true">${d.map(x => `<span class="text-xs text-gray-400">${esc(x.name)}</span>`).join('')}</div>
      <div class="overflow-x-auto mt-4"><table class="w-full"><thead><tr class="border-b border-gray-100 bg-gray-50">${['Device', 'Share of visits', 'Engagement', 'Conversion'].map((h, i) => `<th class="text-xs text-gray-400 px-3 py-2 ${i ? 'text-right' : 'text-left'}">${h}</th>`).join('')}</tr></thead>
        <tbody>${d.map(x => `<tr class="border-b border-gray-50"><td class="px-3 py-2 text-xs text-gray-800">${esc(x.name)}</td>${[x.share, x.eng, x.conv].map(v => `<td class="px-3 py-2 text-xs text-gray-700 text-right tabular-nums">${fmt(v, 1)}%</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`);
  }

  function renderAnalytics(focus) {
    const root = $('#an-root'); if (!root) return;
    const newest = Math.max(0, ...cur().map(f => f.at || 0));
    const sources = [gaOn() ? (usingSample() ? 'Google Analytics (sample data)' : `Google Analytics (${files.length} exported file${files.length === 1 ? '' : 's'})`) : ''].filter(Boolean);
    const head = `<div class="flex items-start justify-between gap-3 flex-wrap">
      <div><h1 class="text-gray-900" style="font-size: 22px; font-weight: 600;">Analytics</h1><p class="text-sm text-gray-400 mt-0.5">${esc(sources.join(' · ') || 'No source connected')}${!usingSample() && gaOn() && newest ? ' · added ' + new Date(newest).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''}</p></div>
      <select data-range aria-label="Date range" class="border border-gray-200 rounded px-3 py-1.5 text-sm bg-white text-gray-700">${[7, 28, 90].map(n => `<option value="${n}"${+st.range === n ? ' selected' : ''}>Last ${n} days</option>`).join('')}</select></div>`;
    if (!gaOn()) {
      root.innerHTML = head + `<div class="bg-white border border-gray-200 rounded px-6 py-10 text-center"><p class="text-sm text-gray-800" style="font-weight:600;">Google Analytics is disconnected</p><p class="text-xs text-gray-400 mt-1">Connect it to see your numbers here.</p><a href="#/platform-setup" class="inline-block mt-3 text-sm bg-gray-900 text-white rounded px-4 py-2">Open Platform Setup</a></div>`;
      return;
    }
    const sample = usingSample() ? `<div role="note" class="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-900 rounded px-3 py-2 text-sm"><i data-lucide="flask-conical" width="14" height="14" class="mt-0.5 shrink-0"></i><span><b>Sample data.</b> These numbers are invented to show the layout. <a href="#/knowledge-base" class="underline">Add your Google Analytics exports</a> to see your own.</span></div>` : '';
    const cards = `<div class="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3">${metrics().map(m => `<div class="bg-white border border-gray-200 rounded p-3 min-w-0">
      <p class="text-xs text-gray-400">${m.label}</p><p class="text-gray-900 tabular-nums mt-1" style="font-size: 22px; font-weight: 700;">${m.value}</p>
      ${m.change ? `<p class="text-xs inline-flex items-center gap-1 ${m.change.good ? 'text-green-700' : 'text-red-700'}"><i data-lucide="${m.change.up ? 'trending-up' : 'trending-down'}" width="11" height="11"></i>${m.change.text}</p>` : '<p class="text-xs text-gray-300">No earlier period</p>'}
      <p class="text-xs text-gray-400 truncate mt-1" title="${esc(m.note)}">${esc(m.note)}</p></div>`).join('')}</div>`;
    const pills = `<div class="flex gap-1 flex-wrap">${TRENDS.map(([k, l]) => `<button type="button" data-trend="${k}" aria-pressed="${st.trend === k}" class="text-xs rounded px-2.5 py-1 border ${st.trend === k ? 'bg-blue-50 border-blue-200 text-blue-600' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}">${l}</button>`).join('')}</div>`;
    const trend = card('Performance trends', byKind('daily') ? '<div class="p-4"><div id="an-trend" class="relative" style="height:220px"></div></div>' : nothing('Add a daily overview export to see trends.'), pills);
    const marks = card('Coach mark performance', nothing('No coach mark is live yet. Click-through, conversion, dismiss and completion rates show here once one is.'));
    root.innerHTML = head + sample + cards + trend + deviceCard() + marks;
    window.lucide && lucide.createIcons();
    drawTrend();
    if (focus) $(focus, root)?.focus({ preventScroll: true });
  }

  function drawTrend() {
    const box = $('#an-trend'); if (!box || !box.clientWidth) return;
    const { rows } = dailyRange(), key = st.trend, pct = key === 'engagement_rate';
    const pts = rows.map(r => ({ d: r.date, v: num(r[key]) })).filter(p => p.v != null);
    if (pts.length < 2) { box.innerHTML = '<p class="text-sm text-gray-400 text-center pt-20">Not enough days to draw a trend.</p>'; return; }
    const W = box.clientWidth, H = 220, L = 40, R = 8, T = 8, B = 22;
    const raw = Math.max(...pts.map(p => p.v)), mag = 10 ** Math.floor(Math.log10(raw / 4 || 1)), step = Math.ceil(raw / 4 / mag) * mag || 1, max = step * 4;
    const x = i => L + i / (pts.length - 1) * (W - L - R), y = v => T + (1 - v / max) * (H - T - B);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
    const ticks = [...new Set([0, .25, .5, .75, 1].map(f => Math.round(f * (pts.length - 1))))];
    box.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(TRENDS.find(t => t[0] === key)[1])} by day">
      ${[0, 1, 2, 3, 4].map(i => `<line x1="${L}" x2="${W - R}" y1="${y(i * step)}" y2="${y(i * step)}" stroke="#f3f4f6"/><text x="${L - 6}" y="${y(i * step) + 3}" text-anchor="end" font-size="10" fill="#9ca3af">${fmt(i * step)}${pct ? '%' : ''}</text>`).join('')}
      ${ticks.map((i, n) => `<text x="${x(i)}" y="${H - 6}" text-anchor="${n === 0 ? 'start' : n === ticks.length - 1 ? 'end' : 'middle'}" font-size="10" fill="#9ca3af">${niceDate(pts[i].d)}</text>`).join('')}
      <path d="${line}L${x(pts.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z" fill="#2563eb" opacity=".07"/><path d="${line}" fill="none" stroke="#2563eb" stroke-width="2"/>
      <line data-cross y1="${T}" y2="${H - B}" stroke="#d1d5db" visibility="hidden"/><circle data-dot r="4" fill="#2563eb" stroke="#fff" stroke-width="2" visibility="hidden"/></svg>
      <div data-tip class="hidden absolute pointer-events-none bg-gray-900 text-white text-xs rounded px-2 py-1 whitespace-nowrap"></div>`;
    const svg = box.firstElementChild, cross = $('[data-cross]', box), dot = $('[data-dot]', box), tip = $('[data-tip]', box);
    svg.addEventListener('pointermove', e => {
      const i = Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - svg.getBoundingClientRect().left - L) / (W - L - R) * (pts.length - 1))));
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(pts[i].v));
      cross.setAttribute('visibility', 'visible'); dot.setAttribute('visibility', 'visible');
      tip.textContent = `${niceDate(pts[i].d)}: ${fmt(pts[i].v, pct ? 1 : 0)}${pct ? '%' : ''}`; tip.classList.remove('hidden');
      tip.style.left = Math.min(Math.max(0, x(i) - 40), W - 110) + 'px'; tip.style.top = '0px';
    });
    svg.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); tip.classList.add('hidden'); });
  }

  const anRoot = $('#an-root');
  if (anRoot) {
    anRoot.addEventListener('change', e => { if (e.target.matches('[data-range]')) { st.range = +e.target.value; saveSt(); renderAnalytics('[data-range]'); } });
    anRoot.addEventListener('click', e => { const b = e.target.closest('[data-trend]'); if (b) { st.trend = b.dataset.trend; saveSt(); renderAnalytics(`[data-trend="${st.trend}"]`); } });
  }
  window.addEventListener('kd-platform', () => renderAnalytics());

  /* ---------- Dashboard: hide the empty state once something real exists ---------- */
  function renderDashboard() {
    const rows = $$('#live-rows [data-ai]').length;
    $('#live-card')?.classList.toggle('hidden', !rows);
    $('#dash-empty')?.classList.toggle('hidden', !!rows);
  }
  const lr = $('#live-rows'); if (lr) new MutationObserver(renderDashboard).observe(lr, { childList: true });

  renderList(); renderAnalytics(); renderDashboard();
  // Draw the chart when Analytics opens (it needs its real width) and when the window resizes
  window.addEventListener('hashchange', () => { if (/^#\/analytics/.test(location.hash)) renderAnalytics(); });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawTrend, 150); });
})();
