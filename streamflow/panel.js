/* StreamFLOW site: demo 05, the Panel Builder.
   A small, self-contained version of the planner that is in development in the app: antigens with an
   expression level, a 4-laser cytometer, and a suggester that gives each antigen one fluorochrome.
   Spectra are schematic (published excitation and emission peaks, rounded brightness), not the
   StreamFLOW dye database the app uses. Every result is deterministic: same inputs, same panel. */
(() => {
  'use strict';
  const root = document.getElementById('pb');
  if (!root) return;

  const $ = (s, el = document) => el.querySelector(s);
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionOK = () => !reduceMQ.matches;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const MONO = '"PT Mono", ui-monospace, Consolas, monospace';
  const SANS = '"Commissioner", "Segoe UI", system-ui, sans-serif';

  /* ---------------- the cytometer ---------------- */
  const LASERS = [
    { nm: 405, name: 'Violet', color: '#8F7CFF', dets: [['V1', 450, 50], ['V2', 525, 50], ['V3', 605, 40], ['V4', 780, 60]] },
    { nm: 488, name: 'Blue', color: '#2FB8E8', dets: [['B1', 530, 30], ['B2', 695, 40]] },
    { nm: 561, name: 'Yellow-green', color: '#C8D64A', dets: [['YG1', 586, 15], ['YG2', 670, 30], ['YG3', 780, 60]] },
    { nm: 640, name: 'Red', color: '#E8452C', dets: [['R1', 670, 30], ['R2', 780, 60]] }
  ];
  const DETS = [];
  LASERS.forEach((L, li) => L.dets.forEach(([code, c, w]) => DETS.push({ code, c, w, laser: li, filter: `${c}/${w}` })));

  /* ---------------- fluorochromes (schematic) ----------------
     em: emission peak (nm); b: brightness class 1-5; x: relative excitation by the 405, 488, 561 and 640 nm
     lasers; d: a tandem's leftover donor emission [peak, height]. */
  const DYES = [
    { n: 'BV421', em: 421, b: 5, x: [1, 0, 0, 0] },
    { n: 'Pacific Blue', em: 455, b: 2, x: [0.95, 0, 0, 0] },
    { n: 'BV510', em: 510, b: 2, x: [1, 0.05, 0, 0] },
    { n: 'BV605', em: 603, b: 4, x: [1, 0.08, 0.03, 0], d: [421, 0.05] },
    { n: 'BV785', em: 785, b: 3, x: [1, 0.05, 0.03, 0.05], d: [421, 0.05] },
    { n: 'FITC', em: 519, b: 2, x: [0.05, 1, 0, 0] },
    { n: 'PerCP-Cy5.5', em: 695, b: 3, x: [0.25, 1, 0.25, 0.02] },
    { n: 'PE', em: 578, b: 5, x: [0.05, 0.6, 1, 0] },
    { n: 'PE-Cy5', em: 667, b: 4, x: [0.05, 0.55, 1, 0.35], d: [578, 0.06] },
    { n: 'PE-Cy7', em: 778, b: 4, x: [0.05, 0.55, 1, 0.03], d: [578, 0.06] },
    { n: 'APC', em: 660, b: 4, x: [0, 0, 0.25, 1] },
    { n: 'APC-Cy7', em: 785, b: 2, x: [0, 0, 0.12, 1], d: [660, 0.08] }
  ];
  const emission = (dye, nm) => {
    const s = nm < dye.em ? 13 : 30;
    let v = Math.exp(-((nm - dye.em) ** 2) / (2 * s * s));
    if (dye.d) v += dye.d[1] * Math.exp(-((nm - dye.d[0]) ** 2) / (2 * 14 * 14));
    return v;
  };
  // Signal of each dye in each detector: excitation by that detector's laser x emission inside its band.
  DYES.forEach(dye => {
    dye.sig = DETS.map(D => {
      let s = 0;
      for (let nm = D.c - D.w / 2; nm <= D.c + D.w / 2; nm += 2) s += emission(dye, nm);
      return dye.x[D.laser] * s / (D.w / 2 + 1);
    });
    dye.det = dye.sig.indexOf(Math.max(...dye.sig));
    dye.laser = dye.x.indexOf(Math.max(...dye.x));
    dye.color = emColor(dye.em);
  });
  function emColor(nm) {
    if (nm < 440) return '#8F7CFF';
    if (nm < 480) return '#4C8DFF';
    if (nm < 535) return '#3FCF7A';
    if (nm < 570) return '#C8D64A';
    if (nm < 600) return '#F2C14E';
    if (nm < 640) return '#F29A2E';
    if (nm < 690) return '#E8452C';
    if (nm < 740) return '#D23A5E';
    return '#B65A8C';
  }
  const cosine = (a, b) => {
    let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
    return ab / Math.sqrt(aa * bb || 1);
  };
  const SIM = DYES.map(a => DYES.map(b => cosine(a.sig, b.sig)));

  /* ---------------- the panel ---------------- */
  const LEVELS = ['Dim', 'Medium', 'Bright'];
  const NEED = { Dim: 4, Medium: 2, Bright: 1 };
  const START = [['CD3', 'Bright'], ['CD4', 'Bright'], ['CD8', 'Bright'], ['CD45RA', 'Medium'], ['CCR7', 'Dim'], ['CD25', 'Dim'], ['CD127', 'Medium']];
  // Antigens found on the same cells: a spectral overlap between them costs four times as much.
  const SAME = [['CD3', 'CD4'], ['CD3', 'CD8'], ['CD4', 'CD25'], ['CD4', 'CD127'], ['CD25', 'CD127'], ['CD45RA', 'CCR7']];
  const ags = START.map(([name, level]) => ({ name, level, dye: -1, lock: false }));
  const together = (i, j) => SAME.some(([a, b]) => (ags[i].name === a && ags[j].name === b) || (ags[i].name === b && ags[j].name === a));
  const overlapCost = (i, di, j, dj) => 6 * Math.max(0, SIM[di][dj] - 0.3) * (together(i, j) ? 4 : 1);

  /* The suggester: an exact branch-and-bound search. Antigens are placed in order of need (dimmest first);
     each candidate scores need x brightness, minus the overlap cost with what is already placed. Hard rules:
     one fluorochrome per antigen, each used once, one fluorochrome per detector, locked choices stay. */
  function suggest(forced) {
    const fix = ags.map((a, i) => (forced && forced[0] === i ? forced[1] : a.lock ? a.dye : -1));
    const order = ags.map((_, i) => i).sort((p, q) => NEED[ags[q].level] - NEED[ags[p].level] || p - q);
    const usedDye = new Array(DYES.length).fill(false), usedDet = new Array(DETS.length).fill(false);
    const pick = new Array(ags.length).fill(-1);
    let best = -Infinity, bestPick = null;
    const maxB = Math.max(...DYES.map(d => d.b));
    const tail = order.map((_, k) => order.slice(k).reduce((s, i) => s + NEED[ags[i].level] * maxB, 0));
    (function go(k, score) {
      if (k === order.length) { if (score > best + 1e-9) { best = score; bestPick = pick.slice(); } return; }
      if (score + tail[k] <= best + 1e-9) return;
      const i = order[k];
      const cands = fix[i] >= 0 ? [fix[i]] : DYES.map((_, d) => d).sort((p, q) => DYES[q].b - DYES[p].b || p - q);
      for (const d of cands) {
        if (usedDye[d] || usedDet[DYES[d].det]) continue;
        let s = score + NEED[ags[i].level] * DYES[d].b;
        for (let j = 0; j < ags.length; j++) if (pick[j] >= 0) s -= overlapCost(i, d, j, pick[j]);
        usedDye[d] = usedDet[DYES[d].det] = true; pick[i] = d;
        go(k + 1, s);
        usedDye[d] = usedDet[DYES[d].det] = false; pick[i] = -1;
      }
    })(0, 0);
    return { pick: bestPick, score: best, order };
  }

  /* ---------------- DOM ---------------- */
  const rowsEl = $('#pb-rows'), cytEl = $('#pb-cyt'), checksEl = $('#pb-checks'), live = $('#pb-live');
  const suggestBtn = $('#pb-suggest'), resetBtn = $('#pb-reset'), canvas = $('#pb-spec');
  let openAlt = -1;

  const dots = b => '●'.repeat(b) + '○'.repeat(5 - b);
  // the rows are written anew on every change: give the keyboard its place back
  const place = () => { const f = document.activeElement; if (!f || !rowsEl.contains(f)) return null; const tr = f.closest('tr[data-i]'); return { i: tr ? tr.dataset.i : openAlt, k: f.dataset.level ? `[data-level="${f.dataset.level}"]` : f.dataset.dye ? `.pb-opt[data-dye="${f.dataset.dye}"]` : f.classList.contains('pb-unlock') ? '.pb-unlock' : '.pb-chip' }; };
  function renderRows() {
    const was = place(); writeRows();
    if (was) { const b = rowsEl.querySelector(was.k.startsWith('.pb-o') || was.k === '.pb-unlock' ? was.k : `tr[data-i="${was.i}"] ${was.k}`) || rowsEl.querySelector(`tr[data-i="${was.i}"] .pb-chip`); if (b) b.focus({ preventScroll: true }); }
  }
  function writeRows() {
    rowsEl.innerHTML = ags.map((a, i) => {
      const d = a.dye >= 0 ? DYES[a.dye] : null;
      const seg = LEVELS.map(l => `<button type="button" role="radio" aria-checked="${a.level === l}" data-level="${l}" aria-label="${l}">${l === 'Medium' ? '<span class="pb-lv-l">Medium</span><span class="pb-lv-s">Med</span>' : l}</button>`).join('');
      const chip = d
        ? `<span class="pb-dot" style="background:${d.color}"></span><span class="pb-chip__name">${d.n}</span>${a.lock ? '<svg class="ico pb-lock" aria-hidden="true"><use href="#i-lock"/></svg><span class="sr-only">, locked</span>' : ''}`
        : '<span class="pb-chip__none" aria-hidden="true">–</span><span class="sr-only">Not placed</span>';
      const det = d ? `<b>${DETS[d.det].code}</b> ${DETS[d.det].filter}` : '–';
      let html = `<tr data-i="${i}"><th scope="row">${a.name}</th>
        <td><div class="seg seg--small pb-seg" role="radiogroup" aria-label="${a.name} expression">${seg}</div></td>
        <td><button type="button" class="pb-chip" aria-expanded="${openAlt === i}" ${openAlt === i ? `aria-controls="pb-alt-${i}"` : ''} ${d ? '' : 'disabled'}>${chip}</button></td>
        <td class="pb-col-det mono">${det}</td></tr>`;
      if (openAlt === i) html += `<tr class="pb-alt"><td colspan="4"><div id="pb-alt-${i}" class="pb-alt__in" role="group" aria-label="Fluorochromes for ${a.name}, best fit first">${altOptions(i)}</div></td></tr>`;
      return html;
    }).join('');
    rowsEl.querySelectorAll('.pb-seg').forEach(g => wireSeg(g));
  }
  function altOptions(i) {
    const base = suggest().score;
    const opts = DYES.map((d, k) => ({ k, r: suggest([i, k]) }))
      .filter(o => o.r.pick)
      .sort((p, q) => q.r.score - p.r.score || p.k - q.k);
    const head = `<p class="pb-alt__head">Pick one to lock it; the rest of the panel refits around it.${ags[i].lock ? ' <button type="button" class="text-btn pb-unlock">Unlock</button>' : ''}</p>`;
    return head + '<ul class="pb-alt__list">' + opts.map(o => {
      const d = DYES[o.k], cur = ags[i].dye === o.k;
      const delta = o.r.score - base;
      return `<li><button type="button" class="pb-opt${cur ? ' is-current' : ''}" data-dye="${o.k}" aria-pressed="${cur}">
        <span class="pb-dot" style="background:${d.color}"></span><span class="pb-opt__name">${d.n}</span>
        <span class="pb-opt__meta mono">${DETS[d.det].code} · <span aria-label="brightness ${d.b} of 5">${dots(d.b)}</span></span>
        <span class="pb-opt__fit mono">${Math.abs(delta) < 0.05 ? 'best fit' : delta.toFixed(1)}</span></button></li>`;
    }).join('') + '</ul>';
  }
  function wireSeg(g) {
    const i = +g.closest('tr').dataset.i;
    const btns = [...g.querySelectorAll('[role="radio"]')];
    btns.forEach(b => {
      b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1;
      b.addEventListener('click', () => setLevel(i, b.dataset.level));
    });
    g.addEventListener('keydown', e => {
      const k = btns.indexOf(document.activeElement);
      if (k < 0) return;
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      setLevel(i, btns[(k + step + 3) % 3].dataset.level, true);
    });
  }

  function renderCyt() {
    const byDet = new Map(ags.filter(a => a.dye >= 0).map(a => [DYES[a.dye].det, a]));
    cytEl.innerHTML = LASERS.map((L, li) => `<div class="pb-laser">
      <p class="pb-laser__name mono"><span class="pb-dot" style="background:${L.color}"></span>${L.nm} nm</p>
      <ul class="pb-slots">${DETS.map((D, k) => [D, k]).filter(([D]) => D.laser === li).map(([D, k]) => {
        const a = byDet.get(k), d = a ? DYES[a.dye] : null;
        return `<li class="pb-slot${d ? ' is-on' : ''}" data-k="${k}" style="${d ? `--c:${d.color}` : ''}">
          <span class="pb-slot__code mono">${D.code} <span>${D.filter}</span></span>
          <span class="pb-slot__dye">${d ? `${d.n}<em>${a.name}</em>` : '<em>free</em>'}</span></li>`;
      }).join('')}</ul></div>`).join('');
  }

  function renderChecks() {
    const placed = ags.filter(a => a.dye >= 0);
    let most = null;
    for (let i = 0; i < ags.length; i++) for (let j = i + 1; j < ags.length; j++) {
      if (ags[i].dye < 0 || ags[j].dye < 0) continue;
      const s = SIM[ags[i].dye][ags[j].dye];
      if (!most || s > most.s) most = { s, a: ags[i].name, b: ags[j].name };
    }
    checksEl.innerHTML = `<div><dt>Antigens placed</dt><dd class="mono">${placed.length} of ${ags.length}</dd></div>
      <div><dt>Detectors used</dt><dd class="mono">${placed.length} of ${DETS.length}</dd></div>
      <div><dt>Most alike</dt><dd class="mono">${most ? `${most.a} · ${most.b} ${most.s.toFixed(2)}` : '–'}</dd></div>`;
  }

  /* ---------------- spectra ---------------- */
  const amp = DYES.map(() => 0), target = DYES.map(() => 0);
  const label = DYES.map(() => '');
  let anim = 0;
  function animate() {
    if (anim) return;
    let last = performance.now();
    const tick = now => {
      const dt = Math.min(64, now - last); last = now;
      let moving = false;
      for (let k = 0; k < amp.length; k++) {
        const diff = target[k] - amp[k];
        if (Math.abs(diff) > 0.002) { amp[k] += diff * (1 - Math.exp(-dt / 95)); moving = true; } else amp[k] = target[k];
      }
      draw();
      anim = moving ? requestAnimationFrame(tick) : 0;
    };
    anim = requestAnimationFrame(tick);
  }
  function setup() {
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
  function draw() {
    const s = setup();
    if (!s) return;
    const { ctx, w, h } = s, cs = getComputedStyle(document.documentElement), tk = k => cs.getPropertyValue(k).trim(), INK = tk('--text'), DIM = tk('--muted'), RULE = tk('--control'), light = !window.matchMedia('(prefers-color-scheme: dark)').matches;
    // light curves are darkened on the light page so a yellow dye stays visible
    const shade = c => { if (!light) return c; const n = parseInt(c.slice(1), 16), f = .72; return `rgb(${(n >> 16) * f | 0},${(n >> 8 & 255) * f | 0},${(n & 255) * f | 0})`; };
    const narrow = w < 520;
    const left = narrow ? 40 : 96, right = 12, bottom = 22, top = 4, NM0 = 400, NM1 = 850;
    const rowH = (h - top - bottom) / LASERS.length;
    const X = nm => left + (nm - NM0) / (NM1 - NM0) * (w - left - right);
    ctx.textBaseline = 'alphabetic';
    LASERS.forEach((L, li) => {
      const y0 = top + li * rowH, base = y0 + rowH - 18, H = rowH - 30;
      // detector bands
      DETS.forEach(D => {
        if (D.laser !== li) return;
        ctx.fillStyle = light ? 'rgba(20, 17, 11, 0.06)' : 'rgba(229, 236, 245, 0.07)';
        ctx.fillRect(X(D.c - D.w / 2), base - H, X(D.c + D.w / 2) - X(D.c - D.w / 2), H);
      });
      // laser line
      ctx.strokeStyle = shade(L.color); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X(L.nm), base - H - 2); ctx.lineTo(X(L.nm), base); ctx.stroke();
      // emission, height = excitation by this laser
      DYES.forEach((d, k) => {
        const a = amp[k] * d.x[li];
        if (a < 0.02) return;
        const primary = d.laser === li;
        ctx.beginPath();
        for (let nm = NM0; nm <= NM1; nm += 2) {
          const x = X(nm), y = base - emission(d, nm) * a * H;
          nm === NM0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        if (primary) {
          ctx.lineTo(X(NM1), base); ctx.lineTo(X(NM0), base); ctx.closePath();
          ctx.globalAlpha = 0.28 * Math.min(1, amp[k] * 1.4); ctx.fillStyle = d.color; ctx.fill(); ctx.globalAlpha = 1;
          ctx.strokeStyle = shade(d.color); ctx.lineWidth = 1.75; ctx.setLineDash([]);
          ctx.stroke();
          if (amp[k] > 0.6 && label[k]) {
            ctx.font = `600 12px ${SANS}`; ctx.fillStyle = INK; ctx.textAlign = 'center';
            const tx = clamp(X(d.em), left + 24, w - right - 24);
            ctx.globalAlpha = clamp((amp[k] - 0.6) / 0.3, 0, 1);
            ctx.fillText(label[k], tx, base - a * H - 6);
            ctx.globalAlpha = 1;
          }
        } else {
          ctx.strokeStyle = shade(d.color); ctx.lineWidth = 1.25; ctx.setLineDash([4, 4]);
          ctx.stroke(); ctx.setLineDash([]);
        }
      });
      // baseline, with each detector named under its band
      ctx.strokeStyle = RULE; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(left, base + 0.5); ctx.lineTo(w - right, base + 0.5); ctx.stroke();
      ctx.font = `10px ${MONO}`; ctx.fillStyle = DIM; ctx.textAlign = 'center';
      DETS.forEach(D => { if (D.laser === li) ctx.fillText(D.code, X(D.c), base + 12); });
      if (!narrow) {
        ctx.textAlign = 'left';
        ctx.font = `500 15px ${SANS}`; ctx.fillStyle = INK; ctx.fillText(`${L.nm} nm`, 0, y0 + 26);
        ctx.font = `12px ${SANS}`; ctx.fillStyle = DIM; ctx.fillText(L.name, 0, y0 + 44);
      } else {
        // narrow screens: the laser sits in the left margin, clear of the curves
        ctx.textAlign = 'left'; ctx.font = `11px ${MONO}`; ctx.fillStyle = INK;
        ctx.fillText(String(L.nm), 0, y0 + 16);
      }
    });
    ctx.font = `11px ${MONO}`; ctx.fillStyle = DIM; ctx.textAlign = 'center';
    [400, 500, 600, 700, 800].forEach(nm => { ctx.fillText(nm === 800 ? '800 nm' : String(nm), X(nm), h - 4); });
  }

  /* ---------------- state changes ---------------- */
  let timers = [];
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  function apply(pick, order, staged) {
    clearTimers();
    const changed = order.filter(i => ags[i].dye !== pick[i]);
    const step = i => {
      ags[i].dye = pick[i];
      DYES.forEach((_, k) => { const owner = ags.find(a => a.dye === k); target[k] = owner ? 1 : 0; label[k] = owner ? owner.name : label[k]; });
      renderRows(); renderCyt(); renderChecks();
      const tr = rowsEl.querySelector(`tr[data-i="${i}"]`);
      if (tr && motionOK()) tr.classList.add('is-new');
      const slot = pick[i] >= 0 && cytEl.querySelector(`[data-k="${DYES[pick[i]].det}"]`);
      if (slot && motionOK()) slot.classList.add('is-new');
      if (motionOK()) animate(); else { amp.splice(0, amp.length, ...target); draw(); }
    };
    if (!changed.length) { renderRows(); renderCyt(); renderChecks(); draw(); }
    else if (!motionOK() || !staged) { changed.forEach(i => { ags[i].dye = pick[i]; }); step(changed[changed.length - 1]); }
    else changed.forEach((i, n) => timers.push(setTimeout(() => step(i), n * 150)));
    say('Panel: ' + ags.map((a, i) => `${a.name} ${DYES[pick[i]].n}`).join(', ') + '.');
  }
  const say = (() => { let t = 0; return msg => { clearTimeout(t); t = setTimeout(() => { live.textContent = msg; }, 400); }; })();
  function run(staged) {
    const s = suggest();
    if (!s.pick) return;
    apply(s.pick, s.order, staged);
  }
  function setLevel(i, level, focus) {
    if (ags[i].level === level) return;
    ags[i].level = level;
    openAlt = -1;
    if (ags.some(a => a.dye >= 0)) run(true); else renderRows();
    if (focus) { const b = rowsEl.querySelector(`tr[data-i="${i}"] [data-level="${level}"]`); if (b) b.focus(); }
  }

  rowsEl.addEventListener('click', e => {
    const chip = e.target.closest('.pb-chip');
    if (chip) {
      const i = +chip.closest('tr').dataset.i;
      openAlt = openAlt === i ? -1 : i;
      renderRows(); renderCyt();
      const again = rowsEl.querySelector(`tr[data-i="${i}"] .pb-chip`); if (again) again.focus();
      return;
    }
    const opt = e.target.closest('.pb-opt');
    if (opt) {
      const i = openAlt, k = +opt.dataset.dye;
      const r = suggest([i, k]);
      ags[i].lock = true; // the search keeps a locked fluorochrome from now on
      openAlt = -1;
      apply(r.pick, r.order, true);
      const again = rowsEl.querySelector(`tr[data-i="${i}"] .pb-chip`); if (again) again.focus();
      return;
    }
    if (e.target.closest('.pb-unlock')) {
      const i = openAlt;
      ags[i].lock = false; openAlt = -1;
      run(true);
    }
  });
  rowsEl.addEventListener('keydown', e => {
    if (e.key === 'Escape' && openAlt >= 0) {
      const i = openAlt; openAlt = -1; renderRows();
      const again = rowsEl.querySelector(`tr[data-i="${i}"] .pb-chip`); if (again) again.focus();
    }
  });
  suggestBtn.addEventListener('click', () => {
    ags.forEach(a => { a.dye = -1; });
    DYES.forEach((_, k) => { target[k] = 0; amp[k] = 0; });
    openAlt = -1;
    renderRows(); renderCyt(); renderChecks(); draw();
    run(true);
  });
  resetBtn.addEventListener('click', () => {
    clearTimers();
    START.forEach(([name, level], i) => Object.assign(ags[i], { name, level, dye: -1, lock: false }));
    openAlt = -1;
    DYES.forEach((_, k) => { target[k] = 0; });
    renderRows(); renderCyt(); renderChecks();
    if (motionOK()) animate(); else { amp.fill(0); draw(); }
    say('Panel cleared.');
  });

  renderRows(); renderCyt(); renderChecks();
  if ('ResizeObserver' in window) new ResizeObserver(() => draw()).observe(canvas);
  else window.addEventListener('resize', draw);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => draw());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  draw();

  // The moment this demo earns: when it scrolls into view the suggester places the panel, dimmest antigen
  // first, the way the search itself works.
  let started = false;
  const begin = () => { if (!started) { started = true; run(true); } };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.disconnect(); setTimeout(begin, motionOK() ? 250 : 0); } }), { rootMargin: '0px 0px -20% 0px' });
    io.observe(root);
  } else begin();
})();
