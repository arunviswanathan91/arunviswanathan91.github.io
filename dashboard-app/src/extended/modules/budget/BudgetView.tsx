import { useState } from "react";
import { notify } from "../../../lib/dialogs.tsx";
import { ask } from "../../../lib/dialogs.tsx";
import { Check, ChevronLeft, ChevronRight, Copy, Pencil, Plus, Settings2, Trash2, X } from "lucide-react";
import { insert, list, remove, rpc, trash, update, upsert, useLoad } from "../../lib/db.ts";
import { addMonths, fmtDate, startOfMonth, today } from "../../lib/dates.ts";
import { friendBalances, friendPaidPayments, friendSummary } from "./friends.ts";
import { MoneyOutCard } from "./MoneyOutCard.tsx";
import type { Person } from "./ForSelect.tsx";
import { setQuery, type Route } from "../../lib/route.ts";
import { useSettings } from "../../lib/settings.ts";
import type { BudgetCategory, MonthlyBudget, SavingsAccount, Transaction } from "../../lib/types.ts";
import { Modal } from "../../components/Modal.tsx";
import { Badge, ErrorText, PageHeader, Select } from "../../components/ui.tsx";
import { Fold } from "../../../components/ui/Fold";
import { formatMoney, type Loan, type Payment } from "../loans/balance.ts";
import { TransactionForm } from "./TransactionForm.tsx";
import { RecurringCard } from "./Recurring.tsx";
import { inBase, needsFx, useFx } from "../../lib/fx.ts";
import { AccountForm } from "./AccountForm.tsx";
import { accountLabel, balanceMap } from "./accounts.ts";
import { CategorySelect } from "./CategorySelect.tsx";

const cents = (n: number) => Math.round(Number(n) * 100);

/** The plan chart's shared scale runs from 0 to 140% of each category's plan, so the plan line sits at the same place on every row. */
const SCALE = 1.4;
const AX = (r: number) => (Math.min(Math.max(r, 0), SCALE) / SCALE) * 100;
/** Transactions shown before "Show more". */
const TX_PAGE = 12;
const andList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

// Post recurring items that are due (rent, salary, subscriptions) once a day per session, not on
// every reload; the scheduled sweep covers the rest. A no-op until the migration runs.
let postedOn = "";
async function postRecurringOnce() {
  const day = new Date().toDateString();
  if (postedOn === day) return;
  postedOn = day;
  await rpc<number>("post_recurring").catch(() => 0);
}

