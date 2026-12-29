"""Write the same head links, menu and footer into every StreamFLOW page, so no page can differ.

Run from the repository root after changing a menu entry or adding a page:  python tools/streamflow_shell.py
Each page holds <!-- shell:top --> ... <!-- /shell:top --> and <!-- shell:foot --> ... <!-- /shell:foot -->.
"""
import pathlib
import hashlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent / "streamflow"
MENU = [("features", "Features"), ("demos", "Demos"), ("scorecard", "Scorecard"), ("datasets", "Datasets"),
        ("methods", "Methods"), ("sources", "Sources"), ("docs", "Docs"), ("timeline", "Timeline")]
REPO = "https://github.com/arunviswanathan91/StreamFlow"
GET = REPO + "/releases/latest"
ICONS = {
    "i-arrow-up-right": '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    "i-arrow-left": '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    "i-arrow-right": '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    "i-undo": '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
    "i-redo": '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/>',
    "i-download": '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    "i-check": '<path d="M20 6 9 17l-5-5"/>',
    "i-dash": '<path d="M6 12h12"/>',
    "i-plus": '<path d="M5 12h14"/><path d="M12 5v14"/>',
    "i-menu": '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
    "i-x": '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    "i-chevron": '<path d="m6 9 6 6 6-6"/>',
    "i-lock": '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    "i-reset": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
}


def use(name):
    return f'<svg class="ico" aria-hidden="true"><use href="#{name}"/></svg>'


def links(up, here):
    return "".join(f'<a href="{up}{k}/"{" aria-current=" + chr(34) + "page" + chr(34) if k == here else ""}>{t}</a>' for k, t in MENU)


# what a visitor without JavaScript sees instead of empty plots and a dead menu button
NOSCRIPT = """<noscript><style>.nav__menu{display:none!important}.nav__links{display:flex!important;flex-wrap:wrap}.plot::before{content:"This plot is drawn with JavaScript, which is off in your browser. The tables on the Scorecard hold the same numbers.";display:block;padding:1.5rem;border:1px solid;max-width:40rem}.tgate__nums,.tgate__show,.pick,canvas{display:none!important}</style></noscript>"""


def top(up, here):
    home = up or "./"
    defs = "".join(f'<symbol id="{k}" viewBox="0 0 24 24">{v}</symbol>' for k, v in ICONS.items())
    brand = f'<img src="{up}streamflow-icon.png" alt="" width="28" height="28"><span>StreamFLOW</span>'
    return f"""<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>{defs}</defs></svg>
<a class="skip-link" href="#main">Skip to content</a>
{NOSCRIPT}
<header class="nav" id="nav" data-state="compact">
  <div class="nav__inner">
    <a class="nav__brand" href="{home}" aria-label="StreamFLOW, start page">{brand}</a>
    <nav class="nav__links" aria-label="Site">{links(up, here)}</nav>
    <a class="btn btn--light nav__cta" href="{GET}">Download</a>
    <button class="nav__menu" type="button" aria-expanded="false" aria-controls="nav-sheet" aria-label="Open menu">{use("i-menu")}</button>
  </div>
</header>
<div class="sheet" id="nav-sheet" role="dialog" aria-modal="true" aria-label="Menu" hidden>
  <div class="sheet__head"><a class="nav__brand" href="{home}">{brand}</a><button class="sheet__close" type="button" aria-label="Close menu">{use("i-x")}</button></div>
  <nav class="sheet__links" aria-label="Site">{links(up, here)}</nav>
  <a class="btn btn--accent btn--block" href="{GET}">Download</a>
</div>"""


def foot(up, here):
    log = f'<a href="{up}testlog/"{" aria-current=" + chr(34) + "page" + chr(34) if here == "testlog" else ""}>Test log</a>'
    return f"""<footer class="sitefoot">
  <div class="wrap sitefoot__in">
    <p><strong>StreamFLOW</strong> 0.11.1, for Windows, Mac and Linux. Source on <a href="{REPO}">GitHub</a>. Version 0.6.0 and earlier: Apache 2.0. Later versions: GNU AGPL 3.0.</p>
    <p><strong>For research only,</strong> with de-identified human data. Not for clinical use. <a href="{up}docs/#data">Which data to use</a></p>
    <nav aria-label="Footer">{links(up, here)}{log}<a href="{REPO}/issues">Report a problem</a></nav>
    <p class="sitefoot__c">© 2026 Arun Geetha Viswanathan</p>
  </div>
</footer>"""


def put(s, name, html):
    pat = re.compile(rf"<!-- shell:{name} -->.*?<!-- /shell:{name} -->", re.S)
    assert len(pat.findall(s)) == 1, name
    return pat.sub(lambda _: f"<!-- shell:{name} -->\n{html}\n<!-- /shell:{name} -->", s)


CRLF, LF = b"\r\n", b"\n"


def stamped(s, folder):
    """Style and script links carry a stamp of their content, so a browser never pairs a new page with an old file."""
    def one(m):
        f = (folder / m[2]).resolve()
        return f'{m[1]}="{m[2]}?v={hashlib.sha256(f.read_bytes().replace(CRLF, LF)).hexdigest()[:8]}"'
    return re.sub(r'(href|src)="((?!https?:)[^"?]+\.(?:css|js))(?:\?v=\w+)?"', one, s)


if __name__ == "__main__":
    for key in [""] + [k for k, _ in MENU] + ["testlog"]:
        p = ROOT / key / "index.html"
        s = p.read_bytes().decode("utf8").replace("\r\n", "\n")
        up = "../" if key else ""
        p.write_bytes(stamped(put(put(s, "top", top(up, key)), "foot", foot(up, key)), p.parent).encode("utf8"))
        print("written", p.relative_to(ROOT.parent))
