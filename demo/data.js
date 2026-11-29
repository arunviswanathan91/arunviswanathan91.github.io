/* Arun's Workspace redesign demo: sample data.
   Every record here is representative demo content, not the owner's real data. The screen renders only from
   this file and computes every total, count and subline from these rows. Money is held in cents. */
(() => {
  // The demo's clock: Monday 30 November 2026, 10:40, advancing in real time from page load.
  const TODAY = '2026-11-30';
  const START = new Date(2026, 10, 30, 10, 40, 0);

  const people = {
    AV: { name: 'Arun', initials: 'AV', tint: 1 },
    MK: { name: 'M. Keller', initials: 'MK', tint: 2 },
  };

  // Today's agenda in minutes after midnight. kind: event | focus | bench (bench items show as ticks on the day thread)
  const agenda = [
    { id: 'a1', start: 540, end: 600, title: 'Lab meeting', code: 'LM', place: 'Room 3.08', kind: 'event', people: ['AV', 'MK'] },
    { id: 'a2', start: 630, end: 720, title: 'Manuscript draft', code: 'MS', place: 'Desk', kind: 'focus', people: [] },
    { id: 'a3', start: 780, end: 810, title: 'HeLa passage', place: 'TC room', kind: 'bench', code: 'P', people: [] },
    { id: 'a4', start: 840, end: 885, title: '1:1 with M. Keller', code: 'MK', place: 'Office 2.14', kind: 'event', people: ['MK'] },
    { id: 'a5', start: 960, end: 1050, title: 'Western blot analysis', code: 'WB', place: 'Desk', kind: 'focus', people: [] },
    { id: 'a6', start: 1140, end: 1230, title: 'Climbing', code: 'CL', place: 'Boulderhalle', kind: 'event', people: [] },
  ];

  const tasks = [
    { id: 't1', title: 'Order DMEM and FBS', due: '2026-11-30' },
    { id: 't2', title: 'Reply to reviewer 2', due: '2026-11-30' },
    { id: 't3', title: 'Redo figure 3 panel B', due: '2026-12-01' },
    { id: 't4', title: 'Book flight to the conference', due: '2026-12-04' },
    { id: 't5', title: 'Pay electricity bill', due: '2026-12-04' },
    { id: 't6', title: 'Renew library loan', due: '2026-12-05' },
    { id: 't7', title: 'Order pipette tips', due: '2026-12-07' },
  ];

  const deadlines = [
    { id: 'd1', title: 'Lab safety training renewal', due: '2026-12-02' },
    { id: 'd2', title: 'Grant progress report', due: '2026-12-03' },
    { id: 'd3', title: 'Conference abstract', due: '2026-12-07' },
    { id: 'd4', title: 'Manuscript revisions', due: '2026-12-18' },
  ];

  const alerts = [
    { id: 'n1', text: 'Incubator 2 CO₂ back at 5.0% after the door alarm', source: 'Bench', when: '08:12', unread: true },
    { id: 'n2', text: 'Library book due on Sat 5 Dec', source: 'Library', when: 'Yesterday', unread: true },
    { id: 'n3', text: 'Reviewer comments arrived for the manuscript', source: 'Papers', when: 'Fri', unread: true },
  ];

  // each habit keeps one area palette for its colour; Reading is an amount with a shortfall that carries to the next day
  const habits = [
    { id: 'h1', name: 'Meditation', done: true, tone: 'bench', kind: 'check', days: [0, 1, 2, 3, 4, 5, 6], sched: 'Every day', p: 0.86 },
    { id: 'h2', name: 'Journal', done: true, tone: 'research', kind: 'check', days: [0, 1, 2, 3, 4, 5, 6], sched: 'Every day', p: 0.72 },
    { id: 'h3', name: 'Reading', done: false, tone: 'personal', kind: 'amount', unit: 'min', amount: 30, carry: true, today: 0, carried: 10, days: [0, 1, 2, 3, 4, 5, 6], sched: 'Every day · 30 min a day, shortfall carries to the next day', p: 0.62 },
    { id: 'h4', name: 'Climbing', done: false, tone: 'workflows', kind: 'check', days: [1, 4], sched: 'Mon and Thu', p: 0.8 },
  ];
  const habitBreaks = [{ from: '2026-11-03', to: '2026-11-07', habit: 'all', note: 'Conference in Lisbon' }];
  // a habit's day, decided the same way on every load: before 7 Sep nothing is tracked; break days are paused;
  // days off the schedule are off; the last few days are fixed so streaks and today's state read true
  const FIXED = {
    h1: { '2026-11-24': 'done', '2026-11-25': 'done', '2026-11-26': 'done', '2026-11-27': 'done', '2026-11-28': 'done', '2026-11-29': 'done', '2026-11-30': 'done' },
    h2: { '2026-11-27': 'missed', '2026-11-28': 'done', '2026-11-29': 'done', '2026-11-30': 'done' },
    h3: { '2026-11-26': 'done', '2026-11-27': 'made_up', '2026-11-28': 'done', '2026-11-29': 'carried', '2026-11-30': 'open' },
    h4: { '2026-11-26': 'done', '2026-11-23': 'missed', '2026-11-30': 'open' },
  };
  const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
  const habitDay = (h, iso) => {
    if (iso > TODAY) return 'future';
    if (iso < '2026-09-07') return 'off';
    if (h.since && iso < h.since) return 'off';
    if (habitBreaks.some((b) => (b.habit === 'all' || b.habit === h.id) && iso >= b.from && iso <= b.to)) return 'paused';
    const dow = new Date(`${iso}T12:00:00`).getDay();
    if (!h.days.includes(dow)) return 'off';
    if (FIXED[h.id]?.[iso]) return FIXED[h.id][iso];
    return hash(h.id + iso) < h.p ? 'done' : 'missed';
  };

  // Trash keeps things for 30 days, then deletes them for good
  const TRASH_DAYS = 30;
  const trash = [
    { id: 'x1', type: 'Bench item', title: 'MIA PaCa-2 freezer box B3', deleted: '2026-11-28T14:04' },
    { id: 'x2', type: 'Trip', title: 'Pancreatic cancer meeting, Boston', deleted: '2026-11-27T14:53' },
    { id: 'x3', type: 'Protocol', title: 'Untitled protocol', deleted: '2026-11-27T07:35' },
    { id: 'x4', type: 'Reminder', title: 'Deadline soon: postdoctoral fellowship in tissue regeneration and stem cell metabolism', deleted: '2026-11-27T07:04' },
    { id: 'x5', type: 'Paper', title: 'Notes on KRAS G12D inhibitor resistance', deleted: '2026-11-03T09:12' },
    { id: 'x6', type: 'Task', title: 'Order 200 µl filter tips', deleted: '2026-11-01T18:20' },
    { id: 'g1', group: true, type: 'Restart group', title: 'Opportunities restart, October', deleted: '2026-10-31T16:00', count: 12, items: [['Job application', 'Research scientist, spatial biology'], ['Fellowship', 'Short-term EMBO fellowship'], ['Job application', 'Staff scientist, imaging core']] },
  ];

  // passages saved with the Excerptide browser extension (sample: fictional authors and test DOIs)
  const clippings = [
    { id: 'c1', author: 'Lena Hartmann', title: 'Mutational landscape of pancreatic ductal adenocarcinoma', excerpt: 'KRAS mutations are found in the large majority of pancreatic ductal adenocarcinomas. Among mutant cases, G12D is the most frequent substitution, followed by G12V and G12R; Q61H and G12C together account for a small share, and the remainder are rare codon 12, 13 and 61 substitutions. This distribution carries direct therapeutic consequence.', site: 'journals.example.org', doi: '10.5555/demo.0141', pmid: '00000141', inLibrary: true, tags: ['KRAS', 'PDAC'], note: 'Use for the introduction, paragraph 2.', created: '2026-11-29T21:14' },
    { id: 'c2', author: 'Tomás Ribeiro', title: 'Pancreatic cancer: an overview', excerpt: 'Pancreatic cancer refers to the carcinoma arising from the pancreatic duct cells. It is among the leading causes of cancer deaths, and the five-year survival rate remains low. Surgical resection is the only option for a cure, but only a minority of patients present with resectable disease.', site: 'reviews.example.org', doi: '10.5555/demo.0217', inLibrary: false, tags: ['PDAC'], note: '', created: '2026-11-28T09:02' },
    { id: 'c3', author: 'Hana Sato', title: 'Reference intervals for laboratory mice', excerpt: 'Reference intervals for female mice, age 90 to 135 days.', site: 'data.example.org', doi: '10.5555/demo.0388', inLibrary: false, tags: ['Mouse'], note: '', created: '2026-11-27T16:40' },
    { id: 'c4', author: 'Author unavailable', title: 'The stem cell theory of cancer', excerpt: 'The stem cell division theory proposes that (1) cancer arises from normal stem cells; (2) the main determinant for cancer development is the acquisition of damage in stem cells during their division; (3) the accumulation of enough damage in stem cells results in the generation of cancer stem cells; (4) metastasis occurs when stem cells migrate.', site: 'preprints.example.org', doi: '10.5555/demo.0402', zotero: true, inLibrary: false, tags: ['Stem cells', 'Theory'], note: 'Compare with the somatic mutation view.', created: '2026-11-26T22:31' },
    { id: 'c5', author: 'Priya Nair', title: 'RAS(ON) inhibitors in the clinic', excerpt: 'Tri-complex RAS(ON) inhibitors represent a mechanistically distinct strategy: these agents first bind an abundant intracellular chaperone, and the binary complex then docks onto GTP-bound mutant KRAS, creating a new protein–protein interface that blocks downstream signalling.', site: 'journals.example.org', doi: '10.5555/demo.0455', pmid: '00000455', inLibrary: true, tags: ['KRAS', 'Therapy'], note: '', created: '2026-11-25T11:08' },
    { id: 'c6', author: 'Jonas Weber', title: 'Acinar cell plasticity after injury', excerpt: 'Lineage-tracing studies have shown that following caerulein-induced pancreatitis the surviving acinar cells contribute to the recovery of the acinar compartment.', site: 'journals.example.org', doi: '10.5555/demo.0519', inLibrary: false, tags: ['Pancreatitis', 'Lineage tracing'], note: '', created: '2026-11-24T08:47' },
    { id: 'c7', author: 'Amara Okafor', title: 'Trends in survival by stage at diagnosis', excerpt: 'The apparent increase in five-year relative survival is partly an artefact of a growing number of incidentally detected, well-differentiated neuroendocrine tumours.', site: 'stats.example.org', doi: '10.5555/demo.0603', inLibrary: false, tags: ['Epidemiology'], note: '', created: '2026-11-22T19:26' },
    { id: 'c8', author: 'Mei Lin', title: 'Centroacinar cells and pancreatic progenitors', excerpt: 'Plasticity in the exocrine pancreas exists among centroacinar cells and specific niche populations. Sox9-positive cells can differentiate into acinar cells, supplying the gland after injury.', site: 'journals.example.org', doi: '10.5555/demo.0677', pmid: '00000677', inLibrary: true, tags: ['Sox9', 'Progenitors'], note: '', created: '2026-11-20T13:15' },
  ];

  // one publication followed from idea to print (sample)
  const publication = {
    title: 'A validated interactive Google Colab workflow for segmentation and quantitative analysis of multiplex immunofluorescence and chromogenic immunohistochemistry',
    venue: 'Bio-Protocol', project: 'Image analysis', tag: 'Image analysis paper', stage: 'Published', stageSince: '2026-11-28',
    stages: ['Idea', 'Drafting', 'Under review', 'Revision requested', 'Accepted', 'Published'],
    submissions: [{ journal: 'Bio-Protocol', submitted: '2026-10-23', decided: '2026-11-23', status: 'Accepted', ms: 'BP-2026-1187',
      trail: [['Submitted', '2026-10-23'], ['Under review', '2026-10-27'], ['Revision requested', '2026-11-10'], ['Resubmitted', '2026-11-17'], ['Accepted', '2026-11-23']] }],
    due: '2026-09-09', next: 'Share the published version with co-authors', note: 'The article processing charge was $360.',
  };

  // confluence in % (null for a suspension line); next step and its date
  const cultures = [
    { id: 'c1', line: 'HeLa', passage: 14, confluence: 85, step: 'Passage', due: '2026-11-30', time: '13:00' },
    { id: 'c2', line: 'HEK293T', passage: 9, confluence: 60, step: 'Media change', due: '2026-12-01' },
    { id: 'c3', line: 'MCF-7', passage: 22, confluence: 70, step: 'Passage', due: '2026-12-02' },
    { id: 'c4', line: 'Jurkat', passage: 6, confluence: null, step: 'Split', due: '2026-12-04', note: 'Suspension' },
  ];

  // bench timers, durations in seconds (the Pomodoro has its own state on the Focus page)
  const timers = [
    { id: 'tm1', name: 'Trypsin', seconds: 5 * 60 },
    { id: 'tm2', name: 'Centrifuge', seconds: 10 * 60 },
    { id: 'tm4', name: 'Gel run', seconds: 45 * 60 },
  ];

  // ---------- focus ----------
  // Pomodoro modes in minutes; four focus sessions make a cycle, then a long break
  const pomoModes = { focus: { label: 'Focus', min: 25 }, short: { label: 'Short break', min: 5 }, long: { label: 'Long break', min: 15 } };
  // sessions already done today, in time order
  const focusLog = [
    { start: '07:50', mode: 'focus', min: 25, note: 'Methods section' },
    { start: '08:15', mode: 'short', min: 5 },
    { start: '08:20', mode: 'focus', min: 25, note: 'Figure 3 legend' },
  ];

  // The grainy colour field behind Focus and Soundscapes: five colours per Pomodoro mode and per mood.
  // Scene palettes are content (one per Pomodoro mode and per mood), so they live with the data.
  const scenes = {
    focus: { sky0: '#0c1f3a', sky1: '#2f6fb0', cloud: '#e8a87c', hill0: '#6fae5a', hill1: '#173a2c' },
    short: { sky0: '#1f5f9a', sky1: '#7fc4e8', cloud: '#f6e7b0', hill0: '#9fd08a', hill1: '#2f6f6a' },
    long: { sky0: '#1b2a44', sky1: '#d9824e', cloud: '#f2c58a', hill0: '#c0607a', hill1: '#2a3f3a' },
    monsoon: { sky0: '#172531', sky1: '#4f6f86', cloud: '#a9bcc4', hill0: '#4f8a6a', hill1: '#1d3a3a' },
    night: { sky0: '#050b16', sky1: '#16355a', cloud: '#3d6e8a', hill0: '#1f4a3a', hill1: '#0b1a14' },
    dawn: { sky0: '#2e4f86', sky1: '#f0a37a', cloud: '#f7d9b0', hill0: '#e07a8a', hill1: '#6aa08a' },
    cafe: { sky0: '#241a16', sky1: '#a0613a', cloud: '#e3b47c', hill0: '#6f7a3a', hill1: '#3a2418' },
    forest: { sky0: '#0d2a26', sky1: '#3f8a6e', cloud: '#c9d98a', hill0: '#2f6a3a', hill1: '#0f1f14' },
  };

  // the soundscape library, as named in the real app (dashboard-app/src/extended/modules/focus/sounds.ts)
  const soundCats = [
    { id: 'rain', label: 'Rain' }, { id: 'nature', label: 'Forest & night' }, { id: 'birds', label: 'Birdsong' },
    { id: 'city', label: 'Streets & places' }, { id: 'noise', label: 'Noise' },
  ];
  const sounds = [
    { id: 'soft-rain', title: 'Soft Rain', hint: 'Light, steady rain', cat: 'rain' },
    { id: 'monsoon-night', title: 'Monsoon Night', hint: 'Rain and crickets in a night forest', cat: 'rain' },
    { id: 'deep-forest', title: 'Deep Forest', hint: 'Wind through a quiet forest', cat: 'nature' },
    { id: 'midnight-woods', title: 'Midnight Woods', hint: 'An eerie night: owls and rustling', cat: 'nature' },
    { id: 'western-ghats', title: 'Western Ghats', hint: 'Tropical jungle birds', cat: 'nature' },
    { id: 'spring-morning', title: 'Spring Morning', hint: 'Birds at the start of spring', cat: 'birds' },
    { id: 'forest-birdsong', title: 'Forest Birdsong', hint: 'Birds calling across the trees', cat: 'birds' },
    { id: 'nightingale', title: 'Nightingale', hint: 'A nightingale singing at dusk', cat: 'birds' },
    { id: 'summer-garden', title: 'Summer Garden', hint: 'A bunting singing in a garden', cat: 'birds' },
    { id: 'bengaluru-street', title: 'Bengaluru Street', hint: 'A crowded avenue: vendors, talk, street music', cat: 'city' },
    { id: 'sleeper-class', title: 'Sleeper Class', hint: 'An Indian train: rails, voices, chai vendors', cat: 'city' },
    { id: 'darshini-cafe', title: 'Darshini Café', hint: 'A busy eatery: chatter and plates', cat: 'city' },
    { id: 'white-noise', title: 'White Noise', hint: 'Even hiss across every pitch', cat: 'noise' },
    { id: 'pink-noise', title: 'Pink Noise', hint: 'Softer, like a waterfall', cat: 'noise' },
    { id: 'brown-noise', title: 'Brown Noise', hint: 'Deep rumble, like a fan or distant surf', cat: 'noise' },
  ];
  // mood mixes: names from the real app; the volumes (0-100) are representative
  const moods = [
    { id: 'monsoon-study', label: 'Monsoon study', scene: 'monsoon', mix: { 'soft-rain': 70, 'monsoon-night': 35, 'brown-noise': 20 } },
    { id: 'deep-focus', label: 'Deep focus', scene: 'focus', mix: { 'brown-noise': 60, 'pink-noise': 25 } },
    { id: 'cafe-desk', label: 'Café desk', scene: 'cafe', mix: { 'darshini-cafe': 55, 'soft-rain': 25 } },
    { id: 'forest-desk', label: 'Forest desk', scene: 'forest', mix: { 'deep-forest': 60, 'forest-birdsong': 30 } },
    { id: 'dawn-chorus', label: 'Dawn chorus', scene: 'dawn', mix: { 'spring-morning': 55, 'summer-garden': 35, 'deep-forest': 20 } },
    { id: 'night-forest', label: 'Night forest', scene: 'night', mix: { 'midnight-woods': 55, 'monsoon-night': 30 } },
  ];

  // ---------- money (cents) ----------
  const categories = ['Rent', 'Groceries', 'Eating out', 'Transport', 'Lab and books', 'Subscriptions', 'Health', 'Other'];
  const plan = { 'Rent': 95000, 'Groceries': 32000, 'Eating out': 12000, 'Transport': 8600, 'Lab and books': 8000, 'Subscriptions': 4500, 'Health': 6000, 'Other': 23900 };
  const income = { '2026-11': 325000, '2026-10': 325000 };

  const t = (date, payee, category, cents, account = 'Girokonto') => ({ date, payee, category, cents, account });
  const transactions = {
    '2026-11': [
      t('2026-11-01', 'Rent', 'Rent', 95000),
      t('2026-11-01', 'Deutschlandticket', 'Transport', 5800),
      t('2026-11-03', 'Mensa card top-up', 'Eating out', 3000),
      t('2026-11-05', 'Spotify', 'Subscriptions', 1099, 'Credit card'),
      t('2026-11-07', 'Edeka', 'Groceries', 5420),
      t('2026-11-09', 'Netflix', 'Subscriptions', 1399, 'Credit card'),
      t('2026-11-10', 'dm Drogerie', 'Other', 2345),
      t('2026-11-12', 'REWE', 'Groceries', 7185),
      t('2026-11-12', 'iCloud+', 'Subscriptions', 299, 'Credit card'),
      t('2026-11-14', 'Café Kränzler', 'Eating out', 1890),
      t('2026-11-15', 'DB Fernverkehr', 'Transport', 2800, 'Credit card'),
      t('2026-11-16', 'Overleaf', 'Subscriptions', 1100, 'Credit card'),
      t('2026-11-17', 'Apotheke am Markt', 'Health', 2450),
      t('2026-11-18', 'Post office', 'Other', 2000),
      t('2026-11-19', 'Aldi', 'Groceries', 4830),
      t('2026-11-20', 'Sushi Bar Kyoto', 'Eating out', 4250, 'Credit card'),
      t('2026-11-21', 'Wochenmarkt', 'Groceries', 3090),
      t('2026-11-21', 'Bäckerei Kamps', 'Groceries', 2000),
      t('2026-11-22', 'IKEA', 'Other', 4490, 'Credit card'),
      t('2026-11-24', 'Thalia', 'Lab and books', 4290),
      t('2026-11-25', 'Döner Kebap', 'Eating out', 1680),
      t('2026-11-26', 'REWE', 'Groceries', 6215),
      t('2026-11-27', 'Haircut', 'Other', 2400),
      t('2026-11-28', 'Trattoria Da Enzo', 'Eating out', 4860, 'Credit card'),
    ],
    '2026-10': [
      t('2026-10-01', 'Rent', 'Rent', 95000),
      t('2026-10-01', 'Deutschlandticket', 'Transport', 5800),
      t('2026-10-03', 'REWE', 'Groceries', 8840),
      t('2026-10-05', 'Spotify', 'Subscriptions', 1099, 'Credit card'),
      t('2026-10-06', 'Mensa card top-up', 'Eating out', 3000),
      t('2026-10-08', 'dm Drogerie', 'Other', 3160),
      t('2026-10-09', 'Netflix', 'Subscriptions', 1399, 'Credit card'),
      t('2026-10-10', 'Aldi', 'Groceries', 6125),
      t('2026-10-11', 'Trattoria Da Enzo', 'Eating out', 4120, 'Credit card'),
      t('2026-10-12', 'iCloud+', 'Subscriptions', 299, 'Credit card'),
      t('2026-10-14', 'Springer ebook', 'Lab and books', 6420, 'Credit card'),
      t('2026-10-16', 'Overleaf', 'Subscriptions', 1100, 'Credit card'),
      t('2026-10-17', 'Edeka', 'Groceries', 7990),
      t('2026-10-18', 'DB Regio', 'Transport', 2800),
      t('2026-10-23', 'Café Kränzler', 'Eating out', 2720),
      t('2026-10-24', 'REWE', 'Groceries', 7160),
      t('2026-10-25', 'Bauhaus', 'Other', 11200),
    ],
  };
  // give every transaction a stable id for keyed rendering
  for (const [period, rows] of Object.entries(transactions)) rows.forEach((r, i) => { r.id = `${period}-${i}`; });

  const bills = [
    { id: 'b1', payee: 'Rent', date: '2026-12-01', cents: 95000 },
    { id: 'b2', payee: 'Deutschlandticket', date: '2026-12-01', cents: 5800 },
    { id: 'b3', payee: 'Electricity', date: '2026-12-04', cents: 6400 },
  ];

  const periods = [
    { id: '2026-11', label: 'November 2026', short: 'This month' },
    { id: '2026-10', label: 'October 2026', short: 'Last month' },
  ];

  // ---------- computed figures (the screen uses these same functions) ----------
  const sum = (rows) => rows.reduce((s, r) => s + r.cents, 0);
  const spentBy = (rows) => Object.fromEntries(categories.map((c) => [c, sum(rows.filter((r) => r.category === c))]));
  const planTotal = () => categories.reduce((s, c) => s + plan[c], 0);
  const summary = (period, rows = transactions[period]) => {
    const by = spentBy(rows), spent = sum(rows), total = planTotal();
    const over = categories.filter((c) => by[c] > plan[c]);
    return { by, spent, plan: total, left: total - spent, income: income[period], over, overCents: over.reduce((s, c) => s + by[c] - plan[c], 0) };
  };

  window.DEMO = { TODAY, START, people, agenda, tasks, deadlines, alerts, habits, habitBreaks, habitDay, TRASH_DAYS, trash, clippings, publication, cultures, timers, pomoModes, focusLog, scenes, soundCats, sounds, moods, categories, plan, income, transactions, bills, periods, sum, spentBy, planTotal, summary };

  // ---------- figures that must agree (a failing line here is a failed build) ----------
  const nov = summary('2026-11'), oct = summary('2026-10');
  const expectNov = { 'Rent': 95000, 'Groceries': 28740, 'Eating out': 15680, 'Transport': 8600, 'Lab and books': 4290, 'Subscriptions': 3897, 'Health': 2450, 'Other': 11235 };
  const expectOct = { 'Rent': 95000, 'Groceries': 30115, 'Eating out': 9840, 'Transport': 8600, 'Lab and books': 6420, 'Subscriptions': 3897, 'Health': 0, 'Other': 14360 };
  const check = (cond, msg) => { console.assert(cond, msg); if (!cond) (window.DEMO_FAILED ||= []).push(msg); };
  check(planTotal() === 190000, 'plan totals €1,900.00');
  check(transactions['2026-11'].length === 24, '24 November transactions');
  for (const c of categories) check(nov.by[c] === expectNov[c], `November ${c} matches its category total`);
  for (const c of categories) check(oct.by[c] === expectOct[c], `October ${c} matches its category total`);
  check(nov.spent === 169892 && nov.left === 20108, 'November spent €1,698.92, left €201.08');
  check(oct.spent === 168232 && oct.left === 21768, 'October spent €1,682.32, left €217.68');
  check(nov.over.length === 1 && nov.over[0] === 'Eating out' && nov.overCents === 3680, 'Eating out €36.80 over in November');
  check(oct.over.length === 0, 'nothing over plan in October');
  check(sum(bills) === 107200, 'upcoming bills total €1,072.00');
  check(tasks.length === 7 && tasks.filter((x) => x.due === TODAY).length === 2, '7 open tasks, 2 due today');
  check(deadlines.filter((d) => d.due >= '2026-11-30' && d.due <= '2026-12-06').length === 2, '2 deadlines this week');
  check(alerts.filter((a) => a.unread).length === 3, '3 unread alerts');
  check(habits.filter((h) => h.done).length === 2, '2 of 4 habits done');
  check(focusLog.filter((s) => s.mode === 'focus').reduce((m, s) => m + s.min, 0) === 50, '50 min focused today in 2 sessions');
  check(sounds.length === 15 && sounds.every((s) => soundCats.some((c) => c.id === s.cat)), '15 sounds, each in a known category');
  check(moods.every((m) => scenes[m.scene] && Object.keys(m.mix).every((id) => sounds.some((s) => s.id === id))), 'every mood uses known sounds and a known scene');
  check(agenda.every((a, i) => i === 0 || agenda[i - 1].start <= a.start), 'agenda in time order');
  check(habits.every((h) => (habitDay(h, TODAY) === 'done') === h.done), "today's habit grid agrees with the Home count");
  check(habitDay(habits[2], '2026-11-29') === 'carried' && habits[2].carried === 10, 'Reading carries 10 min into today');
  check(habitDay(habits[0], '2026-11-05') === 'paused', 'the November break pauses every habit');
  check(trash.every((x, i) => i === 0 || trash[i - 1].deleted >= x.deleted), 'trash newest first');
  check(clippings.length === 8 && clippings.every((c) => c.doi.startsWith('10.5555/')), '8 sample clippings, all with test DOIs');
  { const s = publication.submissions[0], tr = s.trail; check(tr.every((x, i) => i === 0 || tr[i - 1][1] <= x[1]) && tr[0][1] === s.submitted && tr[tr.length - 1][1] === s.decided, 'submission trail in date order, from submitted to decided'); }
})();
