/* StreamFLOW site: the timeline page. Versions are drawn as a lineage of dividing cells, from data/timeline.json. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const text = (p, a, t) => { const e = el('text', a, p); e.textContent = t; return e; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => v.toLocaleString('en-US');
  const REPO = 'https://github.com/arunviswanathan91/StreamFlow';
  const WORD = { release: 'Released on GitHub', code: 'Code on GitHub, no release', never: 'Never released' };
  const base = document.currentScript.src.replace(/timeline\.js.*$/, 'data/');
  const lines = v => v.lang ? Object.values(v.lang).reduce((a, b) => a + b, 0) : 0;
  const short = v => v.short || v.name;
  let D, at = 0;

  let tip;
  function show(html, x, y) {
    if (!tip) { tip = document.createElement('div'); tip.className = 'chart-tip'; document.body.appendChild(tip); }
    tip.innerHTML = html; tip.hidden = false;
    const b = tip.getBoundingClientRect(), w = document.documentElement.clientWidth;
    tip.style.left = Math.max(8, Math.min(x + 14, w - b.width - 8)) + window.scrollX + 'px';
    tip.style.top = (y - b.height - 12 < 8 ? y + 16 : y - b.height - 12) + window.scrollY + 'px';
  }
  const hide = () => { if (tip) tip.hidden = true; };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  const hover = (n, html) => { n.addEventListener('pointermove', e => show(html, e.clientX, e.clientY)); n.addEventListener('pointerleave', hide); };

  // ---------- a cell: its area follows the lines of code ----------
  function cell(g, x, y, r, kind) {
    el('circle', { cx: x, cy: y, r, class: 'c-body c-body--' + kind }, g);
    el('circle', { cx: x + r * .16, cy: y - r * .12, r: Math.max(1.6, r * .42), class: 'c-nuc c-nuc--' + kind }, g);
  }

  function lineage(fig) {
    const host = $('.plot', fig), full = Math.max(280, Math.floor(host.clientWidth)), V = D.versions;
    host.textContent = '';
    const tall = full < 1100;
    const root = v => Math.sqrt(lines(v)), early = V.filter(v => v.gen !== 'rs'), room = full - 40 - 84 - early.length * 56 - V.length * 5;
    // on a wide page the cells are as large as the row allows
    const k = tall ? 30 / Math.max(...V.map(root)) : Math.min(36 / Math.max(...V.map(root)), room / 2 / V.filter(v => v.gen === 'rs').reduce((a, v) => a + root(v), 0));
    const rad = v => lines(v) ? Math.max(4.5, Math.sqrt(lines(v)) * k) : 8;
    const P = {}, heads = [], studies = [];
    let W = full, H, nextAt = [];
    if (tall) {
      let y = 14; const x = 46;
      D.generations.forEach(g => {
        heads.push({ g, x: 96, y: y + 14, a: 'start' }); y += 48;
        V.filter(v => v.gen === g.id).forEach(v => { const h = Math.max(44, rad(v) * 2 + 10); P[v.id] = { x, y: y + h / 2, r: rad(v) }; y += h; });
        y += 14;
      });
      nextAt = [{ x: x - 17, y: y + 26 }, { x: x + 17, y: y + 26 }]; H = y + 56;
    } else {
      const rowY = { r: 44, jr: 116, jp: 196, rs: 312 };
      const need = v => v.gen === 'rs' ? Math.max(37, rad(v) * 2) : Math.max(56, rad(v) * 2), wide = V.reduce((a, v) => a + need(v), 0);
      const gap = Math.max(5, (full - 40 - wide - 84) / V.length); let x = 20;
      V.forEach(v => { const r = need(v) / 2; x += r + gap / 2; P[v.id] = { x, y: rowY[v.gen], r: rad(v) }; x += r + gap / 2; });
      nextAt = [{ x: x + 38, y: 286 }, { x: x + 38, y: 338 }]; H = 486;
      D.generations.forEach(g => {
        const own = V.filter(v => v.gen === g.id), a = P[own[0].id], b = P[own[own.length - 1].id];
        heads.push(g.id === 'rs' ? { g, x: a.x - a.r - 22, y: a.y - 2, a: 'end' } : { g, x: P[V[V.indexOf(own[own.length - 1]) + 1].id].x + 16, y: b.y - 3, a: 'start' });
      });
      const seen = {};
      D.designs.forEach(d => { const p = P[d.near], n = seen[d.near] = (seen[d.near] || 0) + 1; studies.push({ d, x: d.near === 'java-r' ? p.x - 44 : p.x, y: d.near === 'java-r' ? p.y : 392 + (n - 1) * 32, p }); });
    }
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'radiogroup', 'aria-label': 'Versions of StreamFLOW, oldest first. Arrow keys move from one to the next.' }, host);
    const links = el('g', {}, svg);
    V.forEach((v, i) => {
      if (!i) return; const a = P[V[i - 1].id], b = P[v.id];
      const same = V[i - 1].gen === v.gen;
      el('path', { class: 'c-link' + (same ? '' : ' c-link--new'), d: tall || same ? `M${a.x} ${a.y}L${b.x} ${b.y}` : `M${a.x} ${a.y}L${b.x - 26} ${a.y}Q${b.x} ${a.y} ${b.x} ${a.y + 26}L${b.x} ${b.y}` }, links);
    });
    const z = P[V[V.length - 1].id];
    nextAt.forEach(n => el('path', { class: 'c-link c-link--next', d: tall ? `M${z.x} ${z.y}Q${n.x} ${(z.y + n.y) / 2 + 12} ${n.x} ${n.y}` : `M${z.x} ${z.y}Q${(z.x + n.x) / 2 + 10} ${n.y} ${n.x} ${n.y}` }, links));
    studies.forEach(s => { if (s.d.fate !== 'set aside') el('path', { class: 'c-link c-link--design', d: `M${s.x} ${s.y}L${s.p.x} ${s.p.y + s.p.r}` }, links); });
    heads.forEach(h => {
      text(svg, { x: h.x, y: h.y, class: 'c-gen', 'text-anchor': h.a }, h.g.name);
      text(svg, { x: h.x, y: h.y + 18, class: 'c-when', 'text-anchor': h.a }, h.g.when);
    });
    studies.forEach(s => {
      const g = el('g', { class: 'c-study' }, svg);
      el('circle', { cx: s.x, cy: s.y, r: 7, class: 'c-body c-body--design' + (s.d.fate === 'set aside' ? ' is-aside' : '') }, g);
      el('circle', { cx: s.x, cy: s.y, r: 14, fill: 'transparent' }, g);
      if (s.d.near === 'java-r') text(g, { x: s.x - 13, y: s.y + 4, class: 'c-small', 'text-anchor': 'end' }, 'React'); else text(g, { x: s.x + 13, y: s.y + 4, class: 'c-small' }, s.d.name.replace('Design ', '').replace('React window', ''));
      hover(g, `<strong>${esc(s.d.name)}</strong><br>${esc(s.d.say)}<br><span>Design study, ${esc(s.d.fate)}</span>`);
    });
    if (studies.length) text(svg, { x: P.port.x - P.port.r - 26, y: 396, class: 'c-when', 'text-anchor': 'end' }, 'Design studies');
    nextAt.forEach(n => el('circle', { cx: n.x, cy: n.y, r: 13, class: 'c-body c-body--next' }, svg));
    const nx = el('a', { href: '#next', class: 'c-nexta' }, svg);
    if (tall) text(nx, { x: 96, y: nextAt[0].y + 4, class: 'c-name' }, 'What is next'); else { el('rect', { x: nextAt[0].x - 22, y: 262, width: 44, height: 100, fill: 'transparent' }, nx); text(nx, { x: nextAt[0].x, y: 316, class: 'c-name', 'text-anchor': 'middle' }, 'Next'); }

    const gate = el('ellipse', { class: 'c-gate' }, svg);
    const nodes = V.map((v, i) => {
      const p = P[v.id], g = el('g', { class: 'c-cell', role: 'radio', 'aria-label': `${v.name}. ${WORD[v.github]}. ${lines(v) ? num(lines(v)) + ' lines of code' : 'Size not recorded'}` }, svg);
      cell(g, p.x, p.y, p.r, v.github);
      if (tall) { text(g, { x: 96, y: p.y - 1, class: 'c-name' }, v.name); text(g, { x: 96, y: p.y + 16, class: 'c-small' }, (v.github === 'release' ? 'Released' : v.github === 'code' ? 'Code only' : 'Never released') + (lines(v) ? ', ' + num(lines(v)) + ' lines' : '')); el('rect', { x: 0, y: p.y - 22, width: W, height: 44, fill: 'transparent' }, g); }
      else {
        const early = v.gen !== 'rs';
        text(g, { x: p.x, y: p.y + (early ? 32 : 58), class: 'c-name', 'text-anchor': 'middle' }, early ? short(v) : v.id === 'port' ? 'first' : v.name);
        el('rect', { x: p.x - Math.max(22, p.r), y: p.y - Math.max(22, p.r), width: Math.max(44, p.r * 2), height: Math.max(44, p.r * 2) + 26, fill: 'transparent' }, g);
      }
      g.addEventListener('click', () => { pick(i); if (tall) $('.tl-card', fig).scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
      g.addEventListener('keydown', e => {
        const q = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (q) { e.preventDefault(); pick((at + q + V.length) % V.length); nodes[at].focus(); }
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pick(i); }
      });
      return g;
    });
    function pick(i) {
      at = i; const v = V[i], p = P[v.id];
      nodes.forEach((n, j) => { n.setAttribute('aria-checked', j === i); n.setAttribute('tabindex', j === i ? 0 : -1); });
      gate.setAttribute('cx', p.x); gate.setAttribute('cy', p.y); gate.setAttribute('rx', p.r + 6); gate.setAttribute('ry', p.r + 5);
      const g = D.generations.find(q => q.id === v.gen), lang = v.lang && Object.entries(v.lang).sort((a, b) => b[1] - a[1]);
      const get = v.github === 'release' ? `<p><a href="${REPO}/releases/tag/v${v.id}">Release ${esc(v.id)} on GitHub</a></p>` : '';
      $('.tl-card', fig).innerHTML = `<div><h3>${esc(v.name)}</h3><p class="muted">${esc(g.name)}, ${esc(v.when)}. ${WORD[v.github]}.</p><p>${esc(v.say)}</p>${get}</div>
<div><h4>New in it</h4><ul class="bullets">${v.new.map(q => `<li>${esc(q)}</li>`).join('')}</ul></div>
<div><h4>Size</h4><p>${lang ? lang.map(([n, c]) => `${num(c)} lines of ${n}`).join('<br>') : 'Not recorded'}<br>${v.tests ? num(v.tests) + ' tests' : 'No tests yet'}</p></div>
<div class="tl-step"><button type="button" class="chip" data-go="-1"${i ? '' : ' disabled'}>Earlier</button><button type="button" class="chip" data-go="1"${i < V.length - 1 ? '' : ' disabled'}>Later</button></div>`;
      $$('[data-go]', fig).forEach(b => b.onclick = () => { const go = +b.dataset.go; pick(at + go); const again = $(`[data-go="${go}"]`, fig); (again.disabled ? $(`[data-go="${-go}"]`, fig) : again).focus({ preventScroll: true }); });
    }
    pick(at);
  }

  // ---------- one column per version, shared by the plots below ----------
  function columns(fig, left, top, H, foot) {
    const host = $('.plot', fig), W = Math.max(260, Math.floor(host.clientWidth)), n = D.versions.length;
    host.textContent = '';
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img' }, host);
    const step = (W - left - 6) / n, x = i => left + step * (i + .5);
    let start = 0;
    D.generations.forEach(g => {
      const c = D.versions.filter(v => v.gen === g.id).length, a = left + step * start, b = left + step * (start + c);
      if (start) el('line', { x1: a, x2: a, y1: top, y2: H - foot, class: 'grid' }, svg);
      if (W > 560 && g.id !== 'jr') text(svg, { x: (a + b) / 2, y: H - 6, class: 'tick', 'text-anchor': 'middle' }, { r: 'R', jp: 'Java', rs: 'Rust' }[g.id]);
      start += c;
    });
    return { svg, W, step, x };
  }
  const label = (svg, W, step, x, y) => D.versions.forEach((v, i) => {
    const want = step > 52 ? true : ['1.0.0', '2.0', '0.1.0', '0.6.0', '0.11.0'].includes(v.id);
    if (want) text(svg, { x: x(i), y, class: 'tick', 'text-anchor': i === D.versions.length - 1 && step <= 52 ? 'end' : 'middle', dx: i === D.versions.length - 1 && step <= 52 ? step / 2 : 0 }, v.id === 'port' ? 'first' : short(v).replace('Java 1', 'Java'));
  });

  function abilities(fig) {
    const phone = $('.plot', fig).clientWidth < 700, rowH = phone ? 40 : 30, n = D.abilities.length, H = 34 + n * rowH + 24;
    const { svg, W, step, x } = columns(fig, phone ? 0 : 230, 26, H, 22), V = D.versions;
    svg.setAttribute('aria-label', 'For each ability, a line from the first version that had it to the newest. The same is in the table below.');
    label(svg, W, step, x, 14);
    D.abilities.forEach(([name, id], r) => {
      const i = V.findIndex(v => v.id === id), y = 34 + r * rowH + rowH / 2 + (phone ? 8 : 0), end = x(V.length - 1);
      const g = el('g', { class: 'a-row' }, svg);
      el('rect', { x: 0, y: y - rowH / 2, width: W, height: rowH, fill: 'transparent' }, g);
      if (phone) text(g, i > V.length / 2 ? { x: W - 6, y: y - 10, class: 'c-small a-name', 'text-anchor': 'end' } : { x: Math.max(4, x(i) - 5), y: y - 10, class: 'c-small a-name' }, name);
      else text(g, { x: 0, y: y + 5, class: 'cat' }, name);
      if (i < V.length - 1) el('line', { x1: x(i), x2: end, y1: y, y2: y, class: 'a-line' }, g);
      for (let j = i + 1; j < V.length; j++) el('circle', { cx: x(j), cy: y, r: 2.6, class: 'a-has' }, g);
      el('circle', { cx: x(i), cy: y, r: 6, class: 'a-first' }, g);
      hover(g, `<strong>${esc(name)}</strong><br>First in ${esc(V[i].name)}<br><span>${esc(V[i].when)}</span>`);
    });
  }

  function languages(fig) {
    const L = ['R', 'JavaScript', 'Java', 'Python', 'Rust'], bar = 40, H = 20 + L.length * (bar + 12) + 24;
    const { svg, W, step, x } = columns(fig, 78, 4, H, 22), V = D.versions;
    svg.setAttribute('aria-label', 'Share of the code in each language per version: R and JavaScript first, then Java with Python and R, then only Rust.');
    L.forEach((l, r) => {
      const y0 = 8 + r * (bar + 12) + bar;
      text(svg, { x: 0, y: y0 - 6, class: 'cat' }, l);
      el('line', { x1: 78, x2: W - 6, y1: y0 + .5, y2: y0 + .5, class: 'grid' }, svg);
      V.forEach((v, i) => {
        const c = v.lang && v.lang[l]; if (!c) return; const h = Math.max(1.5, c / lines(v) * bar);
        const b = el('rect', { x: x(i) - step / 2 + 1, y: y0 - h, width: Math.max(2, step - 2), height: h, rx: Math.min(2, h / 2), class: 'bar--accent' }, svg);
        hover(b, `<strong>${esc(v.name)}</strong><br>${Math.round(c / lines(v) * 100)}% ${l}<br><span>${num(c)} of ${num(lines(v))} lines</span>`);
      });
    });
    const j = V.findIndex(v => !v.lang), y = 8 + 5 * (bar + 12) - 12;
    const u = el('rect', { x: x(j) - step / 2 + 1, y: 8, width: Math.max(2, step - 2), height: y - 8, class: 't-unknown' }, svg);
    hover(u, `<strong>${esc(V[j].name)}</strong><br>Java and R, size not recorded`);
  }

  function tests(fig) {
    const H = 20 + 5 * 52 + 24, V = D.versions, { svg, W, step, x } = columns(fig, 44, 14, H, 22), y0 = H - 24, max = 1600, y = v => y0 - v / max * (y0 - 26);
    svg.setAttribute('aria-label', 'Tests per version, from none in 1.0.0 to ' + num(V[V.length - 1].tests) + ' in ' + V[V.length - 1].name);
    [0, 400, 800, 1200, 1600].forEach(v => { el('line', { x1: 44, x2: W - 6, y1: y(v), y2: y(v), class: 'grid' }, svg); text(svg, { x: 36, y: y(v) + 4, class: 'tick', 'text-anchor': 'end' }, num(v)); });
    V.forEach((v, i) => {
      if (!v.tests) return;
      const b = el('rect', { x: x(i) - step / 2 + 1, y: y(v.tests), width: Math.max(2, step - 2), height: y0 - y(v.tests), rx: 2, class: 'bar--accent' }, svg);
      hover(b, `<strong>${esc(v.name)}</strong><br>${num(v.tests)} tests<br><span>${WORD[v.github]}</span>`);
    });
    const last = V.length - 1; text(svg, { x: W - 6, y: y(V[last].tests) - 6, class: 'label', 'text-anchor': 'end' }, num(V[last].tests));
  }

  const KIND = { lineage, abilities, languages, tests };
  fetch(base + 'timeline.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
    D = d;
    const draw = () => $$('[data-tl]').forEach(f => KIND[f.dataset.tl](f));
    draw();
    let w = window.innerWidth, t;
    window.addEventListener('resize', () => { if (window.innerWidth === w) return; w = window.innerWidth; clearTimeout(t); t = setTimeout(draw, 120); });
  }).catch(() => $$('[data-tl] .plot').forEach(p => { p.textContent = 'The plot could not be loaded. The table below holds the same.'; }));
})();
