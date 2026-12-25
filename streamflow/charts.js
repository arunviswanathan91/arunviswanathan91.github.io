/* StreamFLOW reference pages: small interactive SVG charts drawn from data in the page.
   Each chart reads <script type="application/json" data-chart> inside its <figure class="chart">.
   Kinds: line (one series over ordered runs), bars (horizontal, one highlighted entity, switchable sets),
   pairs (two values per row: ours against a baseline). Every mark is focusable and has a tooltip;
   the numbers are also in a table under the chart. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const fmt = (v, d) => (typeof v === 'number' ? v.toLocaleString('en-GB', { maximumFractionDigits: d == null ? 3 : d, minimumFractionDigits: d == null ? 0 : d }) : String(v));

  // one tooltip per page, positioned next to the mark
  let tip;
  function showTip(fig, html, x, y) {
    if (!tip) { tip = document.createElement('div'); tip.className = 'chart-tip'; tip.setAttribute('role', 'status'); document.body.appendChild(tip); }
    tip.innerHTML = html;
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let left = x + 14, top = y - r.height - 10;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
    if (top < 8) top = y + 16;
    tip.style.left = left + window.scrollX + 'px';
    tip.style.top = top + window.scrollY + 'px';
  }
  function hideTip() { if (tip) tip.hidden = true; }
  function bindMark(fig, node, html) {
    node.setAttribute('tabindex', '0');
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    node.classList.add('mark');
    const at = e => showTip(fig, html, e.clientX, e.clientY);
    node.addEventListener('pointerenter', at);
    node.addEventListener('pointermove', at);
    node.addEventListener('pointerleave', hideTip);
    node.addEventListener('focus', () => { const b = node.getBoundingClientRect(); showTip(fig, html, b.left + b.width / 2, b.top); });
    node.addEventListener('blur', hideTip);
  }

  // drawn at its real width, so the lettering keeps its size on a phone
  const fit = fig => Math.max(230, Math.min(720, Math.floor(fig.querySelector('.chart__plot').clientWidth) || 720));
  function svgFor(fig, w, h) {
    const holder = fig.querySelector('.chart__plot');
    holder.textContent = '';
    const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, width: w <= 720 ? w : '100%', height: h, preserveAspectRatio: 'xMinYMin meet', 'aria-hidden': 'false' }, holder);
    return svg;
  }
  const niceMax = v => { const p = Math.pow(10, Math.floor(Math.log10(v))); for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p; return 10 * p; };

  // ---------- line: ordered runs, one series ----------
  function line(fig, d) {
    const W = fit(fig), H = 300, m = { l: 56, r: 24, t: 20, b: 52 };
    const svg = svgFor(fig, W, H);
    const pts = d.points, n = pts.length;
    const ymax = niceMax(Math.max(...pts.map(p => p.y)) * 1.05);
    const x = i => m.l + (n === 1 ? 0 : i * (W - m.l - m.r) / (n - 1));
    const y = v => H - m.b - v / ymax * (H - m.t - m.b);
    for (let k = 0; k <= 4; k++) {
      const v = ymax * k / 4, yy = y(v);
      el('line', { x1: m.l, x2: W - m.r, y1: yy, y2: yy, class: 'grid' }, svg);
      el('text', { x: m.l - 10, y: yy + 4, class: 'tick', 'text-anchor': 'end' }, svg).textContent = fmt(v, 0);
    }
    pts.forEach((p, i) => {
      if (i % Math.ceil(n / (W < 520 ? 3 : 7)) === 0 && n - 1 - i >= n / (W < 520 ? 4 : 9) || i === n - 1) el('text', { x: x(i), y: H - m.b + 22, class: 'tick', 'text-anchor': 'middle' }, svg).textContent = p.x;
    });
    el('path', { d: pts.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p.y)).join(' '), class: 'series series--accent' }, svg);
    pts.forEach((p, i) => {
      const g = el('g', {}, svg);
      el('circle', { cx: x(i), cy: y(p.y), r: 14, class: 'hit' }, g);
      el('circle', { cx: x(i), cy: y(p.y), r: 4.5, class: 'dot dot--accent' }, g);
      bindMark(fig, g, `<strong>${p.x}</strong><br>${fmt(p.y, 0)} ${d.unit || ''}${p.note ? '<br><span>' + p.note + '</span>' : ''}`);
    });
    const last = pts[n - 1];
    el('text', { x: x(n - 1) - 8, y: y(last.y) - 12, class: 'label', 'text-anchor': 'end' }, svg).textContent = fmt(last.y, 0) + ' ' + (d.unit || '');
    if (d.yLabel) el('text', { x: m.l, y: 12, class: 'tick' }, svg).textContent = d.yLabel;
  }

  // ---------- bars: horizontal, one entity highlighted, switchable sets ----------
  function bars(fig, d) {
    const setIdx = Number(fig.dataset.set || 0);
    const set = d.sets[setIdx];
    const rows = set.rows.slice().sort((a, b) => b.v - a.v);
    const W = 720, rowH = 34, m = { l: 210, r: 70, t: 8, b: 34 };
    const H = m.t + m.b + rows.length * rowH;
    const svg = svgFor(fig, W, H);
    const max = set.max;
    const x = v => m.l + v / max * (W - m.l - m.r);
    for (let k = 0; k <= 4; k++) {
      const v = max * k / 4;
      el('line', { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, class: 'grid' }, svg);
      el('text', { x: x(v), y: H - m.b + 20, class: 'tick', 'text-anchor': 'middle' }, svg).textContent = fmt(v, 0);
    }
    rows.forEach((r, i) => {
      const yy = m.t + i * rowH;
      const g = el('g', {}, svg);
      el('rect', { x: 0, y: yy, width: W, height: rowH, class: 'hit' }, g);
      el('text', { x: m.l - 12, y: yy + rowH / 2 + 4, class: 'cat' + (r.ours ? ' cat--ours' : ''), 'text-anchor': 'end' }, g).textContent = r.k;
      const bw = Math.max(2, x(r.v) - m.l);
      el('rect', { x: m.l, y: yy + 7, width: bw, height: rowH - 14, rx: 4, class: 'bar ' + (r.ours ? 'bar--accent' : 'bar--context') }, g);
      el('text', { x: m.l + bw + 8, y: yy + rowH / 2 + 4, class: 'label' }, g).textContent = fmt(r.v, 0);
      bindMark(fig, g, `<strong>${r.k}</strong><br>${fmt(r.v, 0)} of ${fmt(max, 0)} ${set.unit}${r.note ? '<br><span>' + r.note + '</span>' : ''}`);
    });
    const cap = fig.querySelector('[data-set-caption]');
    if (cap) cap.textContent = set.caption || '';
  }

  // ---------- pairs: ours against a baseline, per row ----------
  function pairs(fig, d) {
    const rows = d.rows;
    const W = fit(fig), slim = W < 520, rowH = 40, m = { l: slim ? 96 : 150, r: slim ? 16 : 40, t: slim ? 54 : 34, b: 34 };
    const H = m.t + m.b + rows.length * rowH;
    const svg = svgFor(fig, W, H);
    const lo = d.min == null ? 0 : d.min, hi = d.max == null ? 1 : d.max;
    const x = v => m.l + (v - lo) / (hi - lo) * (W - m.l - m.r);
    for (let k = 0; k <= 5; k++) {
      const v = lo + (hi - lo) * k / 5;
      el('line', { x1: x(v), x2: x(v), y1: m.t - 6, y2: H - m.b, class: 'grid' }, svg);
      el('text', { x: x(v), y: H - m.b + 20, class: 'tick', 'text-anchor': 'middle' }, svg).textContent = fmt(v, 1);
    }
    // legend, top left, text in text inks; the mark beside it carries the identity
    el('circle', { cx: slim ? 8 : m.l + 6, cy: 14, r: 5.5, class: 'dot dot--accent' }, svg);
    el('text', { x: slim ? 20 : m.l + 18, y: 18, class: 'tick' }, svg).textContent = d.ours;
    const off = slim ? 8 : m.l + 30 + d.ours.length * 7.2, low = slim ? 18 : 0;
    el('circle', { cx: off, cy: 14 + low, r: 5.5, class: 'dot dot--context' }, svg);
    el('text', { x: off + 12, y: 18 + low, class: 'tick' }, svg).textContent = d.base;
    rows.forEach((r, i) => {
      const yy = m.t + i * rowH + rowH / 2;
      const g = el('g', {}, svg);
      el('rect', { x: 0, y: yy - rowH / 2, width: W, height: rowH, class: 'hit' }, g);
      el('text', { x: m.l - 12, y: yy + 4, class: 'cat', 'text-anchor': 'end' }, g).textContent = r.k;
      el('line', { x1: x(Math.min(r.a, r.b)), x2: x(Math.max(r.a, r.b)), y1: yy, y2: yy, class: 'link' }, g);
      el('circle', { cx: x(r.b), cy: yy, r: 6, class: 'dot dot--context' }, g);
      el('circle', { cx: x(r.a), cy: yy, r: 6, class: 'dot dot--accent' }, g);
      bindMark(fig, g, `<strong>${r.k}</strong><br>${d.ours}: ${fmt(r.a, 3)}<br>${d.base}: ${fmt(r.b, 3)}${r.note ? '<br><span>' + r.note + '</span>' : ''}`);
    });
  }

  // ---------- flow: a pipeline of steps, laid out left to right in rows; a step links to where it is explained ----------
  function flow(fig, d) {
    const holder = fig.querySelector('.chart__plot');
    const wide = holder.clientWidth || 720;
    const perRow = Math.max(2, Math.min(d.nodes.length, wide < 560 ? 2 : wide < 900 ? 3 : 4));
    const W = Math.max(230, Math.min(wide, 960)), bw = (W - (perRow - 1) * 36) / perRow, bh = 74, gapY = 46;
    const rows = Math.ceil(d.nodes.length / perRow);
    const H = rows * bh + (rows - 1) * gapY + 8;
    const svg = svgFor(fig, W, H);
    const defs = el('defs', {}, svg);
    const mk = el('marker', { id: 'ah-' + fig.id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
    el('path', { d: 'M0 0 L10 5 L0 10 z', class: 'arrowhead' }, mk);
    const pos = d.nodes.map((n, i) => {
      const r = Math.floor(i / perRow), c = i % perRow;
      return { x: c * (bw + 36), y: 4 + r * (bh + gapY) };
    });
    d.nodes.forEach((n, i) => {
      if (i === 0) return;
      const a = pos[i - 1], b = pos[i];
      const p = a.y === b.y
        ? `M${a.x + bw} ${a.y + bh / 2} L${b.x - 3} ${b.y + bh / 2}`
        : `M${a.x + bw / 2} ${a.y + bh} L${a.x + bw / 2} ${a.y + bh + gapY / 2} L${b.x + bw / 2} ${a.y + bh + gapY / 2} L${b.x + bw / 2} ${b.y - 3}`;
      el('path', { d: p, class: 'edge', 'marker-end': `url(#ah-${fig.id})` }, svg);
    });
    d.nodes.forEach((n, i) => {
      const { x, y } = pos[i];
      const a = el('a', n.href ? { href: n.href } : {}, svg);
      const g = el('g', { class: 'node' + (n.key ? ' node--key' : '') }, a);
      el('rect', { x, y, width: bw, height: bh, rx: 10 }, g);
      el('text', { x: x + 14, y: y + 22, class: 'sub' }, g).textContent = String(i + 1).padStart(2, '0') + (n.tag ? ' · ' + n.tag : '');
      const words = n.t.split(' '); let line1 = '', line2 = '';
      words.forEach(w => { if ((line1 + ' ' + w).trim().length <= Math.floor(bw / 8.4) && !line2) line1 = (line1 + ' ' + w).trim(); else line2 = (line2 + ' ' + w).trim(); });
      el('text', { x: x + 14, y: y + 44, class: 'name' }, g).textContent = line1;
      if (line2) el('text', { x: x + 14, y: y + 62, class: 'name' }, g).textContent = line2;
      bindMark(fig, a, `<strong>${n.t}</strong>${n.d ? '<br><span>' + n.d + '</span>' : ''}`);
      if (!n.href) a.removeAttribute('href');
    });
  }

  const kinds = { line, bars, pairs, flow };
  document.querySelectorAll('figure.chart').forEach(fig => {
    const src = fig.querySelector('script[data-chart]');
    if (!src) return;
    let d;
    try { d = JSON.parse(src.textContent); } catch (e) { return; }
    const draw = () => kinds[d.kind] && kinds[d.kind](fig, d);
    // switchable sets: a segmented control above the chart
    const seg = fig.querySelector('.chart__sets');
    if (seg && d.sets) {
      seg.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => {
        fig.dataset.set = i;
        seg.querySelectorAll('button').forEach((o, j) => o.setAttribute('aria-checked', String(i === j)));
        draw();
      }));
    }
    draw();
    // flows re-lay out when their width changes enough to change the steps per row
    if (d.kind === 'flow' && 'ResizeObserver' in window) {
      let last = 0;
      new ResizeObserver(es => { const w = es[0].contentRect.width; if (Math.abs(w - last) > 60) { last = w; draw(); } }).observe(fig.querySelector('.chart__plot'));
    }
  });
  window.addEventListener('scroll', hideTip, { passive: true });
})();
