/* Coach Mark Studio: device preview, design suggestions panel, live settings panel, variants, Figma + Workspace hand-off. */
(() => {
  'use strict';
  const C = window.kdCtx;
  if (!C) return;
  const { $, $$, esc, icons, analysisFor, openLink, sevPill, studioList, httpUrl, confirmBox } = C;

  /* ---------- Constants ---------- */
  const DEVICES = {
    desktop: { label: 'Desktop', w: 1280, h: 800, icon: 'monitor', radius: 8 },
    tablet: { label: 'Tablet', w: 768, h: 1024, icon: 'tablet', radius: 18 },
    mobile: { label: 'Mobile', w: 375, h: 812, icon: 'smartphone', radius: 28 },
  };
  const RADII = { None: 0, Small: 4, Medium: 8, Large: 16, Full: 24 };
  const ICONS = { None: '', Info: 'info', Idea: 'lightbulb', Star: 'star', Check: 'check', Arrow: 'arrow-right' };
  const EVENTS = ['Page load', 'Click', 'Hover for 3 seconds', 'Scroll depth', 'Idle user'];
  const AUDIENCES = ['All users', 'New users', 'Returning users', 'Trial users', 'Power users'];
  const ROLES = {
    Dialog: { attr: 'role="dialog" aria-modal="false"', note: 'A small non-modal dialog. Use it when the coach mark has buttons.' },
    Status: { attr: 'role="status" aria-live="polite"', note: 'Read out politely without taking focus. Use it for a short message.' },
    Tooltip: { attr: 'role="tooltip"', note: 'Text only. ARIA does not allow buttons inside a tooltip, so they are hidden.' },
  };
  const MAX_VARIANTS = 8;

  /* ---------- Small helpers ---------- */
  const clone = o => JSON.parse(JSON.stringify(o));
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const merge = (base, over) => {
    Object.keys(over || {}).forEach(k => {
      if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object') merge(base[k], over[k]);
      else base[k] = over[k];
    });
    return base;
  };
  const getPath = (o, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
  const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((x, k) => x[k], o)[last] = v; };

  /* ---------- Colour and contrast (WCAG 2.2 formulas) ---------- */
  const hex = c => {
    c = String(c || '').trim();
    let m = /^#([0-9a-f]{3})$/i.exec(c); if (m) c = '#' + m[1].split('').map(x => x + x).join('');
    m = /^#([0-9a-f]{6})$/i.exec(c);
    return m ? [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)) : null;
  };
  const lum = rgb => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]); };
  const ratio = (a, b) => { const A = hex(a), B = hex(b); if (!A || !B) return null; const l1 = lum(A), l2 = lum(B); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const onColor = bg => ((ratio('#ffffff', bg) || 0) >= (ratio('#111827', bg) || 0) ? '#ffffff' : '#111827');

  /* ---------- State ---------- */
  let cur = null; // { a, cm, key, vars[], vi, dev, mode, scale, A, side, openRight:Set, openLeft:Set }
  const V = () => cur.vars[cur.vi];

  function baseVariant(a, cm) {
    const st = a.style || {}, r = parseFloat(st.radius), rv = Number.isFinite(r) ? r : 8;
    const radius = Object.keys(RADII).reduce((best, k) => (Math.abs(RADII[k] - rv) < Math.abs(RADII[best] - rv) ? k : best), 'Medium');
    const c = cm.content || {}, arrow = cm.after && cm.after.mark ? cm.after.mark.arrow : 'none';
    return {
      name: 'P0',
      content: { headline: c.headline || '', body: c.body || '', cta: c.cta || '', secondary: c.secondary || '' },
      style: { theme: 'Brand', radius, icon: 'None' },
      place: { pos: arrow === 'up' ? 'Bottom' : arrow === 'down' ? 'Top' : 'Auto', dx: 0, dy: 0, arrow: true, spotlight: true },
      rule: { event: cm.trigger || 'Page load', audience: cm.audience || 'All users' },
      a11y: { label: '', role: 'Dialog', esc: true, focusIn: true, returnFocus: true, large: false, bigTargets: true, reduceMotion: true },
    };
  }

  const VKEY = 'kae.variants-v1';
  const vload = k => { try { return (JSON.parse(localStorage.getItem(VKEY)) || {})[k]; } catch (e) { return null; } };
  const vsave = () => {
    if (!cur) return;
    try { const all = JSON.parse(localStorage.getItem(VKEY)) || {}; all[cur.key] = { vars: cur.vars, vi: cur.vi }; localStorage.setItem(VKEY, JSON.stringify(all)); } catch (e) { /* storage full: keep working in memory */ }
  };

  const getDevice = () => { try { const d = localStorage.getItem('kae.studio-device'); return DEVICES[d] ? d : 'mobile'; } catch (e) { return 'mobile'; } };

  /* ---------- Theme ---------- */
  function theme(v) {
    const st = cur.a.style || {}, accent = st.accent || '#2563EB', T = v.style.theme;
    const t = T === 'Dark' ? { bg: '#111827', text: '#F9FAFB', muted: '#D1D5DB', bd: '#374151' }
      : T === 'Light' ? { bg: '#FFFFFF', text: '#111827', muted: '#4B5563', bd: '#D5D9E0' }
        : { bg: st.bg || '#FFFFFF', text: st.text || '#111827', muted: st.muted || '#4B5563', bd: '#D5D9E0' };
    t.accent = accent; t.onAccent = onColor(accent); t.font = st.font || 'system-ui, -apple-system, sans-serif';
    return t;
  }

  /* ---------- Placement engine ---------- */
  // Puts a card of size `card` next to the anchor box `A` inside a frame `D`, flipping to the side with room, then keeping it inside the frame.
  function place(D, A, card, pos, gap) {
    const fits = {
      bottom: A.y + A.h + gap + card.h + 8 <= D.h,
      top: A.y - gap - card.h - 8 >= 0,
      right: A.x + A.w + gap + card.w + 8 <= D.w,
      left: A.x - gap - card.w - 8 >= 0,
    };
    const space = { bottom: D.h - (A.y + A.h), top: A.y, right: D.w - (A.x + A.w), left: A.x };
    const opposite = { bottom: 'top', top: 'bottom', left: 'right', right: 'left' };
    if (pos === 'Center') return { x: (D.w - card.w) / 2, y: (D.h - card.h) / 2, side: 'center' };
    const order = ['bottom', 'top', 'right', 'left'];
    let side;
    const want = (pos || 'Auto').toLowerCase();
    if (want === 'auto') side = order.find(s => fits[s]) || order.reduce((b, s) => (space[s] > space[b] ? s : b), 'bottom');
    else side = fits[want] ? want : fits[opposite[want]] ? opposite[want] : (order.find(s => fits[s]) || want);
    let x, y;
    if (side === 'bottom' || side === 'top') {
      x = A.x + A.w / 2 - card.w / 2;
      y = side === 'bottom' ? A.y + A.h + gap : A.y - gap - card.h;
    } else {
      y = A.y + A.h / 2 - card.h / 2;
      x = side === 'right' ? A.x + A.w + gap : A.x - gap - card.w;
    }
    return { x: clamp(x, 8, D.w - card.w - 8), y: clamp(y, 8, D.h - card.h - 8), side };
  }
  const cardWidth = dev => (dev === 'mobile' ? 300 : dev === 'tablet' ? 340 : 360);

  /* ---------- Contents of the preview "page" ---------- */
  const SKEL = '#eceff3';
  const bar = (w, h = 10, mb = 10) => `<div style="height:${h}px;width:${w};background:${SKEL};border-radius:4px;margin-bottom:${mb}px"></div>`;
  const rows = n => Array.from({ length: n }, (_, i) => bar(i % 3 === 2 ? '62%' : '100%')).join('');

  function wireframe(dev, cm, shot, t) {
    const pad = dev === 'desktop' ? 40 : dev === 'tablet' ? 28 : 16;
    const hdr = dev === 'mobile'
      ? `<div style="display:flex;align-items:center;justify-content:space-between;height:48px;padding:0 16px;border-bottom:1px solid #e5e7eb"><div style="width:22px;height:2px;background:#9ca3af;box-shadow:0 6px #9ca3af,0 -6px #9ca3af"></div><div style="width:64px;height:12px;background:#d1d5db;border-radius:4px"></div><div style="width:22px;height:22px;border:2px solid #9ca3af;border-radius:6px"></div></div>`
      : `<div style="display:flex;align-items:center;gap:24px;height:56px;padding:0 ${pad}px;border-bottom:1px solid #e5e7eb"><div style="width:84px;height:14px;background:#d1d5db;border-radius:4px"></div>${Array.from({ length: dev === 'desktop' ? 4 : 3 }, () => '<div style="width:56px;height:10px;background:#e5e7eb;border-radius:4px"></div>').join('')}<div style="margin-left:auto;width:90px;height:28px;border:1px solid #d1d5db;border-radius:6px"></div></div>`;
    const w = t ? t.w : 240, h = t ? t.h : 44;
    const anchor = shot && t
      ? `<div id="anchor-el" style="width:${w}px;max-width:100%;height:${h}px;background:url('${esc(shot)}') -${t.x}px -${t.y}px / 375px auto no-repeat;border:1px solid #e5e7eb;border-radius:6px"></div>`
      : `<div id="anchor-el" style="width:${w}px;max-width:100%;height:${h}px;border:1.5px dashed #9ca3af;border-radius:6px;display:flex;align-items:center;justify-content:center;font:11px ui-monospace,monospace;color:#6b7280;background:#f9fafb">${esc(cm.selector || 'target')}</div>`;
    const before = clamp(Math.round(((t && t.y) || 300) / 200), 0, 3) + 2;
    const main = `<div style="min-width:0">
      ${bar('120px', 8, 14)}
      <div style="font:600 ${dev === 'mobile' ? 20 : 26}px/1.25 system-ui,sans-serif;color:#374151;margin-bottom:16px">${esc(cm.page || 'Page')}</div>
      ${rows(before)}<div style="margin:18px 0">${anchor}</div>${rows(4)}
      <div style="display:grid;grid-template-columns:repeat(${dev === 'mobile' ? 1 : dev === 'tablet' ? 2 : 3},1fr);gap:12px;margin-top:20px">${Array.from({ length: dev === 'mobile' ? 2 : dev === 'tablet' ? 2 : 3 }, () => `<div style="height:${dev === 'mobile' ? 72 : 96}px;border:1px solid #eef0f3;border-radius:8px;background:#fafbfc"></div>`).join('')}</div></div>`;
    const aside = dev === 'mobile' ? '' : `<div style="border:1px solid #eef0f3;border-radius:10px;padding:18px;align-self:start">${bar('50%', 12, 16)}${rows(4)}<div style="height:40px;border-radius:8px;background:#e5e7eb;margin-top:14px"></div></div>`;
    return `<div id="wf" style="position:absolute;inset:0;overflow:hidden;background:#fff">${hdr}<div style="display:grid;grid-template-columns:${dev === 'desktop' ? 'minmax(0,1fr) 340px' : dev === 'tablet' ? 'minmax(0,1fr) 240px' : 'minmax(0,1fr)'};gap:${pad}px;padding:${pad}px">${main}${aside}</div></div>`;
  }

  /* ---------- Rendering: toolbar, left panel ---------- */
  const radio = (on, attrs, inner) => `<button type="button" role="radio" aria-checked="${on}" ${attrs} class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded ${on ? 'bg-gray-900 text-white' : 'text-gray-500 hover:text-gray-800'}">${inner}</button>`;

  function renderToolbar() {
    const { a, cm } = cur;
    $('#dev-seg').innerHTML = Object.entries(DEVICES).map(([k, d]) => radio(cur.dev === k, `data-dev="${k}" title="${d.label} (${d.w} × ${d.h})"`, `<i data-icon="${d.icon}" s="13"></i><span>${d.label}</span>`)).join('');
    $('#mode-seg').innerHTML = [['before', 'Before'], ['after', 'After']].map(([k, l]) => radio(cur.mode === k, `data-mode="${k}"`, l)).join('');
    $('#anchor-code').textContent = cm.selector || '';
    $('#anchor-conf').textContent = a.painPoints && a.painPoints.length ? '· Evidence: session recordings and analytics' : '· Evidence: seen in a phone walkthrough, not yet in analytics';
    const list = studioList(a, cm), idx = list.indexOf(cm);
    $('#step-count').textContent = `Suggestion ${idx + 1} of ${list.length}`;
    $('#prev').disabled = idx === 0; $('#next').disabled = idx === list.length - 1;
    icons();
  }

  const secL = (title, body, open) => {
    const id = 'ds-' + title.toLowerCase().replace(/\W+/g, '-'), on = cur.openLeft.has(title) ?? open;
    return `<div class="border-b border-gray-100">
      <button type="button" data-lsec="${esc(title)}" aria-expanded="${on}" aria-controls="${id}" class="w-full flex items-center justify-between px-4 py-2.5 hover:bg-gray-50 text-left"><span class="text-xs text-gray-800" style="font-weight: 600;">${esc(title)}</span><i data-icon="chevron-right text-gray-400 transition-transform ${on ? 'rotate-90' : ''}" s="13"></i></button>
      <div id="${id}" class="px-4 pb-3 ${on ? '' : 'hidden'}">${body}</div></div>`;
  };

  function renderLeft() {
    const { a, cm } = cur, list = studioList(a, cm);
    $('#ds-sub').textContent = a.site;
    // Journey → page → component, so it is clear where each suggestion lives
    const journeys = [];
    list.forEach((c, i) => {
      const jn = c.journey || 'Journey', pg = c.page || 'Page';
      let j = journeys.find(x => x.name === jn); if (!j) journeys.push(j = { name: jn, pages: [] });
      let p = j.pages.find(x => x.name === pg); if (!p) j.pages.push(p = { name: pg, items: [] });
      p.items.push({ c, i });
    });
    $('#ds-list').innerHTML = journeys.map(j => `
      <div class="mb-1">
        <p class="flex items-center gap-1.5 px-2 pt-1.5 pb-1 text-xs text-gray-800" style="font-weight: 600;"><i data-icon="route text-gray-400" s="12"></i><span class="min-w-0 break-words">${esc(j.name)}</span><span class="ml-auto text-gray-400" style="font-weight: 400; font-size: 10px;">Journey</span></p>
        ${j.pages.map(p => `<div class="ml-3 pl-2 border-l border-gray-200">
          <p class="flex items-center gap-1.5 px-2 py-1 text-xs text-gray-600"><i data-icon="smartphone text-gray-400" s="11"></i><span class="min-w-0 break-words">${esc(p.name)}</span><span class="ml-auto text-gray-400" style="font-size: 10px;">Page</span></p>
          ${p.items.map(({ c }) => `<a href="${openLink(a.site, c.id)}" ${c === cm ? 'aria-current="true"' : ''} class="ml-3 pl-2 border-l border-gray-200 flex items-start gap-2 px-2 py-2 rounded-r border ${c === cm ? 'bg-blue-50 border-blue-200' : 'border-transparent hover:bg-gray-50'}">
            <i data-icon="component ${c === cm ? 'text-blue-600' : 'text-gray-400'} flex-shrink-0" s="13" style="margin-top: 2px;"></i>
            <span class="min-w-0 flex-1"><span class="block text-xs ${c === cm ? 'text-blue-700' : 'text-gray-700'} leading-snug" style="font-weight: 500;">${esc(c.type)}</span><span class="block text-xs text-gray-500 leading-snug">${esc(c.name)}</span></span></a>`).join('')}</div>`).join('')}
      </div>`).join('');
    const ul = items => `<ul class="space-y-1.5">${items.map(e => `<li class="text-xs text-gray-600 leading-relaxed flex gap-1.5"><span class="text-gray-300">•</span><span>${esc(e)}</span></li>`).join('')}</ul>`;
    const p = t => `<p class="text-xs text-gray-600 leading-relaxed">${esc(t)}</p>`;
    $('#ds-body').innerHTML = `
      <div class="px-4 py-3 border-b border-gray-100"><div class="flex items-center gap-2 mb-1">${sevPill(cm.severity)}<span class="text-xs text-gray-500 border border-gray-200 rounded px-1.5">${esc(cm.type)}</span></div><p class="text-sm text-gray-900" style="font-weight: 600; line-height: 1.35;">${esc(cm.name)}</p></div>
      ${secL('Problem', p(cm.problem), true)}
      ${secL('What the AI saw', ul(cm.evidence || []), false)}
      ${secL('Suggestion', p(cm.suggestion), true)}
      ${secL('Why change', p(cm.why), false)}
      ${secL('Based on your documents', `<div class="space-y-1.5">${(cm.grounding || []).map(g => `<div class="border border-blue-100 bg-blue-50 rounded px-2 py-1.5"><p class="text-xs text-blue-700" style="font-weight: 500;">${esc(g.doc)}</p><p class="text-xs text-gray-600 leading-snug">${esc(g.note)}</p></div>`).join('')}<div class="border border-gray-100 rounded px-2 py-1.5"><p class="text-xs text-gray-500" style="font-weight: 500;">Style</p><p class="text-xs text-gray-400 leading-snug">${esc((a.style || {}).source || '')}</p></div></div>`, false)}
      ${secL('How to check it worked', p(cm.check), false)}
      ${(cm.flags || []).length ? secL('Needs a decision', `<div class="border border-amber-200 bg-amber-50 rounded px-2 py-1.5">${cm.flags.map(f => `<p class="text-xs text-amber-800 leading-snug">${esc(f)}</p>`).join('')}</div>`, true) : ''}
      ${httpUrl(cm.pageUrl) ? `<div class="px-4 py-3"><a href="${esc(httpUrl(cm.pageUrl))}" target="_blank" rel="noopener noreferrer" class="text-xs text-blue-600 hover:underline inline-flex items-center gap-1">Open the live page <i data-icon="external-link" s="11"></i></a></div>` : ''}`;
    icons();
  }

  /* ---------- Rendering: the device frame ---------- */
  function stageScale() {
    const D = DEVICES[cur.dev], avail = $('#stage').clientWidth - 48;
    return cur.dev === 'mobile' ? 1 : clamp(avail / D.w, 0.6, 1);
  }

  function frameCaption(useShot, shot) {
    const D = DEVICES[cur.dev];
    if (useShot && shot.live) return `Screenshot of the live page on a ${D.label.toLowerCase()} screen (${D.w} px wide).`;
    if (useShot) return /\/rec-[^/]+$/.test(shot.shot) ? 'Picture from the company’s session recording.' : 'Screenshot of the live site as a shopper sees it today.';
    if (cur.dev !== 'mobile' && shot.shot) return `The AI only has a phone screenshot, so ${D.label.toLowerCase()} shows a simplified layout. The target is cut from the phone screenshot.`;
    if (!shot.shot) return `No session recording shows this screen, so the coach mark sits on a simplified ${D.label.toLowerCase()} layout.`;
    return '';
  }

  function renderStage() {
    const { a, cm } = cur, D = DEVICES[cur.dev];
    const dv = cm.devices && cm.devices[cur.dev] && cm.devices[cur.dev].shot ? cm.devices[cur.dev] : null;   // picture of the real page on this device
    const shot = dv ? { shot: dv.shot, live: true } : (cur.mode === 'before' ? cm.before : cm.after) || {};
    const t = dv ? dv.target || null : (cm.after && cm.after.target) || (cm.before && cm.before.target) || null;
    const useShot = !!dv || (cur.dev === 'mobile' && !!shot.shot);
    cur.scale = stageScale();
    const s = cur.scale;
    cur.sy = useShot && t && t.y + t.h > D.h - 40 ? Math.max(0, t.y - D.h * 0.35) : 0;
    const inner = useShot
      ? `<div id="layer" style="position:absolute;left:0;top:0;width:${D.w}px;transform:translateY(-${cur.sy}px)"><img src="${esc(shot.shot)}" alt="Screenshot of ${esc(a.site)}: ${esc(cm.page)} on ${D.label.toLowerCase()}" draggable="false" style="width:${D.w}px;display:block">${t ? `<div id="anchor-el" style="position:absolute;left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px"></div>` : ''}</div>`
      : wireframe(cur.dev, cm, (cur.dev === 'mobile' ? shot.shot : (cm.after || {}).shot), t);
    const cap = frameCaption(useShot, shot);
    const v = V();
    $('#site-view').innerHTML = `
      <div class="mx-auto" style="width:${D.w * s}px">
        <div class="flex items-center justify-between mb-2"><span class="text-xs text-gray-500" style="font-weight: 500;">${D.label} · ${D.w} × ${D.h}</span><span class="text-xs text-gray-400">${esc(a.site)}</span></div>
        <div id="frame-wrap" style="width:${D.w * s}px;height:${D.h * s}px">
          <div id="frame" class="relative bg-white select-none" style="width:${D.w}px;height:${D.h}px;transform:scale(${s});transform-origin:0 0;overflow:hidden;border:1px solid #d1d5db;box-shadow:0 1px 3px rgba(0,0,0,.12);border-radius:${D.radius}px;box-sizing:border-box">
            ${inner}
            <div id="ov" style="position:absolute;inset:0;pointer-events:none;z-index:10"></div>
          </div>
        </div>
        <p class="text-xs text-gray-400 mt-2">${esc(cap)}${cur.mode === 'after' ? ' Drag the coach mark to move it.' : ''}</p>
        <p id="rule-line" class="text-xs text-gray-500 mt-1"></p>
      </div>`;
    renderOverlay();
  }

  function markHTML() {
    const v = V(), th = theme(v), c = v.content, ax = v.a11y;
    const fs = ax.large ? 2 : 0, btn = ax.bigTargets ? 44 : 32, tip = ax.role === 'Tooltip', ic = ICONS[v.style.icon], r = RADII[v.style.radius];
    const name = (ax.label || c.headline || '').trim();
    return `<div id="site-mark" ${ROLES[ax.role].attr} aria-label="${esc(name)}" style="position:absolute;left:0;top:0;z-index:20;pointer-events:auto;cursor:grab;touch-action:none;visibility:hidden">
      <div style="position:relative;background:${esc(th.bg)};color:${esc(th.text)};font-family:${esc(th.font)};border-radius:${r}px;border:1px solid ${th.bd};padding:14px 16px;box-shadow:0 8px 24px rgba(14,14,14,.18)">
        <div id="mk-arrow" class="cm-arrow" style="display:none;background:${esc(th.bg)};border:1px solid ${th.bd}"></div>
        <div style="display:flex;align-items:flex-start;gap:8px">
          ${ic ? `<span style="color:${esc(th.accent)};flex:none;margin-top:${ax.large ? 1 : 0}px"><i data-icon="${ic}" s="${18 + fs}"></i></span>` : ''}
          <p style="flex:1;font-weight:600;font-size:${15 + fs}px;line-height:1.3;margin:0">${esc(c.headline)}</p>
          ${tip ? '' : `<button type="button" aria-label="Dismiss" tabindex="-1" style="flex:none;display:flex;align-items:center;justify-content:center;min-width:${btn}px;min-height:${btn}px;margin:-12px -14px -12px 0;color:${esc(th.muted)}"><i data-icon="x" s="16"></i></button>`}
        </div>
        <p style="font-size:${13 + fs}px;line-height:1.45;color:${esc(th.muted)};margin:4px 0 0">${esc(c.body)}</p>
        ${tip || (!c.cta && !c.secondary) ? '' : `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:12px">
          ${c.cta ? `<button type="button" tabindex="-1" style="background:${esc(th.accent)};color:${th.onAccent};border-radius:${r}px;font-size:${13 + fs}px;font-weight:500;padding:0 16px;min-height:${btn}px;${ax.focusIn ? `outline:2px solid ${esc(th.text)};outline-offset:2px;` : ''}">${esc(c.cta)}</button>` : ''}
          ${c.secondary ? `<button type="button" tabindex="-1" style="color:${esc(th.accent)};font-size:${13 + fs}px;font-weight:500;min-height:${btn}px;padding:0 4px">${esc(c.secondary)}</button>` : ''}</div>`}
      </div></div>`;
  }

  function renderOverlay() {
    const ov = $('#ov'); if (!ov) return;
    const v = V(), th = theme(v), pulse = v.place.spotlight && !v.a11y.reduceMotion ? ' cm-pulse' : '';
    const hl = cur.mode === 'after' && v.place.spotlight ? `<div id="hl" class="${pulse}" style="position:absolute;display:none;border:2px solid ${esc(th.accent)};border-radius:6px;pointer-events:none;box-shadow:0 0 0 2px rgba(255,255,255,.7)"></div>` : '';
    const pb = cur.mode === 'before' ? `<div id="pb" style="position:absolute;display:none;border:2px dashed #DC2626;background:rgba(220,38,38,.06);border-radius:6px"></div><div id="pbl" style="position:absolute;display:none;background:#B91C1C;color:#fff;border-radius:4px;padding:4px 8px;font:11px/1.35 system-ui,sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.2);max-width:230px">⚠ ${esc((cur.cm.before || {}).label || 'Where people get stuck')}</div>` : '';
    ov.innerHTML = hl + pb + (cur.mode === 'after' ? markHTML() : '');
    icons();
    bindDrag();
    layout();
  }

  /* ---------- Layout: measure the anchor, then place the card ---------- */
  function layout() {
    const f = $('#frame'); if (!f || !cur) return;
    const D = DEVICES[cur.dev], s = cur.scale || 1, v = V();
    const an = $('#anchor-el'), fr = f.getBoundingClientRect();
    let A = null;
    if (an) { const r = an.getBoundingClientRect(); A = { x: (r.left - fr.left) / s, y: (r.top - fr.top) / s, w: r.width / s, h: r.height / s }; }
    cur.A = A; cur.card = null;
    const hl = $('#hl');
    if (hl) { if (A) Object.assign(hl.style, { display: 'block', left: A.x - 4 + 'px', top: A.y - 4 + 'px', width: A.w + 8 + 'px', height: A.h + 8 + 'px' }); else hl.style.display = 'none'; }
    const pb = $('#pb'), pbl = $('#pbl');
    if (pb && A) {
      Object.assign(pb.style, { display: 'block', left: A.x - 3 + 'px', top: A.y - 3 + 'px', width: A.w + 6 + 'px', height: A.h + 6 + 'px' });
      pbl.style.display = 'block';
      const lw = Math.min(230, D.w - 16);
      pbl.style.maxWidth = lw + 'px';
      const below = A.y + A.h + 8 + pbl.offsetHeight < D.h;
      Object.assign(pbl.style, { left: clamp(A.x, 8, D.w - pbl.offsetWidth - 8) + 'px', top: (below ? A.y + A.h + 8 : A.y - pbl.offsetHeight - 8) + 'px' });
    }
    const mk = $('#site-mark');
    if (mk && A) {
      const cw = Math.min(cardWidth(cur.dev), D.w - 16);
      mk.style.width = cw + 'px';
      const ch = mk.offsetHeight, hasArrow = v.place.arrow;
      const base = place(D, A, { w: cw, h: ch }, v.place.pos, hasArrow ? 14 : 10);
      cur.base = { x: base.x, y: base.y, w: cw, h: ch, side: base.side };
      const x = clamp(base.x + v.place.dx, 8, D.w - cw - 8), y = clamp(base.y + v.place.dy, 8, D.h - ch - 8);
      let side = base.side;
      if (!(base.side === 'center' && !v.place.dx && !v.place.dy)) {
        side = y >= A.y + A.h - 2 ? 'bottom' : y + ch <= A.y + 2 ? 'top' : x >= A.x + A.w - 2 ? 'right' : x + cw <= A.x + 2 ? 'left' : 'center';
      }
      Object.assign(mk.style, { left: x + 'px', top: y + 'px', visibility: 'visible' });
      cur.card = { x, y, w: cw, h: ch, side };
      const ar = $('#mk-arrow');
      if (ar) {
        if (!hasArrow || side === 'center') ar.style.display = 'none';
        else {
          const horiz = side === 'bottom' || side === 'top';
          const off = horiz ? clamp(A.x + A.w / 2 - x, 18, cw - 18) : clamp(A.y + A.h / 2 - y, 18, ch - 18);
          const pos = {
            bottom: `top:-7px;left:${off - 6}px;border-right:0;border-bottom:0;`,
            top: `bottom:-7px;left:${off - 6}px;border-left:0;border-top:0;`,
            right: `left:-7px;top:${off - 6}px;border-top:0;border-right:0;`,
            left: `right:-7px;top:${off - 6}px;border-bottom:0;border-left:0;`,
          }[side];
          ar.style.cssText += `display:block;${pos}`;
        }
      }
    }
    renderRule();
    renderChecks();
  }

  function renderRule() {
    const el = $('#rule-line'); if (!el) return;
    const v = V();
    el.textContent = `Shows: ${v.rule.event} · Audience: ${v.rule.audience}`;
  }

  /* ---------- Dragging the coach mark ---------- */
  function bindDrag() {
    const el = $('#site-mark'); if (!el) return;
    el.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || !cur.base) return;
      const sx = e.clientX, sy = e.clientY, ox = el.offsetLeft, oy = el.offsetTop, s = cur.scale || 1, D = DEVICES[cur.dev];
      el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing';
      const move = ev => { el.style.left = clamp(ox + (ev.clientX - sx) / s, 8, D.w - el.offsetWidth - 8) + 'px'; el.style.top = clamp(oy + (ev.clientY - sy) / s, 8, D.h - el.offsetHeight - 8) + 'px'; };
      const up = () => {
        el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.style.cursor = 'grab';
        const v = V();
        v.place.dx = Math.round(el.offsetLeft - cur.base.x); v.place.dy = Math.round(el.offsetTop - cur.base.y);
        syncOffsets(); vsave(); layout();
      };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
      e.preventDefault();
    });
  }

  /* ---------- Accessibility checks (WCAG 2.2, WAI-ARIA APG) ---------- */
  function checks() {
    const v = V(), th = theme(v), ax = v.a11y, out = [];
    const fs = ax.large ? 2 : 0, btn = ax.bigTargets ? 44 : 32, tip = ax.role === 'Tooltip';
    const add = (label, status, detail, std) => out.push({ label, status, detail, std });
    const cr = (label, fg, bg, need, std) => {
      const r = ratio(fg, bg);
      if (r == null) return add(label, 'warn', 'Colour could not be measured', std);
      add(label, r >= need ? 'pass' : 'fail', `${r.toFixed(1)}:1, needs ${need}:1`, std);
    };
    cr('Headline contrast', th.text, th.bg, 4.5, 'WCAG 1.4.3');
    cr('Body text contrast', th.muted, th.bg, 4.5, 'WCAG 1.4.3');
    if (!tip && v.content.cta) cr('Button label contrast', th.onAccent, th.accent, 4.5, 'WCAG 1.4.3');
    if (!tip && v.content.cta) cr('Button edge against card', th.accent, th.bg, 3, 'WCAG 1.4.11');
    if (!tip && v.content.secondary) cr('Secondary action contrast', th.accent, th.bg, 4.5, 'WCAG 1.4.3');
    if (!tip) add('Touch target size', btn >= 44 ? 'pass' : 'warn', btn >= 44 ? '44 px, the recommended size' : `${btn} px: passes the 24 px minimum, below the 44 px recommended`, 'WCAG 2.5.8 / 2.5.5');
    add('Text size', 13 + fs >= 13 ? 'pass' : 'fail', `Body text is ${13 + fs} px`, 'WCAG 1.4.4');
    add('Accessible name', (ax.label || v.content.headline || '').trim() ? 'pass' : 'fail', (ax.label || v.content.headline || '').trim() ? 'Announced as “' + (ax.label || v.content.headline).trim().slice(0, 40) + '”' : 'Add a headline or a screen-reader label', 'WCAG 4.1.2');
    if (!tip) add('Keyboard dismiss', ax.esc ? 'pass' : 'warn', ax.esc ? 'Esc closes it' : 'Add Esc to close', 'WCAG 2.1.1 · APG dialog');
    if (cur.card && cur.A && cur.mode === 'after') {
      const c = cur.card, A = cur.A, ov = !(c.x + c.w <= A.x || A.x + A.w <= c.x || c.y + c.h <= A.y || A.y + A.h <= c.y);
      add('Does not cover the target', ov ? 'fail' : 'pass', ov ? 'The card sits on top of what it points at' : 'The target stays visible', 'WCAG 1.4.13');
    }
    add('Motion', v.place.spotlight && !ax.reduceMotion ? 'warn' : 'pass', v.place.spotlight && !ax.reduceMotion ? 'The highlight pulses' : ax.reduceMotion ? 'No pulsing' : 'No highlight', 'WCAG 2.3.3');
    return out;
  }
  const STATUS = {
    pass: '<i data-icon="circle-check text-green-600 flex-shrink-0" s="14"></i>',
    warn: '<i data-icon="triangle-alert text-amber-600 flex-shrink-0" s="14"></i>',
    fail: '<i data-icon="circle-x text-red-600 flex-shrink-0" s="14"></i>',
  };
  function renderChecks() {
    const el = $('#a11y-checks'); if (!el) return;
    const list = checks(), passed = list.filter(c => c.status === 'pass').length;
    el.innerHTML = `<p class="text-xs text-gray-700 mb-2" style="font-weight: 600;" aria-live="polite">${passed} of ${list.length} checks pass</p>
      <ul class="space-y-1.5">${list.map(c => `<li class="flex items-start gap-2">${STATUS[c.status]}<span class="min-w-0"><span class="block text-xs text-gray-800">${esc(c.label)} <span class="text-gray-400">· ${esc(c.std)}</span></span><span class="block text-xs ${c.status === 'pass' ? 'text-gray-500' : c.status === 'warn' ? 'text-amber-700' : 'text-red-700'}">${esc(c.detail)}</span></span></li>`).join('')}</ul>`;
    icons();
    const ann = $('#a11y-announce');
    if (ann) { const v = V(); ann.textContent = `<div ${ROLES[v.a11y.role].attr} aria-label="${(v.a11y.label || v.content.headline || '').trim()}">`; }
  }

  /* ---------- Right panel: controls ---------- */
  const lbl = (t, extra = '') => `<span class="block text-xs text-gray-500 mb-1" style="font-weight: 500;">${t}${extra}</span>`;
  const seg = (path, opts, val, cols) => `<div role="radiogroup" class="grid gap-1" style="grid-template-columns:repeat(${cols || opts.length},minmax(0,1fr))">${opts.map(o => `<button type="button" role="radio" aria-checked="${o === val}" data-opt="${path}" data-v="${esc(o)}" class="text-xs border rounded px-1.5 py-1.5 truncate ${o === val ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}" style="font-weight: ${o === val ? 500 : 400};">${esc(o)}</button>`).join('')}</div>`;
  const list = (path, opts, val) => `<div role="radiogroup" class="space-y-1">${opts.map(o => `<button type="button" role="radio" aria-checked="${o === val}" data-opt="${path}" data-v="${esc(o)}" class="w-full flex items-start gap-2 text-left text-xs border rounded px-2 py-1.5 ${o === val ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}"><span class="mt-0.5 w-3 h-3 rounded-full border flex-shrink-0 flex items-center justify-center ${o === val ? 'border-blue-600' : 'border-gray-300'}">${o === val ? '<span class="w-1.5 h-1.5 rounded-full bg-blue-600"></span>' : ''}</span><span class="min-w-0 break-words">${esc(o)}</span></button>`).join('')}</div>`;
  const sw = (path, label, on, hint) => `<div class="flex items-start justify-between gap-3"><span class="min-w-0"><span class="block text-xs text-gray-700">${label}</span>${hint ? `<span class="block text-xs text-gray-400 leading-snug">${hint}</span>` : ''}</span>
    <button type="button" role="switch" aria-checked="${on}" aria-label="${esc(label)}" data-sw="${path}" class="w-8 h-4 rounded-full relative flex-shrink-0 mt-0.5 ${on ? 'bg-blue-600' : 'bg-gray-300'}"><span class="absolute top-0.5 left-0 w-3 h-3 bg-white rounded-full shadow transition-transform ${on ? 'translate-x-4' : 'translate-x-0.5'}"></span></button></div>`;
  const inp = (path, val, attrs = '') => `<input data-in="${path}" value="${esc(val)}" ${attrs} class="w-full border border-gray-200 rounded px-2 py-1.5 text-xs text-gray-700 outline-none focus:border-blue-300">`;
  const num = (path, val, label) => `<label class="flex-1"><span class="block text-xs text-gray-400 mb-0.5">${label}</span><input type="number" step="4" data-in="${path}" data-num value="${val}" class="w-full border border-gray-200 rounded px-2 py-1.5 text-xs text-gray-700 outline-none focus:border-blue-300"></label>`;

  function secR(id, icon, title, body) {
    const on = cur.openRight.has(id);
    return `<div class="border-b border-gray-100">
      <button type="button" data-rsec="${id}" aria-expanded="${on}" aria-controls="rs-${id}" class="w-full flex items-center justify-between px-3 py-2.5 hover:bg-gray-50"><span class="flex items-center gap-2"><i data-icon="${icon} text-gray-400" s="13"></i><span class="text-xs text-gray-800" style="font-weight: 600;">${title}</span></span><i data-icon="chevron-right text-gray-400 transition-transform ${on ? 'rotate-90' : ''}" s="13"></i></button>
      <div id="rs-${id}" class="px-3 pb-3 ${on ? '' : 'hidden'}"><div class="space-y-3">${body}</div></div></div>`;
  }

  function renderRight() {
    const v = V(), { cm } = cur, c = v.content, ax = v.a11y;
    const alts = (cm.variants || []).filter(x => x && x.headline);
    $('#rp-config').innerHTML = `
      <div class="px-3 py-2 border-b border-gray-100 bg-gray-50 flex items-center gap-2"><span class="text-xs text-gray-500">Editing</span><span class="text-xs bg-blue-600 text-white rounded px-1.5" style="font-weight: 600;">${esc(v.name)}</span><span class="text-xs text-gray-400">${cur.vi === 0 ? 'Original suggestion' : 'Copy of P0'}</span></div>
      ${secR('content', 'type', 'Content', `
        <div><label for="f-headline">${lbl('Headline')}</label>${inp('content.headline', c.headline).replace('<input', '<input id="f-headline"')}</div>
        <div><label for="f-body">${lbl('Body')}</label><textarea id="f-body" rows="3" data-in="content.body" class="w-full border border-gray-200 rounded px-2 py-1.5 text-xs text-gray-700 resize-none outline-none focus:border-blue-300">${esc(c.body)}</textarea></div>
        <div><label for="f-cta">${lbl('Button')}</label>${inp('content.cta', c.cta).replace('<input', '<input id="f-cta"')}</div>
        <div><label for="f-cta2">${lbl('Second action', ' <span class="text-gray-400" style="font-weight: 400;">(optional)</span>')}</label>${inp('content.secondary', c.secondary).replace('<input', '<input id="f-cta2"')}</div>
        ${alts.length > 1 ? `<div>${lbl('Other wording from the AI')}<div class="space-y-1">${alts.map((x, i) => `<button type="button" data-alt="${i}" class="w-full text-left text-xs border border-gray-200 rounded px-2 py-1.5 text-gray-600 hover:bg-gray-50"><span class="block text-gray-400">${esc(x.name || 'Option ' + (i + 1))}</span>“${esc(x.headline)}”</button>`).join('')}</div></div>` : ''}`)}
      ${secR('style', 'sliders-vertical', 'Style', `
        <div>${lbl('Theme')}${seg('style.theme', ['Brand', 'Light', 'Dark'], v.style.theme)}<p class="text-xs text-gray-400 mt-1">Brand uses the company’s own colours. Button colour never changes.</p></div>
        <div>${lbl('Corner radius')}${seg('style.radius', Object.keys(RADII), v.style.radius, 5)}</div>
        <div>${lbl('Icon')}${seg('style.icon', Object.keys(ICONS), v.style.icon, 3)}</div>`)}
      ${secR('place', 'target', 'Placement', `
        <div>${lbl('Anchor target')}<code class="block text-xs text-blue-600 bg-blue-50 border border-blue-100 rounded px-2 py-1.5 break-all">${esc(cm.selector || '')}</code></div>
        <div>${lbl('Position')}${seg('place.pos', ['Auto', 'Top', 'Bottom', 'Left', 'Right', 'Center'], v.place.pos, 3)}<p class="text-xs text-gray-400 mt-1">If there isn’t room on that side, the card flips to the side that fits.</p></div>
        <div>${lbl('Offset (px)')}<div class="flex gap-2">${num('place.dx', v.place.dx, 'X')}${num('place.dy', v.place.dy, 'Y')}</div></div>
        ${sw('place.arrow', 'Arrow to the target', v.place.arrow)}
        ${sw('place.spotlight', 'Highlight the target', v.place.spotlight)}`)}
      ${secR('trigger', 'zap', 'Trigger', `
        <div>${lbl('When it shows')}${list('rule.event', [...new Set([cm.trigger, ...EVENTS].filter(Boolean))], v.rule.event)}</div>
        <div>${lbl('Who sees it')}${list('rule.audience', [...new Set([cm.audience, ...AUDIENCES].filter(Boolean))], v.rule.audience)}</div>`)}
      ${secR('a11y', 'accessibility', 'Accessibility', `
        <div id="a11y-checks"></div>
        <div class="border-t border-gray-100 pt-3">${lbl('Screen readers')}
          <label for="f-label" class="block text-xs text-gray-400 mb-0.5">Accessible name</label>${inp('a11y.label', ax.label, `id="f-label" placeholder="${esc(c.headline)}"`)}
          <p class="text-xs text-gray-400 mt-1">Empty uses the headline.</p></div>
        <div>${lbl('Role')}${seg('a11y.role', Object.keys(ROLES), ax.role)}<p class="text-xs text-gray-400 mt-1">${esc(ROLES[ax.role].note)}</p>
          <code id="a11y-announce" class="block mt-1.5 text-gray-500 bg-gray-50 border border-gray-100 rounded px-2 py-1.5 break-all" style="font-size: 11px;"></code></div>
        <div class="border-t border-gray-100 pt-3 space-y-2.5">${lbl('Keyboard')}
          ${sw('a11y.esc', 'Esc closes it', ax.esc)}
          ${sw('a11y.focusIn', 'Focus moves in when it opens', ax.focusIn, 'Shows a focus ring on the first button.')}
          ${sw('a11y.returnFocus', 'Focus returns to the target on close', ax.returnFocus)}</div>
        <div class="border-t border-gray-100 pt-3 space-y-2.5">${lbl('Display')}
          ${sw('a11y.large', 'Larger text (+2 px)', ax.large)}
          ${sw('a11y.bigTargets', 'Large touch targets (44 px)', ax.bigTargets)}
          ${sw('a11y.reduceMotion', 'Reduce motion', ax.reduceMotion, 'No pulsing highlight.')}</div>`)}`;
    icons();
    renderChecks();
  }

  function renderVariants() {
    const root = $('#rp-variants'); if (!root) return;
    const full = cur.vars.length >= MAX_VARIANTS;
    root.innerHTML = `
      <div><p class="text-xs text-gray-800" style="font-weight: 600;">Variants</p><p class="text-xs text-gray-400 mt-0.5 leading-snug">Add variant makes a new copy of P0, the original suggestion. Edit the copy in Configuration.</p></div>
      <div class="space-y-2">${cur.vars.map((v, i) => `
        <div class="relative"><button type="button" data-vi="${i}" ${i === cur.vi ? 'aria-current="true"' : ''} class="w-full text-left p-2.5 rounded border transition-colors ${i === cur.vi ? 'border-blue-300 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}">
          <span class="flex items-center gap-2"><span class="text-xs ${i === cur.vi ? 'text-blue-700' : 'text-gray-700'}" style="font-weight: 600;">${esc(v.name)}</span><span class="text-xs text-gray-400">${i === 0 ? 'Original' : 'Copy of P0'}</span>${i === cur.vi ? '<span class="ml-auto text-xs text-blue-600">Editing</span>' : ''}</span>
          <span class="block text-xs text-gray-500 mt-1 truncate">“${esc(v.content.headline)}”</span></button>
          ${i > 0 ? `<button type="button" data-vdel="${i}" aria-label="Delete ${esc(v.name)}" class="absolute p-1 rounded text-gray-300 hover:text-red-600 hover:bg-red-50" style="right: 6px; bottom: 5px;"><i data-icon="trash-2" s="13"></i></button>` : ''}</div>`).join('')}</div>
      <button type="button" id="var-add" ${full ? 'disabled' : ''} class="w-full flex items-center justify-center gap-1.5 border border-dashed border-gray-300 rounded py-2 text-xs text-gray-600 hover:border-blue-300 hover:text-blue-600 disabled:opacity-40"><i data-icon="plus" s="12"></i> Add variant</button>
      ${full ? `<p class="text-xs text-gray-400">You can have up to ${MAX_VARIANTS} variants.</p>` : ''}`;
    icons();
  }

  function syncOffsets() {
    const v = V();
    $$('#rp-config [data-in="place.dx"]').forEach(i => i.value = v.place.dx);
    $$('#rp-config [data-in="place.dy"]').forEach(i => i.value = v.place.dy);
  }

  /* ---------- Changing things ---------- */
  function commit(path) {
    vsave();
    if (/^(content|style|place|a11y)\./.test(path)) renderOverlay(); else layout();
    if (path.startsWith('content.')) renderVariants();
    if (path === 'a11y.role') { const n = $('#rp-config [data-opt="a11y.role"]'); const note = n && n.closest('div').parentElement.querySelector('p'); if (note) note.textContent = ROLES[V().a11y.role].note; }
  }

  function wireRight() {
    const root = $('#rp-config');
    root.addEventListener('click', e => {
      const sec = e.target.closest('[data-rsec]');
      if (sec) {
        const id = sec.dataset.rsec, on = !cur.openRight.has(id);
        on ? cur.openRight.add(id) : cur.openRight.delete(id);
        sec.setAttribute('aria-expanded', on);
        $('#rs-' + id).classList.toggle('hidden', !on);
        sec.querySelector('svg:last-child, i:last-child')?.classList.toggle('rotate-90', on);
        return;
      }
      const o = e.target.closest('[data-opt]');
      if (o) {
        const path = o.dataset.opt, val = o.dataset.v;
        setPath(V(), path, val);
        renderRight(); // refresh selected looks
        commit(path);
        $(`#rp-config [data-opt="${path}"][data-v="${CSS.escape(val)}"]`)?.focus();
        return;
      }
      const s = e.target.closest('[data-sw]');
      if (s) {
        const path = s.dataset.sw, on = !getPath(V(), path);
        setPath(V(), path, on);
        s.setAttribute('aria-checked', on);
        s.classList.toggle('bg-blue-600', on); s.classList.toggle('bg-gray-300', !on);
        const k = s.firstElementChild; k.classList.toggle('translate-x-4', on); k.classList.toggle('translate-x-0.5', !on);
        commit(path); return;
      }
      const alt = e.target.closest('[data-alt]');
      if (alt) {
        const x = (cur.cm.variants || []).filter(q => q && q.headline)[+alt.dataset.alt];
        if (!x) return;
        Object.assign(V().content, { headline: x.headline || '', body: x.body || V().content.body, cta: x.cta || V().content.cta });
        renderRight(); commit('content.headline');
      }
    });
    root.addEventListener('input', e => {
      const k = e.target.dataset.in; if (!k) return;
      let val = e.target.value;
      if (e.target.dataset.num !== undefined) { val = parseInt(val, 10); if (!Number.isFinite(val)) val = 0; val = clamp(val, -400, 400); }
      setPath(V(), k, val);
      commit(k);
    });
  }

  function wireVariants() {
    $('#rp-variants').addEventListener('click', async e => {
      const pick = e.target.closest('[data-vi]');
      if (pick) { cur.vi = +pick.dataset.vi; vsave(); renderRight(); renderVariants(); renderOverlay(); return; }
      const del = e.target.closest('[data-vdel]');
      if (del) {
        const i = +del.dataset.vdel, name = cur.vars[i].name;
        const ok = await confirmBox({ title: `Delete ${name}?`, body: 'Its changes are removed. P0 and the other variants stay as they are.', yes: 'Delete', danger: true });
        if (!ok) return;
        cur.vars.splice(i, 1); cur.vi = Math.min(cur.vi >= i ? cur.vi - 1 : cur.vi, cur.vars.length - 1);
        vsave(); renderRight(); renderVariants(); renderOverlay(); return;
      }
      if (e.target.closest('#var-add')) {
        if (cur.vars.length >= MAX_VARIANTS) return;
        const n = cur.vars.reduce((m, v) => Math.max(m, parseInt(String(v.name).slice(1), 10) || 0), 0) + 1;
        const nv = clone(cur.vars[0]); nv.name = 'P' + n;   // every new variant starts from P0
        cur.vars.push(nv); cur.vi = cur.vars.length - 1;
        vsave(); renderRight(); renderVariants(); renderOverlay();
        $('[data-tab="studio:config"]')?.click();
      }
    });
  }

  /* ---------- Opening a suggestion ---------- */
  function open(site, id) {
    const a = site && analysisFor(site); if (!a) return;
    const cm = a.interventions.find(c => c.id === id) || a.interventions[0];
    const key = a.site + '|' + cm.id, saved = vload(key), base = baseVariant(a, cm);
    const vars = saved && saved.vars && saved.vars.length ? saved.vars.map(v => merge(clone(base), v)) : [base];
    cur = { a, cm, key, vars, vi: saved ? clamp(saved.vi || 0, 0, vars.length - 1) : 0, dev: getDevice(), mode: 'after', scale: 1, A: null, card: null, base: null, openRight: new Set(['content']), openLeft: leftState() };
    renderToolbar(); renderLeft(); renderRight(); renderVariants(); renderStage();
  }
  // Left sections: remember what the user opened for this session
  function leftState() {
    const m = new Map();
    return { has: t => m.get(t), toggle: (t, d) => m.set(t, !(m.has(t) ? m.get(t) : d)), set: (t, v) => m.set(t, v) };
  }

  /* ---------- Events ---------- */
  function wire() {
    $('#dev-seg').addEventListener('click', e => {
      const b = e.target.closest('[data-dev]'); if (!b || !cur) return;
      cur.dev = b.dataset.dev; try { localStorage.setItem('kae.studio-device', cur.dev); } catch (x) { /* ignore */ }
      renderToolbar(); renderStage();
      $(`#dev-seg [data-dev="${cur.dev}"]`)?.focus();
    });
    $('#mode-seg').addEventListener('click', e => {
      const b = e.target.closest('[data-mode]'); if (!b || !cur) return;
      cur.mode = b.dataset.mode; renderToolbar(); renderStage();
      $(`#mode-seg [data-mode="${cur.mode}"]`)?.focus();
    });
    // Arrow keys move between options of a radio group (WAI-ARIA radiogroup pattern)
    $('#studio-root').addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      const g = e.target.closest('[role=radiogroup]'); if (!g || e.target.getAttribute('role') !== 'radio') return;
      const items = [...g.querySelectorAll('[role=radio]')], i = items.indexOf(e.target);
      const n = items[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length];
      n.focus(); n.click(); e.preventDefault();
    });
    $('#ds-body').addEventListener('click', e => {
      const b = e.target.closest('[data-lsec]'); if (!b) return;
      const t = b.dataset.lsec, body = $('#' + b.getAttribute('aria-controls')), on = body.classList.toggle('hidden') === false;
      cur.openLeft.set(t, on); b.setAttribute('aria-expanded', on);
      b.querySelector('svg:last-child, i:last-child')?.classList.toggle('rotate-90', on);
    });
    wireRight(); wireVariants();
    const jump = d => e => {
      if (!cur) return; e.stopImmediatePropagation();
      const list = studioList(cur.a, cur.cm), i = list.indexOf(cur.cm) + d;
      if (list[i]) location.hash = openLink(cur.a.site, list[i].id);
    };
    $('#prev').addEventListener('click', jump(-1), true);
    $('#next').addEventListener('click', jump(1), true);
    // Keep the preview fitted when the window or panels change size
    let lastW = 0;
    new ResizeObserver(() => {
      const w = $('#stage').clientWidth;
      if (!cur || !w || Math.abs(w - lastW) < 2) return;
      lastW = w; if ($('#frame')) renderStage();
    }).observe($('#stage'));
    // Esc inside the studio: nothing global to close, but keep it from leaking
  }

  /* ---------- Figma + Workspace hand-off ---------- */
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
  const toDataUrl = url => fetch(url, { cache: 'reload' }).then(r => (r.ok ? r.blob() : Promise.reject())).then(b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); }));
  const imgSize = src => new Promise(ok => { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => ok(null); i.src = src; });

  async function figmaSVG() {
    const { a, cm } = cur, v = V(), th = theme(v), c = v.content, ax = v.a11y;
    const W = 375, H = 812, D = { w: W, h: H }, tip = ax.role === 'Tooltip';
    const family = String(th.font).replace(/"/g, "'"), radius = RADII[v.style.radius], fs = ax.large ? 2 : 0, btn = ax.bigTargets ? 44 : 32;
    const t = (cm.after && cm.after.target) || null;
    let image = '';
    if (cm.after && cm.after.shot) {
      try {
        const data = await toDataUrl(cm.after.shot), sz = await imgSize(data);
        if (sz) image = `<image id="Screenshot" x="0" y="${-(cur.sy || 0)}" width="${W}" height="${Math.round(W * sz.h / sz.w)}" xlink:href="${data}"/>`;
      } catch (e) { /* only the coach mark is exported */ }
    }
    const cw = 300, padX = 16, innerW = cw - 2 * padX - (tip ? 0 : 24);
    const hl = wrapText(c.headline, `600 ${15 + fs}px ${family}`, innerW), bl = wrapText(c.body, `400 ${13 + fs}px ${family}`, cw - 2 * padX);
    const hH = hl.length * (19.5 + fs), bH = bl.length * (18.2 + fs);
    const hasBtn = !tip && (c.cta || c.secondary), btnY = 14 + hH + 4 + bH + 12;
    const boxH = Math.round(hasBtn ? btnY + btn + 14 : 14 + hH + 4 + bH + 14);
    const A = t ? { x: t.x, y: t.y - (cur.sy || 0), w: t.w, h: t.h } : { x: 16, y: 300, w: 200, h: 40 };
    const P = place(D, A, { w: cw, h: boxH }, v.place.pos, v.place.arrow ? 14 : 10);
    const mx = clamp(P.x + v.place.dx, 8, W - cw - 8), my = clamp(P.y + v.place.dy, 8, H - boxH - 8);
    const side = (P.side === 'center' && !v.place.dx && !v.place.dy) ? 'center' : my >= A.y + A.h - 2 ? 'bottom' : my + boxH <= A.y + 2 ? 'top' : mx >= A.x + A.w - 2 ? 'right' : mx + cw <= A.x + 2 ? 'left' : 'center';
    const ax0 = clamp(A.x + A.w / 2 - mx, 18, cw - 18), ay0 = clamp(A.y + A.h / 2 - my, 18, boxH - 18);
    let arrow = '';
    if (v.place.arrow) {
      if (side === 'bottom') arrow = `<polygon id="Arrow" points="${ax0 - 7},0 ${ax0},-8 ${ax0 + 7},0" fill="${xml(th.bg)}" stroke="${th.bd}"/>`;
      else if (side === 'top') arrow = `<polygon id="Arrow" points="${ax0 - 7},${boxH} ${ax0},${boxH + 8} ${ax0 + 7},${boxH}" fill="${xml(th.bg)}" stroke="${th.bd}"/>`;
      else if (side === 'right') arrow = `<polygon id="Arrow" points="0,${ay0 - 7} -8,${ay0} 0,${ay0 + 7}" fill="${xml(th.bg)}" stroke="${th.bd}"/>`;
      else if (side === 'left') arrow = `<polygon id="Arrow" points="${cw},${ay0 - 7} ${cw + 8},${ay0} ${cw},${ay0 + 7}" fill="${xml(th.bg)}" stroke="${th.bd}"/>`;
    }
    const tspans = (lines, x, y, lh) => lines.map((l, i) => `<tspan x="${x}" y="${y + i * lh}">${xml(l)}</tspan>`).join('');
    const ctaW = Math.max(64, Math.round(String(c.cta || '').length * 7.4 + 32));
    const name = `${cm.id}_${v.name}_${String(cm.name).replace(/[^A-Za-z0-9]+/g, '_').slice(0, 36)}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><filter id="shadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000" flood-opacity="0.16"/></filter><clipPath id="screen"><rect width="${W}" height="${H}" rx="28"/></clipPath></defs>
<g id="Phone_375x812" clip-path="url(#screen)"><rect id="Background" width="${W}" height="${H}" fill="#ffffff"/>${image}
<g id="${xml(name)}" transform="translate(${Math.round(mx)} ${Math.round(my)})" font-family="${xml(family)}">
<rect id="Card" width="${cw}" height="${boxH}" rx="${radius}" fill="${xml(th.bg)}" stroke="${th.bd}" filter="url(#shadow)"/>${arrow}
<text id="Headline" font-size="${15 + fs}" font-weight="600" fill="${xml(th.text)}">${tspans(hl, padX, 14 + 14, 19.5 + fs)}</text>
${tip ? '' : `<path id="Close" d="M${cw - 26} 18 l8 8 M${cw - 18} 18 l-8 8" stroke="${xml(th.muted)}" stroke-width="1.6" stroke-linecap="round" fill="none"/>`}
<text id="Body" font-size="${13 + fs}" fill="${xml(th.muted)}">${tspans(bl, padX, 14 + hH + 4 + 13, 18.2 + fs)}</text>
${hasBtn && c.cta ? `<rect id="Button" x="${padX}" y="${btnY}" width="${ctaW}" height="${btn}" rx="${radius}" fill="${xml(th.accent)}"/><text id="Button_label" x="${padX + ctaW / 2}" y="${btnY + btn / 2 + 5}" font-size="${13 + fs}" font-weight="500" fill="${th.onAccent}" text-anchor="middle">${xml(c.cta)}</text>` : ''}
${hasBtn && c.secondary ? `<text id="Secondary" x="${padX + (c.cta ? ctaW + 14 : 0)}" y="${btnY + btn / 2 + 5}" font-size="${13 + fs}" font-weight="500" fill="${xml(th.accent)}">${xml(c.secondary)}</text>` : ''}
</g></g></svg>`;
    return { svg, name, hadShot: !!(cm.after && cm.after.shot), hasImage: !!image };
  }

  const saveWs = $('#cm-save-ws');
  if (saveWs) saveWs.addEventListener('click', async () => {
    if (!cur || !window.kdWorkspaceSave) return;
    const { a, cm } = cur, v = V(); let svg = '';
    try { svg = (await figmaSVG()).svg; } catch (e) { /* saved without the Figma design */ }
    window.kdWorkspaceSave({ site: a.site, cmId: cm.id, name: cur.vi ? `${cm.name} (${v.name})` : cm.name, severity: cm.severity, type: cm.type, page: cm.page, content: { ...v.content }, svg });
    location.hash = '#/workspace';
  });
  const figmaBtn = $('#cm-figma');
  if (figmaBtn) figmaBtn.addEventListener('click', async () => {
    if (!cur) return;
    let note = $('#figma-note');
    if (!note) { note = document.createElement('p'); note.id = 'figma-note'; note.className = 'text-xs text-gray-500 mt-2'; note.setAttribute('aria-live', 'polite'); figmaBtn.closest('div').insertAdjacentElement('afterend', note); }
    note.textContent = 'Preparing the design…';
    try {
      const r = await figmaSVG();
      let copied = false;
      try { await navigator.clipboard.writeText(r.svg); copied = true; } catch (e) { /* falls back to a file below */ }
      if (!copied) { const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' })); link.download = `${r.name}.svg`; link.click(); }
      note.textContent = (copied ? 'Copied. Open Figma and press Cmd+V (Ctrl+V on Windows) to paste it as editable layers.' : 'Downloaded as an SVG file. Drag it into Figma to open it as editable layers.')
        + (r.hadShot && !r.hasImage ? ' The screenshot could not be included, so only the coach mark is in the design.' : '') + (!r.hadShot ? ' This suggestion has no screenshot, so only the coach mark is in the design.' : '');
      window.kdLastFigmaSVG = r.svg;
    } catch (e) { note.textContent = 'Could not prepare the design. Try again.'; }
  });

  /* ---------- Start ---------- */
  wire();
  window.kdStudio = { open, state: () => cur };
  if (window.kdPendingOpen) { const p = window.kdPendingOpen; window.kdPendingOpen = null; open(p[0], p[1]); }
})();
