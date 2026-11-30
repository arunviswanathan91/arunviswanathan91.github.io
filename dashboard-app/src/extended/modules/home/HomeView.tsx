import { useLayoutEffect, useRef, type ReactNode } from "react";
import { AlertTriangle, CalendarClock, CheckSquare, ChevronRight, CreditCard, HandCoins, Pause, Play, Repeat, Users, Wallet } from "lucide-react";
import { list, useLoad } from "../../lib/db.ts";
import { addTimer } from "../bench/timers/store.ts";
import { PHASE_LABEL, togglePomo } from "../focus/pomodoro.ts";
import { changePomo, usePomodoro } from "../focus/pomoStore.ts";
import { unlockMixerAudio } from "../focus/mixer.ts";
import { addDays, fmtDateTime, fmtTime, relDay, startOfMonth, today } from "../../lib/dates.ts";
import { href } from "../../lib/route.ts";
import { SECTIONS } from "../../lib/sections.ts";
import { useSettings } from "../../lib/settings.ts";
import { combine, inBase, needsFx, useFx } from "../../lib/fx.ts";
import type { Deadline, Habit, HabitCheckin, Meeting, MonthlyBudget, Note, Paper, Project, Task, Transaction } from "../../lib/types.ts";
import { openQuick, QUICK_ACTIONS } from "../../components/QuickAdd.tsx";
import { HomeAura } from "./HomeAura.tsx";
import { Empty, ErrorText } from "../../components/ui.tsx";
import { DeadlineRows, isOpenDeadline } from "../deadlines/DeadlineRows.tsx";
import { summarise } from "../habits/logic.ts";
import { TodayHabits } from "../habits/HabitsView.tsx";
import { emiPlan, formatMoney, loanStatus, statementPlan, totalsByCurrency, type Loan, type Payment } from "../loans/balance.ts";
import { useLoans } from "../loans/useLoans.ts";
import { MeetingRows } from "../meetings/MeetingRows.tsx";
import { NoteRows } from "../notes/NoteRows.tsx";
import { PaperRows } from "../papers/PaperRows.tsx";
import { inView, isOpen, sortTasks } from "../tasks/logic.ts";
import { TaskList } from "../tasks/TaskList.tsx";
import "./home.css";

/** A Home panel: a plain title and its "View all" link; the content draws the rest. */
function Card({ title, link, linkLabel = "View all", className = "", children }: { title: string; link: string; linkLabel?: string; className?: string; children: ReactNode }) {
  return (
    <section className={`card pad home-card hm-card ${className}`}>
      <div className="section-head">
        <h2 className="section-title">{title}</h2>
        <a href={link} className="hm-more">{linkLabel}<ChevronRight size={14} aria-hidden /></a>
      </div>
      {children}
    </section>
  );
}

/** One-tap timers: the Pomodoro and the personal timers. Each starts from the click so the
 *  alarm can sound later; the app-wide hosts then run them on any page. */
