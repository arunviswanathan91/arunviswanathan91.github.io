import { PREVIEW_USER_ID as U } from "./schema.ts";
import { SQL as SWIPE } from "./seed-swipe.ts";
import { SQL as RESEARCH } from "./seed-research.ts";
import { SQL as PLANNING } from "./seed-planning.ts";
import { SQL as PUBLICATIONS } from "./seed-publications.ts";

// Sample data for preview mode: made-up records, the same story as the redesign demo, dated
// from today so every screen looks current. Runs as the database owner with auth.uid() already
// set to the preview user, so user_id defaults fill themselves in. "current_date" below means
// today in India, the profile's timezone (the database itself runs in UTC).
const at = (day: number, time: string) => `((current_date + ${day}) + time '${time}') at time zone 'Asia/Kolkata'`;
const P = (n: number) => `'aaaaaaaa-0000-4000-8000-00000000000${n}'`;
const C = (n: number) => `'cccccccc-0000-4000-8000-00000000000${n}'`;
const H = (n: number) => `'eeeeeeee-0000-4000-8000-00000000000${n}'`;
const B = (n: number) => `'bbbbbbbb-0000-4000-8000-00000000000${n}'`;
const M = (n: number) => `'dddddddd-0000-4000-8000-00000000000${n}'`;

