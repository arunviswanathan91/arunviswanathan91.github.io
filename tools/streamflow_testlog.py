"""Write the test log page from streamflow/data/testlog.json (newest entry first).

Every test on FCS or imaging files gets one entry, whatever its result. Public data only.
Run from the repository root:  python tools/streamflow_testlog.py && python tools/streamflow_shell.py
"""
import datetime
import json
import pathlib
import re
from html import escape as e

ROOT = pathlib.Path(__file__).resolve().parent.parent / "streamflow"
NEEDED = ["id", "date", "version", "title", "kind", "question", "data", "against", "how", "unit", "files", "result", "outside"]


def day(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.day} {d:%b %Y}"


def together(name):
    """"FCS 3.0" and "24 files" each stay on one line of a narrow table."""
    return re.sub(r"FCS (?=\d)|(?<=\d) (?=files?\b)", lambda m: m[0].replace(" ", "&nbsp;"), name)


def own_table(t):
    """A test that measures rather than counts: `table` has its own columns; numbers stand right from `text` on."""
    i, tab = t["id"], t["table"]
    c = lambda k: ' class="num"' if k >= tab["text"] else ""
    assert all(len(r) == len(tab["columns"]) for r in tab["rows"]), i
    head = "".join(f'<th scope="col"{c(k)}>{e(h)}</th>' for k, h in enumerate(tab["columns"]))
    rows = "".join(f'<tr><th scope="row">{e(r[0])}</th>' + "".join(f"<td{c(k)}>{e(v)}</td>" for k, v in enumerate(r) if k) + "</tr>" for r in tab["rows"])
    data = "; ".join(f'<a href="{e(d["url"])}">{e(d["name"])}</a> ({e(d["what"])})' for d in t["data"])
    return f'''<section id="{i}" aria-labelledby="h-{i}"><h2 id="h-{i}">{e(t["title"])}</h2>
<ul class="meta-row"><li><time datetime="{t["date"]}">{day(t["date"])}</time></li><li>StreamFLOW {e(t["version"])}</li><li>{e(t["kind"])}</li><li>{e(t["headline"])}</li></ul>
<p>{e(t["question"])}</p>
<div class="table-wrap" tabindex="0" role="region" aria-label="Results"><table class="data"><thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table></div>
<dl class="facts"><dt>Data</dt><dd>{data}</dd><dt>Compared with</dt><dd>{e(t["against"])}</dd><dt>How</dt><dd>{e(t["how"])}</dd><dt>Result</dt><dd>{e(t["result"])}</dd><dt>Outside this test</dt><dd>{e(t["outside"])}</dd></dl></section>'''


def entry(t):
    lack = [k for k in NEEDED if not t.get(k) and not ("table" in t and k in ("files", "unit"))]
    assert not lack, (t.get("id"), "lacks", lack)
    if "table" in t:
        return own_table(t)
    n, ok = sum(f["checked"] for f in t["files"]), sum(f["right"] for f in t["files"])
    assert all(0 <= f["right"] <= f["checked"] for f in t["files"]), t["id"]
    data = "; ".join(f'<a href="{e(d["url"])}">{e(d["name"])}</a> ({e(d["what"])})' for d in t["data"])
    rows = "".join(
        f'<tr><th scope="row">{together(e(f["name"]))}</th><td>{e(f["instrument"])}</td><td>{e(f["against"])}</td>'
        f'<td class="num">{f["checked"]:,}</td><td class="num">{f["right"]:,}</td></tr>' for f in t["files"])
    i = t["id"]
    return f'''<section id="{i}" aria-labelledby="h-{i}"><h2 id="h-{i}">{e(t["title"])}</h2>
<ul class="meta-row"><li><time datetime="{t["date"]}">{day(t["date"])}</time></li><li>StreamFLOW {e(t["version"])}</li><li>{e(t["kind"])}</li><li>{ok:,} of {n:,} {e(t["unit"])} {e(t.get("word", "right"))}</li></ul>
<p>{e(t["question"])}</p>
<div class="table-wrap" tabindex="0" role="region" aria-label="Result per file"><table class="data"><thead><tr><th scope="col">{e(t.get("first", "File"))}</th><th scope="col">Cytometer</th><th scope="col">Compared with</th><th scope="col" class="num">Checked</th><th scope="col" class="num">{e(t.get("word", "right").capitalize())}</th></tr></thead><tbody>{rows}</tbody></table></div>
<dl class="facts"><dt>Data</dt><dd>{data}</dd><dt>Compared with</dt><dd>{e(t["against"])}</dd><dt>How</dt><dd>{e(t["how"])}</dd><dt>Result</dt><dd>{e(t["result"])}</dd><dt>Outside this test</dt><dd>{e(t["outside"])}</dd></dl></section>'''


if __name__ == "__main__":
    log = json.loads((ROOT / "data" / "testlog.json").read_text("utf8"))["tests"]
    assert len({t["id"] for t in log}) == len(log), "an id is used twice"
    log.sort(key=lambda t: t["date"], reverse=True)
    toc = "".join(f'<li><a href="#{t["id"]}">{e(t["title"])}</a></li>' for t in log)
    main = f'''<main id="main">

<section class="panel ref-head" aria-labelledby="page-title">
  <div class="wrap">
    <h1 id="page-title" class="h1 ref-head__title">Test log</h1>
    <p class="ref-head__lead">Every test of StreamFLOW on real cytometry files, written down the same way each time: the files, what they were compared with, and the count.</p>
    <ul class="meta-row"><li>Last entry {day(log[0]["date"])}</li><li>{len(log)} {"entry" if len(log) == 1 else "entries"}</li></ul>
  </div>
</section>
<div class="wrap ref"><aside class="toc" aria-label="On this page"><div class="toc__in"><p class="mono-label">Tests</p><ol>{toc}<li><a href="#about">How it is kept</a></li></ol></div></aside><div class="ref-body">
{chr(10).join(entry(t) for t in log)}
<section id="about" aria-labelledby="h-about"><h2 id="h-about">How it is kept</h2><p>Each test gets an entry whatever its result, on data anyone can get. The larger benchmarks, with their plots, are on the <a href="../scorecard/">Scorecard</a>; the experiments behind them are under <a href="../datasets/">Datasets</a>. The same entries as a file: <a href="../data/testlog.json">testlog.json</a>.</p></section>
</div></div>
</main>'''
    src = (ROOT / "datasets" / "index.html").read_text("utf8")
    s = re.sub(r'<main id="main".*?</main>', lambda _: main, src, count=1, flags=re.S)
    head, body = s.split("</head>", 1)
    say = "Every test of StreamFLOW on real cytometry files: the data, what it was compared with, and the result."
    head = re.sub(r"<title>.*?</title>", "<title>Test log | StreamFLOW</title>", head)
    head = re.sub(r'(property="og:title" content=")[^"]*', r"\g<1>Test log | StreamFLOW", head)
    head = re.sub(r'((?:name="description"|property="og:description") content=")[^"]*', lambda m: m[1] + say, head)
    head = head.replace("/streamflow/datasets/", "/streamflow/testlog/")
    out = ROOT / "testlog" / "index.html"
    out.parent.mkdir(exist_ok=True)
    out.write_bytes((head + "</head>" + body).replace("\r\n", "\n").encode("utf8"))
    print(len(log), "entries written")
