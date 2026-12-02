# Focus companion (Windows)

A tiny, frameless, always-on-top marker for Arun's Workspace. It rests at the edge of the screen as
the Dot, Edge tab or Capsule chosen in **Settings → Focus widget**, and opens into the Window, Orbit
or Ribbon chosen there. It has no taskbar button; its tray icon has Show the marker, Open the
workspace, Sign out and Quit.

## How it works

- The page inside the window is `dashboard-app/companion.html` (`src/companion/`), built from the
  same code as the website, so the markers and widgets look the same.
- The workspace (the installed web app in Chrome or Edge) keeps the Pomodoro and plays the sound.
  It sends their state to the companion over a Supabase Realtime broadcast channel tied to your
  account (`src/extended/modules/focus/float/companionSync.ts`), and applies the companion's taps
  (start, pause, skip, sound on or off, a mix) as if they were made in the workspace.
- When the workspace is not open, the marker dims and the widget offers to open it.

## Using it

- Drag the marker anywhere; it settles on the nearer side edge at that height and remembers it.
- Click it to open the widget; Escape or the collapse button puts it back.
- Sign in once with your workspace email and password; the session is kept on this computer.

## Building

Needs Node, Rust (stable, MSVC) and the Visual Studio C++ build tools; WebView2 ships with Windows.

```
cd desktop-companion
npm install
npm run build      # the installer lands in src-tauri/target/release/bundle/nsis/
npm run dev        # run it without installing
```

`npm run ui` builds the page with the Supabase address and browser-safe key from the environment
(`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) or, failing that, from the repository's variables
through the GitHub CLI.
