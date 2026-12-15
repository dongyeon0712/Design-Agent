/* kae.do — Knowledge Base: Business, Product, Design and Governance (Data is plain upload boxes in index.html).
   Everything is editable and saved in this browser. Rows that came with the demo are marked "Sample".
   Only things the company has filled in or edited are sent to the AI, never untouched samples. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'kae.kb-v1';
  const uid = () => Math.random().toString(36).slice(2, 9);
  const s = o => ({ id: uid(), sample: true, ...o });

  const DEF = () => ({
    // North Star → KPIs → metrics → guardrails. Only the North Star is required.
    // Example numbers for a checkout-focused online store. They are made up to show the shape, and are never sent to the AI.
    goals: [s({ name: 'Raise checkout completion', target: '+5%', period: 'Q1 2027', kpis: [
      s({ name: 'Checkout conversion rate', baseline: '2.8%', target: '3.4%', metrics: [
        s({ name: 'Add-to-cart rate', baseline: '8.5%', target: '10%', guardrails: [
          s({ name: 'Page load time (p75)', baseline: '2.1 s', target: 'Under 2.5 s' }),
          s({ name: 'Checkout error rate', baseline: '0.6%', target: 'Under 1%' }),
          s({ name: 'Mobile bounce rate', baseline: '41%', target: 'Under 45%' }),
          s({ name: 'Return rate', baseline: '5.2%', target: 'Under 6%' }),
          s({ name: 'Support tickets per 1,000 orders', baseline: '9', target: 'Under 12' }),
        ] }),
        s({ name: 'Cart-to-checkout start rate', baseline: '48%', target: '55%', guardrails: [
          s({ name: 'Average order value', baseline: '$85', target: 'At least $82' }),
          s({ name: 'Payment failure rate', baseline: '1.8%', target: 'Under 2.5%' }),
          s({ name: 'Time on the cart page', baseline: '70 s', target: 'Under 90 s' }),
        ] }),
      ] }),
      s({ name: 'Checkout abandonment rate', baseline: '71%', target: '64%', metrics: [
        s({ name: 'Shipping step drop-off', baseline: '18%', target: '12%', guardrails: [
          s({ name: 'Address error rate', baseline: '2.4%', target: 'Under 3%' }),
          s({ name: 'Delivery promise accuracy', baseline: '97.8%', target: 'At least 97%' }),
          s({ name: 'Shipping step completion time', baseline: '52 s', target: 'Under 60 s' }),
          s({ name: 'Shipping cost complaints per 1,000 orders', baseline: '3', target: 'Under 5' }),
        ] }),
        s({ name: 'Payment step drop-off', baseline: '14%', target: '10%', guardrails: [
          s({ name: 'Chargeback rate', baseline: '0.3%', target: 'Under 0.5%' }),
          s({ name: 'Refund rate', baseline: '3.1%', target: 'Under 4%' }),
          s({ name: 'Payment page error rate', baseline: '0.7%', target: 'Under 1%' }),
          s({ name: 'Failed card retries per order', baseline: '0.12', target: 'Under 0.2' }),
        ] }),
      ] }),
    ] })],
    personas: [
      s({ name: 'First-Time Buyers', users: '8,700', about: 'Making a first purchase within 7 days of signing up.', platform: 'Phone and computer' }),
      s({ name: 'Returning Users', users: '22,100', about: 'Back within 30 days and already know the basics.', platform: 'All' }),
      s({ name: 'Power Users', users: '14,300', about: 'Visit 8 or more times a week and use most features.', platform: 'Computer' }),
      s({ name: 'Trial Users', users: '6,400', about: 'Trying the product and not yet paying.', platform: 'All' }),
    ],
    journeys: [
      ['Onboarding', 'Create account → Verify email → Set preferences → First action'],
      ['Browse and discover', 'Home → Category → Filter → Product page'],
      ['Checkout', 'Cart → Contact → Shipping → Payment → Confirmation'],
      ['Account and login', 'Sign in → Reset password → Edit profile'],
      ['Returns and support', 'Order history → Start return → Contact support'],
    ].map(([name, steps]) => s({ name, steps })),
    design: { link: '' },
    // Example statuses, made up to show the shape. They are never sent to the AI until someone edits them.
    compliance: [['HIPAA', 'Does not apply', '', 'Not a healthcare company'], ['SOC 2 Type II', 'In progress', '2027-03-31', 'Audit window opens in Q1'],
      ['GDPR', 'In progress', '2027-01-31', 'Cookie consent and data requests being set up'], ['ISO 27001', 'Required, not started', '', 'Planned after SOC 2']]
      .map(([name, status, date, note]) => ({ name, status, date, note, sample: true })),
    ai: { model: 'default', creativity: 'balanced', depth: 'standard', format: 'structured', saved: false },
  });

  let data = (() => {
    const d = DEF();
    try { const saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved) Object.assign(d, saved); } catch (e) {}
    return d;
  })();
  // Earlier saves kept goals and KPIs side by side: move the company's own entries into the new shape
  (() => {
    const old = data.kpis;
    if (!old && data.goals.every(g => g.kpis)) return;
    const mine = a => (a || []).filter(x => !x.sample && String(x.name || '').trim());
    const goals = mine(data.goals).map(g => ({ id: g.id, name: g.name, target: g.target || '', period: g.period || '', kpis: g.kpis || (g.metric ? [{ id: uid(), name: g.metric, metrics: [] }] : []) }));
    const extra = old ? ['primary', 'secondary', 'guardrail'].flatMap(k => mine(old[k]).map(x => ({ id: x.id, name: k === 'guardrail' ? 'Guardrail: ' + x.name : x.name, metrics: [] }))) : [];
    if (goals.length) goals[0].kpis.push(...extra);
    else if (extra.length) goals.push({ id: uid(), name: '', target: '', period: '', kpis: extra });
    data.goals = goals.length ? goals : DEF().goals;
    delete data.kpis;
  })();
  // An unedited example North Star saved by an earlier visit is swapped for the current example, so everyone sees the newest one.
  // Anything the company has edited or added is left alone.
  (() => {
    // untouched = still the example, or an empty shell left behind (no name anywhere in it)
    const empty = x => !String(x.name || '').trim() && ['kpis', 'metrics', 'guardrails'].every(c => (x[c] || []).every(empty));
    const untouched = x => (x.sample && ['kpis', 'metrics', 'guardrails'].every(c => (x[c] || []).every(untouched))) || empty(x);
    if (!Array.isArray(data.goals) || !data.goals.some(untouched)) return;
    const fresh = DEF().goals; let put = false;
    data.goals = data.goals.flatMap(g => untouched(g) ? (put ? [] : (put = true, fresh)) : [g]);
  })();
  // Older saves: fill the example numbers and compliance into entries that are still blank (what the team typed is never overwritten)
  (() => {
    const fresh = DEF(), byName = {};
    const walk = (list, f) => (list || []).forEach(x => { f(x); ['kpis', 'metrics', 'guardrails'].forEach(c => walk(x[c], f)); });
    walk(fresh.goals, x => { byName[x.name] = x; });
    walk(data.goals, x => { const e = byName[x.name]; if (e && x.sample !== undefined) { if (!x.baseline && !x.target) { x.baseline = e.baseline; x.target = e.target; } } });
    if (Array.isArray(data.compliance) && data.compliance.every(c => !c.status && !c.date && !c.note && !c.sample)) data.compliance = fresh.compliance;
  })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} };

  /* ---------- Small pieces ---------- */
  const ic = (name, size = 14, cls = 'text-gray-500') => `<i data-lucide="${name}" width="${size}" height="${size}" class="${cls} shrink-0"></i>`;
  const inputCls = 'w-full min-w-0 border border-gray-200 rounded px-2.5 py-1.5 text-sm text-gray-800 bg-white outline-none focus:border-blue-400';
  const card = (icon, title, body, action = '', sub = '') => `<div class="bg-white border border-gray-200 rounded p-4 sm:p-5 min-w-0">
    <div class="flex items-center justify-between gap-2 flex-wrap mb-3"><div class="flex items-center gap-2">${ic(icon, 16)}<h2 class="text-gray-800" style="font-weight: 600; font-size: 15px;">${title}</h2></div>${action}</div>
    ${sub ? `<p class="text-xs text-gray-500 -mt-1 mb-3">${sub}</p>` : ''}${body}</div>`;
  const addBtn = (list, label) => `<button type="button" data-add="${list}" class="inline-flex items-center gap-1.5 text-xs bg-blue-600 text-white rounded px-3 py-1.5 hover:bg-blue-700">${ic('plus', 12, 'text-white')}${label}</button>`;
  const iconBtn = (attr, icon, label) => `<button type="button" ${attr} class="p-1.5 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-100" aria-label="${esc(label)}">${ic(icon, 13, '')}</button>`;
  const sampleChip = x => x.sample ? '<span class="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5" title="Came with the demo. Edit it to make it yours.">Sample</span>' : '';
  const field = (label, path, value, o = {}) => {
    const attrs = `data-f="${path}" aria-label="${esc(o.aria || label)}" class="${inputCls}"`;
    const control = o.options ? `<select ${attrs}>${o.options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`
      : o.area ? `<textarea ${attrs} rows="${o.area}" placeholder="${esc(o.hint || '')}">${esc(value)}</textarea>`
      : `<input ${attrs} value="${esc(value)}" placeholder="${esc(o.hint || '')}" ${o.type ? `type="${o.type}"` : ''}>`;
    return `<label class="block min-w-0">${label ? `<span class="text-xs text-gray-400 block mb-1">${label}</span>` : ''}${control}</label>`;
  };
  const list = (name, items) => items.length ? items : [];
  const titled = (title, control, grow = '') => `<label class="relative block min-w-0 mt-2 ${grow}"><span class="absolute -top-2 left-2 px-1 bg-white text-xs leading-4 text-gray-500" style="z-index: 1;">${title}</span>${control}</label>`;
  const same = v => v.map(x => [x, x]);
  const none = first => [['', first]];

  let editing = ''; // id of the row being edited

  /* ---------- Business: North Star → KPIs → metrics → guardrails ---------- */
  const star = '<span class="text-red-500" aria-hidden="true">*</span><span class="sr-only"> (required)</span>';
  const own = a => a.filter(x => !x.sample && String(x.name || '').trim());
  // A review needs a North Star: typed here, or in a business document added below
  const hasDocument = () => { const k = window.kdInputs || {}; return (k.documents || []).length + (k.otherBusiness || []).length + (k.docLinks || []).length > 0; };
  const missing = () => (own(data.goals).length || hasDocument() ? [] : ['a North Star']);

  const LEVELS = [
    { key: 'kpis', label: 'KPI', hint: 'A number that shows progress to the North Star' },
    { key: 'metrics', label: 'Metric', hint: 'Something that moves this KPI' },
    { key: 'guardrails', label: 'Guardrail', hint: 'Something that must not get worse' },
  ];
  const addChild = (path, label) => `<button type="button" data-add="${path}" class="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline py-1">${ic('plus', 12, 'text-blue-600')}Add ${label}</button>`;
  // one level of the tree under a North Star, and everything below it
  function branch(items, path, depth, sampleParent) {
    const level = LEVELS[depth], next = LEVELS[depth + 1];
    const rows = items.map((x, i) => `<div>
        <div class="flex items-center gap-2">
          ${titled(level.label, `<input data-f="${path}.${i}.name" value="${esc(x.name)}" placeholder="${level.hint}" class="${inputCls} py-2">`, 'flex-1')}
          ${sampleChip(x)}${iconBtn(`data-del="${path}.${x.id}"`, 'trash-2', `Delete ${level.label} ${x.name}`)}</div>
        <div class="grid grid-cols-2 gap-2 mt-1.5 max-w-md">
          ${titled('Now', `<input data-f="${path}.${i}.baseline" value="${esc(x.baseline || '')}" placeholder="Today’s number" class="${inputCls} py-2">`)}
          ${titled(depth === 2 ? 'Limit' : 'Goal', `<input data-f="${path}.${i}.target" value="${esc(x.target || '')}" placeholder="${depth === 2 ? 'Must stay within' : 'Number to reach'}" class="${inputCls} py-2">`)}</div>
        ${next ? `<div class="pl-2.5 sm:pl-3 sm:ml-6 border-l-2 border-gray-100 mt-1.5">${branch(x[next.key] || [], `${path}.${i}.${next.key}`, depth + 1, sampleParent)}</div>` : ''}</div>`).join('');
    return `<div class="space-y-1.5">${rows}${sampleParent ? '' : addChild(path, level.label)}</div>`;
  }
  // Says the document was taken, right where it was uploaded
  function goalDoc() {
    const files = (window.kdInputs || {}).documents || [];
    const button = label => `<button type="button" data-upload class="inline-flex items-center gap-1.5 text-xs border border-gray-200 bg-white rounded px-3 py-1.5 text-gray-700 hover:bg-gray-50">${ic('upload', 12)}${label}</button>`;
    if (!files.length) return `<div class="border border-dashed border-gray-200 rounded px-3 py-3 flex items-center justify-between gap-2 flex-wrap"><span class="text-xs text-gray-500">Prefer not to fill in the form? Upload a document with your goals instead.</span>${button('Upload a document')}</div>`;
    return `<div role="status" class="border border-blue-200 bg-blue-50 rounded px-3 py-3 space-y-2">
        <p class="flex items-center gap-1.5 text-sm text-gray-900" style="font-weight: 600;">${ic('circle-check', 14, 'text-blue-600')}Document received</p>
        ${files.map((f, i) => `<div class="flex items-center gap-2"><span class="text-xs text-gray-700 min-w-0 flex-1 break-all">${esc(f.name)}</span><button type="button" data-docremove="${i}" class="text-xs text-blue-600 hover:underline shrink-0 py-1">Remove</button></div>`).join('')}
        <p class="text-xs text-gray-500">You don’t need to type a North Star. The AI reads this at your next review. It isn’t kept after you refresh.</p>
        ${button('Upload another')}</div>`;
  }
  document.addEventListener('kd-files', e => {
    if (e.target.dataset.upload !== 'documents') return;
    const el = $('#kbx-business [data-goaldoc]');
    if (el) { el.innerHTML = goalDoc(); window.lucide && lucide.createIcons(); }
  });
  function business() {
    const goals = data.goals.map((g, i) => `<div class="border border-gray-200 rounded p-3 space-y-2">
        <div class="flex items-center gap-2">${ic('star', 14, 'text-blue-600')}${titled('North Star', `<input data-f="goals.${i}.name" value="${esc(g.name)}" placeholder="e.g. more orders completed" class="${inputCls} py-2" style="font-weight: 600;">`, 'flex-1')}
          ${sampleChip(g)}${iconBtn(`data-del="goals.${g.id}"`, 'trash-2', 'Delete North Star ' + g.name)}</div>
        <div class="grid grid-cols-2 gap-2">${titled('Target (optional)', `<input data-f="goals.${i}.target" value="${esc(g.target)}" placeholder="e.g. +5%" class="${inputCls} py-2">`)}${titled('By when (optional)', `<input data-f="goals.${i}.period" value="${esc(g.period)}" placeholder="e.g. Q1 2027" class="${inputCls} py-2">`)}</div>
        ${g.sample ? '<p class="text-xs text-gray-400">An example. Change its name to make it yours, or add your own.</p>' : ''}
        <div class="ml-1 pl-3 border-l-2 border-blue-100">${branch(g.kpis || [], `goals.${i}.kpis`, 0, g.sample)}</div></div>`).join('');
    return `<p class="text-xs text-gray-500"><span class="text-red-500">*</span> fields are required. Only the North Star is required: type it here, or upload a document that states it. Sample entries don’t count.</p>`
      + card('target', 'North Star ' + star, `<div class="space-y-3">${goals || '<p class="text-xs text-gray-400">No North Star yet.</p>'}</div>
          <div data-goaldoc class="mt-3">${goalDoc()}</div>`,
        addBtn('goals', 'Add North Star'), 'Your main goal. Under it you can add KPIs, metrics and guardrails to make the suggestions more accurate. These are optional.');
  }

  /* ---------- Product ---------- */
  function product() {
    const personas = data.personas.map((p, i) => editing === p.id
      ? `<div class="border border-blue-200 rounded p-3 space-y-2">${field('Persona', `personas.${i}.name`, p.name)}${field('Number of users', `personas.${i}.users`, p.users, { hint: 'e.g. 8,700' })}${field('Who they are', `personas.${i}.about`, p.about, { area: 2 })}${field('Devices', `personas.${i}.platform`, p.platform)}
          <div class="flex justify-end"><button type="button" data-done class="text-xs bg-gray-900 text-white rounded px-3 py-1.5">Done</button></div></div>`
      : `<div class="border border-gray-200 rounded p-4">
          <div class="flex items-start justify-between gap-2"><p class="text-sm text-gray-800" style="font-weight: 600;">${esc(p.name || 'New persona')}</p>${sampleChip(p)}</div>
          <p class="mt-1"><span class="text-gray-900 tabular-nums" style="font-weight: 700; font-size: 20px;">${esc(p.users || '—')}</span> <span class="text-xs text-gray-400">users</span></p>
          <p class="text-xs text-gray-500 mt-1">${esc(p.about)}</p>
          <div class="flex items-center justify-between gap-2 mt-2"><span class="text-xs text-gray-400">${esc(p.platform)}</span><div class="flex">${iconBtn(`data-edit="${p.id}"`, 'pen', 'Edit persona ' + p.name)}${iconBtn(`data-del="personas.${p.id}"`, 'trash-2', 'Delete persona ' + p.name)}</div></div></div>`).join('');
    const journeys = data.journeys.map((j, i) => editing === j.id
      ? `<div class="border border-blue-200 rounded p-3 space-y-2">${field('Journey', `journeys.${i}.name`, j.name)}${field('Steps, separated by →', `journeys.${i}.steps`, j.steps, { area: 2 })}<div class="flex justify-end"><button type="button" data-done class="text-xs bg-gray-900 text-white rounded px-3 py-1.5">Done</button></div></div>`
      : `<div class="border border-gray-100 rounded px-3 py-2.5 flex items-center gap-3">
          <span class="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-xs text-gray-500 shrink-0">${i + 1}</span>
          <div class="min-w-0 flex-1"><p class="text-sm text-gray-800 flex flex-wrap items-center gap-2">${esc(j.name || 'New journey')} ${sampleChip(j)}</p><p class="text-xs text-gray-400">${esc(j.steps)}</p></div>
          <div class="flex">${iconBtn(`data-edit="${j.id}"`, 'pen', 'Edit journey ' + j.name)}${iconBtn(`data-del="journeys.${j.id}"`, 'trash-2', 'Delete journey ' + j.name)}</div></div>`).join('');
    return card('users', 'Persona library', `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${personas}</div>`, addBtn('personas', 'New persona'))
      + card('git-branch', 'User journeys', `<div class="space-y-2">${journeys || '<p class="text-xs text-gray-400">No journeys yet.</p>'}</div>`, addBtn('journeys', 'New journey'));
  }

  /* ---------- Design ---------- */
  // The two links a designer can connect: their design system and their Figma file
  const LINKS = {
    design: { icon: 'pen-tool', title: 'Design system', intro: 'Add a link to your design system.', label: 'Link to your design system', hint: 'For example your design system website or a Notion page. Use one that opens without signing in.', off: 'your design system' },
    figma: { icon: 'link', title: 'Figma file', intro: 'Add a link to your Figma file.', label: 'Link to your Figma file', hint: 'In Figma, press Share, let anyone with the link view, then copy the link.', off: 'your Figma file' },
  };
  const linkError = {}, changing = {};
  const linkOf = key => (data[key] && /^https?:\/\//i.test(data[key].link || '') ? data[key].link : '');
  function linkCard(key) {
    const c = LINKS[key], link = linkOf(key);
    if (link && !changing[key]) return card(c.icon, c.title, `<div class="flex items-center gap-3 flex-wrap border border-gray-200 rounded px-3 py-3">
        <span class="inline-flex items-center gap-1 text-xs text-blue-600 bg-blue-50 border border-blue-100 rounded-full px-2 py-0.5">${ic('circle-check', 12, 'text-blue-600')}Connected</span>
        <a href="${esc(link)}" target="_blank" rel="noopener noreferrer" class="min-w-0 flex-1 text-sm text-gray-800 hover:underline break-all" style="min-width: 180px;">${esc(link.replace(/^https?:\/\//i, ''))}</a>
        <span class="flex gap-2"><button type="button" data-linkchange="${key}" class="text-xs border border-gray-200 rounded px-3 py-1.5 text-gray-700 hover:bg-gray-50">Change</button><button type="button" data-linkoff="${key}" class="text-xs border border-gray-200 rounded px-3 py-1.5 text-gray-700 hover:bg-gray-50">Disconnect</button></span></div>
      <p class="text-xs text-gray-400 mt-2">The AI reads this link at the next review. It can only read pages that open without signing in.</p>`);
    return card(c.icon, c.title, `<form data-linkform="${key}" novalidate class="flex flex-col sm:flex-row sm:items-end gap-2">
        ${titled(c.label, `<input name="link" type="url" inputmode="url" autocomplete="off" value="${esc(link)}" placeholder="https://..." class="${inputCls} py-2">`, 'flex-1')}
        <button class="text-sm bg-blue-600 text-white rounded px-4 py-2 hover:bg-blue-700 shrink-0">Connect</button>
        ${changing[key] ? `<button type="button" data-linkcancel="${key}" class="text-sm border border-gray-200 rounded px-4 py-2 text-gray-700 shrink-0">Cancel</button>` : ''}</form>
      <p class="text-xs text-red-500 mt-1" role="alert">${linkError[key] || ''}</p>
      <p class="text-xs text-gray-400 mt-1">${c.hint}</p>`, '', c.intro);
  }
  function design() {
    return linkCard('design') + linkCard('figma');
  }

  /* ---------- Governance and AI settings ---------- */
  function governance() {
    const comp = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${data.compliance.map((c, i) => `<div class="border border-gray-200 rounded p-3 space-y-2">
      <div class="flex items-center gap-2">${ic(c.status === 'Certified' ? 'shield-check' : 'shield', 14, c.status === 'Certified' ? 'text-blue-600' : 'text-gray-400')}<span class="text-sm text-gray-800" style="font-weight:600;">${esc(c.name)}</span>${sampleChip(c)}</div>
      ${field('Status', `compliance.${i}.status`, c.status, { aria: c.name + ' status', options: [...none('Not set'), ...same(['Certified', 'In progress', 'Required, not started', 'Does not apply'])] })}
      <div class="grid grid-cols-2 gap-2">${field('Date', `compliance.${i}.date`, c.date, { type: 'date', aria: c.name + ' date' })}${field('Note', `compliance.${i}.note`, c.note, { aria: c.name + ' note' })}</div></div>`).join('')}</div>`;
    const ai = data.ai;
    return card('shield', 'Compliance and certifications', comp, '', 'Record where your company stands. kae.do does not check or certify these.')
      + card('brain', 'AI configuration', `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          ${field('Model', 'ai.model', ai.model, { options: [['default', 'Default'], ['opus', 'Claude Opus — most capable'], ['sonnet', 'Claude Sonnet — balanced'], ['haiku', 'Claude Haiku — fastest']] })}
          ${field('Creativity (temperature)', 'ai.creativity', ai.creativity, { options: [['conservative', 'Conservative — stick to the documents'], ['balanced', 'Balanced'], ['exploratory', 'Exploratory — try bolder ideas']] })}
          ${field('Reasoning depth', 'ai.depth', ai.depth, { options: [['fast', 'Fast'], ['standard', 'Standard'], ['deep', 'Deep — slower, more thorough']] })}
          ${field('Response format', 'ai.format', ai.format, { options: [['structured', 'Structured — short labelled points'], ['freeform', 'Freeform — full sentences'], ['bullets', 'Bullet points']] })}</div>`, '', 'Used for your next live review.');
  }

  /* ---------- Draw ---------- */
  const PANELS = { business, product, design, governance };
  function draw(keys = Object.keys(PANELS)) {
    keys.forEach(k => { const root = $('#kbx-' + k); if (root) root.innerHTML = PANELS[k](); });
    window.lucide && lucide.createIcons();
  }
  const panelOf = el => (el.closest('[id^="kbx-"]') || {}).id?.slice(4);
  const at = path => path.split('.').reduce((o, k) => o[k], data);
  function setPath(path, value) {
    const keys = path.split('.'), last = keys.pop(), obj = keys.reduce((o, k) => o[k], data);
    const wasSample = obj.sample, northStar = keys[0] === 'goals' && keys.length === 2;
    obj[last] = value;
    // editing something makes it the company's own. A sample North Star only becomes theirs when they name it,
    // and then the example target and everything under it goes, so none of it is mistaken for theirs.
    if (northStar && wasSample && last !== 'name') { save(); return; }
    if ('sample' in obj) obj.sample = false;
    if (northStar && wasSample) Object.assign(obj, { target: '', period: '', kpis: [] });
    if (keys[0] === 'ai') data.ai.saved = true;
    save();
  }
  const root = document.querySelector('section[data-page="knowledge-base"]');
  root.addEventListener('change', e => {
    const t = e.target, k = panelOf(t); if (!k) return;
    if (t.dataset.f) {
      setPath(t.dataset.f, t.value);
      // redraw only when the change shows elsewhere on the page; typing must not lose focus
      if (k === 'business' && /^goals\.\d+\.name$/.test(t.dataset.f) && at('goals')[+t.dataset.f.split('.')[1]].sample === false && root.querySelector(`[data-f="${t.dataset.f}"]`)) {
        setTimeout(() => { const f = document.activeElement?.dataset?.f; draw([k]); if (f) $(`#kbx-${k} [data-f="${f}"]`)?.focus({ preventScroll: true }); });
      }
      if (t.tagName === 'SELECT' || k === 'design') { const f = t.dataset.f; draw([k]); $(`#kbx-${k} [data-f="${f}"]`)?.focus({ preventScroll: true }); }
    } else if (t.dataset.check) { const path = t.dataset.check; const keys = path.split('.'), last = keys.pop(); keys.reduce((o, x) => o[x], data)[last] = t.checked; save(); }
  });
  root.addEventListener('submit', e => {
    if (!e.target.matches('[data-linkform]')) return;
    e.preventDefault();
    const key = e.target.dataset.linkform;
    let raw = String(new FormData(e.target).get('link') || '').trim(), url = null;
    if (raw && !/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
    try { url = new URL(raw); } catch (x) {}
    let problem = !url || !url.hostname.includes('.') ? (raw ? 'That doesn’t look like a link. It should start with https://' : 'Paste the link first.') : '';
    if (!problem && key === 'figma' && !/(^|\.)figma\.com$/i.test(url.hostname)) problem = 'That isn’t a Figma link. It should start with https://www.figma.com';
    if (problem) { linkError[key] = problem; draw(['design']); $(`#kbx-design [data-linkform="${key}"] input`)?.focus(); return; }
    linkError[key] = ''; changing[key] = false; data[key] = { link: url.href }; save(); draw(['design']);
    window.kdNotify && kdNotify('alerts', `${LINKS[key].title} connected`, url.href, '#/knowledge-base', 'View');
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = panelOf(b); if (!k) return;
    const d = b.dataset;
    if (d.add) {
      const blank = { goals: { name: '', target: '', period: '', kpis: [] }, kpis: { name: '', metrics: [] }, metrics: { name: '', guardrails: [] }, personas: { name: '', users: '', about: '', platform: '' }, journeys: { name: '', steps: '' } };
      const item = { id: uid(), sample: false, ...(blank[d.add.split('.').pop()] || { name: '' }) };
      at(d.add).push(item); editing = item.id; save(); draw([k]);
      $(`#kbx-${k} [data-f="${d.add}.${at(d.add).length - 1}.name"]`)?.focus();
    } else if (d.del) {
      const parts = d.del.split('.'), id = parts.pop(), arr = at(parts.join('.'));
      if (!confirm('Delete this, and anything listed under it? It can’t be undone.')) return;
      arr.splice(arr.findIndex(x => x.id === id), 1); save(); draw([k]);
    } else if (d.edit) { editing = d.edit; draw([k]); }
    else if (d.done !== undefined) { editing = ''; draw([k]); }
    else if (d.linkchange !== undefined) { changing[d.linkchange] = true; draw([k]); $(`#kbx-design [data-linkform="${d.linkchange}"] input`)?.focus(); }
    else if (d.linkcancel !== undefined) { changing[d.linkcancel] = false; linkError[d.linkcancel] = ''; draw([k]); }
    else if (d.linkoff !== undefined) { if (confirm(`Disconnect ${LINKS[d.linkoff].off}?`)) { data[d.linkoff] = { link: '' }; save(); draw([k]); } }
    else if (d.upload !== undefined) $('#biz-doc-file')?.click();
    else if (d.docremove !== undefined) $(`[data-upload="documents"] [data-files] [data-remove="${d.docremove}"]`)?.click();
  });

  /* ---------- For the AI: only what the company filled in or edited ---------- */
  function markdown() {
    const out = [];
    const sec = (title, lines) => { if (lines.length) out.push(`## ${title}\n${lines.join('\n')}\n`); };
    const tree = (items, depth) => own(items || []).flatMap(x => {
      const next = LEVELS[depth + 1];
      return [`${'  '.repeat(depth + 1)}- ${LEVELS[depth].label}: ${x.name}${x.baseline || x.target ? ` (${x.baseline ? 'now ' + x.baseline : ''}${x.baseline && x.target ? ', ' : ''}${x.target ? (depth === 2 ? 'limit ' : 'goal ') + x.target : ''})` : ''}`, ...(next ? tree(x[next.key], depth + 1) : [])];
    });
    sec('North Star goals (with their KPIs, metrics and guardrails; guardrails must not get worse)',
      own(data.goals).flatMap(g => [`- North Star: ${g.name}${g.target ? `, target ${g.target}` : ''}${g.period ? `, by ${g.period}` : ''}`, ...tree(g.kpis, 0)]));
    sec('Personas', own(data.personas).map(p => `- ${p.name} (${p.users || 'number unknown'} users, ${p.platform}): ${p.about}`));
    sec('User journeys', own(data.journeys).map(j => `- ${j.name}: ${j.steps}`));
    sec('Compliance', data.compliance.filter(c => !c.sample && (c.status || c.note)).map(c => `- ${c.name}: ${c.status || 'not set'} ${c.date} ${c.note}`));
    return out.length ? '# Company knowledge base (entered in kae.do)\n\n' + out.join('\n') : '';
  }
  window.kdKb = {
    personas: () => (data.personas || []).map(p => String(p.name || '').trim()).filter(Boolean),
    tree: () => JSON.parse(JSON.stringify(data.goals || [])),
    designLinks: () => Object.keys(LINKS).map(linkOf).filter(Boolean),
    missing,
    file() { const t = markdown(); return t ? new File([t], 'kae-knowledge-base.md', { type: 'text/markdown' }) : null; },
    ai() { const a = data.ai; return a.saved ? { model: a.model, creativity: a.creativity, depth: a.depth, format: a.format } : undefined; },
  };

  draw();
})();
