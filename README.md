# PurrBap

English | [বাংলা](README.bn.md)

Purrs while you study. Baps when you stray.

PurrBap is a lightweight, zero-API Manifest V3 browser companion extension that runs on macOS, Windows, and Linux. Keep a cozy cat hanging out in the corner of your tabs (including local study files when enabled), pet or feed it, play with yarn, butterflies, or feathers, breathe together during stressful moments, and turn on optional Focus Mode whenever you want distraction detection and tab swatting.

## Features

- **Zero API keys, 100% local:** Works offline with unlimited users, no backend, and no rate limits.
- **Companion-first 4-tab popup (`Home`, `Play`, `Focus`, `Style`) + quick footer toggles:**
  - **Home:** Daily check-in streak, care mood pill, Bond XP bar, `Pet`, `Feed`, guided 30s `Breathe` ring, `Feeling` check-ins (`Good`/`Tired`/`Stressed`/`Low`), latest Small Win preview, and optional quick Focus launcher.
  - **Play:** Active toy launcher (`Yarn`/`Butterfly`/`Feather`), 2x2 Mini Games (`High-five`, `Peekaboo`, `Bubbles`, `Playfight`), full `Small Win Jar` (`Add`/`Draw`/`Edit`/`Delete`), and permanent 8-stamp `Scrapbook` (no streak-loss punishment).
  - **Focus:** Goal setup, focus/break timer presets (`25m`/`50m`/`90m`), strictness selector (`Chill`/`Balanced`/`Strict`), focus style (`Gentle Nudge` vs `Classic Swat`), early-exit friction guard, and `Break Queue`.
  - **Style:** Breed, persona, custom cat name, language (`English`, `Banglish`, `Bangla`), active toy, partner cat and mini room toggles, and accessory wardrobe.
  - **Header & Footer:** One-click **Pause / Snooze** button in the header (hides companion, mutes audio, pauses active timer), plus `SFX`, `Quiet` (mute all audio), `Lens`, and `Room` backdrop toggles in the footer.
- **Cozy Room Themes & Mini Room Backdrop:** 6 themes (`Cozy Study`, `Sunny Window`, `Rainy Afternoon`, `Moonlit Bedroom`, `Tiny Garden`, `Book Nook`) with 6 toggleable props (`Window`, `Plant`, `Desk lamp`, `Bookshelf`, `Woven rug`, `Garland`), shown in both the Focus Tab and behind your cats on regular web pages (toggleable via `Room` in the popup or Settings).
- **Local JSON Backup:** Export and import your local companion settings, Small Win Jar, and earned stickers directly from Settings.
- **Partner cat & cozy atmosphere:** Optional second cat that naps, nuzzles, strolls around the corner, playfully chases toys (with occasional cute head-to-head bonks), and does cartoonish 5-beat play-fights with formant meow audio. Includes subtle DoF atmosphere particles for Rain, Fireplace, and Night Crickets, plus an evening desk lamp, steaming mug, knit blanket, and Weekly Whisker Letter.
- **Three-tier smart classification (during Focus Mode):**
  - **Tier 0:** Explicit allowlists, blocklists, PDFs, academic domains, timed excuse passes, and session locks.
  - **Tier 1:** Fast Unicode-aware local heuristics (under 1 ms) with word-boundary matching across English and Bangla study goals, catching distractions on Instagram, Facebook, Messenger, WhatsApp Web, Discord Web, YouTube (keeps search & educational watch pages, catches Shorts/dramas/miniplayer), Reddit, TikTok, X, Threads, and streaming sites.
  - **Tier 2 (optional):** Uses built-in browser AI automatically when available (0 MB download), or an opt-in quantized `all-MiniLM-L6-v2` embedding model (~23 MB) inside one shared Offscreen Document with CPU-only WASM and a 5-minute idle auto-unload.
- **5 cat breeds x 3 personas + unlockable wardrobe:** Choose Calico, Persian, Deshi, Tuxedo, or Orange paired with Female, Male, or Classic vibes. Earn treats to unlock Cozy Scarf, Study Headphones, Scholar Beret, Cool Shades, and Grad Cap.
- **Typing sound styles & 5 ambient soundscapes:** Pick `Classic Thock`, `Vintage Typewriter`, `Soft Kalimba`, or `Silent` typing audio, plus `Soft Rain`, `Warm Brown Noise`, `Gentle Breeze`, `Cozy Fireplace`, or `Warm Night Crickets` synthesized via Web Audio API (0 KB audio assets).
- **Park for Break queue & Surgical Focus Lens:** Save distracting tabs for your break instead of losing them, and hide distracting feeds/Shorts/sidebars with pure CSS (0% CPU).
- **Rabbit-hole drift detector & auto-pause:** Detects multi-hop drift away from your study tab, requires typing your study goal on strike 2+, and automatically pauses the timer when you leave your browser for another app window.
- **Wellness nudges & surprise gifts:** Optional 25-minute reminders to hydrate, stretch, and rest your eyes, with an occasional little gift card (paper crane, golden leaf, daisy, or warm cookie).
- **Habit drift heatmap:** Local 7x24 grid in Settings showing your peak distraction hours.
- **Opt-in Focus Tab with search engine picker:** Standalone Focus Tab page with your cat, typing clicks, break queue, and configurable search engine (`DuckDuckGo` privacy-first default, `Brave Search`, `Bing`, or `Google`). Does not override your browser's default New Tab automatically.

## Quick Install (From Release Zip)

1. Download `purrbap-v0.2.0.zip` from the latest GitHub Release (or install from your browser's add-ons store once published).
2. Unzip it into a permanent folder on your computer.
3. Open your browser's extensions page (`edge://extensions`, `chrome://extensions`, or `brave://extensions`).
4. Turn on **Developer mode**.
5. Click **Load unpacked** and select the unzipped folder (the one containing `manifest.json`).
6. Pin PurrBap to your toolbar, click the icon, and meet your companion.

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
3. Zip the fresh `dist/` folder (for example `purrbap-v0.2.0.zip`) and attach it to a new GitHub Release.
4. Upload the same zip to Microsoft Edge Add-ons (or your browser add-ons store). Store users update automatically in the background; GitHub zip users replace their folder and click reload on the extensions page.

## Privacy

- Read the full [Privacy Policy](PRIVACY.md).
- All data stays in local extension storage (`chrome.storage.local`).
- PurrBap never reads or stores passwords, PIN/OTP fields, cookies, form values, emails, payment fields, or keystroke characters.
- No analytics, no telemetry, no remote backend, and no external API keys.
- Note: Browsers restrict extension scripts on internal pages (such as browser settings or add-on stores). Use the one-click Focus Tab icon in the popup if you want a PurrBap tab with your cat and typing sounds.

## Author & License

Created by [B M Rauf](https://bmrauf.me). Licensed under the [MIT License](LICENSE).
