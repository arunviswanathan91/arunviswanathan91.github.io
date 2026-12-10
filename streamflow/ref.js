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

  // Contents list: mark the section being read.
  const links = $$('.toc a[href^="#"]');
  const byId = new Map(links.map(a => [decodeURIComponent(a.getAttribute('href').slice(1)), a]));
  const targets = Array.from(byId.keys()).map(id => document.getElementById(id)).filter(Boolean);
  if (targets.length && 'IntersectionObserver' in window) {
    const visible = new Set();
    const mark = () => {
      const first = targets.find(t => visible.has(t));
      if (!first) return;
      links.forEach(a => a.removeAttribute('aria-current'));
      const a = byId.get(first.id);
      a.setAttribute('aria-current', 'true');
      // keep the parent entry lit while a sub-entry is current
      const parent = a.closest('ol ol') && a.closest('ol ol').parentElement.querySelector(':scope > a');
      if (parent) parent.setAttribute('aria-current', 'true');
    };
    const io = new IntersectionObserver(es => {
      es.forEach(e => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
      mark();
    }, { rootMargin: '-20% 0px -65% 0px' });
    targets.forEach(t => io.observe(t));
  }
})();
