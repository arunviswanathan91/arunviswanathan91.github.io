// The one loading frame for every stage after the boot screen: the rail with the product's mark,
// the breadcrumb, the page's title as its one h1 (the greeting on Home), and flat grey bars at the
// size of the blocks to come. Values arrive later; the structure is there from the first paint.

const greeting = () => { const h = new Date().getHours(); return `${h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"}, Arun`; };

/** The page the URL points at, read before the app's router has started. */
export function pageFromHash(): { title: string; home: boolean } {
  const path = location.hash.replace(/^#\/?/, "").replace(/\?.*$/, "").split("/").filter(Boolean);
  const key = path[0] === "tools" ? path[1] : path[0];
  if (!key || key === "home") return { title: "Home", home: true };
  const words = key.replace(/[-_]/g, " ");
  return { title: words.charAt(0).toUpperCase() + words.slice(1), home: false };
}

export function LoadingFrame({ title, home }: { title?: string; home?: boolean }) {
  const page = title === undefined ? pageFromHash() : { title, home: !!home };
  const heading = page.home ? greeting() : page.title;
  return (
    <div className="shell loading-shell">
      <aside className="loading-rail" aria-hidden="true"><span className="avatar">AV</span></aside>
      <main aria-busy="true">
        <header className="topbar"><div className="crumb">Workspace / <strong>{page.title}</strong></div></header>
        <div className="page">
          <section className={"loading-frame" + (page.home ? " is-home" : "")}>
            <h1>{heading}</h1>
            <p className="loading-line"><span className="skeleton-bar" style={{ width: "18ch" }} /></p>
            <div className="loading-kpis">{Array.from({ length: 4 }).map((_, i) => <div key={i}><span className="skeleton-bar" style={{ width: "60%" }} /><span className="skeleton-bar tall" style={{ width: "40%" }} /></div>)}</div>
            <div className="loading-cards">{Array.from({ length: 3 }).map((_, i) => <div key={i}><span className="skeleton-bar" style={{ width: "30%" }} />{Array.from({ length: 3 }).map((_, j) => <span key={j} className="skeleton-bar" style={{ width: `${88 - j * 14}%` }} />)}</div>)}</div>
          </section>
        </div>
      </main>
    </div>
  );
}
