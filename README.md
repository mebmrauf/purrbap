# PurrBap

English | [বাংলা](README.bn.md)

Purrs while you study. Baps when you stray.

PurrBap is a lightweight, zero-API Chromium Manifest V3 extension that runs on macOS, Windows, and Linux. During a study session, an animated cat companion sits inside your active tab, taps its tiny mechanical keyboard as you type (without recording any characters), checks off-task pages locally, and stretches a paw straight up to the top tab bar to close distracting tabs.

## Features

- **Zero API keys, 100% local:** Works offline with unlimited users, no backend, and no rate limits.
- **Three-tier smart classification:**
  - **Tier 0:** Explicit allowlists, blocklists, PDFs, academic domains, timed excuse passes, and session locks.
  - **Tier 1:** Fast local heuristics (under 1 ms) matching your study goal against page metadata, with smart rules for Instagram, Facebook (Reels, Watch, Gaming, messages, groups), Messenger, WhatsApp Web, Discord Web, YouTube (allows homepage and search, catches Shorts, trending, dramas, and miniplayer entertainment), Reddit, TikTok, X, Threads, and streaming sites.
  - **Tier 2 (optional):** Uses Chrome built-in AI (Gemini Nano) automatically when available on your device (0 MB download), or an opt-in quantized `all-MiniLM-L6-v2` embedding model (~23 MB) inside one shared Offscreen Document with single-threaded WASM and a 5-minute idle auto-unload.
- **5 cat breeds x 3 personas + unlockable wardrobe:** Choose Calico, Persian, Deshi, Tuxedo, or Orange paired with Female, Male, or Classic vibes, each with distinct silhouettes, motion speeds, and lines. Earn focus treats to unlock Cozy Scarf, Study Headphones, Scholar Beret, Cool Shades, and Grad Cap.
- **Park for Break queue:** Save distracting tabs for your break with one click instead of losing them to FOMO.
- **Surgical Focus Lens:** Pure CSS mode (0% CPU) that hides YouTube feeds, sidebar recommendations, Shorts, comments, endscreens, and social rails during study sessions while keeping search clean.
- **Rabbit-hole drift detector:** Tracks a short rolling chain of tabs and catches multi-hop drift away from your study anchor.
- **Anti-habituation friction:** Strike 2+ requires typing your study goal and giving a real reason before granting a short timed pass.
- **Auto-pause on window blur:** Automatically pauses the focus timer when you switch away from Chrome to another app window (like Finder, Explorer, or Word) and resumes when you return. Manual pauses are respected. You can toggle this in Settings.
- **Procedural ambient soundscapes:** Rain, Brown noise, and gentle Breeze synthesized via Web Audio API (0 KB audio files).
- **Habit drift heatmap:** Local 7x24 grid in Settings showing your peak distraction hours.
- **Opt-in Focus Tab:** Includes a standalone Focus New Tab page with your cat, typing clicks, search bar, and break queue. It does not override Chrome's default New Tab automatically.

## Quick Install (From Release Zip)

1. Download `purrbap-v0.1.0.zip` from the latest GitHub Release.
2. Unzip it into a permanent folder on your computer.
3. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
4. Turn on **Developer mode** in the top corner.
5. Click **Load unpacked** and select the unzipped folder (the one containing `manifest.json`).
6. Pin PurrBap to your toolbar, click the icon, enter your study goal, and start a session.

## Build From Source

Requirements: Node.js 20 or newer and npm.

```bash
git clone https://github.com/mebmrauf/purrbap.git
cd purrbap
npm install
npm run typecheck
npm test
npm run build
```

Then load the generated `dist/` folder as an unpacked extension using the steps above.

## Updating the Extension

For maintainers shipping a new version:

1. Bump `version` in both `package.json` and `manifest.json`.
2. Open a pull request from a new branch, run `npm run typecheck && npm test && npm run build`, and merge into `main`.
3. Zip the fresh `dist/` folder (for example `purrbap-v0.1.1.zip`) and attach it to a new GitHub Release.
4. Upload the same zip to Microsoft Edge Add-ons (or Chrome Web Store). Store users update automatically in the background; GitHub zip users replace their folder and click reload in `chrome://extensions`.

## Privacy

- Read the full [Privacy Policy](PRIVACY.md).
- All data (settings, timers, break queue, treats, and heatmap) stays in `chrome.storage.local`.
- PurrBap never reads or stores passwords, cookies, form values, emails, payment fields, or keystroke characters.
- No analytics, no telemetry, no remote backend, and no external API keys.
- Note: Chrome does not allow extensions to inject scripts into internal pages (`chrome://newtab`, `chrome://settings`, or the Chrome Web Store). Use the one-click Focus Tab icon in the popup if you want a PurrBap tab with your cat and typing sounds.

## Author & License

Created by [B M Rauf](https://bmrauf.me). Licensed under the [MIT License](LICENSE).
