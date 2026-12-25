/* StreamFLOW Sources: a force-directed graph of every open project StreamFLOW relates to.
   Data: <script id="sources-data" type="application/json">. Drag nodes, filter by relation, select for details.
   The same data are in the table below the graph, so nothing depends on the canvas. */
(function () {
  'use strict';
  const src = document.getElementById('sources-data');
  const canvas = document.getElementById('sources-canvas');
  if (!src || !canvas) return;
  const data = JSON.parse(src.textContent);
  const ctx = canvas.getContext('2d');
  const detail = document.getElementById('sources-detail');
  const live = document.getElementById('sources-live');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const REL = data.relations; // key -> {label}
  let filter = 'all';
  let selected = null, hover = null, drag = null;

  // nodes: StreamFLOW in the middle, the rest seeded on a ring by relation so the first frame is already ordered
  const relKeys = Object.keys(REL);
  const nodes = [{ id: 'streamflow', name: 'StreamFLOW', rel: 'self', x: 0, y: 0, vx: 0, vy: 0, fixed: true }];
  data.nodes.forEach((n, i) => {
    const k = relKeys.indexOf(n.rel), a = (k / relKeys.length) * Math.PI * 2 + (i % 7) * 0.12;
    const r = 150 + (i % 3) * 30;
    nodes.push(Object.assign({}, n, { x: Math.cos(a) * r, y: Math.sin(a) * r, vx: 0, vy: 0 }));
  });
  const byId = new Map(nodes.map(n => [n.id, n]));
  const links = data.nodes.map(n => ({ s: byId.get('streamflow'), t: byId.get(n.id), rel: n.rel }));

  let W = 0, H = 0, dpr = 1;
  function size() {
    const r = canvas.parentElement.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = Math.max(420, Math.min(680, r.width * 0.62));
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // each label's width, for keeping labels on one line apart
    ctx.font = '400 12.5px ' + css('--font');
    nodes.forEach(n => { n.w = ctx.measureText(n.name).width; });
  }
  const visible = n => n.rel === 'self' || filter === 'all' || n.rel === filter;
  const radius = n => (n.rel === 'self' ? 26 : 8);

  // a small force step: links pull to a rest length per relation, nodes repel, a weak pull to the centre
  // the layout runs in a square of side H (so the forces are even), and is drawn with x stretched by W / H
  const restShare = { ported: 0.5, paper: 0.86, reference: 0.74, data: 0.96, standard: 0.42 };
  const R = () => H / 2 - 34;
  const sx = () => Math.max(1, (W - 300) / H); // horizontal stretch, leaving room for the outer labels
  let heat = 1;
  function step() {
    const vis = nodes.filter(visible);
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i], b = vis[j];
      let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy + 0.01;
      const f = 2600 / d2, d = Math.sqrt(d2);
      dx /= d; dy /= d;
      if (!a.fixed) { a.vx -= dx * f; a.vy -= dy * f; }
      if (!b.fixed) { b.vx += dx * f; b.vy += dy * f; }
    }
    links.forEach(l => {
      if (!visible(l.t)) return;
      const dx = l.t.x - l.s.x, dy = l.t.y - l.s.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      const k = (d - (restShare[l.rel] || 0.7) * R()) * 0.012;
      if (!l.t.fixed) { l.t.vx -= dx / d * k * d * 0.02; l.t.vy -= dy / d * k * d * 0.02; }
    });
    // labels on one line must not overlap: two nodes closer than a label's width across and a line's height
    // down are pushed apart vertically
    const box = n => { const x = n.x * sx(), w = n.w || 100; return n.x < 0 ? [x - w - 16, x + 10] : [x - 10, x + w + 16]; };
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i], b = vis[j];
      if (a.fixed || b.fixed) continue;
      const [a0, a1] = box(a), [b0, b1] = box(b), dy = b.y - a.y;
      if (a0 < b1 && b0 < a1 && Math.abs(dy) < 20) {
        const push = (20 - Math.abs(dy)) * 0.3 * (dy >= 0 ? 1 : -1);
        if (a !== drag) a.vy -= push;
        if (b !== drag) b.vy += push;
      }
    }
    const lim = R();
    vis.forEach(n => {
      if (n.fixed || n === drag) { n.vx = n.vy = 0; return; }
      n.vx = (n.vx - n.x * 0.0015) * 0.82; n.vy = (n.vy - n.y * 0.0015) * 0.82;
      n.x += n.vx * heat; n.y += n.vy * heat;
      n.x = Math.max(-lim, Math.min(lim, n.x)); n.y = Math.max(-lim, Math.min(lim, n.y));
    });
    heat = Math.max(0.02, heat * 0.985);
  }

  function colour(rel) {
    return { ported: css('--chart-accent'), self: css('--chart-accent') }[rel] || css('--chart-context');
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H / 2);
    const X = n => n.x * sx();
    const text = css('--text'), muted = css('--muted'), line = css('--divider'), surface = css('--surface');
    links.forEach(l => {
      if (!visible(l.t)) return;
      const on = selected === l.t || hover === l.t;
      ctx.strokeStyle = on ? colour(l.rel) : line;
      ctx.lineWidth = on ? 2 : 1;
      ctx.setLineDash(l.rel === 'paper' ? [5, 4] : l.rel === 'reference' ? [1.5, 3.5] : []);
      ctx.beginPath(); ctx.moveTo(X(l.s), l.s.y); ctx.lineTo(X(l.t), l.t.y); ctx.stroke();
    });
    ctx.setLineDash([]);
    nodes.forEach(n => {
      if (!visible(n)) return;
      const r = radius(n), on = selected === n || hover === n;
      ctx.beginPath(); ctx.arc(X(n), n.y, r + (on ? 2 : 0), 0, Math.PI * 2);
      if (n.rel === 'paper' || n.rel === 'standard') { ctx.fillStyle = surface; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = colour(n.rel); ctx.stroke(); }
      else { ctx.fillStyle = colour(n.rel); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = surface; ctx.stroke(); }
      if (on) { ctx.lineWidth = 2; ctx.strokeStyle = css('--focus'); ctx.beginPath(); ctx.arc(X(n), n.y, r + 5, 0, Math.PI * 2); ctx.stroke(); }
      ctx.font = (n.rel === 'self' ? '600 14px ' : (on ? '600 ' : '400 ') + '12.5px ') + css('--font');
      ctx.fillStyle = n.rel === 'self' ? '#000' : (on ? text : muted);
      ctx.textAlign = n.rel === 'self' ? 'center' : (n.x < 0 ? 'right' : 'left');
      const nx = X(n);
      ctx.textBaseline = 'middle';
      if (n.rel === 'self') { ctx.fillStyle = text; ctx.fillText(n.name, nx, n.y + r + 16); }
      else ctx.fillText(n.name, nx + (n.x < 0 ? -r - 6 : r + 6), n.y);
    });
    ctx.restore();
  }

  let raf = 0, frames = 0;
  function loop() {
    step(); draw(); frames++;
    if (heat > 0.03 || drag) raf = requestAnimationFrame(loop); else raf = 0;
  }
  function kick(h) { heat = Math.max(heat, h); if (!raf) raf = requestAnimationFrame(loop); }

  function at(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left - W / 2, y = e.clientY - r.top - H / 2;
    let best = null, bd = 18 * 18;
    nodes.forEach(n => { if (!visible(n)) return; const d = (n.x * sx() - x) ** 2 + (n.y - y) ** 2; const rr = Math.max(bd, (radius(n) + 6) ** 2); if (d < rr && d <= (best ? best.d : rr)) best = { n, d }; });
    return { n: best && best.n, x, y };
  }
  canvas.addEventListener('touchstart', e => { if (e.touches.length === 1 && at(e.touches[0]).n) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('pointerdown', e => {
    const h = at(e); if (!h.n) return;
    drag = h.n.fixed ? null : h.n; canvas.setPointerCapture(e.pointerId);
    select(h.n);
    kick(0.3);
  });
  canvas.addEventListener('pointermove', e => {
    const h = at(e);
    if (drag) { drag.x = h.x / sx(); drag.y = h.y; kick(0.3); }
    const was = hover; hover = h.n; canvas.style.cursor = h.n ? (h.n.fixed ? 'pointer' : 'grab') : 'default';
    if (was !== hover && !raf) draw();
  });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => { hover = null; if (!raf) draw(); });

  function select(n) {
    selected = n;
    if (!detail) return;
    if (!n || n.rel === 'self') {
      detail.innerHTML = `<p class="mono-label">StreamFLOW</p><p class="small muted">Select a project in the graph or the table to see how StreamFLOW relates to it.</p>`;
    } else {
      const rel = REL[n.rel];
      detail.innerHTML = `<p class="mono-label">${rel.label}</p><h3 class="h3">${n.name}</h3>` +
        `<p class="small">${n.what}</p>` +
        `<dl class="facts"><dt>Used for</dt><dd>${n.area}</dd>${n.licence ? `<dt>Licence</dt><dd>${n.licence}</dd>` : ''}${n.how ? `<dt>How</dt><dd>${n.how}</dd>` : ''}</dl>` +
        (n.url ? `<a class="text-link" href="${n.url}" rel="noopener">${n.urlLabel || 'Project page'}</a>` : '');
    }
    if (live) live.textContent = n ? `${n.name}: ${n.rel === 'self' ? '' : REL[n.rel].label}` : '';
    if (!raf) draw();
  }

  // filters: one tab stop, arrow keys move between them
  const fb = Array.from(document.querySelectorAll('[data-filter]')), shown = document.getElementById('sources-shown');
  const setFilter = (b, focus) => {
    filter = b.dataset.filter; let k = 0;
    fb.forEach(o => { o.setAttribute('aria-checked', String(o === b)); o.tabIndex = o === b ? 0 : -1; });
    if (focus) b.focus();
    closeRow();
    document.querySelectorAll('#sources-table tbody tr').forEach(tr => { tr.hidden = !(filter === 'all' || tr.dataset.rel === filter); if (!tr.hidden) k++; });
    if (shown) shown.textContent = `${k} projects`;
    if (selected && !visible(selected)) select(null);
    settle();
  };
  fb.forEach((b, i) => {
    b.tabIndex = i ? -1 : 0;
    b.addEventListener('click', () => setFilter(b));
    b.addEventListener('keydown', e => { const q = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!q) return; e.preventDefault(); setFilter(fb[(i + q + fb.length) % fb.length], true); });
  });
  // a table row opens its details in place, and marks its project in the graph
  let openRow = null;
  function closeRow() { if (!openRow) return; openRow.tr.remove(); openRow.b.setAttribute('aria-expanded', 'false'); openRow = null; }
  document.querySelectorAll('#sources-table [data-node]').forEach(b => {
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', () => {
      const same = openRow && openRow.b === b; closeRow(); if (same) { select(null); return; }
      const n = byId.get(b.dataset.node), tr = document.createElement('tr'); tr.className = 'src-open';
      tr.innerHTML = `<td colspan="4"><p>${n.what}${n.how ? ' ' + n.how : ''}</p>${n.url ? `<a href="${n.url}" rel="noopener">${n.urlLabel || 'Project page'}</a>` : ''}</td>`;
      b.closest('tr').after(tr); b.setAttribute('aria-expanded', 'true'); openRow = { tr, b }; select(n);
    });
  });
  // keyboard on the canvas: arrows walk the visible projects
  canvas.addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Escape') { select(null); return; }
    const vis = nodes.filter(n => visible(n) && n.rel !== 'self');
    let i = vis.indexOf(selected);
    i = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? (i + 1) % vis.length : (i - 1 + vis.length) % vis.length;
    select(vis[i]);
  });

  new ResizeObserver(() => { size(); if (!raf) draw(); }).observe(canvas.parentElement);
  size();
  // the graph is laid out before it is first drawn, so it never swims into place
  function settle() { heat = 1; for (let i = 0; i < 260; i++) step(); heat = 0; draw(); }
  settle();
  select(null);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!raf) draw(); });
})();
