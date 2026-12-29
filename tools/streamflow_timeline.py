"""Write the timeline page from streamflow/data/timeline.json. The plots are drawn by timeline.js from the same file.

Run from the repository root:  python tools/streamflow_timeline.py && python tools/streamflow_shell.py
"""
import json
import pathlib
import re
from html import escape as e

ROOT = pathlib.Path(__file__).resolve().parent.parent / "streamflow"
WORD = {"release": "Released", "code": "Code only", "never": "Never released"}

if __name__ == "__main__":
    D = json.loads((ROOT / "data" / "timeline.json").read_text("utf8"))
    V, gen = D["versions"], {g["id"]: g for g in D["generations"]}
    byid = {v["id"]: v for v in V}
    assert len(byid) == len(V) and all(v["gen"] in gen and v["github"] in WORD for v in V)
    assert all(x[1] in byid for x in D["abilities"] + D["work"]) and all(d["near"] in byid for d in D["designs"])
    size = lambda v: f'{sum(v["lang"].values()):,}' if v["lang"] else "not recorded"
    rows = ""
    for g in D["generations"]:
        rows += f'<tr class="is-group"><th colspan="5" scope="colgroup">{e(g["name"])}, {e(g["when"])}</th></tr>'
        for v in V:
            if v["gen"] == g["id"]:
                rows += (f'<tr><th scope="row">{e(v["name"])}</th><td>{WORD[v["github"]]}</td><td class="num">{size(v)}</td>'
                         f'<td class="num">{v["tests"] or "none":,}</td><td>{e("; ".join(v["new"]))}</td></tr>' if v["tests"] else
                         f'<tr><th scope="row">{e(v["name"])}</th><td>{WORD[v["github"]]}</td><td class="num">{size(v)}</td><td class="num">none</td><td>{e("; ".join(v["new"]))}</td></tr>')
    gens = "".join(f'<dt>{e(g["name"])}<span class="muted"> {e(g["when"])}</span></dt><dd>{e(g["line"])}</dd>' for g in D["generations"])
    designs = "".join(f'<tr><th scope="row">{e(d["name"])}</th><td>{e(d["fate"].capitalize())}</td><td>{e(d["say"])}</td></tr>' for d in D["designs"])
    work = "".join(f'<tr><th scope="row"><a href="{e(w[3])}">{e(w[0])}</a></th><td>Before {e(byid[w[1]]["name"])}</td><td>{e(w[2])}</td></tr>' for w in D["work"])
    able = "".join(f'<tr><th scope="row">{e(a[0])}</th><td>{e(byid[a[1]]["name"])}</td></tr>' for a in D["abilities"])
    nxt = "".join(f'<div class="nextline"><h3>{e(t)}</h3><dl>' + "".join(f"<dt>{e(a)}</dt><dd>{e(b)}</dd>" for a, b in L) + "</dl></div>" for t, L in D["next"])
    last, never = V[-1], sum(v["github"] == "never" for v in V)
    main = f'''<main id="main" class="tl">

<section class="panel ref-head" aria-labelledby="page-title">
  <div class="wrap">
    <h1 id="page-title" class="h1 ref-head__title">Timeline</h1>
    <p class="ref-head__lead">StreamFLOW from its first version in R to the one you download today, including the versions that were never released, and what comes next.</p>
    <ul class="meta-row"><li><a href="#line">The lineage</a></li><li><a href="#abilities">What each version could do</a></li><li><a href="#size">Languages and tests</a></li><li><a href="#beside">Work beside the versions</a></li><li><a href="#next">What is next</a></li></ul>
  </div>
</section>

<div class="wrap tl__body ref-body">
<section id="line" aria-labelledby="h-line"><h2 id="h-line">Four generations, {len(V)} versions</h2>
<p>Each cell is a version, and each row a generation that was written again in another language. A larger cell holds more code. Choose a cell to read about it.</p>
<figure class="chart lineage" data-tl="lineage">
  <ul class="tl-key" aria-label="Key"><li><i class="k k--release"></i>Released on GitHub</li><li><i class="k k--code"></i>Code on GitHub, no release</li><li><i class="k k--never"></i>Never released</li><li><i class="k k--next"></i>Next</li><li><i class="k k--design"></i>Design study, never on GitHub</li></ul>
  <div class="plot"></div>
  <div class="tl-card" aria-live="polite"></div>
  <details><summary>All versions as a table</summary><div class="table-wrap" tabindex="0" role="region" aria-label="All versions"><table class="data"><thead><tr><th scope="col">Version</th><th scope="col">On GitHub</th><th scope="col" class="num">Lines of code</th><th scope="col" class="num">Tests</th><th scope="col">New in it</th></tr></thead><tbody>{rows}</tbody></table></div></details>
</figure>
<dl class="facts">{gens}</dl></section>

<section id="abilities" aria-labelledby="h-abilities"><h2 id="h-abilities">What each version could do</h2>
<p>A line starts at the version that first had the ability and runs through every version that inherited it.</p>
<figure class="chart" data-tl="abilities"><div class="plot"></div>
<details><summary>As a table</summary><div class="table-wrap" tabindex="0" role="region" aria-label="First version with each ability"><table class="data"><thead><tr><th scope="col">Ability</th><th scope="col">First in</th></tr></thead><tbody>{able}</tbody></table></div></details></figure></section>

<section id="size" aria-labelledby="h-size"><h2 id="h-size">Languages and tests</h2>
<p>From {sum(V[0]["lang"].values()):,} lines in two languages to {sum(last["lang"].values()):,} in one. Tests came with the first Java version and have grown with every version since.</p>
<div class="tl-two">
<figure class="chart" data-tl="languages"><figcaption class="chart__title">Share of the code in each language</figcaption><p class="chart__sub">A full bar means the whole program. The size of the first Java version was not recorded.</p><div class="plot"></div></figure>
<figure class="chart" data-tl="tests"><figcaption class="chart__title">Automatic tests in each version</figcaption><p class="chart__sub">Tests written in the code, counted at each version.</p><div class="plot"></div></figure>
</div></section>

<section id="beside" aria-labelledby="h-beside"><h2 id="h-beside">Work beside the versions</h2>
<p>Much of the work never shows as a version. These tests were run between them, and their results decided what went in.</p>
<div class="table-wrap" tabindex="0" role="region" aria-label="Tests between the versions"><table class="data"><thead><tr><th scope="col">Test or collection</th><th scope="col">When</th><th scope="col">What for</th></tr></thead><tbody>{work}</tbody></table></div>
<h3>Windows that were drawn first</h3>
<p>New screens start as a working drawing in the browser. {sum(d["fate"] == "built" for d in D["designs"])} of these {len(D["designs"])} were built.</p>
<div class="table-wrap" tabindex="0" role="region" aria-label="Design studies"><table class="data"><thead><tr><th scope="col">Study</th><th scope="col">Outcome</th><th scope="col">What it was</th></tr></thead><tbody>{designs}</tbody></table></div></section>

<section id="next" aria-labelledby="h-next"><h2 id="h-next">What is next</h2>
<p>The first list is built and <a href="../features/#next">being tested</a>. The others are planned, and which comes first depends on what people ask for: <a href="https://github.com/arunviswanathan91/StreamFlow/issues">tell us on GitHub</a>.</p>
<div class="nextgrid">{nxt}</div></section>
</div>
</main>'''
    s = (ROOT / "datasets" / "index.html").read_text("utf8")
    s = re.sub(r'<main id="main".*?</main>', lambda _: main, s, count=1, flags=re.S)
    head, body = s.split("</head>", 1)
    say = "Every version of StreamFLOW from the first one in R to Rust, released or not, what each brought, and what is planned next."
    head = re.sub(r"<title>.*?</title>", "<title>Timeline | StreamFLOW</title>", head)
    head = re.sub(r'(property="og:title" content=")[^"]*', r"\g<1>Timeline | StreamFLOW", head)
    head = re.sub(r'((?:name="description"|property="og:description") content=")[^"]*', lambda m: m[1] + say, head)
    head = head.replace("/streamflow/datasets/", "/streamflow/timeline/")
    if "timeline.js" not in head:
        head += '<script src="../timeline.js" defer></script>\n'
    out = ROOT / "timeline" / "index.html"
    out.parent.mkdir(exist_ok=True)
    out.write_bytes((head + "</head>" + body).replace("\r\n", "\n").encode("utf8"))
    print(len(V), "versions written,", never, "never released")
