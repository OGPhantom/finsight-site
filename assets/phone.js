/* FinSight phone kit: the app's screens rebuilt in HTML at their real 390 × 844 pt, scaled to their box, in
   look C «Поле» («Нічне поле» in dark). Built from Design/PrototypeC (look C block of base.css, plan.css,
   analytics.css, reports.css, ui-core.js) and checked against the App Store screenshots of the demo month.
   No dependencies; works from file://. Needs assets/phone.css; assets/site.css brings the fonts.

   MARKUP CONTRACT
   ───────────────
   One element per phone; data-phone names its screen (expenses | plan | report | analytics):

     <figure class="fs-phone" data-phone="plan"></figure>

     data-phone-src="#fs-phone-en"  the JSON block to read; default: the first script[data-fs-phone]
     data-phone-play="view"         play the scene the first time the phone is on screen (default)
                    "always"        …and again whenever it comes back after leaving the screen
                    "none"          never by itself: the page calls FinSightPhone.reset(el) / play(el)
                                    (the home pages do, from site.js's own motion system)

   The page sets the element's width (say width: min(100%, 340px)); its height follows (aspect 410 : 864) and
   the 390 × 844 screen inside the 10 pt bezel is scaled into it: --s from a ResizeObserver, stepped container
   queries when JS is off.

   The strings and figures come from one JSON block per language (the JS has no words of its own):

     <script type="application/json" id="fs-phone-en" data-fs-phone>{ "lang": "en", "locale": "en-US", … }</script>

   Its schema (full examples: drafts/home/phone-data/en.json, uk.json; {0} {1} are placeholders):
     lang, locale ("uk-UA"), currency ("UAH"), time (status bar), brand, tabs[4], planSwitch[2],
     cats { key: name }, sources { cash: "готівка" }
     expenses  { alt, month, total, now (time of a «+» row), days [{ title, rows [{ m, cat, src | fx + fxCur, a, t }] }],
                 add [{ m, cat, src, a }] (what the «+» adds, in turn) }
     plan      { alt, month, plan, spent, ofTotal, title, count, spentOf, leftWord, overWord,
                 limits [{ cat, limit, spent }], free { title, count, spent, word } }
     report    { alt, ctx, total, perDay, perDayText, title, by, largest { label, cat, amount },
                 biggest { label, cat, amount, cap }, subs { label, cat, amount, cap }, comment }
     analytics { alt, month, total, diff, vs, title, count, rest, more, top, cats [{ cat, a, d?, sub? }] }
   Day totals, «left», shares and the «rest» are counted here from those figures, so they always agree.
   Money is formatted by Intl.NumberFormat(locale) in the block's currency (narrow symbol): «₴17,461.95»,
   «17 461,95 ₴»; a signed whole amount takes a real minus sign («−₴2,282»), as the app writes it.

   No JS: put the finished frame in the HTML. FinSightPhone.figure(screen, data) returns the whole <figure>
   (`node drafts/phone/prerender.mjs <data.json> <screen>` prints it), and mount() takes it over later.
   Without that markup an empty figure stays empty when JS is off.

   Accessibility: the figure is one image to assistive tech; its <figcaption class="fs-alt"> (visually
   hidden) is the data's "alt" for that screen, stating the figures. The device is aria-hidden and its
   controls (the «+», the chart) are pointer-only: nothing inside it takes focus.

   Motion: every timer runs on one clock per phone (requestAnimationFrame), paused while the phone is off
   screen (IntersectionObserver). Under prefers-reduced-motion (listened to live) a scene shows its finished
   frame, and an explicit play() is a 0.2 s crossfade from the first frame to the last.

   API (window.FinSightPhone):
     mount(el, { screen, data })  mounts el (auto-mounted on DOMContentLoaded for every [data-phone])
     play(el)    runs the scene from its first frame
     reset(el)   stops it on its first frame, ready to play
     finish(el)  stops it on its finished frame
     render(screen, data) → the device's inner HTML;  figure(screen, data, attrs) → the whole <figure> */

