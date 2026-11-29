/* Arun's Workspace redesign demo: shell, views and interactions. Renders only from window.DEMO (data.js).
   Style: Data terminal (dark), icon rail. Face: the brand green as the one selection line and main data hue.
   Signature: the day thread on Home. */
(() => {
  const D = window.DEMO;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const DUR = 180, DUR_CHART = 220, EASE = 'cubic-bezier(0.2, 0, 0, 1)';
  // the turning icon gradient is SVG animation, which ignores CSS media queries, so reduced motion pauses it here
  const syncDefs = () => { const g = document.getElementById('grain-defs'); if (g?.pauseAnimations) reduce.matches ? g.pauseAnimations() : g.unpauseAnimations(); };
  syncDefs(); reduce.addEventListener?.('change', syncDefs);
  const animate = (el, frames, ms = DUR) =>(reduce.matches || !el.animate ? null : el.animate(frames, { duration: ms, easing: EASE }));
  const MINUS = '−';

  // ---------- smooth updates ----------
  // A state change patches the card in place instead of rebuilding it, so nothing flickers, moving parts
  // (tab lines, bars, tints) transition from where they were, and focus stays put. Children with data-key
  // keep their identity across reorders; an element with data-keep keeps its own children (a painted scene).
  // Only elements that are genuinely new arrive, with a short rise.
  function morph(el, html) {
    if (!el.firstChild) { el.innerHTML = html; return; }
    const t = document.createElement('template'); t.innerHTML = html;
    const before = reduce.matches ? null : measure(el);
    patchKids(el, t.content);
    if (before) glide(before);
  }
  // anything that changes place inside the card because a neighbour changed (a Reset button arriving, a figure
  // growing) glides from where it was instead of jumping: each box is compared with its own parent, so nested
  // moves never double up. Painted scenes, SVG and tab lines move by their own rules and are left out.
  const SKIP_GLIDE = ':scope *:not([data-keep] *):not(svg *):not(svg):not(.ind)';
  function measure(root) {
    const m = [];
    root.querySelectorAll(SKIP_GLIDE).forEach((n) => {
      const p = n.parentElement, r = n.getBoundingClientRect(), pr = p.getBoundingClientRect();
      if (r.width || r.height) m.push([n, p, r.left - pr.left, r.top - pr.top]);
    });
    return m;
  }
  function glide(m) {
    for (const [n, p, x, y] of m) {
      if (!n.isConnected || n.parentElement !== p) continue;
      const r = n.getBoundingClientRect(), pr = p.getBoundingClientRect(), dx = x - (r.left - pr.left), dy = y - (r.top - pr.top);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      if (getComputedStyle(n).display === 'inline') continue;
      n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    }
  }
  function patchKids(a, b) {
    const old = [...a.childNodes], keyed = new Map();
    old.forEach((n) => { if (n.nodeType === 1 && n.dataset.key) keyed.set(n.dataset.key, n); });
    const loose = old.filter((n) => !(n.nodeType === 1 && n.dataset.key));
    let i = 0; const used = new Set(), out = [];
    for (const nb of [...b.childNodes]) {
      let m = null;
      if (nb.nodeType === 1 && nb.dataset.key) { m = keyed.get(nb.dataset.key); if (m && m.tagName !== nb.tagName) m = null; }
      else while (i < loose.length) { const c = loose[i++]; if (c.nodeType === nb.nodeType && (c.nodeType !== 1 || c.tagName === nb.tagName)) { m = c; break; } }
      if (m) { used.add(m); patchNode(m, nb); out.push(m); } else { nb.__new = true; out.push(nb); }
    }
    old.forEach((n) => { if (!used.has(n)) n.remove(); });
    out.forEach((n, k) => {
      if (a.childNodes[k] !== n) a.insertBefore(n, a.childNodes[k] || null);
      if (n.__new) { delete n.__new; if (n.nodeType === 1) animate(n, [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], 220); }
    });
  }
  function patchNode(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    // style is often owned by script (tab lines, bars), so it is only ever set, never stripped
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && name !== 'style' && name !== 'tabindex') a.removeAttribute(name);
    if (a.tagName === 'INPUT') { if (a !== document.activeElement && b.hasAttribute('value')) a.value = b.getAttribute('value'); a.checked = b.hasAttribute('checked'); }
    if (!a.hasAttribute('data-keep')) patchKids(a, b);
  }
  // a label that changes (Play and Pause, Start and Resume) is laid out at the width of its longest word,
  // so the controls beside it never shift; the words roll over each other instead of blinking
  const swapLabel = (cur, all) => `<span class="lab-swap">${all.map((l) => `<span class="${l === cur ? 'on' : ''}"${l === cur ? '' : ' aria-hidden="true"'}>${esc(l)}</span>`).join('')}</span>`;

  // ---------- clock: the demo's Monday 30 November 2026, 10:40, running in real time ----------
  const t0 = performance.now();
  const now = () => new Date(D.START.getTime() + (performance.now() - t0));
  const nowMin = () => { const d = now(); return d.getHours() * 60 + d.getMinutes(); };
  const two = (n) => String(n).padStart(2, '0');
  const clock = (m) => `${two(Math.floor(m / 60) % 24)}:${two(m % 60)}`;
  const mmss = (s) => `${two(Math.floor(s / 60))}:${two(Math.floor(s % 60))}`;

  // ---------- formatting ----------
  const money = (c) => (c < 0 ? MINUS : '') + '€' + (Math.abs(c) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const parse = (iso) => new Date(iso + 'T00:00:00');
  const dayDiff = (iso) => Math.round((parse(iso) - parse(D.TODAY)) / 864e5);
  const fmtDay = (iso) => parse(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  const longDate = (iso) => parse(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', '');
  const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const gapWords = (iso) => { const d = dayDiff(iso); return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d < 0 ? `${-d} days ago` : `in ${d} days`; };
  const dueShort = (iso) => { const d = dayDiff(iso); return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d < 7 ? parse(iso).toLocaleDateString('en-GB', { weekday: 'short' }) : fmtDay(iso); };

  // ---------- icons (lucide outlines, the project's icon set) ----------
  const P = {
    home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    today: '<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
    research: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    bench: '<path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7M7 16h10"/>',
    money: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    focus: '<path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/>',
    settings: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    workflows: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    chev: '<path d="m6 9 6 6 6-6"/>',
    check: '<path d="M2 6.5 4.5 9 10 3"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    chevs: '<path d="m6 17 5-5-5-5M13 17l5-5-5-5"/>',
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    ext: '<path d="M7 17 17 7M8 7h9v9"/>',
    flame: '<path d="M12 3c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-1.6.7-2.7 1.5-3.5.3 1.4 1 2 1.8 2 0-2.6-.3-4.6.7-7z"/>',
  };
  const icon = (n, vb = '0 0 24 24') => `<svg viewBox="${vb}" aria-hidden="true">${P[n]}</svg>`;

  // ---------- views and groups ----------
  // Rail groups: the real app's menu (dashboard-app/src/lib/menuPrefs.ts) split into icon-sized groups.
  // Every destination of the real menu is here; the labelled sidebar (SIDEBAR below) shows them in the real order.
  const GROUPS = [
    { id: 'home', label: 'Home', icon: 'home', views: ['home'] },
    { id: 'today', label: 'Planning', icon: 'today', views: ['agenda', 'tasks', 'deadlines', 'meetings', 'review', 'goals', 'trips'], also: ['alerts'] },
    { id: 'research', label: 'Research', icon: 'research', views: ['projects', 'thesis', 'papers', 'notes', 'experiments', 'protocols', 'code', 'funding', 'resumes', 'website'] },
    { id: 'bench', label: 'Bench', icon: 'bench', views: ['bench'] },
    { id: 'money', label: 'Money', icon: 'money', views: ['budget', 'loans', 'net-worth'] },
    { id: 'focus', label: 'Personal', icon: 'focus', views: ['focus', 'soundscapes', 'habits'] },
    { id: 'workflows', label: 'Workflows', icon: 'workflows', views: ['opportunities', 'publications', 'documents', 'jobs', 'reminders', 'reads', 'clippings'] },
    { id: 'search', label: 'Search', icon: 'search', views: ['search'] },
    { id: 'trash', label: 'Trash', icon: 'trash', views: ['trash'] },
    { id: 'settings', label: 'Settings', icon: 'settings', views: ['settings'] },
  ];
  const SIDEBAR = [
    { label: null, views: ['home', 'search'] },
    { label: 'Research & planning', views: ['agenda', 'review', 'goals', 'projects', 'thesis', 'tasks', 'papers', 'notes', 'experiments', 'protocols', 'code', 'bench', 'meetings', 'deadlines', 'trips', 'funding', 'resumes', 'website'] },
    { label: 'Personal', views: ['focus', 'soundscapes', 'budget', 'loans', 'net-worth', 'habits'] },
    { label: 'Workflows', views: ['opportunities', 'publications', 'documents', 'jobs', 'reminders', 'reads', 'clippings'] },
  ];
  const VIEWS = {
    home: { title: 'Home' },
    agenda: { title: 'Agenda', sentence: "Today's events, focus blocks and bench work, in time order." },
    review: { title: 'Weekly review', sentence: 'What moved this week, what slipped, and what comes next.' },
    goals: { title: 'Goals', sentence: 'Longer aims across research, career, learning, health and money.' },
    projects: { title: 'Projects', sentence: 'Each project with its phase, next step and linked papers.' },
    thesis: { title: 'Thesis', sentence: 'Chapters, their status and what each one still needs.' },
    tasks: { title: 'Tasks', sentence: 'Everything open, by due date.' },
    papers: { title: 'Papers', sentence: 'Your reading queue, notes and citations.' },
    notes: { title: 'Notes', sentence: 'Working notes, linked to projects and papers.' },
    experiments: { title: 'Experiments', sentence: 'Runs and results, linked to their protocols and cell lines.' },
    protocols: { title: 'Protocols', sentence: 'Step-by-step methods with their versions.' },
    code: { title: 'Code', sentence: 'Scripts and repositories behind your analyses.' },
    bench: { title: 'Bench', sentence: 'Cell lines, plus the calculators, plates and timers for bench work.' },
    meetings: { title: 'Meetings', sentence: 'Upcoming meetings, their prep and their notes.' },
    deadlines: { title: 'Deadlines', sentence: 'Fixed dates, nearest first.' },
    trips: { title: 'Conferences & trips', sentence: 'Conferences, abstracts and travel, by date.' },
    funding: { title: 'Funding', sentence: 'Calls and grants worth applying for, with their closing dates.' },
    resumes: { title: 'Resumes', sentence: 'CV versions and the applications they went with.' },
    website: { title: 'Website', sentence: 'What your public site shows, and what to update next.' },
    alerts: { title: 'Alerts', sentence: 'Notices from the bench, your papers and funding calls.' },
    focus: { title: 'Focus', sentence: 'Pomodoro sessions and your bench timers.' },
    soundscapes: { title: 'Soundscapes', sentence: 'Mixes by mood for focus sessions, with a volume per sound.' },
    budget: { title: 'Budget' },
    loans: { title: 'Loans & cards', sentence: 'Each loan and card with its balance, rate and next payment.' },
    'net-worth': { title: 'Net worth', sentence: 'Accounts and holdings, and how the total moved month by month.' },
    habits: { title: 'Habits', sentence: 'Daily habits and their streaks.' },
    opportunities: { title: 'Opportunities', sentence: 'Openings and calls worth a look, with their deadlines.' },
    publications: { title: 'Publications', sentence: 'Your papers, from draft to published.' },
    documents: { title: 'Documents', sentence: 'Forms, letters and records you keep to hand.' },
    jobs: { title: 'Job tracker', sentence: 'Applications, their stage and the next step.' },
    reminders: { title: 'Reminders', sentence: 'Set a time and the bot pings you.' },
    reads: { title: 'Reads', sentence: 'Links saved from Telegram and the web.' },
    clippings: { title: 'Clippings', sentence: 'Quotes and figures saved from papers, tagged by project.' },
    search: { title: 'Search', sentence: 'Find any page, record or action.' },
    trash: { title: 'Trash', sentence: 'Deleted items wait here until you restore them or empty the trash.' },
    settings: { title: 'Settings' },
  };
  const groupOf = (v) => GROUPS.find((g) => g.views.includes(v) || g.also?.includes(v));

  // ---------- state ----------
  const params = new URLSearchParams(location.search);
  const DEMO_STATE = ['loading', 'error', 'empty'].includes(params.get('state')) ? params.get('state') : 'ready';
  const emptyAll = DEMO_STATE === 'empty';
  const S = {
    route: null,
    agenda: emptyAll ? [] : D.agenda,
    tasks: (emptyAll ? [] : D.tasks).map((t) => ({ ...t, done: false })),
    deadlines: emptyAll ? [] : D.deadlines,
    alerts: (emptyAll ? [] : D.alerts).map((a) => ({ ...a })),
    habits: emptyAll ? D.habits.map((h) => ({ ...h, done: false })) : D.habits,
    cultures: (emptyAll ? [] : D.cultures).map((c) => ({ ...c })),
    timers: D.timers,
    timer: { id: null, running: false, remaining: 0, endAt: 0, confirm: null, doneAt: {} },
    budget: {
      period: '2026-11', filter: 'all', q: '', sort: { key: 'date', dir: 'desc' }, all: false, paid: new Set(),
      tx: { '2026-11': (emptyAll ? [] : D.transactions['2026-11']).map((r) => ({ ...r })), '2026-10': (emptyAll ? [] : D.transactions['2026-10']).map((r) => ({ ...r })) },
      bills: emptyAll ? [] : D.bills,
    },
    retry: new Set(),
    tabFrom: null,
    first: true,
    seq: 1000,
  };
  const bs = (id) => (S.retry.has(id) ? 'ready' : DEMO_STATE === 'empty' ? 'ready' : DEMO_STATE);

  // a block in its loading or error state keeps its header and frame
  function guard(el, id, head, what, rows = 3) {
    const st = bs(id);
    if (st === 'ready') return false;
    const body = st === 'loading'
      ? `<ul class="list" aria-busy="true">${Array.from({ length: rows }, () => '<li class="r"><span class="sk"></span><span class="sk right"></span></li>').join('')}</ul>`
      : `<div class="state-error"><span><span class="errdot" aria-hidden="true"></span> Couldn't load ${esc(what)}. Last updated 10:32.</span><button class="textbtn" type="button" data-retry="${id}">Retry</button></div>`;
    el.innerHTML = (head ? `<header><h2>${esc(head)}</h2></header>` : '') + body;
    return true;
  }

  // ---------- derived facts (one variable per fact) ----------
  const openTasks = () => S.tasks.filter((t) => !t.done);
  const cultureToday = () => S.cultures.find((c) => c.due === D.TODAY);
  const nextDeadline = () => S.deadlines.filter((d) => dayDiff(d.due) >= 0).sort((a, b) => a.due.localeCompare(b.due))[0];
  const deadlinesWeek = () => S.deadlines.filter((d) => { const x = dayDiff(d.due); return x >= 0 && x <= 6; });
  const nextEvent = () => S.agenda.find((a) => a.start > nowMin());

  // ---------- toast ----------
  let toastTimer = 0;
  function toast(msg, action) {
    const el = $('#toast');
    el.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button class="textbtn" type="button" id="toast-act">${esc(action.label)}</button>` : '');
    el.hidden = false;
    if (action) $('#toast-act').onclick = () => { action.run(); el.hidden = true; };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, action ? 5000 : 3000);
  }

  // ---------- theme ----------
  const themeMQ = matchMedia('(prefers-color-scheme: light)');
  const themePref = () => localStorage.getItem('aw-demo-theme') || 'dark';
  function applyTheme(pref, save = true) {
    if (save) localStorage.setItem('aw-demo-theme', pref);
    const t = pref === 'system' ? (themeMQ.matches ? 'light' : 'dark') : pref;
    document.documentElement.dataset.theme = t;
    $$('[data-theme-opt]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.themeOpt === pref)));
    $$('input[name="theme"]').forEach((i) => { i.checked = i.value === pref; });
  }
  themeMQ.addEventListener('change', () => { if (themePref() === 'system') applyTheme('system', false); });

  // ---------- shell: rail, bottom bar, sheet ----------
  function buildShell() {
    const rg = $('#rail-groups');
    rg.innerHTML = GROUPS.filter((g) => !['search', 'trash', 'settings'].includes(g.id)).map((g, i) =>
      `${i === 1 || i === 4 ? '<span class="hair" aria-hidden="true"></span>' : ''}<a class="rail-btn" href="#/${g.views[0]}" data-group="${g.id}" aria-label="${g.label}">${icon(g.icon)}<span class="tip">${g.label}</span></a>`).join('');
    $('#rail-settings').dataset.group = 'settings'; $('#rail-search').dataset.group = 'search';
    buildSidebar();
    const bb = [['home', 'Home'], ['today', 'Planning'], ['research', 'Research'], ['money', 'Money']];
    $('#bottombar').innerHTML = bb.map(([id, l]) => { const g = GROUPS.find((x) => x.id === id); return `<button type="button" data-go="#/${g.views[0]}" data-group="${id}">${icon(g.icon)}<span class="bl">${l}</span></button>`; }).join('')
      + `<button type="button" id="more-btn" data-group="more" aria-haspopup="dialog">${icon('more')}<span class="bl">More</span></button>`;
    $('#bottombar').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'more-btn') openSheet(b); else location.hash = b.dataset.go; });
    $('#theme-pop').innerHTML = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<button class="opt" type="button" role="radio" data-theme-opt="${v}" aria-checked="false"><span class="lbl">${l}</span></button>`).join('');
    $('#theme-pop').addEventListener('click', (e) => { const b = e.target.closest('[data-theme-opt]'); if (b) { applyTheme(b.dataset.themeOpt); closePop(); } });
    $('#rail-theme').addEventListener('click', (e) => togglePop($('#theme-pop'), e.currentTarget));
    $('#rail-search').addEventListener('click', (e) => openPalette(e.currentTarget));
    $('#top-search').addEventListener('click', (e) => openPalette(e.currentTarget));
    $('#top-action').addEventListener('click', (e) => (S.route === 'budget' ? openExpenseForm(e.currentTarget) : openTaskForm(e.currentTarget)));
  }

  // the labelled sidebar: the real app's menu groups in their real order, each group foldable
  const navPref = () => (['rail', 'labels'].includes(params.get('nav')) ? params.get('nav') : localStorage.getItem('aw-demo-nav') || 'rail');
  function applyNav(mode, save = true) {
    if (save) localStorage.setItem('aw-demo-nav', mode);
    document.documentElement.dataset.nav = mode;
    $$('input[name="nav"]').forEach((i) => { i.checked = i.value === mode; });
    if (S.route) { updateShell(S.route); placeInd($('#view .utabs:not(.card-tabs)')); }
  }
  function buildSidebar() {
    const sb = $('#sidebar');
    const item = (v) => `<a class="sb-item" href="#/${v}" data-view="${v}"><span class="lbl">${esc(VIEWS[v].title)}</span></a>`;
    sb.innerHTML = `<a class="sb-head" href="#/home" aria-label="Arun's Workspace, Home"><span class="mark" aria-hidden="true">AV</span><span class="sb-name"><strong>Arun's Workspace</strong><small>Personal research OS</small></span></a>
      <div class="sb-scroll">${SIDEBAR.map((g, i) => g.label
        ? `<div class="sb-group"><button type="button" class="sb-glabel" aria-expanded="true" aria-controls="sbg-${i}">${esc(g.label)}<svg viewBox="0 0 24 24" aria-hidden="true">${P.chev}</svg></button><div class="sb-items" id="sbg-${i}">${g.views.map(item).join('')}</div></div>`
        : `<div class="sb-items">${g.views.map(item).join('')}</div>`).join('')}</div>
      <div class="sb-foot">${item('trash')}${item('settings')}<button type="button" class="sb-item" id="sb-theme" aria-haspopup="true" aria-expanded="false"><span class="lbl">Theme</span></button></div>`;
    sb.addEventListener('click', (e) => {
      const b = e.target.closest('.sb-glabel');
      if (b) { const open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(open)); $('#' + b.getAttribute('aria-controls')).hidden = !open; }
      if (e.target.closest('#sb-theme')) togglePop($('#theme-pop'), $('#sb-theme'));
    });
  }
  function vSearch() {
    return `<div class="view">${titleRow({ h1: 'Search', sub: esc(VIEWS.search.sentence), v: 'search' })}<div class="grid"><section class="panel c8 frame"><p>Jump to any of the ${Object.keys(VIEWS).length} pages or run an action from the keyboard.</p><div class="foot"><button class="btn primary" type="button" data-palette>Open search <span class="kbd">Ctrl K</span></button></div></section></div></div>`;
  }

  // each view belongs to an area; the area picks the grain palette for the chip, the nav dash and the now flag
  const AREA = { home: 'home', today: 'planning', research: 'research', bench: 'bench', money: 'money', focus: 'personal', workflows: 'workflows', search: 'home', trash: 'home', settings: 'home' };
  const AREAS = [['home', 'Home'], ['planning', 'Planning'], ['research', 'Research'], ['bench', 'Bench'], ['money', 'Money'], ['personal', 'Personal'], ['workflows', 'Workflows']];
  function updateShell(v) {
    const g = groupOf(v);
    document.documentElement.dataset.area = AREA[g.id] || 'home';
    $$('.rail [data-group]').forEach((a) => { if (a.dataset.group === g.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const active = $(`.rail [data-group="${g.id}"]`);
    const bar = $('#rail-bar');
    bar.style.opacity = active ? '1' : '0';
    if (active) {
      const y = active.getBoundingClientRect().top - $('.rail').getBoundingClientRect().top + (active.offsetHeight - 16) / 2;
      if (S.first || reduce.matches) { bar.style.transition = 'none'; bar.style.transform = `translateY(${y}px)`; bar.offsetHeight; bar.style.transition = ''; }
      else bar.style.transform = `translateY(${y}px)`;
    }
    const bgroup = ['home', 'today', 'research', 'money'].includes(g.id) ? g.id : 'more';
    $$('#sidebar [data-view]').forEach((a) => { if (a.dataset.view === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $$('#bottombar button').forEach((b) => { if (b.dataset.group === bgroup) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    $('#topbar-name').textContent = VIEWS[v].title;
    const ta = $('#top-action');
    ta.hidden = !(v === 'home' || v === 'budget' || v === 'tasks');
    ta.textContent = v === 'budget' ? 'Add expense' : 'Add task';
    document.title = `${VIEWS[v].title} · Arun's Workspace`;
  }

  function openSheet(trigger) {
    const sh = $('#more-sheet');
    const link = (v) => `<a href="#/${v}">${esc(VIEWS[v].title)}</a>`;
    sh.innerHTML = `<div class="shead"><span>More</span><button class="btn" type="button" id="sheet-close">Close</button></div>
      <div class="grp">Bench</div>${link('bench')}
      <div class="grp">Personal</div>${link('focus')}${link('soundscapes')}${link('habits')}
      <div class="grp">Workflows</div>${GROUPS.find((g) => g.id === 'workflows').views.map(link).join('')}
      <div class="grp">Workspace</div>${link('settings')}${link('trash')}<button class="opt" type="button" id="sheet-search">Search</button>
      <div class="grp">Theme</div>${[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<button class="opt" type="button" role="radio" data-theme-opt="${v}" aria-checked="${themePref() === v}"><span class="lbl">${l}</span></button>`).join('')}`;
    sh.hidden = false;
    animate(sh, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }]);
    const close = () => { sh.hidden = true; document.removeEventListener('keydown', onKey); trigger.focus(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    $('#sheet-close').onclick = close;
    $('#sheet-search').onclick = () => { sh.hidden = true; document.removeEventListener('keydown', onKey); openPalette(trigger); };
    sh.onclick = (e) => { if (e.target.closest('a')) { sh.hidden = true; document.removeEventListener('keydown', onKey); } const t = e.target.closest('[data-theme-opt]'); if (t) { applyTheme(t.dataset.themeOpt); } };
    $('#sheet-close').focus();
  }

  // ---------- popovers ----------
  let popTrigger = null;
  function placePop(pop, trigger) {
    const r = trigger.getBoundingClientRect();
    pop.hidden = false;
    const w = pop.offsetWidth, h = pop.offsetHeight;
    let left = r.left, top = r.bottom + 4;
    if (r.right + w + 8 > innerWidth && r.left < 120) left = r.right + 8;
    if (trigger.closest('.rail')) { left = r.right + 8; top = Math.min(r.top, innerHeight - h - 8); }
    left = Math.max(8, Math.min(left, innerWidth - w - 8));
    if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 4);
    pop.style.left = `${left}px`; pop.style.top = `${top}px`;
    animate(pop, [{ opacity: 0, transform: 'scale(0.98)' }, { opacity: 1, transform: 'none' }], 160);
  }
  function togglePop(pop, trigger) {
    if (!pop.hidden && popTrigger === trigger) return closePop();
    closePop(false);
    popTrigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    placePop(pop, trigger);
    (pop.querySelector('[aria-checked="true"]') || pop.querySelector('input, select, button')).focus();
  }
  function closePop(refocus = true) {
    for (const p of [$('#theme-pop'), $('#form-pop')]) p.hidden = true;
    if (popTrigger) { popTrigger.setAttribute('aria-expanded', 'false'); if (refocus && document.contains(popTrigger)) popTrigger.focus(); }
    popTrigger = null;
  }
  document.addEventListener('pointerdown', (e) => {
    if (!popTrigger) return;
    if (e.target.closest('.pop') || e.target.closest('[aria-expanded="true"]')) return;
    closePop(false);
  });

  function openTaskForm(trigger) {
    const pop = $('#form-pop');
    pop.setAttribute('aria-label', 'Add task');
    const days = Array.from({ length: 8 }, (_, i) => { const d = new Date(parse(D.TODAY)); d.setDate(d.getDate() + i); const iso = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; return `<option value="${iso}">${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : fmtDay(iso)}</option>`; }).join('');
    pop.innerHTML = `<form id="task-form" novalidate><label>Task<input class="input" name="title" autocomplete="off" placeholder="Order 15 ml tubes"></label>
      <label>Due<span class="sel"><select name="due" class="input">${days}</select></span></label><p class="err" id="task-err" hidden>Give the task a name.</p>
      <div class="row-end"><button class="btn" type="button" data-cancel>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`;
    togglePop(pop, trigger);
    $('#task-form').onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target), title = String(f.get('title')).trim();
      if (!title) { $('#task-err').hidden = false; e.target.title.focus(); return; }
      S.tasks.push({ id: `t${++S.seq}`, title, due: String(f.get('due')), done: false });
      closePop(); refresh(['tasks', 'counts']);
      toast(`Added "${title}"`);
    };
    pop.querySelector('[data-cancel]').onclick = () => closePop();
  }

  function openExpenseForm(trigger) {
    const pop = $('#form-pop');
    pop.setAttribute('aria-label', 'Add expense');
    pop.innerHTML = `<form id="exp-form" novalidate><label>Amount in €<input class="input" name="amount" inputmode="decimal" autocomplete="off" placeholder="12.50"></label>
      <label>Category<span class="sel"><select name="category" class="input">${D.categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select></span></label>
      <label>Payee<input class="input" name="payee" autocomplete="off" placeholder="REWE"></label><p class="err" id="exp-err" hidden></p>
      <div class="row-end"><button class="btn" type="button" data-cancel>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`;
    togglePop(pop, trigger);
    $('#exp-form').onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const cents = Math.round(parseFloat(String(f.get('amount')).replace(',', '.')) * 100), payee = String(f.get('payee')).trim();
      const err = $('#exp-err');
      if (!(cents > 0)) { err.textContent = 'Enter an amount above €0.00.'; err.hidden = false; e.target.amount.focus(); return; }
      if (!payee) { err.textContent = 'Name the payee.'; err.hidden = false; e.target.payee.focus(); return; }
      const B = S.budget, date = B.period === '2026-11' ? D.TODAY : '2026-10-31';
      B.tx[B.period].push({ id: `x${++S.seq}`, date, payee, category: String(f.get('category')), cents, account: 'Girokonto' });
      closePop(); refreshBudget(true);
      toast(`Added ${money(cents)} to ${f.get('category')}`);
    };
    pop.querySelector('[data-cancel]').onclick = () => closePop();
  }

  // ---------- command palette ----------
  let palTrigger = null, palSel = 0, palItems = [];
  const paletteItems = () => {
    const go = Object.entries(VIEWS).map(([v, m]) => ({ group: 'Go to', label: m.title, hint: groupOf(v).label, icon: groupOf(v).icon, run: () => { location.hash = `#/${v}`; } }));
    const t = document.documentElement.dataset.theme;
    const acts = [
      { group: 'Actions', label: 'Add task', icon: 'plus', run: (tr) => { if (S.route !== 'home' && S.route !== 'tasks') location.hash = '#/tasks'; setTimeout(() => openTaskForm(tr && document.contains(tr) && tr.offsetParent ? tr : $('#view h1')), 30); } },
      { group: 'Actions', label: 'Add expense', icon: 'plus', run: (tr) => { if (S.route !== 'budget') location.hash = '#/budget'; setTimeout(() => openExpenseForm(tr && document.contains(tr) && tr.offsetParent ? tr : $('#view h1')), 30); } },
      { group: 'Actions', label: PM.running ? 'Pause Pomodoro' : 'Start Pomodoro', hint: mmss(Math.ceil(PM.remaining)), icon: 'focus', run: () => { pomoToggle(); toast(`Pomodoro ${PM.running ? 'started' : 'paused'}, ${mmss(Math.ceil(PM.remaining))} left`); } },
      { group: 'Actions', label: 'Start Trypsin', hint: '5 min', icon: 'focus', run: () => startTimer('tm1', true) },
      ...(cultureToday() ? [{ group: 'Actions', label: `Log passage for ${cultureToday().line}`, icon: 'bench', run: () => logPassage(cultureToday().id) }] : []),
      { group: 'Actions', label: document.documentElement.dataset.nav === 'labels' ? 'Switch to icon rail' : 'Switch to labelled sidebar', icon: 'settings', run: () => applyNav(document.documentElement.dataset.nav === 'labels' ? 'rail' : 'labels') },
      { group: 'Actions', label: t === 'light' ? 'Switch to dark theme' : 'Switch to light theme', icon: 'settings', run: () => applyTheme(t === 'light' ? 'dark' : 'light') },
    ];
    return [...go, ...acts];
  };
  const fuzzy = (q, s) => { q = q.toLowerCase(); s = s.toLowerCase(); let i = 0; for (const ch of s) if (ch === q[i]) i++; return i === q.length; };
  function renderPalette() {
    const q = $('#palette-input').value.trim();
    palItems = paletteItems().filter((it) => !q || fuzzy(q, it.label));
    palSel = Math.min(palSel, Math.max(0, palItems.length - 1));
    const res = $('#palette-res');
    if (!palItems.length) { res.innerHTML = `<div class="none">Nothing matches "${esc(q)}"</div>`; $('#palette-input').removeAttribute('aria-activedescendant'); return; }
    let html = '', last = '';
    palItems.forEach((it, i) => {
      if (it.group !== last) { html += `<div class="grp" role="presentation">${it.group}</div>`; last = it.group; }
      html += `<div class="item" role="option" id="pi-${i}" data-i="${i}" aria-selected="${i === palSel}">${icon(it.icon)}<span>${esc(it.label)}</span>${it.hint ? `<span class="hint">${esc(it.hint)}</span>` : ''}</div>`;
    });
    res.innerHTML = html;
    $('#palette-input').setAttribute('aria-activedescendant', `pi-${palSel}`);
    $(`#pi-${palSel}`)?.scrollIntoView({ block: 'nearest' });
  }
  function openPalette(trigger) {
    closePop(false);
    const wrap = $('#palette-wrap');
    if (!wrap.hidden) return closePalette();
    palTrigger = trigger || document.activeElement;
    wrap.hidden = false; palSel = 0; $('#palette-input').value = '';
    renderPalette();
    animate($('.palette'), [{ opacity: 0, transform: 'scale(0.98)' }, { opacity: 1, transform: 'none' }], 160);
    animate(wrap, [{ opacity: 0 }, { opacity: 1 }], 160);
    $('#palette-input').focus();
  }
  function closePalette(refocus = true) {
    const wrap = $('#palette-wrap');
    if (wrap.hidden) return;
    const done = () => { wrap.hidden = true; if (refocus && palTrigger && document.contains(palTrigger)) palTrigger.focus(); };
    const a = animate($('.palette'), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.98)' }], 120);
    if (a) a.onfinish = done; else done();
  }
  function runPalette(i) {
    const it = palItems[i]; if (!it) return;
    const tr = palTrigger;
    closePalette(it.group !== 'Go to');
    it.run(tr);
    if (it.group === 'Go to') $('#view').focus({ preventScroll: true });
  }
  $('#palette-input').addEventListener('input', () => { palSel = 0; renderPalette(); });
  $('#palette-input').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); palSel = (palSel + 1) % Math.max(1, palItems.length); renderPalette(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = (palSel - 1 + palItems.length) % Math.max(1, palItems.length); renderPalette(); }
    else if (e.key === 'Enter') { e.preventDefault(); runPalette(palSel); }
    else if (e.key === 'Tab') { e.preventDefault(); }
  });
  $('#palette-res').addEventListener('click', (e) => { const it = e.target.closest('.item'); if (it) runPalette(+it.dataset.i); });
  $('#palette-wrap').addEventListener('pointerdown', (e) => { if (e.target.id === 'palette-wrap') closePalette(); });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if ($('#palette-wrap').hidden) openPalette(document.activeElement); else closePalette(); return; }
    if (e.key === 'Escape') { if (!$('#palette-wrap').hidden) { e.preventDefault(); closePalette(); } else if (popTrigger) { e.preventDefault(); closePop(); } }
  });

  // ---------- title row and tabs ----------
  function tabsHTML(g, v) {
    if (!g || g.views.length < 2) return '';
    return `<nav class="utabs" aria-label="${esc(g.label)}">${g.views.map((x) => `<a href="#/${x}" ${x === v ? 'aria-current="page"' : ''}><span class="lbl">${esc(VIEWS[x].title)}</span></a>`).join('')}<span class="ind" aria-hidden="true"></span></nav>`;
  }
  function titleRow({ h1, sub = '', actions = '', v, greeting = false }) {
    return `<div class="titlewrap"><div class="title-row"><div class="title-block"><h1 class="${greeting ? 'greeting' : ''}" id="h1">${h1}</h1><p class="sub">${sub ? `<span id="sub">${sub}</span><span class="demo-inline"> · Demo data</span>` : '<span class="demo-inline">Demo data</span>'}</p></div>
      <div class="actions"><span class="demo-note" title="Sample records, not your workspace">Demo data</span>${actions}</div></div>${tabsHTML(groupOf(v), v)}</div>`;
  }
  // the 1px accent line, exactly as wide as the selected label, slides from the previous selection
  function placeInd(tabs, from) {
    const ind = tabs?.querySelector('.ind'), sel = tabs?.querySelector('[aria-current="page"] .lbl, [aria-selected="true"] .lbl, .sel .lbl');
    if (!ind) return null;
    // nothing selected: the pill fades out where it stands. Shrinking only its width left its 12px side padding
    // behind as a small grain blob. Opacity lives in the inline style, which re-renders never strip.
    if (!sel) { ind.style.opacity = '0'; return null; }
    const tr = tabs.getBoundingClientRect(), r = sel.getBoundingClientRect();
    const to = { left: r.left - tr.left + tabs.scrollLeft, width: r.width };
    if (ind.style.opacity === '0') {
      // back from nothing selected: land at full size on the new label at once, then fade in; never glide from the old spot
      ind.style.transition = 'opacity var(--t-ui) var(--ease-out)';
      ind.style.transform = `translateX(${to.left}px)`; ind.style.width = `${to.width}px`; ind.style.opacity = '';
      ind.offsetWidth; requestAnimationFrame(() => { ind.style.transition = ''; });
      return to;
    }
    if (from && !reduce.matches) { ind.style.transition = 'none'; ind.style.transform = `translateX(${from.left}px)`; ind.style.width = `${from.width}px`; ind.offsetWidth; ind.style.transition = ''; }
    else if (!from && !parseFloat(ind.style.width)) { ind.style.transition = 'none'; requestAnimationFrame(() => { ind.style.transition = ''; }); }
    ind.style.transform = `translateX(${to.left}px)`; ind.style.width = `${to.width}px`;
    return to;
  }

  // ---------- Home ----------
  function greetingText() {
    const h = now().getHours(), hello = h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening';
    const c = cultureToday(), ev = nextEvent();
    const fact = c ? `${c.line} is due for ${c.step.toLowerCase()} at ${c.time}.` : ev ? `Next up: ${ev.title} at ${clock(ev.start)}.` : 'Nothing else is booked today.';
    return `${hello}, Arun. ${fact}`;
  }
  function homeSub() {
    const d = nextDeadline();
    return `${longDate(D.TODAY)}${d ? ` · ${esc(d.title.toLowerCase())} due on the ${ordinal(parse(d.due).getDate())}` : ''}`;
  }
  function vHome() {
    const c = cultureToday();
    const actions = `${c ? `<button class="btn" type="button" id="start-trypsin">Start trypsin · 5 min</button>` : ''}<button class="btn" type="button" data-palette>Search <span class="kbd">Ctrl K</span></button><button class="btn primary" type="button" data-add-task>Add task</button>`;
    return `<div class="view">${titleRow({ h1: esc(greetingText()), sub: homeSub(), actions, v: 'home', greeting: true })}
      <section class="thread" id="b-thread" aria-label="Day, 07:00 to 22:00"></section>
      <section id="b-counts" aria-label="Today in numbers"></section>
      <div class="grid"><section class="panel c9" id="b-agenda" aria-labelledby="h-agenda"></section><section class="panel c3 home-order-timers" id="b-timers" aria-labelledby="h-timers"></section></div>
      <div class="grid"><section class="panel c4" id="b-deadlines" aria-labelledby="h-deadlines"></section><section class="panel c4" id="b-tasks" aria-labelledby="h-tasks"></section><section class="panel c4 md6" id="b-cells" aria-labelledby="h-cells"></section></div></div>`;
  }

  const measureCtx = document.createElement('canvas').getContext('2d');
  const labelWidth = (t, w = 400) => { measureCtx.font = `${w} 12px "DM Sans", system-ui, sans-serif`; return measureCtx.measureText(t).width; };
  function renderThread() {
    const el = $('#b-thread'); if (!el) return;
    // the phone fits the working day (08:00 to 21:00) to the screen instead of scrolling a wider strip, so nothing is cut at the edge
    const phone = innerWidth <= 640, A = phone ? 480 : 420, B = phone ? 1260 : 1320, pct = (m) => ((Math.min(Math.max(m, A), B) - A) / (B - A)) * 100;
    const st = bs('thread');
    const W = el.clientWidth || 1320, nm0 = nowMin();
    // an hour label the now flag would sit on is dropped, so the flag never collides with a number
    const nearNow = (h) => Math.abs(pct(h * 60) - pct(nm0)) / 100 * W < 36;
    const hours = (phone ? [8, 11, 14, 17, 21] : [7, 10, 13, 16, 19, 22]).map((h) => `<span class="hour ${h * 60 === A ? 'first' : h * 60 === B ? 'last' : ''} ${nearNow(h) ? 'under-now' : ''}" style="left:${pct(h * 60)}%">${two(h)}</span>`).join('');
    const ticks = Array.from({ length: (B - A) / 60 + 1 }, (_, i) => `<span class="tick" style="left:${pct(A + i * 60)}%"></span>`).join('');
    const nm = nowMin();
    const nowLine = `<span class="now" style="left:${pct(nm)}%"><span>${clock(nm)}</span></span>`;
    let marks = '';
    if (st === 'loading') marks = '<span class="blk" style="left:0;width:100%;opacity:.5" aria-hidden="true"></span>';
    else if (st === 'error') marks = `<span class="msg">Couldn't load today's agenda. Last updated 10:32. <button class="textbtn" type="button" data-retry="thread">Retry</button></span>`;
    else if (!S.agenda.length) marks = '<span class="msg">Nothing booked today</span>';
    else {
      for (const a of S.agenda) {
        const label = `${a.title}, ${clock(a.start)} to ${clock(a.end)}`;
        if (a.kind === 'bench') { marks += `<span class="mk" style="left:${pct(a.start)}%" title="${esc(label)}"><span>${esc(a.code)}</span></span>`; continue; }
        const w = pct(a.end) - pct(a.start), px = (w / 100) * W;
        // a block too short for its name shows its code; the full name stays in the tooltip
        const pad = phone ? 6 : 12, wt = a.kind === 'focus' ? 500 : 400;
        // a block too short for its name shows its initials at 11px with 1px either side, so even a 45-minute block keeps them
        const codeFits = px >= labelWidth(a.code, 600) * 11 / 12 + 2;
        const text = px >= labelWidth(a.title, wt) + pad ? a.title : codeFits ? a.code : '';
        const cur = a.start <= nm && nm < a.end;
        marks += `<span class="blk ${a.kind === 'focus' ? 'focus' : ''} ${a.end <= nm ? 'past' : ''} ${cur ? 'cur' : ''} ${text && text !== a.title ? 'code' : ''}" style="left:${pct(a.start)}%;width:${w}%" title="${esc(label)}">${esc(text)}</span>`;
      }
      for (const c of S.cultures.filter((x) => x.due === D.TODAY && !S.agenda.some((a) => a.kind === 'bench' && a.title.startsWith(x.line)))) {
        marks += `<span class="mk" style="left:${pct(c.time ? +c.time.slice(0, 2) * 60 + +c.time.slice(3) : 780)}%" title="${esc(`${c.line} ${c.step.toLowerCase()}`)}"><span>P</span></span>`;
      }
    }
    const summary = S.agenda.map((a) => `${a.title} ${clock(a.start)} to ${clock(a.end)}`).join('; ');
    morph(el, `<div class="scroll"><div class="inner" role="img" aria-label="${esc(`Day from ${clock(A)} to ${clock(B)}, now ${clock(nm)}. ${summary}`)}"><div class="hours">${hours}</div><div class="track">${ticks}${marks}</div>${nowLine}</div></div>`);
  }

  function renderCounts() {
    const el = $('#b-counts'); if (!el) return;
    const st = bs('counts');
    const open = openTasks(), today = open.filter((t) => t.due === D.TODAY).length;
    const week = deadlinesWeek(), nd = week.sort((a, b) => a.due.localeCompare(b.due))[0];
    const unread = S.alerts.filter((a) => a.unread), bench = unread.filter((a) => a.source === 'Bench').length;
    const done = S.habits.filter((h) => h.done).length, left = S.habits.filter((h) => !h.done).map((h) => h.name);
    const cells = [
      { l: 'Open tasks', v: open.length, c: open.length ? `${today} due today` : 'Nothing open', h: '#/tasks' },
      { l: 'Deadlines this week', v: week.length, c: nd ? `Next on ${fmtDay(nd.due)}` : 'Nothing due', h: '#/deadlines' },
      { l: 'Unread alerts', v: unread.length, c: unread.length ? `${bench} from Bench` : 'All read', h: '#/alerts' },
      { l: 'Habits done', v: `${done}<small>of ${S.habits.length}</small>`, c: left.length ? `${left.join(' and ')} left` : 'All done today', h: '#/agenda' },
    ];
    if (st === 'error') { el.className = 'kpis'; el.innerHTML = `<div class="kpi" style="grid-column:1/-1"><div class="state-error"><span><span class="errdot" aria-hidden="true"></span> Couldn't load today's numbers. Last updated 10:32.</span><button class="textbtn" type="button" data-retry="counts">Retry</button></div></div>`; return; }
    el.className = 'kpis';
    morph(el, cells.map((c) => `<a class="kpi" href="${c.h}"><span class="kpi-label">${c.l}</span><span class="kpi-value num">${st === 'loading' ? '<span class="sk big"></span>' : c.v}</span><span class="kpi-cap">${st === 'loading' ? '&nbsp;' : esc(c.c)}</span></a>`).join(''));
  }

  function renderAgenda(limit = 6, elId = 'b-agenda') {
    const el = $(`#${elId}`); if (!el) return;
    if (guard(el, 'agenda', 'Agenda', "today's agenda", 4)) return;
    const nm = nowMin();
    const person = (k) => { const p = D.people[k]; return `<span class="av t${p.tint}" title="${esc(p.name)}">${esc(p.initials)}</span>`; };
    const rows = S.agenda.slice(0, limit).map((a) => {
      const past = a.end <= nm, cur = a.start <= nm && nm < a.end;
      return `<li class="${past ? 'past' : ''}"><span class="time num ${cur ? 'cur' : ''}">${clock(a.start)}</span><span class="t">${esc(a.title)}${cur ? '<span class="now-tag">now</span>' : ''}</span><span class="dur num muted">${a.end - a.start} min</span><span class="place">${esc(a.place)}</span><span class="ppl">${a.people.map(person).join('')}</span></li>`;
    }).join('');
    morph(el, `<header><h2 id="h-agenda">Agenda</h2>${elId === 'b-agenda' ? '<a class="card-link" href="#/agenda">View all</a>' : ''}</header>
      ${S.agenda.length ? `<ul class="list agenda">${rows}</ul>` : '<div class="empty">Nothing booked today</div>'}`);
  }

  function renderTimers(elId = 'b-timers') {
    const el = $(`#${elId}`); if (!el) return;
    if (guard(el, 'timers', 'Timers', 'your timers', 4)) return;
    const T = S.timer;
    const rows = S.timers.map((t) => {
      const on = T.id === t.id;
      if (T.confirm === t.id) return `<li class="r" data-key="${t.id}-ask"><span class="grow">Replace ${esc(S.timers.find((x) => x.id === T.id).name)}?</span><button class="btn-s" type="button" data-t-replace="${t.id}">Replace</button><button class="btn-s" type="button" data-t-cancel>Cancel</button></li>`;
      const left = on ? Math.ceil(T.remaining) : t.seconds;
      const fig = on ? `<span class="num ink" data-cd="${t.id}">${mmss(left)}</span>` : T.doneAt[t.id] ? `<span class="muted">Done at ${T.doneAt[t.id]}</span>` : `<span class="num muted">${t.seconds / 60} min</span>`;
      const TL = ['Start', 'Pause', 'Resume'];
      const btns = on ? `<button class="btn-s" type="button" data-t-toggle="${t.id}">${swapLabel(T.running ? 'Pause' : 'Resume', TL)}</button><button class="btn-s" type="button" data-t-reset="${t.id}">Reset</button>`
        : `<button class="btn-s" type="button" data-t-start="${t.id}" aria-label="Start ${esc(t.name)}, ${t.seconds / 60} minutes">${swapLabel('Start', TL)}</button>`;
      return `<li class="r" data-key="${t.id}"><span class="grow"><span class="tm-name ${on ? 'running' : ''}">${esc(t.name)}</span></span>${fig}${btns}</li>`;
    }).join('');
    const sp = D.scenes[PM.mode];
    const pomoRow = elId === 'b-timers' ? `<li class="r pomo-row" data-key="pomo"><span class="grow">Pomodoro <span class="muted">· ${esc(D.pomoModes[PM.mode].label)}</span></span><span class="num ${PM.running ? 'ink' : 'muted'}" data-pomo-cd="row">${pomoShown()}</span><button class="btn-s" type="button" data-pomo="toggle">${swapLabel(pomoLabel(), POMO_LABELS)}</button><span class="pomo-track" aria-hidden="true"><span class="pomo-bar" data-pomo-bar style="width:${(1 - PM.remaining / pomoTotal()) * 100}%;--b0:${sp.sky0};--b1:${sp.sky1};--b2:${sp.hill0}"><span class="grain"></span></span></span></li>` : '';
    morph(el, `<header><h2 id="h-timers">Timers</h2>${elId === 'b-timers' ? '<a class="card-link" href="#/focus">All timers</a>' : ''}</header><ul class="list">${pomoRow}${rows}</ul>`);
  }

  function renderDeadlines(elId = 'b-deadlines') {
    const el = $(`#${elId}`); if (!el) return;
    if (guard(el, 'deadlines', 'Deadlines', 'deadlines', 4)) return;
    const rows = [...S.deadlines].sort((a, b) => a.due.localeCompare(b.due)).map((d) => {
      const x = dayDiff(d.due);
      const pill = x < 0 ? '<span class="pill neg">Overdue</span>' : x <= 3 ? '<span class="pill warn">Due soon</span>' : '';
      return `<li class="r r2"><span class="grow">${esc(d.title)}</span>${pill}<span class="right"><span class="muted">${fmtDay(d.due)}</span> · <span>${gapWords(d.due)}</span></span></li>`;
    }).join('');
    morph(el, `<header><h2 id="h-deadlines">Deadlines</h2>${elId === 'b-deadlines' ? '<a class="card-link" href="#/deadlines">View all</a>' : ''}</header>
      ${S.deadlines.length ? `<ul class="list">${rows}</ul>` : '<div class="empty">Nothing due in the next 30 days</div>'}`);
  }

  function renderTasks(limit = 4, elId = 'b-tasks') {
    const el = $(`#${elId}`); if (!el) return;
    if (guard(el, 'tasks', 'Tasks', 'your tasks', 4)) return;
    const focusKey = document.activeElement?.dataset?.task;
    const vis = S.tasks.filter((t) => !t.done || t.pending).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
    const shown = vis.slice(0, limit), open = openTasks().length;
    const rows = shown.map((t) => `<li data-key="${t.id}"><label class="r task"><input type="checkbox" data-task="${t.id}" ${t.done ? 'checked' : ''} aria-label="${esc(t.title)}, due ${dueShort(t.due)}"><span class="box" aria-hidden="true">${icon('check', '0 0 12 12')}</span><span class="grow">${esc(t.title)}</span><span class="right ${t.due === D.TODAY ? 'ink' : 'muted'}">${dueShort(t.due)}</span></label></li>`).join('');
    morph(el, `<header><h2 id="h-tasks">Tasks<span class="count num">${open} open</span></h2>${elId === 'b-tasks' ? `<a class="card-link" href="#/tasks">View all ${open}</a>` : ''}</header>
      ${shown.length ? `<ul class="list">${rows}</ul>` : `<div class="empty">All clear for today <button class="textbtn" type="button" data-add-task>Add task</button></div>`}`);
    if (focusKey) $(`[data-task="${focusKey}"]`, el)?.focus();
  }

  function renderCells(elId = 'b-cells') {
    const el = $(`#${elId}`); if (!el) return;
    if (guard(el, 'cells', 'Cell lines', 'your cultures', 4)) return;
    const focusKey = document.activeElement?.dataset?.log;
    const rows = [...S.cultures].sort((a, b) => a.due.localeCompare(b.due)).map((c) => {
      const today = c.due === D.TODAY;
      const conf = c.confluence == null ? `<span class="muted" title="${esc(c.note || 'Not measured')}">-</span>` : `${c.confluence}%`;
      const step = today ? `<span class="right today-step"><span class="pill warn">${esc(c.step)} today</span><button class="textbtn" type="button" data-log="${c.id}">Log passage</button></span>`
        : `<span class="right"><span>${esc(c.step)}</span> <span class="muted">· ${dueShort(c.due)}</span></span>`;
      return `<li class="r r2" data-key="${c.id}"><span class="grow">${esc(c.line)} <span class="muted">P${c.passage}</span></span><span class="num" style="width:40px;text-align:right">${conf}</span>${step}</li>`;
    }).join('');
    morph(el, `<header><h2 id="h-cells">Cell lines</h2>${elId === 'b-cells' ? '<a class="card-link" href="#/bench">View all</a>' : ''}</header>
      ${S.cultures.length ? `<ul class="list">${rows}</ul>` : '<div class="empty">No cultures due this week</div>'}`);
    if (focusKey) { const h = $("#h-cells"); h.tabIndex = -1; h.focus(); }
  }

  // ---------- actions ----------
  function toggleTask(id, done) {
    const t = S.tasks.find((x) => x.id === id); if (!t) return;
    t.done = done;
    if (done) {
      t.pending = true;
      toast(`Done: ${t.title}`, { label: 'Undo', run: () => { t.done = false; t.pending = false; refresh(['tasks', 'counts']); } });
      setTimeout(() => {
        if (!t.done || !t.pending) return;
        t.pending = false;
        const li = $(`[data-task="${id}"]`)?.closest('li');
        const a = li && animate(li, [{ opacity: 1, height: `${li.offsetHeight}px` }, { opacity: 0, height: '0px' }], 200);
        if (a) a.onfinish = () => refresh(['tasks']); else refresh(['tasks']);
      }, 5000);
    } else t.pending = false;
    refresh(['tasks', 'counts']);
  }
  function logPassage(id) {
    const c = S.cultures.find((x) => x.id === id); if (!c || c.due !== D.TODAY) return;
    c.passage += 1; c.confluence = null; c.note = 'Just passaged'; c.due = '2026-12-03'; c.time = null;
    refresh(['cells', 'greeting', 'thread']);
    toast(`${c.line} logged at P${c.passage}. Next passage Thu 3 Dec.`);
  }
  function startTimer(id, fromPalette = false) {
    const T = S.timer, t = S.timers.find((x) => x.id === id);
    if (T.id && T.id !== id && !fromPalette) { T.confirm = id; refresh(['timers']); return; }
    T.id = id; T.remaining = t.seconds; T.running = true; T.endAt = performance.now() + t.seconds * 1000; T.confirm = null; delete T.doneAt[id];
    refresh(['timers']); updateDock();
    if (fromPalette || !$('#b-timers, #b-timers-full')) toast(`${t.name} started, ${mmss(t.seconds)}`);
  }
  function timerTick() {
    const T = S.timer;
    if (T.id && T.running) {
      T.remaining = Math.max(0, (T.endAt - performance.now()) / 1000);
      $$(`[data-cd="${T.id}"]`).forEach((n) => { n.textContent = mmss(Math.ceil(T.remaining)); });
      if (T.remaining <= 0) {
        const t = S.timers.find((x) => x.id === T.id);
        T.doneAt[T.id] = clock(nowMin()); T.id = null; T.running = false;
        refresh(['timers']);
        const old = document.title; document.title = `${t.name} done · Arun's Workspace`; setTimeout(() => { document.title = old; }, 3000);
        toast(`${t.name} done at ${clock(nowMin())}`);
      }
      updateDock();
    }
  }
  function updateDock() {
    const dock = $('#timer-dock'), T = S.timer;
    if (!T.id) { dock.hidden = true; return; }
    const t = S.timers.find((x) => x.id === T.id);
    if (dock.hidden || dock.dataset.id !== T.id || dock.dataset.run !== String(T.running)) {
      dock.dataset.id = T.id; dock.dataset.run = String(T.running);
      morph(dock, `<span class="grow">${esc(t.name)}</span><span class="num ink" data-cd="${T.id}">${mmss(Math.ceil(T.remaining))}</span><button class="btn-s" type="button" data-t-toggle="${T.id}">${swapLabel(T.running ? 'Pause' : 'Resume', ['Pause', 'Resume'])}</button>`);
    }
    dock.hidden = false;
  }

  // ---------- Budget ----------
  const B = S.budget;
  const cur = () => B.tx[B.period];
  const sumOf = () => D.summary(B.period, cur());
  const periodOf = () => D.periods.find((p) => p.id === B.period);
  function budgetFinding() {
    const s = sumOf();
    if (s.over.length) return `${s.over.join(' and ')} ${s.over.length > 1 ? 'are' : 'is'} ${money(s.overCents)} over plan with the month ${B.period === '2026-11' ? 'ending today' : 'closed'}.`;
    return `${periodOf().label.split(' ')[0]} ${B.period === '2026-11' ? 'is' : 'closed'} ${money(s.left)} under plan, with no category over.`;
  }
  function vBudget() {
    const opts = D.periods.map((p) => `<option value="${p.id}" ${p.id === B.period ? 'selected' : ''}>${p.label}</option>`).join('');
    const actions = `<span class="sel"><select id="period-sel" aria-label="Period">${opts}</select></span><button class="btn primary" type="button" data-add-expense>Add expense</button>`;
    return `<div class="view">${titleRow({ h1: 'Budget', sub: esc(budgetFinding()), actions, v: 'budget' })}
      <section class="kpis budget" id="b-summary" aria-label="Month summary"></section>
      <div class="grid budget-grid"><section class="panel c8" id="b-plan" aria-labelledby="h-plan"></section><section class="panel c4 md6 bills" id="b-bills" aria-labelledby="h-bills"></section></div>
      <section class="panel" id="b-tx" aria-labelledby="h-tx"></section></div>`;
  }
  function renderSummary(fade) {
    const el = $('#b-summary'); if (!el) return;
    const st = bs('summary');
    if (st === 'error') { el.innerHTML = `<div class="kpi" style="grid-column:1/-1"><div class="state-error"><span><span class="errdot" aria-hidden="true"></span> Couldn't load the month summary. Last updated 10:32.</span><button class="textbtn" type="button" data-retry="summary">Retry</button></div></div>`; return; }
    const s = sumOf(), L = st === 'loading';
    const used = Math.min(100, (s.spent / s.plan) * 100);
    el.innerHTML = `<div class="kpi lead"><span class="kpi-label">Left to spend</span><span class="kpi-value num swap ${s.left < 0 ? 'neg' : ''}">${L ? '<span class="sk big"></span>' : money(s.left)}</span>
        <div class="plantrack ${s.spent > s.plan ? 'over' : ''}" role="img" aria-label="${money(s.spent)} spent of ${money(s.plan)} plan"><span style="width:${L ? 0 : used}%"></span></div><div class="track-ends num"><span>€0.00</span><span>${money(s.plan)} plan</span></div></div>
      <div class="kpi"><span class="kpi-label">Spent</span><span class="kpi-value num swap">${L ? '<span class="sk big"></span>' : money(s.spent)}</span><span class="kpi-cap">${cur().length} transactions</span></div>
      <div class="kpi"><span class="kpi-label">Income</span><span class="kpi-value num swap">${L ? '<span class="sk big"></span>' : money(s.income)}</span><span class="kpi-cap">Salary, ${periodOf().label.split(' ')[0]}</span></div>
      <div class="kpi"><span class="kpi-label">Over plan</span><span class="kpi-value num swap ${s.over.length ? 'neg' : ''}">${L ? '<span class="sk big"></span>' : s.over.length ? money(-s.overCents) : '0'}</span><span class="kpi-cap">${s.over.length ? esc(s.over.join(', ')) : 'No category over plan'}</span></div>`;
    if (fade) $$('.swap', el).forEach((n) => animate(n, [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }]));
  }

  // the plan chart: one row per category on one shared scale (0 to 140% of plan); the spent part in the one hue,
  // an overrun past the plan line in the negative colour. Rows are keyed, so a period switch animates their widths.
  const SCALE = 1.4, AX = (r) => (r / SCALE) * 100;
  function renderPlan(resort = true) {
    const el = $('#b-plan'); if (!el) return;
    const tabs = `<nav class="utabs card-tabs" aria-label="Period">${D.periods.map((p) => `<button type="button" role="tab" data-period="${p.id}" aria-selected="${p.id === B.period}"><span class="lbl">${p.short}</span></button>`).join('')}<span class="ind" aria-hidden="true"></span></nav>`;
    if (!$('.planchart', el) || bs('plan') !== 'ready') {
      if (guard(el, 'plan', 'By category', 'the category plan', 8)) return;
      el.innerHTML = `<header><h2 id="h-plan">By category</h2>${tabs}</header>
        <div class="planchart"><div class="axis num" aria-hidden="true"><span style="left:0">0%</span><span style="left:${AX(0.5)}%">50%</span><span style="left:${AX(1)}%">100% of plan</span></div><div class="prows" role="group" aria-label="Spent against plan by category"></div></div>`;
      placeInd($('.card-tabs', el));
    } else {
      $$('.card-tabs [data-period]', el).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.period === B.period)));
    }
    const s = sumOf(), wrap = $('.prows', el);
    const rows = D.categories.map((c) => ({ c, spent: s.by[c], plan: D.plan[c], r: s.by[c] / D.plan[c] }));
    for (const row of rows) {
      let b = wrap.querySelector(`[data-cat="${CSS.escape(row.c)}"]`);
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.className = 'prow'; b.dataset.cat = row.c;
        b.innerHTML = `<span class="nm"></span><span class="area"><span class="trk" style="width:${AX(1)}%"></span><span class="grid-l" style="left:0"></span><span class="grid-l" style="left:${AX(0.5)}%"></span><span class="grid-l plan" style="left:${AX(1)}%"></span><span class="fill" style="width:0"></span><span class="ovr" style="left:${AX(1)}%;width:0"></span><span class="olab" style="left:calc(${AX(1)}% + 4px)"></span></span><span class="fig num"></span>`;
        wrap.appendChild(b);
      }
      const over = row.spent > row.plan;
      $('.nm', b).textContent = row.c;
      $('.fill', b).style.width = `${AX(Math.min(row.r, 1))}%`;
      $('.ovr', b).style.width = over ? `${AX(row.r - 1)}%` : '0';
      $('.olab', b).textContent = over ? `${money(row.spent - row.plan)} over` : '';
      $('.fig', b).innerHTML = `${money(row.spent)} <span class="of">of ${money(row.plan)}</span>`;
      b.setAttribute('aria-pressed', String(B.filter === row.c));
      b.setAttribute('aria-label', `${row.c}: ${money(row.spent)} of ${money(row.plan)}${over ? `, ${money(row.spent - row.plan)} over plan` : ''}. Show its transactions`);
      if (reduce.matches) { b.querySelectorAll('.fill,.ovr').forEach((n) => { n.style.transition = 'none'; }); }
    }
    const order = () => {
      const sorted = [...rows].sort((a, b) => b.r - a.r || a.c.localeCompare(b.c));
      const before = new Map($$('.prow', wrap).map((n) => [n.dataset.cat, n.getBoundingClientRect().top]));
      sorted.forEach((r) => wrap.appendChild(wrap.querySelector(`[data-cat="${CSS.escape(r.c)}"]`)));
      $$('.prow', wrap).forEach((n) => { const d = before.get(n.dataset.cat) - n.getBoundingClientRect().top; if (d) animate(n, [{ transform: `translateY(${d}px)` }, { transform: 'none' }], 200); });
    };
    if (resort) { if (reduce.matches || !wrap.dataset.ready) order(); else setTimeout(order, DUR_CHART); }
    wrap.dataset.ready = '1';
  }

  function renderBills() {
    const el = $('#b-bills'); if (!el) return;
    if (guard(el, 'bills', 'Upcoming bills', 'upcoming bills', 3)) return;
    const total = B.bills.reduce((s, b) => s + b.cents, 0);
    const focusKey = document.activeElement?.dataset?.pay;
    const rows = B.bills.map((b) => `<li class="r"><span class="grow">${esc(b.payee)} <span class="muted">· ${fmtDay(b.date)}</span></span><span class="num">${money(b.cents)}</span>${B.paid.has(b.id) ? '<span class="pill pos">Paid</span>' : `<button class="textbtn" type="button" data-pay="${b.id}">Mark paid</button>`}</li>`).join('');
    morph(el, `<header><h2 id="h-bills">Upcoming bills</h2><span class="muted">December</span></header>
      ${B.bills.length ? `<ul class="list">${rows}</ul><div class="foot r" style="border-top:1px solid var(--border)"><span class="grow muted">Total due</span><span class="num ink" style="font-weight:500">${money(total)}</span></div>` : '<div class="empty">No bills due before the month resets</div>'}`);
    if (focusKey) $('#h-bills').setAttribute('tabindex', '-1'), $('#h-bills').focus();
  }

  const visibleTx = () => {
    const q = B.q.toLowerCase(), k = B.sort.key, dir = B.sort.dir === 'asc' ? 1 : -1;
    return cur().filter((r) => (B.filter === 'all' || r.category === B.filter) && (!q || r.payee.toLowerCase().includes(q)))
      .sort((a, b) => (k === 'amount' ? a.cents - b.cents : k === 'payee' ? a.payee.localeCompare(b.payee) : a.date.localeCompare(b.date)) * dir || a.id.localeCompare(b.id) * dir);
  };
  function renderTx() {
    const el = $('#b-tx'); if (!el) return;
    if (!$('#tx-body', el) || bs('tx') !== 'ready') {
      if (guard(el, 'tx', 'Transactions', 'transactions', 6)) return;
      const th = (k, l, n) => k ? `<th class="${n ? 'n' : ''}" data-k="${k}"><button type="button"><span class="lbl">${l}</span><span class="arr" aria-hidden="true"></span></button></th>` : `<th>${l}</th>`;
      el.innerHTML = `<header><h2 id="h-tx">Transactions</h2><span class="muted num" id="tx-count"></span></header>
        <div class="toolbar"><span class="sel"><select id="f-cat" aria-label="Category"><option value="all">All categories</option>${D.categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select></span>
        <span class="search-wrap"><input class="search" id="f-q" type="search" placeholder="Search payee" aria-label="Search payee" autocomplete="off"></span><span class="spacer"></span><button class="btn" type="button" id="tx-export">Export CSV</button></div>
        <div class="table-wrap"><table class="tx"><thead><tr>${th('date', 'Date')}${th('payee', 'Payee')}${th(null, 'Category')}${th(null, 'Account')}${th('amount', 'Amount', true)}</tr></thead>
        <tbody id="tx-body"></tbody><tfoot><tr><td colspan="4" id="tx-foot-l"></td><td class="n num" id="tx-foot"></td></tr></tfoot></table></div>
        <div class="foot"><button class="btn" type="button" id="tx-more" hidden></button></div>`;
    }
    $('#f-cat').value = B.filter; if ($('#f-q').value !== B.q) $('#f-q').value = B.q;
    $$('.tx th[data-k]', el).forEach((t) => { const on = t.dataset.k === B.sort.key; if (on) t.setAttribute('aria-sort', B.sort.dir === 'asc' ? 'ascending' : 'descending'); else t.removeAttribute('aria-sort'); $('.arr', t).textContent = on ? (B.sort.dir === 'asc' ? '↑' : '↓') : ''; });
    const rows = visibleTx(), shown = B.all ? rows : rows.slice(0, 10), body = $('#tx-body');
    const first = new Map($$('tr[data-id]', body).map((tr) => [tr.dataset.id, tr.getBoundingClientRect().top]));
    const have = new Map($$('tr[data-id]', body).map((tr) => [tr.dataset.id, tr]));
    const trs = shown.map((r) => {
      let tr = have.get(r.id);
      if (!tr) {
        tr = document.createElement('tr'); tr.dataset.id = r.id;
        tr.innerHTML = `<td class="num dcol">${fmtDay(r.date)}</td><td class="payee">${esc(r.payee)}</td><td class="ccol"><span class="pill">${esc(r.category)}</span></td><td class="acol muted">${esc(r.account)}</td><td class="n num">${money(-r.cents)}</td><td class="meta">${fmtDay(r.date)} · ${esc(r.category)} · ${esc(r.account)}</td>`;
      }
      return tr;
    });
    const catName = B.filter === 'all' ? '' : ` in ${B.filter}`;
    if (!trs.length) {
      const tr = document.createElement('tr'); tr.className = 'emptyrow';
      tr.innerHTML = `<td colspan="5"><div class="empty">${B.q ? `No payee matches "${esc(B.q)}"${esc(catName)}` : `No transactions${esc(catName)} this month`}</div></td>`;
      trs.push(tr);
    }
    body.replaceChildren(...trs);
    trs.forEach((tr) => { if (!tr.dataset.id) return; const f = first.get(tr.dataset.id), l = tr.getBoundingClientRect().top; if (f == null) { if (first.size) animate(tr, [{ opacity: 0 }, { opacity: 1 }], 200); } else if (Math.abs(f - l) > 0.5) animate(tr, [{ transform: `translateY(${f - l}px)` }, { transform: 'none' }], 200); });
    const total = rows.reduce((s, r) => s + r.cents, 0);
    $('#tx-count').textContent = `${rows.length} transaction${rows.length === 1 ? '' : 's'}${catName}`;
    $('#tx-foot-l').textContent = `Total${catName}${B.q ? `, payee "${B.q}"` : ''}`;
    $('#tx-foot').textContent = money(-total);
    const more = $('#tx-more');
    more.hidden = rows.length <= 10;
    more.textContent = B.all ? 'Show fewer' : `Show ${rows.length - 10} more`;
  }

  function refreshBudget(withSort = false, fade = false) {
    renderSummary(fade); renderPlan(withSort); renderBills(); renderTx();
    const sub = $('#sub'); if (sub && S.route === 'budget') sub.textContent = budgetFinding();
    const sel = $('#period-sel'); if (sel) sel.value = B.period;
  }
  function setPeriod(p) {
    if (B.period === p) return;
    B.period = p;
    refreshBudget(true, true);
    const tabs = $('#b-plan .card-tabs'); if (tabs) { const from = tabs.dataset.at ? JSON.parse(tabs.dataset.at) : null; const to = placeInd(tabs, from); tabs.dataset.at = JSON.stringify(to); }
  }
  function exportCSV() {
    const rows = visibleTx(), lines = [['Date', 'Payee', 'Category', 'Account', 'Amount EUR'], ...rows.map((r) => [r.date, r.payee, r.category, r.account, (-r.cents / 100).toFixed(2)])];
    const csv = lines.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `transactions-${B.period}${B.filter === 'all' ? '' : '-' + B.filter.toLowerCase().replace(/\s+/g, '-')}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(`Exported ${rows.length} transactions`);
  }

  // ---------- other views ----------
  function frame(v, inner = '') {
    const m = VIEWS[v];
    return `<div class="view">${titleRow({ h1: esc(m.title), v })}<div class="grid"><section class="panel c8 frame"><p>${esc(m.sentence)}</p>${inner}<div class="foot"><a class="card-link" href="#/home">Back to Home</a></div></section></div></div>`;
  }
  function vList(v, id, cls = 'c8') {
    const m = VIEWS[v];
    const actions = v === 'tasks' ? '<button class="btn primary" type="button" data-add-task>Add task</button>' : '';
    return `<div class="view">${titleRow({ h1: esc(m.title), sub: esc(m.sentence), actions, v })}<div class="grid"><section class="panel ${cls}" id="${id}"></section></div></div>`;
  }
  function vAlerts() {
    const m = VIEWS.alerts;
    return `<div class="view">${titleRow({ h1: 'Alerts', sub: esc(m.sentence), v: 'alerts' })}<div class="grid"><section class="panel c8" id="b-alerts" aria-labelledby="h-alerts"></section></div></div>`;
  }
  function renderAlerts() {
    const el = $('#b-alerts'); if (!el) return;
    const unread = S.alerts.filter((a) => a.unread).length;
    morph(el, `<header><h2 id="h-alerts">Alerts<span class="count num">${unread} unread</span></h2></header>${S.alerts.length ? `<ul class="list alerts">${S.alerts.map((a) => `<li><span class="${a.unread ? 'ink' : 'muted'}" style="${a.unread ? 'font-weight:500' : ''}">${esc(a.text)}</span><span class="src">${esc(a.source)} · ${esc(a.when)}</span>${a.unread ? `<button class="textbtn" type="button" data-read="${a.id}">Mark read</button>` : '<span class="muted">Read</span>'}</li>`).join('')}</ul>` : '<div class="empty">No alerts</div>'}`);
  }
  function vSettings() {
    const pref = themePref();
    return `<div class="view">${titleRow({ h1: 'Settings', v: 'settings' })}
      <section class="panel"><div class="settings-row"><div><h2>Theme</h2><p class="muted">System follows your device. Saved on this browser.</p></div>
      <fieldset class="radios" style="border:0;margin:0;padding:0"><legend class="vh">Theme</legend>${[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<label class="radio"><input type="radio" name="theme" value="${v}" ${pref === v ? 'checked' : ''}><span class="lbl">${l}</span></label>`).join('')}</fieldset></div></section>
      <section class="panel"><div class="settings-row"><div><h2>Navigation</h2><p class="muted">An icon rail with module tabs, or a labelled sidebar with every page listed.</p></div>
      <fieldset class="radios" style="border:0;margin:0;padding:0"><legend class="vh">Navigation</legend>${[['rail', 'Icon rail'], ['labels', 'Labelled sidebar']].map(([v, l]) => `<label class="radio"><input type="radio" name="nav" value="${v}" ${navPref() === v ? 'checked' : ''}><span class="lbl">${l}</span></label>`).join('')}</fieldset></div></section>
      <section class="panel"><div class="settings-row"><div><h2>Area colours</h2><p class="muted">Colour marks where you act and where you are.</p>
        <ul class="rule-list"><li>The one main button on each page, filled with the grain</li><li>Every other button, ringed with it</li><li>The current page, the selected tab and anything ticked</li><li>Now on the day thread, and people as small tiles</li></ul></div>
      <div class="chips" role="list" aria-label="Area colours">${AREAS.map(([a, l]) => `<span class="chip-sample" role="listitem" data-area="${a}">${l}</span>`).join('')}</div></div></section></div>`;
  }

  // ---------- shared date helpers for the views below ----------
  const isoOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const addDays = (iso, n) => { const d = parse(iso); d.setDate(d.getDate() + n); return isoOf(d); };
  const fmtStamp = (v) => { const d = v instanceof Date ? v : new Date(v); return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${two(d.getHours())}:${two(d.getMinutes())}`; };
  const fmtLong = (iso) => parse(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtShort = (iso) => parse(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  // ---------- Trash: every deleted thing, how long it has left, and the way back ----------
  const TR = { items: D.trash.map((x) => ({ ...x })), ask: null, open: {} };
  const purgeOf = (x) => { const d = new Date(x.deleted); d.setDate(d.getDate() + D.TRASH_DAYS); return d; };
  const daysLeft = (x) => { const p = purgeOf(x); return Math.round((new Date(p.getFullYear(), p.getMonth(), p.getDate()) - parse(D.TODAY)) / 864e5); };
  const leftWords = (n) => (n <= 0 ? 'Deletes today' : n === 1 ? '1 day left' : `${n} days left`);
  function vTrash() {
    return `<div class="view">${titleRow({ h1: 'Trash', sub: `Anything you delete stays here for ${D.TRASH_DAYS} days and can be restored until the date shown.`, v: 'trash' })}
      <section class="panel trash" id="b-trash" aria-labelledby="h-trash"></section></div>`;
  }
  function renderTrash() {
    const el = $('#b-trash'); if (!el) return;
    const n = TR.items.length;
    const head = `<header><h2 id="h-trash">Deleted items<span class="count num">${n}</span></h2>${!n ? '' : TR.ask === 'all'
      ? `<span class="confirm" role="group" aria-label="Empty trash"><span>Delete all ${n} for good? This cannot be undone.</span><button class="btn-s danger" type="button" data-trash-empty-yes>Delete everything</button><button class="btn-s" type="button" data-trash-cancel>Cancel</button></span>`
      : `<button class="btn-s danger" type="button" data-trash-empty>${icon('trash')}Empty trash</button>`}</header>`;
    const rows = TR.items.map((x) => {
      const left = daysLeft(x);
      const exp = `<span class="tr-exp ${left <= 3 ? 'soon' : ''}">${icon('clock')}<span><span class="tr-left num">${leftWords(left)}</span><span class="tr-when num">${fmtStamp(purgeOf(x))}</span></span></span>`;
      const acts = TR.ask === x.id
        ? `<span class="confirm" role="group" aria-label="Confirm delete"><span>${x.group ? `Delete all ${x.count} for good?` : 'Delete for good?'}</span><button class="btn-s danger" type="button" data-trash-kill="${x.id}">Delete forever</button><button class="btn-s" type="button" data-trash-cancel>Cancel</button></span>`
        : `<button class="btn-s" type="button" data-trash-restore="${x.id}">${icon('restore')}${x.group ? 'Restore group' : 'Restore'}</button><button class="btn-s danger" type="button" data-trash-ask="${x.id}">${icon('trash')}${x.group ? 'Delete group' : 'Delete forever'}</button>`;
      const sub = x.group ? `Archived ${fmtStamp(x.deleted)} · ${x.count} opportunities` : `Deleted ${fmtStamp(x.deleted)}`;
      const more = x.group ? `<button class="textbtn tr-more" type="button" data-trash-open="${x.id}" aria-expanded="${!!TR.open[x.id]}">${TR.open[x.id] ? 'Hide' : 'View'} archived opportunities</button>${TR.open[x.id] ? `<ul class="tr-group">${x.items.map(([t, nm]) => `<li><span class="pill">${esc(t)}</span>${esc(nm)}</li>`).join('')}<li class="muted">and ${x.count - x.items.length} more</li></ul>` : ''}` : '';
      return `<li class="tr-row ${x.group ? 'is-group' : ''}" data-key="${x.id}"><div class="tr-main"><div class="tr-head"><span class="pill">${esc(x.type)}</span><span class="tr-title">${esc(x.title)}</span></div><span class="tr-sub muted">${sub}</span>${more}</div>${exp}<div class="tr-acts">${acts}</div></li>`;
    }).join('');
    morph(el, head + (n ? `<ul class="tr-list">${rows}</ul>` : '<div class="empty">Trash is empty. Papers, notes, meetings, deadlines, budget entries and other deleted items appear here.</div>'));
  }
  function trashRemove(id, msg) {
    const li = $(`#b-trash [data-key="${id}"]`);
    const done = () => { TR.items = TR.items.filter((x) => x.id !== id); TR.ask = null; renderTrash(); toast(msg); $('#h-trash')?.focus(); };
    const a = li && animate(li, [{ opacity: 1, transform: 'none', height: `${li.offsetHeight}px` }, { opacity: 0, transform: 'translateX(12px)', height: '0px' }], 260);
    if (a) a.onfinish = done; else done();
  }

  // ---------- Clippings: passages saved from the browser, in a masonry of cards ----------
  const CL = { q: '', open: null, ask: null, items: D.clippings.map((c) => ({ ...c })) };
  const byline = (c) => (c.author === 'Author unavailable' ? c.author : `${c.author} et al.`);
  function vClippings() {
    return `<div class="view">${titleRow({ h1: 'Clippings', sub: 'Passages saved from your browser, connected to their sources and synced to Obsidian.', v: 'clippings' })}
      <div class="cl-bar"><span class="search-wrap cl-search"><input class="search" id="cl-q" type="search" placeholder="Search text, papers, tags or identifiers" aria-label="Search clippings" autocomplete="off"></span>
        <button class="btn-s" type="button" data-cl-refresh>${icon('restore')}Refresh</button><a class="lnk" href="https://github.com/" target="_blank" rel="noopener">Install Excerptide ${icon('ext')}</a></div>
      <p class="cl-count muted num" id="cl-count" aria-live="polite"></p><div class="cl-grid" id="b-clips"></div></div>`;
  }
  function renderClips() {
    const el = $('#b-clips'); if (!el) return;
    const q = CL.q.toLowerCase();
    const list = CL.items.filter((c) => !q || [c.author, c.title, c.excerpt, c.note, c.doi, c.pmid, ...c.tags].join(' ').toLowerCase().includes(q));
    $('#cl-count').textContent = q ? `${list.length} of ${CL.items.length} clippings` : `${CL.items.length} clippings`;
    morph(el, list.length ? list.map((c) => {
      const open = CL.open === c.id;
      const details = open ? `<dl class="clip-meta"><div><dt>Title</dt><dd>${esc(c.title)}</dd></div><div><dt>Saved</dt><dd class="num">${fmtStamp(c.created)}</dd></div>
        <div><dt>Identifiers</dt><dd class="num">DOI ${esc(c.doi)}${c.pmid ? ` · PMID ${esc(c.pmid)}` : ''}</dd></div><div><dt>Note</dt><dd>${c.note ? esc(c.note) : '<span class="muted">No note yet.</span>'}</dd></div>
        <div><dt>Tags</dt><dd class="tags">${c.tags.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}</dd></div></dl>` : '';
      const acts = CL.ask === c.id
        ? `<div class="confirm" role="group" aria-label="Delete clipping"><span>Delete this clipping and its browser highlight? Obsidian notes and Zotero references are kept.</span><button class="btn-s danger" type="button" data-cl-kill="${c.id}">Delete</button><button class="btn-s" type="button" data-cl-cancel>Cancel</button></div>`
        : `<span class="clip-l"><a class="lnk" href="https://${esc(c.site)}/#excerptide=${c.id}" target="_blank" rel="noopener">Source ${icon('ext')}</a>${c.zotero ? `<a class="lnk" href="https://www.zotero.org/" target="_blank" rel="noopener">Zotero ${icon('ext')}</a>` : ''}
          ${c.inLibrary ? `<a class="lnk" href="#/papers">Paper →</a>` : `<button class="textbtn" type="button" data-cl-add="${c.id}">+ Add to papers</button>`}</span>
          <span class="clip-r"><button class="textbtn danger" type="button" data-cl-del="${c.id}">Delete</button><button class="textbtn" type="button" data-cl-open="${c.id}" aria-expanded="${open}">${open ? 'Close' : 'Details'}</button></span>`;
      return `<article class="clip ${open ? 'open' : ''}" data-key="${c.id}"><h2 class="clip-by">${esc(byline(c))}</h2><blockquote class="clip-text">${esc(c.excerpt)}</blockquote>${details}<div class="clip-acts">${acts}</div></article>`;
    }).join('') : `<div class="empty">${q ? `No clippings match “${esc(CL.q)}”.` : 'Select text on an article, right-click, and choose “Highlight with Excerptide”. Your first clipping will appear here.'}</div>`);
  }

  // ---------- Habits: today, the week grid, and twelve weeks of progress per habit ----------
  const HB = { week: 0, state: {}, logging: null, adding: false, breakForm: false, reminder: '20:00' };
  const habitList = () => S.habits;
  const hDay = (h, iso) => HB.state[`${h.id}|${iso}`] || D.habitDay(h, iso);
  const ON = ['done', 'made_up'], SCHED = ['done', 'made_up', 'missed', 'carried'];
  const DAY_LABEL = { done: 'done', made_up: 'made up next day', missed: 'missed', carried: 'carried to today', paused: 'break', off: 'not scheduled', open: 'open', future: 'still to come' };
  function habitStats(h) {
    const last30 = Array.from({ length: 30 }, (_, i) => hDay(h, addDays(D.TODAY, -i))).filter((s) => SCHED.includes(s));
    const pct = last30.length ? Math.round((last30.filter((s) => ON.includes(s)).length / last30.length) * 100) : 0;
    let streak = 0;
    for (let i = 0; i < 400; i++) { const s = hDay(h, addDays(D.TODAY, -i)); if (ON.includes(s)) streak++; else if (s === 'missed' || s === 'carried') break; else if (s === 'open' && i === 0) continue; }
    return { pct, streak };
  }
  function vHabits() {
    const actions = `<button class="btn" type="button" data-hb-csv>CSV</button><button class="btn" type="button" data-hb-break>Break</button><button class="btn primary" type="button" data-hb-add>${icon('plus')}Habit</button>`;
    return `<div class="view">${titleRow({ h1: 'Habits', sub: 'Small things, done regularly.', actions, v: 'habits' })}
      <div class="grid hb-grid"><div class="hb-main"><section class="panel" id="b-hb-today" aria-labelledby="h-hb-today"></section><section class="panel" id="b-hb-week" aria-labelledby="h-hb-week"></section></div>
      <aside class="hb-side"><section class="panel" id="b-hb-progress" aria-labelledby="h-hb-progress"></section><section class="panel" id="b-hb-breaks" aria-labelledby="h-hb-breaks"></section><section class="panel" id="b-hb-remind" aria-labelledby="h-hb-remind"></section></aside></div></div>`;
  }
  function renderHabits() { renderHbToday(); renderHbWeek(); renderHbProgress(); renderHbBreaks(); renderHbRemind(); }
  function renderHbToday() {
    const el = $('#b-hb-today'); if (!el) return;
    const rows = habitList().filter((h) => h.days.includes(parse(D.TODAY).getDay())).map((h) => {
      const st = habitStats(h), streak = st.streak ? `<span class="hb-streak muted">${icon('flame')}${st.streak} day streak</span>` : '';
      if (h.kind === 'amount') {
        const need = h.amount + (h.carried || 0), doneNow = h.today >= need;
        const form = HB.logging === h.id ? `<form class="hb-log" data-hb-log-form="${h.id}"><label><span class="vh">Minutes done today</span><input class="input num" type="number" min="0" max="600" step="5" name="m" value="${h.today}"></label><span class="muted">of ${need} min</span><button class="btn-s" type="submit">Save</button></form>` : `<button class="btn-s" type="button" data-hb-log="${h.id}">${h.today ? 'Edit' : 'Log'}</button>`;
        return `<li class="r hb-row ${doneNow ? 'is-done' : ''}" data-key="${h.id}" data-area="${h.tone}"><span class="grow"><span class="hb-name">${esc(h.name)}</span> <span class="muted num">${h.today} min / ${need} min</span>${h.carried ? ` <span class="pill">+${h.carried} min carried</span>` : ''}</span>${streak}${form}</li>`;
      }
      return `<li data-key="${h.id}" data-area="${h.tone}"><label class="r task hb-row"><input type="checkbox" data-hb-today="${h.id}" ${h.done ? 'checked' : ''} aria-label="${esc(h.name)}, today"><span class="box" aria-hidden="true">${icon('check', '0 0 12 12')}</span><span class="grow">${esc(h.name)}</span>${streak}</label></li>`;
    }).join('');
    const add = HB.adding ? `<form class="hb-add" data-hb-new><label class="field"><span class="vh">New habit name</span><input class="input" name="n" placeholder="e.g. Stretch 10 min" required></label><button class="btn-s" type="submit">Add habit</button><button class="btn-s" type="button" data-hb-add-cancel>Cancel</button></form>` : '';
    const d = parse(D.TODAY).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    morph(el, `<header><h2 id="h-hb-today">Today · ${d}</h2><span class="muted num">${habitList().filter((h) => h.done).length} of ${habitList().length} done</span></header>${add}<ul class="list">${rows}</ul>`);
  }
  function renderHbWeek() {
    const el = $('#b-hb-week'); if (!el) return;
    const start = addDays(D.TODAY, HB.week * 7 - ((parse(D.TODAY).getDay() + 6) % 7));
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    const cell = (h, iso) => {
      const s = hDay(h, iso), lbl = `${h.name}, ${fmtDay(iso)}: ${DAY_LABEL[s]}`;
      const amt = h.kind === 'amount' && (s === 'carried' || (iso === D.TODAY && h.today)) ? (iso === D.TODAY ? h.today : 20) : '';
      const mark = ON.includes(s) ? icon('check', '0 0 12 12') : s === 'paused' ? '‖' : s === 'off' ? '·' : amt;
      const off = s === 'paused' || s === 'off' || s === 'future';
      return `<td class="${iso === D.TODAY ? 'is-today' : ''}"><button class="hb-cell s-${s}" type="button" data-hb-cell="${h.id}|${iso}" aria-label="${esc(lbl)}" title="${esc(lbl)}" ${off ? 'disabled' : ''}><span>${mark}</span></button></td>`;
    };
    morph(el, `<header><h2 id="h-hb-week">Week of ${fmtShort(start)}</h2><span class="hb-nav"><button class="btn-s icon" type="button" data-hb-week="-1" aria-label="Previous week">${icon('chev')}</button><button class="btn-s" type="button" data-hb-week="0" ${HB.week === 0 ? 'disabled' : ''}>This week</button><button class="btn-s icon next" type="button" data-hb-week="1" aria-label="Next week" ${HB.week >= 0 ? 'disabled' : ''}>${icon('chev')}</button></span></header>
      <div class="hb-table-wrap"><table class="hb-table"><thead><tr><th scope="col">Habit</th>${days.map((iso) => `<th scope="col" class="${iso === D.TODAY ? 'is-today' : ''}"><span>${parse(iso).toLocaleDateString('en-GB', { weekday: 'short' })}</span><span class="num">${parse(iso).getDate()}</span></th>`).join('')}</tr></thead>
      <tbody>${habitList().map((h) => `<tr data-area="${h.tone}" data-key="${h.id}"><th scope="row">${esc(h.name)}${h.days.length < 7 ? `<span class="muted">${esc(h.sched)}</span>` : ''}</th>${days.map((iso) => cell(h, iso)).join('')}</tr>`).join('')}</tbody></table></div>`);
  }
  function renderHbProgress() {
    const el = $('#b-hb-progress'); if (!el) return;
    const end = addDays(D.TODAY, 6 - ((parse(D.TODAY).getDay() + 6) % 7)), start = addDays(end, -83);
    const cats = { done: 'on', made_up: 'on', missed: 'miss', carried: 'miss', open: 'miss', paused: 'paused', off: 'off', future: 'future' };
    const maps = habitList().map((h) => {
      const st = habitStats(h);
      const cells = Array.from({ length: 84 }, (_, i) => { const iso = addDays(start, Math.floor(i % 12) * 7 + Math.floor(i / 12)); const s = hDay(h, iso); return `<i class="hm-${cats[s]}" title="${fmtLong(iso)}: ${DAY_LABEL[s]}"></i>`; }).join('');
      return `<li class="hb-prog" data-area="${h.tone}" data-key="${h.id}"><div class="hb-prog-head"><span class="hb-name">${esc(h.name)}</span><span class="hb-pct num">${st.pct}%</span></div>
        <p class="muted">${esc(h.sched)} · ${st.streak} day streak · ${st.pct}% of the last 30 days</p>
        <div class="heat" role="img" aria-label="${esc(h.name)}: the last 12 weeks, ${st.pct}% of scheduled days done in the last 30">${cells}</div></li>`;
    }).join('');
    morph(el, `<header><h2 id="h-hb-progress">Progress</h2><span class="muted">12 weeks</span></header><ul class="hb-progs">${maps}</ul>
      <div class="heat-key" aria-hidden="true"><span><i class="hm-on"></i>Done</span><span><i class="hm-miss"></i>Missed</span><span><i class="hm-paused"></i>Break</span><span><i class="hm-off"></i>Not scheduled</span></div>`);
  }
  function renderHbBreaks() {
    const el = $('#b-hb-breaks'); if (!el) return;
    const form = HB.breakForm ? `<form class="hb-bform" data-hb-bform><label class="field"><span>From</span><input class="input" type="date" name="f" value="${addDays(D.TODAY, 7)}" required></label><label class="field"><span>To</span><input class="input" type="date" name="t" value="${addDays(D.TODAY, 9)}" required></label><label class="field"><span>Note</span><input class="input" name="n" placeholder="e.g. Conference in Lisbon"></label><div class="hb-bform-acts"><button class="btn-s" type="submit">Save break</button><button class="btn-s" type="button" data-hb-bcancel>Cancel</button></div></form>` : '';
    morph(el, `<header><h2 id="h-hb-breaks">Breaks</h2>${HB.breakForm ? '' : '<button class="btn-s" type="button" data-hb-break>Add</button>'}</header><p class="muted">Travel or sick days: nothing is required, streaks don't break, and carried amounts wait until you're back.</p>${form}
      <ul class="list">${D.habitBreaks.map((b) => `<li class="r"><span class="grow num">${fmtShort(b.from)} – ${fmtShort(b.to)}</span><span class="muted">${b.habit === 'all' ? 'All habits' : esc(b.habit)}${b.note ? ` · ${esc(b.note)}` : ''}</span></li>`).join('')}</ul>`);
  }
  function renderHbRemind() {
    const el = $('#b-hb-remind'); if (!el) return;
    morph(el, `<header><h2 id="h-hb-remind">Evening reminder</h2></header><p class="muted">If any habit is still open at this time, Telegram sends you one message listing them.</p>
      <div class="hb-remind"><label><span class="vh">Reminder time</span><input class="input num" type="time" value="${HB.reminder || '20:00'}" data-hb-time ${HB.reminder ? '' : 'disabled'}></label><button class="btn-s" type="button" data-hb-remind-toggle>${swapLabel(HB.reminder ? 'Turn off' : 'Turn on', ['Turn off', 'Turn on'])}</button><span class="muted" aria-live="polite">${HB.reminder ? `Reminder at ${HB.reminder}` : 'Reminder off'}</span></div>`);
  }
  function setToday(h, done) { h.done = done; HB.state[`${h.id}|${D.TODAY}`] = done ? 'done' : 'open'; renderHabits(); refresh(['counts']); }

  // ---------- Publications: one paper from idea to print ----------
  function vPublications() {
    const p = D.publication, s = p.submissions[0];
    const cur = p.stages.indexOf(p.stage), since = -dayDiff(p.stageSince);
    const days = Math.round((parse(s.decided) - parse(s.submitted)) / 864e5);
    const steps = p.stages.map((st, i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : 'next'}" ${i === cur ? 'aria-current="step"' : ''}><span class="node">${i < cur ? icon('check', '0 0 12 12') : `<span class="num">${i + 1}</span>`}</span><span class="st-name">${esc(st)}</span><span class="st-state muted">${i < cur ? 'Completed' : i === cur ? 'Current' : 'Possible next'}</span></li>`).join('');
    return `<div class="view">${titleRow({ h1: 'Publications', sub: 'Track the editorial journey and the scientific work for each paper in one place.', v: 'publications' })}
      <div class="grid"><div class="c8 pub-main">
        <section class="panel" aria-labelledby="h-subs"><header><h2 id="h-subs">Submissions</h2><span class="muted">1 journal tried</span></header>
          <p class="pub-head">Accepted at ${esc(s.journal)} after ${days} days.</p>
          <ol class="subs"><li><span class="sub-n num">1</span><div class="sub-body"><div class="sub-top"><span class="sub-j">${esc(s.journal)}</span><span class="pill pos">${esc(s.status)}</span></div>
            <p class="muted num">Submitted ${fmtLong(s.submitted)} · decided ${fmtLong(s.decided)} · ${days} days · ${esc(s.ms)}</p>
            <p class="sub-trail num">${s.trail.map(([st, d]) => `<span>${esc(st)} ${fmtShort(d)}</span>`).join('<span class="arr" aria-hidden="true">→</span>')}</p></div></li></ol></section>
        <section class="panel" aria-labelledby="h-life"><header><h2 id="h-life">Selected paper</h2><span class="pill">${esc(p.stage)}</span></header>
          <p class="pub-title">${esc(p.title)}</p><p class="muted">${esc(p.venue)} · <span class="pill">${esc(p.project)}</span></p>
          <ol class="stepper" aria-label="Stage, ${cur + 1} of ${p.stages.length}: ${esc(p.stage)}" style="--done:${cur / (p.stages.length - 1)}">${steps}</ol>
          <p class="muted">In ${esc(p.stage)} for ${since} days. Next action: ${esc(p.next)}.</p>
          <h3 class="pub-h3">Stage history</h3><ul class="list pub-hist">${s.trail.map(([st, d]) => `<li class="r"><span class="grow">${esc(st)}</span><span class="muted num">${fmtLong(d)}</span></li>`).join('')}<li class="r"><span class="grow">Published</span><span class="muted num">${fmtLong(p.stageSince)}</span></li></ul></section>
      </div>
      <aside class="panel c4 pub-side" aria-labelledby="h-pd"><header><h2 id="h-pd">Paper details</h2><button class="btn-s" type="button" data-pub-edit>Edit</button></header>
        <dl class="pub-dl"><div><dt>Title</dt><dd>${esc(p.title)}</dd></div><div><dt>Due</dt><dd class="num">${fmtLong(p.due)}</dd></div><div><dt>Next action</dt><dd>${esc(p.next)}</dd></div>
        <div><dt>Link</dt><dd><a class="lnk" href="https://doi.org/" target="_blank" rel="noopener">doi.org ${icon('ext')}</a></dd></div><div><dt>Tags</dt><dd><span class="pill">${esc(p.tag)}</span></dd></div><div><dt>Notes</dt><dd>${esc(p.note)}</dd></div></dl></aside></div></div>`;
  }

  // ---------- full screen Focus: the field, the time, one button, and a slide to leave ----------
  let zenBack = null;
  function openZen(from) {
    if ($('#zen')) return;
    zenBack = from || document.activeElement;
    const z = document.createElement('div');
    z.id = 'zen'; z.className = 'zen scene'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-modal', 'true'); z.setAttribute('aria-label', 'Focus, full screen');
    z.innerHTML = `<div class="scene-bg" data-keep></div><div class="zen-inner"></div>
      <div class="slide-exit" style="--at:0"><span class="slide-fill" aria-hidden="true"></span><span class="slide-label" aria-hidden="true">Slide to leave</span><button type="button" class="slide-handle" aria-label="Leave full screen: slide right, or press Enter">${icon('chevs')}</button></div>`;
    document.body.appendChild(z); document.body.classList.add('zen-open');
    paintScene(z, PM.mode); renderZen(); wireSlide($('.slide-exit', z), closeZen);
    animate(z, [{ opacity: 0 }, { opacity: 1 }], 320);
    z.requestFullscreen?.().catch(() => {});
    $('.slide-handle', z).focus();
  }
  function renderZen() {
    const z = $('#zen'); if (!z) return;
    const sp = D.scenes[PM.mode];
    morph($('.zen-inner', z), `<p class="zen-kicker">${esc(pomoMeta())}</p><div class="zen-time num" role="timer" data-pomo-cd="big">${mmss(Math.ceil(PM.remaining))}</div>
      <div class="zen-bar" aria-hidden="true"><span class="pomo-bar" data-pomo-bar style="width:${(1 - PM.remaining / pomoTotal()) * 100}%;--b0:${sp.sky0};--b1:${sp.sky1};--b2:${sp.hill0}"><span class="grain"></span></span></div>
      <button class="btn primary zen-main" type="button" data-pomo="toggle">${swapLabel(pomoLabel(), POMO_LABELS)}</button>`);
    paintScene(z, PM.mode);
  }
  function closeZen() {
    const z = $('#zen'); if (!z) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    const a = animate(z, [{ opacity: 1 }, { opacity: 0 }], 260);
    const done = () => { z.remove(); document.body.classList.remove('zen-open'); zenBack?.focus?.(); };
    if (a) a.onfinish = done; else done();
  }
  // the slide: the handle follows the pointer; let go past 80% to leave, anywhere short of that and it settles back
  function wireSlide(track, onExit) {
    const h = $('.slide-handle', track); let held = false;
    const frac = (e) => { const b = track.getBoundingClientRect(), hw = h.offsetWidth, travel = b.width - hw - 8; return travel > 0 ? Math.min(1, Math.max(0, (e.clientX - b.left - 4 - hw / 2) / travel)) : 0; };
    h.addEventListener('pointerdown', (e) => { held = true; try { h.setPointerCapture(e.pointerId); } catch {} track.dataset.held = ''; });
    h.addEventListener('pointermove', (e) => { if (held) track.style.setProperty('--at', frac(e).toFixed(3)); });
    const up = (e) => { if (!held) return; held = false; delete track.dataset.held; if (frac(e) >= 0.8) { track.style.setProperty('--at', 1); onExit(); } else track.style.setProperty('--at', 0); };
    h.addEventListener('pointerup', up);
    h.addEventListener('pointercancel', () => { held = false; delete track.dataset.held; track.style.setProperty('--at', 0); });
    h.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onExit(); } });
  }
  document.addEventListener('keydown', (e) => {
    const z = $('#zen'); if (!z) return;
    if (e.key === 'Escape') { e.preventDefault(); closeZen(); return; }
    if (e.key === 'Tab') { const f = [...z.querySelectorAll('button:not([disabled])')]; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
  });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    // trash
    if (d.trashRestore) { const x = TR.items.find((i) => i.id === d.trashRestore); trashRemove(x.id, x.group ? `Restored ${x.count} opportunities` : `Restored “${x.title}”`); }
    else if (d.trashAsk) { TR.ask = d.trashAsk; renderTrash(); $(`[data-trash-kill="${d.trashAsk}"]`)?.focus(); }
    else if (d.trashKill) { const x = TR.items.find((i) => i.id === d.trashKill); trashRemove(x.id, `Deleted “${x.title}” for good`); }
    else if ('trashCancel' in d) { const id = TR.ask; TR.ask = null; renderTrash(); (id === 'all' ? $('[data-trash-empty]') : $(`[data-trash-ask="${id}"]`))?.focus(); }
    else if ('trashEmptyYes' in d) { const n = TR.items.length; TR.items = []; TR.ask = null; renderTrash(); toast(`Deleted ${n} items for good`); $('#h-trash')?.focus(); }
    else if ('trashEmpty' in d) { TR.ask = 'all'; renderTrash(); $('[data-trash-empty-yes]')?.focus(); }
    else if (d.trashOpen) { TR.open[d.trashOpen] = !TR.open[d.trashOpen]; renderTrash(); }
    // clippings
    else if ('clRefresh' in d) toast(`Clippings up to date · ${CL.items.length} clippings`);
    else if (d.clOpen) { CL.open = CL.open === d.clOpen ? null : d.clOpen; renderClips(); $(`[data-cl-open="${d.clOpen}"]`)?.focus(); }
    else if (d.clAdd) { const c = CL.items.find((x) => x.id === d.clAdd); c.inLibrary = true; renderClips(); toast(`Added to papers: ${c.title}`); }
    else if (d.clDel) { CL.ask = d.clDel; renderClips(); $(`[data-cl-kill="${d.clDel}"]`)?.focus(); }
    else if ('clCancel' in d) { const id = CL.ask; CL.ask = null; renderClips(); $(`[data-cl-del="${id}"]`)?.focus(); }
    else if (d.clKill) { CL.items = CL.items.filter((x) => x.id !== d.clKill); CL.ask = null; if (CL.open === d.clKill) CL.open = null; renderClips(); toast('Clipping deleted'); }
    // habits
    else if ('hbAdd' in d) { HB.adding = true; renderHbToday(); $('[data-hb-new] input')?.focus(); }
    else if ('hbAddCancel' in d) { HB.adding = false; renderHbToday(); $('[data-hb-add]')?.focus(); }
    else if ('hbBreak' in d) { HB.breakForm = true; renderHbBreaks(); $('[data-hb-bform] input')?.focus(); }
    else if ('hbBcancel' in d) { HB.breakForm = false; renderHbBreaks(); }
    else if ('hbCsv' in d) {
      const days = Array.from({ length: 84 }, (_, i) => addDays(D.TODAY, -i)).reverse();
      const csv = [['Date', ...habitList().map((h) => h.name)], ...days.map((iso) => [iso, ...habitList().map((h) => hDay(h, iso))])].map((r) => r.join(',')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'habits.csv'; document.body.appendChild(a); a.click(); a.remove();
      toast('Exported 12 weeks of habits');
    }
    else if (d.hbWeek !== undefined) { HB.week = +d.hbWeek === 0 ? 0 : Math.min(0, HB.week + +d.hbWeek); renderHbWeek(); }
    else if (d.hbLog) { HB.logging = d.hbLog; renderHbToday(); $(`[data-hb-log-form="${d.hbLog}"] input`)?.select(); }
    else if (d.hbCell) {
      const [id, iso] = d.hbCell.split('|'), h = habitList().find((x) => x.id === id);
      if (h.kind === 'amount' && iso === D.TODAY) { HB.logging = id; renderHbToday(); $(`[data-hb-log-form="${id}"] input`)?.select(); return; }
      const now = hDay(h, iso), on = ON.includes(now);
      if (iso === D.TODAY) setToday(h, !on); else { HB.state[d.hbCell] = on ? 'missed' : 'done'; renderHabits(); }
      $(`[data-hb-cell="${d.hbCell}"]`)?.focus();
    }
    else if ('hbRemindToggle' in d) { HB.reminder = HB.reminder ? null : '20:00'; renderHbRemind(); }
    // publications and focus
    else if ('pubEdit' in d) toast('Editing paper details is part of the full app');
    else if ('zen' in d) openZen(b);
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.hbToday) { setToday(habitList().find((x) => x.id === t.dataset.hbToday), t.checked); $(`[data-hb-today="${t.dataset.hbToday}"]`)?.focus(); }
    else if ('hbTime' in t.dataset) { HB.reminder = t.value; renderHbRemind(); toast(`Saved: reminder at ${t.value}`); }
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'cl-q') { CL.q = e.target.value.trim(); renderClips(); } });
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.matches('[data-hb-log-form]')) {
      e.preventDefault(); const h = habitList().find((x) => x.id === f.dataset.hbLogForm), v = Math.max(0, +f.m.value || 0);
      h.today = v; HB.logging = null; const met = v >= h.amount + (h.carried || 0);
      h.done = met; HB.state[`${h.id}|${D.TODAY}`] = met ? 'done' : 'open'; renderHabits(); refresh(['counts']);
      toast(met ? `${h.name} done for today` : `${h.name}: ${v} of ${h.amount + h.carried} min. If it stays at this, ${h.amount + h.carried - v} min is added to tomorrow.`);
    } else if (f.matches('[data-hb-new]')) {
      e.preventDefault(); const n = f.n.value.trim(); if (!n) return;
      const tones = ['bench', 'research', 'personal', 'workflows', 'planning', 'money'];
      habitList().push({ id: `h${Date.now()}`, name: n, done: false, tone: tones[habitList().length % tones.length], kind: 'check', days: [0, 1, 2, 3, 4, 5, 6], sched: 'Every day', p: 0, since: D.TODAY });
      HB.adding = false; renderHabits(); refresh(['counts']); toast(`Added ${n}`);
    } else if (f.matches('[data-hb-bform]')) {
      e.preventDefault(); const from = f.f.value, to = f.t.value; if (!from || !to || to < from) { toast('The break must end on or after its first day'); return; }
      D.habitBreaks.push({ from, to, habit: 'all', note: f.n.value.trim() }); HB.breakForm = false; renderHabits(); toast(`Break saved: ${fmtShort(from)} – ${fmtShort(to)}`);
    }
  });

  const RENDER = {
    home: vHome, budget: vBudget, settings: vSettings, alerts: vAlerts,
    agenda: () => vList('agenda', 'b-agenda-full', 'c9'), tasks: () => vList('tasks', 'b-tasks-full'), deadlines: () => vList('deadlines', 'b-deadlines-full'),
    bench: () => vList('bench', 'b-cells-full'), focus: vFocus, soundscapes: vSounds, search: vSearch, trash: vTrash,
    clippings: vClippings, habits: vHabits, publications: vPublications,
  };
  const AFTER = {
    home: () => refresh(['thread', 'counts', 'agenda', 'timers', 'deadlines', 'tasks', 'cells']),
    budget: () => { renderSummary(); renderPlan(true); renderBills(); renderTx(); },
    agenda: () => renderAgenda(99, 'b-agenda-full'), tasks: () => renderTasks(99, 'b-tasks-full'), deadlines: () => renderDeadlines('b-deadlines-full'),
    bench: () => renderCells('b-cells-full'), focus: () => { renderPomo(); renderSessions(); renderTimers('b-timers-full'); }, soundscapes: () => sndRefresh(true), alerts: renderAlerts,
    trash: renderTrash, clippings: () => { const q = $('#cl-q'); if (q) q.value = CL.q; renderClips(); }, habits: renderHabits,
  };
  function refresh(parts) {
    for (const p of parts) {
      if (p === 'thread') renderThread();
      if (p === 'counts') renderCounts();
      if (p === 'agenda') { renderAgenda(); renderAgenda(99, 'b-agenda-full'); }
      if (p === 'timers') { renderTimers(); renderTimers('b-timers-full'); }
      if (p === 'deadlines') { renderDeadlines(); renderDeadlines('b-deadlines-full'); }
      if (p === 'tasks') { renderTasks(); renderTasks(99, 'b-tasks-full'); }
      if (p === 'cells') { renderCells(); renderCells('b-cells-full'); }
      if (p === 'greeting' && S.route === 'home') { $('#h1').textContent = greetingText(); $('#sub').innerHTML = homeSub(); const st = $('#start-trypsin'); if (st && !cultureToday()) st.remove(); }
    }
  }

  // ---------- router ----------
  function render() {
    let v = (location.hash.match(/^#\/([\w-]+)/) || [])[1];
    if (!VIEWS[v]) { v = 'home'; history.replaceState(null, '', '#/home'); }
    const prevTabs = $('#view .utabs:not(.card-tabs)');
    const prevGroup = S.route && groupOf(S.route).id;
    let from = null;
    if (prevTabs && prevGroup === groupOf(v).id) { const sel = prevTabs.querySelector('[aria-current="page"] .lbl'); if (sel) { const tr = prevTabs.getBoundingClientRect(), r = sel.getBoundingClientRect(); from = { left: r.left - tr.left + prevTabs.scrollLeft, width: r.width }; } }
    closePop(false);
    S.route = v;
    const view = $('#view');
    view.innerHTML = (RENDER[v] || (() => frame(v)))();
    AFTER[v]?.();
    placeInd($('#view .utabs:not(.card-tabs)'), from);
    const ct = $('#b-plan .card-tabs'); if (ct) ct.dataset.at = JSON.stringify(placeInd(ct));
    updateShell(v);
    if (!S.first) { scrollTo(0, 0); if (!from) animate(view, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }]); }
    S.first = false;
  }
  addEventListener('hashchange', render);

  // ---------- delegated events ----------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, a'); if (!t) return;
    const d = t.dataset;
    if (d.palette !== undefined) openPalette(t);
    else if (d.addTask !== undefined) openTaskForm(t);
    else if (d.addExpense !== undefined) openExpenseForm(t);
    else if (t.id === 'start-trypsin') startTimer('tm1');
    else if (d.tStart) startTimer(d.tStart);
    else if (d.tReplace) { S.timer.id = null; startTimer(d.tReplace); }
    else if (d.tCancel !== undefined) { S.timer.confirm = null; refresh(['timers']); }
    else if (d.tToggle) { const T = S.timer; if (T.running) { T.remaining = Math.max(0, (T.endAt - performance.now()) / 1000); T.running = false; } else { T.endAt = performance.now() + T.remaining * 1000; T.running = true; } refresh(['timers']); updateDock(); }
    else if (d.tReset) { S.timer.id = null; S.timer.running = false; refresh(['timers']); updateDock(); }
    else if (d.log) logPassage(d.log);
    else if (d.retry) { S.retry.add(d.retry); if (S.route === 'budget') { if (d.retry === 'plan') $('#b-plan').innerHTML = ''; if (d.retry === 'tx') $('#b-tx').innerHTML = ''; refreshBudget(true); } else refresh([d.retry]); }
    else if (d.pay) { B.paid.add(d.pay); renderBills(); const pill = $(`#b-bills .pill.pos`); toast('Marked paid'); if (pill) animate(pill, [{ opacity: 0 }, { opacity: 1 }], 160); }
    else if (d.read) { const a = S.alerts.find((x) => x.id === d.read); if (a) a.unread = false; renderAlerts(); }
    else if (d.period) setPeriod(d.period);
    else if (t.classList.contains('prow')) { B.filter = B.filter === t.dataset.cat ? 'all' : t.dataset.cat; B.all = false; renderPlan(false); renderTx(); }
    else if (t.closest('th[data-k]')) { const k = t.closest('th').dataset.k; B.sort = { key: k, dir: B.sort.key === k && B.sort.dir === 'desc' ? 'asc' : 'desc' }; renderTx(); }
    else if (t.id === 'tx-more') { B.all = !B.all; renderTx(); }
    else if (t.id === 'tx-export') exportCSV();
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.task) toggleTask(t.dataset.task, t.checked);
    else if (t.id === 'period-sel') setPeriod(t.value);
    else if (t.id === 'f-cat') { B.filter = t.value; B.all = false; renderPlan(false); renderTx(); }
    else if (t.name === 'theme') applyTheme(t.value);
    else if (t.name === 'nav') applyNav(t.value);
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'f-q') { B.q = e.target.value.trim(); renderTx(); } });

  // ---------- the grainy colour field (Focus and Soundscapes only) ----------
  // No drawing: four or five soft colour fields, blurred into each other, under a film-grain layer.
  // Each Pomodoro mode and each mood has its own five colours (D.scenes); the layout shifts a little per palette.
  let sceneSeq = 0;
  // where each soft field sits for a palette; the layout shifts a little per palette, so a change of mode or mood
  // reads as the light moving rather than as a new picture
  function sceneGeo(name) {
    const p = D.scenes[name] || D.scenes.focus;
    const seed = [...name].reduce((n, c) => n + c.charCodeAt(0), 0), j = (i, r) => ((seed * (i + 3) * 37) % (2 * r)) - r;
    return { base: p.sky0, blobs: [
      [200 + j(1, 80), 60 + j(2, 50), 420, p.sky1, 0.95],
      [960 + j(3, 90), 40 + j(4, 40), 360, p.cloud, 0.8],
      [820 + j(5, 80), 420 + j(6, 40), 400, p.hill0, 0.85],
      [120 + j(7, 60), 440 + j(8, 30), 340, p.hill1, 0.9],
      [600 + j(9, 120), 220 + j(10, 50), 220, p.sky1, 0.55],
    ] };
  }
  // one field per scene, drawn once: it drifts very slowly on its own (.scene-drift) and is repainted in place
  function sceneSVG() {
    const k = `sc${++sceneSeq}`;
    return `<div class="scene-drift"><svg class="scene-art" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs><filter id="${k}b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="90"/></filter></defs>
      <rect class="base" width="1200" height="420"/>
      <g filter="url(#${k}b)">${'<circle/>'.repeat(5)}</g>
    </svg></div><span class="grain" aria-hidden="true"></span><span class="grain fine" aria-hidden="true"></span>`;
  }
  // a mode or mood change moves the same field: every colour flows into the new palette while every soft shape
  // glides to its new place (CSS transitions on fill, cx, cy and r) over a slow, settling curve. No cross-fade.
  function paintScene(host, name) {
    const bg = $('.scene-bg', host);
    if (!bg || bg.dataset.scene === name) return;
    const first = !$('.scene-art', bg);
    if (first) { bg.innerHTML = sceneSVG(); bg.classList.add('still'); }
    const g = sceneGeo(name);
    $('.base', bg).style.fill = g.base;
    $$('circle', bg).forEach((c, i) => { const [cx, cy, r, col, o] = g.blobs[i]; Object.assign(c.style, { cx: `${cx}px`, cy: `${cy}px`, r: `${r}px`, fill: col, opacity: o }); });
    bg.dataset.scene = name;
    if (first) requestAnimationFrame(() => requestAnimationFrame(() => bg.classList.remove('still')));
  }

  // ---------- Pomodoro ----------
  const PM = { mode: 'focus', running: false, remaining: D.pomoModes.focus.min * 60, endAt: 0, session: 3, log: D.focusLog.map((x) => ({ ...x })) };
  const pomoTotal = () => D.pomoModes[PM.mode].min * 60;
  const focusedMin = () => PM.log.filter((s) => s.mode === 'focus').reduce((m, s) => m + s.min, 0);
  const pomoFresh = () => !PM.running && Math.round(PM.remaining) === pomoTotal();
  const pomoLabel = () => (PM.running ? 'Pause' : pomoFresh() ? 'Start' : 'Resume');
  const POMO_LABELS = ['Start', 'Pause', 'Resume'];
  const pomoMeta = () => `${PM.mode === 'focus' ? `Session ${PM.session} of 4` : D.pomoModes[PM.mode].label} · ${focusedMin()} min focused today`;
  const pomoShown = () => (pomoFresh() ? `${D.pomoModes[PM.mode].min} min` : mmss(Math.ceil(PM.remaining)));
  function pomoToggle() {
    if (PM.running) { PM.remaining = Math.max(0, (PM.endAt - performance.now()) / 1000); PM.running = false; }
    else { PM.endAt = performance.now() + PM.remaining * 1000; PM.running = true; audio.wake(); }
    pomoRefresh();
  }
  function pomoReset() { PM.running = false; PM.remaining = pomoTotal(); pomoRefresh(); }
  function pomoSetMode(m) { if (PM.mode === m) return; PM.mode = m; PM.running = false; PM.remaining = pomoTotal(); pomoRefresh(true); }
  // finish (logged) or skip (not logged): focus is followed by a break, every fourth by the long one
  function pomoAdvance(logged) {
    const m = PM.mode;
    if (logged) { PM.log.push({ start: clock(Math.max(0, nowMin() - D.pomoModes[m].min)), mode: m, min: D.pomoModes[m].min }); audio.chime(); }
    if (m === 'focus') PM.mode = PM.session % 4 === 0 ? 'long' : 'short';
    else { PM.session = m === 'long' ? 1 : PM.session + 1; PM.mode = 'focus'; }
    PM.running = false; PM.remaining = pomoTotal();
    pomoRefresh(true);
    if (logged) toast(m === 'focus' ? `Focus session done. ${D.pomoModes[PM.mode].label}: ${D.pomoModes[PM.mode].min} min` : 'Break over. Next focus session is ready.');
  }
  function pomoTick() {
    if (!PM.running) return;
    PM.remaining = Math.max(0, (PM.endAt - performance.now()) / 1000);
    $$('[data-pomo-cd]').forEach((n) => { n.textContent = n.dataset.pomoCd === 'big' ? mmss(Math.ceil(PM.remaining)) : pomoShown(); });
    $$('[data-pomo-bar]').forEach((n) => { n.style.width = `${(1 - PM.remaining / pomoTotal()) * 100}%`; });
    if (PM.remaining <= 0) pomoAdvance(true);
  }
  function pomoRefresh(modeChanged = false) {
    const el = $('#b-pomo');
    if (el) {
      renderPomo();
    }
    renderSessions(); refresh(['timers']); renderZen();
  }
  function vFocus() {
    return `<div class="view">${titleRow({ h1: 'Focus', sub: esc(VIEWS.focus.sentence), v: 'focus' })}
      <section class="scene pomo" id="b-pomo" aria-label="Pomodoro"></section>
      <div class="grid"><section class="panel c8" id="b-sessions" aria-labelledby="h-sessions"></section><section class="panel c4" id="b-timers-full" aria-labelledby="h-timers"></section></div></div>`;
  }
  function renderPomo() {
    const el = $('#b-pomo'); if (!el) return;
    const modes = Object.entries(D.pomoModes);
    morph(el, `<div class="scene-bg" data-keep></div><div class="scene-inner">
      <nav class="utabs scene-tabs" aria-label="Pomodoro mode">${modes.map(([id, m]) => `<button type="button" role="tab" data-pomo-mode="${id}" aria-selected="${id === PM.mode}"><span class="lbl">${esc(m.label)}</span></button>`).join('')}<span class="ind" aria-hidden="true"></span></nav>
      <div class="pomo-time num" role="timer" aria-label="${esc(D.pomoModes[PM.mode].label)} time left" data-pomo-cd="big">${mmss(Math.ceil(PM.remaining))}</div>
      <p class="pomo-meta">${esc(pomoMeta())}</p>
      <div class="pomo-actions"><button class="btn primary" type="button" data-pomo="toggle">${swapLabel(pomoLabel(), POMO_LABELS)}</button><button class="btn" type="button" data-pomo="reset">Reset</button><button class="btn" type="button" data-pomo="skip">Skip</button><button class="btn" type="button" data-zen>${icon('expand')}Full screen</button></div>
      <div class="scene-foot" id="pomo-sound" data-keep></div></div>`);
    paintScene(el, PM.mode);
    placeInd($('.scene-tabs', el));
    renderPomoSound();
  }
  function renderPomoSound() {
    const el = $('#pomo-sound'); if (!el) return;
    const n = SND.on.size;
    morph(el, n
      ? `<span>${esc(moodName())} · ${n} sound${n === 1 ? '' : 's'}</span><button class="textbtn" type="button" data-snd="toggle">${swapLabel(SND.playing ? 'Pause sound' : 'Play sound', ['Play sound', 'Pause sound'])}</button><a class="card-link" href="#/soundscapes">Soundscapes</a>`
      : `<span>No sound playing</span><a class="card-link" href="#/soundscapes">Pick a mix</a>`);
  }
  function renderSessions() {
    const el = $('#b-sessions'); if (!el) return;
    const rows = PM.log.map((s) => { const st = +s.start.slice(0, 2) * 60 + +s.start.slice(3); return `<li class="r"><span class="num muted">${s.start}–${clock(st + s.min)}</span><span class="grow">${esc(D.pomoModes[s.mode].label)}${s.note ? ` <span class="muted">· ${esc(s.note)}</span>` : ''}</span><span class="right num">${s.min} min</span></li>`; }).join('');
    morph(el, `<header><h2 id="h-sessions">Today<span class="count num">${focusedMin()} min focused</span></h2></header>${PM.log.length ? `<ul class="list">${rows}</ul>` : '<div class="empty">No sessions yet today</div>'}`);
  }

  // ---------- Soundscapes: a mixer whose sounds are synthesised in the browser ----------
  // The real app streams your recordings from the Sounds bucket; this demo cannot reach it, so each recording is
  // played by a small synthesised stand-in (filtered noise, chirps, clacks). White, pink and brown noise are exact.
  const SND = { on: new Set(), vol: Object.fromEntries(D.sounds.map((s) => [s.id, 50])), master: 70, mood: null, scene: 'focus', playing: false, cat: 'all' };
  const moodName = () => (SND.mood ? D.moods.find((m) => m.id === SND.mood).label : 'Your mix');
  const audio = (() => {
    let ctx = null, master = null; const bufs = {}, live = {};
    const wake = () => {
      if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false; ctx = new AC(); master = ctx.createGain(); master.gain.value = SND.master / 100; master.connect(ctx.destination); }
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    };
    const buffer = (kind) => {
      if (bufs[kind]) return bufs[kind];
      const len = ctx.sampleRate * 4, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'white') d[i] = w * 0.5;
        else if (kind === 'pink') { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
        else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      }
      return (bufs[kind] = b);
    };
    const filt = (type, f, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    // a looping noise through a filter chain into `out`; returns its gain so an LFO can move it
    const noise = (S, kind, out, chain, level) => {
      const src = ctx.createBufferSource(); src.buffer = buffer(kind); src.loop = true; src.loopStart = Math.random();
      const g = ctx.createGain(); g.gain.value = level;
      let node = src; for (const f of chain) { node.connect(f); node = f; } node.connect(g); g.connect(out);
      src.start(); S.stops.push(() => src.stop()); return g;
    };
    const lfo = (S, param, rate, depth) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(param); o.start(); S.stops.push(() => o.stop()); };
    const tone = (out, t, f0, f1, dur, level, type = 'sine') => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
    };
    const burst = (out, t, f, dur, level) => {
      const src = ctx.createBufferSource(); src.buffer = buffer('white'); const bp = filt('bandpass', f, 1.2), g = ctx.createGain();
      g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp); bp.connect(g); g.connect(out); src.start(t, Math.random() * 3); src.stop(t + dur + 0.05);
    };
    // random events, checked four times a second while the context runs
    const every = (S, p, fn) => { const id = setInterval(() => { if (ctx.state === 'running' && Math.random() < p) fn(ctx.currentTime + 0.05 + Math.random() * 0.2); }, 250); S.stops.push(() => clearInterval(id)); };
    const birds = (S, out, lo, hi, p, notes = 3) => every(S, p, (t) => { const n = 1 + Math.floor(Math.random() * notes), f = lo + Math.random() * (hi - lo); for (let i = 0; i < n; i++) tone(out, t + i * 0.13, f * (1 + Math.random() * 0.15), f * (1.25 + Math.random() * 0.3), 0.09 + Math.random() * 0.06, 0.06); });
    const R = {
      'soft-rain': (S, o) => { noise(S, 'white', o, [filt('highpass', 1400), filt('lowpass', 9000)], 0.5); },
      'monsoon-night': (S, o) => { noise(S, 'white', o, [filt('bandpass', 2000, 0.5)], 0.45); every(S, 0.6, (t) => { for (let i = 0; i < 4; i++) tone(o, t + i * 0.05, 4400, 4300, 0.03, 0.015, 'triangle'); }); },
      'deep-forest': (S, o) => { const g = noise(S, 'brown', o, [filt('lowpass', 700)], 0.6); lfo(S, g.gain, 0.06, 0.3); noise(S, 'pink', o, [filt('highpass', 3000)], 0.05); },
      'midnight-woods': (S, o) => { noise(S, 'brown', o, [filt('lowpass', 320)], 0.55); every(S, 0.03, (t) => { tone(o, t, 380, 330, 0.45, 0.07); tone(o, t + 0.6, 360, 320, 0.6, 0.06); }); },
      'western-ghats': (S, o) => { noise(S, 'pink', o, [filt('highpass', 2500)], 0.07); birds(S, o, 2200, 4200, 0.45, 4); },
      'spring-morning': (S, o) => { noise(S, 'pink', o, [filt('highpass', 3200)], 0.04); birds(S, o, 3000, 5200, 0.3, 5); },
      'forest-birdsong': (S, o) => { noise(S, 'brown', o, [filt('lowpass', 500)], 0.2); birds(S, o, 1800, 3600, 0.35, 3); },
      'nightingale': (S, o) => { birds(S, o, 1500, 2800, 0.2, 7); },
      'summer-garden': (S, o) => { noise(S, 'pink', o, [filt('highpass', 4000)], 0.03); birds(S, o, 2800, 4600, 0.22, 3); },
      'bengaluru-street': (S, o) => { noise(S, 'brown', o, [filt('bandpass', 260, 0.7)], 0.8); noise(S, 'pink', o, [filt('bandpass', 900, 1.2)], 0.25); every(S, 0.05, (t) => tone(o, t, 420, 410, 0.35, 0.04, 'square')); },
      'sleeper-class': (S, o) => { noise(S, 'brown', o, [filt('lowpass', 220)], 0.8); every(S, 0.9, (t) => { burst(o, t, 900, 0.06, 0.25); burst(o, t + 0.14, 700, 0.06, 0.2); }); },
      'darshini-cafe': (S, o) => { noise(S, 'pink', o, [filt('bandpass', 700, 1.1)], 0.5); every(S, 0.25, (t) => tone(o, t, 3100 + Math.random() * 900, 3000, 0.25, 0.025)); },
      'white-noise': (S, o) => { noise(S, 'white', o, [], 0.35); },
      'pink-noise': (S, o) => { noise(S, 'pink', o, [], 0.6); },
      'brown-noise': (S, o) => { noise(S, 'brown', o, [], 0.7); },
    };
    const start = (id) => {
      if (live[id] || !wake()) return;
      const out = ctx.createGain(); out.gain.value = (SND.vol[id] / 100) ** 2; out.connect(master);
      const S = { out, stops: [] }; R[id](S, out); live[id] = S;
    };
    const stop = (id) => { const S = live[id]; if (!S) return; S.stops.forEach((f) => { try { f(); } catch {} }); S.out.disconnect(); delete live[id]; };
    const setVol = (id, v) => { if (live[id]) live[id].out.gain.setTargetAtTime((v / 100) ** 2, ctx.currentTime, 0.05); };
    const setMaster = (v) => { if (master) master.gain.setTargetAtTime(v / 100, ctx.currentTime, 0.05); };
    const pause = () => ctx && ctx.suspend();
    const chime = () => { if (!wake()) return; const t = ctx.currentTime + 0.02; tone(master, t, 880, 878, 0.9, 0.12); tone(master, t + 0.25, 1320, 1318, 1.1, 0.08); };
    return { wake, start, stop, setVol, setMaster, pause, chime, has: (id) => !!live[id] };
  })();

  function sndToggle(id) {
    if (SND.on.has(id)) { SND.on.delete(id); audio.stop(id); }
    else { SND.on.add(id); if (SND.vol[id] === 0) SND.vol[id] = 50; SND.playing = true; audio.wake(); audio.start(id); }
    SND.mood = null; sndRefresh();
  }
  function sndPlayPause() {
    // with nothing switched on, Play starts the last mix you used, or the first mood
    if (!SND.on.size) { sndMood(SND.lastMood || D.moods[0].id); return; }
    if (SND.playing) { SND.playing = false; audio.pause(); }
    else { SND.playing = true; audio.wake(); SND.on.forEach((id) => audio.start(id)); }
    sndRefresh();
  }
  function sndClear() { SND.on.forEach((id) => audio.stop(id)); SND.on.clear(); SND.playing = false; SND.mood = null; sndRefresh(); }
  function sndMood(id) {
    const m = D.moods.find((x) => x.id === id);
    SND.on.forEach((s) => { if (!(s in m.mix)) audio.stop(s); });
    SND.on = new Set(Object.keys(m.mix));
    for (const [s, v] of Object.entries(m.mix)) { SND.vol[s] = v; audio.setVol(s, v); }
    SND.mood = id; SND.lastMood = id; SND.scene = m.scene; SND.playing = true; audio.wake();
    SND.on.forEach((s) => audio.start(s));
    sndRefresh(true);
  }
  function sndRefresh(repaint = false) { renderSoundScene(repaint); renderSoundGrid(); renderPomoSound(); }
  function vSounds() {
    return `<div class="view">${titleRow({ h1: 'Soundscapes', sub: esc(VIEWS.soundscapes.sentence), v: 'soundscapes' })}
      <section class="scene sounds-scene" id="b-scene" aria-label="Now playing"></section>
      <section class="panel" id="b-sounds" aria-labelledby="h-sounds"></section></div>`;
  }
  function renderSoundScene(repaint = false) {
    const el = $('#b-scene'); if (!el) return;
    if (!$('.scene-inner', el)) el.innerHTML = '<div class="scene-bg" data-keep></div><div class="scene-inner"></div>';
    const names = [...SND.on].map((id) => D.sounds.find((s) => s.id === id).title);
    morph($('.scene-inner', el), `<div class="now"><h2 class="now-title">${esc(SND.on.size ? moodName() : 'Nothing playing')}</h2>
        <p class="now-sub">${SND.on.size ? esc(names.join(' · ')) : `Press Play for ${esc((D.moods.find((m) => m.id === (SND.lastMood || D.moods[0].id)) || {}).label || 'a mix')}, pick a mix below, or switch sounds on one by one.`}</p></div>
      <div class="now-controls"><button class="btn primary" type="button" data-snd="toggle">${swapLabel(SND.playing ? 'Pause' : 'Play', ['Play', 'Pause'])}</button>
        <label class="master"><span>Volume</span><input type="range" class="range on-scene" min="0" max="100" value="${SND.master}" data-snd-master aria-label="Master volume"><span class="num">${SND.master}%</span></label>
        <button class="btn" type="button" data-snd="clear" ${SND.on.size ? '' : 'disabled'}>Clear</button></div>
      <nav class="utabs scene-tabs moods" aria-label="Mixes by mood">${D.moods.map((m) => `<button type="button" data-mood="${m.id}" aria-pressed="${SND.mood === m.id}" class="${SND.mood === m.id ? 'sel' : ''}"><span class="lbl">${esc(m.label)}</span></button>`).join('')}<span class="ind" aria-hidden="true"></span></nav>`);
    paintScene(el, SND.scene);
    placeInd($('.moods', el));
  }
  function renderSoundGrid() {
    const el = $('#b-sounds'); if (!el) return;
    const focusKey = document.activeElement?.dataset?.sndToggle || document.activeElement?.dataset?.sndVol;
    const cats = [{ id: 'all', label: 'All' }, ...D.soundCats];
    const list = D.sounds.filter((s) => SND.cat === 'all' || s.cat === SND.cat);
    const p = D.scenes[SND.scene];
    morph(el, `<header><h2 id="h-sounds">Sounds<span class="count num">${SND.on.size} on</span></h2>
        <nav class="utabs card-tabs" aria-label="Sound category">${cats.map((c) => `<button type="button" role="tab" data-snd-cat="${c.id}" aria-selected="${SND.cat === c.id}"><span class="lbl">${esc(c.label)}</span></button>`).join('')}<span class="ind" aria-hidden="true"></span></nav></header>
      <div class="tiles" style="--tint:${p.sky1};--tint-2:${p.hill0}">${list.map((s) => { const on = SND.on.has(s.id); return `<div class="tile ${on ? 'on' : ''}" data-key="${s.id}"><span class="grain" aria-hidden="true"></span>
          <button type="button" class="tile-toggle" data-snd-toggle="${s.id}" aria-pressed="${on}"><span class="t-name">${esc(s.title)}</span><span class="t-hint">${esc(s.hint)}</span><span class="t-state">${swapLabel(on ? (SND.playing ? 'Playing' : 'Paused') : 'Off', ['Off', 'Playing', 'Paused'])}</span></button>
          <label class="t-vol"><span class="vh">${esc(s.title)} volume</span><input type="range" class="range" min="0" max="100" value="${SND.vol[s.id]}" data-snd-vol="${s.id}" ${on ? '' : 'disabled'}><span class="num">${on ? `${SND.vol[s.id]}%` : '-'}</span></label></div>`; }).join('')}</div>`);
    placeInd($('.card-tabs', el));
    if (focusKey) $(`[data-snd-toggle="${focusKey}"], [data-snd-vol="${focusKey}"]`, el)?.focus();
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    if (d.pomo === 'toggle') pomoToggle();
    else if (d.pomo === 'reset') pomoReset();
    else if (d.pomo === 'skip') pomoAdvance(false);
    else if (d.pomoMode) pomoSetMode(d.pomoMode);
    else if (d.sndToggle) sndToggle(d.sndToggle);
    else if (d.snd === 'toggle') sndPlayPause();
    else if (d.snd === 'clear') sndClear();
    else if (d.mood) sndMood(d.mood);
    else if (d.sndCat) { SND.cat = d.sndCat; renderSoundGrid(); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.sndVol) { const v = +t.value; SND.vol[t.dataset.sndVol] = v; audio.setVol(t.dataset.sndVol, v); t.nextElementSibling.textContent = `${v}%`; SND.mood = null; }
    else if (t.dataset.sndMaster !== undefined) { SND.master = +t.value; audio.setMaster(SND.master); t.nextElementSibling.textContent = `${SND.master}%`; }
  });
  document.addEventListener('change', (e) => { if (e.target.dataset.sndVol && SND.mood === null) renderSoundScene(); });

  // ---------- stacked digits: DM Sans has proportional figures only ----------
  const DIGIT = /\d/;
  function stack(root) {
    const els = root.matches?.('.num') ? [root] : [];
    els.push(...root.querySelectorAll?.('.num') || []);
    for (const el of els) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nodes = []; for (let n = walker.nextNode(); n; n = walker.nextNode()) if (DIGIT.test(n.textContent) && !n.parentElement.classList.contains('d')) nodes.push(n);
      for (const n of nodes) {
        const frag = document.createDocumentFragment();
        for (const part of n.textContent.split(/(\d)/)) { if (!part) continue; if (DIGIT.test(part)) { const sp = document.createElement('span'); sp.className = 'd'; sp.textContent = part; frag.appendChild(sp); } else frag.appendChild(document.createTextNode(part)); }
        n.replaceWith(frag);
      }
    }
  }
  const mo = new MutationObserver((list) => {
    mo.disconnect();
    for (const m of list) { const t = m.type === 'characterData' ? m.target.parentElement : m.target; if (!t) continue; const host = t.closest?.('.num'); stack(host || t); }
    observe();
  });
  const observe = () => { for (const r of [document.body]) mo.observe(r, { childList: true, subtree: true, characterData: true }); };

  // ---------- boot ----------
  buildShell();
  applyTheme(themePref(), false);
  applyNav(navPref(), false);
  render();
  stack(document.body); observe();
  setInterval(() => { timerTick(); pomoTick(); }, 250);
  let lastMin = nowMin();
  setInterval(() => { const m = nowMin(); if (m !== lastMin) { lastMin = m; if (S.route === 'home') refresh(['thread', 'agenda', 'greeting']); } }, 1000);
  addEventListener('resize', () => { if (S.route === 'home') renderThread(); placeInd($('#view .utabs:not(.card-tabs)')); const ct = $('#b-plan .card-tabs'); if (ct) ct.dataset.at = JSON.stringify(placeInd(ct)); updateShell(S.route); });

  // the dealt typeface must really load: a matching FontFace, document.fonts.check at every weight, tabular digits
  document.fonts.ready.then(() => {
    const faces = [...document.fonts].filter((f) => f.family.replace(/["']/g, '') === 'DM Sans');
    const loaded = faces.some((f) => f.status === 'loaded');
    const weights = Object.fromEntries([400, 500, 600, 700].map((w) => [w, document.fonts.check(`${w} 13px "DM Sans"`)]));
    const probe = document.createElement('span'); probe.style.cssText = 'position:absolute;visibility:hidden;font:400 40px "DM Sans";white-space:pre';
    document.body.appendChild(probe);
    const width = (txt, tab) => { probe.style.fontVariantNumeric = tab ? 'tabular-nums' : 'normal'; probe.textContent = txt; return probe.getBoundingClientRect().width; };
    const nativeTnum = Math.abs(width('1111', true) - width('1111', false)) > 0.5;
    const widest = Math.max(...'0123456789'.split('').map((d) => width(d, false))) / 40;
    document.documentElement.style.setProperty('--digit-w', `${widest.toFixed(3)}em`);
    probe.className = 'num'; probe.textContent = '1111'; stack(probe); const w1 = probe.getBoundingClientRect().width; probe.textContent = '0000'; stack(probe); const w0 = probe.getBoundingClientRect().width;
    const stacked = Math.abs(w1 - w0) < 0.5;
    probe.remove();
    const tabular = { nativeTnum, stacked, digitEm: +widest.toFixed(3) };
    window.DEMO_FONTS = { loaded, weights, tabular };
    console.assert(loaded && Object.values(weights).every(Boolean) && tabular.stacked, 'DM Sans loaded with tabular figures', window.DEMO_FONTS);
    if (S.route === 'home') renderThread();
    placeInd($('#view .utabs:not(.card-tabs)'));
    const ct = $('#b-plan .card-tabs'); if (ct) ct.dataset.at = JSON.stringify(placeInd(ct));
  });
})();
