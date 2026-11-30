import { useLayoutEffect, useRef } from "react";
import { areaOf, isCurrent, type Current } from "../lib/areas";

/** The pages of the current area as tabs along the top, as in the redesign demo:
 *  Budget · Loans & cards · Net worth, and so on. Hidden for pages that stand alone.
 *  On a narrow screen the row scrolls sideways on its own (never the page), the open tab is
 *  brought into view, and a soft fade marks the side where more tabs are hidden. */
export function AreaTabs({ current }: { current: Current }) {
  const area = areaOf(current);
  const nav = useRef<HTMLElement>(null);
  const key = `${current.tool ?? ""}|${current.view ?? ""}`;

  useLayoutEffect(() => {
    const el = nav.current; if (!el) return;
    const on = el.querySelector<HTMLElement>('[aria-current="page"]');
    if (on && el.scrollWidth > el.clientWidth) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
    const edges = () => {
      el.dataset.moreLeft = el.scrollLeft > 2 ? "1" : "";
      el.dataset.moreRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2 ? "1" : "";
    };
    edges();
    el.addEventListener("scroll", edges, { passive: true });
    window.addEventListener("resize", edges);
    return () => { el.removeEventListener("scroll", edges); window.removeEventListener("resize", edges); };
  }, [key, area?.id]);

  if (!area || area.items.length < 2) return null;
  return (
    <nav ref={nav} className="area-tabs" aria-label={area.label}>
      {area.items.map((item) => {
        const on = isCurrent(item, current);
        return <a key={item.id} href={item.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>{item.label}</a>;
      })}
    </nav>
  );
}
