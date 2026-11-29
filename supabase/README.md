# Database scripts

The database is built from the SQL files in this folder, run in the Supabase SQL editor in the
order below. Each one is rerunnable, so re-running a file after it changes is safe. A new file
always goes at the end of this list, and the commit that adds it says so.

| # | File | Adds |
|---|------|------|
| 1 | `schema.sql` | Base tables, RLS, Telegram linking, reminders |
| 2 | `project-collaboration.sql` | Shared projects with editor/viewer members |
| 3 | `project-people.sql` | Private people directory per project |
| 4 | `trash.sql` | Recoverable deletion (Trash) |
| 5 | `opportunity-reset.sql` | Opportunity discovery reset |
| 6 | `opportunity-search-v2.sql` | Discovery search profile |
| 7 | `opportunity-search-v3.sql` | Discovery ranking updates |
| 8 | `institution-facts.sql` | Institution facts cache |
| 9 | `opportunity-deadline-reminders.sql` | Opportunity deadline reminders |
| 10 | `publication-notes.sql` | Publication notes and stage history |
| 11 | `workspace-extension.sql` | Workspace: papers, notes, meetings, deadlines, budget, loans, habits (`ws_*`) |
| 12 | `finance-accounts.sql` | Loan and credit-card accounts |
| 13 | `emi-statements-habit-carry.sql` | EMI loans, card statements, habit carry-over |
| 14 | `card-spending-habit-periods-reminders.sql` | Card spending, weekly/monthly habits, daily nudges |
| 15 | `agenda-recurring-followups.sql` | Agenda, calendar feed, recurring money, publication follow-ups |
| 16 | `emi-schedule.sql` | EMIs entered one by one (different first or last EMI) |
| 17 | `friend-spending.sql` | Spends paid for a friend, kept out of your own budget |
| 18 | `resumes.sql` | Resume builder |
| 19 | `trash-workspace.sql` | Trash for workspace items (papers, notes, accounts and more) |
| 20 | `savings-accounts.sql` | Savings accounts, balances, and loan/card payments paid from an account |
| 21 | `experiments.sql` | Experiment log (protocol, samples, results), linked to projects and manuscripts |
| 22 | `planning.sql` | Thesis tracker, yearly goals, conference and trip planner |
| 23 | `alerts.sql` | Morning briefing on Telegram, daily paper alerts, funding finder |
| 24 | `thesis-outline.sql` | Thesis chapter outlines (sections, paragraph targets, done toggles, figures to prepare) |
| 25 | `friend-card-payments.sql` | A friend paying your card bill or loan, counted as them paying you back |
| 26 | `loan-amounts.sql` | Personal loans built up over time: each amount lent or borrowed, with its date |
| 27 | `website.sql` | Public profile page content, edited in the dashboard (Website); the one table readable without signing in |
| 28 | `cross-links.sql` | Links between sections (experiment ↔ thesis chapter, tasks and notes ↔ experiment, note ↔ meeting, deadline ↔ manuscript, read ↔ library paper, contact ↔ person, application ↔ resume); thesis and goal dates on the agenda; search and backup read clippings |
| 29 | `project-close.sql` | The paper a project produced (`projects.output_publication_id`); closing a project is the Completed phase |
| 30 | `publication-published.sql` | The published version of a manuscript, fetched from its final DOI (`publications.published`) |
| 31 | `publication-submissions.sql` | Submission trail of a manuscript: each journal tried, in order, and the outcome there (`ws_publication_submissions`) |
| 32 | `library.sql` | Library of protocols and code with saved versions (`ws_library_entries`, `ws_library_versions`); the protocol version an experiment used |
| 33 | `bench.sql` | Bench tools: saved calculations, recipes, master mixes, standard curves and timer sets (`ws_bench_items`) |
| 34 | `sounds.sql` | Read access to the private `Sounds` storage bucket, streamed by Soundscapes and the Pomodoro background |

Edge Functions are in `functions/`. They are type-checked on every pull request and deployed
from `main` only (`.github/workflows/check-functions.yml`, `deploy-supabase.yml`). Secrets are set
with `supabase secrets set` and never committed.
