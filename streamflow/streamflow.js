/* StreamFLOW product page.
   Nav behaviour, scroll reveals and four browser demos. Every demo runs on seeded synthetic data
   generated in this file; nothing is fetched and nothing is sent anywhere. */
(() => {
  'use strict';
  window.__sf = true;

  /* ================= helpers ================= */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const desktopMQ = window.matchMedia('(min-width: 1025px)');
  const motionOK = () => !reduceMQ.matches;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ease = t => 1 - Math.pow(1 - t, 3);
  const fmt = n => n.toLocaleString('en-US');
  const MONO = '"PT Mono", ui-monospace, Consolas, monospace';
  const C = { axis: '#3D434B', label: '#989FA8', text: '#E5ECF5', accent: '#2CC9B5', hist: '#18c3d8' };
  const T_MAX = 262144;

  // Seeded PRNG (mulberry32) and a Box-Muller normal.
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    let u = 0;
    while (u === 0) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  }

  // Polite live region writer, throttled so dragging does not flood screen readers.
  function liveWriter(el, wait = 500) {
    let last = 0, timer = 0, pending = '';
    const run = () => { last = performance.now(); timer = 0; if (el) el.textContent = pending; };
    return msg => {
      pending = msg;
      const gap = performance.now() - last;
      if (gap >= wait) run();
      else if (!timer) timer = setTimeout(run, wait - gap);
    };
  }

  // One requestAnimationFrame flush for all redraw requests.
  const queued = new Set();
  let rafId = 0;
  function schedule(fn) {
    queued.add(fn);
    if (!rafId) rafId = requestAnimationFrame(() => {
      rafId = 0;
      const fns = Array.from(queued);
      queued.clear();
      fns.forEach(f => f());
    });
  }
  const painters = new Set();
  const roMap = new Map();
  const ro = 'ResizeObserver' in window
    ? new ResizeObserver(entries => entries.forEach(e => { const f = roMap.get(e.target); if (f) schedule(f); }))
    : null;
  function watch(el, fn) {
    painters.add(fn);
    if (ro) { roMap.set(el, fn); ro.observe(el); }
    else { window.addEventListener('resize', () => schedule(fn)); schedule(fn); }
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => painters.forEach(f => schedule(f)));

  // Size a canvas to its CSS box at devicePixelRatio (capped at 2).
  function setup(canvas) {
    const r = canvas.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);
    return { ctx, w: r.width, h: r.height };
  }

  // Accessible radio group: click, arrow keys, Home and End.
  function radioGroup(group, onSelect) {
    const btns = $$('[role="radio"]', group);
    const select = (b, focus) => {
      btns.forEach(x => { const on = x === b; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; });
      if (focus) b.focus();
      onSelect(b);
    };
    btns.forEach(b => {
      b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1;
      b.addEventListener('click', () => { if (b.getAttribute('aria-checked') !== 'true') select(b); });
    });
    group.addEventListener('keydown', e => {
      const i = btns.indexOf(document.activeElement);
      if (i < 0) return;
      let j = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % btns.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + btns.length) % btns.length;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = btns.length - 1;
      if (j < 0) return;
      e.preventDefault();
      select(btns[j], true);
    });
    return { set: v => { const b = btns.find(x => x.dataset[Object.keys(x.dataset)[0]] === v); if (b) select(b); } };
  }

  /* ================= colour map (data only) ================= */
  const STOPS = [[0, '#2336a8'], [0.2, '#1f7fe0'], [0.38, '#18c3d8'], [0.55, '#3fcf7a'], [0.72, '#e6dc3a'], [0.86, '#f29a2e'], [1, '#e8452c']];
  const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const LUT = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
    const f = (t - STOPS[k][0]) / (STOPS[k + 1][0] - STOPS[k][0]);
    const a = hexRGB(STOPS[k][1]), b = hexRGB(STOPS[k + 1][1]);
    for (let j = 0; j < 3; j++) LUT[i * 3 + j] = Math.round(a[j] + (b[j] - a[j]) * f);
  }
  const cmap = t => { const i = Math.round(clamp(t, 0, 1) * 255) * 3; return `rgb(${LUT[i]},${LUT[i + 1]},${LUT[i + 2]})`; };

  /* ================= axis transforms ================= */
  // Logicle, FlowUtils formulation. Returns data -> display, display in [0, 1].
  // Values below the display minimum return -1 so callers can hide or pile them.
  function logicle(T, W, M, A) {
    const w = W / (M + A), x2 = A / (M + A), x1 = x2 + w, x0 = x2 + 2 * w, b = (M + A) * Math.LN10;
    let d = b;
    if (w > 0) {
      let lo = 0, hi = b;
      for (let i = 0; i < 100; i++) {
        const m = (lo + hi) / 2;
        if (2 * (Math.log(m) - Math.log(b)) + w * (b + m) > 0) hi = m; else lo = m;
      }
      d = (lo + hi) / 2;
    }
    const ca = Math.exp(x0 * (b + d));
    const mfa = Math.exp(b * x1) - ca / Math.exp(d * x1);
    const a = T / ((Math.exp(b) - mfa) - ca / Math.exp(d));
    const c = ca * a, f = -mfa * a;
    const S0 = y => a * Math.exp(b * y) - c * Math.exp(-d * y) + f;
    const S = y => (y >= x1 ? S0(y) : -S0(2 * x1 - y));
    // Tabulate S on [0, 1] once and invert by binary search with linear interpolation.
    const n = 4096, ss = new Float64Array(n + 1);
    for (let i = 0; i <= n; i++) ss[i] = S(i / n);
    return x => {
      if (!(x >= ss[0])) return -1;
      if (x >= ss[n]) return 1;
      let lo = 0, hi = n;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ss[m] <= x) lo = m; else hi = m; }
      return (lo + (x - ss[lo]) / (ss[hi] - ss[lo])) / n;
    };
  }
  function arcsinh(T, M, A) {
    const k = Math.sinh(M * Math.LN10) / T, den = (M + A) * Math.LN10, off = A * Math.LN10;
    return x => { const y = (Math.asinh(x * k) + off) / den; return y < 0 ? -1 : Math.min(1, y); };
  }
  const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵' };
  // Drop ticks that would collide, keeping the most useful ones first (0, then the big decades).
  function thin(ticks, gap) {
    const keep = [];
    ticks.filter(t => t.p >= 0 && t.p <= 1)
      .sort((a, b) => (a.k || 0) - (b.k || 0))
      .forEach(t => { if (keep.every(o => Math.abs(o.p - t.p) >= gap)) keep.push(t); });
    return keep.sort((a, b) => a.p - b.p);
  }
  const BIO = [[0, '0', 0], [1e5, '10⁵', 1], [1e3, '10³', 2], [1e4, '10⁴', 3], [-1e3, '−10³', 4], [1e2, '10²', 5], [-1e2, '−10²', 6]];
  const bioTicks = f => BIO.map(([v, l, k]) => ({ p: f(v), l, k })).filter(t => t.p >= 0);
  const xGap = A => Math.max(0.06, 34 / A.w);
  const yGap = A => Math.max(0.05, 18 / A.h);
  const LIN_TICKS = [0, 50000, 100000, 150000, 200000, 250000].map(v => ({ p: v / T_MAX, l: v ? v / 1000 + 'K' : '0' }));

  /* ================= density rendering ================= */
  function boxBlur(src, cols, rows, r) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let y = 0; y < rows; y++) {
      const o = y * cols;
      let s = 0;
      for (let x = -r; x < cols; x++) {
        if (x + r < cols) s += src[o + x + r];
        if (x - r - 1 >= 0) s -= src[o + x - r - 1];
        if (x >= 0) tmp[o + x] = s;
      }
    }
    for (let x = 0; x < cols; x++) {
      let s = 0;
      for (let y = -r; y < rows; y++) {
        if (y + r < rows) s += tmp[(y + r) * cols + x];
        if (y - r - 1 >= 0) s -= tmp[(y - r - 1) * cols + x];
        if (y >= 0) out[y * cols + x] = s;
      }
    }
    return out;
  }
  // Bin events (display coords in [0, 1]) into cells, smooth, and keep the raw counts
  // so only cells that hold an event are drawn: the classic pseudocolour look.
  function binDensity(xs, ys, n, cols, rows) {
    const cnt = new Float32Array(cols * rows);
    for (let i = 0; i < n; i++) {
      const x = xs[i], y = ys[i];
      if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) continue;
      const cx = Math.min(cols - 1, (x * cols) | 0), cy = Math.min(rows - 1, ((1 - y) * rows) | 0);
      cnt[cy * cols + cx]++;
    }
    const sm = boxBlur(boxBlur(cnt, cols, rows, 1), cols, rows, 2);
    let max = 0;
    for (let i = 0; i < sm.length; i++) if (cnt[i] > 0 && sm[i] > max) max = sm[i];
    return { cnt, sm, max, cols, rows };
  }
  function paintDensity(D, holder, cut = 0) {
    if (!holder.c) holder.c = document.createElement('canvas');
    const c = holder.c;
    if (c.width !== D.cols || c.height !== D.rows) { c.width = D.cols; c.height = D.rows; holder.img = null; }
    const g = c.getContext('2d');
    const img = holder.img || (holder.img = g.createImageData(D.cols, D.rows));
    const px = img.data;
    px.fill(0);
    const k = 99 / (D.max || 1), L = Math.log(100);
    for (let i = 0, n = D.cnt.length; i < n; i++) {
      if (D.cnt[i] === 0) continue;
      const t = Math.log(1 + D.sm[i] * k) / L;
      if (t < cut) continue;
      const j = (Math.min(255, (0.08 + 0.92 * t) * 255) | 0) * 3, o = i * 4;
      px[o] = LUT[j]; px[o + 1] = LUT[j + 1]; px[o + 2] = LUT[j + 2]; px[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function drawDensity(ctx, A, xs, ys, n, holder) {
    const cols = Math.max(1, Math.round(A.w / 2)), rows = Math.max(1, Math.round(A.h / 2));
    const img = paintDensity(binDensity(xs, ys, n, cols, rows), holder);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, A.x, A.y, A.w, A.h);
  }

  function plotAxes(ctx, A, xt, yt, xl, yl) {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = C.axis;
    ctx.beginPath();
    ctx.moveTo(A.x - 0.5, A.y);
    ctx.lineTo(A.x - 0.5, A.y + A.h + 0.5);
    ctx.lineTo(A.x + A.w, A.y + A.h + 0.5);
    ctx.stroke();
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = C.label;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const t of xt) {
      const x = Math.round(A.x + t.p * A.w) + 0.5;
      ctx.globalAlpha = t.a == null ? 1 : t.a;
      ctx.beginPath(); ctx.moveTo(x, A.y + A.h); ctx.lineTo(x, A.y + A.h + 4); ctx.stroke();
      ctx.fillText(t.l, x, A.y + A.h + 7);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const t of yt) {
      const y = Math.round(A.y + (1 - t.p) * A.h) + 0.5;
      ctx.globalAlpha = t.a == null ? 1 : t.a;
      ctx.beginPath(); ctx.moveTo(A.x - 4, y); ctx.lineTo(A.x, y); ctx.stroke();
      ctx.fillText(t.l, A.x - 7, y);
    }
    ctx.globalAlpha = 1;
    if (xl) { ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText(xl, A.x + A.w, A.y + A.h + 22); }
    if (yl) {
      ctx.translate(11, A.y);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(yl, 0, 0);
    }
    ctx.restore();
  }

  /* ================= nav ================= */
  function initNav() {
    const nav = $('#nav'), hero = $('#top');
    if (nav && hero && 'IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => {
        nav.dataset.state = !e.isIntersecting && e.boundingClientRect.top < 0 ? 'compact' : 'top';
      }, { rootMargin: '-96px 0px 0px 0px' }).observe(hero);
    }

    // Scroll-spy: which page link is current.
    const spy = {
      demo_gating: 'demo_gating', demo_axis_scales: 'demo_gating', demo_compensation: 'demo_gating', demo_discovery: 'demo_gating', demo_panel: 'demo_gating',
      feature_index: 'feature_index', the_app: 'feature_index', roadmap: 'feature_index', validation: 'validation', known_limits: 'validation', download: 'download', faq: 'faq'
    };
    const links = $$('[data-spy]');
    const setActive = id => links.forEach(a => { if (a.dataset.spy === id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) setActive(spy[e.target.id] || null); }),
        { rootMargin: '-45% 0px -50% 0px' });
      $$('main > section, #footer').forEach(s => io.observe(s));
    }

    // Menu sheet with focus trap.
    const btn = $('.nav__menu'), sheet = $('#nav-sheet'), close = $('.sheet__close');
    if (!btn || !sheet) return;
    const focusables = () => $$('a[href], button:not([disabled])', sheet);
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); closeSheet(true); return; }
      if (e.key !== 'Tab') return;
      const f = focusables(), first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    function openSheet() {
      sheet.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
      document.addEventListener('keydown', onKey);
      close.focus();
    }
    function closeSheet(returnFocus) {
      if (sheet.hidden) return;
      sheet.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
      if (returnFocus) btn.focus();
    }
    btn.addEventListener('click', openSheet);
    close.addEventListener('click', () => closeSheet(true));
    $$('a', sheet).forEach(a => a.addEventListener('click', () => closeSheet(false)));
    desktopMQ.addEventListener('change', () => { if (desktopMQ.matches) closeSheet(false); });
  }

  /* ================= reveals ================= */
  function initReveals() {
    if (!motionOK() || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(entries => {
      const batch = entries.filter(e => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
      batch.forEach((e, i) => {
        const el = e.target;
        el.style.setProperty('--d', Math.min(i * 80, 240) + 'ms');
        el.classList.remove('is-pending');
        el.classList.add('is-in');
        io.unobserve(el);
      });
    }, { threshold: 0, rootMargin: '0px 0px 12% 0px' });
    const vh = window.innerHeight;
    $$('[data-reveal]').forEach(el => {
      // Anything already on screen at load stays as it is; only content below the fold animates in.
      if (el.getBoundingClientRect().top < vh) return;
      el.classList.add('is-pending');
      io.observe(el);
    });
  }

  /* ================= feature index ================= */
  function initFeatureIndex() {
    const rows = $$('.fi__row');
    if (!rows.length) return;
    const panel = r => document.getElementById(r.getAttribute('aria-controls'));
    const show = row => rows.forEach(r => {
      const on = r === row;
      r.setAttribute('aria-expanded', String(on));
      panel(r).hidden = !on;
    });
    rows.forEach(r => r.addEventListener('click', () => {
      const open = r.getAttribute('aria-expanded') === 'true';
      if (desktopMQ.matches) { if (!open) show(r); return; }
      if (open) { r.setAttribute('aria-expanded', 'false'); panel(r).hidden = true; return; }
      show(r);
      // Closing a panel above can move this row out of view on small screens.
      const top = r.getBoundingClientRect().top;
      if (top < 90) window.scrollBy({ top: top - 96, behavior: motionOK() ? 'smooth' : 'auto' });
    }));
    desktopMQ.addEventListener('change', () => {
      if (desktopMQ.matches && !rows.some(r => r.getAttribute('aria-expanded') === 'true')) show(rows[0]);
    });
  }

  /* ================= hero plot ================= */
  let heroBloom = () => {};
  function initHero() {
    const cv = $('#hero-canvas');
    if (!cv) return;
    const N = 42000, R = rng(7);
    const xs = new Float32Array(N), ys = new Float32Array(N);
    const pops = [
      [0.26, 0.24, 0.055, 0.05, 0.25, 0.30],
      [0.64, 0.66, 0.075, 0.08, -0.35, 0.22],
      [0.72, 0.24, 0.05, 0.045, 0.15, 0.18],
      [0.36, 0.70, 0.05, 0.075, 0.4, 0.15],
      [0.14, 0.10, 0.08, 0.05, 0, 0.15]
    ];
    for (let i = 0; i < N; i++) {
      let u = R(), p = pops[0];
      for (const q of pops) { if (u < q[5]) { p = q; break; } u -= q[5]; }
      const z1 = gauss(R), z2 = gauss(R);
      xs[i] = 0.25 + 0.75 * (p[0] + p[2] * z1);
      ys[i] = p[1] + p[3] * (p[4] * z1 + Math.sqrt(1 - p[4] * p[4]) * z2);
    }
    // The hero's one authored moment: the plot acquires its events in the order a cytometer records them,
    // with a running count, then the gate draws itself round one population. The events were generated in
    // random population order, so the first k of them are a fair sample of the whole run at every frame.
    const ACQ_MS = 950, GATE_MS = 480, GATE_AT = 0.82 * ACQ_MS, AFTER_HEADLINE = 220;
    let shown = motionOK() ? 0 : N, gateT = motionOK() ? 0 : 1;
    let D = null, key = '', binned = -1;
    const holder = {};
    function draw() {
      const s = setup(cv);
      if (!s) return;
      const { ctx, w, h } = s;
      const A = { x: 28, y: 0, w: w - 44, h: h - 30 };
      const cols = Math.max(1, Math.round(A.w / 2)), rows = Math.max(1, Math.round(A.h / 2));
      if (key !== cols + 'x' + rows || binned !== shown) {
        D = binDensity(xs, ys, shown, cols, rows); key = cols + 'x' + rows; binned = shown;
      }
      ctx.imageSmoothingEnabled = false;
      if (shown > 0) ctx.drawImage(paintDensity(D, holder), A.x, A.y, A.w, A.h);
      ctx.strokeStyle = C.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(A.x - 0.5, A.y + A.h * 0.08);
      ctx.lineTo(A.x - 0.5, A.y + A.h + 0.5);
      ctx.lineTo(A.x + A.w, A.y + A.h + 0.5);
      ctx.stroke();
      ctx.font = `11px ${MONO}`;
      ctx.fillStyle = C.label;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'right';
      ctx.fillText('FL1-A', A.x + A.w, A.y + A.h + 9);
      // The running count sits with the axis label, clear of the fade on the plot's left edge.
      ctx.fillText(`${shown.toLocaleString('en-GB')} EVENTS ·`, A.x + A.w - ctx.measureText('FL1-A').width - 8, A.y + A.h + 9);
      if (gateT > 0) {
        // A gate drawn around one population, as it would appear in the app. A dark underlay keeps the
        // teal line readable where it crosses the teal and cyan edge of the population.
        ctx.beginPath();
        ctx.ellipse(A.x + 0.73 * A.w, A.y + (1 - 0.66) * A.h, 0.115 * A.w, 0.17 * A.h, -0.5, -Math.PI / 2, -Math.PI / 2 + ease(gateT) * Math.PI * 2);
        ctx.strokeStyle = 'rgba(3, 6, 11, .85)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = C.accent;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    watch(cv, draw);
    heroBloom = () => {
      if (!motionOK()) { shown = N; gateT = 1; schedule(draw); return; }
      // Starts once the headline has landed, so the two entrances do not compete.
      const t0 = performance.now() + AFTER_HEADLINE;
      const step = now => {
        const t = Math.max(0, now - t0);
        // A gentle settle (sine ease-out): the density saturates on its own, so a steeper curve would stall.
        shown = Math.round(N * Math.sin(clamp(t / ACQ_MS, 0, 1) * Math.PI / 2));
        // The gate begins while the last events arrive, so there is no pause before it.
        gateT = clamp((t - GATE_AT) / GATE_MS, 0, 1);
        draw();
        if (gateT < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
  }

  function heroEntrance() {
    const hero = $('.hero');
    if (!hero) return;
    $$('[data-rise]', hero).forEach((el, i) => el.style.setProperty('--d', Math.min(i * 80, 240) + 'ms'));
    hero.classList.add('is-in');
    heroBloom();
  }

  /* ================= demo 01: gating ================= */
  function initGating(root) {
    const cv = $('#gating-canvas');
    const sec = root.closest('section');
    const active = $('.gating__active', root);
    const undoBtn = $('#gating-undo'), redoBtn = $('#gating-redo');
    const countEl = $('#gating-count'), pctEl = $('#gating-pct');
    const hintEl = $('#gating-hint'), nameEl = $('#gating-tool-name');
    const dots = $$('.dot', sec);
    const previews = $$('.preview', root);
    const live = liveWriter($('#gating-live'));

    // 20,000 synthetic events in three scatter populations, FSC-A and SSC-A on 0 to 262,144.
    const N = 20000, R = rng(20261209);
    const xs = new Float32Array(N), ys = new Float32Array(N);
    const pops = [
      { f: 0.2, mx: 22000, my: 16000, sx: 10000, sy: 8000, r: 0.3 },
      { f: 0.45, mx: 78000, my: 30000, sx: 10500, sy: 7500, r: 0.35 },
      { f: 0.35, mx: 150000, my: 118000, sx: 24000, sy: 36000, r: 0.45 }
    ];
    for (let i = 0; i < N; i++) {
      const u = R();
      const p = u < pops[0].f ? pops[0] : u < pops[0].f + pops[1].f ? pops[1] : pops[2];
      const z1 = gauss(R), z2 = gauss(R);
      xs[i] = clamp((p.mx + p.sx * z1) / T_MAX, 0.002, 0.998);
      ys[i] = clamp((p.my + p.sy * (p.r * z1 + Math.sqrt(1 - p.r * p.r) * z2)) / T_MAX, 0.002, 0.998);
    }

    const TOOLS = ['rectangle', 'ellipse', 'polygon'];
    const NAMES = { rectangle: 'Rectangle gate', ellipse: 'Ellipse gate', polygon: 'Polygon gate' };
    const SHORT = { rectangle: 'Rectangle', ellipse: 'Ellipse', polygon: 'Polygon' };
    const DEFAULTS = {
      rectangle: { type: 'rectangle', x0: 0.21, y0: 0.04, x1: 0.40, y1: 0.20 },
      ellipse: { type: 'ellipse', cx: 0.30, cy: 0.115, rx: 0.10, ry: 0.08 },
      polygon: { type: 'polygon', pts: [[0.20, 0.06], [0.28, 0.03], [0.39, 0.07], [0.42, 0.16], [0.34, 0.21], [0.23, 0.17]] }
    };
    const MIN = 0.012;
    const clone = g => JSON.parse(JSON.stringify(g));
    const state = {};
    TOOLS.forEach(t => { state[t] = { gate: clone(DEFAULTS[t]), hist: [JSON.stringify(DEFAULTS[t])], idx: 0, lastKind: null, lastT: 0 }; });
    let tool = 'rectangle', drag = null, drawing = null, A = null;

    /* geometry, all in normalised data coordinates */
    function bbox(g) {
      if (g.type === 'rectangle') return [g.x0, g.y0, g.x1, g.y1];
      if (g.type === 'ellipse') return [g.cx - g.rx, g.cy - g.ry, g.cx + g.rx, g.cy + g.ry];
      let a = 1, b = 1, c = 0, d = 0;
      for (const [x, y] of g.pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
      return [a, b, c, d];
    }
    function inside(g, x, y) {
      if (g.type === 'rectangle') return x >= g.x0 && x <= g.x1 && y >= g.y0 && y <= g.y1;
      if (g.type === 'ellipse') { const dx = (x - g.cx) / g.rx, dy = (y - g.cy) / g.ry; return dx * dx + dy * dy <= 1; }
      const p = g.pts;
      let ins = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const xi = p[i][0], yi = p[i][1], xj = p[j][0], yj = p[j][1];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins;
      }
      return ins;
    }
    function count(g) {
      const [a, b, c, d] = bbox(g);
      let k = 0;
      for (let i = 0; i < N; i++) {
        const x = xs[i], y = ys[i];
        if (x < a || x > c || y < b || y > d) continue;
        if (inside(g, x, y)) k++;
      }
      return k;
    }
    function handles(g) {
      if (g.type === 'rectangle') return [[g.x0, g.y0], [g.x1, g.y0], [g.x1, g.y1], [g.x0, g.y1]];
      if (g.type === 'ellipse') return [[g.cx + g.rx, g.cy], [g.cx, g.cy + g.ry], [g.cx - g.rx, g.cy], [g.cx, g.cy - g.ry]];
      return g.pts.map(p => p.slice());
    }
    function translate(g, dx, dy) {
      const [a, b, c, d] = bbox(g);
      dx = clamp(dx, -a, 1 - c);
      dy = clamp(dy, -b, 1 - d);
      const o = clone(g);
      if (o.type === 'rectangle') { o.x0 += dx; o.x1 += dx; o.y0 += dy; o.y1 += dy; }
      else if (o.type === 'ellipse') { o.cx += dx; o.cy += dy; }
      else o.pts.forEach(p => { p[0] += dx; p[1] += dy; });
      return o;
    }
    function boxGate(type, p, q) {
      const x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), y0 = Math.min(p[1], q[1]), y1 = Math.max(p[1], q[1]);
      if (type === 'rectangle') return { type, x0, y0, x1, y1 };
      return { type: 'ellipse', cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rx: Math.max((x1 - x0) / 2, 0.002), ry: Math.max((y1 - y0) / 2, 0.002) };
    }
    function dragHandle(g, i, p) {
      if (g.type === 'rectangle') return boxGate('rectangle', handles(g)[(i + 2) % 4], p);
      const o = clone(g);
      if (g.type === 'ellipse') {
        if (i % 2 === 0) o.rx = clamp(Math.abs(p[0] - g.cx), MIN / 2, Math.min(g.cx, 1 - g.cx));
        else o.ry = clamp(Math.abs(p[1] - g.cy), MIN / 2, Math.min(g.cy, 1 - g.cy));
        return o;
      }
      o.pts[i] = [p[0], p[1]];
      return o;
    }
    function grow(g, dx, dy) {
      const o = clone(g);
      if (o.type === 'rectangle') { o.x1 = clamp(o.x1 + dx, o.x0 + MIN, 1); o.y1 = clamp(o.y1 + dy, o.y0 + MIN, 1); }
      else if (o.type === 'ellipse') { o.rx = clamp(o.rx + dx, MIN, Math.min(o.cx, 1 - o.cx)); o.ry = clamp(o.ry + dy, MIN, Math.min(o.cy, 1 - o.cy)); }
      else {
        const [a, b, c, d] = bbox(o), cx = (a + c) / 2, cy = (b + d) / 2, w = c - a, h = d - b;
        const sx = Math.max(MIN, w + 2 * dx) / w, sy = Math.max(MIN, h + 2 * dy) / h;
        o.pts = o.pts.map(([x, y]) => [clamp(cx + (x - cx) * sx, 0, 1), clamp(cy + (y - cy) * sy, 0, 1)]);
      }
      return o;
    }

    /* layout and drawing */
    const area = (w, h) => { const L = w < 420 ? 46 : 56, T = 52; return { x: L, y: T, w: Math.max(10, w - L - 16), h: Math.max(10, h - T - 40) }; };
    const toPx = (p, Ar = A) => [Ar.x + p[0] * Ar.w, Ar.y + (1 - p[1]) * Ar.h];
    const layers = new Map();
    function densityLayer(Ar) {
      const cols = Math.max(1, Math.round(Ar.w / 2)), rows = Math.max(1, Math.round(Ar.h / 2)), key = cols + 'x' + rows;
      if (!layers.has(key)) {
        if (layers.size > 5) layers.clear();
        const holder = {};
        paintDensity(binDensity(xs, ys, N, cols, rows), holder);
        layers.set(key, holder.c);
      }
      return layers.get(key);
    }
    function gatePath(ctx, g, Ar) {
      ctx.beginPath();
      if (g.type === 'rectangle') {
        const [x0, y1] = toPx([g.x0, g.y0], Ar), [x1, y0] = toPx([g.x1, g.y1], Ar);
        ctx.rect(x0, y0, x1 - x0, y1 - y0);
      } else if (g.type === 'ellipse') {
        const [cx, cy] = toPx([g.cx, g.cy], Ar);
        ctx.ellipse(cx, cy, g.rx * Ar.w, g.ry * Ar.h, 0, 0, Math.PI * 2);
      } else {
        g.pts.forEach((p, i) => { const [x, y] = toPx(p, Ar); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
        ctx.closePath();
      }
    }
    function chip(ctx, text, x, y) {
      ctx.font = `12px ${MONO}`;
      const w = ctx.measureText(text).width + 14;
      x = clamp(x, A.x + 2, A.x + A.w - w - 2);
      ctx.fillStyle = 'rgba(3, 6, 11, 0.88)';
      ctx.fillRect(x, y, w, 22);
      ctx.fillStyle = C.accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + 7, y + 11.5);
    }
    let shown = 0;
    function draw() {
      const s = setup(cv);
      if (!s) return;
      const { ctx, w, h } = s;
      A = area(w, h);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(densityLayer(A), A.x, A.y, A.w, A.h);
      plotAxes(ctx, A, LIN_TICKS, LIN_TICKS, 'FSC-A', 'SSC-A');
      ctx.lineJoin = 'round';
      if (drawing) {
        const pts = drawing.pts;
        ctx.strokeStyle = C.accent;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        pts.forEach((p, i) => { const [x, y] = toPx(p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
        ctx.stroke();
        const [lx, ly] = toPx(pts[pts.length - 1]), [hx, hy] = toPx(drawing.hover);
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.setLineDash([]);
        pts.forEach((p, i) => {
          const [x, y] = toPx(p);
          ctx.fillStyle = i === 0 && pts.length >= 3 ? C.accent : C.text;
          ctx.fillRect(x - 4, y - 4, 8, 8);
        });
        if (pts.length >= 2) {
          const k = count({ type: 'polygon', pts: pts.concat([drawing.hover]) });
          shown = k;
        }
      } else {
        const g = state[tool].gate;
        gatePath(ctx, g, A);
        ctx.fillStyle = 'rgba(44, 201, 181, 0.10)';
        ctx.fill();
        ctx.strokeStyle = C.accent;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        handles(g).forEach(p => {
          const [x, y] = toPx(p);
          ctx.fillStyle = C.text;
          ctx.fillRect(x - 4, y - 4, 8, 8);
          ctx.strokeStyle = '#03060B';
          ctx.lineWidth = 1;
          ctx.strokeRect(x - 4.5, y - 4.5, 9, 9);
        });
        shown = count(g);
        const [a, , , d] = bbox(g);
        const [px, py] = toPx([a, d]);
        chip(ctx, `${(shown / N * 100).toFixed(1)}%`, px, py - 28 < A.y ? py + 6 : py - 28);
      }
      countEl.textContent = fmt(shown);
      pctEl.textContent = (shown / N * 100).toFixed(1) + '%';
    }
    function drawPreview(btn) {
      const c = $('canvas', btn), s = setup(c);
      if (!s) return;
      const { ctx, w, h } = s;
      const Ar = { x: 10, y: 34, w: w - 20, h: h - 44 };
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(densityLayer(Ar), Ar.x, Ar.y, Ar.w, Ar.h);
      gatePath(ctx, state[btn.dataset.tool].gate, Ar);
      ctx.fillStyle = 'rgba(44, 201, 181, 0.16)';
      ctx.fill();
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    /* history */
    function syncUndo() {
      const st = state[tool];
      undoBtn.setAttribute('aria-disabled', String(st.idx === 0 && !drawing));
      redoBtn.setAttribute('aria-disabled', String(st.idx >= st.hist.length - 1));
    }
    function commit(kind) {
      const st = state[tool], json = JSON.stringify(st.gate), now = performance.now();
      if (json === st.hist[st.idx]) return;
      if (kind === 'key' && st.lastKind === 'key' && now - st.lastT < 600 && st.idx > 0) st.hist[st.idx] = json;
      else {
        st.hist.length = st.idx + 1;
        st.hist.push(json);
        if (st.hist.length > 100) st.hist.shift();
        st.idx = st.hist.length - 1;
      }
      st.lastKind = kind;
      st.lastT = now;
      syncUndo();
    }
    function announce(prefix = '') {
      const k = count(state[tool].gate);
      live(`${prefix}${NAMES[tool]}: ${fmt(k)} events, ${(k / N * 100).toFixed(1)} percent of parent.`);
    }
    function undo() {
      if (drawing) { cancelPolygon(); return; }
      const st = state[tool];
      if (st.idx === 0) return;
      st.idx--;
      st.gate = JSON.parse(st.hist[st.idx]);
      st.lastKind = null;
      syncUndo(); schedule(draw); announce('Undo. ');
    }
    function redo() {
      const st = state[tool];
      if (st.idx >= st.hist.length - 1) return;
      st.idx++;
      st.gate = JSON.parse(st.hist[st.idx]);
      st.lastKind = null;
      syncUndo(); schedule(draw); announce('Redo. ');
    }
    undoBtn.addEventListener('click', undo);
    redoBtn.addEventListener('click', redo);

    /* polygon drawing */
    function hint() {
      if (drawing) hintEl.textContent = 'Click to add points. Click the first point, double-click or press Enter to close it. Escape cancels.';
      else if (tool === 'polygon') hintEl.textContent = 'Click outside the gate to start a new polygon. Drag the gate to move it, or a vertex to reshape it.';
      else hintEl.textContent = 'Drag on the plot to draw. Drag the gate to move it, or a handle to resize it.';
    }
    function closePolygon() {
      if (!drawing) return;
      const pts = drawing.pts;
      drawing = null;
      if (pts.length >= 3) {
        state[tool].gate = { type: 'polygon', pts: pts.map(p => [p[0], p[1]]) };
        commit('pointer');
        announce();
      }
      hint(); syncUndo(); schedule(draw);
    }
    function cancelPolygon() {
      if (!drawing) return;
      drawing = null;
      hint(); syncUndo(); schedule(draw);
    }

    /* pointer input */
    const localXY = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const fromXY = ([x, y]) => [clamp((x - A.x) / A.w, 0, 1), clamp(1 - (y - A.y) / A.h, 0, 1)];
    function hitHandle(g, x, y, tol) {
      let best = -1, bd = tol * tol;
      handles(g).forEach((p, i) => {
        const [hx, hy] = toPx(p), d = (hx - x) * (hx - x) + (hy - y) * (hy - y);
        if (d <= bd) { bd = d; best = i; }
      });
      return best;
    }
    function cursorFor(xy, p) {
      const g = state[tool].gate, hi = hitHandle(g, xy[0], xy[1], 10);
      if (hi >= 0) {
        if (g.type === 'rectangle') return hi % 2 ? 'nwse-resize' : 'nesw-resize';
        if (g.type === 'ellipse') return hi % 2 ? 'ns-resize' : 'ew-resize';
        return 'move';
      }
      return inside(g, p[0], p[1]) ? 'move' : 'crosshair';
    }
    // On touch screens, the page scrolls unless the finger lands on the gate or a handle.
    cv.addEventListener('touchstart', e => {
      if (!A || e.touches.length !== 1) return;
      const xy = localXY(e.touches[0]), p = fromXY(xy), g = state[tool].gate;
      if (drawing || hitHandle(g, xy[0], xy[1], 22) >= 0 || inside(g, p[0], p[1])) e.preventDefault();
    }, { passive: false });
    cv.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !A) return;
      const xy = localXY(e), p = fromXY(xy), tol = e.pointerType === 'mouse' ? 10 : 22;
      cv.focus({ preventScroll: true });
      e.preventDefault();
      if (drawing) {
        const pts = drawing.pts, f = toPx(pts[0]), l = toPx(pts[pts.length - 1]);
        if (pts.length >= 3 && Math.hypot(f[0] - xy[0], f[1] - xy[1]) <= tol + 2) { closePolygon(); return; }
        if (Math.hypot(l[0] - xy[0], l[1] - xy[1]) > 4) pts.push(p);
        drawing.hover = p;
        schedule(draw);
        return;
      }
      const g = state[tool].gate, hi = hitHandle(g, xy[0], xy[1], tol);
      if (hi >= 0) drag = { mode: 'handle', i: hi };
      else if (inside(g, p[0], p[1])) drag = { mode: 'move' };
      else if (tool === 'polygon') { drawing = { pts: [p], hover: p }; hint(); syncUndo(); schedule(draw); return; }
      else drag = { mode: 'draw' };
      Object.assign(drag, { start: p, orig: clone(g), id: e.pointerId, moved: false });
      try { cv.setPointerCapture(e.pointerId); } catch (_) { /* pointer already released */ }
    });
    cv.addEventListener('pointermove', e => {
      if (!A) return;
      const xy = localXY(e), p = fromXY(xy);
      if (drag && e.pointerId === drag.id) {
        const st = state[tool];
        drag.moved = true;
        if (drag.mode === 'move') st.gate = translate(drag.orig, p[0] - drag.start[0], p[1] - drag.start[1]);
        else if (drag.mode === 'handle') st.gate = dragHandle(drag.orig, drag.i, p);
        else st.gate = boxGate(tool, drag.start, p);
        schedule(draw);
        return;
      }
      if (drawing) { drawing.hover = p; schedule(draw); return; }
      if (e.pointerType === 'mouse') cv.style.cursor = cursorFor(xy, p);
    });
    function endDrag(e, cancel) {
      if (!drag || e.pointerId !== drag.id) return;
      const st = state[tool];
      if (cancel) st.gate = drag.orig;
      else if (drag.mode === 'draw') {
        const [a, b, c, d] = bbox(st.gate);
        if (!drag.moved || c - a < MIN || d - b < MIN) st.gate = drag.orig;
      }
      drag = null;
      commit('pointer');
      schedule(draw);
      if (!cancel) announce();
    }
    cv.addEventListener('pointerup', e => endDrag(e, false));
    cv.addEventListener('pointercancel', e => endDrag(e, true));
    cv.addEventListener('dblclick', e => { if (drawing) { e.preventDefault(); closePolygon(); } });

    /* keyboard */
    cv.addEventListener('keydown', e => {
      if (drawing) {
        if (e.key === 'Enter') { e.preventDefault(); closePolygon(); }
        else if (e.key === 'Escape') { e.preventDefault(); cancelPolygon(); }
        return;
      }
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (!dir || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const step = e.shiftKey ? 0.05 : 0.01, st = state[tool];
      st.gate = e.altKey ? grow(st.gate, dir[0] * step, dir[1] * step) : translate(st.gate, dir[0] * step, dir[1] * step);
      commit('key');
      schedule(draw);
      announce();
    });
    root.addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (k === 'y') { e.preventDefault(); redo(); }
    });

    /* tool carousel */
    function syncPreviews() {
      const i = TOOLS.indexOf(tool), others = [TOOLS[(i + 1) % 3], TOOLS[(i + 2) % 3]];
      previews.forEach((b, j) => {
        b.dataset.tool = others[j];
        $('.mono-label', b).textContent = SHORT[others[j]];
        b.setAttribute('aria-label', `Switch to ${NAMES[others[j]].toLowerCase()}`);
        schedule(() => drawPreview(b));
      });
    }
    function setTool(t) {
      if (t === tool) return;
      drawing = null;
      drag = null;
      tool = t;
      dots.forEach(d => d.setAttribute('aria-pressed', String(d.dataset.tool === t)));
      nameEl.textContent = NAMES[t];
      hint(); syncUndo(); syncPreviews();
      if (motionOK()) { active.classList.remove('is-sliding'); void active.offsetWidth; active.classList.add('is-sliding'); }
      schedule(draw);
      announce('Switched to ');
    }
    const shift = k => setTool(TOOLS[(TOOLS.indexOf(tool) + k + 3) % 3]);
    dots.forEach(d => d.addEventListener('click', () => setTool(d.dataset.tool)));
    previews.forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
    $('#gating-prev').addEventListener('click', () => shift(-1));
    $('#gating-next').addEventListener('click', () => shift(1));

    hint(); syncUndo(); syncPreviews();
    watch(cv, draw);
    previews.forEach(b => watch($('canvas', b), () => drawPreview(b)));
  }

  /* ================= demo 02: axis scales ================= */
  function initAxis(root) {
    const hc = $('#axis-hist'), pc = $('#axis-2d');
    const note = $('#axis-note'), activeName = $('#axis-active');
    const N = 8000, R = rng(42);
    const xv = new Float64Array(N), yv = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const u = R();
      if (u < 0.4) { xv[i] = 10 + 70 * gauss(R); yv[i] = Math.pow(10, 4.1 + 0.15 * gauss(R)); }
      else if (u < 0.7) { xv[i] = Math.pow(10, 2.65 + 0.2 * gauss(R)) + 60 * gauss(R); yv[i] = 50 + 70 * gauss(R); }
      else { xv[i] = Math.pow(10, 4.5 + 0.12 * gauss(R)); yv[i] = Math.pow(10, 3.2 + 0.2 * gauss(R)); }
    }
    const SC = {
      linear: x => (x + 2000) / (T_MAX + 2000),
      log: x => (x >= 1 ? Math.log10(x) / Math.log10(T_MAX) : -1),
      logicle: logicle(T_MAX, 0.5, 4.5, 0),
      arcsinh: arcsinh(T_MAX, 4.5, 1),
      // FlowJo Biex is approximated on this page with a Logicle curve (M 4.42, W 1.0).
      biex: logicle(T_MAX, 1.0, 4.42, 0)
    };
    const LABEL = { linear: 'Linear', log: 'Log', logicle: 'Logicle', arcsinh: 'ArcSinh', biex: 'FlowJo Biex' };
    const TICKS = {
      linear: [0, 50000, 100000, 150000, 200000, 250000].map(v => ({ p: SC.linear(v), l: v ? v / 1000 + 'K' : '0' })),
      log: [0, 1, 2, 3, 4, 5].map(e => ({ p: SC.log(Math.pow(10, e)), l: '10' + SUP[e] })),
      logicle: bioTicks(SC.logicle),
      arcsinh: bioTicks(SC.arcsinh),
      biex: bioTicks(SC.biex)
    };
    const yTicks = bioTicks(SC.logicle);
    const ypos = new Float32Array(N);
    for (let i = 0; i < N; i++) ypos[i] = SC.logicle(yv[i]);
    const cache = {};
    function posFor(s) {
      if (!cache[s]) {
        const a = new Float32Array(N), f = SC[s];
        // Hidden values (-1) slide off the left edge during the morph.
        for (let i = 0; i < N; i++) { const v = f(xv[i]); a[i] = v < 0 ? -0.08 : v; }
        cache[s] = a;
      }
      return cache[s];
    }
    const hiddenOnLog = (() => { let k = 0; for (let i = 0; i < N; i++) if (xv[i] <= 0) k++; return k; })();
    const NOTES = {
      linear: 'Linear: the negative and dim populations share the first few pixels of the axis.',
      log: `Values at or below zero are hidden on a log axis: ${fmt(hiddenOnLog)} of ${fmt(N)} synthetic events here.`,
      logicle: 'Logicle (T 262,144, W 0.5, M 4.5): close to linear around zero and logarithmic above it, so negative values stay on the plot.',
      arcsinh: 'ArcSinh (T 262,144, M 4.5, A 1): one inverse hyperbolic sine curve, linear near zero and logarithmic for large values.',
      biex: 'FlowJo Biex: this page approximates it with a Logicle curve (M 4.42, W 1.0), which widens the region around zero.'
    };

    let cur = 'logicle', prev = 'logicle', mix = 1, anim = 0;
    let from = posFor(cur), to = from;
    const xs = new Float32Array(from);
    const holder = {};

    function xTicks(A) {
      const g = xGap(A), now = thin(TICKS[cur], g);
      if (mix >= 1 || prev === cur) return now;
      return thin(TICKS[prev], g).map(t => ({ ...t, a: 1 - mix })).concat(now.map(t => ({ ...t, a: mix })));
    }
    function drawHist() {
      const s = setup(hc);
      if (!s) return;
      const { ctx, w, h } = s;
      const A = { x: 26, y: 10, w: w - 40, h: h - 10 - 40 };
      const B = clamp(Math.round(A.w / 4), 40, 160);
      let bins = new Float32Array(B);
      for (let i = 0; i < N; i++) { const x = xs[i]; if (x >= 0 && x <= 1) bins[Math.min(B - 1, (x * B) | 0)]++; }
      for (let pass = 0; pass < 2; pass++) {
        const o = new Float32Array(B);
        for (let i = 0; i < B; i++) o[i] = (bins[Math.max(0, i - 1)] + 2 * bins[i] + bins[Math.min(B - 1, i + 1)]) / 4;
        bins = o;
      }
      let max = 0;
      for (let i = 0; i < B; i++) max = Math.max(max, bins[i]);
      const base = A.y + A.h;
      ctx.beginPath();
      ctx.moveTo(A.x, base);
      for (let i = 0; i < B; i++) ctx.lineTo(A.x + (i + 0.5) / B * A.w, base - (max ? bins[i] / max : 0) * A.h * 0.92);
      ctx.lineTo(A.x + A.w, base);
      ctx.closePath();
      ctx.fillStyle = 'rgba(24, 195, 216, 0.18)';
      ctx.fill();
      ctx.strokeStyle = C.hist;
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
      plotAxes(ctx, A, xTicks(A), [], 'FL1-A', 'Count');
    }
    function draw2d() {
      const s = setup(pc);
      if (!s) return;
      const { ctx, w, h } = s;
      const A = { x: 52, y: 10, w: w - 66, h: h - 10 - 40 };
      drawDensity(ctx, A, xs, ypos, N, holder);
      plotAxes(ctx, A, xTicks(A), thin(yTicks, yGap(A)), 'FL1-A', 'FL2-A');
    }
    const redraw = () => { drawHist(); draw2d(); };

    function setScale(s) {
      if (s === cur) return;
      from = new Float32Array(xs);
      to = posFor(s);
      prev = cur;
      cur = s;
      note.textContent = NOTES[s];
      activeName.textContent = LABEL[s];
      $$('.caption-bar__names [data-name]', root).forEach(el => el.classList.toggle('is-active', el.dataset.name === s));
      cancelAnimationFrame(anim);
      const t0 = performance.now();
      const step = now => {
        const t = motionOK() ? clamp((now - t0) / 500, 0, 1) : 1;
        mix = ease(t);
        for (let i = 0; i < N; i++) xs[i] = from[i] + (to[i] - from[i]) * mix;
        redraw();
        anim = t < 1 ? requestAnimationFrame(step) : 0;
      };
      anim = requestAnimationFrame(step);
    }
    radioGroup($('#axis-seg'), b => setScale(b.dataset.scale));
    note.textContent = NOTES.logicle;
    $$('.caption-bar__names [data-name]', root).forEach(el => el.classList.toggle('is-active', el.dataset.name === 'logicle'));
    watch(hc, drawHist);
    watch(pc, draw2d);
  }

  /* ================= demo 03: compensation ================= */
  function initComp(root) {
    const before = $('#comp-before'), after = $('#comp-after');
    const slider = $('#comp-slider'), out = $('#comp-out');
    const pairLabel = $('#comp-pair-label'), hintEl = $('#comp-hint'), list = $('#comp-pairs');
    const live = liveWriter($('#comp-live'), 300);
    // True spillover per pair, in percent. The reverse spillover is fixed at 2%.
    const PAIRS = [
      { a: 'FL1', b: 'FL2', s: 18, r: 0, c: 1 },
      { a: 'FL2', b: 'FL3', s: 12, r: 1, c: 2 },
      { a: 'FL3', b: 'FL4', s: 26, r: 2, c: 3 }
    ];
    const SREV = 0.02, N = 6000;
    const tf = logicle(T_MAX, 1.0, 4.5, 0);
    const disp = x => Math.max(0.003, tf(x)); // pile values below the axis minimum on the edge, as plots do
    const NEG = 150;
    const vals = [5, 5, 5];
    let pi = 0;

    const data = PAIRS.map((P, k) => {
      const R = rng(900 + k);
      const o1 = new Float32Array(N), o2 = new Float32Array(N), d1 = new Float32Array(N), d2 = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const u = R();
        let t1, t2;
        if (u < 0.45) { t1 = NEG + 60 * gauss(R); t2 = NEG + 60 * gauss(R); }
        else if (u < 0.75) { t1 = Math.pow(10, 4.15 + 0.15 * gauss(R)); t2 = NEG + 60 * gauss(R); }
        else { t1 = NEG + 60 * gauss(R); t2 = Math.pow(10, 3.6 + 0.15 * gauss(R)); }
        let a = t1 + SREV * t2, b = P.s / 100 * t1 + t2;
        a += gauss(R) * (25 + 1.1 * Math.sqrt(Math.max(a, 0)));
        b += gauss(R) * (25 + 1.1 * Math.sqrt(Math.max(b, 0)));
        o1[i] = a; o2[i] = b;
        d1[i] = disp(a); d2[i] = disp(b);
      }
      return { o1, o2, d1, d2 };
    });
    const c1 = new Float32Array(N), c2 = new Float32Array(N);
    const ticks = bioTicks(tf);
    const hb = {}, ha = {};

    function plot(cv, xd, yd, holder, isAfter) {
      const s = setup(cv);
      if (!s) return;
      const { ctx, w, h } = s;
      const right = isAfter && getComputedStyle(list).position === 'absolute' ? list.offsetWidth + 20 : 16;
      const A = { x: 52, y: 46, w: Math.max(20, w - 52 - right), h: Math.max(20, h - 46 - 40) };
      drawDensity(ctx, A, xd, yd, N, holder);
      const P = PAIRS[pi];
      plotAxes(ctx, A, thin(ticks, xGap(A)), thin(ticks, yGap(A)), `${P.a}-A`, `${P.b}-A`);
      if (isAfter) {
        const y = Math.round(A.y + (1 - tf(NEG)) * A.h) + 0.5;
        ctx.strokeStyle = '#808790';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(A.x, y); ctx.lineTo(A.x + A.w, y); ctx.stroke();
        ctx.setLineDash([]);
        // Legend sits above the plot area so it never covers events.
        if (A.w >= 170) {
          ctx.font = `11px ${MONO}`;
          ctx.fillStyle = C.label;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          const lx = A.x + A.w, ly = A.y - 16;
          ctx.fillText('Negative level', lx, ly);
          const tw = ctx.measureText('Negative level').width;
          ctx.strokeStyle = '#808790';
          ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(lx - tw - 30, ly + 0.5); ctx.lineTo(lx - tw - 8, ly + 0.5); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }
    function drawBefore() { const D = data[pi]; plot(before, D.d1, D.d2, hb, false); }
    function drawAfter() {
      const D = data[pi], v = vals[pi] / 100, det = 1 - SREV * v;
      for (let i = 0; i < N; i++) {
        c1[i] = disp((D.o1[i] - SREV * D.o2[i]) / det);
        c2[i] = disp((D.o2[i] - v * D.o1[i]) / det);
      }
      plot(after, c1, c2, ha, true);
    }

    // Spillover matrix: rows are source channels, columns detectors. Three cells follow the slider.
    const M = [[1, null, 0.031, 0.004], [0.020, 1, null, 0.022], [0.006, 0.020, 1, null], [0.001, 0.003, 0.020, 1]];
    const tbody = $('#comp-matrix tbody');
    const cells = [];
    ['FL1', 'FL2', 'FL3', 'FL4'].forEach((name, r) => {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = name;
      tr.append(th);
      M[r].forEach((v, c) => {
        const td = document.createElement('td');
        if (v === null) cells[PAIRS.findIndex(P => P.r === r && P.c === c)] = td;
        else { td.textContent = v.toFixed(3); if (r === c) td.className = 'is-diag'; }
        tr.append(td);
      });
      tbody.append(tr);
    });

    function syncUI() {
      const v = vals[pi], P = PAIRS[pi];
      out.value = out.textContent = v.toFixed(1) + '%';
      slider.style.setProperty('--fill', (v / 40 * 100) + '%');
      slider.setAttribute('aria-valuetext', `${v.toFixed(1)} percent spillover from ${P.a} into ${P.b}`);
      pairLabel.textContent = `${P.a} into ${P.b}`;
      cells.forEach((td, k) => { td.textContent = (vals[k] / 100).toFixed(3); td.classList.toggle('is-edit', k === pi); });
    }
    function verdict() {
      const v = vals[pi], P = PAIRS[pi];
      let msg = `${v.toFixed(1)} percent spillover from ${P.a} into ${P.b}. `;
      if (Math.abs(v - P.s) <= 1) msg += 'This matches the spillover used to generate the data, so the positive population sits level.';
      else if (v < P.s) msg += 'The positive population still leans upward, so it is undercompensated.';
      else msg += 'The positive population now leans downward, so it is overcompensated.';
      return msg;
    }
    slider.addEventListener('input', () => { vals[pi] = Number(slider.value); syncUI(); schedule(drawAfter); });
    slider.addEventListener('change', () => live(verdict()));
    radioGroup(list, b => {
      pi = Number(b.dataset.pair);
      slider.value = String(vals[pi]);
      const P = PAIRS[pi];
      hintEl.textContent = `Drag the slider until the ${P.a}-positive population in the After plot sits level with the dashed line. The synthetic data was generated with a known spillover, so there is a right answer.`;
      syncUI();
      schedule(drawBefore);
      schedule(drawAfter);
      live(`Channel pair ${P.a} and ${P.b}. ${verdict()}`);
    });
    syncUI();
    watch(before, drawBefore);
    watch(after, drawAfter);
  }

  /* ================= demo 04: discovery ================= */
  function initDiscovery(root) {
    const mapCv = $('#disc-map'), methCv = $('#disc-methods');
    const markersEl = $('#disc-markers'), nameEl = $('#disc-name');
    const approveBtn = $('#disc-approve'), resetBtn = $('#disc-reset'), kids = $('#disc-tree-children');
    const live = liveWriter($('#disc-live'), 250);
    const MK = ['CD3', 'CD4', 'CD8', 'CD19'];
    // Six synthetic populations in a 2D layout, each with its own marker profile (0 to 1).
    const CL = [
      { cx: 0.30, cy: 0.42, sx: 0.12, sy: 0.035, rot: 0.5, n: 1700, m: [0.85, 0.80, 0.10, 0.05] },
      { cx: 0.54, cy: 0.18, sx: 0.045, sy: 0.04, rot: 0, n: 1000, m: [0.82, 0.10, 0.78, 0.06] },
      { cx: 0.78, cy: 0.76, sx: 0.05, sy: 0.05, rot: 0, n: 1000, m: [0.08, 0.06, 0.05, 0.88] },
      { cx: 0.24, cy: 0.80, sx: 0.06, sy: 0.05, rot: 0, n: 900, m: [0.10, 0.08, 0.07, 0.09] },
      { cx: 0.66, cy: 0.42, sx: 0.034, sy: 0.034, rot: 0, n: 550, m: [0.80, 0.12, 0.10, 0.06] },
      { cx: 0.76, cy: 0.49, sx: 0.032, sy: 0.032, rot: 0, n: 420, m: [0.84, 0.75, 0.72, 0.05] }
    ];
    const N = CL.reduce((s, c) => s + c.n, 0), R = rng(1234);
    const xs = new Float32Array(N), ys = new Float32Array(N), truth = new Uint8Array(N), mk = new Float32Array(N * 4);
    let n = 0;
    CL.forEach((c, k) => {
      const co = Math.cos(c.rot), si = Math.sin(c.rot);
      for (let i = 0; i < c.n; i++, n++) {
        const dx = c.sx * gauss(R), dy = c.sy * gauss(R);
        xs[n] = clamp(c.cx + dx * co - dy * si, 0.01, 0.99);
        ys[n] = clamp(c.cy + dx * si + dy * co, 0.01, 0.99);
        truth[n] = k;
        for (let j = 0; j < 4; j++) mk[n * 4 + j] = clamp(c.m[j] + 0.07 * gauss(R), 0, 1);
      }
    });

    // k-means: seeded k-means++ with Lloyd iterations, best of several restarts.
    function kmeans(k, seed) {
      let best = null, bestSSE = Infinity;
      for (let run = 0; run < 6; run++) {
        const r = rng(seed + run), cx = [], cy = [], d = new Float64Array(N);
        const i0 = (r() * N) | 0;
        cx.push(xs[i0]); cy.push(ys[i0]);
        while (cx.length < k) {
          let sum = 0;
          for (let i = 0; i < N; i++) {
            let m = Infinity;
            for (let j = 0; j < cx.length; j++) m = Math.min(m, (xs[i] - cx[j]) ** 2 + (ys[i] - cy[j]) ** 2);
            d[i] = m; sum += m;
          }
          let t = r() * sum, j = 0;
          for (; j < N - 1; j++) { t -= d[j]; if (t <= 0) break; }
          cx.push(xs[j]); cy.push(ys[j]);
        }
        const lab = new Uint8Array(N);
        let sse = 0;
        for (let it = 0; it < 30; it++) {
          sse = 0;
          for (let i = 0; i < N; i++) {
            let bj = 0, bd = Infinity;
            for (let j = 0; j < k; j++) { const dd = (xs[i] - cx[j]) ** 2 + (ys[i] - cy[j]) ** 2; if (dd < bd) { bd = dd; bj = j; } }
            lab[i] = bj; sse += bd;
          }
          const sx = new Float64Array(k), sy = new Float64Array(k), sn = new Float64Array(k);
          for (let i = 0; i < N; i++) { sx[lab[i]] += xs[i]; sy[lab[i]] += ys[i]; sn[lab[i]]++; }
          for (let j = 0; j < k; j++) if (sn[j]) { cx[j] = sx[j] / sn[j]; cy[j] = sy[j] / sn[j]; }
        }
        if (sse < bestSSE) { bestSSE = sse; best = lab; }
      }
      return best;
    }
    const LABELS = {
      flowsom: truth,
      phenograph: truth.map(l => (l === 5 ? 4 : l)), // graph clustering joins the two touching populations
      kmeans: kmeans(6, 77)
    };
    const METHOD = { flowsom: 'FlowSOM', phenograph: 'PhenoGraph', kmeans: 'k-means' };
    const PAL = [0.12, 0.3, 0.46, 0.62, 0.78, 0.97].map(cmap);

    // Per-method cluster summaries: size, marker means, name and a colour that follows the
    // majority true population so colours stay comparable between methods.
    const info = {};
    Object.keys(LABELS).forEach(m => {
      const L = LABELS[m];
      let k = 0;
      for (let i = 0; i < N; i++) k = Math.max(k, L[i] + 1);
      const list = [];
      for (let c = 0; c < k; c++) list.push({ n: 0, sum: [0, 0, 0, 0], votes: new Array(CL.length).fill(0) });
      for (let i = 0; i < N; i++) {
        const o = list[L[i]];
        o.n++;
        o.votes[truth[i]]++;
        for (let j = 0; j < 4; j++) o.sum[j] += mk[i * 4 + j];
      }
      const used = new Set();
      list.forEach(o => {
        o.mean = o.sum.map(s => (o.n ? s / o.n : 0));
        o.name = nameFor(o.mean);
      });
      list.map((o, i) => i).sort((a, b) => list[b].n - list[a].n).forEach(i => {
        const o = list[i], order = o.votes.map((v, j) => j).sort((a, b) => o.votes[b] - o.votes[a]);
        let pick = order.find(j => !used.has(j));
        if (pick == null) pick = PAL.findIndex((_, j) => !used.has(j));
        used.add(pick);
        o.color = PAL[pick];
      });
      info[m] = list;
    });
    function nameFor(m) {
      const pos = v => v > 0.5;
      const sign = (label, v) => label + (pos(v) ? '+' : '−');
      const [cd3, cd4, cd8, cd19] = m;
      if (!pos(cd3)) return pos(cd19) ? 'CD19+' : 'CD3− CD19−';
      if (pos(cd4) !== pos(cd8)) return pos(cd4) ? 'CD3+ CD4+' : 'CD3+ CD8+';
      return ['CD3+', sign('CD4', cd4), sign('CD8', cd8)].join(' ');
    }

    let method = 'flowsom', sel = -1;
    const approved = new Set();
    const lab = () => LABELS[method];

    function area(w, h) { return { x: 8, y: 8, w: w - 16, h: h - 16 }; }
    function drawMap() {
      const s = setup(mapCv);
      if (!s) return;
      const { ctx, w, h } = s, A = area(w, h), L = lab();
      ctx.fillStyle = sel < 0 ? 'rgba(128, 135, 144, 0.7)' : '#3D434B';
      for (let i = 0; i < N; i++) if (L[i] !== sel) ctx.fillRect(A.x + xs[i] * A.w - 0.8, A.y + (1 - ys[i]) * A.h - 0.8, 1.6, 1.6);
      if (sel >= 0) {
        ctx.fillStyle = C.accent;
        for (let i = 0; i < N; i++) if (L[i] === sel) ctx.fillRect(A.x + xs[i] * A.w - 0.9, A.y + (1 - ys[i]) * A.h - 0.9, 1.8, 1.8);
      }
    }
    function drawMethods() {
      const s = setup(methCv);
      if (!s) return;
      const { ctx, w, h } = s, A = area(w, h), L = lab(), list = info[method];
      list.forEach((o, c) => {
        ctx.fillStyle = o.color;
        ctx.globalAlpha = sel < 0 || sel === c ? 1 : 0.35;
        for (let i = 0; i < N; i++) if (L[i] === c) ctx.fillRect(A.x + xs[i] * A.w - 0.8, A.y + (1 - ys[i]) * A.h - 0.8, 1.6, 1.6);
      });
      ctx.globalAlpha = 1;
      ctx.font = `11px ${MONO}`;
      ctx.fillStyle = C.label;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`${list.length} clusters`, w - 10, 8);
    }

    markersEl.innerHTML = MK.map(m => `<div class="marker"><span>${m}</span><span class="marker__bar"><i></i></span><span class="marker__val">–</span></div>`).join('');
    const bars = $$('.marker__bar i', markersEl), valsEl = $$('.marker__val', markersEl);
    function syncPanel() {
      const o = sel >= 0 ? info[method][sel] : null;
      bars.forEach((b, j) => {
        const v = o ? o.mean[j] : 0;
        b.style.transform = `scaleX(${v.toFixed(3)})`;
        b.style.backgroundColor = cmap(v);
        valsEl[j].textContent = o ? v.toFixed(2) : '–';
      });
      nameEl.textContent = o ? o.name : 'Select a cluster';
      approveBtn.disabled = !o;
    }
    function redraw() { schedule(drawMap); schedule(drawMethods); }
    function select(c, say = true) {
      sel = c;
      syncPanel();
      redraw();
      if (say && c >= 0) {
        const o = info[method][c];
        live(`Cluster ${c + 1} of ${info[method].length} selected: ${o.name}, ${fmt(o.n)} events.`);
      }
    }

    mapCv.addEventListener('click', e => {
      const r = mapCv.getBoundingClientRect(), A = area(r.width, r.height);
      const x = e.clientX - r.left, y = e.clientY - r.top;
      let best = -1, bd = 18 * 18;
      for (let i = 0; i < N; i++) {
        const dx = A.x + xs[i] * A.w - x, dy = A.y + (1 - ys[i]) * A.h - y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0) select(lab()[best]);
    });
    mapCv.addEventListener('keydown', e => {
      const k = info[method].length;
      let next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (sel + 1) % k;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = sel < 0 ? k - 1 : (sel - 1 + k) % k;
      else if (e.key === 'Escape' && sel >= 0) { e.preventDefault(); select(-1, false); live('Selection cleared.'); return; }
      if (next == null) return;
      e.preventDefault();
      select(next);
    });

    const seg = radioGroup($('#disc-seg'), b => {
      const old = lab(), was = sel;
      method = b.dataset.method;
      if (was >= 0) {
        // Keep the selection on whichever new cluster holds most of the previously selected events.
        const L = lab(), votes = new Array(info[method].length).fill(0);
        for (let i = 0; i < N; i++) if (old[i] === was) votes[L[i]]++;
        sel = votes.indexOf(Math.max(...votes));
      }
      syncPanel();
      redraw();
      live(`${METHOD[method]}: ${info[method].length} clusters.${sel >= 0 ? ' Selected: ' + info[method][sel].name + '.' : ''}`);
    });

    approveBtn.addEventListener('click', () => {
      if (sel < 0) return;
      const o = info[method][sel];
      if (approved.has(o.name)) { live(`${o.name} is already in the gating tree.`); return; }
      approved.add(o.name);
      const li = document.createElement('li');
      li.className = 'is-new';
      const node = document.createElement('span');
      node.className = 'node';
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = o.color;
      node.append(sw, document.createTextNode(`${o.name} · ${fmt(o.n)}`));
      li.append(node);
      kids.append(li);
      live(`Added ${o.name}, ${fmt(o.n)} events, to the gating tree under Live singlets.`);
    });
    resetBtn.addEventListener('click', () => {
      approved.clear();
      kids.textContent = '';
      if (method !== 'flowsom') seg.set('flowsom');
      select(-1, false);
      live('Discovery demo reset.');
    });

    syncPanel();
    watch(mapCv, drawMap);
    watch(methCv, drawMethods);
  }

  /* ================= start ================= */
  function lazyDemos() {
    const demos = { gating: initGating, axis: initAxis, comp: initComp, discovery: initDiscovery };
    const start = el => {
      try { demos[el.dataset.demo](el); }
      catch (err) { console.error('StreamFLOW demo failed to start:', el.dataset.demo, err); }
    };
    const els = $$('[data-demo]');
    if (!('IntersectionObserver' in window)) { els.forEach(start); return; }
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      start(e.target);
    }), { rootMargin: '400px 0px' });
    els.forEach(el => io.observe(el));
  }

  initNav();
  initReveals();
  initFeatureIndex();
  initHero();
  lazyDemos();

  if (motionOK() && document.fonts && document.fonts.ready) {
    let done = false;
    const go = () => { if (!done) { done = true; heroEntrance(); } };
    document.fonts.ready.then(go);
    setTimeout(go, 600);
  } else {
    heroEntrance();
  }
})();
