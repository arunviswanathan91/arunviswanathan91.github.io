import { areaOf, isCurrent, type Current } from "../lib/areas";

/** The pages of the current area as tabs along the top, as in the redesign demo:
 *  Budget · Loans & cards · Net worth, and so on. Hidden for pages that stand alone. */
export function AreaTabs({ current }: { current: Current }) {
  const area = areaOf(current);
  if (!area || area.items.length < 2) return null;
  return (
    <nav className="area-tabs" aria-label={area.label}>
      {area.items.map((item) => {
        const on = isCurrent(item, current);
        return <a key={item.id} href={item.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>{item.label}</a>;
      })}
    </nav>
  );
}
