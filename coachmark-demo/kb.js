/* kae.do — Knowledge Base: Business, Product, Design and Governance.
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
    goals: [
      s({ name: 'Raise checkout completion', priority: 'P0', owner: 'Growth team', metric: 'Checkout conversion rate', target: '+5%', period: 'Q1 2027' }),
      s({ name: 'Improve 30-day retention', priority: 'P1', owner: 'Product', metric: 'D30 retention', target: '>40%', period: 'Q1–Q2 2027' }),
    ],
    kpis: {
      primary: [s({ name: 'Checkout conversion rate' }), s({ name: '30-day retention' })],
      secondary: [s({ name: 'Add-to-cart rate' })],
      guardrail: [s({ name: 'Error rate' }), s({ name: 'Page load time' })],
    },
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
    design: {
      name: 'Acme Design System', use: false, edited: false,
      colors: [['primary', '#2563EB', 'Buttons and links'], ['primary-dark', '#1D4ED8', 'Pressed state'], ['text', '#111827', 'Headings and body'], ['text-muted', '#4B5563', 'Supporting copy'], ['surface', '#FFFFFF', 'Cards and coach marks'], ['background', '#F9FAFB', 'Page'], ['border', '#E5E7EB', 'Dividers'], ['success', '#15803D', 'Confirmed'], ['warning', '#B45309', 'Needs attention'], ['error', '#B91C1C', 'Failed']].map(([name, value, use]) => ({ name, value, use })),
      font: 'Inter, system-ui, sans-serif', radius: '8', spacing: '4, 8, 12, 16, 24, 32',
      voice: 'Plain language. Guide, don’t command. Under 15 words per coach mark. Say what happens next.',
      rules: 'One coach mark on screen at a time.\nNever cover the control it explains.\nAlways offer a way to close it.\nOn phones, keep it inside 16px margins.\nDon’t show the same coach mark again after it is closed.',
    },
    a11y: { level: '', contrast: '', target: '', keyboard: '', reader: '', motion: '', text: '', notes: '' },
    compliance: ['HIPAA', 'SOC 2 Type II', 'GDPR', 'ISO 27001'].map(name => ({ name, status: '', date: '', note: '' })),
    rules: [
      s({ metric: 'Error rate', when: 'rises above the usual level by', limit: '1', unit: '%', window: '15 minutes', on: true }),
      s({ metric: 'Page load time', when: 'rises above the usual level by', limit: '500', unit: 'ms', window: '1 hour', on: true }),
    ],
    killAll: false,
    ai: { model: 'default', creativity: 'balanced', depth: 'standard', format: 'structured', saved: false },
  });

  let data = (() => {
    const d = DEF();
    try { const saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved) Object.assign(d, saved); } catch (e) {}
    return d;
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
  const same = v => v.map(x => [x, x]);
  const none = first => [['', first]];

  let editing = ''; // id of the row being edited

  /* ---------- Business ---------- */
  let kpiTab = 'primary';
  function business() {
    const goals = data.goals.map((g, i) => editing === g.id
      ? `<div class="border border-blue-200 rounded p-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
          ${field('Goal', `goals.${i}.name`, g.name)}${field('Priority', `goals.${i}.priority`, g.priority, { options: same(['P0', 'P1', 'P2']) })}${field('Owner', `goals.${i}.owner`, g.owner)}
          ${field('Success metric', `goals.${i}.metric`, g.metric)}${field('Target', `goals.${i}.target`, g.target)}${field('When', `goals.${i}.period`, g.period)}
          <div class="sm:col-span-3 flex justify-end"><button type="button" data-done class="text-xs bg-gray-900 text-white rounded px-3 py-1.5">Done</button></div></div>`
      : `<div class="border border-gray-200 rounded p-3 flex items-start gap-3">
          <span class="text-xs rounded px-2 py-0.5 ${g.priority === 'P0' ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-700'}">${esc(g.priority)}</span>
          <div class="min-w-0 flex-1"><p class="text-sm text-gray-800 flex flex-wrap items-center gap-2" style="font-weight: 500;">${esc(g.name || 'New goal')} ${sampleChip(g)}</p>
          <p class="text-xs text-gray-500 mt-0.5">${esc([g.metric, g.target && 'target ' + g.target, g.period, g.owner].filter(Boolean).join(' · '))}</p></div>
          <div class="flex">${iconBtn(`data-edit="${g.id}"`, 'pen', 'Edit goal ' + g.name)}${iconBtn(`data-del="goals.${g.id}"`, 'trash-2', 'Delete goal ' + g.name)}</div></div>`).join('');
    const kpis = data.kpis[kpiTab];
    return card('target', 'Business goals', `<div class="space-y-2">${goals || '<p class="text-xs text-gray-400">No goals yet.</p>'}</div>`, addBtn('goals', 'Add goal'))
      + card('sliders-vertical', 'KPIs', `<div class="flex gap-1 mb-3 flex-wrap">${['primary', 'secondary', 'guardrail'].map(k => `<button type="button" data-kpitab="${k}" aria-pressed="${k === kpiTab}" class="text-xs rounded px-3 py-1.5 capitalize border ${k === kpiTab ? 'bg-blue-50 border-blue-200 text-blue-600' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}">${k}</button>`).join('')}</div>
          <div class="space-y-2">${kpis.map((k, i) => `<div class="flex items-center gap-2">${`<input data-f="kpis.${kpiTab}.${i}.name" value="${esc(k.name)}" placeholder="Name this KPI" aria-label="KPI name" class="${inputCls}">`}${sampleChip(k)}${iconBtn(`data-del="kpis.${kpiTab}.${k.id}"`, 'trash-2', 'Delete KPI ' + k.name)}</div>`).join('') || '<p class="text-xs text-gray-400">No KPIs here yet.</p>'}</div>`,
        addBtn('kpis.' + kpiTab, 'Add KPI'), 'Primary KPIs are what you want to move. Guardrail KPIs must not get worse.');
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
  const hex = v => /^#[0-9a-f]{3,8}$/i.test(v) ? v : '#FFFFFF';
  function design() {
    const d = data.design;
    const col = n => hex((d.colors.find(c => c.name === n) || {}).value || '');
    const r = Math.min(24, Math.max(0, parseInt(d.radius, 10) || 0));
    const font = String(d.font).replace(/[^\w\s,'"-]/g, '');
    const preview = `<div class="rounded border border-gray-200 p-4 flex flex-col sm:flex-row flex-wrap gap-4 items-start" style="background: ${col('background')}; font-family: ${esc(font)};">
      <div style="background:${col('surface')}; color:${col('text')}; border:1px solid ${col('border')}; border-radius:${r}px; padding:12px 14px; width:220px; box-shadow:0 8px 20px rgba(0,0,0,.08);">
        <p class="text-sm" style="font-weight:600;">Tooltip</p><p class="text-xs mt-1" style="color:${col('text-muted')};">Enter 10 digits, no country code.</p>
        <span class="inline-block text-xs mt-2 px-3 py-1.5" style="background:${col('primary')}; color:#fff; border-radius:${r}px;">Got it</span></div>
      <div style="background:${col('text')}; color:#fff; border-radius:${r}px; padding:8px 10px; font-size:12px;">Inline hint: add $6 for free shipping.</div>
      <div class="flex items-center gap-2 flex-wrap"><span class="text-xs px-3 py-2" style="background:${col('primary')}; color:#fff; border-radius:${r}px;">Primary button</span><span class="text-xs px-3 py-2" style="border:1px solid ${col('border')}; background:${col('surface')}; color:${col('text')}; border-radius:${r}px;">Secondary</span>
        <span aria-label="Hotspot" style="width:14px;height:14px;border-radius:99px;background:${col('primary')};box-shadow:0 0 0 6px ${col('primary')}33;display:inline-block;margin-left:8px;"></span></div></div>`;
    const colors = `<div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">${d.colors.map((c, i) => `<div class="border border-gray-200 rounded p-3 flex items-center gap-3">
      <input type="color" data-f="design.colors.${i}.value" value="${esc(hex(c.value).slice(0, 7))}" aria-label="Color ${esc(c.name)}" class="w-9 h-9 rounded border border-gray-200 cursor-pointer shrink-0 p-0.5 bg-white">
      <div class="min-w-0"><p class="text-xs text-gray-700 font-mono">${esc(c.name)}</p><p class="text-xs text-gray-400">${esc(c.value)}</p><p class="text-xs text-gray-400">${esc(c.use)}</p></div></div>`).join('')}</div>`;
    const type = `<div class="space-y-2" style="font-family: ${esc(font)};">${[['Heading', 24, 700], ['Title', 18, 600], ['Body', 14, 400], ['Caption', 12, 400]].map(([n, px, w]) => `<div class="flex items-baseline gap-4 border-b border-gray-50 pb-2"><span class="text-xs text-gray-400 w-24 shrink-0">${n} · ${px}px</span><span class="text-gray-900" style="font-size:${px}px;font-weight:${w};">Guidance that knows your product</span></div>`).join('')}</div>`;
    const a = data.a11y;
    const filled = Object.values(a).filter(Boolean).length;
    return card('pen-tool', 'Sample design system', `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">${field('System name', 'design.name', d.name)}${field('Font', 'design.font', d.font)}${field('Corner radius (px)', 'design.radius', d.radius)}${field('Spacing steps (px)', 'design.spacing', d.spacing)}</div>
        <label class="flex items-start gap-2 text-xs text-gray-700 bg-blue-50 border border-blue-100 rounded px-3 py-2 mb-4 cursor-pointer"><input type="checkbox" data-check="design.use"${d.use ? ' checked' : ''} class="mt-0.5"><span>Send this design system to the AI with the next review. Leave it off while it is still the sample.</span></label>
        <p class="text-xs text-gray-400 mb-2" style="font-weight:600;">Components</p>${preview}`, '', 'An example to edit. Change a color or value and the components update.')
      + card('palette', 'Colors', colors)
      + card('type', 'Typography', type)
      + card('message-square', 'Voice and coach mark rules', `<div class="space-y-3">${field('Tone of voice', 'design.voice', d.voice, { area: 2 })}${field('Rules', 'design.rules', d.rules, { area: 6 })}</div>`)
      + card('accessibility', 'Accessibility criteria', `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          ${field('Standard to meet', 'a11y.level', a.level, { options: [...none('Choose one'), ...same(['WCAG 2.2 A', 'WCAG 2.2 AA', 'WCAG 2.2 AAA'])] })}
          ${field('Smallest text contrast', 'a11y.contrast', a.contrast, { hint: 'e.g. 4.5 : 1' })}
          ${field('Smallest tap target', 'a11y.target', a.target, { hint: 'e.g. 44 × 44 px' })}
          ${field('Keyboard', 'a11y.keyboard', a.keyboard, { hint: 'What must work without a mouse?' })}
          ${field('Screen readers', 'a11y.reader', a.reader, { hint: 'How should a coach mark be announced?' })}
          ${field('Motion', 'a11y.motion', a.motion, { hint: 'What happens with reduced motion on?' })}
          ${field('Text size', 'a11y.text', a.text, { hint: 'e.g. readable at 200% zoom' })}
          ${field('Anything else', 'a11y.notes', a.notes)}</div>`, `<span class="text-xs text-gray-400" id="a11y-count">${filled} of 8 filled in</span>`, 'For your company to fill in. The AI follows whatever is written here.');
  }

  /* ---------- Governance and AI settings ---------- */
  const METRICS = ['Error rate', 'Page load time', 'Crash rate', 'Checkout conversion rate', 'Add-to-cart rate', 'Dismiss rate', 'Support tickets'];
  function governance() {
    const comp = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${data.compliance.map((c, i) => `<div class="border border-gray-200 rounded p-3 space-y-2">
      <div class="flex items-center gap-2">${ic(c.status === 'Certified' ? 'shield-check' : 'shield', 14, c.status === 'Certified' ? 'text-blue-600' : 'text-gray-400')}<span class="text-sm text-gray-800" style="font-weight:600;">${esc(c.name)}</span></div>
      ${field('Status', `compliance.${i}.status`, c.status, { aria: c.name + ' status', options: [...none('Not set'), ...same(['Certified', 'In progress', 'Required, not started', 'Does not apply'])] })}
      <div class="grid grid-cols-2 gap-2">${field('Date', `compliance.${i}.date`, c.date, { type: 'date', aria: c.name + ' date' })}${field('Note', `compliance.${i}.note`, c.note, { aria: c.name + ' note' })}</div></div>`).join('')}</div>`;
    const rules = data.rules.map((r, i) => `<div class="border border-gray-200 rounded p-3">
      <div class="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
        ${field('If', `rules.${i}.metric`, r.metric, { options: same(METRICS) })}
        <div class="col-span-1 sm:col-span-2">${field('Does this', `rules.${i}.when`, r.when, { options: same(['rises above the usual level by', 'falls below the usual level by', 'goes over', 'goes under']) })}</div>
        ${field('Limit', `rules.${i}.limit`, r.limit)}${field('Unit', `rules.${i}.unit`, r.unit, { options: same(['%', 'ms', 'seconds', 'per hour']) })}
        ${field('Within', `rules.${i}.window`, r.window, { options: same(['5 minutes', '15 minutes', '1 hour', '1 day']) })}</div>
      <div class="flex items-center justify-between gap-2 mt-2 flex-wrap"><label class="flex items-center gap-2 text-xs text-gray-700 cursor-pointer"><input type="checkbox" data-check="rules.${i}.on"${r.on ? ' checked' : ''}> Switch the coach mark off when this happens</label>
        <span class="flex items-center gap-2">${sampleChip(r)}${iconBtn(`data-del="rules.${r.id}"`, 'trash-2', 'Delete rule for ' + r.metric)}</span></div></div>`).join('');
    const kill = `<div class="rounded border p-4 flex items-center justify-between gap-3 flex-wrap ${data.killAll ? 'border-red-300 bg-red-50' : 'border-gray-200'}">
      <div class="min-w-0"><p class="text-sm text-gray-900" style="font-weight:600;">${data.killAll ? 'Kill switch is ON: all coach marks are off' : 'Kill switch for everything'}</p><p class="text-xs text-gray-500 mt-0.5">${data.killAll ? 'Nothing from kae.do will show until you switch it back on.' : 'Turns off every coach mark from kae.do at once.'}</p></div>
      <button type="button" data-killall class="inline-flex items-center gap-1.5 text-sm rounded px-4 py-2 ${data.killAll ? 'border border-gray-300 bg-white text-gray-800' : 'bg-red-600 text-white hover:bg-red-700'}">${ic('power', 14, data.killAll ? 'text-gray-600' : 'text-white')}${data.killAll ? 'Turn coach marks back on' : 'Turn everything off'}</button></div>`;
    const ai = data.ai;
    return card('shield', 'Compliance and certifications', comp, '', 'Record where your company stands. kae.do does not check or certify these.')
      + card('triangle-alert', 'Failure rules and kill switch', `${kill}<div class="space-y-2 mt-3">${rules || '<p class="text-xs text-gray-400">No rules yet.</p>'}</div>`, addBtn('rules', 'Add rule'), 'If a coach mark hurts your product’s health, it gets switched off. Rules are saved now and will act once coach marks are live on your site; none are yet.')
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
    obj[last] = value;
    // editing something makes it the company's own
    if ('sample' in obj) obj.sample = false;
    if (keys[0] === 'design') data.design.edited = true;
    if (keys[0] === 'ai') data.ai.saved = true;
    save();
  }
  const root = document.querySelector('section[data-page="knowledge-base"]');
  root.addEventListener('change', e => {
    const t = e.target, k = panelOf(t); if (!k) return;
    if (t.dataset.f) {
      setPath(t.dataset.f, t.value);
      // redraw only when the change shows elsewhere on the page; typing must not lose focus
      if (t.tagName === 'SELECT' || t.type === 'color' || k === 'design') { const f = t.dataset.f; draw([k]); $(`#kbx-${k} [data-f="${f}"]`)?.focus({ preventScroll: true }); }
    } else if (t.dataset.check) { const path = t.dataset.check; const keys = path.split('.'), last = keys.pop(); keys.reduce((o, x) => o[x], data)[last] = t.checked; save(); }
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = panelOf(b); if (!k) return;
    const d = b.dataset;
    if (d.add) {
      const blank = { goals: { name: '', priority: 'P1', owner: '', metric: '', target: '', period: '' }, personas: { name: '', users: '', about: '', platform: '' }, journeys: { name: '', steps: '' }, rules: { metric: METRICS[0], when: 'rises above the usual level by', limit: '', unit: '%', window: '1 hour', on: true } };
      const item = { id: uid(), sample: false, ...(blank[d.add] || { name: '' }) };
      at(d.add).push(item); editing = item.id; save(); draw([k]);
      const last = $(`#kbx-${k} [data-f^="${d.add}."]`);
      [...document.querySelectorAll(`#kbx-${k} [data-f^="${d.add}."]`)].filter(x => x.dataset.f.startsWith(`${d.add}.${at(d.add).length - 1}.`))[0]?.focus();
    } else if (d.del) {
      const parts = d.del.split('.'), id = parts.pop(), arr = at(parts.join('.'));
      if (!confirm('Delete this? It can’t be undone.')) return;
      arr.splice(arr.findIndex(x => x.id === id), 1); save(); draw([k]);
    } else if (d.edit) { editing = d.edit; draw([k]); }
    else if (d.done !== undefined) { editing = ''; draw([k]); }
    else if (d.kpitab) { kpiTab = d.kpitab; draw([k]); }
    else if (d.killall !== undefined) {
      if (!data.killAll && !confirm('Turn off every coach mark from kae.do?')) return;
      data.killAll = !data.killAll; save(); draw([k]);
      window.kdNotify && kdNotify('alerts', data.killAll ? 'Kill switch turned on' : 'Kill switch turned off', data.killAll ? 'All coach marks from kae.do are switched off.' : 'Coach marks can show again.', '#/knowledge-base', 'View rules');
    }
  });

  /* ---------- For the AI: only what the company filled in or edited ---------- */
  function markdown() {
    const out = [];
    const sec = (title, lines) => { if (lines.length) out.push(`## ${title}\n${lines.join('\n')}\n`); };
    const own = a => a.filter(x => !x.sample && x.name);
    sec('Business goals', own(data.goals).map(g => `- ${g.priority} ${g.name}: ${g.metric} ${g.target} (${g.period}, owner: ${g.owner})`));
    sec('KPIs', ['primary', 'secondary', 'guardrail'].flatMap(k => own(data.kpis[k]).map(x => `- ${k}: ${x.name}`)));
    sec('Personas', own(data.personas).map(p => `- ${p.name} (${p.users || 'number unknown'} users, ${p.platform}): ${p.about}`));
    sec('User journeys', own(data.journeys).map(j => `- ${j.name}: ${j.steps}`));
    const d = data.design;
    if (d.use) sec('Design system', [`Name: ${d.name}`, `Font: ${d.font}`, `Corner radius: ${d.radius}px`, `Spacing: ${d.spacing}`, ...d.colors.map(c => `- color ${c.name} ${c.value} (${c.use})`), `Tone of voice: ${d.voice}`, `Coach mark rules:\n${d.rules}`]);
    const labels = { level: 'Standard', contrast: 'Text contrast', target: 'Tap target', keyboard: 'Keyboard', reader: 'Screen readers', motion: 'Motion', text: 'Text size', notes: 'Other' };
    sec('Accessibility criteria', Object.entries(data.a11y).filter(([, v]) => v).map(([k, v]) => `- ${labels[k]}: ${v}`));
    sec('Compliance', data.compliance.filter(c => c.status || c.note).map(c => `- ${c.name}: ${c.status || 'not set'} ${c.date} ${c.note}`));
    sec('Failure rules (coach marks must be safe to switch off)', data.rules.filter(r => !r.sample && r.on).map(r => `- ${r.metric} ${r.when} ${r.limit}${r.unit} within ${r.window}`));
    return out.length ? '# Company knowledge base (entered in kae.do)\n\n' + out.join('\n') : '';
  }
  window.kdKb = {
    file() { const t = markdown(); return t ? new File([t], 'kae-knowledge-base.md', { type: 'text/markdown' }) : null; },
    ai() { const a = data.ai; return a.saved ? { model: a.model, creativity: a.creativity, depth: a.depth, format: a.format } : undefined; },
  };

  draw();
})();