(function (root) {
  'use strict';

  /* ───────── line glyphs on a 20 × 20 grid, stroked in currentColor (the prototype's GLYPHS, lib.py) ───────── */
  const G = {
    fork: '<path d="M6 3v6a2 2 0 0 0 4 0V3M8 3v14M15 3c-1.7 0-3 2-3 5s1.3 4 3 4v5"/>',
    cart: '<path d="M3 4h2l2 9h9l2-6H6.2"/><circle cx="8.5" cy="16.5" r="1.3"/><circle cx="15" cy="16.5" r="1.3"/>',
    bag: '<path d="M4.5 7h11l-.8 10h-9.4zM7.5 7V6a2.5 2.5 0 0 1 5 0v1"/>',
    cup: '<path d="M4 7h10v4a5 5 0 0 1-10 0zM14 8.5h1.5a2 2 0 0 1 0 4H14M6 3.5c0 1 1 1 1 2M9.5 3.5c0 1 1 1 1 2"/>',
    /* the prototype's plane, turned to fly right as the app's does */
    plane: '<path transform="rotate(90 10 10)" d="M10 3.5c.8 0 1.2.8 1.2 1.6V8l5.3 3v1.6l-5.3-1.5v3.6l1.8 1.3v1.3L10 16.6l-3 .7V16l1.8-1.3v-3.6L3.5 12.6V11l5.3-3V5.1c0-.8.4-1.6 1.2-1.6z"/>',
    bolt: '<path d="M11 2.5 4.5 11H10l-1 6.5L15.5 9H10z"/>',
    home: '<path d="M3.5 9.5 10 4l6.5 5.5M5.5 8v8.5h9V8"/>',
    run: '<circle cx="12" cy="4" r="1.6"/><path d="M8 17l2.5-4.5L13 14v3.5M6 9.5 9 7l3 1.5 2 3h2.5M10.5 12.5 9 7"/>',
    paw: '<circle cx="6" cy="8" r="1.5"/><circle cx="9" cy="5" r="1.5"/><circle cx="12.5" cy="5.5" r="1.5"/><circle cx="15" cy="8.5" r="1.5"/><path d="M10.5 9.5c2 0 4 2.8 4 4.6 0 1.4-1 2.2-2.2 2.2-.9 0-1.3-.4-2.3-.4s-1.4.4-2.3.4C6.5 16.3 6 15.3 6 14.1c0-1.8 2.5-4.6 4.5-4.6z"/>',
    car: '<path d="M4 13.5V10l1.6-4.2A1.5 1.5 0 0 1 7 4.8h6a1.5 1.5 0 0 1 1.4 1L16 10v3.5M4 13.5h12M4 10h12M5 13.5v2M15 13.5v2"/><circle cx="6.8" cy="12" r=".7" fill="currentColor"/><circle cx="13.2" cy="12" r=".7" fill="currentColor"/>',
    film: '<rect x="3.5" y="4" width="13" height="12" rx="2"/><path d="M7 4v12M13 4v12M3.5 8H7M3.5 12H7M13 8h3.5M13 12h3.5"/>',
    heart: '<path d="M10 16s-6-3.6-6-8a3.3 3.3 0 0 1 6-1.9A3.3 3.3 0 0 1 16 8c0 4.4-6 8-6 8z"/>',
    repeat: '<path d="M4 9V8a2.5 2.5 0 0 1 2.5-2.5H15L12.5 3M16 11v1a2.5 2.5 0 0 1-2.5 2.5H5l2.5 2.5"/>',
    dots: '<circle cx="5" cy="10" r="1.3" fill="currentColor"/><circle cx="10" cy="10" r="1.3" fill="currentColor"/><circle cx="15" cy="10" r="1.3" fill="currentColor"/>',
    filter: '<path d="M3.5 6h13M6 10h8M8.5 14h3"/>',
    sliders: '<path d="M3.5 6.5h7M15 6.5h1.5M3.5 13.5h1.5M9.5 13.5h7"/><circle cx="12.8" cy="6.5" r="2"/><circle cx="7.2" cy="13.5" r="2"/>',
    cal: '<rect x="3" y="4.5" width="14" height="12.5" rx="2.5"/><path d="M3 8.5h14M7 2.8v3.4M13 2.8v3.4"/>',
    left: '<path d="M12 4.5 6.5 10l5.5 5.5"/>',
    right: '<path d="M8 4.5 13.5 10 8 15.5"/>',
    back: '<path d="M12.5 4 6.5 10l6 6"/>',
    share: '<path d="M10 2.8v10M6.4 6.2 10 2.8l3.6 3.4M5.5 9H4.6v8.2h10.8V9h-.9"/>',
    spark: '<path d="M10 2.5c.6 3.8 2 5.5 6 6.2-4 .7-5.4 2.4-6 6.3-.6-3.9-2-5.6-6-6.3 4-.7 5.4-2.4 6-6.2z" fill="currentColor" stroke="none"/>',
    grid: '<rect x="3.5" y="3.5" width="5" height="5" rx="1"/><rect x="11.5" y="3.5" width="5" height="5" rx="1"/><rect x="3.5" y="11.5" width="5" height="5" rx="1"/><rect x="11.5" y="11.5" width="5" height="5" rx="1"/>',
    list: '<path d="M7.5 5.5h9M7.5 10h9M7.5 14.5h9"/><circle cx="4" cy="5.5" r=".9" fill="currentColor"/><circle cx="4" cy="10" r=".9" fill="currentColor"/><circle cx="4" cy="14.5" r=".9" fill="currentColor"/>',
    target: '<circle cx="10" cy="10" r="6.5"/><circle cx="10" cy="10" r="3.2"/><circle cx="10" cy="10" r=".7" fill="currentColor"/>',
    doc: '<rect x="4.5" y="2.5" width="11" height="15" rx="2.5"/><path d="M7.5 7h5M7.5 10h5M7.5 13h3"/>',
    gear: '<circle cx="10" cy="10" r="2.6"/><path d="M10 2.5v2.2M10 15.3v2.2M17.5 10h-2.2M4.7 10H2.5M15.3 4.7l-1.6 1.6M6.3 13.7l-1.6 1.6M15.3 15.3l-1.6-1.6M6.3 6.3 4.7 4.7"/>',
    mag: '<circle cx="9" cy="9" r="5.5"/><path d="m13 13 4 4"/>',
    plus: '<path d="M10 4v12M4 10h12"/>',
  };
  const glyph = (name, size, sw) =>
    `<svg class="fs-g" width="${size || 20}" height="${size || 20}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="${sw || 1.6}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${G[name] || ''}</svg>`;

  /* the status bar's own drawings (not SF Symbols): signal, Wi-Fi, a full battery */
  const STATUS = '<svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true" focusable="false"><rect x="0" y="7.6" width="3.2" height="4.4" rx="1"/><rect x="4.8" y="5.2" width="3.2" height="6.8" rx="1"/><rect x="9.6" y="2.6" width="3.2" height="9.4" rx="1"/><rect x="14.4" y="0" width="3.2" height="12" rx="1"/></svg>'
    + '<svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true" focusable="false"><path d="M8 2.6c2.4 0 4.6.9 6.3 2.5l1.3-1.4A10.9 10.9 0 0 0 8 .6 10.9 10.9 0 0 0 .4 3.7l1.3 1.4A9 9 0 0 1 8 2.6z"/><path d="M8 6c1.5 0 2.9.6 3.9 1.5l1.3-1.4A7.6 7.6 0 0 0 8 4a7.6 7.6 0 0 0-5.2 2.1l1.3 1.4C5.1 6.6 6.5 6 8 6z"/><path d="M8 9.3c.7 0 1.3.3 1.8.7L8 11.9 6.2 10c.5-.4 1.1-.7 1.8-.7z"/></svg>'
    + '<svg width="27" height="13" viewBox="0 0 27 13" aria-hidden="true" focusable="false"><rect x=".6" y=".6" width="22.8" height="11.8" rx="3.6" fill="none" stroke="currentColor" stroke-opacity=".4" stroke-width="1.1"/><rect x="2.4" y="2.4" width="19.2" height="8.2" rx="2.1"/><path d="M25 4.4v4.2a2.2 2.2 0 0 0 0-4.2z" fill-opacity=".45"/></svg>';

  /* ───────── categories: the app's line glyph and colour (Category.defaultColorHex) ───────── */
  const CATS = {
    groceries: ['cart', '#4E8F4B'], dining: ['fork', '#C46A35'], coffee: ['cup', '#8A5A44'], transport: ['car', '#4B6FA8'],
    shopping: ['bag', '#8756B1'], entertainment: ['film', '#B55A8C'], utilities: ['bolt', '#C4A23A'], health: ['heart', '#C45B5B'],
    fitness: ['run', '#2F9D7E'], home: ['home', '#5B68C5'], pets: ['paw', '#C78742'], travel: ['plane', '#3C8E93'],
    subscriptions: ['repeat', '#5962C8'], other: ['dots', '#7B7F87'],
  };
  /* CategoryShade (FieldPalette.swift): in dark the circle is the colour at 18 % over the sheet #0E0F17, and the
     glyph (also a dot or a chart segment) the colour lifted towards white until it reaches 4.6 : 1 on that circle */
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const hex = c => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  const mix = (top, share, base) => top.map((t, i) => Math.round((t * share + base[i] * (1 - share)) * 255) / 255);
  const lum = c => { const f = x => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const SHADES = {};
  function catVars(k) {
    if (SHADES[k]) return SHADES[k];
    const base = rgb((CATS[k] || CATS.other)[1]), circle = mix(base, 0.18, rgb('#0E0F17'));
    let lifted = [1, 1, 1];
    for (let step = 0; step <= 100; step++) { const g = mix([1, 1, 1], step / 100, base); if (contrast(g, circle) >= 4.6) { lifted = g; break; } }
    const b8 = base.map(v => Math.round(v * 255));
    return (SHADES[k] = `--c:${hex(base)};--ct:rgba(${b8.join(',')},.12);--cg:${hex(lifted)};--cb:${hex(circle)}`);
  }
  const catGlyph = k => (CATS[k] || CATS.other)[0];

  /* ───────── words and numbers: every string from the data, every number through Intl ───────── */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /* "{0} of {1}": the text is escaped, the values are HTML */
  const tpl = (s, ...vals) => esc(s).replace(/\{(\d)\}/g, (_, i) => (vals[+i] == null ? '' : vals[+i]));
  const sum = list => Math.round(list.reduce((a, r) => a + r.a, 0) * 100) / 100;
  /* a currency format with the narrow sign («₴», not «UAH»); an engine without narrowSymbol (Safari before 14.1)
     gets the plain symbol format with its currency part swapped for the sign, so nothing throws */
  const NARROW = { UAH: '₴', EUR: '€', USD: '$', GBP: '£' };
  function currencyFormat(locale, cur, digits) {
    const o = { style: 'currency', currency: cur, minimumFractionDigits: digits, maximumFractionDigits: digits };
    try { return new Intl.NumberFormat(locale, Object.assign({ currencyDisplay: 'narrowSymbol' }, o)); } catch (e) { /* below */ }
    const nf = new Intl.NumberFormat(locale, o);
    const sign = NARROW[cur];
    if (!sign || !nf.formatToParts) return nf;
    /* «UAH 1,234.50» → «₴1,234.50»: a letter code before the number loses the space after it, as the narrow sign does */
    return { format: v => nf.formatToParts(v).map((p, i, all) => (p.type === 'currency' ? sign
      : p.type === 'literal' && /^\s+$/.test(p.value) && i && all[i - 1].type === 'currency' && /^[A-Z]{3}$/.test(all[i - 1].value) ? '' : p.value)).join('') };
  }
  function formatter(d) {
    const nfs = {};
    const nf = (digits, cur) => {
      const key = digits + (cur || '');
      return nfs[key] || (nfs[key] = currencyFormat(d.locale, cur || d.currency || 'UAH', digits));
    };
    const pf = new Intl.NumberFormat(d.locale, { style: 'percent', maximumFractionDigits: 0 });
    const f = {
      money: (v, digits = 2, cur) => nf(digits, cur).format(v),
      /* «+11 752 ₴», «−678 ₴»: whole units and a real minus sign (AnalyticsCopy.signedWhole) */
      signed: v => (v > 0 ? '+' : '−') + nf(0).format(Math.abs(v)),
      pct: v => pf.format(v),
      /* a figure that a scene counts: data-k says how it is written, data-v is its finished value */
      num: (k, v) => (k === 'm0' ? f.money(v, 0) : k === 'p' ? f.pct(v) : f.money(v, 2)),
    };
    return f;
  }
  const num = (f, k, v, cls) => `<span class="fs-num${cls ? ' ' + cls : ''}" data-k="${k}" data-v="${v}">${esc(f.num(k, v))}</span>`;

  /* ───────── look C pieces (ui-core.js c* builders) ───────── */
  const gb = (name, o = {}) => `<span class="fs-gb${o.small ? ' sm' : ''}${o.off ? ' off' : ''}">${glyph(name, o.small ? 16 : 20, o.small ? 2 : 1.6)}</span>`;
  const stepper = () => gb('left', { small: true }) + gb('right', { small: true, off: true });
  function field(o) {
    const top = `<div class="fs-top">${o.back ? gb('back', { sw: 2 }) : '<span class="fs-wm">' + esc(o.brand) + '</span>'}<span class="fs-btns">${o.button ? gb(o.button) : ''}</span></div>`;
    const ctx = `<div class="fs-ctxrow${o.stepper ? ' st' : ''}"><span class="fs-ctx">${esc(o.ctx)}</span>${o.stepper ? '<span class="fs-btns">' + stepper() + '</span>' : ''}</div>`;
    const lbl = o.label ? `<span class="fs-sumlbl">${o.label}</span>` : '';
    const sup = o.sup != null ? `<div class="fs-sup">${o.sup}</div>` : '';
    return `<div class="fs-field${o.edge ? ' edge' : ''}">${top}<div class="fs-fbox${o.tall ? ' tall' : ''}">${ctx}<div class="fs-sum">${o.sum}${lbl}</div>${sup}</div></div>`;
  }
  const sheet = (inner, edge) => `<div class="fs-sheet${edge ? ' edge' : ''}">${inner}</div>`;
  const sec = (title, value, day) => `<div class="fs-sec${day ? ' day' : ''}"><span class="fs-st">${title}</span>${value ? `<span class="fs-sv">${value}</span>` : ''}</div>`;
  const switcher = (d, on) => `<div class="fs-switch" data-on="${on}"><i class="fs-knob"></i>${d.planSwitch.map((x, i) => `<span class="fs-sw${i === on ? ' on' : ''}">${esc(x)}</span>`).join('')}</div>`;
  function txRow(d, f, r) {
    const cat = esc(d.cats[r.cat] || r.cat);
    const sub = r.fx ? `${cat} · ${esc(f.money(r.fx, 2, r.fxCur))}` : `${cat} · ${esc(d.sources[r.src] || r.src || '')}`;
    const amount = (r.fx ? '≈ ' : '') + f.money(r.a);
    return `<div class="fs-row" data-a="${r.a}"><span class="fs-circ" style="${catVars(r.cat)}">${glyph(catGlyph(r.cat), 22)}</span>`
      + `<span class="fs-mid"><span class="fs-m">${esc(r.m)}</span><span class="fs-s">${sub}</span></span>`
      + `<span class="fs-r"><span class="fs-a">${esc(amount)}</span><span class="fs-tm">${esc(r.t)}</span></span></div>`;
  }
  function tabbar(d, on) {
    const tabs = ['list', 'target', 'doc', 'gear'].map((g, i) => `<span class="fs-tab${i === on ? ' on' : ''}">${glyph(g, 26, 1.7)}<span>${esc(d.tabs[i])}</span></span>`).join('');
    return `<div class="fs-tabbar">${tabs}</div><span class="fs-searchtab">${glyph('mag', 24, 1.9)}</span>`;
  }

  /* ───────── the four screens, each in its finished state ───────── */
  const SCREENS = {
    /* Витрати (tx01; App Store 02): the month and its sum on the field, the days on the sheet, the floating «+».
       o.added: how many of e.add the visitor has added with the «+» (they sit at the top of today) */
    expenses(d, f, o) {
      const e = d.expenses, added = (o && o.added) || 0;
      const extra = e.add.slice(0, added).map(r => Object.assign({}, r, { t: e.now })).reverse();
      const days = e.days.map((day, i) => (i === 0 ? Object.assign({}, day, { rows: extra.concat(day.rows) }) : day));
      const total = Math.round((e.total + sum(extra)) * 100) / 100;
      const list = days.map((day, i) => `<div class="fs-day" data-day="${i}">${sec(esc(day.title), num(f, 'm2', sum(day.rows)), true)}${day.rows.map(r => txRow(d, f, r)).join('')}</div>`).join('');
      return {
        tab: 0,
        html: field({ brand: d.brand, button: 'filter', ctx: e.month, stepper: true, sum: num(f, 'm2', total) }) + sheet(list),
        extra: `<span class="fs-fab">${glyph('plus', 30, 2.2)}</span>`,
      };
    },
    /* План (pl01; App Store 01): what is left of the month's plan, the category limits, «Без ліміту» */
    plan(d, f) {
      const p = d.plan;
      const label = `<span>${esc(p.leftWord)}</span><span>${tpl(p.ofTotal, '<b>' + esc(f.money(p.plan, 0)) + '</b>')}</span>`;
      const lims = p.limits.map(x => {
        const over = x.spent > x.limit;
        return `<div class="fs-lim${over ? ' over' : ''}" data-spent="${x.spent}" data-limit="${x.limit}">`
          + `<div class="fs-l1"><span class="fs-ln"><i class="fs-dot" style="${catVars(x.cat)}"></i>${esc(d.cats[x.cat])}</span><span class="fs-la">${esc(f.money(Math.abs(x.limit - x.spent), 0))}</span></div>`
          + `<div class="fs-l2"><span class="fs-lsp">${tpl(p.spentOf, esc(f.money(x.spent, 0)), esc(f.money(x.limit, 0)))}</span><span class="fs-lw">${esc(over ? p.overWord : p.leftWord)}</span></div>`
          + `<div class="fs-trk"><i style="width:${(Math.min(1, x.spent / x.limit) * 100).toFixed(2)}%"></i><i class="amb"></i></div></div>`;
      }).join('');
      const free = p.free ? `<div class="fs-lim free"><div class="fs-l1"><span class="fs-ln"><i class="fs-dot"></i>${esc(p.free.title)}</span>${num(f, 'm0', p.free.spent, 'fs-la')}</div>`
        + `<div class="fs-l2"><span>${esc(p.free.count)}</span><span class="fs-lw">${esc(p.free.word)}</span></div></div>` : '';
      return {
        tab: 1,
        html: field({ brand: d.brand, button: 'sliders', ctx: p.month, stepper: true, edge: true, tall: true, sum: num(f, 'm0', p.plan - p.spent), label })
          + sheet(switcher(d, 0) + sec(esc(p.title), esc(p.count)) + lims + free, true),
      };
    },
    /* a closed month's report, take B (rp02; App Store 03): the field, «Висновки» as big figures, «Коментар ШІ» */
    report(d, f) {
      const r = d.report, share = r.largest.amount / r.total;
      const lab = (k, text) => `<div class="fs-lab"><span class="fs-circ sm" style="${catVars(k)}">${glyph(catGlyph(k), 18)}</span><span>${esc(text)}</span></div>`;
      const ins = inner => `<div class="fs-ins">${inner}</div>`;
      const facts = ins(lab(r.largest.cat, r.largest.label) + `<div class="fs-fig">${num(f, 'p', share)}<small>${esc(d.cats[r.largest.cat])} · ${esc(f.money(r.largest.amount))}</small></div>`
          + `<div class="fs-bar"><i style="${catVars(r.largest.cat)};width:${(share * 100).toFixed(2)}%"></i></div>`)
        + ins(lab(r.biggest.cat, r.biggest.label) + `<div class="fs-fig">${num(f, 'm2', r.biggest.amount)}</div><div class="fs-cap">${esc(r.biggest.cap)}</div>`)
        + ins(lab(r.subs.cat, r.subs.label) + `<div class="fs-fig">${num(f, 'm0', r.subs.amount)}</div><div class="fs-cap">${esc(r.subs.cap)}</div>`);
      const comment = `<div class="fs-ai">${sec(`<span class="fs-spark">${glyph('spark', 18)}</span>${esc(r.comment)}`)}</div>`;
      return {
        tab: 2,
        html: field({ back: true, button: 'share', ctx: r.ctx, sum: num(f, 'm2', r.total), sup: tpl(r.perDayText, esc(f.money(r.perDay, 0))) })
          + sheet(sec(esc(r.title), esc(r.by)) + facts + comment),
      };
    },
    /* Аналітика (an01; App Store 04): the total and the comparison; «Куди пішли гроші»: the line coloured by
       category, the largest and «решта» under it, the top categories and «Ще N категорій» */
    analytics(d, f) {
      const a = d.analytics, top = a.top || 6, total = sum(a.cats);
      const shown = a.cats.length > top + 1 ? a.cats.slice(0, top) : a.cats, rest = a.cats.slice(shown.length), restSum = sum(rest);
      const seg = shown.map((c, i) => `<i data-i="${i}" style="flex:${(c.a / total).toFixed(4)};${catVars(c.cat)}"></i>`).join('')
        + (restSum > 0 ? `<i class="rest" data-i="${shown.length}" style="flex:${(restSum / total).toFixed(4)}"></i>` : '');
      const legend = `<div class="fs-legend"><span class="fs-lg1">${esc(d.cats[shown[0].cat])} ${esc(f.pct(shown[0].a / total))}</span>${restSum > 0 ? `<span>${tpl(a.rest, esc(f.pct(restSum / total)))}</span>` : ''}</div>`;
      const rows = shown.map((c, i) => {
        const sub = c.d == null ? esc(c.sub) : tpl(c.sub, `<span class="fs-chg${c.d < 0 ? ' down' : ''}">${esc(f.signed(c.d))}</span>`);
        return `<div class="fs-row an" data-i="${i}"><span class="fs-adot" style="${catVars(c.cat)}"></span><span class="fs-mid"><span class="fs-m">${esc(d.cats[c.cat])}</span><span class="fs-s">${sub}</span></span>`
          + `<span class="fs-r"><span class="fs-a">${esc(f.money(c.a))}</span><span class="fs-tm">${esc(f.pct(c.a / total))}</span></span></div>`;
      }).join('') + (rest.length ? `<div class="fs-row an more" data-i="${shown.length}"><span class="fs-ic">${glyph('grid')}</span><span class="fs-mid"><span class="fs-m">${esc(a.more)}</span></span>`
        + `<span class="fs-r"><span class="fs-a">${esc(f.money(restSum))}</span><span class="fs-tm">${esc(f.pct(restSum / total))}</span></span></div>` : '');
      const sup = tpl(a.vs, '<b>' + esc(f.signed(a.diff)) + '</b>');
      return {
        tab: 1,
        html: field({ brand: d.brand, button: 'cal', ctx: a.month, stepper: true, edge: true, tall: true, sum: num(f, 'm2', a.total), sup })
          + sheet(switcher(d, 1) + sec(esc(a.title), esc(a.count)) + `<div class="fs-went"><div class="fs-stack">${seg}</div>${legend}</div><div class="fs-gap"></div>${rows}`, true),
      };
    },
  };

  /* the device's inner HTML: the screen, the bottom edge, the tab bar and the status bar */
  function render(screen, d, o) {
    const f = formatter(d), s = SCREENS[screen](d, f, o);
    return `<div class="fs-scr" data-screen="${screen}"><div class="fs-view">${s.html}</div><div class="fs-edge"></div>${s.extra || ''}${tabbar(d, s.tab)}`
      + `<div class="fs-status"><span class="fs-time">${esc(d.time)}</span><span class="fs-island"></span><span class="fs-sys">${STATUS}</span></div></div>`;
  }
  /* attrs: more attributes for the <figure>, already escaped (e.g. ' data-phone-src="#fs-phone-en"') */
  function figure(screen, d, attrs) {
    return `<figure class="fs-phone" data-phone="${screen}" lang="${esc(d.lang)}"${attrs || ''}><div class="fs-dev" aria-hidden="true">${render(screen, d)}</div>`
      + `<figcaption class="fs-alt">${esc(d[screen].alt)}</figcaption></figure>`;
  }

  const API = { render, figure, mount: () => null, play() {}, reset() {}, finish() {}, version: '1' };
  root.FinSightPhone = API;
  if (typeof document === 'undefined') return;   /* prerender (node): strings only */

  /* ═════════════════════════════ in the browser: mounting, the clock and the scenes ═════════════════════════════ */

  const mq = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduce = !!(mq && mq.matches);
  const live = new Set();
  if (mq) {
    /* reduced motion switched on: every phone shows its finished frame, a scene running or waiting at its start */
    const onChange = () => { reduce = mq.matches; if (reduce) live.forEach(c => c.finish()); };
    if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
  }

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const EASE = {
    lin: p => p,
    out: p => 1 - Math.pow(1 - p, 3),
    out4: p => 1 - Math.pow(1 - p, 4),
    inOut: p => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    /* a spring with a little bounce (rowArrival: 0.42 s, bounce 0.15) */
    spring: p => 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2),
  };

  /* one clock per phone: timers and tweens in scene time, which stands still while the phone is off screen */
  function Clock() {
    let t = 0, last = null, raf = 0, running = true;
    const timers = [], tweens = [];
    const frame = now => {
      raf = 0;
      if (last != null) t += Math.min(now - last, 50);
      last = now;
      for (let i = 0; i < timers.length; i++) if (timers[i].at <= t) { const x = timers.splice(i--, 1)[0]; x.fn(); }
      for (let i = 0; i < tweens.length; i++) {
        const w = tweens[i], p = clamp((t - w.at) / w.dur);
        w.step(w.ease(p), p);
        if (p >= 1) { tweens.splice(i--, 1); if (w.done) w.done(); }
      }
      kick();
    };
    const kick = () => {
      if (!running || raf || (!timers.length && !tweens.length)) { if (!timers.length && !tweens.length) last = null; return; }
      raf = requestAnimationFrame(frame);
    };
    return {
      at(ms, fn) { timers.push({ at: t + ms, fn }); kick(); },
      /* the first frame is drawn at once, so nothing flashes before the tween starts */
      tween(dur, ease, step, done) { const w = { at: t, dur: Math.max(1, dur), ease: ease || EASE.out, step, done }; step(w.ease(0), 0); tweens.push(w); kick(); return w; },
      pause() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; last = null; },
      resume() { running = true; kick(); },
      clear() { timers.length = 0; tweens.length = 0; if (raf) cancelAnimationFrame(raf); raf = 0; last = null; },
      get busy() { return timers.length > 0 || tweens.length > 0; },
    };
  }

  const setNum = (f, el, v) => { if (!el) return; el._v = v; el.textContent = f.num(el.dataset.k, v); };
  const valOf = el => (el._v != null ? el._v : +el.dataset.v);
  const tf = (el, s) => { if (el) el.style.transform = s; };
  const op = (el, v) => { if (el) el.style.opacity = v; };

  function roll(c, el, to, dur, ease) {
    if (!el) return;
    const from = valOf(el);
    el._v = to;   /* where it is going: a later roll starts from there */
    c.clock.tween(dur, ease || EASE.out4, p => { el.textContent = c.f.num(el.dataset.k, from + (to - from) * p); }, () => setNum(c.f, el, to));
  }
  /* a part arriving: up 14 pt and in (OnboardingMotion.part, 0.45 s, no bounce) */
  function arrive(c, el, dur, rise) {
    if (!el) return;
    c.clock.tween(dur || 450, EASE.out, p => { op(el, p); tf(el, `translateY(${((rise == null ? 14 : rise) * (1 - p)).toFixed(2)}px)`); },
      () => { el.style.opacity = ''; el.style.transform = ''; });
  }
  const hide = (el, rise) => { if (!el) return; op(el, 0); if (rise) tf(el, `translateY(${rise}px)`); };

  /* where an element is, in the screen's own points */
  function box(c, el) {
    const s = c.scr.getBoundingClientRect(), r = el.getBoundingClientRect(), k = s.width / 390 || 1;
    return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
  }

  /* ───────── the scenes: start() puts the first frame up, run() plays to the finished one ───────── */
  const SCENES = {
    /* the app's first-run step 1 (OnboardingWelcomeStage): today's rows arrive one by one at the top of their day,
       each amount flies into the month's sum, which rolls and gives a little (OnboardingTiming: first row 920 ms,
       one every 820 ms, the amount leaves 220 ms after the row lands and flies 580 ms) */
    expenses: {
      start(c) {
        const day = c.q('.fs-day[data-day="0"]'), rows = [...day.querySelectorAll('.fs-row')];
        day.hidden = true;
        rows.forEach(r => { r.hidden = true; });
        setNum(c.f, c.q('.fs-sum .fs-num'), +c.q('.fs-sum .fs-num').dataset.v - sum(rows.map(r => ({ a: +r.dataset.a }))));
        setNum(c.f, day.querySelector('.fs-num'), 0);
        c.state.rows = rows.reverse();
      },
      run(c) {
        c.state.rows.forEach((row, i) => c.clock.at(920 + i * 820, () => pour(c, row)));
        return 920 + (c.state.rows.length - 1) * 820 + 220 + 580 + 340;
      },
    },
    /* the plan: the limits fill one after another, «left» counts down, the limit that goes over turns amber */
    plan: {
      start(c) {
        const p = c.d.plan;
        setNum(c.f, c.q('.fs-sum .fs-num'), p.plan);
        c.qa('.fs-lim:not(.free)').forEach(el => limAt(c, el, 0));
        setNum(c.f, c.q('.fs-lim.free .fs-num'), 0);
      },
      run(c) {
        const lims = c.qa('.fs-lim:not(.free)'), T0 = 450, stag = 130, dur = 1100;
        const end = T0 + lims.length * stag + dur;
        c.clock.at(T0, () => roll(c, c.q('.fs-sum .fs-num'), +c.q('.fs-sum .fs-num').dataset.v, end - T0 - 200, EASE.out));
        lims.forEach((el, i) => c.clock.at(T0 + i * stag, () => c.clock.tween(dur, EASE.out, p => limAt(c, el, p))));
        c.clock.at(T0 + lims.length * stag, () => roll(c, c.q('.fs-lim.free .fs-num'), +c.q('.fs-lim.free .fs-num').dataset.v, dur));
        return end;
      },
    },
    /* the report: the month's sum rolls up, then the highlights cascade (OnboardingTiming step 6: the first at
       520 ms, one every 120 ms), each figure counting as it arrives; the 31 % bar grows */
    report: {
      start(c) {
        setNum(c.f, c.q('.fs-sum .fs-num'), 0);
        hide(c.q('.fs-sup'));
        c.qa('.fs-ins, .fs-ai').forEach(el => hide(el, 14));
        c.qa('.fs-ins .fs-num').forEach(el => setNum(c.f, el, 0));
        tf(c.q('.fs-bar i'), 'translateX(-100%)');
      },
      run(c) {
        roll(c, c.q('.fs-sum .fs-num'), +c.q('.fs-sum .fs-num').dataset.v, 1100, EASE.out);
        c.clock.at(820, () => arrive(c, c.q('.fs-sup'), 400, 0));
        const parts = c.qa('.fs-ins, .fs-ai');
        parts.forEach((el, i) => c.clock.at(520 + i * 120, () => {
          arrive(c, el);
          const n = el.querySelector('.fs-fig .fs-num');
          if (n) roll(c, n, +n.dataset.v, 700, EASE.out);
          const bar = el.querySelector('.fs-bar i');
          if (bar) c.clock.tween(700, EASE.out, p => tf(bar, `translateX(${(-100 * (1 - p)).toFixed(2)}%)`), () => tf(bar, ''));
        }));
        return 520 + parts.length * 120 + 700;
      },
    },
    /* Analytics (OnboardingTiming step 4): the switcher slides to «Аналітика», the total counts up from 600 ms over
       1.1 s, the coloured line grows from its leading edge, the rows arrive from 1.1 s one every 130 ms, the
       comparison comes last at 2.25 s */
    analytics: {
      start(c) {
        switchTo(c, 0, 0);
        setNum(c.f, c.q('.fs-sum .fs-num'), 0);
        hide(c.q('.fs-sup'));
        const cover = document.createElement('b');
        cover.className = 'fs-cover';
        c.q('.fs-stack').appendChild(cover);
        hide(c.q('.fs-legend'));
        c.qa('.fs-row.an').forEach(el => hide(el, 14));
      },
      run(c) {
        c.clock.at(250, () => c.clock.tween(320, EASE.inOut, p => switchTo(c, p, p > 0.5 ? 1 : 0)));
        c.clock.at(600, () => roll(c, c.q('.fs-sum .fs-num'), +c.q('.fs-sum .fs-num').dataset.v, 1100, EASE.lin));
        const cover = c.q('.fs-cover');
        c.clock.at(600, () => c.clock.tween(700, EASE.out, p => tf(cover, `translateX(${(101 * p).toFixed(2)}%)`), () => cover.remove()));
        c.clock.at(900, () => arrive(c, c.q('.fs-legend'), 400, 0));
        const rows = c.qa('.fs-row.an');
        rows.forEach((el, i) => c.clock.at(1100 + i * 130, () => arrive(c, el)));
        c.clock.at(2250, () => arrive(c, c.q('.fs-sup'), 400, 0));
        return Math.max(2650, 1100 + rows.length * 130 + 450);
      },
    },
  };

  /* a limit at p of its way: what was spent, what is left or over, the track; amber once over (plan.css .over) */
  function limAt(c, el, p) {
    const P = c.d.plan, L = +el.dataset.limit, S = +el.dataset.spent * p, over = S > L;
    const wasOver = el.classList.contains('over');
    el.querySelector('.fs-la').textContent = c.f.money(Math.abs(L - S), 0);
    el.querySelector('.fs-lsp').textContent = P.spentOf.replace('{0}', c.f.money(S, 0)).replace('{1}', c.f.money(L, 0));
    const fin = Math.min(1, +el.dataset.spent / L);
    if (fin > 0) tf(el.querySelector('.fs-trk i'), `translateX(${((Math.min(1, S / L) / fin - 1) * 100).toFixed(2)}%)`);
    if (over !== wasOver) {
      el.classList.toggle('over', over);
      el.querySelector('.fs-lw').textContent = over ? P.overWord : P.leftWord;
      const amb = el.querySelector('.fs-trk .amb');
      if (over && p < 1 && !reduce) {
        c.clock.tween(320, EASE.out, q => { op(amb, q); op(el.querySelector('.fs-l1 .fs-la'), 0.4 + 0.6 * q); op(el.querySelector('.fs-lw'), 0.4 + 0.6 * q); },
          () => { amb.style.opacity = ''; el.querySelector('.fs-l1 .fs-la').style.opacity = ''; el.querySelector('.fs-lw').style.opacity = ''; });
      } else amb.style.opacity = '';
    }
  }
  /* the switcher's indigo half at p of its way from «План» (0) to «Аналітика» (1) */
  function switchTo(c, p, on) {
    const sw = c.q('.fs-switch');
    tf(sw.querySelector('.fs-knob'), `translateX(${(p * 100).toFixed(2)}%)`);
    sw.querySelectorAll('.fs-sw').forEach((x, i) => x.classList.toggle('on', i === on));
  }

  /* one expense arriving at the top of today: the rows and days under it make room (FLIP, transform only), the day's
     total rolls, then the amount flies to the month's sum as a white slip (OnboardingFlyingAmount) */
  function pour(c, row, then) {
    const day = c.q('.fs-day[data-day="0"]'), first = day.hidden;
    const movers = [...day.querySelectorAll('.fs-row')].filter(r => !r.hidden && r !== row).concat(c.qa('.fs-day:not([data-day="0"])'));
    const before = movers.map(el => el.getBoundingClientRect().top);
    day.hidden = false; row.hidden = false;
    const k = c.scr.getBoundingClientRect().width / 390 || 1;
    const shift = movers.map((el, i) => (before[i] - el.getBoundingClientRect().top) / k);
    const entering = first ? [day.querySelector('.fs-sec'), row] : [row];
    if (reduce) {
      entering.forEach(el => c.clock.tween(200, EASE.lin, p => op(el, p), () => op(el, '')));
    } else {
      c.clock.tween(420, EASE.spring, p => {
        movers.forEach((el, i) => tf(el, shift[i] ? `translateY(${(shift[i] * (1 - p)).toFixed(2)}px)` : ''));
        entering.forEach(el => { op(el, clamp(p * 1.6)); tf(el, `translateY(${(-22 * (1 - p)).toFixed(2)}px)`); });
      }, () => { movers.concat(entering).forEach(el => { el.style.transform = ''; el.style.opacity = ''; }); });
    }
    /* each total is counted when its amount arrives, from where the total is going by then */
    const a = +row.dataset.a, dayNum = day.querySelector('.fs-num'), sumNum = c.q('.fs-sum .fs-num');
    const plus = el => Math.round((valOf(el) + a) * 100) / 100;
    if (reduce) { setNum(c.f, dayNum, plus(dayNum)); setNum(c.f, sumNum, plus(sumNum)); if (then) then(); return; }
    roll(c, dayNum, plus(dayNum), 300);
    c.clock.at(220, () => fly(c, row.querySelector('.fs-a'), () => {
      roll(c, sumNum, plus(sumNum), 300);
      const s = c.q('.fs-sum');
      c.clock.tween(340, EASE.lin, (q, raw) => { const g = raw < 0.41 ? EASE.out(raw / 0.41) : 1 - EASE.inOut((raw - 0.41) / 0.59); tf(s, `scale(${(1 + 0.022 * g).toFixed(4)})`); }, () => tf(s, ''));
      if (then) then();
    }));
  }
  /* the slip: up 7 pt and a touch larger in the first fifth, across to the trailing end of the sum, then smaller
     and gone; 0.58 s in all */
  function fly(c, from, land) {
    const a = box(c, from), sumEl = c.q('.fs-sum .fs-num'), b = box(c, sumEl);
    const chip = document.createElement('span');
    chip.className = 'fs-fly';
    chip.textContent = from.textContent;
    c.scr.appendChild(chip);
    const w = chip.offsetWidth, h = chip.offsetHeight;
    const x0 = a.x + a.w / 2, y0 = a.y + a.h / 2, x1 = b.x + b.w - 12, y1 = b.y + b.h / 2;
    c.chips.add(chip);
    c.clock.tween(580, EASE.lin, (q, p) => {
      let travel = 0, lift = 0, scale = 1, alpha = 1;
      if (p < 0.2) { const e = EASE.out(p / 0.2); lift = -7 * e; scale = 1 + 0.06 * e; alpha = p / 0.2; }
      else if (p < 0.9) { const e = EASE.inOut((p - 0.2) / 0.7); travel = e; lift = -7 * (1 - e); scale = 1.06 - 0.22 * e; }
      else { const e = (p - 0.9) / 0.1; travel = 1; scale = 0.84 - 0.24 * e; alpha = 1 - e; }
      const x = x0 + (x1 - x0) * travel - w / 2, y = y0 + (y1 - y0) * travel + lift - h / 2;
      chip.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
      chip.style.opacity = alpha.toFixed(3);
    }, () => { chip.remove(); c.chips.delete(chip); land(); });
  }

  /* ───────── a mounted phone ───────── */
  function readData(el) {
    const sel = el.getAttribute('data-phone-src');
    const node = sel ? document.querySelector(sel) : document.querySelector('script[data-fs-phone]');
    if (!node) throw new Error('FinSightPhone: no data block for ' + (sel || 'script[data-fs-phone]'));
    return node._fsData || (node._fsData = JSON.parse(node.textContent));
  }

  function mount(el, opts) {
    opts = opts || {};
    if (el.__fsPhone) el.__fsPhone.destroy();
    const d = opts.data || readData(el);
    const screen = opts.screen || el.getAttribute('data-phone');
    if (!SCREENS[screen]) throw new Error('FinSightPhone: unknown screen ' + screen);
    el.classList.add('fs-phone');
    if (!el.getAttribute('lang') && d.lang) el.setAttribute('lang', d.lang);
    let dev = el.querySelector('.fs-dev');
    if (!dev) { dev = document.createElement('div'); dev.className = 'fs-dev'; el.insertBefore(dev, el.firstChild); }
    dev.setAttribute('aria-hidden', 'true');
    let cap = el.querySelector('.fs-alt');
    if (!cap) { cap = document.createElement('figcaption'); cap.className = 'fs-alt'; el.appendChild(cap); }
    cap.textContent = d[screen].alt || '';

    const c = {
      el, dev, d, screen, f: formatter(d), clock: Clock(), state: {}, chips: new Set(),
      added: 0, playing: false, played: false, visible: false, left: false, scr: null,
      q: s => c.scr.querySelector(s), qa: s => [...c.scr.querySelectorAll(s)],
    };
    const draw = () => {
      c.clock.clear(); c.chips.forEach(x => x.remove()); c.chips.clear();
      dev.innerHTML = render(screen, d, { added: c.added });
      c.scr = dev.firstElementChild;
      c.state = {};
    };
    c.finish = () => { draw(); c.playing = false; c.played = true; el.classList.remove('is-playing'); };
    c.reset = () => { draw(); SCENES[screen].start(c); c.playing = false; el.classList.remove('is-playing'); };
    c.play = () => {
      c.played = true;
      if (reduce) {
        /* the first frame dissolves into the finished one (Motion: 0.2 s), nothing travels */
        draw(); SCENES[screen].start(c);
        const ghost = c.scr.querySelector('.fs-view').cloneNode(true);
        draw();
        ghost.classList.add('fs-ghost');
        c.scr.insertBefore(ghost, c.scr.querySelector('.fs-view').nextSibling);
        c.clock.tween(200, EASE.lin, p => op(ghost, 1 - p), () => ghost.remove());
        return;
      }
      c.reset();
      c.playing = true; el.classList.add('is-playing');
      const end = SCENES[screen].run(c);
      c.clock.at(end, () => { c.playing = false; el.classList.remove('is-playing'); });
    };
    c.destroy = () => { c.clock.clear(); if (c.ro) c.ro.disconnect(); if (c.io) c.io.disconnect(); dev.removeEventListener('pointerdown', onDown); dev.removeEventListener('pointermove', onMove); dev.removeEventListener('pointerleave', onLeave); live.delete(c); delete el.__fsPhone; };

    /* the «+» on Витрати: the next expense of the demo month, at the phone's time, at the top of today */
    const add = () => {
      const list = d.expenses.add || [];
      if (c.added >= list.length) return;
      if (c.playing || !c.played) c.finish();
      const r = Object.assign({}, list[c.added], { t: d.expenses.now });
      c.added++;
      const day = c.q('.fs-day[data-day="0"]'), head = day.querySelector('.fs-sec');
      const tmp = document.createElement('div');
      tmp.innerHTML = txRow(d, c.f, r);
      const row = tmp.firstElementChild;
      row.hidden = true;
      head.after(row);
      if (!reduce) { c.playing = true; el.classList.add('is-playing'); }
      pour(c, row, () => c.clock.at(340, () => { c.playing = false; el.classList.remove('is-playing'); }));
    };

    /* Analytics: pointer or touch over the coloured line picks a category; the others step back, the line under
       it names the pick, its row lights up. A mouse leaving, or a tap elsewhere on the phone, lets go */
    const pick = i => {
      const stack = c.q('.fs-stack');
      if (!stack) return;
      const segs = [...stack.querySelectorAll('i')];
      stack.classList.toggle('picking', i != null);
      segs.forEach((s, k) => s.classList.toggle('on', k === i));
      c.qa('.fs-row.an').forEach(r => r.classList.toggle('sel', +r.dataset.i === i));
      const a = d.analytics, total = sum(a.cats), top = a.cats.length > (a.top || 6) + 1 ? (a.top || 6) : a.cats.length;
      const lg = c.q('.fs-lg1');
      if (i == null || i >= top) {
        lg.textContent = i == null ? `${d.cats[a.cats[0].cat]} ${c.f.pct(a.cats[0].a / total)}` : `${a.more} ${c.f.pct(sum(a.cats.slice(top)) / total)}`;
      } else lg.textContent = `${d.cats[a.cats[i].cat]} ${c.f.pct(a.cats[i].a / total)}`;
    };
    const segAt = e => {
      const stack = c.q('.fs-stack');
      if (!stack) return null;
      const segs = [...stack.querySelectorAll('i')];
      for (let k = 0; k < segs.length; k++) { const r = segs[k].getBoundingClientRect(); if (e.clientX < r.right + 1) return k; }
      return segs.length - 1;
    };
    const inWent = e => e.target.closest && e.target.closest('.fs-went');
    function onDown(e) {
      if (screen === 'expenses' && e.target.closest('.fs-fab')) { e.preventDefault(); add(); return; }
      if (screen === 'analytics' && !c.playing) pick(inWent(e) ? segAt(e) : null);
    }
    function onMove(e) { if (screen === 'analytics' && !c.playing && (e.pointerType === 'mouse' || e.buttons)) pick(inWent(e) ? segAt(e) : null); }
    function onLeave(e) { if (screen === 'analytics' && e.pointerType === 'mouse') pick(null); }
    dev.addEventListener('pointerdown', onDown);
    dev.addEventListener('pointermove', onMove);
    dev.addEventListener('pointerleave', onLeave);

    /* the scale: the box's width over the bezel's 410 pt */
    const size = w => { if (w > 0) dev.style.setProperty('--s', (w / 410).toFixed(5)); };
    if (root.ResizeObserver) { c.ro = new ResizeObserver(es => size(es[0].contentRect.width)); c.ro.observe(el); }
    size(el.clientWidth);

    draw();
    const mode = el.getAttribute('data-phone-play') || 'view';
    if (mode !== 'none' && !reduce) c.reset();

    /* on screen: play (once, or again after leaving with "always"); off screen: the clock stands still */
    if (root.IntersectionObserver) {
      c.io = new IntersectionObserver(es => es.forEach(en => {
        const on = en.isIntersecting && en.intersectionRatio >= 0.35;
        if (!en.isIntersecting) { c.clock.pause(); if (c.played) c.left = true; c.visible = false; return; }
        c.clock.resume();
        if (!on || c.visible) return;
        c.visible = true;
        if (mode === 'none' || reduce) return;
        if (!c.played || (mode === 'always' && c.left && !c.playing)) { c.left = false; c.play(); }
      }), { threshold: [0, 0.35] });
      c.io.observe(el);
    } else if (mode !== 'none' && !reduce) c.play();

    el.__fsPhone = c;
    live.add(c);
    return c;
  }

  const ctl = el => el && (el.__fsPhone || mount(el));
  API.mount = mount;
  API.play = el => ctl(el).play();
  API.reset = el => ctl(el).reset();
  API.finish = el => ctl(el).finish();

  const auto = () => document.querySelectorAll('[data-phone]').forEach(el => { if (!el.__fsPhone) { try { mount(el); } catch (err) { if (root.console) console.error(err); } } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
})(typeof window !== 'undefined' ? window : globalThis);
