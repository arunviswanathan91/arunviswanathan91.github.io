// Extra sample rows for preview mode (publications screens). Plain SQL, run after seed.ts; "current_date"
// means today in India, as in seed.ts. The user id is filled in by the column default, or by auth.uid()
// (already the preview user) where the table has no default.
//
// The three papers come from seed.ts. Here they get the rest of their story: where each was submitted
// and what happened there, a full stage history, the paper's own work steps and a linked deadline.
const PAPER = (n: number) => `'ffffffff-0000-4000-8000-00000000000${n}'`;
const ID = (n: number) => `'b0b0b0b0-0000-4000-8000-0000000000${String(n).padStart(2, "0")}'`;
const steps = (...s: [string, number][]) =>
  `jsonb_build_array(${s.map(([status, day]) => `jsonb_build_object('status', '${status}', 'on', current_date - ${day})`).join(", ")})`;

export const SQL = `
-- The insert trigger records each paper as "started" at its current stage today; move that first
-- entry back to where the paper really began, so "days in this stage" reads true.
update public.publication_stage_events set to_stage = 'Idea', created_at = now() - interval '210 days'
 where publication_id = ${PAPER(1)} and from_stage is null;
update public.publication_stage_events set to_stage = 'Drafting', created_at = now() - interval '120 days'
 where publication_id = ${PAPER(2)} and from_stage is null;
update public.publication_stage_events set to_stage = 'Idea', created_at = now() - interval '75 days'
 where publication_id = ${PAPER(3)} and from_stage is null;
insert into public.publication_stage_events(id, user_id, publication_id, from_stage, to_stage, created_at) values
 (${ID(1)}, auth.uid(), ${PAPER(1)}, 'Idea', 'Drafting', now() - interval '180 days'),
 (${ID(2)}, auth.uid(), ${PAPER(1)}, 'Drafting', 'Under Review', now() - interval '96 days'),
 (${ID(3)}, auth.uid(), ${PAPER(1)}, 'Under Review', 'Rejected', now() - interval '89 days'),
 (${ID(4)}, auth.uid(), ${PAPER(1)}, 'Rejected', 'Drafting', now() - interval '88 days'),
 (${ID(5)}, auth.uid(), ${PAPER(2)}, 'Drafting', 'Under Review', now() - interval '24 days'),
 (${ID(6)}, auth.uid(), ${PAPER(3)}, 'Idea', 'Drafting', now() - interval '33 days');

-- Where each paper was sent: a desk rejection, then a revision request at the second journal
insert into public.ws_publication_submissions(id, publication_id, journal, position, status, submitted_on, decided_on, history,
  manuscript_ref, notes, review_comments, decision_email_url) values
 (${ID(11)}, ${PAPER(1)}, 'Nature Communications', 0, 'desk_rejected', current_date - 96, current_date - 89,
  ${steps(["submitted", 96], ["desk_rejected", 89])}, 'NCOMMS-26-04127',
  'Editor: a better fit for a specialist cancer journal. Tighten the clinical framing before the next one.', '', ''),
 (${ID(12)}, ${PAPER(1)}, 'Cancer Research', 1, 'revision_requested', current_date - 70, null,
  ${steps(["submitted", 70], ["under_review", 64], ["revision_requested", 6])}, 'CAN-26-1187',
  'Major revision, 60 days to resubmit.',
  'Reviewer 1:
1. Clarify how the BMI groups were defined and whether the cut-offs were set before the analysis.
2. Add the CD8 exclusion quantification for the lean cohort to Figure 3.

Reviewer 2:
1. The spatial cohort is small. Add a power estimate or validate in a second cohort.
2. Discuss whether diabetes status confounds the macrophage findings.',
  'https://example.org/decision-letter/CAN-26-1187'),
 (${ID(13)}, ${PAPER(2)}, 'Cell Death Discovery', 0, 'under_review', current_date - 24, null,
  ${steps(["submitted", 24], ["under_review", 19])}, 'CDDISCOVERY-26-3310', '', '', '');

-- The revision's own work steps
insert into public.publication_nodes(id, user_id, publication_id, title, status, due_at, position, notes, completed_at) values
 (${ID(21)}, auth.uid(), ${PAPER(1)}, 'Lean cohort CD8 panel for Figure 3', 'Done', now() - interval '3 days', 0, null, now() - interval '2 days'),
 (${ID(22)}, auth.uid(), ${PAPER(1)}, 'Power estimate for the spatial cohort', 'In progress', now() + interval '5 days', 1, 'Ask the biostatistics core for a second opinion.', null),
 (${ID(23)}, auth.uid(), ${PAPER(1)}, 'Response to reviewers', 'Pending', now() + interval '40 days', 2, null, null);

-- The resubmission date, linked to the paper
insert into public.ws_deadlines(id, title, category, due_date, status, priority, project_id, publication_id) values
 (${ID(31)}, 'Resubmit to Cancer Research', 'paper_submission', current_date + 54, 'upcoming', 'high',
  'aaaaaaaa-0000-4000-8000-000000000001', ${PAPER(1)});
`;
