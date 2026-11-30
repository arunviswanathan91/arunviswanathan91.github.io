import { useState } from "react";
import { fmtDate } from "../../lib/dates.ts";
import type { Transaction } from "../../lib/types.ts";
import { Fold } from "../../../components/ui/Fold";
import { formatMoney } from "../loans/balance.ts";
import { useLoans } from "../loans/useLoans.ts";
import { moneyOut } from "./moneyOut.ts";

/** Where the month's money actually went: direct spending, card bills and loan EMIs, each opening to its payments.
 *  Read first: the folded line shows the month's total out; the breakdown opens below. */
export function MoneyOutCard({ month, nextMonth, currency, txs }: { month: string; nextMonth: string; currency: string; txs: Transaction[] }) {
  const { loans, payments, contacts } = useLoans();
  const [open, setOpen] = useState<string | null>(null);
  const out = moneyOut(month, nextMonth, currency, txs, loans, payments, contacts);
  const money = (n: number) => formatMoney(n, currency);
  return (
    <Fold className="bud-fold money-out" title="Money out this month" persist="budget.money-out" summary={out.groups.length ? <span className="num">{money(out.total)}</span> : "Nothing yet"}>
      {out.groups.length === 0 ? <p className="bud-quiet">Nothing paid out yet this month.</p> : (
        <ul className="money-out-groups">
          {out.groups.map((g) => (
            <li key={g.key}>
              <button className="money-out-row" aria-expanded={open === g.key} onClick={() => setOpen(open === g.key ? null : g.key)}>
                <span>{g.title}<span className="muted"> · {g.items.length}</span></span>
                <strong className="num">{money(g.total)}</strong>
              </button>
              {open === g.key && (
                <ul className="money-out-items">
                  {g.items.map((it, i) => (
                    <li key={i}><span className="muted">{fmtDate(it.date)}</span><span className="clamp">{it.label}</span><span className="num">{money(it.amount)}</span></li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="bud-line total"><span>Total out</span><strong className="num">{money(out.total)}</strong></div>
      {out.onCards !== 0 && <p className="bud-note">Also {money(out.onCards)} bought on cards this month: it leaves your account when you pay those card bills, so it is not counted twice.</p>}
      <p className="bud-note">Card bills and EMIs are paid in Loans &amp; cards. The category totals only count what you spent, not these payments.</p>
    </Fold>
  );
}