function QuickTimers() {
  const { pomo, settings } = usePomodoro();
  const running = pomo.status === "running";
  const rows: { key: string; name: string; detail?: string; length: string; label: string; start: () => void; on?: boolean }[] = [
    {
      key: "pomo", name: "Pomodoro", detail: PHASE_LABEL[pomo.phase].toLowerCase(),
      length: `${settings.focusMin}/${settings.shortMin} min`,
      label: running ? "Pause" : pomo.status === "paused" ? "Resume" : "Start",
      start: () => { unlockMixerAudio(); changePomo((p, _s, now) => togglePomo(p, now)); },
      on: running,
    },
    { key: "belt", name: "Sacral belt", length: "1 h · repeats", label: "Start", start: () => addTimer("Sacral belt", 3600, "violet", true, true) },
    { key: "disc", name: "Disc-bulge move", length: "20 min", label: "Start", start: () => addTimer("Disc-bulge move", 1200, "amber", true) },
  ];
  return (
    <Card title="Timers" link={href("focus")} linkLabel="Focus" className="hm-timers">
      <ul className="hm-timer-list">
        {rows.map((r) => (
          <li key={r.key}>
            <span className={`hm-timer-name${r.on ? " on" : ""}`}>{r.name}{r.detail && <span className="muted"> · {r.detail}</span>}</span>
            <span className="hm-timer-len num">{r.length}</span>
            <button type="button" className="secondary hm-timer-go" onClick={r.start} aria-label={`${r.label} ${r.name}`}>
              {r.label === "Pause" ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}{r.label}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Today's meetings on one line of hours with the time now marked: the shape of the day at a glance. */
function DayThread({ meetings }: { meetings: Meeting[] }) {
  const now = new Date();
  const hourOf = (iso: string) => { const d = new Date(iso); return d.getHours() + d.getMinutes() / 60; };
  const spans = meetings.map((m) => {
    const start = hourOf(m.starts_at);
    const end = m.ends_at ? Math.max(hourOf(m.ends_at), start + 0.25) : start + 0.5;
    return { m, start, end };
  });
  const from = Math.min(7, ...spans.map((x) => Math.floor(x.start)));
  const to = Math.max(22, ...spans.map((x) => Math.ceil(x.end)));
  const pct = (h: number) => ((h - from) / (to - from)) * 100;
  const nowH = now.getHours() + now.getMinutes() / 60;
  const showNow = nowH >= from && nowH <= to;
  const labels: number[] = [];
  for (let h = from; h <= to; h += 3) labels.push(h);
  // When the thread is wider than the screen (phones), it opens with the time now in the middle.
  const box = useRef<HTMLDivElement>(null);
  const nowPct = showNow ? pct(nowH) : null;
  useLayoutEffect(() => {
    const el = box.current; if (!el || nowPct === null) return;
    const centre = () => {
      const track = el.querySelector<HTMLElement>(".hm-thread-track"); if (!track || el.scrollWidth <= el.clientWidth + 1) return;
      el.scrollLeft = track.offsetLeft + (track.offsetWidth * nowPct) / 100 - el.clientWidth / 2;
    };
    centre();
    const frame = requestAnimationFrame(centre);
    const ro = new ResizeObserver(centre); ro.observe(el);
    return () => { cancelAnimationFrame(frame); ro.disconnect(); };
  }, [nowPct]);
  const emptySide = nowPct !== null && nowPct > 70 ? "before" : "after";
  return (
    <div ref={box} className="hm-thread" role="group" aria-label="Today's meetings">
      <div className="hm-thread-hours" aria-hidden>
        {labels.map((h) => <span key={h} style={{ left: `${pct(h)}%` }} className={showNow && Math.abs(pct(h) - pct(nowH)) < 4 ? "under-now" : undefined}>{String(h % 24).padStart(2, "0")}</span>)}
        {showNow && <span className="hm-thread-now-label num" style={{ left: `${pct(nowH)}%` }}>{fmtTime(now.toISOString())}</span>}
      </div>
      <div className="hm-thread-track">
        {Array.from({ length: to - from + 1 }, (_, i) => <i key={i} className="hm-thread-tick" style={{ left: `${pct(from + i)}%` }} aria-hidden />)}
        {showNow && <i className="hm-thread-now" style={{ left: `${pct(nowH)}%` }} aria-hidden />}
        {spans.map(({ m, start, end }) => {
          const past = end <= nowH, cur = start <= nowH && nowH < end;
          return (
            <a key={m.id} href={href(`meetings/${m.id}`)} className={`hm-blk${past ? " past" : ""}${cur ? " cur" : ""}`}
              style={{ left: `${pct(start)}%`, width: `${pct(end) - pct(start)}%` }}
              title={`${m.title}, ${fmtTime(m.starts_at)}${m.ends_at ? ` to ${fmtTime(m.ends_at)}` : ""}`}>
              <span>{m.title}</span>
            </a>
          );
        })}
        {!spans.length && <span className={`hm-thread-empty${nowPct !== null ? ` by-now ${emptySide}` : ""}`} style={nowPct !== null ? { left: `${nowPct}%` } : undefined}>No meetings today</span>}
      </div>
    </div>
  );
}

/** One cell of the summary strip: a label, the figure, and a caption that says what it means. */
function Stat({ label, value, of, caption, link, warn }: { label: string; value: ReactNode; of?: string; caption: ReactNode; link: string; warn?: boolean }) {
  return (
    <a className="hm-stat" href={link}>
      <span className="hm-stat-label">{label}</span>
      <span className="hm-stat-value num">{value}{of && <small> {of}</small>}</span>
      <span className={`hm-stat-caption${warn ? " neg" : ""}`}>{caption}</span>
    </a>
  );
}

const cents = (n: number) => Math.round(Number(n) * 100);

interface AttentionItem {
  key: string;
  icon: typeof CheckSquare;
  text: string;
  href: string;
  urgent: boolean;
}

/** One line of chips for what needs doing soon; hidden when there is nothing. */
function Attention({ items }: { items: AttentionItem[] }) {
  if (!items.length) return null;
  return (
    <ul className="attention" aria-label="Needs attention">
      {items.map(({ key, icon: Icon, text, href: link, urgent }) => (
        <li key={key} style={{ maxWidth: "100%" }}>
          <a href={link} className={urgent ? "urgent" : ""} title={text}>
            {urgent ? <AlertTriangle size={14} /> : <Icon size={14} />}<span>{text}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** EMIs and card bills that are overdue or due within a week. */
function moneyAttention(loans: Loan[], payments: Payment[], now: string): AttentionItem[] {
  const week = addDays(now, 7);
  const out: AttentionItem[] = [];
  for (const l of loans) {
    const name = l.account_name || "Loan";
    const emi = emiPlan(l, payments, now);
    if (emi?.nextDue && emi.nextDue <= week) {
      out.push({ key: `e${l.id}`, icon: HandCoins, text: `${emi.overdueCount ? "EMI overdue" : "EMI"} ${formatMoney(emi.dueNow || emi.nextAmount, l.currency)} · ${name} · ${relDay(emi.nextDue, now)}`, href: href("loans"), urgent: emi.overdueCount > 0 });
      continue;
    }
    const st = statementPlan(l, payments, now);
    if (st && st.dueOn && st.statementLeft > 0 && st.dueOn <= week && (st.dueOn >= now || st.state === "overdue")) {
      const amount = st.minimumLeft > 0 ? `minimum amount due ${formatMoney(st.minimumLeft, l.currency)}` : `total amount due ${formatMoney(st.statementLeft, l.currency)}`;
      out.push({ key: `c${l.id}`, icon: CreditCard, text: `${name}: ${amount} · ${relDay(st.dueOn, now)}`, href: href("loans"), urgent: st.state === "overdue" });
    }
  }
  return out;
}

/** Today's place in its month (0-100), for the now marker on the Money track. */
const monthShare = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return (100 * d) / new Date(y, m, 0).getDate(); };

export function HomeView() {
  const now = today();
  const settings = useSettings();
  const cur = settings.default_currency;
  const { data, error } = useLoad(async () => {
    const startOfToday = new Date(`${now}T00:00:00`).toISOString();
    const startOfTomorrow = new Date(`${addDays(now, 1)}T00:00:00`).toISOString();
    const [projects, tasks, doneToday, deadlines, papers, notes, meetings, habits, checkins, txs, budgets, todaysMeetings] = await Promise.all([
      list<Project>("projects", { order: [["updated_at", false]] }),
      list<Task>("tasks"),
      list<Task>("tasks", { eq: { status: "done" }, gte: ["completed_at", startOfToday] }),
      list<Deadline>("deadlines", { in: ["status", ["upcoming", "in_progress"]], order: [["due_date"]] }),
      list<Paper>("papers", { eq: { status: "reading" }, order: [["updated_at", false]], limit: 5 }),
      list<Note>("notes", { order: [["updated_at", false]], limit: 8 }),
      list<Meeting>("meetings", { gte: ["starts_at", new Date(Date.now() - 2 * 3600e3).toISOString()], order: [["starts_at"]], limit: 5 }),
      list<Habit>("habits"),
      list<HabitCheckin>("habit_checkins", { gte: ["day", addDays(now, -400)] }),
      list<Transaction>("transactions", { gte: ["occurred_on", startOfMonth(now)], eq: { kind: "expense" } }),
      list<MonthlyBudget>("monthly_budgets", { eq: { month: startOfMonth(now) } }),
      list<Meeting>("meetings", { gte: ["starts_at", startOfToday], lt: ["starts_at", startOfTomorrow], order: [["starts_at"]] }),
    ]);
    return { projects, tasks, doneToday, deadlines, papers, notes: notes.filter((n) => !n.archived_at).slice(0, 5), meetings: meetings.filter((m) => !m.archived_at), habits, checkins, txs, budgets, todaysMeetings: todaysMeetings.filter((m) => !m.archived_at) };
  }, []);
  const { loans, payments } = useLoans();

  const dateLabel = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const open = data?.tasks.filter(isOpen) ?? [];
  const dueToday = open.filter((t) => inView(t, "today", now));
  const overdue = open.filter((t) => inView(t, "overdue", now));
  const todays = sortTasks([...overdue, ...dueToday], "all");
  const doneToday = data?.doneToday.length ?? 0;
  const deadlines = data?.deadlines.filter((d) => isOpenDeadline(d) && d.due_date <= addDays(now, 30)) ?? [];
  const nextDeadline = data?.deadlines.find((d) => isOpenDeadline(d) && d.due_date >= now);
  const nextMeeting = data?.meetings.find((m) => m.starts_at >= new Date().toISOString());
  const active = data?.projects.filter((p) => p.status === "active").sort((a, b) => Number(b.pinned) - Number(a.pinned)).slice(0, 6) ?? [];

  const habitNow = (data?.habits ?? []).filter((h) => !h.archived_at).map((h) => ({ h, n: summarise(h, data!.checkins, now, settings.habit_pauses ?? []).now })).filter((x) => x.n && x.n.required > 0 && x.n.state !== "paused");
  const habitsDue = habitNow;
  const habitsDone = habitNow.filter((x) => x.n!.state === "done").length;

  const loanTotals = totalsByCurrency(loans, payments);
  // Foreign-currency spending counts too: the value saved with the transaction, else today's rate.
  const fx = useFx(cur, Object.keys(loanTotals).length > 1 || needsFx(data?.txs ?? [], cur));
  const spent = (data?.txs ?? []).filter((t) => !t.for_contact_id).reduce((s, t) => s + cents(inBase(t, cur, fx) ?? 0), 0);
  const budgeted = (data?.budgets ?? []).filter((b) => b.currency === cur).reduce((s, b) => s + cents(b.amount), 0);
  // Figures shown twice must agree (Home's KPI strip, the greeting and the cards read the same values).
  if (data) {
    console.assert(todays.length === overdue.length + dueToday.length, "Tasks today must be overdue + due today", todays.length);
    console.assert(habitsDone <= habitsDue.length, "Habits done cannot exceed habits due", habitsDone, habitsDue.length);
    console.assert(Number.isInteger(spent) && Number.isInteger(budgeted), "Money is summed in whole cents", spent, budgeted);
  }
  const overdueLoans = loans.filter((l) => loanStatus(l, payments, now) === "overdue").length;
  const loansNetAll = fx ? combine(Object.fromEntries(Object.entries(loanTotals).map(([c, t]) => [c, t.net])), fx) : null;

  const weekDeadlines = deadlines.filter((d) => d.due_date <= addDays(now, 7));
  const habitsLeft = habitNow.filter((x) => x.n!.state !== "done").map((x) => x.h.name);

  return (
    <section className={`hm-page${!data && !error ? " is-loading" : ""}`} aria-busy={!data && !error || undefined}>
      <div className="hm-top">
      <HomeAura />
      <header className="home-hero hm-hero">
        <h1>{greeting}, Arun</h1>
        <p className="hm-date">{dateLabel}</p>
        {data && (
          <p className="summary-line">
            <span><CheckSquare size={15} aria-hidden /> <strong>{dueToday.length}</strong> due today{overdue.length > 0 && <>, <strong className="neg">{overdue.length}</strong> overdue</>}</span>
            {nextDeadline && <span><CalendarClock size={15} aria-hidden /> <strong>{nextDeadline.title}</strong> {relDay(nextDeadline.due_date, now)}</span>}
            {nextMeeting && <span><Users size={15} aria-hidden /> <strong>{nextMeeting.title}</strong> {fmtDateTime(nextMeeting.starts_at).replace(/,? \d{4}/, "")}</span>}
          </p>
        )}
      </header>

      <div className="hm-quick" role="group" aria-label="Quick add">
        {QUICK_ACTIONS.map(({ kind, label }) => (
          <button key={kind} type="button" className={kind === "task" ? "primary" : "secondary"} onClick={() => openQuick(kind)}>
            {kind === "task" ? "Add task" : label}
          </button>
        ))}
      </div>

      <ErrorText error={error} />
      {data && <DayThread meetings={data.todaysMeetings} />}
      </div>

      {data && (
        <div className="card hm-stats">
          <Stat label="Tasks today" value={todays.length} link={href("tasks", { view: "today" })} warn={overdue.length > 0}
            caption={overdue.length ? `${overdue.length} overdue · ${doneToday} done` : doneToday ? `${doneToday} done so far` : "Nothing overdue"} />
          <Stat label="Deadlines this week" value={weekDeadlines.length} link={href("deadlines")}
            caption={nextDeadline ? `Next: ${nextDeadline.title}, ${relDay(nextDeadline.due_date, now)}` : "Nothing coming up"} />
          <Stat label="Habits today" value={habitsDone} of={`of ${habitsDue.length}`} link={href("habits")}
            caption={habitsDue.length === 0 ? "None due today" : habitsLeft.length ? `${habitsLeft.join(", ")} left` : "All done"} />
          {budgeted > 0 ? (
            <Stat label="Budget left" value={formatMoney((budgeted - spent) / 100, cur)} link={href("budget")} warn={spent > budgeted}
              caption={`${Math.round((100 * spent) / budgeted)}% of ${formatMoney(budgeted / 100, cur)} spent`} />
          ) : (
            <Stat label="Spent this month" value={formatMoney(spent / 100, cur)} link={href("budget")} caption="No budget set" />
          )}
        </div>
      )}

      {data && (
        <Attention
          items={[
            ...moneyAttention(loans, payments, now),
            ...(overdue.length ? [{ key: "tasks", icon: CheckSquare, text: `${overdue.length} overdue task${overdue.length > 1 ? "s" : ""}`, href: href("tasks", { view: "overdue" }), urgent: true }] : []),
            ...deadlines.filter((d) => d.due_date <= addDays(now, 3)).map((d) => ({ key: `d${d.id}`, icon: CalendarClock, text: `${d.title} · ${relDay(d.due_date, now)}`, href: href(`deadlines/${d.id}`), urgent: d.due_date <= now })),
            ...(habitsDue.length - habitsDone > 0 ? [{ key: "habits", icon: Repeat, text: `${habitsDue.length - habitsDone} habit${habitsDue.length - habitsDone > 1 ? "s" : ""} still open: ${habitsLeft.join(", ")}`, href: href("habits"), urgent: false }] : []),
            ...(budgeted > 0 && spent > budgeted ? [{ key: "budget", icon: Wallet, text: `Over budget by ${formatMoney((spent - budgeted) / 100, cur)}`, href: href("budget"), urgent: true }] : []),
          ]}
        />
      )}

      {data && (
        <div className="hm-grid">
          <Card title="Today" link={href("tasks", { view: "today" })}>
            <TaskList tasks={todays} projects={data.projects} empty="Nothing due today. Enjoy it." />
          </Card>

          <Card title="Upcoming deadlines" link={href("deadlines")}>
            <DeadlineRows deadlines={deadlines.slice(0, 5)} empty="Nothing in the next 30 days." />
          </Card>

          <Card title="Upcoming meetings" link={href("meetings")}>
            <MeetingRows meetings={data.meetings} empty="No meetings scheduled." />
          </Card>

          <Card title="Habits today" link={href("habits")}>
            <TodayHabits habits={data.habits} checkins={data.checkins} />
          </Card>

          <Card title="Active projects" link={href("projects")}>
            {active.length === 0 ? (
              <Empty icon={SECTIONS.projects.icon} action={<button className="small" onClick={() => openQuick("project")}>Create a project</button>}>No active projects.</Empty>
            ) : (
              <ul className="mini-list">
                {active.map((p) => {
                  const all = data.tasks.filter((t) => t.project_id === p.id && t.status !== "cancelled");
                  const done = all.filter((t) => t.status === "done").length;
                  const left = all.length - done;
                  return (
                    <li key={p.id}>
                      <a href={href(`projects/${p.id}`)}>{p.title}</a>
                      <span className="row small muted">
                        {left} open
                        <span className="bar" title={`${done} of ${all.length} tasks done`}><span style={{ width: `${all.length ? (100 * done) / all.length : 0}%` }} /></span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="Money" link={href("budget")} linkLabel="Budget">
            <div className="stat-line"><span>Spent this month</span><strong>{formatMoney(spent / 100, cur)}</strong></div>
            {budgeted > 0 && (
              <>
                <div className={`bar hm-plan ${spent > budgeted ? "over" : ""}`}><span style={{ width: `${Math.min(100, (100 * spent) / budgeted)}%` }} /><i className="hm-now-tick" style={{ left: `${monthShare(now)}%` }} title={`Today: day ${Number(now.slice(8, 10))} of the month`} aria-hidden /></div>
                <p className="small muted hm-bar-note">of {formatMoney(budgeted / 100, cur)} budgeted</p>
              </>
            )}
            {Object.entries(loanTotals).map(([c, t]) => (
              <div className="stat-line" key={c}><span>Loans net {c}</span><strong className={t.net >= 0 ? "pos" : "neg"}>{formatMoney(t.net, c)}</strong></div>
            ))}
            {loansNetAll !== null && <div className="stat-line"><span>Loans net, all ≈ {cur}</span><strong className={loansNetAll >= 0 ? "pos" : "neg"}>{formatMoney(loansNetAll, cur)}</strong></div>}
            {overdueLoans > 0 && <a className="small neg" href={href("loans")}>{overdueLoans} overdue loan{overdueLoans > 1 ? "s" : ""} →</a>}
          </Card>

          <Card title="Reading" link={href("papers", { status: "reading" })}>
            <PaperRows papers={data.papers} empty="No papers in progress." />
          </Card>

          <Card title="Recent notes" link={href("notes")}>
            <NoteRows notes={data.notes} empty="No notes yet." />
          </Card>

          <QuickTimers />
        </div>
      )}
    </section>
  );
}
