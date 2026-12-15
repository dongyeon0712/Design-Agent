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
      const r = await fetch(AGENT_URL + path, { ...opts, signal: ctl.signal, headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(window.kdTeam && kdTeam.token() ? { 'X-Team-Token': kdTeam.token() } : {}) } });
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
  const rectW = (t, W) => (t && typeof t === 'object') ? { x: num(t.x, 0, W), y: num(t.y, 0, 6000), w: num(t.w, 0, W), h: num(t.h, 0, 6000) } : null;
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
        // one problem can have several solutions: they share an issueId and show together in the Opportunity Queue
        issueId: str(cm.issueId, 20).replace(/[^\w-]/g, ''), kpiRef: str(cm.kpiRef, 20).replace(/[^\w-]/g, ''), issue: str(cm.issue, 200), issueDetail: str(cm.issueDetail, 300), issueLocation: str(cm.issueLocation, 80), kpi: str(cm.kpi, 120),
        expectedOutcome: str(cm.expectedOutcome, 120), affected: str(cm.affected, 60),
        confidence: cm.confidence && cm.confidence.kind === 'measured' && Number.isFinite(+cm.confidence.percent) && str(cm.confidence.basis, 200) ? { percent: num(cm.confidence.percent, 0, 100), basis: str(cm.confidence.basis, 200) } : null,
        // pictures of the real page on each device (only from the agent computer)
        devices: Object.fromEntries(['mobile', 'tablet', 'desktop'].map(k => { const d = (cm.devices || {})[k] || {}; return [k, { shot: shotUrl(d.shot), target: rectW(d.target, k === 'mobile' ? 375 : k === 'tablet' ? 768 : 1280) }]; }).filter(([, v]) => v.shot)),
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
    }, 12); // keep suggestions without a screenshot: the Studio shows them with a note instead
    if (!ivs.length) return null;
    ivs.forEach((cm, i) => { if (ivs.findIndex(o => o.id === cm.id) !== i) cm.id += '-' + (i + 1); });
    return {
      site, live: true, analyzedOn: str(r.analyzedOn, 40), device: str(r.device, 40), method: str(r.method, 300),
      pagesVisited: list(r.pagesVisited, p => str(p, 120), 10),
      documents: list(r.documents, d => ({ name: str(d && d.name, 60), from: str(d && d.from, 40), used: str(d && d.used, 200) }), 8),
      style: { source: str(s.source, 200), bg: color(s.bg, '#FFFFFF'), text: color(s.text, '#111827'), muted: color(s.muted, '#6B7280'), accent: color(s.accent, '#2563EB'), font: fontOf(s.font), radius: radiusOf(s.radius) },
      interventions: ivs,
      // earlier recommendations for a problem whose scope was changed, newest last
      scopeHistory: Object.fromEntries(Object.entries(r.scopeHistory && typeof r.scopeHistory === 'object' ? r.scopeHistory : {}).slice(0, 30).map(([k, v]) => [str(k, 20).replace(/[^\w-]/g, ''), list(v, h => ({
        at: num(h && h.at, 0, 8.64e15, 0), by: str(h && h.by, 80), full: !!(h && Array.isArray(h.interventions) && h.interventions.length), title: str(h && h.title, 100), scopeNote: str(h && h.scopeNote, 400),
        solutions: list(h && h.solutions, x => ({ name: str(x && x.name, 80), page: str(x && x.page, 80), suggestion: str(x && x.suggestion, 600), why: str(x && x.why, 600) }), 6),
      }), 20)])),
      scopeFrom: Object.fromEntries(Object.entries(r.scopeFrom && typeof r.scopeFrom === 'object' ? r.scopeFrom : {}).slice(0, 30).map(([k, v]) => [str(k, 20).replace(/[^\w-]/g, ''), num(v, 0, 99, 0)])),
      scopeNotes: Object.fromEntries(Object.entries(r.scopeNotes && typeof r.scopeNotes === 'object' ? r.scopeNotes : {}).slice(0, 30).map(([k, v]) => [str(k, 20).replace(/[^\w-]/g, ''), str(v, 400)])),
      knowledge: list(r.knowledge, k => ({ category: str(k && k.category, 40), item: str(k && k.item, 120), detail: str(k && k.detail, 400), source: str(k && k.source, 120) }), 40),
      painPoints: list(r.painPoints, p => ({ title: str(p && p.title, 120), where: str(p && p.where, 80), detail: str(p && p.detail, 400), source: str(p && p.source, 120), kind: ['recording', 'metrics', 'site'].includes(p && p.kind) ? p.kind : 'site' }), 12),
      inputsRead: list(r.inputsRead, x => ({ name: str(x && x.name, 120), kind: str(x && x.kind, 30), status: str(x && x.status, 30), note: str(x && x.note, 200) }), 40),
    };
  }
  const adopt = result => { const a = cleanLive(result); if (a) { DATA[a.site] = a; window.kdReviewAdopted && window.kdReviewAdopted(a); } return a; };
  const sevCls = { Critical: 'bg-gray-800 text-white', High: 'bg-gray-200 text-gray-700', Medium: 'bg-gray-100 text-gray-600', Low: 'bg-gray-50 text-gray-500' };
  const sevPill = sev => `<span class="rounded px-1.5 py-0.5 ${sevCls[sev] || sevCls.Low}" style="font-size: 10px; line-height: 1.2;">${esc(sev)}</span>`;
  const openLink = (site, id) => `#/studio?site=${encodeURIComponent(site)}&cm=${encodeURIComponent(id)}`;

  /* Knowledge Base: the website, recording, document and metrics inputs live in index.html. */

  /* ---------- What the user added in the Knowledge Base (files, links, metrics) ---------- */
  function gatherInputs() {
    const k = window.kdInputs || {};
    const metrics = typeof window.kdMetricsFiles === 'function' ? window.kdMetricsFiles() : [];
    const g = {
      recordings: [...(k.recordings || [])], metrics,
      // each tab's "Other documents" go along too, named after the tab so the AI knows what they're about
      documents: [...(k.documents || []), ...[['business', k.otherBusiness], ['product', k.otherProduct], ['design', k.otherDesign], ['data', k.otherData], ['governance', k.otherGovernance]]
        .flatMap(([tab, files]) => (files || []).map(f => new File([f], `${tab}-${f.name}`, { type: f.type })))],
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

  /* ---------- Which recommendations the user chose to generate ---------- */
  const GEN_KEY = 'kae.generated-v1';
  const genAll = () => { try { return JSON.parse(localStorage.getItem(GEN_KEY)) || {}; } catch (e) { return {}; } };
  const genIds = site => genAll()[site] || [];
  const genSet = (site, ids) => { const all = genAll(); all[site] = [...new Set(ids)]; try { localStorage.setItem(GEN_KEY, JSON.stringify(all)); } catch (e) {} };
  const studioList = (a, cm) => { const ids = genIds(a.site); return ids.includes(cm.id) ? a.interventions.filter(c => ids.includes(c.id)) : [cm]; };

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
  // When the scope of a problem was changed: what the AI says about its evidence, and the recommendations from before
  const keyOfCms = cms => cms[0].issueId || cms[0].id;
  const scopeNote = (a, cms) => { const n = (a.scopeNotes || {})[keyOfCms(cms)]; return n ? `<p class="mx-4 mb-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2"><span style="font-weight: 600;">About this scope: </span>${esc(n)}</p>` : ''; };
  const when = t => t ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
  // Every version of a problem: v0 is the first one the AI wrote, the highest number is the one in use
  const trailHtml = (a, cms) => {
    const key = keyOfCms(cms), past = (a.scopeHistory || {})[key] || [];
    if (!past.length) return '';
    const cur = past.length, from = (a.scopeFrom || {})[key], busy = scoping[a.site + '|' + key] && scoping[a.site + '|' + key].state === 'wait';
    const sol = s => `<li class="text-xs text-gray-700"><span style="font-weight: 500;">${esc(s.name)}</span>${s.page ? `<span class="text-gray-400"> · ${esc(s.page)}</span>` : ''}${s.suggestion ? `<span class="block text-gray-600">${esc(s.suggestion)}</span>` : ''}${s.why ? `<span class="block text-gray-500">${esc(s.why)}</span>` : ''}</li>`;
    const rows = past.map((h, i) => `<details class="border border-gray-100 rounded bg-gray-50"><summary class="px-3 py-2 text-xs text-gray-700 cursor-pointer"><span style="font-weight: 600;">v${i}</span> · “${esc(h.title)}”<span class="text-gray-400">${h.at ? ' · replaced ' + esc(when(h.at)) : ''}${h.by ? ' by ' + esc(h.by) : ''}</span></summary>
        <div class="px-3 pb-3">${h.scopeNote ? `<p class="text-xs text-gray-500">${esc(h.scopeNote)}</p>` : ''}<ul class="mt-1.5 space-y-1.5">${h.solutions.map(sol).join('')}</ul>
        <div class="mt-2 flex items-center gap-2 flex-wrap"><button type="button" data-scope-restore="${i}" data-key="${esc(key)}" data-site="${esc(a.site)}" ${busy ? 'disabled' : ''} class="text-xs bg-white border border-gray-200 rounded px-3 py-1.5 text-gray-800 hover:bg-gray-50 disabled:opacity-50">Go back to v${i}</button>${h.full ? '' : '<span class="text-xs text-gray-400">Saved before screenshots were kept, so only the words come back.</span>'}</div></div></details>`).reverse().join('');
    return `<details class="border-t border-gray-100 px-4 py-3"><summary class="text-xs text-gray-700 cursor-pointer" style="font-weight: 600;">Version history · you’re on v${cur}${from !== undefined ? ` (v${from} brought back)` : ''}</summary>
      <div class="mt-2 space-y-2"><p class="text-xs text-gray-500">v${cur} is what’s shown above. Going back to an earlier version keeps the one you leave, so nothing is lost.</p>${rows}</div></details>`;
  };
  function detailBox(a, cms, readonly, sticky) {
    return `<div class="border border-gray-200 rounded bg-white" style="${sticky ? 'position: sticky; left: 16px; width: var(--qw, 100%);' : ''}">
        <div data-pane="solutions">
        <p class="px-4 pt-3 text-sm text-gray-900" style="font-weight: 600;">Proposed solution${cms.length > 1 ? 's' : ''}</p>
        ${(cms[0].issueDetail || (cms[0].issue && cms[0].issue.length > 60 ? cms[0].issue : '')) ? `<p class="px-4 pt-1 text-xs text-gray-600"><span class="text-gray-400">The problem: </span>${esc(cms[0].issueDetail || cms[0].issue)}</p>` : ''}
        ${scopeNote(a, cms)}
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
        ${readonly || !canScope(a) || cms.length >= 6 ? '' : `<div class="px-4 pt-3"><button type="button" data-scope-add="${esc(keyOfCms(cms))}" data-site="${esc(a.site)}" class="text-xs text-blue-600 hover:underline inline-flex items-center gap-1"><i data-icon="plus" s="12"></i>Suggest another solution</button></div>`}
        ${readonly ? '' : `<div class="flex justify-end px-4 py-3 border-t border-gray-100"><button type="button" data-generate data-site="${esc(a.site)}" class="text-xs bg-blue-600 text-white rounded px-3 py-2 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-default"${cms.length === 1 ? '' : ' disabled'}>Generate + open in Studio</button></div>`}
        ${trailHtml(a, cms)}
        </div>

      </div>`;
  }
  const detailRow = (a, cms, colspan, readonly) => `<tr data-ai data-detail="${esc(cms.map(c => c.id).join(','))}" style="background: #fafcff;"><td colspan="${colspan}" class="px-4 pb-4 pt-1 border-b border-gray-100">${detailBox(a, cms, readonly, true)}</td></tr>`;
  document.addEventListener('change', e => {
    const d = e.target.closest && e.target.closest('[data-detail]');
    if (d && d.querySelector('[data-generate]')) d.querySelector('[data-generate]').disabled = !d.querySelector('[data-pane="solutions"] input:checked');
  });
  document.addEventListener('click', e => {
    const gen = e.target.closest('[data-generate]');
    if (gen) {
      const a = analysisFor(gen.dataset.site), d = gen.closest('[data-detail]');
      const ids = d ? [...d.querySelectorAll('[data-pane="solutions"] input:checked')].map(i => i.value) : [];
      if (!a || !ids.length) return;
      genSet(a.site, ids);
      location.hash = openLink(a.site, ids[0]);
      return;
    }
    let btn = e.target.closest('[data-view-menu]');
    // a click anywhere on a card's text opens it too
    if (!btn && !e.target.closest('a, button, input, label, select, textarea, form, [data-detail], [data-rec]')) btn = e.target.closest('[data-card]')?.querySelector('[data-view-menu]');
    if (!btn) return;
    const card = btn.closest('[data-card]'), tr = !card && btn.closest('tr');
    const open = card ? card.querySelector('[data-detail]') : tr.nextElementSibling?.dataset.detail === btn.dataset.viewMenu && tr.nextElementSibling;
    if (open) { open.remove(); btn.setAttribute('aria-expanded', 'false'); btn.querySelector('svg')?.style.setProperty('transform', ''); return; }
    const a = analysisFor(btn.dataset.site); if (!a) return;
    const cms = btn.dataset.viewMenu.split(',').map(id => a.interventions.find(c => c.id === id)).filter(Boolean);
    if (card) card.insertAdjacentHTML('beforeend', `<div data-detail="${esc(btn.dataset.viewMenu)}" class="px-4 pb-4">${detailBox(a, cms, false, false)}</div>`);
    else {
      tr.insertAdjacentHTML('afterend', detailRow(a, cms, tr.children.length, !!tr.closest('#trash-root')));
      const sc = tr.closest('.overflow-x-auto'); if (sc) tr.nextElementSibling.querySelector('div').style.setProperty('--qw', (sc.clientWidth - 32) + 'px');
    }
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
  const FILTER = { sev: '', loc: '', kpi: '', st: '' };
  let VIEW = 'queue'; // the Dashboard shows the Queue, or History (everything your team has set to Live)
  const FILTER_LABEL = { sev: 'priorities', loc: 'locations', kpi: 'KPIs', st: 'statuses' };

  const groupsOf = a => {
    const groups = [];
    a.interventions.forEach(cm => {
      if (cm.kpiRef) return; // designs for a KPI live in the KPI section, not in the Opportunity Queue
      const key = cm.issueId || cm.id;
      let g = groups.find(x => x.key === key);
      if (!g) groups.push(g = { key, cms: [] });
      g.cms.push(cm);
    });
    groups.forEach(g => { g.st = window.kdTracker ? kdTracker.label(kdTracker.status(a.site, g.key)) : ''; const cm = g.cms[0]; g.cm = cm; g.sev = cm.severity || ''; g.loc = cm.issueLocation || cm.journey || ''; g.kpi = goalOf(cm); g.title = cm.issue && cm.issue.length <= 60 ? cm.issue : cm.name; g.detail = cm.issueDetail || (cm.issue && cm.issue.length > 60 ? cm.issue : ''); });
    return groups;
  };

  const oppOf = (a, g) => ({ site: a.site, key: g.key, title: g.title, kpi: g.kpi || '', expected: g.cm.expectedOutcome || '', solutions: g.cms.map(c => ({ id: c.id, name: c.name || c.id, page: c.page || '', how: c.suggestion || '', why: c.why || '' })) });
  const trackerOn = () => !!window.kdTracker;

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

  // Dashboard card: what is wrong on the left, business impact and confidence on the right
  const short = t => String(t || '').split(/[(;:]/)[0].trim();
  /* ---------- Change who a problem is about ---------- */
  const SCOPE_KEY = 'kae.rescope-v1';
  const scoping = {}; // site|key -> {state: 'edit' | 'wait' | 'error', msg}
  const scopeJobs = { get() { try { return JSON.parse(localStorage.getItem(SCOPE_KEY) || '{}') || {}; } catch (e) { return {}; } }, set(v) { try { localStorage.setItem(SCOPE_KEY, JSON.stringify(v)); } catch (e) {} } };
  const canScope = a => !!(a.live && AGENT_URL && window.kdTeam && kdTeam.signedIn());
  const titleHtml = (a, g) => {
    const sc = scoping[a.site + '|' + g.key];
    if (sc && sc.state === 'edit') return `<form data-scope-form="${esc(g.key)}" data-site="${esc(a.site)}" class="space-y-1.5 mb-1"><label class="block text-xs text-gray-500">Who or what is this problem about?<input name="t" maxlength="60" value="${esc(sc.value ?? g.title)}" class="mt-1 w-full text-sm border border-gray-200 rounded px-2 py-2 bg-white text-gray-800"></label>
      <p class="text-xs text-gray-400">The AI writes new recommendations for this scope using the evidence it already has. The current ones are kept under Earlier recommendations.</p>
      <div class="flex gap-2"><button type="submit" class="text-xs bg-blue-600 text-white rounded px-3 py-1.5 hover:bg-blue-700">Update recommendations</button><button type="button" data-scope-cancel="${esc(g.key)}" class="text-xs text-gray-600 border border-gray-200 rounded px-3 py-1.5 bg-white hover:bg-gray-50">Cancel</button></div></form>`;
    const note = sc && sc.state === 'wait' ? `<p class="text-xs text-blue-600 mt-1" role="status">${sc.restoring ? 'Going back to the earlier version.' : (sc.adding ? 'Writing another solution.' : 'Writing new recommendations for this scope.') + ' This takes a few minutes, and you can keep using kae.do.'}${sc.msg ? ' ' + esc(sc.msg) : ''}</p>`
      : sc && sc.state === 'error' ? `<p class="text-xs text-gray-700 mt-1" role="status">${esc(sc.msg)} Your current recommendations are unchanged.</p>` : '';
    return `<p class="text-sm text-gray-900 flex items-start gap-1.5" style="font-weight: 600;"><span data-title-text>${esc(g.title)}</span>${canScope(a) && !(sc && sc.state === 'wait') ? `<button type="button" data-scope-edit="${esc(g.key)}" data-site="${esc(a.site)}" aria-label="Change who this problem is about: ${esc(g.title)}" title="Change who this is about" class="mt-0.5 p-0.5 rounded text-gray-400 hover:text-blue-600 hover:bg-blue-50"><i data-icon="pencil" s="12"></i></button>` : ''}</p>${note}`;
  };
  const redraw = site => { const a = analysisFor(site); if (a) renderLive(a.site); };
  async function pollScope(site, key, jobId) {
    const r = await agent('/review/' + encodeURIComponent(jobId));
    const id = site + '|' + key;
    if (r.status === 404) { delete scoping[id]; const j = scopeJobs.get(); delete j[id]; scopeJobs.set(j); scoping[id] = { state: 'error', msg: 'The agent computer lost this update.' }; return redraw(site); }
    if (r.status !== 200 || !r.body) return setTimeout(() => pollScope(site, key, jobId), 15000);
    const b = r.body;
    if (b.status === 'queued' || b.status === 'running') { if (scoping[id]) scoping[id].msg = ''; return setTimeout(() => pollScope(site, key, jobId), 5000); }
    const j = scopeJobs.get(); delete j[id]; scopeJobs.set(j);
    if (b.status === 'done' && b.result && adopt(b.result)) { delete scoping[id]; window.kdNotify && kdNotify('alerts', scoping[id] && scoping[id].adding ? 'Another solution added' : 'Recommendations updated', scoping[id] && scoping[id].adding ? 'A new solution was added to this problem.' : 'New recommendations are ready, and the earlier ones are kept.', '#/', 'View'); }
    else scoping[id] = { state: 'error', msg: str(b.reason, 200) || 'The update didn’t finish.' };
    redraw(site);
  }
  const resumeScoping = () => { const j = scopeJobs.get(); Object.entries(j).forEach(([id, v]) => { const [site, key] = id.split('|'); if (v && v.jobId && !scoping[id]) { scoping[id] = { state: 'wait', adding: !!v.adding }; redraw(site); pollScope(site, key, v.jobId); } }); };
  document.addEventListener('submit', async e => {
    const f = e.target.closest && e.target.closest('[data-scope-form]'); if (!f) return;
    e.preventDefault();
    const site = f.dataset.site, key = f.dataset.scopeForm, id = site + '|' + key, title = f.t.value.replace(/\s+/g, ' ').trim();
    const g = groupsOf(analysisFor(site)).find(x => x.key === key);
    if (title.length < 3) { scoping[id].value = title; scoping[id].msg = ''; return; }
    if (g && title === g.title) { delete scoping[id]; return redraw(site); }
    scoping[id] = { state: 'wait' }; redraw(site);
    const r = await agent('/rescope', { method: 'POST', body: JSON.stringify({ site, issueId: key, title }) });
    if (r.status === 202 && r.body.jobId) { const j = scopeJobs.get(); j[id] = { jobId: String(r.body.jobId) }; scopeJobs.set(j); return pollScope(site, key, String(r.body.jobId)); }
    const why = { sign_in: 'Sign in to change this.', busy: 'Another review or update is running. Try again when it finishes.', daily_limit: 'The daily limit of AI runs is reached. Try again tomorrow.', queue_full: 'The agent computer is busy. Try again later.', no_such_problem: 'That problem isn’t in the saved review anymore.', enough_solutions: 'This problem already has 6 solutions.', bad_request: 'Use 3 to 60 characters.' }[r.body.error];
    scoping[id] = { state: 'error', msg: why || (r.status === 0 ? 'Couldn’t reach the agent computer.' : r.status === 404 ? 'The agent computer needs an update before it can do this.' : 'That didn’t work.') };
    redraw(site);
  });
  async function startRestore(site, key, version) {
    const id = site + '|' + key;
    scoping[id] = { state: 'wait', restoring: true }; redraw(site);
    const r = await agent('/rescope', { method: 'POST', body: JSON.stringify({ site, issueId: key, mode: 'restore', version }) });
    if (r.status === 200 && r.body.result && adopt(r.body.result)) { delete scoping[id]; return redraw(site); }
    const why = { sign_in: 'Sign in to do this.', busy: 'An AI job is running for this site. Try again when it finishes.', no_such_problem: 'That version can’t be found anymore.' }[r.body.error];
    scoping[id] = { state: 'error', msg: why || (r.status === 0 ? 'Couldn’t reach the agent computer.' : r.status === 404 ? 'The agent computer needs an update before it can do this.' : 'That didn’t work.') };
    redraw(site);
  }
  async function startAdd(site, key) {
    const id = site + '|' + key;
    scoping[id] = { state: 'wait', adding: true }; redraw(site);
    const r = await agent('/rescope', { method: 'POST', body: JSON.stringify({ site, issueId: key, mode: 'add' }) });
    if (r.status === 202 && r.body.jobId) { const j = scopeJobs.get(); j[id] = { jobId: String(r.body.jobId), adding: true }; scopeJobs.set(j); return pollScope(site, key, String(r.body.jobId)); }
    const why = { sign_in: 'Sign in to do this.', busy: 'Another review or update is running. Try again when it finishes.', daily_limit: 'The daily limit of AI runs is reached. Try again tomorrow.', queue_full: 'The agent computer is busy. Try again later.', no_such_problem: 'That problem isn’t in the saved review anymore.', enough_solutions: 'This problem already has 6 solutions.' }[r.body.error];
    scoping[id] = { state: 'error', msg: why || (r.status === 0 ? 'Couldn’t reach the agent computer.' : r.status === 404 ? 'The agent computer needs an update before it can do this.' : 'That didn’t work.') };
    redraw(site);
  }
  document.addEventListener('click', e => {
    const rs = e.target.closest('[data-scope-restore]');
    if (rs) { startRestore(rs.dataset.site, rs.dataset.key, +rs.dataset.scopeRestore); return; }
    const more = e.target.closest('[data-scope-add]');
    if (more) { startAdd(more.dataset.site, more.dataset.scopeAdd); return; }
    const ed = e.target.closest('[data-scope-edit]');
    if (ed) { scoping[ed.dataset.site + '|' + ed.dataset.scopeEdit] = { state: 'edit' }; redraw(ed.dataset.site); setTimeout(() => document.querySelector(`[data-scope-form="${ed.dataset.scopeEdit}"] input`)?.focus()); return; }
    const cn = e.target.closest('[data-scope-cancel]');
    if (cn) { const a = analysisFor(domainOf(store.get() || '')); if (a) { delete scoping[a.site + '|' + cn.dataset.scopeCancel]; redraw(a.site); } }
  });
  const cardHtml = (a, g, recent) => {
    const cm = g.cm, conf = cm.confidence && Number.isFinite(+cm.confidence.percent) ? cm.confidence : null;
    const kpi = short(g.kpi);
    const opp = oppOf(a, g);
    return `<div data-ai data-card data-key="${esc(g.key)}" data-tk="${esc(a.site + '|' + g.key)}" class="border border-gray-200 rounded hover:border-gray-300 transition-colors">
      <div class="flex flex-col lg:flex-row lg:items-center gap-3 p-4 cursor-pointer">
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2 mb-1.5 flex-wrap">${sevPill(g.sev)}${g.loc ? `<span class="text-xs text-gray-500 border border-gray-100 rounded px-1.5 py-0.5">${esc(g.loc)}</span>` : ''}${recent ? '<span class="text-xs text-blue-600 bg-blue-50 border border-blue-100 rounded-full px-2">Recently restored</span>' : ''}</div>
          ${titleHtml(a, g)}
          <p class="text-xs text-gray-400 mt-1 flex items-center gap-1.5 flex-wrap"><i data-icon="users" s="12"></i><span>${cm.affected ? esc(cm.affected) : '<span title="Your files don’t say how many people hit this">People affected: —</span>'}</span></p>
          <div class="flex items-center gap-1.5 flex-wrap mt-3">${trackerOn() ? kdTracker.chip(opp) : ''}${trackerOn() && g.st === 'Live' ? kdTracker.recordBtn(opp) : ''}<button type="button" data-view-menu="${g.cms.map(c => esc(c.id)).join(',')}" data-site="${esc(a.site)}" class="inline-flex items-center gap-1 text-xs border border-gray-200 bg-white rounded px-2.5 py-1.5 text-gray-700 hover:bg-gray-50" aria-expanded="false">${g.cms.length > 1 ? `${g.cms.length} solutions` : 'View'} <i data-icon="chevron-down" s="12"></i></button><button type="button" data-del="${esc(g.key)}" data-site="${esc(a.site)}" class="p-1.5 rounded text-gray-400 hover:text-red-600 hover:bg-red-50" aria-label="Delete: ${esc(g.title)}"><i data-icon="trash-2" s="14"></i></button></div>
        </div>
        <div class="flex items-stretch border border-gray-200 rounded bg-gray-50 lg:shrink-0">
          <div class="px-3 py-2 flex-1 lg:text-right" style="max-width: 320px;">
            <p class="text-xs text-gray-400">Business impact</p>
            <p class="text-xs text-gray-800 leading-snug" style="font-weight: 500;" title="${esc(g.kpi)}">${kpi ? esc(kpi) : '—'}</p>
            ${cm.expectedOutcome ? `<p class="text-xs text-blue-600">Est. ${esc(cm.expectedOutcome)}</p>` : '<p class="text-xs text-gray-400">Lift not estimated</p>'}
            <div data-actual>${trackerOn() ? kdTracker.actual(opp) : ''}</div>
          </div>
          <div class="px-3 py-2 border-l border-gray-200 text-center flex flex-col justify-center" style="min-width: 96px;" title="${esc(conf ? conf.basis : 'Scored only when your files report a measured result, such as an A/B test')}">
            <p class="text-xs text-gray-400">Confidence</p>
            <p class="${conf ? 'text-blue-600' : 'text-gray-300'}" style="font-weight: 700; font-size: 16px;">${conf ? Math.round(+conf.percent) + '%' : '—'}</p>
          </div>
        </div>
      </div>${trackerOn() && g.st === 'Live' ? kdTracker.glance(opp) + kdTracker.record(opp) : ''}</div>`;
  };

  const sel = (id, key, all, vals) => `<select id="${id}" data-qf="${key}" aria-label="Filter by ${key === 'sev' ? 'priority' : key === 'loc' ? 'location' : key === 'st' ? 'status' : 'KPI impact'}" class="text-xs border border-gray-200 rounded px-2 py-1.5 text-gray-600 bg-white" style="max-width: 240px;"><option value="">${all}</option>${vals.map(v => `<option value="${esc(v)}"${FILTER[key] === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;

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
    setTimeout(resumeScoping);
    $$('#live-rows [data-ai]').forEach(r => r.remove());
    const a = domain && analysisFor(domain);
    const pill = $('#live-ai-pill'), bar = $('#q-filters');
    if (!a) { pill.classList.add('hidden'); bar && (bar.innerHTML = ''); renderTrash(); window.dispatchEvent(new Event('kd-opportunities')); return; }
    const trash = trashOf(a.site), recent = restoredKeys(a.site);
    const every = groupsOf(a).filter(g => !trash[g.key]);
    const IN_PROGRESS = ['In design', 'In development'];
    const hist = every.filter(g => g.st === 'Live'), prog = every.filter(g => IN_PROGRESS.includes(g.st)), queue = every.filter(g => g.st !== 'Live' && !IN_PROGRESS.includes(g.st));
    const live = VIEW === 'history' ? hist : VIEW === 'progress' ? prog : queue;
    ['sev', 'loc', 'kpi', 'st'].forEach(k => { if (FILTER[k] && !live.some(g => g[k] === FILTER[k])) FILTER[k] = ''; });
    const shown = live.filter(g => ['sev', 'loc', 'kpi', 'st'].every(k => !FILTER[k] || g[k] === FILTER[k]));
    const nCm = live.reduce((n, g) => n + g.cms.length, 0);
    pill.textContent = `${live.length} issue${live.length === 1 ? '' : 's'} · ${nCm} suggestion${nCm === 1 ? '' : 's'}`;
    pill.classList.remove('hidden');
    const uniq = k => [...new Set(live.map(g => g[k]).filter(Boolean))];
    const sevs = uniq('sev').sort((x, y) => SEV_ORDER.indexOf(x) - SEV_ORDER.indexOf(y));
    const nTrash = Object.keys(trash).filter(k => groupsOf(a).some(g => g.key === k)).length;
    const filtering = FILTER.sev || FILTER.loc || FILTER.kpi || FILTER.st;
    const tabBtn = (k, l, n) => `<button type="button" role="tab" data-qview="${k}" aria-selected="${VIEW === k}" class="pb-2 text-sm whitespace-nowrap ${VIEW === k ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-800'}">${l} <span class="text-xs ${VIEW === k ? 'text-blue-600' : 'text-gray-400'}">${n}</span></button>`;
    bar.innerHTML = `${window.kdTracker ? `<div role="tablist" class="flex gap-5 w-full border-b border-gray-100 -mx-0.5 px-0.5 mb-1">${tabBtn('queue', 'Queue', queue.length)}${tabBtn('progress', 'In progress', prog.length)}${tabBtn('history', 'History', hist.length)}</div>` : ''}<i data-icon="funnel text-gray-400" s="13"></i>${sel('q-f-sev', 'sev', 'All priorities', sevs)}${sel('q-f-loc', 'loc', 'All locations', uniq('loc'))}${sel('q-f-kpi', 'kpi', 'All KPI impacts', uniq('kpi'))}${window.kdTracker ? sel('q-f-st', 'st', 'All statuses', uniq('st')) : ''}
      ${filtering ? '<button type="button" data-qf-clear class="text-xs text-blue-600 hover:underline">Clear filters</button>' : ''}
      <span class="text-xs text-gray-400 ml-auto" aria-live="polite">Showing ${shown.length} of ${live.length}</span>
      <a href="#/trash" class="text-xs text-gray-500 hover:text-gray-800 inline-flex items-center gap-1"><i data-icon="trash-2" s="12"></i>Trash${nTrash ? ` (${nTrash})` : ''}</a>`;
    const rows = shown.length ? shown.map(g => cardHtml(a, g, recent.includes(g.key))).join('')
      : `<p data-ai class="px-4 py-8 text-center text-sm text-gray-400">${live.length ? 'No opportunities match these filters.' : VIEW === 'progress' ? 'Nothing is in progress. Set a card to In design or In development and it moves here.' : VIEW === 'history' ? 'Nothing has gone live yet. When your team sets a card to Live, it moves here with its results.' : hist.length || prog.length ? 'Nothing is waiting in the queue. See In progress and History.' : 'Every opportunity is in the Trash.'}</p>`;
    $('#live-rows').insertAdjacentHTML('afterbegin', rows);
    icons();
    renderTrash();
    window.dispatchEvent(new Event('kd-opportunities'));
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
    const vw = e.target.closest('[data-qview]');
    if (vw) { VIEW = vw.dataset.qview; FILTER.sev = FILTER.loc = FILTER.kpi = FILTER.st = ''; const a = analysisFor(domainOf(store.get() || '')); if (a) renderLive(a.site); return; }
    if (e.target.closest('[data-qf-clear]')) {
      FILTER.sev = FILTER.loc = FILTER.kpi = FILTER.st = '';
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
  // The website lives in Settings → Organization; the Knowledge Base bar shows which one will be reviewed
  const showSite = () => { $('#kb-site').textContent = domainOf($('#org-product').value) || 'not set'; };
  const saveSite = () => {
    const v = $('#org-product').value.trim(), domain = domainOf(v), msg = $('#org-settings-msg');
    if (v && !domain) { msg.textContent = 'Enter a website address, like yourcompany.com.'; return; }
    store.set(v); showSite(); renderLive(domain || null); msg.textContent = 'Saved.';
  };
  $('#org-product').addEventListener('change', saveSite);
  $('#org-product').addEventListener('input', () => { $('#org-settings-msg').textContent = ''; });
  $('#org-settings-save').addEventListener('click', saveSite);
  function runScan(raw) {
    const run = ++scanRun;
    const box = $('#org-scan');
    box.className = 'border border-gray-200 rounded p-4 bg-gray-50 overflow-y-auto mt-2'; // stays inside its own area instead of covering the page
    setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
    const domain = domainOf(raw);
    if (!domain) { box.innerHTML = '<p class="text-xs text-gray-600">Add your website first, in <a href="#/settings?tab=org" class="text-blue-600 hover:underline">Settings → Organization</a>.</p>'; return; }
    const missing = window.kdKb ? window.kdKb.missing() : [];
    if (missing.length) {
      $('[data-tab="kb:business"]')?.click();
      box.innerHTML = `<p class="text-sm text-gray-800" style="font-weight: 600;">Add ${missing.join(' and ')} first</p><p class="text-xs text-gray-500 mt-1">The AI needs your North Star, your main goal, before it can suggest solutions. Under Business below, type it or upload a document that states it. Sample entries don’t count.</p>`;
      return;
    }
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

  // The finished review is one line and a button; the recommendations themselves are on the Dashboard
  function showFound(a) {
    renderLive(a.site);
    $('#scan-lines')?.replaceChildren();
    $('#scan-stop')?.remove();
    const head = $('#org-scan').firstElementChild; if (head && head.id !== 'scan-result') head.classList.add('hidden');
    const note = $('#scan-note'); if (note) note.textContent = '';
    const unread = (a.inputsRead || []).filter(x => x.status !== 'Read'); // never hide that something couldn't be read
    $('#scan-result').innerHTML = `<div class="flex flex-col sm:flex-row sm:items-center gap-2">
        <p class="flex-1 min-w-0 text-sm text-gray-800" style="font-weight: 600;">Found ${a.interventions.length} written recommendations for ${esc(a.site)}</p>
        <a href="#/" class="text-center text-sm bg-blue-600 text-white rounded px-4 py-2 hover:bg-blue-700 whitespace-nowrap">See recommendations</a></div>
      ${unread.length ? `<details class="mt-2 text-xs"><summary class="text-red-500 cursor-pointer">${unread.length} of your files or links couldn’t be read</summary><ul class="mt-1 space-y-1">${unread.map(x => `<li class="text-gray-700 break-words">${esc(x.name)}<span class="block text-gray-400">${esc(x.note || x.status)}</span></li>`).join('')}</ul></details>` : ''}`;
    icons();
  }

  /* ---------- Live review: password → queue → progress → results ---------- */
  const scanHead = title => `
    <div class="flex items-center gap-2 mb-3"><i data-icon="brain text-blue-600" s="14"></i><p id="scan-title" class="text-sm text-gray-800" style="font-weight: 600;">${esc(title)}</p></div>
    <ol id="scan-lines" class="space-y-1.5"></ol><p id="scan-note" class="text-xs text-gray-400 mt-2"></p><div id="scan-result"></div>`;
  const openScanBox = title => {
    const box = $('#org-scan');
    box.className = 'border border-gray-200 rounded p-4 bg-gray-50 overflow-y-auto mt-2'; // stays inside its own area instead of covering the page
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
    $('#scan-stop')?.remove();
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
    no_inputs: ['Nothing to review yet', 'Add a session recording or analytics data under Data first.'],
    no_evidence: ['Add a session recording or analytics data', 'Business documents alone don’t show where people run into problems.'],
  };

  async function liveFlow(domain, run) {
    const inputs = gatherInputs();
    openScanBox(`Checking ${domain}`);
    if (!inputs.any) {
      setLines([`Looking for a saved review of ${domain}`], true);
      const saved = await agent('/results/' + encodeURIComponent(domain));
      if (run !== scanRun) return;
      if (saved.status === 401) {
        setLines([`Looking for a saved review of ${domain}`], false);
        return showMsg('Sign in to see your team’s saved reviews', 'Use “Sign in to share” at the bottom of the menu. To run a new review, add a session recording or analytics file first.');
      }
      if (saved.status === 200 && saved.body.result) {
        const a = adopt(saved.body.result);
        if (a) { setLines([`Found a saved review of ${a.site}`], false); return showFound(a); }
      }
    } else setLines([`Getting ready to send your ${inputs.summary}`], true);
    if (!inputs.evidence) {
      setLines([inputs.any ? `You added ${inputs.summary}` : `No saved review of ${domain} yet`], false);
      return showMsg('Add a session recording or analytics data first', 'Upload them under the Data tab. The AI finds where people run into problems from session recordings and analytics data. Business documents help it tailor the suggestions.');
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
      <p class="text-xs text-gray-500 mt-1">The agent reads your ${esc(inputs.summary)}, finds where people run into problems and suggests coach marks. It opens your public pages read-only, only to take screenshots, and never signs in, adds to cart or submits anything. Your files are deleted from the agent computer when the review ends. It takes about 10–20 minutes.${left !== null ? ` Live reviews left today: ${left}.` : ''}</p>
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
      // what was typed into the Knowledge Base goes along with a new review, but is not an upload on its own
      const kbFile = window.kdKb && window.kdKb.file();
      const queueFiles = [
        ...(kbFile ? [['document', kbFile.name, kbFile]] : []),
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
      const designLinks = window.kdKb ? window.kdKb.designLinks() : []; // connected under Knowledge Base → Design
      const r = await agent('/review', { method: 'POST', body: JSON.stringify({ site: domain, password: pass, intake: intake || undefined, links: designLinks.length || inputs.linkCount ? { ...inputs.links, documents: [...designLinks, ...inputs.links.documents] } : undefined, settings: window.kdKb && window.kdKb.ai() }) });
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

  // "Stop review": asks for the demo password again (it is never saved), then ends the review on the agent computer
  function ensureStop(jobId, domain, run) {
    if ($('#scan-stop') || !$('#scan-note')) return;
    const box = document.createElement('div'); box.id = 'scan-stop'; box.className = 'mt-3';
    $('#scan-note').insertAdjacentElement('afterend', box);
    const idle = () => { box.innerHTML = '<button type="button" id="stop-open" class="text-xs border border-gray-200 rounded px-3 py-1.5 bg-white text-gray-700 hover:bg-gray-50">Stop review</button>'; $('#stop-open').addEventListener('click', ask); };
    const ask = () => {
      box.innerHTML = `<div class="flex flex-wrap items-end gap-2"><label class="text-xs text-gray-500">Demo password <input id="stop-pass" type="password" autocomplete="off" class="block border border-gray-200 rounded px-2.5 py-1.5 text-sm w-44 mt-1 focus:outline-none focus:border-blue-300"></label>
        <button type="button" id="stop-go" class="text-sm bg-red-600 text-white rounded px-3 py-1.5 hover:bg-red-700">Stop review</button><button type="button" id="stop-no" class="text-sm text-gray-500 hover:text-gray-800 px-2 py-1.5">Keep going</button></div><p id="stop-err" role="alert" class="text-xs text-red-700 mt-1"></p>`;
      $('#stop-pass').focus();
      $('#stop-no').addEventListener('click', () => { idle(); $('#stop-open').focus(); });
      const go = async () => {
        const pass = $('#stop-pass').value; if (!pass) { $('#stop-err').textContent = 'Enter the demo password.'; return; }
        $('#stop-go').disabled = true;
        const r = await agent('/review/stop', { method: 'POST', body: JSON.stringify({ jobId, password: pass }) });
        if (r.status === 200) { box.innerHTML = '<p role="status" class="text-xs text-gray-500">Stopping the review…</p>'; setNote(''); return; }
        $('#stop-go').disabled = false;
        $('#stop-err').textContent = r.body.error === 'wrong_password' ? 'Wrong demo password.' : r.body.error === 'too_many_attempts' ? 'Too many tries. Wait a little while.' : r.status === 0 ? 'Can’t reach the agent computer. Try again.' : 'Couldn’t stop it. Try again.';
      };
      $('#stop-go').addEventListener('click', go);
      $('#stop-pass').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    };
    idle();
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
      ensureStop(jobId, domain, run);
      return again(5000);
    }
    if (b.status === 'running') {
      setLines(steps.length ? steps : ['Reading your files'], true);
      setNote('A live review takes about 10–20 minutes. You can leave this page open.');
      ensureStop(jobId, domain, run);
      return again(5000);
    }
    jobStore.set(null);
    $('#scan-stop')?.remove();
    setLines(steps, false);
    if (b.status === 'stopped') return showMsg('Review stopped', 'You stopped this review. Nothing was saved and your files were deleted from the agent computer. Press Review with AI to start again.');
    if (b.status === 'done') {
      const a = adopt(b.result);
      setNote('');
      return a ? showFound(a) : showMsg('The review finished, but its results couldn’t be read', 'Press Review with AI to try again.');
    }
    if (b.status === 'blocked') return showMsg(`${domain} turned the agent away`, `${str(b.reason, 200)} Some sites block automated browsers. Try another site.`.trim());
    return showMsg('The review didn’t finish', str(b.reason, 200) || 'Press Review with AI to try again.');
  }

  /* ---------- Coach Mark Studio lives in studio.js ---------- */
  // For the Impact tracker on the Dashboard: the opportunities shown now (not in the Trash)
  // a card moves to or from History when its status becomes, or stops being, Live
  window.addEventListener('kd-live-change', () => { const a = analysisFor(domainOf(store.get() || '')); if (a) renderLive(a.site); });
  window.kdOpportunities = () => {
    const a = analysisFor(domainOf(store.get() || '')); if (!a) return [];
    const trash = trashOf(a.site);
    return groupsOf(a).filter(g => !trash[g.key]).map(g => ({ site: a.site, key: g.key, title: g.title, kpi: g.kpi || '', expected: g.cm.expectedOutcome || '', solutions: g.cms.map(c => ({ id: c.id, name: c.name || c.id, page: c.page || '', how: c.suggestion || '', why: c.why || '' })) }));
  };
  window.kdCtx = { $, $$, esc, icons, analysisFor, openLink, sevPill, studioList, httpUrl, confirmBox, agent, adopt, genSet, domainOf, store };
  const openCM = (site, id) => { if (window.kdStudio) window.kdStudio.open(site, id); else window.kdPendingOpen = [site, id]; };

  /* ---------- Routing + start-up ---------- */
  function fromHash() {
    const [key, q] = location.hash.replace(/^#\/?/, '').split('?');
    if (key !== 'studio' || !q) return;
    const p = new URLSearchParams(q);
    if (!p.get('site')) return;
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
    showSite();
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
