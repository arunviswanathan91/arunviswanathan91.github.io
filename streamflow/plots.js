/* StreamFLOW site: results drawn the way the app draws data. Every plot reads a JSON or binary file in data/,
   written from the validation results by a script; nothing here is simulated. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const text = (p, a, t) => { const e = el('text', a, p); e.textContent = t; return e; };
  const int = v => Math.round(v).toLocaleString('en-US');
  const pct = (v, d) => (v * 100).toFixed(d == null ? 1 : d) + '%';
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const base = document.currentScript.src.replace(/plots\.js.*$/, 'data/');
  const cache = {};
  const load = f => cache[f] || (cache[f] = fetch(base + f).catch(() => new Promise(ok => setTimeout(ok, 800)).then(() => fetch(base + f))).then(r => { if (!r.ok) throw new Error(f); return f.endsWith('.bin') ? r.arrayBuffer() : r.json(); }));
  const forget = f => { delete cache[f]; };

  // one tab stop for a set of choices; arrow keys move between them
  function radios(btns, pick) {
    const set = (b, focus) => { btns.forEach(o => { o.setAttribute('aria-checked', o === b); o.tabIndex = o === b ? 0 : -1; }); if (focus) b.focus(); pick(b); };
    btns.forEach((b, i) => {
      b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1;
      b.onclick = () => set(b);
      b.onkeydown = e => { const q = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!q) return; e.preventDefault(); set(btns[(i + q + btns.length) % btns.length], true); };
    });
  }

  // ---------- one tooltip for every plot ----------
  let tip;
  function showTip(html, x, y) {
    if (!tip) { tip = document.createElement('div'); tip.className = 'chart-tip'; tip.setAttribute('role', 'status'); document.body.appendChild(tip); }
    tip.innerHTML = html; tip.hidden = false;
    const b = tip.getBoundingClientRect(), w = document.documentElement.clientWidth;
    tip.style.left = Math.max(8, Math.min(x + 14, w - b.width - 8)) + window.scrollX + 'px';
    tip.style.top = (y - b.height - 12 < 8 ? y + 16 : y - b.height - 12) + window.scrollY + 'px';
  }
  const hideTip = () => { if (tip) tip.hidden = true; };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });

  // nearest-dot hover and arrow-key reading for a scatter: one tab stop, not hundreds
  function reader(svg, dots, W) {
    const ring = el('circle', { r: 8, class: 'p-ring', visibility: 'hidden' }, svg);
    let at = -1;
    const pick = (i, cx, cy) => {
      at = i; const d = dots[i];
      ring.setAttribute('cx', d.x); ring.setAttribute('cy', d.y); ring.setAttribute('visibility', 'visible');
      const b = svg.getBoundingClientRect(), k = b.width / W;
      showTip(d.html(), cx == null ? b.left + d.x * k : cx, cy == null ? b.top + d.y * k : cy);
    };
    const clear = () => { ring.setAttribute('visibility', 'hidden'); hideTip(); };
    svg.addEventListener('pointermove', e => {
      const b = svg.getBoundingClientRect(), k = W / b.width, x = (e.clientX - b.left) * k, y = (e.clientY - b.top) * k;
      let best = -1, bd = 26 * 26;
      dots.forEach((d, i) => { const q = (d.x - x) ** 2 + (d.y - y) ** 2; if (q < bd) { bd = q; best = i; } });
      if (best < 0) clear(); else pick(best, e.clientX, e.clientY);
    });
    svg.addEventListener('pointerleave', clear);
    svg.setAttribute('tabindex', '0');
    svg.addEventListener('keydown', e => {
      const s = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!s) return; e.preventDefault(); pick((at + s + dots.length) % dots.length);
    });
    svg.addEventListener('blur', clear);
    svg.addEventListener('focus', () => { if (svg.matches(':focus-visible')) pick(at < 0 ? 0 : at); });
    return { clear };
  }
  // drawn at its real width, so the lettering keeps its size on a phone
  const fit = (fig, max) => Math.max(230, Math.min(max, Math.floor($('.plot', fig).clientWidth) || max));
  function frame(host, W, H, label) {
    host.textContent = '';
    return el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'application', 'aria-roledescription': 'plot', 'aria-label': label }, host);
  }

  // the same values as a list, written only when somebody opens it
  function asList(fig, dots, name) {
    if ($('.dotlist', fig)) return;
    const d = document.createElement('details'); d.className = 'more dotlist';
    d.innerHTML = `<summary>${name}</summary><ul tabindex="0" aria-label="${name}"></ul>`;
    d.addEventListener('toggle', () => { const u = $('ul', d); if (d.open && !u.firstChild) u.innerHTML = dots.map(q => '<li>' + q.html().replace(/<br>/g, '. ').replace(/<[^>]+>/g, '') + '</li>').join(''); });
    fig.appendChild(d);
  }

  // ---------- QC: each dot is one file, the pass rule is a gate ----------
  const FAULT = { clog: 'Clog', bubble: 'Air bubble', carryover: 'Carry-over', coincide: 'Coincidence', debris: 'Debris', laserdip: 'Laser dip', laserdrift: 'Laser drift, harmless', pmtstep: 'Gain step', warmup: 'Warm-up', settling: 'Settling, harmless', stop: 'Complete stop, no bad events' };
  const nameFault = f => FAULT[f] || (f.charAt(0).toUpperCase() + f.slice(1).replace(/_/g, ' '));
  async function qc(fig) {
    const D = await load('qc.json'), host = $('.plot', fig);
    const W = fit(fig, 640), H = Math.round(W * .62) + 142, m = { l: 62, r: 18, t: 34, b: 118 }, x0 = m.l, x1 = W - m.r, y0 = H - m.b, y1 = m.t;
    const sx = v => x0 + Math.sqrt(Math.min(1, Math.max(0, v))) * (x1 - x0), sy = v => y0 - v * (y0 - y1);
    const strip = y0 + 56;
    const svg = frame(host, W, H, 'Each dot is one benchmark file: share of good events lost against share of the fault caught, with the pass rule drawn as a gate. Arrow keys read the dots.');
    el('rect', { x: x0, y: y1, width: x1 - x0, height: y0 - y1, class: 'p-field' }, svg);
    el('rect', { x: x0, y: strip - 14, width: x1 - x0, height: 28, class: 'p-field' }, svg);
    [0, .01, .05, .1, .25, .5, 1].filter(v => W > 480 || v !== .1).forEach(v => {
      el('line', { x1: sx(v), x2: sx(v), y1: y0, y2: y0 + 5, class: 'p-tick' }, svg);
      text(svg, { x: sx(v), y: y0 + 20, class: 'tick', 'text-anchor': 'middle' }, pct(v, 0));
    });
    [0, .2, .4, .6, .8, 1].forEach(v => {
      el('line', { x1: x0 - 5, x2: x0, y1: sy(v), y2: sy(v), class: 'p-tick' }, svg);
      text(svg, { x: x0 - 10, y: sy(v) + 4, class: 'tick', 'text-anchor': 'end' }, pct(v, 0));
    });
    text(svg, { x: (x0 + x1) / 2, y: strip + 40, class: 'p-axis', 'text-anchor': 'middle' }, 'Good events lost');
    text(svg, { x: 15, y: (y0 + y1) / 2, class: 'p-axis', 'text-anchor': 'middle', transform: `rotate(-90 15 ${(y0 + y1) / 2})` }, 'Fault events caught');
    text(svg, { x: x1 - 8, y: strip + 5, class: 'p-in', 'text-anchor': 'end' }, 'No real fault in the file');
    const trails = el('g', {}, svg), layer = el('g', {}, svg);
    const gate = (a, b, c, d) => el('rect', { x: a, y: b, width: c - a, height: d - b, class: 'p-gate' }, svg);
    gate(x0, y1, sx(.05), sy(.8)); gate(x0, strip - 14, sx(.05), strip + 14);
    const tag = text(svg, { x: x0, y: y1 - 12, class: 'p-gatehead' }, '');

    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - .5;
    const dots = D.files.map((f, i) => {
      const n = el('circle', { r: 3.6, class: 'p-dot' }, layer);
      const d = { x: 0, y: 0, n, jx: rnd() * 7, jy: rnd() * 9, html: () => {
        const [c, l] = D.methods[cur].v[i] || [];
        return `<strong>${nameFault(D.faults[f[1]])}</strong>${f[2] ? ', grade ' + f[2] : ''}<br>${f[3] ? 'No real fault in this file' : 'Caught ' + pct(c, 0) + ' of it'}<br>Lost ${pct(l)} of the good events<br><span>${D.hosts[f[0]]}</span>`;
      } };
      return d;
    });
    let cur = fig.dataset.at ? +fig.dataset.at : 0, raf, wasIn = [];
    const good = (f, v) => v && v[1] <= .05 && (f[3] || v[0] >= .8);
    function set(k, still) {
      cur = k; fig.dataset.at = k; const M = D.methods[k]; let n = 0, tot = 0;
      const from = dots.map(d => [d.x, d.y]);
      const to = D.files.map((f, i) => {
        const v = M.v[i]; if (!v) return null; tot++; if (good(f, v)) n++;
        // a small shift keeps equal results apart, and never carries a dot across the gate
        const inX = v[1] <= .05, inY = v[0] >= .8, gx = sx(.05), gy = sy(.8);
        const x = Math.max(inX ? x0 + 6 : gx + 6, Math.min(inX ? gx - 6 : x1 - 5, sx(v[1]) + dots[i].jx));
        return [x, f[3] ? strip + dots[i].jy : Math.max(inY ? y1 + 6 : gy + 6, Math.min(inY ? gy - 6 : y0 - 5, sy(v[0]) + dots[i].jy))];
      });
      // equal results would sit on one spot: each dot takes the nearest free place inside its own region
      const taken = [];
      D.files.map((f, i) => i).sort((a, b) => M.v[b] && M.v[a] ? M.v[a][1] - M.v[b][1] : 0).forEach(i => {
        const q = to[i], f = D.files[i], v = M.v[i]; if (!q) return;
        const inX = v[1] <= .05, inY = v[0] >= .8, xa = inX ? x0 + 5 : sx(.05) + 6, xb = inX ? sx(.05) - 6 : x1 - 4, ya = f[3] ? strip - 10 : inY ? y1 + 5 : sy(.8) + 6, yb = f[3] ? strip + 10 : inY ? sy(.8) - 6 : y0 - 5;
        let best = q, bd = -1;
        for (let a = 0; a < 90; a++) {
          const rr = 1.7 * Math.sqrt(a), x = q[0] + rr * Math.cos(a * 2.4), y = q[1] + rr * Math.sin(a * 2.4);
          if (x < xa || x > xb || y < ya || y > yb) continue;
          let m2 = 1e9; for (const t of taken) { const e = (t[0] - x) ** 2 + (t[1] - y) ** 2; if (e < m2) m2 = e; }
          if (m2 >= 27) { best = [x, y]; break; }
          if (m2 > bd) { bd = m2; best = [x, y]; }
        }
        to[i] = best; taken.push(best);
      });
      // dots that fall out of the gate leave a short trail
      const nowIn = D.files.map((f, i) => good(f, M.v[i]));
      trails.textContent = ''; const trail = [];
      if (!still && !calm.matches) dots.forEach((d, i) => { if (wasIn[i] && !nowIn[i] && to[i]) trail[i] = el('line', { x1: from[i][0], y1: from[i][1], x2: from[i][0], y2: from[i][1], class: 'p-trail' }, trails); });
      trails.style.setProperty('--trail', Math.max(.03, Math.min(.2, 4 / (trails.childNodes.length || 1))));
      wasIn = nowIn;
      dots.forEach((d, i) => { const v = M.v[i]; d.n.setAttribute('visibility', v ? 'visible' : 'hidden'); d.n.setAttribute('class', 'p-dot' + (good(D.files[i], v) ? ' p-dot--in' : '')); });
      tag.textContent = `${pct(n / tot)} in the gate: ${n} of ${tot} files handled well`;
      $$('[data-m]', fig).forEach(b => { const on = Number(b.dataset.m) === k; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
      const note = $('[data-note]', fig); if (note) note.textContent = M.note || '';
      cancelAnimationFrame(raf);
      const put = q => dots.forEach((d, i) => { if (!to[i]) { d.x = d.y = -99; return; } d.x = from[i][0] + (to[i][0] - from[i][0]) * q; d.y = from[i][1] + (to[i][1] - from[i][1]) * q; d.n.setAttribute('cx', d.x); d.n.setAttribute('cy', d.y); if (trail[i]) { trail[i].setAttribute('x2', d.x); trail[i].setAttribute('y2', d.y); } });
      if (still || calm.matches) return put(1);
      const t0 = performance.now(), go = t => { const q = Math.min(1, (t - t0) / 520); put(1 - Math.pow(1 - q, 4)); if (q < 1) raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go);
    }
    const bar = $('[data-methods]', fig); bar.textContent = '';
    D.methods.forEach((M, i) => {
      const ok = D.files.filter((f, j) => good(f, M.v[j])).length, tot = M.v.filter(Boolean).length;
      const b = document.createElement('button'); b.type = 'button'; b.dataset.m = i; b.setAttribute('role', 'radio');
      b.innerHTML = `<span>${M.name}</span><span class="pick__n">${pct(ok / tot, 0)}</span><i style="--v:${ok / tot}"></i>`;
      b.addEventListener('click', () => set(i));
      bar.appendChild(b);
    });
    bar.onkeydown = e => { const s = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!s) return; e.preventDefault(); const k = (cur + s + D.methods.length) % D.methods.length; set(k); $(`[data-m="${k}"]`, bar).focus(); };
    set(cur, true); reader(svg, dots, W);
    // a fault in the table rings its own files in the plot
    let held = -1;
    const ring = k => { fig.classList.toggle('is-ringed', k >= 0); dots.forEach((d, i) => d.n.classList.toggle('p-dot--ringed', D.files[i][1] === k)); };
    $$('#qc-faults [data-fault]').forEach(b => {
      const k = +b.dataset.fault, tr = b.closest('tr');
      tr.onpointerenter = () => ring(k); tr.onpointerleave = () => ring(held);
      b.onclick = () => { held = held === k ? -1 : k; $$('#qc-faults [data-fault]').forEach(o => o.setAttribute('aria-pressed', +o.dataset.fault === held)); ring(held); const q = svg.getBoundingClientRect(); if (held >= 0 && q.bottom < 160) svg.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'center' }); };
    });
    const set0 = set; set = (k, still) => { set0(k, still); ring(held); };
  }
  // ---------- untouched runs: what each method takes when nothing was planted ----------
  async function clean(fig) {
    const D = await load('clean.json'), W = fit(fig, 700), m = { l: W < 480 ? 92 : 132, r: 20, t: 10, b: 50 }, rh = 62, H = m.t + m.b + rh * D.methods.length, hi = 70;
    const sx = v => m.l + v / hi * (W - m.l - m.r);
    const svg = frame($('.plot', fig), W, H, 'Share of events each method removes from 12 untouched runs. Arrow keys read the dots.');
    [0, 20, 40, 60].forEach(v => { el('line', { x1: sx(v), x2: sx(v), y1: m.t, y2: H - m.b, class: 'grid' }, svg); text(svg, { x: sx(v), y: H - m.b + 20, class: 'tick', 'text-anchor': 'middle' }, v + '%'); });
    text(svg, { x: (m.l + W - m.r) / 2, y: H - 8, class: 'p-axis', 'text-anchor': 'middle' }, 'Events removed');
    const dots = [];
    D.methods.forEach((M, k) => {
      const y = m.t + rh * (k + .5), q = M.v.slice().sort((a, b) => a - b), md = (q[5] + q[6]) / 2, put = [];
      text(svg, { x: m.l - 14, y: y + 5, class: 'cat', 'text-anchor': 'end' }, M.name);
      el('line', { x1: sx(md), x2: sx(md), y1: y - 24, y2: y + 24, class: 'p-med' }, svg);
      M.v.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).forEach(([v, i]) => {
        const x = sx(v); let dy = 0, n = 0; while (put.some(p => Math.hypot(p[0] - x, p[1] - dy) < 8.5) && n < 9) { n++; dy = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 4.4; }
        put.push([x, dy]); el('circle', { cx: x, cy: y + dy, r: 5, class: 'p-dot ' + (k ? 'p-dot--ctx' : 'p-dot--in') }, svg);
        dots.push({ x, y: y + dy, html: () => `<strong>${M.name}</strong><br>Removes ${v.toFixed(1)}% of this run<br><span>${D.runs[i]}</span>` });
      });
    });
    reader(svg, dots, W);
  }

  // ---------- reading speed: one dot per file, both axes milliseconds ----------
  async function read(fig) {
    const D = await load('read.json'), W = fit(fig, 620), H = Math.round(W * .74) + 26, m = { l: 72, r: 16, t: 14, b: 54 }, ms = v => v < 1000 ? v + ' ms' : '1 s';
    const lo = 1, hi = 1000, L = Math.log10, sx = v => m.l + (L(v) - L(lo)) / (L(hi) - L(lo)) * (W - m.l - m.r), sy = v => H - m.b - (L(v) - L(lo)) / (L(hi) - L(lo)) * (H - m.t - m.b);
    const svg = frame($('.plot', fig), W, H, 'Time to read each of 209 files: FlowIO against StreamFLOW, in milliseconds. Arrow keys read the dots.');
    el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, class: 'p-field' }, svg);
    [1, 10, 100, 1000].forEach(v => { text(svg, { x: sx(v), y: H - m.b + 20, class: 'tick', 'text-anchor': 'middle' }, ms(v)); text(svg, { x: m.l - 8, y: sy(v) + 4, class: 'tick', 'text-anchor': 'end' }, ms(v)); el('line', { x1: sx(v), x2: sx(v), y1: H - m.b, y2: H - m.b + 5, class: 'p-tick' }, svg); el('line', { x1: m.l - 5, x2: m.l, y1: sy(v), y2: sy(v), class: 'p-tick' }, svg); });
    el('line', { x1: sx(lo), y1: sy(lo), x2: sx(hi), y2: sy(hi), class: 'p-ref' }, svg);
    text(svg, { x: m.l + 12, y: m.t + 22, class: 'p-in' }, 'StreamFLOW slower');
    text(svg, { x: W - m.r - 12, y: H - m.b - 12, class: 'p-in', 'text-anchor': 'end' }, 'StreamFLOW faster');
    text(svg, { x: (m.l + W - m.r) / 2, y: H - 8, class: 'p-axis', 'text-anchor': 'middle' }, 'FlowIO');
    text(svg, { x: 14, y: (H - m.b + m.t) / 2, class: 'p-axis', 'text-anchor': 'middle', transform: `rotate(-90 14 ${(H - m.b + m.t) / 2})` }, 'StreamFLOW');
    const src = { Spasic: 'PBMC and bone marrow, spectral', RepOD: '17-colour PBMC, spectral', FlowKit: '8-colour T cells', Donor: 'Seven donors, B cells' };
    const dots = D.map(r => { const x = sx(r[2]), y = sy(r[3]); el('circle', { cx: x, cy: y, r: 4, class: 'p-dot' + (r[3] < r[2] ? ' p-dot--in' : '') }, svg); return { x, y, html: () => `<strong>${r[1]}</strong><br>StreamFLOW ${r[3].toFixed(1)} ms, FlowIO ${r[2].toFixed(1)} ms<br>${int(r[4])} events × ${r[5]} channels, bit-identical<br><span>${src[r[0]]}</span>` }; });
    reader(svg, dots, W); asList(fig, dots, 'Every file as a list');
  }

  // ---------- agent against expert: precision and recall per gate and tube ----------
  async function agent(fig) {
    const D = await load('agent.json'), W = fit(fig, 620), H = Math.round(W * .74) + 26, m = { l: 62, r: 20, t: 20, b: 54 }, lo = .7, hi = 1.005;
    const sx = v => m.l + (v - lo) / (hi - lo) * (W - m.l - m.r), sy = v => H - m.b - (v - lo) / (hi - lo) * (H - m.t - m.b);
    const svg = frame($('.plot', fig), W, H, 'Agent gates against the expert’s, 5 gates in 3 tubes: share of the agent’s cells that are right against share of the expert’s cells found. Arrow keys read the dots.');
    el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, class: 'p-field' }, svg);
    [.7, .8, .9, 1].forEach(v => { text(svg, { x: sx(v), y: H - m.b + 20, class: 'tick', 'text-anchor': 'middle' }, pct(v, 0)); text(svg, { x: m.l - 8, y: sy(v) + 4, class: 'tick', 'text-anchor': 'end' }, pct(v, 0)); });
    [.85, .9, .95].forEach(f => { const p = []; for (let x = f / (2 - f) + 1e-6; x <= 1.0001; x += .002) { const y = f * x / (2 * x - f); if (y <= 1.0001 && y >= lo && x >= lo) p.push((p.length ? 'L' : 'M') + sx(x).toFixed(1) + ' ' + sy(y).toFixed(1)); } if (p.length) { el('path', { d: p.join(''), class: 'p-ref' }, svg); const y = f / (2 - f); if (y >= lo && (W > 480 || f < .95)) text(svg, { x: sx(1) - 6, y: sy(y) + 14, class: 'p-in', 'text-anchor': 'end' }, 'F1 ' + f); } });
    text(svg, { x: (m.l + W - m.r) / 2, y: H - 8, class: 'p-axis', 'text-anchor': 'middle' }, 'Agent’s cells that the expert has too');
    text(svg, { x: 14, y: (H - m.b + m.t) / 2, class: 'p-axis', 'text-anchor': 'middle', transform: `rotate(-90 14 ${(H - m.b + m.t) / 2})` }, 'Expert’s cells found');
    const by = {};
    const dots = D.map(r => { const x = sx(r[2]), y = sy(r[3]); el('circle', { cx: x, cy: y, r: 5.5, class: 'p-dot p-dot--in' }, svg); (by[r[1]] = by[r[1]] || []).push([x, y]); return { x, y, html: () => `<strong>${r[1]}</strong>, tube ${r[0].split('_')[0]}<br>F1 ${r[4].toFixed(3)}<br>${pct(r[2])} of its cells right, ${pct(r[3])} of the expert’s found<br><span>${int(r[5])} cells; expert ${int(r[6])}</span>` }; });
    const put = { Singlets: [-14, 5, 'end'], Live: [0, 24, 'middle'], CD3: [18, 5, 'start'], CD4: [-20, 22, 'middle'], CD8: [-16, 5, 'end'] };
    Object.keys(by).forEach(k => { const a = by[k], q = put[k] || [10, 4, 'start'], mx = a.reduce((s, p) => s + p[0], 0) / a.length, my = a.reduce((s, p) => s + p[1], 0) / a.length; text(svg, { x: mx + q[0], y: my + q[1], class: 'p-name', 'text-anchor': q[2] }, k + (/^CD/.test(k) ? '+' : '')); });
    reader(svg, dots, W);
  }

  // ---------- leave-people-out: one dot per person the model never saw ----------
  async function donors(fig) {
    const D = await load('donors.json'), W = fit(fig, 760), H = 250, m = { l: 76, r: 24, t: 12, b: 50 }, kinds = ['Contact', 'Buccal', 'Vaginal'];
    const sx = v => m.l + v * (W - m.l - m.r), rh = (H - m.t - m.b) / 3;
    const svg = frame($('.plot', fig), W, H, 'Share of each person’s cells named correctly by a model that never saw that person. Arrow keys read the dots.');
    [0, .25, .5, .75, 1].forEach(v => { el('line', { x1: sx(v), x2: sx(v), y1: m.t, y2: H - m.b, class: 'grid' }, svg); text(svg, { x: sx(v), y: H - m.b + 20, class: 'tick', 'text-anchor': 'middle' }, pct(v, 0)); });
    el('line', { x1: sx(1 / 3), x2: sx(1 / 3), y1: m.t, y2: H - m.b, class: 'p-ref' }, svg);
    text(svg, { x: sx(1 / 3) + 6, y: m.t + 11, class: 'p-in' }, 'guessing');
    text(svg, { x: (m.l + W - m.r) / 2, y: H - 8, class: 'p-axis', 'text-anchor': 'middle' }, 'Cells of that person named correctly');
    const dots = [];
    kinds.forEach((k, i) => {
      const y = m.t + rh * (i + .5); text(svg, { x: m.l - 12, y: y + 4, class: 'cat', 'text-anchor': 'end' }, k);
      [['classical', -8, 'p-dot p-dot--ctx'], ['deep', 10, 'p-dot p-dot--in']].forEach(([w, dy, c]) => D[w].filter(r => r[2] === k).forEach(r => {
        const x = sx(r[4] / r[3]), yy = y + dy; el('circle', { cx: x, cy: yy, r: 5, class: c }, svg);
        const n = { Buccal: r[5], Contact: r[6], Vaginal: r[7] }, wrong = kinds.filter(q => q !== k).sort((a, b) => n[b] - n[a])[0];
        dots.push({ x, y: yy, html: () => `<strong>${k}, one person</strong><br>${int(r[4])} of ${int(r[3])} cells right (${pct(r[4] / r[3], 0)})<br>${n[wrong] ? 'Most errors called ' + wrong.toLowerCase() : 'No errors'}<br><span>${w === 'deep' ? 'Deep network' : 'Features and random forest'}</span>` });
      }));
    });
    reader(svg, dots, W); asList(fig, dots, 'Every person as a list');
  }

  // ---------- 24,000 real T cells and a gate the visitor draws ----------
  async function tcells(fig) {
    const [J, B] = await Promise.all([load('tcells.json'), load('tcells.bin')]);
    const N = B.byteLength / 5, q = new DataView(B), X = new Float32Array(N), Y = new Float32Array(N), lab = new Uint8Array(B, 4 * N, N);
    for (let i = 0; i < N; i++) { X[i] = q.getUint16(2 * i, true) / 65535 * 1.1; Y[i] = q.getUint16(2 * N + 2 * i, true) / 65535 * 1.1; }
    const cv = $('canvas', fig), g = cv.getContext('2d'), lo = .1, hi = .95;
    let S = 0, P, F, dpr, pic, target = 'cd4', others = { expert: false, agent: false };
    const SX = v => P + (v - lo) / (hi - lo) * F, SY = v => 8 + F - (v - lo) / (hi - lo) * F, IX = x => lo + (x - P) / F * (hi - lo), IY = y => lo + (8 + F - y) / F * (hi - lo);
    // it starts loose, so there is something to improve
    const start = { cd4: [[.3, .13], [.9, .13], [.9, .6], [.3, .6]], cd8: [[.13, .27], [.56, .27], [.56, .88], [.13, .88]] };
    const copy = q => q.map(p => p.slice()), gates = { cd4: copy(start.cd4), cd8: copy(start.cd8) }, mine = { cd4: false, cd8: false }, past = [], traced = { expert: 1, agent: 1 }; let marked = 1;
    let gate = gates.cd4, drag = null, keyed = 0, share = 0, dens = null; const me = new Uint8Array(N);
    const remember = () => { past.push([target, copy(gate), mine[target]]); if (past.length > 100) past.shift(); };
    const setGate = q => { gate = gates[target] = q; };
    const ramp = t => { const c = [[0, 0, 190], [0, 110, 255], [0, 205, 220], [40, 205, 70], [235, 225, 30], [250, 130, 10], [215, 10, 10]], f = Math.max(0, Math.min(.9999, t)) * 6, i = f | 0, u = f - i; return c[i].map((a, k) => a + (c[i + 1][k] - a) * u); };
    function density() {
      const G = 150, d = new Float32Array(G * G), s = new Float32Array(G * G), ix = v => Math.max(0, Math.min(G - 1, ((v - lo) / (hi - lo) * G) | 0));
      for (let i = 0; i < N; i++) d[ix(Y[i]) * G + ix(X[i])]++;
      const K = [1, 6, 15, 20, 15, 6, 1], t = new Float32Array(G * G);
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { let a = 0; for (let k = -3; k <= 3; k++) { const u = x + k; if (u >= 0 && u < G) a += d[y * G + u] * K[k + 3]; } t[y * G + x] = a; }
      let mx = 0; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { let a = 0; for (let k = -3; k <= 3; k++) { const u = y + k; if (u >= 0 && u < G) a += t[u * G + x] * K[k + 3]; } s[y * G + x] = a; if (a > mx) mx = a; }
      return { s, mx, ix, G };
    }
    function paint(upto) {
      const { s, mx, ix, G } = dens || (dens = density());
      pic = document.createElement('canvas'); pic.width = pic.height = Math.round(F * dpr);
      const c = pic.getContext('2d'), W = pic.width, im = c.createImageData(W, W); im.data.fill(255);
      const r = dpr > 1.4 ? 1 : 0;
      for (let i = 0; i < upto; i++) {
        const px = ((X[i] - lo) / (hi - lo) * W) | 0, py = W - 1 - (((Y[i] - lo) / (hi - lo) * W) | 0); if (px < 0 || py < 0 || px >= W || py >= W) continue;
        const a = ramp(Math.pow(s[ix(Y[i]) * G + ix(X[i])] / mx, .42));
        for (let dy = 0; dy <= r; dy++) for (let dx = 0; dx <= r; dx++) { const o = (Math.min(W - 1, py + dy) * W + Math.min(W - 1, px + dx)) * 4; im.data[o] = a[0]; im.data[o + 1] = a[1]; im.data[o + 2] = a[2]; }
      }
      c.putImageData(im, 0, 0);
    }
    // the first q of an outline's length, for tracing it
    const part = (p, q) => { if (q >= 1) return p; const c = p.concat([p[0]]), L = c.slice(1).map((b, i) => Math.hypot(b[0] - c[i][0], b[1] - c[i][1])); let left = L.reduce((a, b) => a + b, 0) * q; const o = [c[0]]; for (let i = 0; i < L.length; i++) { if (left <= L[i]) { const u = left / (L[i] || 1); o.push([c[i][0] + (c[i + 1][0] - c[i][0]) * u, c[i][1] + (c[i + 1][1] - c[i][1]) * u]); break; } o.push(c[i + 1]); left -= L[i]; } return o; };
    const poly = (p, close) => { g.beginPath(); p.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](SX(v[0]), SY(v[1]))); if (close !== false) g.closePath(); };
    function draw() {
      const css = getComputedStyle(fig), ink = css.getPropertyValue('--text'), mut = css.getPropertyValue('--muted');
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, S, S + 4);
      g.drawImage(pic, P, 8, F, F); g.strokeStyle = '#6C6860'; g.lineWidth = 1; g.strokeRect(P + .5, 8.5, F - 1, F - 1);
      g.save(); g.beginPath(); g.rect(P, 8, F, F); g.clip();
      if (others.expert && traced.expert >= 1 && marked > 0) {
        // the cells the two gates disagree about, over a paler plot
        const want = target === 'cd4' ? 1 : 2; g.fillStyle = `rgba(255,255,255,${.72 * marked})`; g.fillRect(P + 1, 9, F - 2, F - 2); g.globalAlpha = marked;
        [['#111', 0], ['#D40000', 1]].forEach(([c, extra]) => { g.fillStyle = c; for (let i = 0; i < N; i++) if ((extra ? me[i] && lab[i] !== want : !me[i] && lab[i] === want)) g.fillRect(SX(X[i]) - .8, SY(Y[i]) - .8, 1.7, 1.7); }); g.globalAlpha = 1;
      }
      const outline = (q, k, dash) => { g.strokeStyle = '#111'; g.lineWidth = 1.75; g.setLineDash(dash); poly(part(q, traced[k]), traced[k] >= 1); g.stroke(); g.setLineDash([]); };
      if (others.expert) outline(J[target].poly || J[target], 'expert', [6, 4]);
      if (others.agent) { const b = J.agent[target].box; outline([[b[0], b[2]], [b[1], b[2]], [b[1], b[3]], [b[0], b[3]]], 'agent', [2, 3]); }
      g.strokeStyle = '#D40000'; g.lineWidth = 2; poly(gate); g.stroke();
      gate.forEach((p, i) => { g.fillStyle = '#fff'; g.beginPath(); g.rect(SX(p[0]) - 4.5, SY(p[1]) - 4.5, 9, 9); g.fill(); g.stroke(); });
      g.restore();
      // the gate carries its own percentage, as in the program
      { const top = Math.max(...gate.map(p => p[1])), left = Math.min(...gate.map(p => p[0])), ty = SY(top) - 9 < 24 ? SY(top) + 22 : SY(top) - 9; g.font = '600 15px Commissioner, "Segoe UI", sans-serif'; g.textAlign = 'left'; const t = pct(share), tx = Math.min(Math.max(P + 6, SX(left) + 1), P + F - g.measureText(t).width - 6); g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.strokeText(t, tx, ty); g.fillStyle = '#A30000'; g.fillText(t, tx, ty); }
      g.font = '12px "PT Mono", monospace'; g.fillStyle = mut; g.textAlign = 'center';
      const lab_ = { 0: '0', 1000: '10³', 10000: '10⁴', 100000: '10⁵' };
      J.tx.forEach(([v, p]) => { if (v in lab_ && p > lo && p < hi) { g.fillText(lab_[v], SX(p), 8 + F + 18); g.fillRect(SX(p), 8 + F, 1, 5); } });
      g.textAlign = 'right'; J.ty.forEach(([v, p]) => { if (v in lab_ && p > lo && p < hi) { g.fillText(lab_[v], P - 8, SY(p) + 4); g.fillRect(P - 5, SY(p), 5, 1); } });
      g.fillStyle = ink; g.font = '14px Commissioner, "Segoe UI", sans-serif'; g.textAlign = 'center'; g.fillText('CD4 PE-Cy7', P + F / 2, S - 4);
      g.save(); g.translate(14, 8 + F / 2); g.rotate(-Math.PI / 2); g.fillText('CD8 PerCP-Cy5.5', 0, 0); g.restore();
    }
    const inside = (x, y) => { let c = false; for (let i = 0, j = gate.length - 1; i < gate.length; j = i++) { const a = gate[i], b = gate[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const out = k => $(`[data-out="${k}"]`, fig), live = $('[data-live]', fig); let liveT;
    function score() {
      let n = 0, tp = 0, all = 0; const want = target === 'cd4' ? 1 : 2;
      for (let i = 0; i < N; i++) { const e = lab[i] === want, q = inside(X[i], Y[i]); me[i] = q; if (e) all++; if (q) { n++; if (e) tp++; } }
      const p = n ? tp / n : 0, r = tp / all, f = p + r ? 2 * p * r / (p + r) : 0, T = target === 'cd4' ? 'CD4' : 'CD8', who = mine[target] ? 'Your' : 'This'; share = n / N;
      out('who').textContent = who + ' gate against the expert';
      out('f1').textContent = f.toFixed(3); out('pct').textContent = pct(n / N); out('n').textContent = int(n) + ' cells';
      out('agent').textContent = J.agent[target].f1.toFixed(3);
      const w = 1 - p, say = !n ? 'No cells in this gate. Move it onto a cluster, or put it back.' : `${who} gate finds ${pct(r, r > .995 && r < 1 ? 1 : 0)} of the expert’s ${T}+ T cells. ${tp === n ? 'Every cell in it is' : `${pct(w, w < .01 ? 1 : 0)} of its cells are not`} in the expert’s gate.`;
      out('say').textContent = say; clearTimeout(liveT); if (ready) liveT = setTimeout(() => { live.textContent = say + ' F1 ' + f.toFixed(3) + '.'; }, 700);
      back.disabled = !mine[target];
    }
    let ready = false; const back = $('[data-back]', fig);
    const redo = () => { score(); draw(); };
    const undo = () => { const q = past.pop(); if (!q) return; if (q[0] !== target) choose(q[0]); setGate(q[1]); mine[target] = q[2]; redo(); };
    back.addEventListener('click', () => { remember(); setGate(copy(start[target])); mine[target] = false; redo(); });
    function size() { const w = cv.parentElement.clientWidth; if (!w || (S === w && pic)) return; S = w; P = 48; F = S - P - 8; dpr = Math.min(2, window.devicePixelRatio || 1); const h = F + 52; cv.width = S * dpr; cv.height = h * dpr; cv.style.width = S + 'px'; cv.style.height = h + 'px'; S = w; paint(ready ? N : 0); draw(); }
    const realDraw = draw; draw = function () { const s = S; S = F + 52; realDraw(); S = s; };
    const at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const clampv = v => Math.max(lo, Math.min(hi, v));
    // a gate moves as a whole and stops at the edge of the plot
    const shifted = (q, dx, dy) => { const xs = q.map(p => p[0]), ys = q.map(p => p[1]); dx = Math.max(lo - Math.min(...xs), Math.min(hi - Math.max(...xs), dx)); dy = Math.max(lo - Math.min(...ys), Math.min(hi - Math.max(...ys), dy)); return q.map(p => [p[0] + dx, p[1] + dy]); };
    const near = (x, y, r) => gate.findIndex(p => Math.hypot(SX(p[0]) - x, SY(p[1]) - y) < r);
    cv.addEventListener('pointerdown', e => {
      const [x, y] = at(e); if (x < P - 8 || y > 8 + F + 8) return;
      const h = near(x, y, e.pointerType === 'touch' ? 24 : 12), dx = IX(x), dy = IY(y);
      if (e.pointerType === 'touch' && h < 0 && !inside(dx, dy)) return;
      cv.setPointerCapture(e.pointerId); remember();
      drag = h >= 0 ? { k: 'v', i: h } : inside(dx, dy) ? { k: 'm', x: dx, y: dy, g: copy(gate) } : { k: 'new', x: dx, y: dy };
    });
    cv.addEventListener('pointermove', e => {
      const [x, y] = at(e), dx = clampv(IX(x)), dy = clampv(IY(y));
      if (!drag) { cv.style.cursor = near(x, y, 12) >= 0 ? 'grab' : inside(IX(x), IY(y)) ? 'move' : 'crosshair'; return; }
      if (drag.k === 'v') gate[drag.i] = [dx, dy];
      else if (drag.k === 'm') setGate(shifted(drag.g, dx - drag.x, dy - drag.y));
      else if (Math.hypot(dx - drag.x, dy - drag.y) > .015) setGate([[drag.x, drag.y], [dx, drag.y], [dx, dy], [drag.x, dy]]);
      else return;
      drag.moved = mine[target] = true; redo();
    });
    ['pointerup', 'pointercancel'].forEach(k => cv.addEventListener(k, () => { if (drag && !drag.moved) past.pop(); drag = null; }));
    // a finger on the gate moves the gate; a finger anywhere else scrolls the page
    cv.addEventListener('touchstart', e => { if (e.touches.length !== 1) return; const [x, y] = at(e.touches[0]); if (near(x, y, 24) >= 0 || inside(IX(x), IY(y))) e.preventDefault(); }, { passive: false });
    cv.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault();
      const s = .008, now = performance.now(); if (now - keyed > 600) remember(); keyed = now; mine[target] = true;
      if (e.shiftKey) { const xs = gate.map(p => p[0]), ys = gate.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), f = Math.max(...ys); setGate(gate.map(p => [clampv(p[0] + d[0] * s * (p[0] - a) / (b - a || 1)), clampv(p[1] + d[1] * s * (p[1] - c) / (f - c || 1))])); }
      else setGate(shifted(gate, d[0] * s, d[1] * s));
      redo();
    });
    const picks = $$('[data-target]', fig);
    const choose = k => { target = k; gate = gates[k]; picks.forEach(o => { o.setAttribute('aria-checked', o.dataset.target === k); o.tabIndex = o.dataset.target === k ? 0 : -1; }); };
    radios(picks, b => { choose(b.dataset.target); redo(); });
    // the outline is drawn first, then the cells it disagrees about come up with their key
    const run = {}, trace = k => {
      const turn = run[k] = {}, ex = k === 'expert', key = on => { if (ex) fig.classList.toggle('is-marked', on); };
      if (calm.matches) { traced[k] = 1; if (ex) marked = 1; key(true); return draw(); }
      const t0 = performance.now(), go = t => {
        if (run[k] !== turn || !others[k]) return;
        const ms = Math.max(0, t - t0); traced[k] = Math.min(1, ms / 360); if (ex) marked = Math.min(1, Math.max(0, (ms - 360) / 140));
        if (ms >= 360) key(true);
        draw(); if (ms < (ex ? 500 : 360)) requestAnimationFrame(go);
      };
      traced[k] = 0; if (ex) marked = 0; key(false); requestAnimationFrame(go);
    };
    $$('[data-show]', fig).forEach(b => b.addEventListener('click', () => { const k = b.dataset.show; others[k] = !others[k]; b.setAttribute('aria-pressed', others[k]); fig.classList.toggle('shows-expert', others.expert); if (others[k]) trace(k); else draw(); }));
    score(); new ResizeObserver(size).observe(cv.parentElement); size();
    // cells arrive in the order they were recorded, once
    const all = () => { ready = true; paint(N); draw(); };
    if (calm.matches) all(); else { const t0 = performance.now(), go = t => { const q = Math.min(1, (t - t0) / 380); if (q >= 1) return all(); paint((N * q) | 0); draw(); requestAnimationFrame(go); }; requestAnimationFrame(go); }
    if (document.fonts) document.fonts.ready.then(draw);
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
  }

  // ---------- cell cycle: four real tubes, with gates that follow the tube or stay where the first tube had them ----------
  const PHASES = ['G0/G1', 'S', 'G2/M'];
  async function brdu(fig) {
    const [J, B] = await Promise.all([load('brdu.json'), load('brdu.bin')]), v = new DataView(B);
    let o = 0; const T = J.tubes.map(t => {
      const x = new Float32Array(t.n), y = new Float32Array(t.n);
      for (let i = 0; i < t.n; i++) { x[i] = v.getUint16(o + 2 * i, true) / 65535; y[i] = v.getUint16(o + 2 * (t.n + i), true) / 65535; }
      o += 4 * t.n; return { ...t, x, y };
    });
    const poly = q => q.x.map((a, i) => [Math.min(1, a / J.xmax), (q.y[i] - J.y0) / J.yspan]);
    const G = T.map(t => PHASES.map(p => poly(t.gates[p])));
    const inside = (q, x, y) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
    const share = (t, g) => { const n = g.map(q => { let k = 0; for (let i = 0; i < t.n; i++) if (inside(q, t.x[i], t.y[i])) k++; return k; }), a = n.reduce((p, c) => p + c, 0); return n.map(k => k / a); };
    const res = T.map((t, i) => [share(t, G[i]), share(t, G[0])]);
    // colour by local density, as the program paints a pseudocolour plot
    const ramp = t => { const c = [[0, 0, 190], [0, 110, 255], [0, 205, 220], [40, 205, 70], [235, 225, 30], [250, 130, 10], [215, 10, 10]], f = Math.max(0, Math.min(.9999, t)) * 6, i = f | 0, u = f - i; return 'rgb(' + c[i].map((a, k) => Math.round(a + (c[i + 1][k] - a) * u)) + ')'; };
    T.forEach(t => {
      const n = 90, d = new Float32Array(n * n), s = new Float32Array(n * n), at = i => Math.min(n - 1, t.y[i] * n | 0) * n + Math.min(n - 1, t.x[i] * n | 0);
      for (let i = 0; i < t.n; i++) d[at(i)]++;
      let mx = 0; for (let y = 2; y < n - 2; y++) for (let x = 2; x < n - 2; x++) { let a = 0; for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) a += d[(y + j) * n + x + k] * (3 - Math.abs(j)) * (3 - Math.abs(k)); s[y * n + x] = a; if (a > mx) mx = a; }
      t.c = Array.from({ length: t.n }, (_, i) => ramp(Math.pow(s[at(i)] / mx, .55)));
    });
    const cv = $('canvas', fig), g = cv.getContext('2d'), out = $('[data-out="say"]', fig), body = $('tbody', fig);
    let tube = +(fig.dataset.tube || 0), keep = fig.dataset.keep === '1', S = 0;
    function draw() {
      const css = getComputedStyle(fig), ink = css.getPropertyValue('--text'), mut = css.getPropertyValue('--muted'), font = css.getPropertyValue('--font'), dpr = window.devicePixelRatio || 1;
      const L = 58, R = 10, TOP = 10, BOT = 48, W = S - L - R, H = Math.round(W * .86), X = x => L + x * W, Y = y => TOP + H - y * H;
      cv.width = S * dpr; cv.height = (H + TOP + BOT) * dpr; cv.style.height = H + TOP + BOT + 'px'; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#fff'; g.fillRect(L, TOP, W, H);
      const t = T[tube]; for (let i = 0; i < t.n; i++) { g.fillStyle = t.c[i]; g.fillRect(X(t.x[i]) - .8, Y(t.y[i]) - .8, 1.7, 1.7); }
      g.strokeStyle = '#6C6860'; g.lineWidth = 1; g.strokeRect(L + .5, TOP + .5, W - 1, H - 1);
      g.fillStyle = mut; g.font = '13px ' + font; g.textAlign = 'center';
      [0, 50000, 100000, 150000].forEach(q => { const x = X(q / J.xmax); g.fillRect(x - .5, TOP + H, 1, 5); g.fillText(q ? q / 1000 + 'K' : '0', Math.min(x, S - 16), TOP + H + 19); });
      g.textAlign = 'right'; J.ticks.forEach(([q, p]) => { const y = Y((p - J.y0) / J.yspan); g.fillRect(L - 5, y - .5, 5, 1); g.fillText(q >= 1000 ? q / 1000 + 'K' : q, L - 9, y + 4); });
      g.fillStyle = ink; g.font = '13.5px ' + font; g.textAlign = 'center'; g.fillText('DNA content (PI-A)', L + W / 2, TOP + H + 41);
      g.save(); g.translate(13, TOP + H / 2); g.rotate(-Math.PI / 2); g.fillText('New DNA (BrdU, FITC-A)', 0, 0); g.restore();
      const now = keep ? G[0] : G[tube], r = res[tube][keep ? 1 : 0];
      const line = (q, col, dash) => { g.beginPath(); q.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); g.closePath(); g.setLineDash(dash || []); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; g.stroke(); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); g.setLineDash([]); };
      now.forEach(q => line(q, '#D40000'));
      g.font = '600 14px ' + font; now.forEach((q, i) => {
        const xs = q.map(p => p[0]), ys = q.map(p => p[1]), x = X((Math.min(...xs) + Math.max(...xs)) / 2), y = i === 1 ? Y(Math.max(...ys)) + 20 : Y(Math.min(...ys)) + 19, a = PHASES[i] + ' ' + pct(r[i], 0), w = g.measureText(a).width;
        g.fillStyle = 'rgba(255,255,255,.88)'; g.fillRect(x - w / 2 - 4, y - 14, w + 8, 19); g.fillStyle = '#14110B'; g.textAlign = 'center'; g.fillText(a, x, y);
      });
      cv.setAttribute('aria-label', `${t.label}: ${t.n} single cells, DNA content against BrdU. ${PHASES.map((p, i) => p + ' ' + pct(r[i])).join(', ')}.`);
    }
    function say() {
      const [a, b] = res[tube]; fig.dataset.tube = tube; fig.dataset.keep = keep ? 1 : 0;
      out.textContent = !tube ? 'The untreated tube. Pick a treated one, then switch the gates.' : keep ? `With the untreated tube’s gates, S phase reads ${pct(b[1])}. With its own, ${pct(a[1])}.` : `S phase is ${pct(a[1])}, against ${pct(res[0][0][1])} in the untreated tube.`;
      body.innerHTML = T.map((t, i) => `<tr${i === tube ? ' class="is-on"' : ''}><th scope="row">${t.label}</th>${res[i][keep ? 1 : 0].map(q => `<td class="num">${pct(q)}</td>`).join('')}</tr>`).join('');
      draw();
    }
    radios($$('[data-tube-pick]', fig), b => { tube = +b.dataset.tubePick; if (S) say(); });
    radios($$('[data-gates]', fig), b => { keep = b.dataset.gates === 'first'; if (S) say(); });
    const size = () => { const w = Math.min(620, Math.floor(cv.parentElement.clientWidth)); if (w && w !== S) { S = w; cv.style.width = w + 'px'; say(); } };
    new ResizeObserver(size).observe(cv.parentElement); size();
    if (document.fonts) document.fonts.ready.then(draw);
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
  }

  // ---------- 223 tubes: where G0/G1 and G2/M were found, one row for each day and cell line ----------
  async function brdu223(fig) {
    const D = await load('brdu223.json'), host = $('.plot', fig), W = fit(fig, 860), row = 13, m = { l: 14, r: 14, t: 30, b: 46 }, H = m.t + m.b + D.length * row, hi = 2e5, lo = 2.5e4;
    const sx = v => m.l + (v - lo) / (hi - lo) * (W - m.l - m.r);
    const svg = frame(host, W, H, `DNA content of the G0/G1 and G2/M peaks in ${D.reduce((a, g) => a + g.v.length, 0)} tubes, one row for each day and cell line. Arrow keys read the tubes.`);
    el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: D.length * row, class: 'p-field' }, svg);
    [50, 100, 150, 200].forEach(v => { el('line', { x1: sx(v * 1000), x2: sx(v * 1000), y1: H - m.b, y2: H - m.b + 5, class: 'p-tick' }, svg); text(svg, { x: sx(v * 1000), y: H - m.b + 19, class: 'tick', 'text-anchor': v === 200 ? 'end' : 'middle' }, v + 'K'); });
    text(svg, { x: W / 2, y: H - 4, class: 'p-axis', 'text-anchor': 'middle' }, 'DNA content of the peak (PI-A)');
    const back = el('g', {}, svg), dots = [], mid = a => a.slice().sort((p, q) => p - q)[a.length >> 1];
    D.forEach((g, r) => {
      const y = m.t + row * (r + .5);
      g.v.forEach((v, i) => {
        const j = ((i * 5) % 7 - 3) * .9;
        el('line', { x1: sx(v[0]), x2: sx(Math.min(hi, v[1])), y1: y + j, y2: y + j, class: 'b-pair' }, back); [[v[0], 'p-dot b-g1'], [v[1], 'p-dot b-g2']].forEach(([x, c], k) => { if (x > hi || x < lo) return; el('circle', { cx: sx(x), cy: y + j, r: 2.6, class: c }, svg); dots.push({ x: sx(x), y: y + j, html: () => `<strong>${k ? 'G2/M' : 'G0/G1'} at ${int(x)}</strong><br>${g.line}, ${g.fig}<br>G0/G1 ${v[2]}%, S ${v[3]}%, G2/M ${v[4]}%<br><span>${g.v.length} tubes of this day</span>` }); });
      });
    });
    text(svg, { x: sx(mid(D.flatMap(g => g.v.map(v => v[0])))), y: m.t - 11, class: 'p-gatehead', 'text-anchor': 'middle' }, 'G0/G1'); text(svg, { x: sx(mid(D.flatMap(g => g.v.map(v => v[1])))), y: m.t - 11, class: 'p-gatehead', 'text-anchor': 'middle' }, 'G2/M');
    reader(svg, dots, W);
  }

  // ---------- leukemia: every bone marrow sample by its blasts ----------
  async function leukemia(fig) {
    const D = await load('leukemia.json'), host = $('.plot', fig), W = fit(fig, 860), H = 250, m = { l: 14, r: 14, t: 34, b: 48 }, x0 = m.l, x1 = W - m.r, y0 = H - m.b;
    const sx = v => x0 + (Math.log10(v) - Math.log10(.8)) / (2 - Math.log10(.8)) * (x1 - x0);
    const svg = frame(host, W, H, 'Fifty bone marrow samples by their share of blasts. Healthy 1.0 to 8.9 percent, leukemia 15.7 to 77.2 percent. Arrow keys read the samples.');
    el('rect', { x: x0, y: m.t, width: x1 - x0, height: y0 - m.t, class: 'p-field' }, svg);
    [1, 2, 5, 10, 20, 50, 100].forEach(v => { el('line', { x1: sx(v), x2: sx(v), y1: y0, y2: y0 + 5, class: 'p-tick' }, svg); text(svg, { x: Math.min(sx(v), x1 - 8), y: y0 + 19, class: 'tick', 'text-anchor': 'middle' }, v + '%'); });
    text(svg, { x: W / 2, y: H - 5, class: 'p-axis', 'text-anchor': 'middle' }, 'Blasts, share of the cells (log scale)');
    const dots = [];
    [0, 1].forEach(k => {
      const v = D.filter(d => d[1] === k).sort((a, b) => a[2] - b[2]), y = m.t + (y0 - m.t) * (k ? .72 : .3), put = [], med = v[v.length >> 1][2];
      v.forEach(d => { const x = sx(d[2]); let q = 0; while (put.some(p => Math.hypot(p[0] - x, p[1] - q) < 10)) q = q <= 0 ? 5 - q : -q; put.push([x, q]); el('circle', { cx: x, cy: y + q, r: 4.6, class: 'p-dot ' + (k ? 'b-leuk' : 'b-well') }, svg); dots.push({ x, y: y + q, html: () => `<strong>${k ? 'Leukemia' : 'Healthy'}, sample ${+d[0]}</strong><br>${d[2].toFixed(1)}% blasts<br><span>${int(d[3])} cells in the gate</span>` }); });
      el('line', { x1: sx(med), x2: sx(med), y1: y - 26, y2: y + 26, class: 'b-med' }, svg);
      text(svg, { x: sx(med), y: k ? y + 41 : m.t - 11, class: k ? 'b-in' : 'p-gatehead', 'text-anchor': 'middle' }, `${k ? 'Leukemia' : 'Healthy'}, median ${med.toFixed(1)}%`);
    });
    reader(svg, dots, W);
  }

  // ---------- "what it does": rows that show their own picture ----------
  $$('[data-work]').forEach(w => {
    const list = $('.work__rows', w), pane = $('.work__pane', w), rows = $$('button', list), panes = $$('[role="tabpanel"]', w), narrow = window.matchMedia('(max-width: 1024px)'); let used = false;
    let at = rows.findIndex(r => r.getAttribute('aria-selected') === 'true');
    const mark = f => { w.classList.toggle('is-used', !!used); rows.forEach((r, k) => { const on = k === at; if (narrow.matches) { r.setAttribute('aria-expanded', on); r.tabIndex = 0; } else { r.setAttribute('aria-selected', on); r.tabIndex = on ? 0 : -1; } r.classList.toggle('is-on', on); panes[k].hidden = !on; }); if (f) rows[at].focus({ preventScroll: true }); };
    // on a narrow screen each picture opens under its own row
    const fold = () => {
      const n = narrow.matches; n ? list.removeAttribute('role') : list.setAttribute('role', 'tablist');
      rows.forEach((r, k) => { r.removeAttribute(n ? 'aria-selected' : 'aria-expanded'); n ? r.removeAttribute('role') : r.setAttribute('role', 'tab'); panes[k].setAttribute('role', n ? 'region' : 'tabpanel'); n ? r.after(panes[k]) : pane.appendChild(panes[k]); });
      mark();
    };
    rows.forEach((r, i) => {
      r.addEventListener('click', () => { const y = r.getBoundingClientRect().top; used = true; at = narrow.matches && at === i ? -1 : i; mark(); if (narrow.matches) window.scrollBy({ top: r.getBoundingClientRect().top - y, behavior: 'instant' }); });
      r.addEventListener('keydown', e => { const s = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!s || narrow.matches) return; e.preventDefault(); used = true; at = (i + s + rows.length) % rows.length; mark(true); });
    });
    narrow.addEventListener('change', () => { if (at < 0) at = 0; fold(); }); fold();
    // have the other pictures ready before they are asked for
    const ready = () => $$('img[loading="lazy"]', w).forEach(i => { i.loading = 'eager'; });
    ['pointerenter', 'focusin', 'touchstart'].forEach(e => w.addEventListener(e, ready, { once: true, passive: true }));
  });

  const kinds = { qc, clean, read, agent, donors, tcells, brdu, brdu223, leukemia };
  const FILES = { qc: ['qc.json'], clean: ['clean.json'], read: ['read.json'], agent: ['agent.json'], donors: ['donors.json'], tcells: ['tcells.json', 'tcells.bin'], brdu: ['brdu.json', 'brdu.bin'], brdu223: ['brdu223.json'], leukemia: ['leukemia.json'] };
  const WHAT = { qc: ['240 results', 'The table below has the counts.'], clean: ['12 runs', 'The table below has every value.'], read: ['209 files', ''], agent: ['15 gates', 'The table below has every value.'], donors: ['results for each person', ''], tcells: ['24,000 cells', 'Everything else on this page works without them.'], brdu: ['25,073 cells', 'The other demos work without them.'], brdu223: ['223 tubes', 'The test log has the result.'], leukemia: ['50 samples', 'The test log has the result.'] };
  const figs = $$('[data-plot]'), begun = new Set();
  const start = f => {
    const k = f.dataset.plot, p = $('.plot', f), first = !begun.has(f); begun.add(f); let note = $('.plot__msg', f);
    if (first && !note) { note = document.createElement('div'); note.className = 'plot__msg'; note.setAttribute('role', 'status'); p.prepend(note); }
    if (first) { f.classList.remove('is-down'); f.classList.add('is-waiting'); note.textContent = `Reading ${WHAT[k][0]}…`; }
    return Promise.all(FILES[k].map(load)).then(() => { f.classList.remove('is-waiting'); if (first) note.remove(); return kinds[k](f); }).catch(err => {
      console.error(k, err); FILES[k].forEach(forget); begun.delete(f);
      f.classList.remove('is-waiting'); f.classList.add('is-down');
      if (!note) { note = document.createElement('div'); note.className = 'plot__msg'; note.setAttribute('role', 'status'); p.prepend(note); }
      const here = k === 'read' || k === 'donors' || k === 'tcells' || k.startsWith('brdu') || k === 'leukemia' || $('table', f) || document.getElementById('qc-faults');
      note.innerHTML = `<p>${navigator.onLine === false ? 'You are offline, so the' : 'The'} ${WHAT[k][0]} behind this plot did not load. ${here ? WHAT[k][1] : 'The same numbers are on the <a href="scorecard/">Scorecard</a>.'}</p>`;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = 'Load them again'; b.onclick = () => { note.remove(); start(f); }; note.appendChild(b);
    });
  };
  window.addEventListener('beforeprint', () => figs.forEach(f => { if (!begun.has(f)) start(f); }));
  let was = window.innerWidth, wait;
  window.addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (window.innerWidth === was) return; was = window.innerWidth; figs.filter(f => f.dataset.plot !== 'tcells' && $('.plot svg', f)).forEach(start); }, 250); });
  if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); start(e.target); } }), { rootMargin: '400px' }); figs.forEach(f => io.observe(f)); } else figs.forEach(start);
})();
