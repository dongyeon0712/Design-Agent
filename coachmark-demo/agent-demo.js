/* kae.do demo: Primary Product → AI site review → Opportunity Queue → design suggestion on the Studio canvas.
   Findings come from data/analyses.js, written by the coach mark agent (.claude/skills/coachmark-agent). */
(() => {
  const DATA = window.KAE_ANALYSES || {};
  const LS_KEY = 'kae.product';
  const store = {
    get() { try { return localStorage.getItem(LS_KEY); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(LS_KEY, v); } catch (e) {} },
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icons = () => {
    $$('i[data-icon]').forEach(el => {
      const t = el.dataset.icon.trim().split(/\s+/);
      el.setAttribute('data-lucide', t.shift());
      const s = el.getAttribute('s') || 16;
      el.setAttribute('width', s); el.setAttribute('height', s);
      if (t.length) el.setAttribute('class', t.join(' '));
      el.removeAttribute('data-icon'); el.removeAttribute('s');
    });
    lucide.createIcons();
  };
  const domainOf = v => {
    const m = String(v || '').trim().toLowerCase().match(/([a-z0-9-]+\.)+[a-z]{2,}/);
    return m ? m[0].replace(/^www\./, '') : '';
  };
  const analysisFor = d => DATA[d] || DATA[d.split('.').slice(-2).join('.')] || null;

  /* ---------- Live agent (always-on Mac, see LIVE-AGENT-PLAN.md) ---------- */
  const AGENT_URL = String(window.KAE_AGENT_URL || '').trim().replace(/\/+$/, '');
  const JOB_KEY = 'kae.job';
  const jobStore = {
    get() { try { return JSON.parse(localStorage.getItem(JOB_KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { v ? localStorage.setItem(JOB_KEY, JSON.stringify(v)) : localStorage.removeItem(JOB_KEY); } catch (e) {} },
  };
  async function agent(path, opts = {}) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(AGENT_URL + path, { ...opts, signal: ctl.signal, headers: opts.body ? { 'Content-Type': 'application/json' } : undefined });
      let body = null;
      try { body = await r.json(); } catch (e) {}
      return { status: r.status, body: body || {} };
    } catch (e) { return { status: 0, body: {} }; } finally { clearTimeout(timer); }
  }

  // Live results are written by an agent that read third-party pages: keep only the expected fields,
  // with safe types, lengths, colors and URLs, before anything reaches the page.
  const str = (v, max = 600) => String(v ?? '').slice(0, max);
  const num = (v, lo, hi, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const color = (v, d) => { const c = String(v || '').trim(); return /^#[0-9a-f]{3,8}$/i.test(c) ? c : d; };
  const fontOf = v => { const f = String(v || '').trim(); return /^[\w\s,"'.-]{1,120}$/.test(f) ? f : 'system-ui, sans-serif'; };
  const radiusOf = v => { const r = String(v || '').trim(); return /^\d{1,3}(\.\d+)?px$/.test(r) ? r : '8px'; };
  const httpUrl = v => { try { const u = new URL(String(v)); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch (e) { return ''; } };
  const shotUrl = v => { const u = httpUrl(v); return u && u.startsWith(AGENT_URL + '/shots/') ? u : ''; };
  const rect = t => (t && typeof t === 'object') ? { x: num(t.x, 0, 375), y: num(t.y, 0, 2000), w: num(t.w, 0, 375), h: num(t.h, 0, 2000) } : null;
  const list = (v, f, max) => Array.isArray(v) ? v.slice(0, max).map(f) : [];
  function cleanLive(r) {
    const site = domainOf(r && r.site);
    if (!site || !AGENT_URL) return null;
    const s = r.style || {};
    const ivs = list(r.interventions, cm => {
      cm = cm || {};
      const b = cm.before || {}, af = cm.after || {}, m = af.mark || {}, c = cm.content || {};
      return {
        id: str(cm.id, 20).replace(/[^\w-]/g, '') || 'CM',
        name: str(cm.name, 80), severity: ['Critical', 'High', 'Medium', 'Low'].includes(cm.severity) ? cm.severity : 'Medium',
        journey: str(cm.journey, 40), type: str(cm.type, 40), page: str(cm.page, 80), pageUrl: httpUrl(cm.pageUrl),
        audience: str(cm.audience, 40), trigger: str(cm.trigger, 60), frequency: str(cm.frequency, 40), dismissal: str(cm.dismissal, 40),
        selector: str(cm.selector, 200), problem: str(cm.problem), evidence: list(cm.evidence, e => str(e), 6),
        suggestion: str(cm.suggestion), why: str(cm.why), check: str(cm.check),
        grounding: list(cm.grounding, g => ({ doc: str(g && g.doc, 60), note: str(g && g.note, 300) }), 6),
        flags: list(cm.flags, f => str(f, 300), 4),
        before: { shot: shotUrl(b.shot), target: rect(b.target), label: str(b.label, 120) },
        after: {
          shot: shotUrl(af.shot), target: rect(af.target),
          mark: { x: num(m.x, 0, 375, 12), y: num(m.y, 0, 812, 600), w: num(m.w, 120, 375, 300), arrow: ['up', 'down', 'none'].includes(m.arrow) ? m.arrow : 'none', arrowX: num(m.arrowX, 8, 360, 40) },
        },
        content: { headline: str(c.headline, 80), body: str(c.body, 200), cta: str(c.cta, 30), secondary: str(c.secondary, 30) },
        variants: list(cm.variants, v => ({ name: str(v && v.name, 60), headline: str(v && v.headline, 80), body: str(v && v.body, 200), cta: str(v && v.cta, 30) }), 4),
      };
    }, 8); // keep suggestions without a screenshot: the Studio shows them with a note instead
    if (!ivs.length) return null;
    ivs.forEach((cm, i) => { if (ivs.findIndex(o => o.id === cm.id) !== i) cm.id += '-' + (i + 1); });
    return {
      site, live: true, analyzedOn: str(r.analyzedOn, 40), device: str(r.device, 40), method: str(r.method, 300),
      pagesVisited: list(r.pagesVisited, p => str(p, 120), 10),
      documents: list(r.documents, d => ({ name: str(d && d.name, 60), from: str(d && d.from, 40), used: str(d && d.used, 200) }), 8),
      style: { source: str(s.source, 200), bg: color(s.bg, '#FFFFFF'), text: color(s.text, '#111827'), muted: color(s.muted, '#6B7280'), accent: color(s.accent, '#2563EB'), font: fontOf(s.font), radius: radiusOf(s.radius) },
      interventions: ivs,
      knowledge: list(r.knowledge, k => ({ category: str(k && k.category, 40), item: str(k && k.item, 120), detail: str(k && k.detail, 400), source: str(k && k.source, 120) }), 40),
      painPoints: list(r.painPoints, p => ({ title: str(p && p.title, 120), where: str(p && p.where, 80), detail: str(p && p.detail, 400), source: str(p && p.source, 120), kind: ['recording', 'metrics', 'site'].includes(p && p.kind) ? p.kind : 'site' }), 12),
      inputsRead: list(r.inputsRead, x => ({ name: str(x && x.name, 120), kind: str(x && x.kind, 30), status: str(x && x.status, 30), note: str(x && x.note, 200) }), 40),
    };
  }
  const adopt = result => { const a = cleanLive(result); if (a) DATA[a.site] = a; return a; };
  const sevCls = { Critical: 'bg-gray-800 text-white', High: 'bg-gray-200 text-gray-700', Medium: 'bg-gray-100 text-gray-600', Low: 'bg-gray-50 text-gray-500' };
  const sevPill = sev => `<span class="rounded px-1.5 py-0.5 ${sevCls[sev] || sevCls.Low}" style="font-size: 10px; line-height: 1.2;">${esc(sev)}</span>`;
  const openLink = (site, id) => `#/studio?site=${encodeURIComponent(site)}&cm=${encodeURIComponent(id)}`;

  /* Knowledge Base: the website, recording, document and metrics inputs live in index.html. */

  /* ---------- What the user added in the Knowledge Base (files, links, metrics) ---------- */
  function gatherInputs() {
    const k = window.kdInputs || {};
    const metrics = typeof window.kdMetricsFiles === 'function' ? window.kdMetricsFiles() : [];
    const g = {
      recordings: [...(k.recordings || [])], documents: [...(k.documents || [])], metrics,
      links: { recordings: [...(k.recLinks || [])], documents: [...(k.docLinks || [])] },
    };
    g.fileCount = g.recordings.length + g.documents.length + g.metrics.length;
    g.linkCount = g.links.recordings.length + g.links.documents.length;
    g.any = g.fileCount + g.linkCount > 0;
    g.evidence = g.recordings.length + g.metrics.length + g.links.recordings.length > 0; // documents alone show no user behavior
    const parts = [];
    const n = (c, w) => c ? `${c} ${w}${c > 1 ? 's' : ''}` : '';
    [n(g.recordings.length, 'recording'), n(g.documents.length, 'document'), n(g.metrics.length, 'metrics file'), n(g.linkCount, 'link')].forEach(x => x && parts.push(x));
    g.summary = parts.join(', ');
    return g;
  }
  // Send one file to the agent computer. Big recordings can take a while, so allow up to 10 minutes.
  async function upload(kind, name, body, pass, intake) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 600000);
    const q = new URLSearchParams({ kind, name }); if (intake) q.set('intake', intake);
    try {
      const r = await fetch(`${AGENT_URL}/upload?${q}`, { method: 'POST', body, signal: ctl.signal, headers: { 'X-Demo-Password': pass } });
      let b = {}; try { b = await r.json(); } catch (e) {}
      return { status: r.status, body: b };
    } catch (e) { return { status: 0, body: {} }; } finally { clearTimeout(timer); }
  }

  /* ---------- Knowledge Base and Dashboard: what the agent learned ---------- */
  const kindIcon = { recording: 'video', metrics: 'chart-no-axes-column', site: 'smartphone' };
  function renderLearned(a) {
    const kb = $('#kb-ai'), kbEmpty = $('#kb-empty');
    const know = (a && a.knowledge) || [], pains = (a && a.painPoints) || [];
    if (kb) {
      kb.classList.toggle('hidden', !know.length); kbEmpty && kbEmpty.classList.toggle('hidden', !!know.length);
      const cats = [...new Set(know.map(k => k.category || 'Other'))];
      kb.innerHTML = know.length ? `<div class="pt-2"><h2 class="text-gray-900" style="font-size: 16px; font-weight: 600;">What the AI learned</h2><p class="text-sm text-gray-400 mt-0.5">From ${esc(a.site)}'s documents. Each item shows where it came from.</p></div>
        ${cats.map(c => `<div class="bg-white border border-gray-200 rounded"><div class="px-4 py-3 border-b border-gray-200 text-sm text-gray-900" style="font-weight: 600;">${esc(c)}</div>
          <ul class="divide-y divide-gray-50">${know.filter(k => (k.category || 'Other') === c).map(k => `<li class="px-4 py-3"><p class="text-sm text-gray-800" style="font-weight: 500;">${esc(k.item)}</p>${k.detail ? `<p class="text-xs text-gray-500 mt-0.5 leading-relaxed">${esc(k.detail)}</p>` : ''}<p class="text-xs text-gray-400 mt-1 flex items-center gap-1"><i data-icon="file-text" s="11"></i>${esc(k.source)}</p></li>`).join('')}</ul></div>`).join('')}` : '';
    }
  }

  /* ---------- Which recommendations the user chose to generate ---------- */
  const GEN_KEY = 'kae.generated-v1';
  const genAll = () => { try { return JSON.parse(localStorage.getItem(GEN_KEY)) || {}; } catch (e) { return {}; } };
  const genIds = site => genAll()[site] || [];
  const genAdd = (site, ids) => { const all = genAll(); all[site] = [...new Set([...(all[site] || []), ...ids])]; try { localStorage.setItem(GEN_KEY, JSON.stringify(all)); } catch (e) {} };
  const studioList = (a, cm) => { const ids = genIds(a.site); return a.interventions.filter(c => ids.includes(c.id) || c === cm); };

  /* ---------- Dashboard → Opportunity Queue ---------- */
  // One row per issue. Suggestions that fix the same issue (for example a tip in the cart and a reminder on the
  // homepage) share an `issueId` and appear together in that row's "View" dropdown.
  const goalOf = cm => {
    if (cm.kpi) return cm.kpi;
    const g = (cm.grounding || []).find(x => /goal/i.test(x.doc || ''));
    if (!g) return '';
    let t = String(g.note || '').trim();
    const m = t.match(/^goal\s*\d+\s*[:\-–—]\s*(.+)$/i);
    if (m) t = m[1];
    t = t.split(/[:.;]/)[0].trim();
    return t.length > 70 ? t.slice(0, 67).trimEnd() + '…' : t;
  };
  const dash = why => `<span class="text-gray-300" title="${esc(why)}">—</span>`;
  const closeMenu = () => {};
  const lc = t => { t = String(t || '').trim(); return t ? t.charAt(0).toLowerCase() + t.slice(1) : ''; };
  // The "Proposed solution" panel that opens under an issue row and pushes the table down
  function detailRow(a, cms, colspan, readonly) {
    return `<tr data-ai data-detail="${esc(cms.map(c => c.id).join(','))}" style="background: #fafcff;"><td colspan="${colspan}" class="px-4 pb-4 pt-1 border-b border-gray-100">
      <div class="border border-gray-200 rounded bg-white" style="position: sticky; left: 16px; width: var(--qw, 100%);">
        <p class="px-4 pt-3 text-sm text-gray-900" style="font-weight: 600;">Proposed solution${cms.length > 1 ? 's' : ''}</p>
        <p class="px-4 pb-2 text-xs text-gray-400">${readonly ? 'Restore this opportunity to generate a design.' : (cms.length > 1 ? 'Tick the ones you want to go with. ' : '') + 'The design appears after you generate.'}</p>
        <div class="divide-y divide-gray-50">${cms.map(cm => `
          <label class="flex items-start gap-3 px-4 py-3 ${cms.length === 1 || readonly ? '' : 'hover:bg-blue-50 cursor-pointer'}">
            ${readonly ? '' : `<input type="checkbox" value="${esc(cm.id)}" class="mt-1 flex-shrink-0${cms.length === 1 ? ' hidden' : ''}"${cms.length === 1 ? ' checked' : ''}>`}
            <span class="min-w-0 text-sm text-gray-800 leading-snug">
              <span class="block" style="font-weight: 500;">${esc(cm.name)}</span>
              ${cm.suggestion ? `<span class="block text-xs text-gray-600 mt-1"><span class="text-gray-400">How it influences behavior: </span>${esc(cm.suggestion)}</span>` : ''}
              ${cm.why ? `<span class="block text-xs text-gray-500 mt-0.5">${esc(cm.why)}</span>` : ''}
              <span class="block text-xs text-gray-500 mt-1.5"><i data-icon="map-pin inline -mt-0.5" s="11"></i> Where to put it: <span class="text-gray-800" style="font-weight: 500;">${esc(cm.page)}</span></span>
            </span></label>`).join('')}</div>
        ${readonly ? '' : `<div class="flex justify-end px-4 py-3 border-t border-gray-100"><button type="button" data-generate data-site="${esc(a.site)}" class="text-xs bg-blue-600 text-white rounded px-3 py-2 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-default"${cms.length === 1 ? '' : ' disabled'}>Generate + open in Studio</button></div>`}
      </div></td></tr>`;
  }
  document.addEventListener('change', e => {
    const d = e.target.closest && e.target.closest('tr[data-detail]');
    if (d) d.querySelector('[data-generate]').disabled = !d.querySelector('input:checked');
  });
  document.addEventListener('click', e => {
    const gen = e.target.closest('[data-generate]');
    if (gen) {
      const a = analysisFor(gen.dataset.site), d = gen.closest('tr[data-detail]');
      const ids = d ? [...d.querySelectorAll('input:checked')].map(i => i.value) : [];
      if (!a || !ids.length) return;
      genAdd(a.site, ids);
      location.hash = openLink(a.site, ids[0]);
      return;
    }
    const btn = e.target.closest('[data-view-menu]');
    if (!btn) return;
    const tr = btn.closest('tr'), next = tr.nextElementSibling;
    const open = next && next.dataset.detail === btn.dataset.viewMenu;
    if (open) { next.remove(); btn.setAttribute('aria-expanded', 'false'); btn.querySelector('svg')?.style.setProperty('transform', ''); return; }
    const a = analysisFor(btn.dataset.site); if (!a) return;
    const cms = btn.dataset.viewMenu.split(',').map(id => a.interventions.find(c => c.id === id)).filter(Boolean);
    tr.insertAdjacentHTML('afterend', detailRow(a, cms, tr.children.length, !!tr.closest('#trash-root')));
    const sc = tr.closest('.overflow-x-auto'); if (sc) tr.nextElementSibling.querySelector('div').style.setProperty('--qw', (sc.clientWidth - 32) + 'px');
    btn.setAttribute('aria-expanded', 'true'); btn.querySelector('svg')?.style.setProperty('transform', 'rotate(180deg)');
    icons();
  });

  /* ---------- Filters, delete, Trash and restore ---------- */
  const TRASH_KEY = 'kae.trash-v1', RESTORED_KEY = 'kae.restored-v1', RESTORED_MS = 24 * 3600 * 1000;
  const jget = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
  const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const trashOf = site => jget(TRASH_KEY)[site] || {};
  const setTrash = (site, o) => { const all = jget(TRASH_KEY); all[site] = o; jset(TRASH_KEY, all); };
  const restoredKeys = site => { const r = jget(RESTORED_KEY)[site] || {}, now = Date.now(); return Object.keys(r).filter(k => now - r[k] < RESTORED_MS); };
  const markRestored = (site, keys) => { const all = jget(RESTORED_KEY); const r = all[site] || {}; keys.forEach(k => r[k] = Date.now()); all[site] = r; jset(RESTORED_KEY, all); };
  const unmarkRestored = (site, key) => { const all = jget(RESTORED_KEY); if (all[site]) { delete all[site][key]; jset(RESTORED_KEY, all); } };
  const SEV_ORDER = ['Critical', 'High', 'Medium', 'Low'];
  const FILTER = { sev: '', loc: '', kpi: '' };
  const FILTER_LABEL = { sev: 'priorities', loc: 'locations', kpi: 'KPIs' };

  const groupsOf = a => {
    const groups = [];
    a.interventions.forEach(cm => {
      const key = cm.issueId || cm.id;
      let g = groups.find(x => x.key === key);
      if (!g) groups.push(g = { key, cms: [] });
      g.cms.push(cm);
    });
    groups.forEach(g => { const cm = g.cms[0]; g.cm = cm; g.sev = cm.severity || ''; g.loc = cm.issueLocation || cm.journey || ''; g.kpi = goalOf(cm); g.title = cm.issue || cm.name; });
    return groups;
  };

  // One table row for an issue. mode "dash" has View + delete; mode "trash" has a leading checkbox and a read-only View.
  const rowHtml = (a, g, mode, recent) => {
    const cm = g.cm, conf = cm.confidence && Number.isFinite(+cm.confidence.percent) ? cm.confidence : null;
    const chip = recent ? '<span class="inline-block mt-1 text-blue-600 bg-blue-50 border border-blue-100 rounded-full px-2" style="font-size: 10px; line-height: 16px;">Recently restored</span>' : '';
    return `
      <tr data-ai data-key="${esc(g.key)}" class="border-b border-gray-50 align-top" style="background: #f5f9ff;">
        ${mode === 'trash' ? `<td class="pl-4 pr-0 py-3" style="width: 32px;"><input type="checkbox" data-restore value="${esc(g.key)}" aria-label="Select: ${esc(g.title)}" class="mt-0.5"></td>` : ''}
        <td class="${mode === 'trash' ? 'px-3' : 'px-4'} py-3" style="width: 36%; min-width: 300px;"><div class="flex items-start gap-2"><span class="flex-shrink-0 flex" style="width: 60px;">${sevPill(g.sev)}</span><div class="min-w-0"><p class="text-sm text-gray-900" style="font-weight: 500; line-height: 18px; margin-top: -1px;">${esc(g.title)}</p>${chip}</div></div></td>
        <td class="px-3 py-3 text-xs text-gray-600">${esc(g.loc)}</td>
        <td class="px-3 py-3 text-xs text-gray-700" style="min-width: 150px;">${g.kpi ? esc(g.kpi) : dash('No business goal to tie this to yet')}</td>
        <td class="px-3 py-3">${conf ? `<span class="text-sm text-blue-600" style="font-weight: 700;">${Math.round(+conf.percent)}%</span>${conf.basis ? `<span class="block text-xs text-gray-400 max-w-[150px] leading-snug">${esc(conf.basis)}</span>` : ''}` : dash('Not scored: the data does not support a number yet')}</td>
        <td class="px-3 py-3 text-xs text-gray-700">${cm.expectedOutcome ? esc(cm.expectedOutcome) : dash('Not estimated: the data does not support a number yet')}</td>
        <td class="px-3 py-3"><div class="flex items-center gap-1.5"><button type="button" data-view-menu="${g.cms.map(c => esc(c.id)).join(',')}" data-site="${esc(a.site)}" class="inline-flex items-center gap-1 text-xs border border-gray-200 bg-white rounded px-2.5 py-1.5 text-gray-700 hover:bg-gray-50" aria-haspopup="true" aria-expanded="false">View${g.cms.length > 1 ? ` (${g.cms.length})` : ''} <i data-icon="chevron-down" s="12"></i></button>${mode === 'dash' ? `<button type="button" data-del="${esc(g.key)}" data-site="${esc(a.site)}" class="p-1.5 rounded text-gray-400 hover:text-red-600 hover:bg-red-50" title="Delete" aria-label="Delete: ${esc(g.title)}"><i data-icon="trash-2" s="14"></i></button>` : ''}</div></td>
      </tr>`;
  };

  const sel = (id, key, all, vals) => `<select id="${id}" data-qf="${key}" aria-label="Filter by ${key === 'sev' ? 'priority' : key === 'loc' ? 'location' : 'KPI impact'}" class="text-xs border border-gray-200 rounded px-2 py-1.5 text-gray-600 bg-white" style="max-width: 240px;"><option value="">${all}</option>${vals.map(v => `<option value="${esc(v)}"${FILTER[key] === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;

  function confirmBox({ title, body, yes, danger }) {
    return new Promise(resolve => {
      const prev = document.activeElement;
      const o = document.createElement('div');
      o.className = 'fixed inset-0 flex items-center justify-center p-4';
      o.style.cssText = 'background: rgba(17,24,39,.45); z-index: 80;';
      o.innerHTML = `<div role="alertdialog" aria-modal="true" aria-labelledby="cf-t" class="bg-white rounded border border-gray-200 shadow-xl w-full" style="max-width: 380px;">
        <div class="px-5 pt-5"><p id="cf-t" class="text-sm text-gray-900" style="font-weight: 600;">${esc(title)}</p>${body ? `<p class="text-xs text-gray-500 mt-1.5 leading-relaxed">${esc(body)}</p>` : ''}</div>
        <div class="flex justify-end gap-2 px-5 py-4"><button type="button" data-no class="text-xs border border-gray-200 rounded px-3 py-1.5 text-gray-700 hover:bg-gray-50">Cancel</button><button type="button" data-yes class="text-xs rounded px-3 py-1.5 text-white ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}">${esc(yes)}</button></div></div>`;
      const done = v => { document.removeEventListener('keydown', onKey, true); o.remove(); prev && prev.focus && prev.focus(); resolve(v); };
      const onKey = e => {
        if (e.key === 'Escape') { e.stopPropagation(); done(false); }
        if (e.key === 'Tab') { const b = [...o.querySelectorAll('button')], i = b.indexOf(document.activeElement); e.preventDefault(); b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus(); }
      };
      o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-no]')) done(false); else if (e.target.closest('[data-yes]')) done(true); });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(o);
      o.querySelector('[data-no]').focus();
    });
  }

  function renderLive(domain) {
    $$('#live-rows tr[data-ai]').forEach(r => r.remove());
    const a = domain && analysisFor(domain);
    renderLearned(a);
    const pill = $('#live-ai-pill'), bar = $('#q-filters');
    if (!a) { pill.classList.add('hidden'); bar && (bar.innerHTML = ''); renderTrash(); return; }
    const trash = trashOf(a.site), recent = restoredKeys(a.site);
    const live = groupsOf(a).filter(g => !trash[g.key]);
    ['sev', 'loc', 'kpi'].forEach(k => { if (FILTER[k] && !live.some(g => g[k] === FILTER[k])) FILTER[k] = ''; });
    const shown = live.filter(g => ['sev', 'loc', 'kpi'].every(k => !FILTER[k] || g[k] === FILTER[k]));
    const nCm = live.reduce((n, g) => n + g.cms.length, 0);
    pill.textContent = `${live.length} issue${live.length === 1 ? '' : 's'} · ${nCm} suggestion${nCm === 1 ? '' : 's'}`;
    pill.classList.remove('hidden');
    const uniq = k => [...new Set(live.map(g => g[k]).filter(Boolean))];
    const sevs = uniq('sev').sort((x, y) => SEV_ORDER.indexOf(x) - SEV_ORDER.indexOf(y));
    const nTrash = Object.keys(trash).filter(k => groupsOf(a).some(g => g.key === k)).length;
    const filtering = FILTER.sev || FILTER.loc || FILTER.kpi;
    bar.innerHTML = `<i data-icon="funnel text-gray-400" s="13"></i>${sel('q-f-sev', 'sev', 'All priorities', sevs)}${sel('q-f-loc', 'loc', 'All locations', uniq('loc'))}${sel('q-f-kpi', 'kpi', 'All KPI impacts', uniq('kpi'))}
      ${filtering ? '<button type="button" data-qf-clear class="text-xs text-blue-600 hover:underline">Clear filters</button>' : ''}
      <span class="text-xs text-gray-400 ml-auto" aria-live="polite">Showing ${shown.length} of ${live.length}</span>
      <a href="#/trash" class="text-xs text-gray-500 hover:text-gray-800 inline-flex items-center gap-1"><i data-icon="trash-2" s="12"></i>Trash${nTrash ? ` (${nTrash})` : ''}</a>`;
    const rows = shown.length ? shown.map(g => rowHtml(a, g, 'dash', recent.includes(g.key))).join('')
      : `<tr data-ai><td colspan="6" class="px-4 py-10 text-center text-sm text-gray-400">${live.length ? 'No opportunities match these filters.' : 'Every opportunity is in the Trash.'}</td></tr>`;
    $('#live-rows').insertAdjacentHTML('afterbegin', rows);
    icons();
    renderTrash();
  }

  function renderTrash() {
    const root = $('#trash-root'); if (!root) return;
    const a = analysisFor(domainOf(store.get() || ''));
    const trash = a ? trashOf(a.site) : {};
    const items = a ? groupsOf(a).filter(g => trash[g.key]) : [];
    root.innerHTML = `<div><h1 class="text-gray-900" style="font-size: 22px; font-weight: 600;">Trash</h1><p class="text-sm text-gray-400 mt-0.5">Opportunities you deleted from the Dashboard. Tick the ones you want back and press Restore.</p></div>
      ${items.length ? `<div class="bg-white border border-gray-200 rounded">
        <div class="flex items-center justify-between gap-3 flex-wrap px-4 py-3 border-b border-gray-200"><div class="flex items-center gap-2"><i data-icon="trash-2 text-gray-500" s="15"></i><span class="text-sm text-gray-900" style="font-weight: 600;">Deleted opportunities</span><span class="text-xs bg-gray-50 text-gray-500 border border-gray-200 rounded-full px-2">${items.length}</span></div>
          <button type="button" id="trash-restore" class="inline-flex items-center gap-1.5 text-xs bg-blue-600 text-white rounded px-3 py-1.5 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-default" disabled><i data-icon="undo-2" s="13"></i><span>Restore</span></button></div>
        <div class="overflow-x-auto"><table class="w-full" style="min-width: 860px;">
          <thead><tr class="border-b border-gray-100 bg-gray-50"><th class="pl-4 pr-0 py-2.5 text-left" style="width: 32px;"><input type="checkbox" id="trash-all" aria-label="Select all"></th><th class="text-left text-xs text-gray-400 px-3 py-2.5">Issue</th><th class="text-left text-xs text-gray-400 px-3 py-2.5">Location</th><th class="text-left text-xs text-gray-400 px-3 py-2.5">KPI impact</th><th class="text-left text-xs text-gray-400 px-3 py-2.5">Score of solution</th><th class="text-left text-xs text-gray-400 px-3 py-2.5">Expected outcome</th><th class="text-left text-xs text-gray-400 px-3 py-2.5">Solution</th></tr></thead>
          <tbody id="trash-rows">${items.map(g => rowHtml(a, g, 'trash', false)).join('')}</tbody></table></div></div>`
      : `<div class="bg-white border border-gray-200 rounded px-6 py-10 text-center"><div class="w-10 h-10 mx-auto rounded-full bg-gray-50 border border-gray-200 flex items-center justify-center mb-3"><i data-icon="trash-2 text-gray-400" s="18"></i></div><p class="text-sm text-gray-800" style="font-weight: 600;">Trash is empty</p><p class="text-xs text-gray-400 mt-1">Opportunities you delete from the Dashboard show up here, and you can restore them.</p></div>`}`;
    icons();
  }
  const syncRestoreBtn = () => {
    const boxes = $$('#trash-rows input[data-restore]'), n = boxes.filter(b => b.checked).length;
    const btn = $('#trash-restore'); if (btn) { btn.disabled = !n; btn.querySelector('span').textContent = n ? `Restore (${n})` : 'Restore'; }
    const all = $('#trash-all'); if (all) { all.checked = n > 0 && n === boxes.length; all.indeterminate = n > 0 && n < boxes.length; }
  };
  document.addEventListener('change', e => {
    if (e.target.matches('[data-qf]')) {
      FILTER[e.target.dataset.qf] = e.target.value;
      const a = analysisFor(domainOf(store.get() || '')); if (a) renderLive(a.site);
      $('#' + e.target.id)?.focus();
    } else if (e.target.id === 'trash-all') {
      $$('#trash-rows input[data-restore]').forEach(b => b.checked = e.target.checked); syncRestoreBtn();
    } else if (e.target.matches('input[data-restore]')) syncRestoreBtn();
  });
  document.addEventListener('click', async e => {
    if (e.target.closest('[data-qf-clear]')) {
      FILTER.sev = FILTER.loc = FILTER.kpi = '';
      const a = analysisFor(domainOf(store.get() || '')); if (a) renderLive(a.site);
      return;
    }
    const del = e.target.closest('[data-del]');
    if (del) {
      const a = analysisFor(del.dataset.site); if (!a) return;
      const g = groupsOf(a).find(x => x.key === del.dataset.del); if (!g) return;
      const ok = await confirmBox({ title: 'Are you sure you want to delete?', body: `"${g.title}" moves to the Trash. You can restore it from there.`, yes: 'Delete', danger: true });
      if (!ok) return;
      const t = trashOf(a.site); t[g.key] = Date.now(); setTrash(a.site, t); unmarkRestored(a.site, g.key);
      renderLive(a.site);
      return;
    }
    if (e.target.closest('#trash-restore')) {
      const a = analysisFor(domainOf(store.get() || '')); if (!a) return;
      const keys = $$('#trash-rows input[data-restore]:checked').map(b => b.value);
      if (!keys.length) return;
      const n = keys.length;
      const ok = await confirmBox({ title: `Restore ${n} opportunit${n === 1 ? 'y' : 'ies'} back to the Dashboard?`, body: 'They will show on the Dashboard with a "Recently restored" tag.', yes: 'Yes, restore' });
      if (!ok) return;
      const t = trashOf(a.site); keys.forEach(k => delete t[k]); setTrash(a.site, t); markRestored(a.site, keys);
      renderLive(a.site);
      location.hash = '#/';
    }
  });
  addEventListener('hashchange', renderTrash);

  /* ---------- Knowledge Base → Review with AI: run the review ---------- */
  let scanRun = 0;
  $('#org-save').addEventListener('click', () => runScan($('#org-product').value));
  function runScan(raw) {
    const run = ++scanRun;
    const box = $('#org-scan');
    box.className = 'border border-gray-200 rounded p-4 bg-gray-50';
    setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
    const domain = domainOf(raw);
    if (!domain) { box.innerHTML = '<p class="text-xs text-gray-600">Enter a website address, like dell.com.</p>'; return; }
    store.set(raw.trim());
    const a = analysisFor(domain);
    renderLive(null);
    // New files or links always get a fresh live review, even for a site that was reviewed before
    if (AGENT_URL && (!a || gatherInputs().any)) { liveFlow(domain, run); return; }
    const docs = a ? a.documents.filter(d => d.from !== 'Not uploaded').map(d => d.name).join(', ') : 'Knowledge Base';
    const lines = [`Reading your documents: ${docs}`];
    if (a && a.documents.some(d => d.from === 'Not uploaded')) lines.push(`No design system uploaded: copying colors and fonts from ${a.site}`);
    lines.push(`Opening ${a ? a.site : domain} on a phone-size screen`);
    if (a) { a.pagesVisited.forEach(p => lines.push('Visiting: ' + p)); lines.push('Looking for places where people could get stuck'); }
    box.innerHTML = `
      <div class="flex items-center gap-2 mb-3"><i data-icon="brain text-blue-600" s="14"></i><p class="text-sm text-gray-800" style="font-weight: 600;">AI is reviewing ${esc(a ? a.site : domain)}</p></div>
      <ol id="scan-lines" class="space-y-1.5"></ol><div id="scan-result"></div>`;
    icons();
    let i = 0;
    const tick = () => {
      if (run !== scanRun) return;
      const ol = $('#scan-lines');
      const prev = ol.lastElementChild;
      if (prev) prev.innerHTML = prev.innerHTML.replace('animate-spin text-blue-500', 'text-gray-400').replace('loader-circle', 'check');
      if (i < lines.length) {
        ol.insertAdjacentHTML('beforeend', `<li class="flex items-center gap-2 text-xs text-gray-600"><i data-icon="loader-circle animate-spin text-blue-500" s="12"></i>${esc(lines[i++])}</li>`);
        icons();
        setTimeout(tick, 550);
      } else {
        $$('#scan-lines svg.animate-spin').forEach(s => s.classList.remove('animate-spin'));
        finish();
      }
    };
    const finish = () => {
      const res = $('#scan-result');
      if (!a) {
        res.innerHTML = `<div class="mt-3 border-t border-gray-200 pt-3">
          <p class="text-sm text-gray-800" style="font-weight: 500;">No review for ${esc(domain)} yet</p>
          <p class="text-xs text-gray-500 mt-1">In this demo the AI runs from Claude. Ask Claude: <span class="font-mono text-gray-700">run the coach mark agent on ${esc(domain)}</span>, then save again.</p></div>`;
        return;
      }
      showFound(a);
    };
    tick();
  }

  function showFound(a) {
    renderLive(a.site);
    $('#scan-result').innerHTML = `<div class="mt-3 border-t border-gray-200 pt-3">
      <p class="text-sm text-gray-800" style="font-weight: 600;">Found ${a.interventions.length} written recommendations for ${esc(a.site)}</p>
      <ul class="mt-2 space-y-1.5">${a.interventions.map(cm => `<li class="flex items-start gap-2 text-xs"><span class="flex-shrink-0 w-14">${sevPill(cm.severity)}</span><span><span class="text-gray-700">${esc(cm.name)}</span><span class="block text-gray-400">${esc(cm.page)}</span></span></li>`).join('')}</ul>
      ${a.inputsRead && a.inputsRead.length ? `<p class="text-xs text-gray-500 mt-3" style="font-weight: 500;">Your files and links</p><ul class="mt-1 space-y-1">${a.inputsRead.map(x => `<li class="text-xs flex gap-2"><span class="${x.status === 'Read' ? 'text-gray-500' : 'text-red-500'} flex-shrink-0 w-24">${esc(x.status)}</span><span class="text-gray-700 min-w-0 break-words">${esc(x.name)}${x.note ? `<span class="block text-gray-400">${esc(x.note)}</span>` : ''}</span></li>`).join('')}</ul>` : ''}
      <div class="flex items-center gap-3 mt-3"><a href="#/" class="text-xs bg-blue-600 text-white rounded px-3 py-1.5 hover:bg-blue-700">Choose recommendations in the Opportunity Queue →</a>${a.knowledge && a.knowledge.length ? '<span class="text-xs text-gray-400">What the AI learned is below.</span>' : ''}</div>
      <p class="text-xs text-gray-400 mt-3">${a.live ? 'Reviewed live' : 'Demo: these findings were produced'} by the coach mark agent on ${esc(a.analyzedOn)} (${esc(a.device)}). ${esc(a.method)}</p></div>`;
    icons();
  }

  /* ---------- Live review: password → queue → progress → results ---------- */
  const scanHead = title => `
    <div class="flex items-center gap-2 mb-3"><i data-icon="brain text-blue-600" s="14"></i><p id="scan-title" class="text-sm text-gray-800" style="font-weight: 600;">${esc(title)}</p></div>
    <ol id="scan-lines" class="space-y-1.5"></ol><p id="scan-note" class="text-xs text-gray-400 mt-2"></p><div id="scan-result"></div>`;
  const openScanBox = title => {
    const box = $('#org-scan');
    box.className = 'border border-gray-200 rounded p-4 bg-gray-50';
    box.innerHTML = scanHead(title);
    icons();
  };
  const setLines = (lines, spinningLast) => {
    const ol = $('#scan-lines'); if (!ol) return;
    ol.innerHTML = lines.map((t, i) => {
      const spin = spinningLast && i === lines.length - 1;
      return `<li class="flex items-center gap-2 text-xs text-gray-600"><i data-icon="${spin ? 'loader-circle animate-spin text-blue-500' : 'check text-gray-400'}" s="12"></i><span>${esc(t)}</span></li>`;
    }).join('');
    icons();
  };
  const setNote = t => { const n = $('#scan-note'); if (n) n.textContent = t || ''; };
  const showMsg = (title, text) => {
    setNote('');
    $$('#scan-lines svg.animate-spin').forEach(s => s.classList.remove('animate-spin'));
    $('#scan-result').innerHTML = `<div class="mt-3 border-t border-gray-200 pt-3"><p class="text-sm text-gray-800" style="font-weight: 500;">${esc(title)}</p><p class="text-xs text-gray-500 mt-1">${esc(text)}</p></div>`;
  };
  const errorText = {
    wrong_password: ['Wrong demo password', 'Check the password and try again.'],
    too_many_attempts: ['Too many tries', 'Wait a little while, then try again.'],
    daily_limit: ['Today’s live reviews are used up', 'The limit resets tomorrow. Sites already reviewed still work.'],
    queue_full: ['The agent is busy', 'Several reviews are already waiting. Try again in a while.'],
    bad_site: ['That doesn’t look like a website address', 'Enter something like nike.com.'],
    site_not_found: ['That website couldn’t be found', 'Check the spelling, like nike.com.'],
    bad_request: ['Something went wrong sending the request', 'Try again.'],
    no_inputs: ['Nothing to review yet', 'Add a session recording or analytics data first.'],
    no_evidence: ['Add a session recording or analytics data', 'Business documents alone don’t show where people run into problems.'],
  };

  async function liveFlow(domain, run) {
    const inputs = gatherInputs();
    openScanBox(`Checking ${domain}`);
    if (!inputs.any) {
      setLines([`Looking for a saved review of ${domain}`], true);
      const saved = await agent('/results/' + encodeURIComponent(domain));
      if (run !== scanRun) return;
      if (saved.status === 200 && saved.body.result) {
        const a = adopt(saved.body.result);
        if (a) { setLines([`Found a saved review of ${a.site}`], false); return showFound(a); }
      }
    } else setLines([`Getting ready to send your ${inputs.summary}`], true);
    if (!inputs.evidence) {
      setLines([inputs.any ? `You added ${inputs.summary}` : `No saved review of ${domain} yet`], false);
      return showMsg('Add a session recording or analytics data first', 'The AI finds where people run into problems from session recordings and analytics data. Business documents help it tailor the suggestions.');
    }
    const h = await agent('/health');
    if (run !== scanRun) return;
    setLines([inputs.any ? `You added ${inputs.summary}` : `No saved review of ${domain} yet`], false);
    if (h.status !== 200 || !h.body.ok) {
      return showMsg('The live AI agent is offline right now', 'The computer that runs live reviews can’t be reached. Sites already reviewed still work: dell.com, apple.com and deloittedigital.com.');
    }
    const left = Number.isFinite(h.body.dailyLimit) && Number.isFinite(h.body.reviewsToday) ? Math.max(0, h.body.dailyLimit - h.body.reviewsToday) : null;
    $('#scan-result').innerHTML = `<div class="mt-3 border-t border-gray-200 pt-3">
      <p class="text-sm text-gray-800" style="font-weight: 500;">Run a live AI review of ${esc(domain)}?</p>
      <p class="text-xs text-gray-500 mt-1">The agent reads your ${esc(inputs.summary)}, finds where people run into problems and suggests coach marks. It doesn't open your website. Your files are deleted from the agent computer when the review ends. It takes about 10–20 minutes.${left !== null ? ` Live reviews left today: ${left}.` : ''}</p>
      <label for="live-pass" class="text-xs text-gray-400 block mt-3 mb-1">Demo password</label>
      <div class="flex items-center gap-2">
        <input id="live-pass" type="password" autocomplete="off" class="border border-gray-200 rounded px-2.5 py-1.5 text-sm w-48 focus:outline-none focus:border-blue-400">
        <button id="live-start" type="button" class="text-xs bg-blue-600 text-white rounded px-3 py-2 hover:bg-blue-700">Start review</button>
      </div>
      <p id="live-err" class="text-xs text-red-600 mt-1.5" role="alert"></p></div>`;
    const start = async () => {
      const pass = $('#live-pass').value;
      if (!pass) { $('#live-err').textContent = 'Enter the demo password.'; return; }
      $('#live-start').disabled = true; $('#live-err').textContent = '';
      // Send files first (one at a time), then start the review with them
      let intake = '';
      const queueFiles = [
        ...inputs.recordings.map(f => ['recording', f.name, f]),
        ...inputs.documents.map(f => ['document', f.name, f]),
        ...inputs.metrics.map(m => ['metrics', m.name, new Blob([m.csv], { type: 'text/csv' })]),
      ];
      const sent = [];
      for (let i = 0; i < queueFiles.length; i++) {
        const [kind, name, body] = queueFiles[i];
        setLines([...sent, `Sending ${name} (${i + 1} of ${queueFiles.length})`], true);
        const u = await upload(kind, name, body, pass, intake);
        if (run !== scanRun) return;
        if (u.status === 200 && u.body.intake) { intake = String(u.body.intake); sent.push(`Sent ${name}`); continue; }
        setLines(sent, false);
        $('#live-start').disabled = false;
        const why = { wrong_password: 'Wrong demo password.', too_many_attempts: 'Too many tries. Wait a little while.', too_big: `${name} is too big (limit ${u.body.limitMB || ''} MB).`, bad_file_type: `${name} is a file type the agent can't read.`, too_many_files: 'Too many files for one review.' }[u.body.error];
        $('#live-err').textContent = why || (u.status === 0 ? `Couldn't send ${name}. Check the agent computer is on, then try again.` : `Couldn't send ${name}. Try again.`);
        return;
      }
      const r = await agent('/review', { method: 'POST', body: JSON.stringify({ site: domain, password: pass, intake: intake || undefined, links: inputs.linkCount ? inputs.links : undefined }) });
      if (run !== scanRun) return;
      if (r.status === 200 && r.body.result) {
        const a = adopt(r.body.result);
        return a ? showFound(a) : showMsg('The saved review couldn’t be read', 'Try again later.');
      }
      if (r.status === 202 && r.body.jobId) {
        jobStore.set({ jobId: String(r.body.jobId), site: domain });
        $('#scan-result').innerHTML = '';
        $('#scan-title').textContent = `AI is reviewing ${domain}`;
        return pollJob(String(r.body.jobId), domain, run);
      }
      $('#live-start').disabled = false;
      const [title, text] = errorText[r.body.error] || (r.status === 0 ? ['Can’t reach the agent computer', 'Check that it’s on, then try again.'] : ['Something went wrong', 'Try again.']);
      $('#live-err').textContent = `${title}. ${text}`;
    };
    $('#live-start').addEventListener('click', start);
    $('#live-pass').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); start(); } });
    $('#live-pass').focus();
  }

  async function pollJob(jobId, domain, run) {
    if (run !== scanRun) return;
    const r = await agent('/review/' + encodeURIComponent(jobId));
    if (run !== scanRun) return;
    const again = ms => setTimeout(() => pollJob(jobId, domain, run), ms);
    if (r.status === 404) { jobStore.set(null); return showMsg('This review was lost', 'The agent computer may have restarted. Press Review with AI to start again.'); }
    if (r.status !== 200) { setNote('Can’t reach the agent computer right now. Still trying…'); return again(15000); }
    const b = r.body;
    const steps = list(b.steps, s => str(s, 160), 40);
    if (b.status === 'queued') {
      setLines([...steps, Number.isFinite(b.position) ? `Waiting in line (position ${b.position})` : 'Waiting in line'], true);
      setNote('You can leave this page open. Results appear here and in the Opportunity Queue.');
      return again(5000);
    }
    if (b.status === 'running') {
      setLines(steps.length ? steps : ['Reading your files'], true);
      setNote('A live review takes about 10–20 minutes. You can leave this page open.');
      return again(5000);
    }
    jobStore.set(null);
    setLines(steps, false);
    if (b.status === 'done') {
      const a = adopt(b.result);
      setNote('');
      return a ? showFound(a) : showMsg('The review finished, but its results couldn’t be read', 'Press Review with AI to try again.');
    }
    if (b.status === 'blocked') return showMsg(`${domain} turned the agent away`, `${str(b.reason, 200)} Some sites block automated browsers. Try another site.`.trim());
    return showMsg('The review didn’t finish', str(b.reason, 200) || 'Press Review with AI to try again.');
  }

  /* ---------- Coach Mark Studio: design suggestion on the canvas ---------- */
  let cur = null;      // { a, cm, content, pos }
  let mode = 'after';

  const setSelect = (id, value) => {
    const sel = $('#' + id); if (!sel) return;
    if (![...sel.options].some(o => o.text === value)) sel.add(new Option(value));
    sel.value = [...sel.options].find(o => o.text === value).value;
  };
  const setVal = (id, v) => { const el = $('#' + id); if (el) el.value = v ?? ''; };

  function openCM(site, id) {
    const a = site && analysisFor(site);
    if (!a) return;
    const cm = a.interventions.find(c => c.id === id) || a.interventions[0];
    cur = { a, cm, content: { ...cm.content }, pos: null };
    mode = 'after';
    $('#canvas').classList.add('hidden');
    $('#site-view').classList.remove('hidden');
    $('#site-view').parentElement.classList.replace('p-6', 'p-4');

    const chev = '<i data-icon="chevron-right" s="11"></i>';
    $('#studio-crumb').innerHTML = `<span class="text-gray-700" style="font-weight: 500;">${esc(cm.name)}</span>${chev}<span>${esc(cm.journey)}</span>${chev}<span>${esc(a.site)} · ${esc(cm.page)}</span>`;
    if ($('#anchor-code')) {
      $('#anchor-code').textContent = cm.selector;
      $('#anchor-conf').textContent = a.painPoints && a.painPoints.length ? '· Evidence: session recordings and analytics' : '· Evidence: seen in a phone walkthrough, not yet in analytics';
    }

    const list = studioList(a, cm);
    const idx = list.indexOf(cm);
    $('#steps').innerHTML = list.map((c, i) => `
      <a href="${openLink(a.site, c.id)}" class="flex items-center gap-1.5 text-xs rounded px-3 py-1.5 flex-shrink-0 transition-colors border ${c === cm ? 'bg-blue-50 border-blue-200 text-blue-600' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}">
        <span class="w-4 h-4 rounded-full border border-current flex items-center justify-center" style="font-size: 9px;">${i + 1}</span><span class="max-w-[150px] truncate">${esc(c.name)}</span></a>`).join('') +
      `<span class="text-xs text-gray-300 ml-2 flex-shrink-0">AI suggestions for ${esc(a.site)}</span>`;
    $('#step-count').textContent = `Suggestion ${idx + 1} of ${list.length}`;
    $('#prev').disabled = idx === 0;
    $('#next').disabled = idx === list.length - 1;

    setVal('cm-headline', cm.content.headline);
    setVal('cm-body', cm.content.body);
    setVal('cm-cta', cm.content.cta);
    setVal('cm-cta2', cm.content.secondary);
    setVal('cm-anchor', cm.selector);
    setVal('cm-dom', cm.selector);
    setVal('cm-key', `cm_${a.site.replace(/\W+/g, '_')}_${cm.id.toLowerCase().replace(/\W+/g, '_')}`);
    setSelect('cm-theme', 'Brand');
    setSelect('cm-position', cm.after.mark.arrow === 'up' ? 'Bottom' : cm.after.mark.arrow === 'down' ? 'Top' : 'Center');
    setSelect('cm-trigger', cm.trigger);
    setSelect('cm-audience', cm.audience);
    setSelect('cm-freq', cm.frequency);
    setSelect('cm-dismiss', cm.dismissal);
    $$('[data-type]').forEach(b => swap(b, b.textContent.replace('→', '').trim() === cm.type, 'bg-blue-50 text-blue-600', 'text-gray-600 hover:bg-gray-50'));
    // Show only the intervention types the AI's suggestions use
    const used = new Set(list.map(i => i.type));
    $$('[data-type]').forEach(b => b.classList.toggle('hidden', !used.has(b.textContent.replace('→', '').trim())));
    $$('#type-tree [data-group]').forEach(g => {
      const any = !!g.querySelector('[data-type]:not(.hidden)'), body = g.lastElementChild;
      g.classList.toggle('hidden', !any);
      if (any && body) { body.classList.remove('hidden'); const ch = g.querySelector('[data-group-toggle] svg, [data-group-toggle] i'); ch && ch.classList.add('rotate-90'); }
    });
    const vp = $('#viewport'); vp.value = 'mobile'; vp.disabled = true; vp.title = 'Captured on a phone-size screen';

    $('#variant-note').textContent = 'AI generated';
    $('#variant-list').innerHTML = cm.variants.map((v, i) => `
      <button data-sv="${i}" class="w-full text-left p-2.5 rounded border transition-colors ${i === 0 ? 'border-blue-300 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}">
        <p class="text-xs text-gray-700" style="font-weight: ${i === 0 ? 500 : 400};">${esc(v.name)}</p>
        <p class="text-xs text-gray-400 mt-1">“${esc(v.headline)}”</p></button>`).join('');
    $$('[data-sv]').forEach(b => b.addEventListener('click', () => {
      const v = cm.variants[+b.dataset.sv];
      $$('[data-sv]').forEach(o => { swap(o, o === b, 'border-blue-300 bg-blue-50', 'border-gray-200 hover:border-gray-300'); o.querySelector('p').style.fontWeight = o === b ? 500 : 400; });
      Object.assign(cur.content, { headline: v.headline, body: v.body, cta: v.cta });
      setVal('cm-headline', v.headline); setVal('cm-body', v.body); setVal('cm-cta', v.cta);
      mode = 'after'; renderCanvas();
    }));

    renderCanvas();
  }

  // Next/Prev step between suggestions while a site review is open
  const jump = d => e => {
    if (!cur) return;
    e.stopImmediatePropagation();
    const list = studioList(cur.a, cur.cm), i = list.indexOf(cur.cm) + d;
    if (list[i]) location.hash = openLink(cur.a.site, list[i].id);
  };
  $('#prev').addEventListener('click', jump(-1), true);
  $('#next').addEventListener('click', jump(1), true);

  // Editing the content fields updates the coach mark live
  [['cm-headline', 'headline'], ['cm-body', 'body'], ['cm-cta', 'cta'], ['cm-cta2', 'secondary']].forEach(([id, key]) => {
    const el = $('#' + id);
    el && el.addEventListener('input', () => { if (!cur) return; cur.content[key] = el.value; if (mode === 'after') renderMark(); });
  });

  // Style values go inside style="..." attributes: escape them (fonts contain quote marks).
  const cssVals = st => Object.fromEntries(Object.entries(st || {}).map(([k, v]) => [k, esc(v)]));
  const sec = (title, body) => `<div><p class="text-xs text-gray-400 uppercase tracking-wide mb-1" style="font-size: 10px;">${title}</p>${body}</div>`;

  function markHTML() {
    const { a, cm, content: c } = cur, s = cssVals(a.style);
    const m = { ...cm.after.mark, ...(cur.pos || {}) };
    const arrowStyle = `background: ${s.bg}; border: 1px solid #d5d9e0;`;
    const arrow = m.arrow === 'up'
      ? `<div class="cm-arrow" style="top: -7px; left: ${m.arrowX - 6}px; ${arrowStyle} border-right: 0; border-bottom: 0;"></div>`
      : m.arrow === 'down' ? `<div class="cm-arrow" style="bottom: -7px; left: ${m.arrowX - 6}px; ${arrowStyle} border-left: 0; border-top: 0;"></div>` : '';
    return `<div id="site-mark" class="absolute z-20 cursor-grab active:cursor-grabbing" style="left: ${m.x}px; top: ${m.y}px; width: ${m.w}px;">
      <div role="dialog" aria-label="${esc(c.headline)}" class="relative" style="background: ${s.bg}; color: ${s.text}; font-family: ${s.font}; border-radius: ${s.radius}; border: 1px solid #d5d9e0; padding: 12px 14px; box-shadow: 0 8px 24px rgba(14,14,14,.18);">
        ${arrow}
        <div class="flex items-start gap-2"><p class="flex-1" style="font-weight: 600; font-size: 15px; line-height: 1.3;">${esc(c.headline)}</p>
          <button aria-label="Dismiss" style="color: ${s.muted}; line-height: 1;"><i data-icon="x" s="14"></i></button></div>
        <p style="font-size: 13px; line-height: 1.4; color: ${s.muted}; margin-top: 4px;">${esc(c.body)}</p>
        <div class="flex items-center gap-3" style="margin-top: 10px;">
          <button style="background: ${s.accent}; color: #fff; border-radius: ${s.radius}; font-size: 13px; font-weight: 500; padding: 7px 12px; min-height: 36px;">${esc(c.cta)}</button>
          ${c.secondary ? `<button style="color: ${s.accent}; font-size: 13px; font-weight: 500;">${esc(c.secondary)}</button>` : ''}
        </div>
      </div></div>`;
  }
  function renderMark() {
    const old = $('#site-mark'); if (!old) return;
    old.outerHTML = markHTML(); icons(); bindDrag();
  }
  function bindDrag() {
    const el = $('#site-mark'); if (!el) return;
    el.addEventListener('mousedown', e => {
      if (e.target.closest('button')) return;
      const sx = e.clientX, sy = e.clientY, ox = el.offsetLeft, oy = el.offsetTop;
      const move = ev => { el.style.left = ox + ev.clientX - sx + 'px'; el.style.top = oy + ev.clientY - sy + 'px'; };
      const up = () => { cur.pos = { x: el.offsetLeft, y: el.offsetTop }; window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
      window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
      e.preventDefault();
    });
  }

  function renderCanvas() {
    const { a, cm } = cur, s = cssVals(a.style);
    const shot = mode === 'before' ? cm.before : cm.after;
    const t = shot.target;
    const problem = mode === 'before' && t ? `
      <div class="absolute rounded" style="left: ${t.x - 3}px; top: ${t.y - 3}px; width: ${t.w + 6}px; height: ${t.h + 6}px; border: 2px dashed #DC2626; background: rgba(220,38,38,.06);"></div>
      <div class="absolute z-10 text-white rounded px-2 py-1 shadow" style="background: #B91C1C; font-size: 11px; line-height: 1.35; max-width: 230px; left: ${Math.max(8, Math.min(t.x, 375 - 238))}px; top: ${t.y + t.h + 8 < 760 ? t.y + t.h + 8 : t.y - 44}px;">⚠ ${esc(cm.before.label)}</div>` : '';
    const highlight = mode === 'after' && t ? `<div class="absolute rounded cm-pulse pointer-events-none" style="left: ${t.x - 3}px; top: ${t.y - 3}px; width: ${t.w + 6}px; height: ${t.h + 6}px; border: 2px solid ${s.accent};"></div>` : '';
    const tab = (k, label) => `<button data-mode="${k}" class="text-xs px-3 py-1 rounded ${mode === k ? 'bg-gray-900 text-white' : 'text-gray-500 hover:text-gray-800'}">${label}</button>`;

    $('#site-view').innerHTML = `
      <div class="flex flex-wrap items-start justify-center gap-4">
        <div class="flex-shrink-0">
          <div class="flex items-center justify-between mb-2" style="width: 375px;">
            <div class="inline-flex border border-gray-200 rounded bg-white p-0.5">${tab('before', 'Before')}${tab('after', 'After: with coach mark')}</div>
            <span class="text-xs text-gray-400">${esc(a.site)} · phone</span>
          </div>
          <div class="relative bg-white border border-gray-300 shadow-sm overflow-hidden select-none" style="width: 375px; height: 812px; border-radius: 28px;">
            ${shot.shot ? `<img src="${esc(shot.shot)}" alt="Screenshot of ${esc(a.site)}: ${esc(cm.page)}" draggable="false" style="width: 375px; display: block;">`
              : `<div class="absolute inset-0 flex flex-col items-center justify-center text-center px-10 bg-gray-50"><i data-icon="image-off text-gray-300" s="28"></i><p class="text-sm text-gray-600 mt-2" style="font-weight: 500;">No screenshot of this screen</p><p class="text-xs text-gray-400 mt-1">No session recording shows ${esc(cm.page || 'this screen')}. The coach mark is shown on a blank screen.</p></div>`}
            ${problem}${highlight}${mode === 'after' ? markHTML() : ''}
          </div>
          <p class="text-xs text-gray-400 mt-2" style="width: 375px;">${mode === 'after' ? 'Drag the coach mark to move it. Edit the words in Configuration → Content.' : !shot.shot ? 'No picture: no session recording shows this screen.' : /\/rec-[^/]+$/.test(shot.shot) ? 'Picture from the company’s session recording.' : 'Screenshot of the live site as a shopper sees it today.'}</p>
        </div>
        <aside class="bg-white border border-gray-200 rounded p-3.5 space-y-3 flex-shrink-0" style="width: 248px;">
          <div class="flex items-center gap-2"><i data-icon="brain text-blue-600" s="14"></i><span class="text-sm text-gray-900" style="font-weight: 600;">AI design suggestion</span><span class="ml-auto">${sevPill(cm.severity)}</span></div>
          <p class="text-sm text-gray-900" style="font-weight: 500;">${esc(cm.name)}</p>
          ${sec('Problem', `<p class="text-xs text-gray-600 leading-relaxed">${esc(cm.problem)}</p>`)}
          ${sec('What the AI saw', `<ul class="space-y-1">${cm.evidence.map(e => `<li class="text-xs text-gray-500 leading-relaxed flex gap-1.5"><span class="text-gray-300">•</span><span>${esc(e)}</span></li>`).join('')}</ul>`)}
          ${sec('Suggestion', `<p class="text-xs text-gray-700 leading-relaxed">${esc(cm.suggestion)}</p>`)}
          ${sec('Why change', `<p class="text-xs text-gray-600 leading-relaxed">${esc(cm.why)}</p>`)}
          ${sec('Based on your documents', `<div class="space-y-1.5">${cm.grounding.map(g => `<div class="border border-blue-100 bg-blue-50 rounded px-2 py-1.5"><p class="text-xs text-blue-700" style="font-weight: 500;">${esc(g.doc)}</p><p class="text-xs text-gray-600 leading-snug">${esc(g.note)}</p></div>`).join('')}
            <div class="border border-gray-100 rounded px-2 py-1.5"><p class="text-xs text-gray-500" style="font-weight: 500;">Style</p><p class="text-xs text-gray-400 leading-snug">${esc(a.style.source)}</p></div></div>`)}
          ${sec('How to check it worked', `<p class="text-xs text-gray-600 leading-relaxed">${esc(cm.check)}</p>`)}
          ${cm.flags.length ? `<div class="border border-amber-200 bg-amber-50 rounded px-2 py-1.5"><p class="text-xs text-amber-800" style="font-weight: 500;">Needs a decision</p>${cm.flags.map(f => `<p class="text-xs text-amber-700 leading-snug mt-0.5">${esc(f)}</p>`).join('')}</div>` : ''}
          ${httpUrl(cm.pageUrl) ? `<a href="${esc(httpUrl(cm.pageUrl))}" target="_blank" rel="noopener noreferrer" class="text-xs text-blue-600 hover:underline inline-flex items-center gap-1">Open the live page <i data-icon="external-link" s="11"></i></a>` : ''}
        </aside>
      </div>`;
    $$('#site-view [data-mode]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; renderCanvas(); }));
    icons();
    bindDrag();
  }

  /* ---------- Figma: hand the open suggestion over as an editable design ---------- */
  const xml = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const wrapText = (text, font, width) => {
    const ctx = document.createElement('canvas').getContext('2d'); ctx.font = font;
    const lines = []; let line = '';
    String(text || '').split(/\s+/).filter(Boolean).forEach(w => {
      const t = line ? line + ' ' + w : w;
      if (line && ctx.measureText(t).width > width) { lines.push(line); line = w; } else line = t;
    });
    if (line) lines.push(line); return lines;
  };
  const toDataUrl = url => fetch(url, { cache: 'reload' }).then(r => r.ok ? r.blob() : Promise.reject()).then(b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); }));
  const imgSize = src => new Promise(ok => { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => ok(null); i.src = src; });
  async function figmaSVG() {
    const { a, cm, content: c } = cur, st = a.style || {};
    const m = { ...cm.after.mark, ...(cur.pos || {}) };
    const bg = st.bg || '#fff', text = st.text || '#111', muted = st.muted || '#667085', accent = st.accent || '#2563eb';
    const family = String(st.font || 'Inter, Helvetica, Arial, sans-serif').replace(/"/g, "'");
    const radius = Math.max(0, parseFloat(st.radius) || 12), W = 375, H = 812;
    let image = '', imageNote = '';
    if (cm.after.shot) {
      try {
        const data = await toDataUrl(cm.after.shot), sz = await imgSize(data);
        if (sz) image = `<image id="Screenshot" x="0" y="0" width="${W}" height="${Math.round(W * sz.h / sz.w)}" xlink:href="${data}"/>`;
      } catch (e) { imageNote = 'The screenshot could not be included.'; }
    }
    const padX = 14, innerW = m.w - 2 * padX - 22;
    const hl = wrapText(c.headline, `600 15px ${family}`, innerW), bl = wrapText(c.body, `400 13px ${family}`, m.w - 2 * padX);
    const hH = hl.length * 19.5, bH = bl.length * 18.2;
    const btnY = 12 + hH + 4 + bH + 10, hasSec = !!c.secondary;
    const ctaW = Math.max(64, Math.round(String(c.cta || '').length * 7.4 + 24));
    const boxH = Math.round(btnY + 36 + 12);
    const tspans = (lines, x, y, lh) => lines.map((l, i) => `<tspan x="${x}" y="${y + i * lh}">${xml(l)}</tspan>`).join('');
    const arrow = m.arrow === 'up' ? `<polygon id="Arrow" points="${m.arrowX - 7},0 ${m.arrowX},-8 ${m.arrowX + 7},0" fill="${xml(bg)}" stroke="#d5d9e0"/>`
      : m.arrow === 'down' ? `<polygon id="Arrow" points="${m.arrowX - 7},${boxH} ${m.arrowX},${boxH + 8} ${m.arrowX + 7},${boxH}" fill="${xml(bg)}" stroke="#d5d9e0"/>` : '';
    const name = `${cm.id}_${String(cm.name).replace(/[^A-Za-z0-9]+/g, '_').slice(0, 40)}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><filter id="shadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000" flood-opacity="0.16"/></filter><clipPath id="screen"><rect width="${W}" height="${H}" rx="28"/></clipPath></defs>
<g id="Phone_375x812" clip-path="url(#screen)"><rect id="Background" width="${W}" height="${H}" fill="#ffffff"/>${image}
<g id="${xml(name)}" transform="translate(${m.x} ${m.y})" font-family="${xml(family)}">
<rect id="Card" width="${m.w}" height="${boxH}" rx="${radius}" fill="${xml(bg)}" stroke="#d5d9e0" filter="url(#shadow)"/>${arrow}
<text id="Headline" font-size="15" font-weight="600" fill="${xml(text)}">${tspans(hl, padX, 12 + 14, 19.5)}</text>
<path id="Close" d="M${m.w - 22} 17 l8 8 M${m.w - 14} 17 l-8 8" stroke="${xml(muted)}" stroke-width="1.6" stroke-linecap="round" fill="none"/>
<text id="Body" font-size="13" fill="${xml(muted)}">${tspans(bl, padX, 12 + hH + 4 + 13, 18.2)}</text>
<rect id="Button" x="${padX}" y="${btnY}" width="${ctaW}" height="36" rx="${radius}" fill="${xml(accent)}"/>
<text id="Button_label" x="${padX + ctaW / 2}" y="${btnY + 22}" font-size="13" font-weight="500" fill="#ffffff" text-anchor="middle">${xml(c.cta)}</text>
${hasSec ? `<text id="Secondary" x="${padX + ctaW + 14}" y="${btnY + 22}" font-size="13" font-weight="500" fill="${xml(accent)}">${xml(c.secondary)}</text>` : ''}
</g></g></svg>`;
    return { svg, name, imageNote, hadShot: !!cm.after.shot, hasImage: !!image };
  }
  const saveWs = $('#cm-save-ws');
  if (saveWs) saveWs.addEventListener('click', async () => {
    if (!cur || !window.kdWorkspaceSave) return;
    const { a, cm, content } = cur; let svg = '';
    try { svg = (await figmaSVG()).svg; } catch (e) { /* saved without the Figma design */ }
    window.kdWorkspaceSave({ site: a.site, cmId: cm.id, name: cm.name, severity: cm.severity, type: cm.type, page: cm.page, content: { ...content }, svg });
    location.hash = '#/workspace';
  });
  const figmaBtn = $('#cm-figma');
  if (figmaBtn) figmaBtn.addEventListener('click', async () => {
    if (!cur) return;
    let note = $('#figma-note');
    if (!note) { note = document.createElement('p'); note.id = 'figma-note'; note.className = 'text-xs text-gray-500 mt-2'; figmaBtn.closest('div').insertAdjacentElement('afterend', note); }
    note.textContent = 'Preparing the design…';
    try {
      const r = await figmaSVG();
      let copied = false;
      try { await navigator.clipboard.writeText(r.svg); copied = true; } catch (e) { /* falls back to a file below */ }
      if (!copied) {
        const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' })); link.download = `${r.name}.svg`; link.click();
      }
      note.textContent = (copied ? 'Copied. Open Figma and press Cmd+V (Ctrl+V on Windows) to paste it as editable layers.' : 'Downloaded as an SVG file. Drag it into Figma to open it as editable layers.')
        + (r.hadShot && !r.hasImage ? ' The screenshot could not be included, so only the coach mark is in the design.' : '') + (!r.hadShot ? ' This suggestion has no screenshot, so only the coach mark is in the design.' : '');
      window.kdLastFigmaSVG = r.svg;
    } catch (e) { note.textContent = 'Could not prepare the design. Try again.'; }
  });

  /* ---------- Routing + start-up ---------- */
  function fromHash() {
    const [key, q] = location.hash.replace(/^#\/?/, '').split('?');
    if (key !== 'studio' || !q) return;
    const p = new URLSearchParams(q);
    openCM(p.get('site'), p.get('cm'));
  }
  window.addEventListener('hashchange', fromHash);

  // Coach Mark Studio from the menu: open the first suggestion once there are any
  window.kdStudioLink = () => {
    const a = analysisFor(domainOf(store.get() || ''));
    const first = a && a.interventions.find(c => genIds(a.site).includes(c.id));
    return first ? openLink(a.site, first.id) : '';
  };
  const saved = store.get();
  const savedDomain = saved ? domainOf(saved) : '';
  if (saved) {
    $('#org-product').value = saved;
    if (analysisFor(savedDomain)) renderLive(analysisFor(savedDomain).site);
  }
  icons();
  if (/^#\/?studio\/?$/.test(location.hash) && window.kdStudioLink()) location.replace(window.kdStudioLink());
  fromHash();

  // Live reviews: bring back a finished live review, or keep following one that is still running.
  if (AGENT_URL && savedDomain && !analysisFor(savedDomain)) {
    const pending = jobStore.get();
    if (pending && pending.site === savedDomain) {
      const run = ++scanRun;
      openScanBox(`AI is reviewing ${savedDomain}`);
      pollJob(pending.jobId, savedDomain, run);
    } else {
      agent('/results/' + encodeURIComponent(savedDomain)).then(r => {
        if (r.status !== 200 || !r.body.result) return;
        const a = adopt(r.body.result);
        if (a) { renderLive(a.site); fromHash(); }
      });
    }
  }
})();
