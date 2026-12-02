/* Floating focus widget demo: resting markers that open into a widget. Reads window.FOCUS_SAMPLE. */
(() => {
  const D = window.FOCUS_SAMPLE;
  const S = { ...D.START };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const EASE = "cubic-bezier(.22,1,.36,1)";

  // ---- the shared Pomodoro ----
  const clock = (s) => { s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
  const minsLeft = () => Math.max(0, Math.ceil(S.left / 60));
  const progress = () => 1 - S.left / D.LENGTHS[S.phase];
  const soundWord = () => (S.sound ? S.mix : "Silence");
  const phaseWord = () => (S.running ? D.NAMES[S.phase] : "Paused");
  const pct = (v) => v.toFixed(2) + "%";

  function next() {
    if (S.phase === "focus") S.phase = S.session % D.SESSIONS === 0 ? "long" : "short";
    else { S.phase = "focus"; S.session = (S.session % D.SESSIONS) + 1; }
    S.left = D.LENGTHS[S.phase];
    for (const el of live()) { el.classList.remove("hop"); void el.offsetWidth; el.classList.add("hop"); setTimeout(() => el.classList.remove("hop"), 950); }
  }
  function act(a, el) {
    if (a === "toggle") S.running = !S.running;
    else if (a === "skip") next();
    else if (a === "sound") S.sound = !S.sound;
    else if (a === "mix") { S.mix = el.dataset.mix; S.sound = true; }
    else if (a === "collapse") collapse();
    render(true);
  }

  // ---- markers ----
  const EQ = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';
  const ring = (n, r) => `<svg class="ring" viewBox="0 0 ${n} ${n}" aria-hidden="true"><circle class="trk" cx="${n / 2}" cy="${n / 2}" r="${r}" pathLength="100"/><circle class="arc" cx="${n / 2}" cy="${n / 2}" r="${r}" pathLength="100"/><circle class="gap" cx="${n / 2}" cy="${n / 2}" r="${r}" pathLength="100"/></svg>`;
  function markerHTML(kind, tag = "button") {
    const open = tag === "button" ? `<button type="button" aria-expanded="false" aria-describedby="tip"` : `<span`;
    const close = tag === "button" ? "</button>" : "</span>";
    if (kind === "dot") return `${open} class="mk mk-dot" data-kind="dot"><span class="mk-face">${ring(32, 14.25)}<span class="bead grain-fill"></span>${EQ}</span>${close}`;
    if (kind === "capsule") return `${open} class="mk mk-capsule" data-kind="capsule"><span class="mk-face"><span class="mini">${ring(16, 7)}<span class="bead grain-fill"></span></span><span class="mins num" data-k="mins">12</span>${EQ}</span>${close}`;
    return `${open} class="mk mk-tab" data-kind="tab"><span class="mk-face"><span class="tab-open"><span class="mins num" data-k="mins">12</span>${EQ}</span><span class="tab-track"><span class="tab-fill"></span><span class="bead grain-fill"></span></span></span>${close}`;
  }
  // every element that follows the live timer: markers on the page or in the floating window, and the widgets
  const live = () => [...$$(".mk.live, .w"), ...(pip ? $$(".mk.live, .w", pip.doc) : [])];

  function placeMarker(mk, stage, anchor) {
    const sw = stage.clientWidth, sh = stage.clientHeight, mw = mk.offsetWidth, mh = mk.offsetHeight;
    const pos = { tr: [sw - mw, 0], br: [sw - mw, sh - mh], bl: [0, sh - mh], tl: [0, 0], r: [sw - mw, (sh - mh) / 2] }[anchor];
    mk.style.left = pos[0] + "px"; mk.style.top = pos[1] + "px";
    mk.classList.toggle("on-left", pos[0] < sw / 2);
  }

  function wireMarker(mk, opensKind) {
    mk.classList.add("live");
    mk.dataset.opens = opensKind || "";
    let fade = 0, drag = null;
    const wake = () => { clearTimeout(fade); mk.classList.add("awake"); showTip(mk); };
    const sleep = () => { hideTip(mk); clearTimeout(fade); fade = setTimeout(() => mk.classList.remove("awake"), 3000); };
    mk.addEventListener("pointerenter", wake);
    mk.addEventListener("pointerleave", sleep);
    mk.addEventListener("focus", wake);
    mk.addEventListener("blur", sleep);
    mk.addEventListener("pointerdown", (e) => {
      if (mk.ownerDocument !== document || e.button !== 0) return;
      const stage = mk.parentElement;
      drag = { x: e.clientX, y: e.clientY, l: mk.offsetLeft, t: mk.offsetTop, moved: false, stage };
      try { mk.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    });
    mk.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true; mk.classList.remove("gliding"); hideTip(mk);
      const sw = drag.stage.clientWidth, sh = drag.stage.clientHeight;
      mk.style.left = clamp(drag.l + dx, 0, sw - mk.offsetWidth) + "px";
      mk.style.top = clamp(drag.t + dy, 0, sh - mk.offsetHeight) + "px";
    });
    const end = () => {
      if (!drag) return;
      if (drag.moved) {
        // snap to the nearer side edge; the height stays where it was left
        const sw = drag.stage.clientWidth, left = mk.offsetLeft + mk.offsetWidth / 2 < sw / 2;
        if (!reduce.matches) mk.classList.add("gliding");
        mk.style.left = (left ? 0 : sw - mk.offsetWidth) + "px";
        mk.classList.toggle("on-left", left);
        mk.dataset.dragged = "1";
        if (mk.classList.contains("is-open")) collapse(true);
      }
      drag = null;
    };
    mk.addEventListener("pointerup", end);
    mk.addEventListener("pointercancel", end);
    mk.addEventListener("click", () => {
      if (mk.dataset.dragged) { delete mk.dataset.dragged; return; }
      const kind = mk.dataset.opens || S.opens;
      if (pip && mk.ownerDocument === pip.doc) return pipToggle();
      if (opened && opened.mk === mk) collapse(); else expand(mk, kind);
    });
  }

  // ---- the tooltip ----
  const tip = $("#tip");
  let tipFor = null;
  const tipText = () => `<b>${phaseWord()}</b> · ${minsLeft()} min left · ${soundWord()}`;
  function showTip(mk) {
    if (mk.ownerDocument !== document || mk.classList.contains("is-open")) return;
    tipFor = mk; tip.innerHTML = tipText(); tip.hidden = false; positionTip();
  }
  function hideTip(mk) { if (!mk || tipFor === mk) { tip.hidden = true; tipFor = null; } }
  function positionTip() {
    if (!tipFor) return;
    const r = tipFor.querySelector(".mk-face").getBoundingClientRect(), t = tip.getBoundingClientRect();
    let x = r.left + r.width / 2 - t.width / 2, y = r.top - t.height - 8;
    if (y < 60) y = r.bottom + 8;
    tip.style.left = clamp(x, 8, innerWidth - t.width - 8) + "px";
    tip.style.top = y + "px";
  }

  // ---- expand into the chosen widget, collapse back to the same spot ----
  const store = $("#widget-store"), layer = $("#float-layer");
  const widgets = Object.fromEntries($$(".w", store).map((w) => [w.dataset.w, w]));
  let opened = null; // { mk, w, kind, anim }
  function expand(mk, kind) {
    if (opened) collapse(true);
    hideTip(mk);
    const w = widgets[kind], size = D.WIDGETS[kind];
    const face = mk.querySelector(".mk-face").getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = innerHeight;
    const scale = Math.min(1, (vw - 24) / size.w);
    const sw = size.w * scale, sh = size.h * scale;
    const right = face.left + face.width / 2 > vw / 2, down = face.top + face.height / 2 < vh / 2;
    const x = clamp(right ? face.right - sw : face.left, 12, vw - sw - 12);
    const y = clamp(down ? face.top : face.bottom - sh, 60, Math.max(60, vh - sh - 12));
    // size and place it before it enters the page, so a wide widget never widens the layout for a frame
    Object.assign(w.style, { left: x + scrollX + "px", top: y + scrollY + "px", transformOrigin: `${right ? "100%" : "0%"} ${down ? "0%" : "100%"}`, transform: `scale(${scale})` });
    layer.append(w);
    const from = Math.max(face.width / size.w, face.height / size.h) * scale;
    const anim = w.animate([{ transform: `scale(${from})`, opacity: 0 }, { transform: `scale(${scale})`, opacity: 1 }], { duration: reduce.matches ? 0 : 220, easing: EASE });
    mk.classList.add("is-open"); mk.setAttribute("aria-expanded", "true");
    opened = { mk, w, kind, from, scale, anim };
    render(true);
    w.querySelector("[data-act=collapse]").focus({ preventScroll: true });
  }
  function collapse(instant) {
    if (!opened) return;
    const { mk, w, from, scale } = opened;
    opened = null;
    mk.classList.remove("is-open"); mk.setAttribute("aria-expanded", "false");
    const done = () => { store.append(w); w.style.transform = ""; };
    if (instant || reduce.matches) done();
    else w.animate([{ transform: `scale(${scale})`, opacity: 1 }, { transform: `scale(${from})`, opacity: 0 }], { duration: 180, easing: EASE }).finished.then(done, done);
    if (mk.isConnected && mk.ownerDocument === document) mk.focus({ preventScroll: true });
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && opened) { e.preventDefault(); collapse(); } });
  addEventListener("resize", () => { if (opened) collapse(true); positionTip(); });

  // ---- the real always-on-top window (Document Picture-in-Picture) ----
  const canPip = "documentPictureInPicture" in window;
  let pip = null; // { win, doc, mk, home, card, kind, expanded }
  const fontCss = () => `@font-face{font-family:"DM Sans";src:url(${new URL("../fonts/dm-sans/DMSans-wght.ttf", location.href).href}) format("truetype");font-weight:100 1000}`;
  async function float(card) {
    const err = card.querySelector(".err");
    err.hidden = true;
    try {
      if (pip) pip.win.close();
      if (opened) collapse(true);
      const mk = card.querySelector(".mk.live"), kind = mk.dataset.kind;
      const size = { dot: [72, 72], tab: [72, 96], capsule: [96, 72] }[kind];
      const win = await documentPictureInPicture.requestWindow({ width: size[0], height: size[1] });
      const doc = win.document;
      doc.documentElement.dataset.theme = S.theme;
      doc.head.innerHTML = `<meta charset="utf-8"><title>Focus</title><style>${fontCss()}</style>`;
      doc.head.append($("#widget-css").cloneNode(true));
      doc.body.className = "pip";
      doc.body.append($("svg").cloneNode(true));
      const home = mk.parentElement;
      doc.body.append(mk);
      mk.classList.add("awake");
      home.classList.add("away");
      pip = { win, doc, mk, home, card, expanded: false };
      doc.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) act(b.dataset.act, b); });
      doc.addEventListener("keydown", (e) => { if (e.key === "Escape" && pip && pip.expanded) pipToggle(); });
      win.addEventListener("pagehide", () => {
        const p = pip; pip = null;
        if (!p) return;
        p.mk.classList.remove("awake", "is-open");
        if (p.home.isConnected) { p.home.append(p.mk); p.home.classList.remove("away"); }
        for (const w of Object.values(widgets)) if (w.ownerDocument !== document || w.parentElement !== store) store.append(w);
        render(true);
      });
      render(true);
    } catch (e) {
      err.hidden = false;
      console.warn("Floating window failed", e);
    }
  }
  function pipToggle() {
    if (!pip) return;
    const { win, doc, mk } = pip;
    if (!pip.expanded) {
      const kind = mk.dataset.opens || S.opens, w = widgets[kind], size = D.WIDGETS[kind];
      win.resizeBy(size.w + 24 - win.innerWidth, size.h + 24 - win.innerHeight);
      w.style.left = ""; w.style.top = ""; w.style.transform = "";
      doc.body.append(w); mk.hidden = true;
      pip.expanded = kind;
      w.querySelector("[data-act=collapse]").focus();
    } else {
      const w = widgets[pip.expanded];
      store.append(w); mk.hidden = false;
      const size = { dot: [72, 72], tab: [72, 96], capsule: [96, 72] }[mk.dataset.kind];
      win.resizeBy(size[0] - win.innerWidth, size[1] - win.innerHeight);
      pip.expanded = false; mk.focus();
    }
    render(true);
  }
  // a collapse pressed inside the floating window folds the window back to the marker
  const baseCollapse = collapse;
  collapse = (instant) => { if (pip && pip.expanded && !opened) pipToggle(); else baseCollapse(instant); };

  // ---- views ----
  const view = $("#view");
  const MARK_AT = { dot: "tr", tab: "r", capsule: "bl" };
  function mountView() {
    if (opened) collapse(true);
    hideTip();
    const name = location.hash === "#/open" ? "open" : "rest";
    view.replaceChildren($("#view-" + name).content.cloneNode(true));
    $$("[data-view-link]").forEach((a) => { if (a.dataset.viewLink === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    document.title = (name === "open" ? "Widget on click" : "Resting widget") + " · Arun's Workspace";
    if (name === "rest") mountRest(); else mountOpen();
    render(true);
  }
  function mountRest() {
    const m = D.MARKERS;
    $("[data-k=finding]", view).textContent = `Three ways to rest at the screen's edge; the largest covers ${pct(D.largest)} of a ${D.SCREEN.w} × ${D.SCREEN.h} screen.`;
    for (const card of $$(".take", view)) {
      const kind = card.dataset.take, info = m[kind], stage = $("[data-stage]", card);
      $("[data-k=size]", card).textContent = `${info.w} × ${info.h} px · ${pct(info.coverage)} of the screen`;
      if (pip && pip.mk.dataset.kind === kind && pip.home.isConnected === false) {
        pip.home = stage; stage.classList.add("away");
      } else {
        stage.insertAdjacentHTML("beforeend", markerHTML(kind));
        const mk = stage.lastElementChild;
        wireMarker(mk, "");
        placeMarker(mk, stage, MARK_AT[kind]);
      }
      const pop = $("[data-pop]", card);
      if (!canPip) { pop.disabled = true; pop.textContent = "Needs Chrome or Edge"; }
      else pop.addEventListener("click", () => float(card));
      $("[data-retry]", card).addEventListener("click", () => float(card));
    }
    // the states table: every phase of every marker, side by side and still
    const cols = [
      { label: "Focus", phase: "focus", running: true, sound: true, p: 0.5 },
      { label: "Short break", phase: "short", running: true, sound: true, p: 0.35 },
      { label: "Long break", phase: "long", running: true, sound: true, p: 0.6 },
      { label: "Paused", phase: "focus", running: false, sound: true, p: 0.5 },
      { label: "Silence", phase: "focus", running: true, sound: false, p: 0.5 },
    ];
    const tbody = $("[data-states]", view);
    tbody.innerHTML = Object.entries(m).map(([kind, info]) => `<tr><th scope="row">${info.name}</th>${cols.map((c) => `<td><span class="lbl">${c.label}</span><span class="cell">${markerHTML(kind, "span")}</span></td>`).join("")}</tr>`).join("");
    $$("tr", tbody).forEach((tr) => $$("td", tr).forEach((td, i) => {
      const c = cols[i], mk = $(".mk", td);
      mk.classList.add("static");
      if (c.running) mk.classList.add("is-running");
      if (c.sound) mk.classList.add("sound-on");
      mk.dataset.phase = c.phase; mk.style.setProperty("--p", c.p);
      const mins = $("[data-k=mins]", mk); if (mins) mins.textContent = String(Math.round((1 - c.p) * D.LENGTHS[c.phase] / 60));
      mk.setAttribute("role", "img");
      mk.setAttribute("aria-label", `${info(mk.dataset.kind)} marker, ${c.label}`);
    }));
  }
  const info = (kind) => D.MARKERS[kind].name;
  function mountOpen() {
    for (const card of $$("[data-widget]", view)) {
      const kind = card.dataset.widget, size = D.WIDGETS[kind], stage = $("[data-stage]", card);
      $("[data-k=wsize]", card).textContent = `${size.w} × ${size.h} px`;
      stage.innerHTML = `<div class="app a"><i></i><i style="width:70%"></i><i style="width:50%"></i></div><div class="app b"><i></i><i style="width:60%"></i></div>` + markerHTML("dot");
      const mk = stage.lastElementChild;
      wireMarker(mk, kind);
      placeMarker(mk, stage, kind === "ribbon" ? "tl" : "tr");
      $("[data-use]", card).addEventListener("click", () => setSeg("opens", kind));
    }
  }
  addEventListener("hashchange", mountView);

  // ---- the control strip ----
  function setSeg(name, val) {
    if (name === "speed") S.speed = +val;
    if (name === "opens") { S.opens = val; if (opened && !opened.mk.dataset.opens) { const mk = opened.mk; collapse(true); expand(mk, val); } }
    if (name === "theme") { S.theme = val; document.documentElement.dataset.theme = val; if (pip) pip.doc.documentElement.dataset.theme = val; }
    render(true);
  }
  for (const seg of $$("[data-seg]")) seg.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setSeg(seg.dataset.seg, b.dataset.val); });
  function paintSegs() {
    const cur = { speed: String(S.speed), opens: S.opens, theme: S.theme };
    for (const seg of $$("[data-seg]")) {
      const v = cur[seg.dataset.seg], ind = $(".seg-ind", seg);
      for (const b of $$("button", seg)) {
        const on = b.dataset.val === v;
        b.setAttribute("aria-pressed", String(on));
        if (on) { ind.style.left = b.offsetLeft + 4 + "px"; ind.style.width = b.offsetWidth - 8 + "px"; }
      }
    }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (b && !b.closest(".mk")) act(b.dataset.act, b);
  });

  // ---- render: one pass writes every live element from the state ----
  const setText = (el, t) => { if (el.__t !== t) { el.textContent = t; el.__t = t; } };
  let lastMin = -1;
  function render(full) {
    const p = progress().toFixed(4), t = clock(S.left), m = String(minsLeft());
    for (const el of live()) {
      el.style.setProperty("--p", p);
      el.dataset.phase = S.phase;
      el.classList.toggle("is-running", S.running);
      el.classList.toggle("sound-on", S.sound);
      for (const x of el.querySelectorAll("[data-k=time]")) setText(x, t);
      for (const x of el.querySelectorAll("[data-k=mins]")) setText(x, m);
      for (const x of el.querySelectorAll("[data-k=phase]")) setText(x, phaseWord());
      for (const x of el.querySelectorAll("[data-k=mix]")) setText(x, soundWord());
      for (const x of el.querySelectorAll("[data-k=verb]")) setText(x, S.running ? "Pause" : "Resume");
      el.querySelectorAll("[data-k=dots] i").forEach((d, i) => d.classList.toggle("on", i < S.session));
      el.querySelectorAll("[data-act=mix]").forEach((b) => { const on = S.sound && b.dataset.mix === S.mix; b.classList.toggle("grain-fill", on); b.setAttribute("aria-pressed", String(on)); });
    }
    if (full || minsLeft() !== lastMin) {
      lastMin = minsLeft();
      const opensName = D.WIDGETS[S.opens].name;
      for (const mk of [...$$(".mk.live"), ...(pip ? $$(".mk.live", pip.doc) : [])]) {
        const opens = D.WIDGETS[mk.dataset.opens || S.opens].name;
        mk.setAttribute("aria-label", `Focus widget: ${phaseWord()}, ${minsLeft()} min left, ${soundWord()}. Opens as ${opens}`);
      }
      $$("[data-k=opens-name]").forEach((x) => setText(x, opensName));
      $$("[data-use]").forEach((b) => { const on = b.closest("[data-widget]").dataset.widget === S.opens; b.setAttribute("aria-pressed", String(on)); b.textContent = on ? "Opens on click" : "Use this"; });
      const st = $(".strip");
      $("[data-act=toggle]", st).classList.toggle("is-running", S.running);
      $("[data-act=sound]", st).setAttribute("aria-pressed", String(S.sound));
      paintSegs();
    }
    if (tipFor) { tip.innerHTML = tipText(); positionTip(); }
  }

  let last = performance.now();
  function tick(now) {
    const dt = Math.min(1, (now - last) / 1000); last = now;
    if (S.running) { S.left -= dt * S.speed; if (S.left <= 0) next(); }
    render(false);
    requestAnimationFrame(tick);
  }

  document.documentElement.dataset.theme = S.theme;
  mountView();
  requestAnimationFrame(tick);
  document.fonts.ready.then(() => {
    paintSegs();
    const ok = document.fonts.check('400 14px "DM Sans"') && [...document.fonts].some((f) => f.family.replace(/"/g, "") === "DM Sans" && f.status === "loaded");
    console.assert(ok, "DM Sans is loaded");
  });
  console.assert($$("h1").length === 1, "one h1 in the view");
})();
