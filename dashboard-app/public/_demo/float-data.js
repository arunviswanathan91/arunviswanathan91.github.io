/* Sample data for the floating focus widget demo (public/_demo/float.html).
   Not live data: one Pomodoro shared by every marker and widget on the page, sped up so phases change
   while you watch. Every figure the page prints is computed from these values. */
(function () {
  const MIN = 60;
  const LENGTHS = { focus: 25 * MIN, short: 5 * MIN, long: 15 * MIN }; // seconds
  const NAMES = { focus: "Focus", short: "Short break", long: "Long break" };
  const MIXES = ["Chai stop", "Rain on the roof", "Kovalam waves"]; // Soundscapes mixes, sample names
  const SESSIONS = 4; // a long break after the fourth focus session
  const SCREEN = { w: 1440, h: 900 }; // the laptop screen the coverage figures are measured against
  // Resting markers, drawn size in CSS pixels (the hit area around each is 44px).
  const MARKERS = {
    dot: { name: "Dot", w: 32, h: 32, place: "a corner" },
    tab: { name: "Edge tab", w: 6, h: 64, hoverW: 22, place: "a side edge" },
    capsule: { name: "Capsule", w: 50, h: 28, place: "a corner" },
  };
  // Expanded widgets a click can open.
  const WIDGETS = {
    window: { name: "Window", w: 340, h: 214 },
    orbit: { name: "Orbit", w: 232, h: 262 },
    ribbon: { name: "Ribbon", w: 470, h: 52 },
  };
  const START = { phase: "focus", left: 12 * MIN + 20, running: true, session: 2, sound: true, mix: MIXES[0], speed: 30, opens: "orbit", theme: "dark" };

  const screenArea = SCREEN.w * SCREEN.h;
  for (const m of Object.values(MARKERS)) m.coverage = (100 * m.w * m.h) / screenArea; // percent of the screen
  const largest = Math.max(...Object.values(MARKERS).map((m) => m.coverage));

  console.assert(largest < 0.2, "every resting marker covers under 0.2% of the screen", largest);
  console.assert(MARKERS.tab.w <= 6 && Math.max(MARKERS.dot.w, MARKERS.dot.h, MARKERS.capsule.w, MARKERS.capsule.h) <= 50, "markers stay small");
  console.assert(START.left > 0 && START.left <= LENGTHS[START.phase], "time left fits the phase");
  console.assert(START.session >= 1 && START.session <= SESSIONS, "session is 1 to 4");
  console.assert(MIXES.includes(START.mix), "the playing mix is one of the mixes");
  console.assert(Object.keys(NAMES).every((k) => LENGTHS[k] > 0), "every phase has a length");
  console.assert(WIDGETS[START.opens], "the default click opens a built widget");

  window.FOCUS_SAMPLE = Object.freeze({ LENGTHS, NAMES, MIXES, SESSIONS, SCREEN, MARKERS, WIDGETS, START, largest });
})();
