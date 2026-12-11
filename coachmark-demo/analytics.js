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
  ];
  const kindOf = h => KINDS.find(k => k.test(h)) || { id: 'other', title: 'Table' };

  /* ---------- Storage ---------- */
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  const save = files => { try { localStorage.setItem(KEY, JSON.stringify(files)); } catch (e) {} };
  let files = load();
  const byKind = id => files.find(f => f.kind === id);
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
      files.push({ name: f.name, kind: k.id, title: k.title, headers: parsed.headers, rows: parsed.rows });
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
  const srcTag = name => `<span class="text-xs text-gray-400 whitespace-nowrap"><i data-lucide="sheet" width="11" height="11" class="inline -mt-0.5"></i> ${esc(name)}</span>`;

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

  // Line chart with hover crosshair + tooltip. One series at a time, one axis.
  const SERIES = [
    { key: 'sessions', label: 'Sessions', f: v => fmt(v) },
    { key: 'purchases', label: 'Purchases', f: v => fmt(v) },
    { key: 'revenue_usd', label: 'Revenue', f: v => '$' + fmt(v, 2) },
  ];
  let trendKey = 'sessions';
  function drawTrend() {
    const host = $('#an-trend'); const f = byKind('daily');
    if (!host || !f) return;
    const ser = SERIES.find(s => s.key === trendKey && f.headers.includes(s.key)) || SERIES.find(s => f.headers.includes(s.key));
    const pts = f.rows.map(r => ({ d: r.date, v: num(r[ser.key]) })).filter(p => p.v != null);
    const W = Math.max(host.clientWidth, 260), H = 200, L = 44, R = 12, T = 12, B = 26;
    const maxV = Math.max(...pts.map(p => p.v)) || 1;
    const step = Math.pow(10, Math.floor(Math.log10(maxV))); const top = Math.ceil(maxV / step) * step;
    const x = i => L + (pts.length < 2 ? 0 : i / (pts.length - 1) * (W - L - R));
    const y = v => T + (1 - v / top) * (H - T - B);
    const ticks = [0, .25, .5, .75, 1].map(t => t * top);
    const dateLbl = d => { const t = new Date(d + 'T00:00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
    const xIdx = pts.length > 1 ? [0, Math.round((pts.length - 1) / 3), Math.round((pts.length - 1) * 2 / 3), pts.length - 1] : [0];
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    host.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(ser.label)} per day" class="block overflow-visible">
      ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#f3f4f6"/><text x="${L - 6}" y="${y(t) + 3}" text-anchor="end" font-size="10" fill="#9ca3af">${ser.key === 'revenue_usd' ? '$' : ''}${fmt(t)}</text>`).join('')}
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

  function renderAnalytics() {
    const root = $('#an-root'); if (!root) return;
    if (!files.length) {
      root.innerHTML = `<div><h1 class="text-gray-900">Analytics</h1><p class="text-sm text-gray-400 mt-0.5">Your product's numbers</p></div>
        <div class="bg-white border border-gray-200 rounded px-6 py-10 text-center">
          <div class="w-10 h-10 mx-auto rounded-full bg-gray-50 border border-gray-200 flex items-center justify-center mb-3"><i data-lucide="trending-up" width="18" height="18" class="text-gray-400"></i></div>
          <p class="text-sm text-gray-800" style="font-weight: 600;">No analytics yet</p>
          <p class="text-xs text-gray-400 mt-1 max-w-[360px] mx-auto">Upload CSV exports from Google Analytics, Mixpanel or Amplitude. Only numbers from your files are shown here.</p>
          <a href="#/knowledge-base" class="inline-flex items-center gap-1.5 mt-4 text-sm bg-gray-900 text-white rounded px-4 py-2 hover:bg-gray-800"><i data-lucide="upload" width="13" height="13"></i> Upload metrics</a>
        </div>`;
      lucide.createIcons(); return;
    }
    const daily = byKind('daily');
    let range = '';
    if (daily && daily.rows.length) {
      const d = daily.rows.map(r => r.date).filter(Boolean).sort();
      const nice = s => { const t = new Date(s + 'T00:00:00'); return isNaN(t) ? s : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
      range = ` · ${nice(d[0])} – ${nice(d.at(-1))}`;
    }
    let kpis = '';
    if (daily) {
      const h = daily.headers, R = daily.rows, S = sum(R, 'sessions');
      const tiles = [['Sessions', fmt(S)]];
      if (h.includes('purchases')) tiles.push(['Purchases', fmt(sum(R, 'purchases'))]);
      if (h.includes('revenue_usd')) tiles.push(['Revenue', '$' + fmt(sum(R, 'revenue_usd'), 2)]);
      if (h.includes('purchases') && S) tiles.push(['Purchases per session', fmt(sum(R, 'purchases') / S * 100, 2) + '%']);
      if (h.includes('engaged_sessions') && S) tiles.push(['Engagement rate', fmt(sum(R, 'engaged_sessions') / S * 100, 1) + '%']);
      kpis = `<div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">${tiles.map(([l, v]) => `<div class="bg-white border border-gray-200 rounded px-4 py-3 min-w-0"><p class="text-xs text-gray-400 truncate" title="${esc(l)}">${esc(l)}</p><p class="text-gray-900 mt-1 tabular-nums" style="font-size: 20px; font-weight: 600;">${esc(v)}</p></div>`).join('')}</div>
        <p class="text-xs text-gray-400 -mt-1">Totals from ${esc(daily.name)}. There is no earlier period in your files, so nothing is compared.</p>`;
    }
    const fnd = findings();
    const order = ['form_errors', 'devices', 'pages', 'traffic', 'products', 'geo'];
    const sortFor = { form_errors: 'abandoned_after_error', devices: 'sessions', pages: 'views', traffic: 'sessions', products: 'items_purchased', geo: 'sessions' };
    const tables = [...order.map(byKind).filter(Boolean), ...files.filter(f => f.kind === 'other')]
      .map(f => card(esc(f.kind === 'other' ? pretty(f.name.replace(/\.csv$/i, '')) : f.title), table(f, sortFor[f.kind]), srcTag(f.name))).join('');
    root.innerHTML = `
      <div><h1 class="text-gray-900">Analytics</h1><p class="text-sm text-gray-400 mt-0.5">From ${files.length} file${files.length > 1 ? 's' : ''} you uploaded${esc(range)}</p></div>
      ${kpis}
      ${fnd.length ? card('What the numbers show', `<ul class="divide-y divide-gray-50">${fnd.map(x => `<li class="px-4 py-3 flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-3"><p class="flex-1 text-sm text-gray-700 leading-snug">${x.text}</p>${srcTag(x.src)}</li>`).join('')}</ul>`, '<span class="text-xs text-gray-400">Calculated from your files</span>') : ''}
      ${daily ? card('Per day', `<div class="relative px-3 pt-3 pb-1" id="an-trend"></div>`, `<div class="flex gap-1">${SERIES.filter(s => daily.headers.includes(s.key)).map(s => `<button type="button" data-trend="${s.key}" class="text-xs border rounded px-2.5 py-1">${s.label}</button>`).join('')}</div>`) : ''}
      ${byKind('funnel') ? card('Checkout funnel', funnel(byKind('funnel')), srcTag(byKind('funnel').name)) : ''}
      ${tables}`;
    $$('[data-trend]', root).forEach(b => b.addEventListener('click', () => { trendKey = b.dataset.trend; drawTrend(); }));
    lucide.createIcons();
    drawTrend();
  }

  /* ---------- Dashboard: hide the empty state once something real exists ---------- */
  function renderDashboard() {
    const rows = $$('#live-rows tr').length;
    $('#live-card')?.classList.toggle('hidden', !rows);
    const m = $('#dash-metrics');
    if (m) {
      m.classList.toggle('hidden', !files.length);
      m.querySelector('span').textContent = files.length ? `${files.length} metrics file${files.length > 1 ? 's' : ''} read. See what the numbers show.` : '';
    }
    $('#dash-empty')?.classList.toggle('hidden', !!rows || !!files.length);
  }
  const lr = $('#live-rows'); if (lr) new MutationObserver(renderDashboard).observe(lr, { childList: true });

  renderList(); renderAnalytics(); renderDashboard();
  // Redraw the chart when Analytics opens (it needs its real width) and when the window resizes
  window.addEventListener('hashchange', () => { if (/^#\/analytics/.test(location.hash)) drawTrend(); });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawTrend, 150); });
})();