export function BudgetView({ route }: { route: Route }) {
  const month = route.query.get("month") ?? startOfMonth(today());
  const kindFilter = (route.query.get("kind") ?? "") as Transaction["kind"] | "";
  const catFilter = route.query.get("category") ?? "";
  const settings = useSettings();
  const forFilter = route.query.get("for") ?? "";
  const accountFilter = route.query.get("account") ?? "";
  const [accountModal, setAccountModal] = useState<SavingsAccount | "new" | null>(null);
  const [modal, setModal] = useState<Transaction | "new" | "categories" | { paidBack: string } | null>(null);
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  // Read first: budgets are plain figures until "Edit budgets" turns them into inputs.
  const [editPlan, setEditPlan] = useState(false);
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);

  const { data, error: loadError } = useLoad(async () => {
    await postRecurringOnce();
    const [categories, txs, budgets, friendTxs, people, accounts, balances, friendPaid, loans] = await Promise.all([
      list<BudgetCategory>("budget_categories", { order: [["kind"], ["name"]] }),
      list<Transaction>("transactions", { gte: ["occurred_on", month], lt: ["occurred_on", addMonths(month, 1)], order: [["occurred_on", false], ["created_at", false]] }),
      list<MonthlyBudget>("monthly_budgets", { eq: { month } }),
      list<Transaction>("transactions", { notNull: ["for_contact_id"], order: [["occurred_on"]] }),
      list<Person>("contacts", { order: [["name"]] }),
      list<SavingsAccount>("savings_accounts", { order: [["bank_name"], ["name"]] }),
      rpc<{ account_id: string; balance: number | string }[]>("account_balances").catch(() => []), // until the migration has run
      // Card bills a friend paid for you count as them paying you back (until friend-card-payments.sql has run: none).
      list<Payment>("loan_payments", { notNull: ["for_contact_id"], order: [["paid_on"]] }).catch(() => []),
      list<Loan>("loans"),
    ]);
    const num = (t: Transaction) => ({ ...t, amount: Number(t.amount), to_amount: t.to_amount == null ? null : Number(t.to_amount), base_amount: t.base_amount == null ? null : Number(t.base_amount) });
    return { categories, txs: txs.map(num), budgets, friendTxs: [...friendTxs.map(num), ...friendPaidPayments(friendPaid, loans)], people, accounts: accounts.map((a) => ({ ...a, opening_balance: Number(a.opening_balance) })), balances: balanceMap(balances) };
  }, [month]);

  const categories = data?.categories ?? [];
  const txs = data?.txs ?? [];
  const cur = settings.default_currency;

  // Totals per currency
  const totals = new Map<string, { income: number; expense: number }>();
  // Your own money: spends for a friend (and their paying back) are kept apart.
  const mine = txs.filter((t) => !t.for_contact_id);
  for (const t of mine) {
    if (t.kind === "transfer") continue;
    const x = totals.get(t.currency) ?? { income: 0, expense: 0 };
    x[t.kind] += cents(t.amount);
    totals.set(t.currency, x);
  }
  if (!totals.size) totals.set(cur, { income: 0, expense: 0 });
  const accounts = data?.accounts ?? [];
  // Foreign-currency entries are valued in the default currency: the amount saved with the entry, else today's rate.
  const fx = useFx(cur, needsFx(mine, cur) || accounts.some((a) => a.currency !== cur && !a.archived_at));
  const val = (t: Transaction) => cents(inBase(t, cur, fx) ?? 0);
  let combIncome = 0, combExpense = 0, unvalued = 0;
  for (const t of mine) {
    if (t.kind === "transfer") continue;
    const v = inBase(t, cur, fx);
    if (v === null) { unvalued++; continue; }
    if (t.kind === "income") combIncome += cents(v); else combExpense += cents(v);
  }
  const hasForeign = mine.some((t) => t.kind !== "transfer" && t.currency !== cur);

  // Budget vs actual for expense categories in the default currency (plus uncategorised spending)
  const expenseCats = categories.filter((c) => c.kind === "expense" && (!c.archived_at || mine.some((t) => t.category_id === c.id)));
  const rows = expenseCats.map((c) => {
    const budget = data?.budgets.find((b) => b.category_id === c.id && b.currency === cur);
    const actual = mine.filter((t) => t.kind === "expense" && t.category_id === c.id).reduce((s, t) => s + val(t), 0);
    return { c, budget, budgeted: budget ? cents(budget.amount) : 0, actual };
  });
  const uncategorised = mine.filter((t) => t.kind === "expense" && !t.category_id).reduce((s, t) => s + val(t), 0);
  // Budget vs actual only counts categories that have a budget this month.
  const totalBudget = rows.reduce((s, r) => s + r.budgeted, 0);
  const totalActual = rows.filter((r) => r.budgeted > 0).reduce((s, r) => s + r.actual, 0);

  const shown = txs.filter((t) => (!kindFilter || t.kind === kindFilter) && (!catFilter || t.category_id === catFilter) && (!forFilter || t.for_contact_id === forFilter) && (!accountFilter || t.account_id === accountFilter || t.to_account_id === accountFilter));
  const people = data?.people ?? [];
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const activeAccounts = accounts.filter((a) => !a.archived_at);
  const archivedAccounts = accounts.filter((a) => a.archived_at);
  const banks = [...new Set(accounts.map((a) => a.bank_name).filter(Boolean))];
  const personName = (id: string | null | undefined) => people.find((p) => p.id === id)?.name ?? "Friend";
  const owed = friendBalances(data?.friendTxs ?? []);
  const monthLabel = fmtDate(month, { month: "long", year: "numeric" });
  async function recategorise(t: Transaction, categoryId: string) {
    try {
      await update("transactions", t.id, { category_id: categoryId || null });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function copyNote(id: string) {
    const paidThisMonth = (data?.friendTxs ?? []).filter((t) => t.id.startsWith("payment:") && t.occurred_on >= month && t.occurred_on < addMonths(month, 1));
    const text = friendSummary(personName(id), monthLabel, [...txs, ...paidThisMonth].filter((t) => t.for_contact_id === id), categories, owed.get(id) ?? {});
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      notify(`Copy this note:\n\n${text}`);
    }
  }

  async function setBudget(categoryId: string, value: string, existing?: MonthlyBudget) {
    try {
      if (value === "" && existing) await remove("monthly_budgets", { id: existing.id });
      else if (value !== "") await upsert("monthly_budgets", { category_id: categoryId, month, currency: cur, amount: Number(value) }, "category_id,month,currency");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function copyLastMonth() {
    const prev = await list<MonthlyBudget>("monthly_budgets", { eq: { month: addMonths(month, -1) } });
    if (!prev.length) return setError("No budgets set last month.");
    await upsert("monthly_budgets", prev.map((b) => ({ category_id: b.category_id, month, currency: b.currency, amount: b.amount })), "category_id,month,currency");
  }

  // ── What the month says, in the default currency ──────────────────────────
  const money = (c: number) => formatMoney(c / 100, cur);
  const base = totals.get(cur) ?? { income: 0, expense: 0 };
  const net = base.income - base.expense;
  const expenseCount = mine.filter((t) => t.kind === "expense" && t.currency === cur).length;
  const incomeNames = [...new Set(mine.filter((t) => t.kind === "income" && t.currency === cur).map((t) => t.description))];
  const hasPlan = totalBudget > 0;
  const left = totalBudget - totalActual;
  const overRows = rows.filter((r) => r.budgeted > 0 && r.actual > r.budgeted);
  const overBy = overRows.reduce((s, r) => s + r.actual - r.budgeted, 0);
  const thisMonth = startOfMonth(today());
  const isCurrent = month === thisMonth;
  const monthName = fmtDate(month, { month: "long" });
  const daysLeft = Math.max(1, Math.round((new Date(`${addMonths(month, 1)}T12:00:00`).getTime() - new Date(`${today()}T12:00:00`).getTime()) / 86400000));
  const finding = !data ? "Income, expenses and transfers, with monthly budgets per category."
    : overRows.length ? `${andList(overRows.map((r) => r.c.name))} ${overRows.length > 1 ? "are" : "is"} ${money(overBy)} over plan${isCurrent ? `, with ${daysLeft} day${daysLeft === 1 ? "" : "s"} left in the month` : ` in ${monthLabel}`}.`
    : hasPlan ? (isCurrent ? `${money(left)} left of the ${money(totalBudget)} plan, with no category over.` : month < thisMonth ? `${monthLabel} closed ${money(left)} under plan, with no category over.` : `${money(totalBudget)} planned for ${monthLabel}.`)
    : txs.length ? `${money(base.expense)} spent in ${monthLabel}, with no budgets set.`
    : `Nothing recorded for ${monthLabel} yet.`;

  // Read view of the plan: rows with a budget or spending, the most used first; the rest collapse into one line.
  const planRows = rows
    .filter((r) => r.budgeted > 0 || r.actual > 0)
    .map((r) => ({ ...r, ratio: r.budgeted ? r.actual / r.budgeted : 0 }))
    .sort((a, b) => Number(b.budgeted > 0) - Number(a.budgeted > 0) || b.ratio - a.ratio || b.actual - a.actual || a.c.name.localeCompare(b.c.name));
  const idleRows = rows.filter((r) => !r.budgeted && !r.actual);

  // The transactions list: the filters above, then the search box, then the first page.
  const needle = search.trim().toLowerCase();
  const listed = needle ? shown.filter((t) => `${t.description} ${t.payment_method ?? ""} ${t.notes ?? ""}`.toLowerCase().includes(needle)) : shown;
  const visible = showAll ? listed : listed.slice(0, TX_PAGE);
  const filtered = !!(kindFilter || catFilter || forFilter || accountFilter || needle);
  function clearFilters() {
    for (const k of ["kind", "category", "for", "account"]) setQuery(k, undefined);
    setSearch("");
  }

  const balanceOf = (a: SavingsAccount) => data?.balances.get(a.id) ?? a.opening_balance;
  // Folded, the accounts read as their balances: the one account, or the total per currency.
  const perCurrency = new Map<string, number>();
  for (const a of activeAccounts) perCurrency.set(a.currency, (perCurrency.get(a.currency) ?? 0) + cents(balanceOf(a)));
  const accountsSummary = activeAccounts.length === 0 ? (archivedAccounts.length ? `None active · ${archivedAccounts.length} archived` : "None yet")
    : activeAccounts.length === 1 ? `${accountLabel(activeAccounts[0])} · ${formatMoney(balanceOf(activeAccounts[0]), activeAccounts[0].currency)}`
    : `${[...perCurrency].map(([c, v]) => formatMoney(v / 100, c)).join(" + ")} in all`;

  return (
    <section className={`bud${!data && !loadError ? " is-loading" : ""}`} aria-busy={!data && !loadError || undefined}>
      <PageHeader
        section="budget"
        title="Budget"
        subtitle={finding}
        actions={
          <>
            <div className="bud-month" role="group" aria-label="Month">
              <button className="icon" aria-label="Previous month" onClick={() => setQuery("month", addMonths(month, -1))}><ChevronLeft size={16} /></button>
              <span className="bud-month-label" aria-live="polite">{monthLabel}</span>
              <button className="icon" aria-label="Next month" onClick={() => setQuery("month", addMonths(month, 1))}><ChevronRight size={16} /></button>
            </div>
            {!isCurrent && <button className="small bud-now" onClick={() => setQuery("month", undefined)}>This month</button>}
            <button onClick={() => setModal("categories")}><Settings2 size={15} /> Categories</button>
            <button className="primary" onClick={() => setModal("new")}><Plus size={16} /> Transaction</button>
          </>
        }
      />
      <ErrorText error={loadError || error} />

      {/* ── The month at a glance ─────────────────────────────────────────── */}
      <section className="card bud-kpis" data-n={hasPlan ? 4 : 3} aria-label="Month summary">
        {hasPlan ? (
          <div className="bud-kpi lead">
            <span className="bud-kpi-label">Left to spend</span>
            <span className={`bud-kpi-value num ${left < 0 ? "neg" : ""}`}>{money(left)}</span>
            <div className={`bud-track ${totalActual > totalBudget ? "over" : ""}`} role="img" aria-label={`${money(totalActual)} spent in budgeted categories, of the ${money(totalBudget)} plan`}>
              <span style={{ width: `${Math.min(100, (100 * totalActual) / totalBudget)}%` }} />
            </div>
            {/* Only categories with a budget count here, so this can differ from Spent next to it. */}
            <div className="bud-track-ends num" title="Only categories with a budget this month count towards the plan">
              <span>{money(totalActual)} spent in budgeted categories</span><span>{money(totalBudget)} plan</span>
            </div>
          </div>
        ) : (
          <div className="bud-kpi lead">
            <span className="bud-kpi-label">Net</span>
            <span className={`bud-kpi-value num ${net < 0 ? "neg" : ""}`}>{money(net)}</span>
            <span className="bud-kpi-cap">No budgets for {monthName} yet. <button className="link" onClick={() => setEditPlan(true)}>Set budgets</button></span>
          </div>
        )}
        <div className="bud-kpi">
          <span className="bud-kpi-label">Spent</span>
          <span className="bud-kpi-value num">{money(base.expense)}</span>
          <span className="bud-kpi-cap">{expenseCount} expense{expenseCount === 1 ? "" : "s"}{hasForeign ? ` in ${cur}` : ""}</span>
        </div>
        <div className="bud-kpi">
          <span className="bud-kpi-label">Income</span>
          <span className="bud-kpi-value num">{money(base.income)}</span>
          <span className="bud-kpi-cap">
            {hasPlan ? <>Net <span className={`num ${net < 0 ? "neg" : ""}`}>{money(net)}</span></> : incomeNames.length === 0 ? "Nothing in yet" : incomeNames.length <= 2 ? incomeNames.join(", ") : `${incomeNames.length} entries`}
          </span>
        </div>
        {hasPlan && (
          <div className="bud-kpi">
            <span className="bud-kpi-label">Over plan</span>
            <span className={`bud-kpi-value num ${overBy ? "neg" : ""}`}>{overBy ? `−${money(overBy)}` : money(0)}</span>
            <span className="bud-kpi-cap">{overRows.length ? andList(overRows.map((r) => r.c.name)) : "No category over plan"}</span>
          </div>
        )}
      </section>

      <div className="bud-grid">
        {/* ── Budget vs actual per category ─────────────────────────────────── */}
        <section className="card bud-panel bud-plan" aria-labelledby="bud-plan-h">
          <header className="bud-head">
            <h2 id="bud-plan-h">By category</h2>
            <span className="bud-head-note">budget vs actual, {cur}</span>
            <span className="bud-head-actions">
              {editPlan && <button className="small" title="Copy last month's budgets" onClick={() => void copyLastMonth()}><Copy size={13} /> Copy last month</button>}
              {rows.length > 0 && (
                <button className={`small ${editPlan ? "bud-done" : ""}`} aria-pressed={editPlan} onClick={() => setEditPlan(!editPlan)}>
                  {editPlan ? <><Check size={13} /> Done</> : <><Pencil size={13} /> Edit budgets</>}
                </button>
              )}
            </span>
          </header>
          {rows.length === 0 ? (
            <p className="bud-quiet">Add expense categories to set budgets. <button className="link" onClick={() => setModal("categories")}>Open categories</button></p>
          ) : editPlan ? (
            <>
              <ul className="bud-edit">
                {rows.map(({ c, budget, budgeted, actual }) => (
                  <li key={c.id}>
                    <span className="bud-edit-name" title={c.name}>{c.name}</span>
                    <span className="bud-edit-spent num">
                      {money(actual)} spent{budgeted > 0 && (actual > budgeted ? <> · <span className="neg">{money(actual - budgeted)} over</span></> : ` · ${money(budgeted - actual)} left`)}
                    </span>
                    <input
                      key={`${c.id}-${budget?.amount ?? ""}-${month}`}
                      type="number"
                      min="0"
                      step="1"
                      inputMode="decimal"
                      className="budget-input"
                      aria-label={`Budget for ${c.name}`}
                      placeholder="No budget"
                      defaultValue={budget ? String(budget.amount) : ""}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                      onBlur={(e) => e.target.value !== (budget ? String(budget.amount) : "") && void setBudget(c.id, e.target.value, budget)}
                    />
                  </li>
                ))}
              </ul>
              <p className="bud-foot">Each budget saves when you leave its field. Leave it empty for no budget this month.</p>
            </>
          ) : (
            <>
              {!hasPlan && (
                <p className="bud-quiet">
                  No budgets for {monthName} yet. <button className="link" onClick={() => void copyLastMonth()}>Copy last month</button> or <button className="link" onClick={() => setEditPlan(true)}>set them</button>.
                </p>
              )}
              {planRows.length > 0 && (
                <div className="bud-prows" role="group" aria-label="Spent against plan by category">
                  {hasPlan && (
                    <div className="bud-axis" aria-hidden>
                      <span className="bud-axis-scale num"><span className="a0">0%</span><span className="a50">50%</span><span className="a100">100% of plan</span></span>
                    </div>
                  )}
                  {planRows.map((r) => {
                    const over = r.budgeted > 0 && r.actual > r.budgeted;
                    const pressed = catFilter === r.c.id;
                    return (
                      <button
                        key={r.c.id}
                        type="button"
                        className={`bud-prow ${over ? "over" : ""}`}
                        aria-pressed={pressed}
                        aria-label={`${r.c.name}: ${money(r.actual)} spent${r.budgeted ? ` of ${money(r.budgeted)}` : ", no budget"}${over ? `, ${money(r.actual - r.budgeted)} over plan` : r.budgeted ? `, ${money(r.budgeted - r.actual)} left` : ""}. ${pressed ? "Show all transactions" : "Show its transactions"}`}
                        onClick={() => setQuery("category", pressed ? undefined : r.c.id)}
                      >
                        <span className="bud-nm" title={r.c.name}>{r.c.name}</span>
                        <span className="bud-area" aria-hidden>
                          {r.budgeted > 0 ? (
                            <>
                              <span className="bud-trk" />
                              <span className="bud-gl half" />
                              <span className="bud-gl plan" />
                              <span className="bud-fill" style={{ width: `${AX(Math.min(r.ratio, 1))}%` }} />
                              {over && <span className="bud-ovr" style={{ width: `${AX(r.ratio) - AX(1)}%` }} />}
                              {over && <span className="bud-olab">{money(r.actual - r.budgeted)} over</span>}
                            </>
                          ) : <span className="bud-noplan">No budget</span>}
                        </span>
                        <span className="bud-fig num">
                          {money(r.actual)}{r.budgeted > 0 && <span className="of"> of {money(r.budgeted)}</span>}
                          {over && <span className="bud-fig-over">{money(r.actual - r.budgeted)} over</span>}
                          {r.budgeted > 0 && !over && <span className="bud-fig-left">{money(r.budgeted - r.actual)} left</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {hasPlan && idleRows.length > 0 && (
                <p className="bud-quiet">No budget or spending yet: {idleRows.map((r) => r.c.name).join(", ")}. <button className="link" onClick={() => setEditPlan(true)}>Set budgets</button></p>
              )}
            </>
          )}
          {uncategorised > 0 && <p className="bud-foot">Uncategorised spending: <span className="num">{money(uncategorised)}</span></p>}
          {hasForeign && <p className="bud-foot">Spending in other currencies is included at its {cur} value.</p>}
        </section>

        {/* ── Transactions ──────────────────────────────────────────────────── */}
        <section className="card bud-panel bud-tx" aria-labelledby="bud-tx-h">
          <header className="bud-head">
            <h2 id="bud-tx-h">Transactions</h2>
            <span className="bud-head-note num">{filtered ? `${listed.length} of ${txs.length}` : `${txs.length} transaction${txs.length === 1 ? "" : "s"}`}</span>
            {filtered && <button className="link bud-clear" onClick={clearFilters}>Clear filters</button>}
          </header>
          <div className="bud-toolbar">
            <Select label="Type" allLabel="All types" value={kindFilter} options={[["expense", "Expenses"], ["income", "Income"], ["transfer", "Transfers"]]} onChange={(v) => setQuery("kind", v)} />
            {accounts.length > 0 && <Select label="Account" allLabel="All accounts" value={accountFilter} options={accounts.map((a) => [a.id, accountLabel(a)] as [string, string])} onChange={(v) => setQuery("account", v)} />}
            <Select label="Category" allLabel="All categories" value={catFilter} options={categories.map((c) => [c.id, c.name] as [string, string])} onChange={(v) => setQuery("category", v)} />
            <input className="bud-search" type="search" placeholder="Search description" aria-label="Search transactions" value={search} onChange={(e) => { setSearch(e.target.value); setShowAll(false); }} />
            {forFilter && <button className="small bud-chip" aria-label={`Stop showing only ${personName(forFilter)}’s spends`} onClick={() => setQuery("for", undefined)}>For {personName(forFilter)} <X size={12} /></button>}
          </div>
          {listed.length === 0 ? (
            filtered
              ? <p className="bud-quiet">No transactions match{needle ? ` “${search.trim()}”` : " these filters"} in {monthLabel}. <button className="link" onClick={clearFilters}>Clear filters</button></p>
              : <p className="bud-quiet">No transactions in {monthLabel}. <button className="link" onClick={() => setModal("new")}>Add one</button></p>
          ) : (
            <div className="bud-table">
              <table className="bud-txt">
                <thead><tr><th className="c-date">Date</th><th className="c-desc">Description</th><th className="c-cat">Category</th><th className="c-acct">Account</th><th className="c-amt num">Amount</th></tr></thead>
                <tbody>
                  {visible.map((t) => {
                    const from = t.account_id ? accountById.get(t.account_id) : undefined;
                    const to = t.kind === "transfer" && t.to_account_id ? accountById.get(t.to_account_id) : undefined;
                    const est = t.kind !== "transfer" && t.currency !== cur ? inBase(t, cur, fx) : null;
                    return (
                      <tr key={t.id} className={`clickable k-${t.kind}`} onClick={() => setModal(t)}>
                        <td className="c-date num">{fmtDate(t.occurred_on, { day: "2-digit", month: "short" })}</td>
                        <td className="c-desc">
                          <button type="button" className="bud-desc" onClick={(e) => { e.stopPropagation(); setModal(t); }}>{t.description}</button>
                          {t.for_contact_id && <> <Badge tone="accent">{t.kind === "income" ? "from" : "for"} {personName(t.for_contact_id)}</Badge></>}
                        </td>
                        <td className="c-cat" onClick={(e) => e.stopPropagation()}>
                          {t.kind === "transfer" ? <span className="bud-pill">Transfer</span> : (
                            <CategorySelect className="inline-select bud-pill-select" label={`Category for ${t.description}`} value={t.category_id} categories={categories} kind={t.kind === "income" ? "income" : "expense"} onChange={(id) => void recategorise(t, id ?? "")} />
                          )}
                        </td>
                        <td className="c-acct">
                          {from && <span>{accountLabel(from)}</span>}
                          {to && <span>→ {accountLabel(to)}</span>}
                          {t.payment_method && <span className="bud-method">{t.payment_method}</span>}
                        </td>
                        <td className={`c-amt num ${t.kind === "transfer" ? "muted" : ""}`}>
                          {t.kind === "income" ? "+" : t.kind === "expense" ? "−" : ""}{formatMoney(t.amount, t.currency)}
                          {t.kind === "transfer" && t.to_amount != null && to && <small>→ {formatMoney(t.to_amount, to.currency)}</small>}
                          {est != null && <small>≈ {formatMoney(est, cur)}</small>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {listed.length > TX_PAGE && (
            <div className="bud-more"><button className="small" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `Show ${listed.length - TX_PAGE} more`}</button></div>
          )}
        </section>

        {/* ── Recurring, accounts, money out, friends, other currencies ─────── */}
        <aside className="card bud-side" aria-label="Recurring payments, accounts and more">
          <RecurringCard categories={categories} currency={cur} />

          <Fold
            key={activeAccounts.length > 0 ? "accounts" : "none"}
            className="bud-fold"
            title="Savings accounts"
            count={activeAccounts.length || undefined}
            summary={accountsSummary}
            defaultOpen={activeAccounts.length > 0 || !!accountFilter}
            actions={<button className="small" aria-label="Add a savings account" onClick={() => setAccountModal("new")}><Plus size={13} /> Account</button>}
          >
            {activeAccounts.length === 0 ? (
              <p className="bud-quiet">Add a savings account (bank and name) to record income and spending against it and see its balance.</p>
            ) : (
              <ul className="bud-accounts">
                {activeAccounts.map((a) => {
                  const balance = balanceOf(a);
                  const est = a.currency !== cur && fx ? inBase({ amount: balance, currency: a.currency }, cur, fx) : null;
                  const on = accountFilter === a.id;
                  return (
                    <li key={a.id} className={on ? "on" : ""}>
                      <button className="bud-acc" aria-pressed={on} title="Show only this account’s transactions" onClick={() => setQuery("account", on ? undefined : a.id)}>
                        <span className="bud-acc-name">{a.bank_name && <small>{a.bank_name}</small>}<span>{a.name}</span></span>
                        <span className={`bud-acc-bal num ${balance < 0 ? "neg" : ""}`}>{formatMoney(balance, a.currency)}{est !== null && <small> ≈ {formatMoney(est, cur)}</small>}</span>
                      </button>
                      <button className="icon" aria-label={`Edit ${a.name}`} onClick={() => setAccountModal(a)}><Pencil size={14} /></button>
                    </li>
                  );
                })}
              </ul>
            )}
            {archivedAccounts.length > 0 && (
              <details className="bud-archived"><summary>Archived ({archivedAccounts.length})</summary>
                {archivedAccounts.map((a) => <div key={a.id}><button className="link small" onClick={() => setAccountModal(a)}>{accountLabel(a)}</button></div>)}
              </details>
            )}
            {activeAccounts.length > 0 && <p className="bud-note">The balance is the opening balance plus the income, spending and transfers recorded against the account. Pick one to see only its transactions.</p>}
          </Fold>

          <MoneyOutCard month={month} nextMonth={addMonths(month, 1)} currency={cur} txs={txs} />

          {owed.size > 0 && (
            <Fold
              className="bud-fold"
              title="Spent for friends"
              count={owed.size}
              persist="budget.friends"
              summary={[...owed].map(([id, per]) => {
                const due = Object.entries(per).filter(([, v]) => Math.abs(v) >= 0.01);
                return `${personName(id)} ${due.length ? `owes ${due.map(([c, v]) => formatMoney(v, c)).join(" + ")}` : "settled"}`;
              }).join(" · ")}
            >
              {[...owed].map(([id, per]) => {
                const spentThisMonth = txs.filter((t) => t.for_contact_id === id && t.kind === "expense").reduce((s, t) => s + cents(t.amount), 0);
                const due = Object.entries(per).filter(([, v]) => Math.abs(v) >= 0.01);
                return (
                  <div key={id} className="bud-friend">
                    <div className="bud-line">
                      <span><strong>{personName(id)}</strong>{spentThisMonth > 0 && <span className="muted"> · {money(spentThisMonth)} this month</span>}</span>
                      <strong className={`num ${due.length ? "" : "muted"}`}>{due.length ? `owes ${due.map(([c, v]) => formatMoney(v, c)).join(" + ")}` : "settled"}</strong>
                    </div>
                    <div className="bud-friend-actions">
                      <button className="small" aria-pressed={forFilter === id} onClick={() => setQuery("for", forFilter === id ? undefined : id)}>{forFilter === id ? "Show everyone" : "Show spends"}</button>
                      <button className="small" onClick={() => void copyNote(id)}>{copied === id ? "Copied ✓" : "Copy note to send"}</button>
                      <button className="small" onClick={() => setModal({ paidBack: id })}>{personName(id)} paid back</button>
                    </div>
                  </div>
                );
              })}
              <p className="bud-note">Spends marked “for” someone stay on the card but out of your own budget.</p>
            </Fold>
          )}

          {hasForeign && (
            <Fold
              className="bud-fold"
              title={`All currencies in ${cur}`}
              persist="budget.currencies"
              summary={`${formatMoney(combIncome / 100, cur)} in · ${formatMoney(combExpense / 100, cur)} spent`}
            >
              <div className="bud-line"><span>Income</span><strong className="num">{formatMoney(combIncome / 100, cur)}</strong></div>
              <div className="bud-line"><span>Spent</span><strong className="num">{formatMoney(combExpense / 100, cur)}</strong></div>
              <ul className="bud-currencies">
                {[...totals].map(([c, t]) => (
                  <li key={c}>
                    <span className="bud-cur">{c}</span>
                    <span className="num">in {formatMoney(t.income / 100, c)}</span>
                    <span className="num">out {formatMoney(t.expense / 100, c)}</span>
                    <span className={`num ${t.income - t.expense < 0 ? "neg" : ""}`}>net {formatMoney((t.income - t.expense) / 100, c)}</span>
                  </li>
                ))}
              </ul>
              <p className="bud-note">
                Foreign-currency entries count at the {cur} amount saved with them (the exchange rate of their date, or what you entered).
                {fx ? ` Entries without one use the rate of ${fmtDate(fx.date)}.` : ""}{unvalued > 0 ? ` ${unvalued} entr${unvalued === 1 ? "y has" : "ies have"} no rate yet and ${unvalued === 1 ? "is" : "are"} left out.` : ""}
              </p>
            </Fold>
          )}
        </aside>
      </div>

      {modal && typeof modal === "object" && "paidBack" in modal && (
        <Modal title={`${personName(modal.paidBack)} paid you back`} onClose={() => setModal(null)}>
          <TransactionForm categories={categories} currency={cur} presetKind="income" presetFor={modal.paidBack} presetDescription={`Paid back by ${personName(modal.paidBack)}`} onDone={() => setModal(null)} />
        </Modal>
      )}
      {(modal === "new" || (modal && typeof modal === "object" && !("paidBack" in modal))) && (
        <Modal title={modal === "new" ? "New transaction" : "Edit transaction"} onClose={() => setModal(null)}>
          <TransactionForm tx={modal === "new" ? undefined : (modal as Transaction)} categories={categories} currency={cur} presetAccountId={modal === "new" ? accountFilter || undefined : undefined} onDone={() => setModal(null)} />
        </Modal>
      )}
      {accountModal && (
        <Modal title={accountModal === "new" ? "New savings account" : "Edit savings account"} onClose={() => setAccountModal(null)}>
          <AccountForm account={accountModal === "new" ? undefined : accountModal} currency={cur} banks={banks} onDone={() => setAccountModal(null)} />
        </Modal>
      )}
      {modal === "categories" && (
        <Modal title="Categories" onClose={() => setModal(null)}>
          <CategoryManager categories={categories} />
        </Modal>
      )}
    </section>
  );
}

function CategoryManager({ categories }: { categories: BudgetCategory[] }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<BudgetCategory["kind"]>("expense");
  const [error, setError] = useState("");
  const run = (p: Promise<unknown>) => p.catch((e: Error) => setError(e.message.includes("duplicate") ? "That category already exists" : e.message));

  return (
    <div className="form bud-categories">
      {(["expense", "income"] as const).map((k) => (
        <div key={k}>
          <h3>{k === "expense" ? "Expense categories" : "Income categories"}</h3>
          <ul className="category-list">
            {categories.filter((c) => c.kind === k).map((c) => (
              <li key={c.id} className={c.archived_at ? "closed" : ""}>
                <input className="inline-edit" aria-label="Category name" defaultValue={c.name} onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && void run(update("budget_categories", c.id, { name: e.target.value.trim() }))} />
                <button className="small" onClick={() => void run(update("budget_categories", c.id, { archived_at: c.archived_at ? null : new Date().toISOString() }))}>{c.archived_at ? "Restore" : "Archive"}</button>
                <button
                  className="icon danger"
                  aria-label={`Delete ${c.name}`}
                  onClick={async () => { if (await ask(`Move “${c.name}” to Trash? Only possible if no transactions use it — archive it otherwise. You can restore it from Trash.`)) void run(trash("budget_categories", c.id)); }}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <form className="category-create" onSubmit={e=>{e.preventDefault();if(name.trim())void run(insert("budget_categories",{name:name.trim(),kind}).then(()=>setName("")))}}>
        <label>Category name<input required placeholder="e.g. Groceries or Card repayments" aria-label="New category" value={name} onChange={e=>setName(e.target.value)} /></label>
        <label>Category type<select value={kind} onChange={e=>setKind(e.target.value as BudgetCategory["kind"])}><option value="expense">Expense</option><option value="income">Income</option></select></label>
        <button type="submit" disabled={!name.trim()}><Plus size={15}/> Add category</button>
      </form>
      <ErrorText error={error} />
    </div>
  );
}
