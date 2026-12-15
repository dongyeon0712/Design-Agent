/* Underperforming KPIs, metrics and guardrails.
   The numbers come only from what the team typed under Knowledge Base → Business (Now, Goal, Limit).
   The Dashboard lists the ones that are behind; "Take to Studio" opens a design brief for one of them,
   and then the AI writes coach mark designs for that case, which open in the Studio like any other. */
(() => {
  const C = window.kdCtx, kb = window.kdKb;
  if (!C || !kb || !kb.tree) return;
  const { $, esc, icons, analysisFor, agent, adopt, genSet, openLink, domainOf, store } = C;
  const CASE_KEY = 'kae.kpicase-v1', JOB_KEY = 'kae.kpijobs-v1';
  const jget = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
  const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  /* ---------- Which ones are behind ---------- */
  const num = t => { const m = String(t || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; };
  const limitRule = t => { const x = String(t || '').trim().toLowerCase(); return /^(under|below|less than|at most|max|<|≤)/.test(x) ? 'max' : /^(over|above|more than|at least|min|>|≥)/.test(x) ? 'min' : null; };
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
  const keyOf = (level, name) => 'K-' + hash(level + ':' + name.trim().toLowerCase());
  const pct = n => (Math.round(n * 10) / 10).toString().replace(/\.0$/, '');

  function items() {
    const out = [];
    kb.tree().forEach(g => {
      const north = String(g.name || '').trim(), period = String(g.period || '').trim();
      (g.kpis || []).forEach(k => {
        const kName = String(k.name || '').trim(), metrics = k.metrics || [];
        const guards = m => (m.guardrails || []).filter(x => String(x.name || '').trim()).map(x => ({ name: x.name.trim(), now: x.baseline || '', limit: x.target || '' }));
        const gap = (level, x, path, guardrails) => {
          const name = String(x.name || '').trim(), now = num(x.baseline), goal = num(x.target);
          if (!name || now === null || goal === null || now === goal) return;
          out.push({ key: keyOf(level, name), level, name, now: x.baseline, goal: x.target, kind: 'gap', rel: Math.abs(goal - now) / (Math.abs(goal) || 1), toward: goal > now ? 'up' : 'down', path, period, north, sample: !!x.sample, guardrails });
        };
        gap('KPI', k, [north], metrics.flatMap(guards));
        metrics.forEach(m => {
          gap('Metric', m, [north, kName], guards(m));
          (m.guardrails || []).forEach(x => {
            const name = String(x.name || '').trim(), val = num(x.baseline), lim = num(x.target), rule = limitRule(x.target);
            if (!name || val === null || lim === null || !rule) return;
            const over = rule === 'max' ? val > lim : val < lim, head = Math.abs(lim - val) / (Math.abs(lim) || 1);
            if (!over && head > 0.1) return;
            out.push({ key: keyOf('Guardrail', name), level: 'Guardrail', name, now: x.baseline, goal: x.target, kind: over ? 'breach' : 'near', rel: over ? head : 0.1 - head, path: [north, kName, String(m.name || '').trim()], period, north, sample: !!x.sample, guardrails: [] });
          });
        });
      });
    });
    const rank = { breach: 0, gap: 1, near: 2 };
    return out.sort((a, b) => rank[a.kind] - rank[b.kind] || b.rel - a.rel);
  }
  const howFar = it => it.kind === 'gap' ? `${pct(it.rel * 100)}% of the goal still to go` : it.kind === 'breach' ? `past its limit by ${pct(it.rel * 100)}% of the limit` : 'close to its limit';
  const chip = it => it.kind === 'breach' ? '<span class="text-xs rounded px-1.5 py-0.5 bg-gray-900 text-white">Past its limit</span>' : it.kind === 'near' ? '<span class="text-xs rounded px-1.5 py-0.5 border border-amber-300 bg-amber-50 text-amber-800">Close to its limit</span>' : '<span class="text-xs rounded px-1.5 py-0.5 border border-gray-200 bg-gray-50 text-gray-700">Behind its goal</span>';
  const numbers = it => `<span class="text-gray-400">Now</span> <span style="font-weight: 600;">${esc(it.now)}</span> <span class="text-gray-300">→</span> <span class="text-gray-400">${it.level === 'Guardrail' ? 'Limit' : 'Goal'}</span> <span style="font-weight: 600;">${esc(it.goal)}</span>`;
  const siteNow = () => domainOf(store.get() || '');
  const designsOf = it => { const a = analysisFor(siteNow()); return a ? a.interventions.filter(c => c.kpiRef === it.key) : []; };

  /* ---------- Dashboard section ---------- */
  let showAll = false;
  function renderCard() {
    const box = $('#kpi-card'); if (!box) return;
    const list = items();
    if (!list.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const shown = showAll ? list : list.slice(0, 5), cases = jget(CASE_KEY);
    box.innerHTML = `<div class="flex items-center justify-between gap-2 flex-wrap px-4 py-3 border-b border-gray-200">
        <div class="flex items-center gap-2 flex-wrap"><i data-icon="target text-blue-600" s="15"></i><span class="text-sm text-gray-900" style="font-weight: 600;">Goals that need attention</span><span class="text-xs text-blue-600 bg-blue-50 rounded-full px-2 py-0.5">${list.length}</span></div>
        <a href="#/knowledge-base?tab=business" class="text-xs text-blue-600 hover:underline">Edit numbers in Knowledge Base →</a></div>
      <p class="px-4 pt-3 text-xs text-gray-500">Numbers your team tracks that are behind their target. Pick the one to fix first: in the Studio you choose who and where to design for, then the AI designs coach marks for it.</p>
      <ul class="p-4 space-y-2">${shown.map(it => { const n = designsOf(it).length, c = cases[it.key];
        return `<li class="border border-gray-200 rounded px-3 py-3 flex items-start gap-3 flex-wrap">
          <div class="flex-1 min-w-0" style="min-width: 220px;">
            <div class="flex items-center gap-2 flex-wrap"><span class="text-xs text-gray-500 border border-gray-100 rounded px-1.5 py-0.5">${it.level}</span>${chip(it)}${it.sample ? '<span class="text-xs text-gray-400" title="Example numbers from the Knowledge Base. Replace them with yours.">Example numbers</span>' : ''}${n ? `<span class="text-xs text-green-700">${n} design${n > 1 ? 's' : ''} ready</span>` : c && c.statement ? '<span class="text-xs text-blue-700">Brief started</span>' : ''}</div>
            <p class="text-sm text-gray-900 mt-1" style="font-weight: 600;">${esc(it.name)}</p>
            <p class="text-xs text-gray-600 mt-0.5">${numbers(it)} · <span class="text-gray-500">${esc(howFar(it))}</span></p>
            ${it.path.filter(Boolean).length ? `<p class="text-xs text-gray-400 mt-0.5 break-words">${esc(it.path.filter(Boolean).join(' › '))}</p>` : ''}
          </div>
          <a href="#/studio?kpi=${encodeURIComponent(it.key)}" class="text-xs bg-blue-600 text-white rounded px-3 py-2 hover:bg-blue-700 inline-flex items-center gap-1.5 flex-shrink-0">Take to Studio <i data-icon="arrow-right" s="12"></i></a></li>`; }).join('')}</ul>
      ${list.length > 5 ? `<div class="px-4 pb-4"><button type="button" data-kpi-more class="text-xs text-blue-600 hover:underline">${showAll ? 'Show fewer' : `Show all ${list.length}`}</button></div>` : ''}`;
    icons();
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-kpi-more]')) { showAll = !showAll; renderCard(); } });

  /* ---------- Design brief page in the Studio ---------- */
  const busy = {}; // key -> {state:'wait'|'error', msg}
  const draftOf = it => it.kind === 'gap' ? `Move ${it.name} from ${it.now} to ${it.goal}${it.period ? ' by ' + it.period : ''}.` : it.kind === 'breach' ? `Bring ${it.name} back within its limit of ${it.goal} (it is ${it.now} now).` : `Keep ${it.name} within its limit of ${it.goal} (it is ${it.now} now).`;
  const caseOf = it => {
    const all = jget(CASE_KEY); let c = all[it.key];
    if (!c) c = { statement: draftOf(it), who: [], whoText: '', where: '', kinds: [] };
    c = { who: [], whoText: '', where: '', kinds: [], ...c, who: Array.isArray(c.who) ? c.who : [], kinds: Array.isArray(c.kinds) ? c.kinds : [] };
    return c;
  };
  const saveCase = (it, patch) => {
    const all = jget(CASE_KEY), who = window.kdTeam && kdTeam.me && kdTeam.me();
    all[it.key] = { ...caseOf(it), ...patch, at: Date.now(), by: who ? who.name : '' };
    jset(CASE_KEY, all);
  };
  const canDesign = () => { const a = analysisFor(siteNow()); return !!(a && a.live && window.kdTeam && kdTeam.signedIn()); };

  const pagesOf = a => a ? [...new Set([...(a.pagesVisited || []), ...a.interventions.map(c => c.page)].map(x => String(x || '').trim()).filter(Boolean))].slice(0, 20) : [];
  function renderPage() {
    const root = $('#kpi-page'); if (!root) return;
    const key = new URLSearchParams(location.hash.split('?')[1] || '').get('kpi'); if (!key) return;
    const it = items().find(x => x.key === key);
    const back = '<a href="#/" class="text-xs text-blue-600 hover:underline inline-flex items-center gap-1"><i data-icon="arrow-left" s="12"></i> Back to the Dashboard</a>';
    if (!it) { root.innerHTML = `${back}<div class="bg-white border border-gray-200 rounded px-4 py-6 text-sm text-gray-600">This one isn’t behind its goal anymore, or it was renamed in the Knowledge Base.</div>`; icons(); return; }
    const c = caseOf(it), ds = designsOf(it), b = busy[key], site = siteNow(), a = analysisFor(site);
    const personas = kb.personas ? kb.personas() : [], pages = pagesOf(a), KINDS = ['Tooltip', 'Popover', 'Hint', 'Walkthrough', 'Banner'];
    const chipBtn = (kind, label, on) => `<button type="button" data-kchip="${kind}" data-v="${esc(label)}" aria-pressed="${on}" class="text-xs rounded-full px-3 py-1.5 border ${on ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}">${esc(label)}</button>`;
    const input = 'w-full text-sm border border-gray-200 rounded px-3 py-2 bg-white text-gray-800';
    const field = (label, body, hint) => `<label class="block"><span class="text-xs text-gray-600" style="font-weight: 600;">${label}</span>${hint ? `<span class="block text-xs text-gray-400">${hint}</span>` : ''}<div class="mt-1">${body}</div></label>`;
    root.innerHTML = `${back}
      <div><p class="text-xs text-gray-500">Design brief</p><h1 class="text-gray-900">${esc(it.name)}</h1></div>
      <div class="bg-white border border-gray-200 rounded px-4 py-3">
        <div class="flex items-center gap-2 flex-wrap"><span class="text-xs text-gray-500 border border-gray-100 rounded px-1.5 py-0.5">${it.level}</span>${chip(it)}${it.sample ? '<span class="text-xs text-gray-400">Example numbers from the Knowledge Base</span>' : ''}</div>
        <p class="text-sm text-gray-800 mt-2">${numbers(it)}</p><p class="text-xs text-gray-500 mt-0.5">${esc(howFar(it))}${it.path.filter(Boolean).length ? ' · ' + esc(it.path.filter(Boolean).join(' › ')) : ''}</p>
        ${it.guardrails.length ? `<p class="text-xs text-gray-600 mt-3" style="font-weight: 600;">Guardrails to protect</p><ul class="mt-1 space-y-0.5">${it.guardrails.map(g => `<li class="text-xs text-gray-600">${esc(g.name)} <span class="text-gray-400">· now ${esc(g.now)}, limit ${esc(g.limit)}</span></li>`).join('')}</ul>` : ''}
      </div>
      <div class="bg-white border border-gray-200 rounded px-4 py-4 space-y-4">
        <div><p class="text-sm text-gray-900" style="font-weight: 600;">1. Choose what to design for</p><p class="text-xs text-gray-500 mt-0.5">The AI shapes the coach marks around your choices. Everything is optional except the problem.</p></div>
        ${field('The problem', `<textarea data-kc="statement" rows="2" maxlength="400" class="${input}">${esc(c.statement)}</textarea>`, 'Drafted from your numbers. Say it in your own words.')}
        <div><span class="text-xs text-gray-600" style="font-weight: 600;">Who it’s for</span>
          <div class="flex flex-wrap gap-1.5 mt-1.5">${personas.map(p => chipBtn('who', p, c.who.includes(p))).join('')}</div>
          <input data-kc="whoText" maxlength="120" value="${esc(c.whoText)}" class="${input} mt-2" placeholder="Or describe a group, for example students under 18 in Washington"></div>
        <div><span class="text-xs text-gray-600" style="font-weight: 600;">Where it shows</span>
          <select data-kc="where" class="${input} mt-1.5"><option value="">Anywhere the AI thinks is best</option>${pages.map(p => `<option value="${esc(p)}"${c.where === p ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></div>
        <div><span class="text-xs text-gray-600" style="font-weight: 600;">Kind of coach mark</span><span class="block text-xs text-gray-400">Pick any, or leave blank to let the AI choose.</span>
          <div class="flex flex-wrap gap-1.5 mt-1.5">${KINDS.map(k => chipBtn('kinds', k, c.kinds.includes(k))).join('')}</div></div>
      </div>
      <div class="bg-white border border-gray-200 rounded px-4 py-4 space-y-3">
        <p class="text-sm text-gray-900" style="font-weight: 600;">2. Get designs</p>
        ${!(a && a.live) ? '<p class="text-xs text-gray-500">The AI writes designs from a live review of your product, which comes from the agent computer. Set up your Primary Product in Settings first. Your choices are saved either way.</p>'
          : !canDesign() ? '<p class="text-xs text-gray-500">Sign in to ask the AI for designs.</p>' : ''}
        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" data-kpi-go="${esc(key)}" ${canDesign() && !(b && b.state === 'wait') ? '' : 'disabled'} class="text-xs bg-blue-600 text-white rounded px-3 py-2 hover:bg-blue-700 disabled:opacity-50">${ds.length ? 'Write new designs for these choices' : 'Suggest designs'}</button>
          ${ds.length ? `<button type="button" data-kpi-more-design="${esc(key)}" ${canDesign() && !(b && b.state === 'wait') ? '' : 'disabled'} class="text-xs border border-gray-200 bg-white rounded px-3 py-2 text-gray-800 hover:bg-gray-50 disabled:opacity-50">Suggest another design</button>` : ''}
        </div>
        ${b && b.state === 'wait' ? '<p class="text-xs text-blue-600" role="status">The AI is writing designs for your brief. This takes a few minutes, and you can leave this page.</p>' : b && b.state === 'error' ? `<p class="text-xs text-gray-700" role="status">${esc(b.msg)}</p>` : ''}
        ${ds.length ? `<div class="border border-gray-200 rounded" data-kpi-designs>
          <p class="px-3 pt-3 text-xs text-gray-500">Tick the designs you want to work on. In the Studio you can change each one and make variants (P0, P1, P2).</p>
          ${((a.scopeNotes || {})[key]) ? `<p class="mx-3 mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2"><span style="font-weight: 600;">About the evidence: </span>${esc(a.scopeNotes[key])}</p>` : ''}
          <div class="divide-y divide-gray-50">${ds.map(cm => `<label class="flex items-start gap-3 px-3 py-3 hover:bg-blue-50 cursor-pointer"><input type="checkbox" value="${esc(cm.id)}" class="mt-1 flex-shrink-0"><span class="min-w-0 text-sm text-gray-800 leading-snug"><span class="block" style="font-weight: 500;">${esc(cm.name)}</span>${cm.suggestion ? `<span class="block text-xs text-gray-600 mt-1">${esc(cm.suggestion)}</span>` : ''}${cm.why ? `<span class="block text-xs text-gray-500 mt-0.5">${esc(cm.why)}</span>` : ''}${cm.page ? `<span class="block text-xs text-gray-500 mt-1">Where to put it: <span class="text-gray-800" style="font-weight: 500;">${esc(cm.page)}</span></span>` : ''}</span></label>`).join('')}</div>
          <div class="flex justify-end px-3 py-3 border-t border-gray-100"><button type="button" data-kpi-open="${esc(key)}" disabled class="text-xs bg-blue-600 text-white rounded px-4 py-2 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed">Generate + open in Studio</button></div></div>` : ''}
      </div>`;
    icons();
  }

  document.addEventListener('change', e => { const f = e.target.closest && e.target.closest('select[data-kc]'); if (f) e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  document.addEventListener('input', e => {
    const f = e.target.closest && e.target.closest('[data-kc]'); if (!f) return;
    const key = new URLSearchParams(location.hash.split('?')[1] || '').get('kpi'), it = items().find(x => x.key === key); if (!it) return;
    saveCase(it, { [f.dataset.kc]: f.value });
  });
  document.addEventListener('change', e => {
    const d = e.target.closest && e.target.closest('[data-kpi-designs]'); if (!d) return;
    d.querySelector('[data-kpi-open]').disabled = !d.querySelector('input:checked');
  });

  async function poll(key, jobId) {
    const r = await agent('/review/' + encodeURIComponent(jobId));
    if (r.status === 404) { const j = jget(JOB_KEY); delete j[key]; jset(JOB_KEY, j); busy[key] = { state: 'error', msg: 'The agent computer lost this job. Try again.' }; return refresh(); }
    if (r.status !== 200 || !r.body) return setTimeout(() => poll(key, jobId), 15000);
    if (r.body.status === 'queued' || r.body.status === 'running') return setTimeout(() => poll(key, jobId), 5000);
    const j = jget(JOB_KEY); delete j[key]; jset(JOB_KEY, j);
    if (r.body.status === 'done' && r.body.result && adopt(r.body.result)) { delete busy[key]; window.kdNotify && kdNotify('alerts', 'Designs ready', 'The AI wrote designs for your brief.', '#/studio?kpi=' + encodeURIComponent(key), 'Open'); }
    else busy[key] = { state: 'error', msg: String(r.body.reason || 'The AI didn’t finish. Try again.').slice(0, 200) };
    refresh();
  }
  async function ask(key, mode) {
    const it = items().find(x => x.key === key); if (!it) return;
    const c = caseOf(it); saveCase(it, {});
    if (String(c.statement).trim().length < 10) { busy[key] = { state: 'error', msg: 'Write the problem first (at least a few words).' }; return refresh(); }
    busy[key] = { state: 'wait' }; refresh();
    const body = mode === 'add' ? { site: siteNow(), issueId: key, mode: 'add' }
      : { site: siteNow(), issueId: key, mode: 'kpi', title: it.name.slice(0, 60), statement: c.statement, who: [...c.who, c.whoText].map(x => String(x || '').trim()).filter(Boolean), where: c.where, kinds: c.kinds,
          kpi: { name: it.name, level: it.level, now: it.now, goal: it.goal, path: it.path.filter(Boolean), guardrails: it.guardrails.slice(0, 8).map(g => ({ name: g.name, now: g.now, limit: g.limit })) } };
    const r = await agent('/rescope', { method: 'POST', body: JSON.stringify(body) });
    if (r.status === 202 && r.body.jobId) { const j = jget(JOB_KEY); j[key] = { jobId: String(r.body.jobId) }; jset(JOB_KEY, j); return poll(key, String(r.body.jobId)); }
    const why = { sign_in: 'Sign in to do this.', busy: 'Another AI job is running for this site. Try again when it finishes.', daily_limit: 'The daily limit of AI runs is reached. Try again tomorrow.', queue_full: 'The agent computer is busy. Try again later.', no_such_problem: 'There is no live review of this product yet.', bad_request: 'Write the problem first.' }[r.body.error];
    busy[key] = { state: 'error', msg: why || (r.status === 0 ? 'Couldn’t reach the agent computer.' : r.status === 404 ? 'The agent computer needs an update before it can do this.' : 'That didn’t work.') };
    refresh();
  }
  document.addEventListener('click', e => {
    const ch = e.target.closest('[data-kchip]');
    if (ch) {
      const key = new URLSearchParams(location.hash.split('?')[1] || '').get('kpi'), it = items().find(x => x.key === key); if (!it) return;
      const c = caseOf(it), list = c[ch.dataset.kchip].slice(), v = ch.dataset.v, i = list.indexOf(v);
      if (i >= 0) list.splice(i, 1); else list.push(v);
      saveCase(it, { [ch.dataset.kchip]: list }); renderPage(); return;
    }
    const go = e.target.closest('[data-kpi-go]'); if (go) return ask(go.dataset.kpiGo, 'kpi');
    const more = e.target.closest('[data-kpi-more-design]'); if (more) return ask(more.dataset.kpiMoreDesign, 'add');
    const op = e.target.closest('[data-kpi-open]');
    if (op) {
      const a = analysisFor(siteNow()), ids = [...document.querySelectorAll('[data-kpi-designs] input:checked')].map(i => i.value);
      if (!a || !ids.length) return;
      genSet(a.site, ids); location.hash = openLink(a.site, ids[0]);
    }
  });
  const onPage = () => /^#\/?studio\?.*\bkpi=/.test(location.hash);
  function refresh() { renderCard(); if (onPage()) renderPage(); }
  window.addEventListener('hashchange', refresh);
  window.addEventListener('kd-live-change', refresh);
  Object.entries(jget(JOB_KEY)).forEach(([k, v]) => { if (v && v.jobId) { busy[k] = { state: 'wait' }; poll(k, v.jobId); } });
  window.kdKpi = { items, refresh };
  refresh();
})();