const RAW = `
insert into public.profiles(id, display_name, timezone) values('${U}', 'Arun', 'Asia/Kolkata')
 on conflict (id) do update set display_name = excluded.display_name, timezone = excluded.timezone;
insert into public.ws_settings(user_id, default_currency, timezone) values('${U}', 'INR', 'Asia/Kolkata') on conflict do nothing;

insert into public.projects(id, user_id, name, description, ws_status, area, start_date, target_date, pinned) values
 (${P(1)}, '${U}', 'Obesity and the PDAC microenvironment', 'How excess weight reshapes the tumour immune niche.', 'active', 'research', current_date - 420, current_date + 200, true),
 (${P(2)}, '${U}', 'Uttroside B in liver cancer', 'Drug response in HCC models.', 'active', 'research', current_date - 300, current_date + 90, false),
 (${P(3)}, '${U}', 'Thesis', 'Writing up the PhD.', 'active', 'research', current_date - 120, current_date + 260, false);

insert into public.tasks(user_id, project_id, title, status, priority, due_at, notes, completed_at) values
 ('${U}', ${P(1)}, 'Order DMEM and FBS', 'Backlog', 'High', ${at(0, "17:00")}, 'Two bottles each, from the usual supplier.', null),
 ('${U}', ${P(2)}, 'Reply to reviewer 2', 'In progress', 'Urgent', ${at(0, "18:00")}, null, null),
 ('${U}', ${P(1)}, 'Redo figure 3 panel B', 'Backlog', 'Medium', ${at(1, "12:00")}, null, null),
 ('${U}', null, 'Book flight to the conference', 'Backlog', 'Medium', ${at(4, "12:00")}, null, null),
 ('${U}', ${P(1)}, 'Take images for the rest of the IHC slides', 'Backlog', 'High', ${at(-3, "17:00")}, null, null),
 ('${U}', ${P(3)}, 'Write the methods section for chapter 2', 'Backlog', 'Medium', ${at(-1, "21:00")}, null, null),
 ('${U}', ${P(1)}, 'Passage HEK293T', 'Done', 'Low', ${at(0, "10:00")}, null, now() - interval '2 hours');

insert into public.ws_deadlines(title, category, due_date, status, priority, project_id) values
 ('Lab safety training renewal', 'administration', current_date + 2, 'upcoming', 'high', null),
 ('Grant progress report', 'administration', current_date + 3, 'upcoming', 'high', null),
 ('Conference abstract', 'abstract_submission', current_date + 7, 'upcoming', 'medium', ${P(1)}),
 ('Manuscript revisions', 'paper_submission', current_date + 18, 'in_progress', 'urgent', ${P(2)});

insert into public.ws_papers(title, authors, year, publication, status, priority, started_on) values
 ('Adipose inflammation and the pancreatic tumour niche', array['Rao P','Lindqvist M','Okafor T'], 2025, 'Cancer Cell', 'reading', 'high', current_date - 6),
 ('Spatial transcriptomics of early PDAC lesions', array['Chen Y','Duarte F'], 2024, 'Nature Medicine', 'reading', 'medium', current_date - 2),
 ('STAT3 signalling in tumour-associated macrophages', array['Haddad S','Kowalski J'], 2023, 'Immunity', 'to_read', 'medium', null);

insert into public.ws_notes(title, body, type, project_id, pinned) values
 ('Panel B: try a log scale', 'The low-dose wells disappear on a linear axis.', 'research_idea', ${P(1)}, true),
 ('IHC run, batch 4', 'Antigen retrieval 20 min; CD8 staining weaker than batch 3.', 'lab_notebook', ${P(1)}, false),
 ('Questions for Monday', 'Ask about the second cohort and the freezer space.', 'meeting_prep', null, false);

insert into public.ws_contacts(id, name, affiliation) values
 (${C(1)}, 'M. Keller', 'Collaborator, Bern'),
 (${C(2)}, 'Northbank Card Services', null),
 (${C(3)}, 'Riverline Finance', null);

insert into public.ws_meetings(id, title, type, starts_at, ends_at, location, agenda) values
 (${M(1)}, 'Lab meeting', 'lab', ${at(0, "09:00")}, ${at(0, "10:00")}, 'Room 3.08', 'Updates from each bench.'),
 (${M(2)}, '1:1 with M. Keller', 'collaboration', ${at(0, "14:00")}, ${at(0, "14:45")}, 'Office 2.14', 'Second cohort, shared samples.'),
 (${M(3)}, 'Thesis committee check-in', 'supervisor', ${at(2, "11:00")}, ${at(2, "12:00")}, 'Seminar room', 'Chapter 2 plan.');
insert into public.ws_meeting_participants(meeting_id, contact_id) values (${M(2)}, ${C(1)});

insert into public.ws_habits(id, name, frequency, weekdays, position, period, start_date) values
 (${H(1)}, 'Read 30 minutes', 'daily', array[1,2,3,4,5,6,7], 1, 'day', current_date - 60),
 (${H(2)}, 'Climbing', 'weekdays', array[2,4,6], 2, 'day', current_date - 60),
 (${H(3)}, 'Write for one hour', 'daily', array[1,2,3,4,5,6,7], 3, 'day', current_date - 60),
 (${H(4)}, 'Stretch', 'daily', array[1,2,3,4,5,6,7], 4, 'day', current_date - 60);
insert into public.ws_habit_checkins(habit_id, day, amount)
 select h, d::date, 1 from (values (${H(1)}::uuid, 3), (${H(3)}::uuid, 2), (${H(4)}::uuid, 4)) as v(h, k),
  generate_series(current_date - 56, current_date - 1, interval '1 day') d
 where (extract(doy from d)::int % v.k) <> 0;
insert into public.ws_habit_checkins(habit_id, day, amount)
 select ${H(2)}, d::date, 1 from generate_series(current_date - 56, current_date - 1, interval '1 day') d
 where extract(isodow from d)::int in (2, 4, 6) and extract(doy from d)::int % 5 <> 0;
insert into public.ws_habit_checkins(habit_id, day, amount) values (${H(3)}, current_date, 1), (${H(4)}, current_date, 1);

insert into public.ws_budget_categories(id, name, kind, color) values
 (${B(1)}, 'Groceries', 'expense', null), (${B(2)}, 'Rent', 'expense', null), (${B(3)}, 'Transport', 'expense', null),
 (${B(4)}, 'Eating out', 'expense', null), (${B(5)}, 'Stipend', 'income', null);
insert into public.ws_monthly_budgets(category_id, month, amount, currency) values
 (${B(1)}, date_trunc('month', current_date)::date, 6000, 'INR'), (${B(2)}, date_trunc('month', current_date)::date, 12000, 'INR'),
 (${B(3)}, date_trunc('month', current_date)::date, 2500, 'INR'), (${B(4)}, date_trunc('month', current_date)::date, 3000, 'INR');
insert into public.ws_transactions(kind, description, amount, currency, category_id, occurred_on, payment_method) values
 ('income', 'Monthly stipend', 42000, 'INR', ${B(5)}, date_trunc('month', current_date)::date, 'bank'),
 ('expense', 'Rent', 12000, 'INR', ${B(2)}, date_trunc('month', current_date)::date + 1, 'bank'),
 ('expense', 'Weekly groceries', 1840.50, 'INR', ${B(1)}, greatest(date_trunc('month', current_date)::date + 3, current_date - 20), 'upi'),
 ('expense', 'Weekly groceries', 1625.00, 'INR', ${B(1)}, greatest(date_trunc('month', current_date)::date + 10, current_date - 12), 'upi'),
 ('expense', 'Metro card top-up', 500, 'INR', ${B(3)}, greatest(date_trunc('month', current_date)::date + 5, current_date - 18), 'upi'),
 ('expense', 'Dinner with the lab', 1450, 'INR', ${B(4)}, greatest(date_trunc('month', current_date)::date + 12, current_date - 8), 'card');

insert into public.ws_loans(contact_id, direction, amount, currency, issued_on, account_type, account_name, card_last4, credit_limit,
  statement_amount, minimum_due, statement_on, statement_due_on, note) values
 (${C(2)}, 'borrowed', 0, 'INR', current_date - 400, 'credit_card', 'Northbank Rewards card', '4821', 150000, 8600, 430, current_date - 15, current_date + 3, null);
insert into public.ws_loans(contact_id, direction, amount, currency, issued_on, account_type, account_name, emi_amount, emi_first_on, emi_tenure, interest_rate, note) values
 (${C(3)}, 'borrowed', 60000, 'INR', current_date - 25, 'bank', 'Laptop loan', 5450.25, current_date + 5, 12, 14, null);

-- Publications at different stages, one with its stage history
insert into public.publications(id, user_id, title, venue, stage, next_action, due_at, project_id) values
 ('ffffffff-0000-4000-8000-000000000001', '${U}', 'Overweight status drives early tumour microenvironment reprogramming in PDAC', 'Cancer Research', 'Revision Requested', 'Answer reviewer 2 on the spatial cohort', ${at(9, "17:00")}, ${P(1)}),
 ('ffffffff-0000-4000-8000-000000000002', '${U}', 'Uttroside B limits hepatocellular carcinoma spread through STAT-3', 'Cell Death Discovery', 'Under Review', null, null, ${P(2)}),
 ('ffffffff-0000-4000-8000-000000000003', '${U}', 'A Bayesian model of cell-type composition in early PDAC', null, 'Drafting', 'Finish the methods', ${at(21, "17:00")}, ${P(1)});
insert into public.publication_stage_events(user_id, publication_id, from_stage, to_stage, created_at) values
 ('${U}', 'ffffffff-0000-4000-8000-000000000001', 'Drafting', 'Under Review', now() - interval '70 days'),
 ('${U}', 'ffffffff-0000-4000-8000-000000000001', 'Under Review', 'Revision Requested', now() - interval '6 days');

-- Clippings come from the browser clipper, which owns this table in the live project;
-- preview mode makes a copy with the columns the Clippings screen reads.
create table if not exists public.clippings(
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid(),
 title text not null default '', original_url text not null default '', anchor jsonb not null default '{}'::jsonb,
 notes text not null default '', tags text[] not null default '{}', created_at timestamptz not null default now(),
 doi text, pmid text, pmcid text, zotero jsonb);
alter table public.clippings enable row level security;
create policy clippings_own on public.clippings for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.clippings to authenticated;
insert into public.clippings(title, original_url, anchor, notes, tags, doi, created_at) values
 ('Adipose inflammation and the pancreatic tumour niche', 'https://example.org/articles/adipose-niche',
  '{"exact": "Visceral fat expansion preceded the first neoplastic lesions by several weeks, and macrophage recruitment tracked body weight rather than tumour size.", "authors": ["Rao P", "Lindqvist M", "Okafor T"]}',
  'Timing argument for the intro.', array['pdac','obesity'], '10.5555/aw.2025.0101', now() - interval '2 days'),
 ('Spatial transcriptomics of early PDAC lesions', 'https://example.org/articles/spatial-pdac',
  '{"exact": "CD8 T cells were excluded from the lesion core in every sample from donors with a BMI above 30.", "authors": ["Chen Y", "Duarte F"]}',
  '', array['spatial'], '10.5555/aw.2024.0207', now() - interval '5 days'),
 ('STAT3 signalling in tumour-associated macrophages', 'https://example.org/articles/stat3-tams',
  '{"exact": "Blocking STAT3 restored antigen presentation within 48 hours without changing macrophage numbers.", "authors": ["Haddad S", "Kowalski J"]}',
  'Compare with our day 2 time point.', array['stat3'], null, now() - interval '12 days');

-- A few things already in Trash, removed through the real trash function
insert into public.tasks(id, user_id, project_id, title, status, priority, due_at) values
 ('aaaaaaaa-0000-4000-8000-0000000000f1', '${U}', ${P(1)}, 'Order the old antibody lot', 'Backlog', 'Low', ${at(-10, "12:00")}),
 ('aaaaaaaa-0000-4000-8000-0000000000f2', '${U}', null, 'Draft the poster abstract', 'Backlog', 'Medium', ${at(-4, "12:00")});
insert into public.ws_notes(id, title, body, type) values ('aaaaaaaa-0000-4000-8000-0000000000f3', 'Old freezer map', 'Rack 3 moved to the -80 in room 2.', 'lab_notebook');
select public.move_to_trash('tasks', 'aaaaaaaa-0000-4000-8000-0000000000f1');
select public.move_to_trash('tasks', 'aaaaaaaa-0000-4000-8000-0000000000f2');
select public.ws_trash('notes', 'aaaaaaaa-0000-4000-8000-0000000000f3');
`;

export const SEED = [RAW, PUBLICATIONS, RESEARCH, PLANNING, SWIPE].join(String.fromCharCode(10)).replaceAll("current_date", "(now() at time zone 'Asia/Kolkata')::date");
