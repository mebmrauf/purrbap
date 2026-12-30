# PurrBap

Purrs while you study. Baps when you stray.

PurrBap is a lightweight, zero-API Chromium Manifest V3 extension that works on macOS, Windows, and Linux. During a focus session, a calico cat companion floats inside your active tab, taps its tiny keyboard in rhythm with your typing (without logging any characters), checks off-task pages locally, and stretches out a paw to close distracting tabs.

## Features

- Zero backend and zero API keys: works completely offline with unlimited users.
- Three-tier classification pipeline:
  - Tier 0: explicit allowlists, blocklists, PDFs, academic hosts, timed excuse passes, and session locks.
  - Tier 1: instant local heuristics (under 1 ms) with study-goal matching and site-aware logic for Instagram, YouTube, Reddit, TikTok, X, and streaming sites.
  - Tier 2 (strictly optional): user-downloaded quantized `all-MiniLM-L6-v2` semantic embeddings (~23 MB) running inside one singleton Offscreen Document with single-threaded WASM and a 5-minute idle auto-unload watchdog.
- Smart escalation ladder: warning countdown with quick excuse pass, paw-swat tab close, return to your study tab with a judging stare, and session lock after repeat attempts.
- Device-friendly design: closed Shadow DOM SVG cat, GPU-composited animations, auto-pause in hidden tabs, and no polling service worker loops.
- Privacy first: never reads passwords, cookies, form values, or keystroke characters.

## Setup & Build

```bash
npm install
npm run typecheck
npm test
npm run build
```

Load the generated `dist/` folder as an unpacked extension in Chrome, Edge, Brave, or Arc:

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable Developer mode.
3. Click "Load unpacked" and select the `dist/` directory.

To share with friends, zip the `dist/` folder (or publish directly to the Chrome Web Store).
