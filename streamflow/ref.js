/* StreamFLOW reference pages: the menu sheet on small screens and the contents list that follows the reading. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  // Menu sheet with a focus trap (same behaviour as the overview page).
  const btn = $('.nav__menu'), sheet = $('#nav-sheet'), close = $('.sheet__close');
  if (btn && sheet && close) {
    const focusables = () => $$('a[href], button:not([disabled])', sheet);
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); hide(true); return; }
      if (e.key !== 'Tab') return;
      const f = focusables(), first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const show = () => { sheet.hidden = false; btn.setAttribute('aria-expanded', 'true'); document.body.style.overflow = 'hidden'; document.addEventListener('keydown', onKey); close.focus(); };
    function hide(returnFocus) {
      if (sheet.hidden) return;
      sheet.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; document.removeEventListener('keydown', onKey);
      if (returnFocus) btn.focus();
    }
    btn.addEventListener('click', show);
    close.addEventListener('click', () => hide(true));
    $$('a', sheet).forEach(a => a.addEventListener('click', () => hide(false)));
    window.matchMedia('(min-width: 1025px)').addEventListener('change', e => { if (e.matches) hide(false); });
  }

  // A picture opens at full size in the theme the reader has.
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const full = () => $$('a[data-full]').forEach(a => { a.href = a.href.replace(/-(light|dark)\.webp/, dark.matches ? '-dark.webp' : '-light.webp'); });
  dark.addEventListener('change', full); full();

  // Two looks of one window: the switch swaps the picture in place. Without this script both are shown.
  $$('[data-looks]').forEach(box => {
    const seg = $('.seg', box), to = $$('[data-to]', seg), figs = $$('[data-look]', box);
    const pick = (b, focus) => {
      to.forEach(x => { x.setAttribute('aria-checked', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
      figs.forEach(f => { f.hidden = f.dataset.look !== b.dataset.to; });
      if (focus) b.focus();
    };
    // the picture not shown yet is fetched as soon as the switch is approached, so the change is at once
    const ready = () => $$('img', box).forEach(i => { i.loading = 'eager'; });
    box.addEventListener('pointerenter', ready, { once: true }); seg.addEventListener('focusin', ready, { once: true });
    to.forEach((b, k) => {
      b.addEventListener('click', () => pick(b));
      b.addEventListener('keydown', e => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (step) { e.preventDefault(); pick(to[(k + step + to.length) % to.length], true); }
      });
    });
    seg.hidden = false; pick(to.find(b => b.getAttribute('aria-checked') === 'true'));
  });

  // Contents list: mark the section being read.
  const links = $$('.toc a[href^="#"]');
  const byId = new Map(links.map(a => [decodeURIComponent(a.getAttribute('href').slice(1)), a]));
  const targets = Array.from(byId.keys()).map(id => document.getElementById(id)).filter(Boolean);
  if (targets.length) {
    let now = null, wait = 0;
    const mark = () => {
      wait = 0;
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const at = end ? targets[targets.length - 1] : targets.filter(t => t.getBoundingClientRect().top <= window.innerHeight * .35).pop() || targets[0];
      if (at === now) return; now = at;
      links.forEach(a => a.removeAttribute('aria-current'));
      const a = byId.get(at.id);
      a.setAttribute('aria-current', 'true');
      // keep the parent entry lit while a sub-entry is current
      const parent = a.closest('ol ol') && a.closest('ol ol').parentElement.querySelector(':scope > a');
      if (parent) parent.setAttribute('aria-current', 'true');
    };
    window.addEventListener('scroll', () => { if (!wait) wait = requestAnimationFrame(mark); }, { passive: true });
    mark();
  }
})();
