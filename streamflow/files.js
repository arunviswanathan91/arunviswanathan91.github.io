/* Features, "Open your files": every opened file as one dot, FCS version across, maker down.
   The numbers are read from the table below it, which stays the one source. Without this script the table is simply open. */
(function () {
  'use strict';
  const fig = document.querySelector('[data-files]');
  if (!fig) return;
  const table = fig.querySelector('table'), out = fig.querySelector('.files__plot'), say = fig.querySelector('.files__say'), rest = say.textContent;
  const vers = Array.from(table.querySelectorAll('thead th')).slice(1).map(t => t.textContent);
  const makers = [];
  table.querySelectorAll('tbody tr').forEach(tr => {
    const name = tr.querySelector('th').textContent;
    if (tr.classList.contains('is-group')) makers.push({ name, models: [] });
    else makers[makers.length - 1].models.push({ name, n: Array.from(tr.querySelectorAll('td')).map(td => +td.textContent || 0) });
  });
  makers.pop(); // the row of totals
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x) n.textContent = x; return n; };
  const files = n => n + (n === 1 ? ' file' : ' files');
  const all = [];
  let pinned = null;

  function show(m) {
    fig.classList.toggle('is-picking', !!m);
    all.forEach(x => { x.dots.forEach(d => d.classList.toggle('is-on', x === m)); x.b.classList.toggle('is-on', x === m); });
    say.textContent = m ? m.full + ': ' + vers.map((v, k) => m.n[k] ? files(m.n[k]) + ' in ' + v : '').filter(Boolean).join(', ') : rest;
  }
  const pin = m => { pinned = pinned === m ? null : m; all.forEach(x => x.b.setAttribute('aria-pressed', String(x === pinned))); show(pinned); };

  const head = el('div', 'files__row files__head');
  head.append(el('span'));
  vers.forEach((v, k) => { const c = el('span', 'files__ver', v); c.append(el('b', '', files(makers.reduce((s, g) => s + g.models.reduce((a, m) => a + m.n[k], 0), 0)))); head.append(c); });
  out.append(head);

  const NS = 'http://www.w3.org/2000/svg', STEP = 3.55, R = 2.5;
  makers.forEach(g => {
    const row = el('div', 'files__row'), side = el('div', 'files__side'), list = el('div', 'files__names');
    side.append(el('p', 'files__maker', g.name), list); row.append(side);
    g.models.forEach(m => {
      m.full = g.name === 'Others' || /not named/.test(m.name) ? m.name : g.name + ' ' + m.name;
      m.dots = []; m.b = el('button', '', m.name); m.b.type = 'button'; m.b.setAttribute('aria-pressed', 'false');
      m.b.addEventListener('pointerenter', () => show(m)); m.b.addEventListener('pointerleave', () => show(pinned));
      m.b.addEventListener('focus', () => show(m)); m.b.addEventListener('blur', () => show(pinned));
      m.b.addEventListener('click', () => pin(m));
      list.append(m.b); all.push(m);
    });
    vers.forEach((v, k) => {
      const cell = el('div', 'files__cell'), here = g.models.filter(m => m.n[k]).sort((a, b) => b.n[k] - a.n[k]), n = here.reduce((s, m) => s + m.n[k], 0);
      cell.dataset.v = v;
      if (n) {
        // seeds of a sunflower: even spacing from the middle outwards, so the area of a cloud is its number of files
        const r = STEP * Math.sqrt(n) + R + 1, svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', [-r, -r, 2 * r, 2 * r].join(' ')); svg.setAttribute('width', 2 * r); svg.setAttribute('height', 2 * r); svg.setAttribute('aria-hidden', 'true');
        let i = 0;
        here.forEach(m => {
          for (let q = 0; q < m.n[k]; q++, i++) {
            const c = document.createElementNS(NS, 'circle'), a = i * 2.399963, d = STEP * Math.sqrt(i + .5);
            c.setAttribute('cx', (d * Math.cos(a)).toFixed(2)); c.setAttribute('cy', (d * Math.sin(a)).toFixed(2)); c.setAttribute('r', R);
            c.addEventListener('pointerenter', () => show(m)); c.addEventListener('click', () => pin(m));
            m.dots.push(c); svg.append(c);
          }
        });
        svg.addEventListener('pointerleave', () => show(pinned));
        cell.append(svg, el('span', 'files__n', String(n)));
      } else cell.classList.add('is-empty');
      row.append(cell);
    });
    out.append(row);
  });
  fig.addEventListener('keydown', e => { if (e.key === 'Escape' && pinned) { pin(pinned); } });
  fig.classList.add('is-drawn');
  fig.querySelector('details').open = false;
})();
