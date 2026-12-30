# Privacy Policy for PurrBap

Last updated: 2026-12-30

PurrBap is built by [B M Rauf](https://bmrauf.me) with a strict local-first privacy design.

## 1. Data Stored Locally

All data is stored exclusively on your own device in `chrome.storage.local`:

- Your settings (chosen cat breed, persona, accessory, name, language, strictness, custom allow/block lists, soundscape preference, and toggle states).
- Focus timer state, active timed passes, and the current session's short rolling tab-drift list (cleared automatically when a session ends).
- Your Break Queue (tabs you explicitly parked for break), local treats, bond level, daily counts, and 7x24 distraction heatmap.

PurrBap has **no backend server**, **no user accounts**, **no analytics**, and **no telemetry**.

## 2. Keyboard Typing & Sensitive Data

PurrBap **does not** log, store, cache, or transmit anything you type.

- Typing events are used solely in real time to animate the cat's paws and play a local synthesized click sound.
- Keystrokes inside password fields, numeric PIN inputs, or autocomplete password inputs are skipped from keycap label detection completely.
- PurrBap never reads or stores cookies, form values, emails, private messages, or clipboard contents.

## 3. Page Metadata

During an active focus session, PurrBap inspects compact page metadata locally (hostname, pathname, stripped query parameters except YouTube video ID `v`, page title, first heading, meta description, channel name, or subreddit name) strictly to decide whether a tab matches your study goal. This metadata never leaves your browser.

## 4. Optional On-Device AI

- **Chrome built-in AI (Gemini Nano):** Runs entirely on-device inside Chrome where supported. No data is transmitted to external servers.
- **Optional fallback semantic model (`all-MiniLM-L6-v2`):** Strictly opt-in. Nothing is downloaded unless you click Download in Settings. Only the model weights (~23 MB) are fetched from Hugging Face CDN and cached locally in your browser. Zero browsing data or study goals are sent to Hugging Face or any third party. You can delete the cached model at any time in Settings.

## 5. Contact

Questions or privacy concerns can be sent via GitHub Security Advisories at `https://github.com/mebmrauf/purrbap/security` or through [bmrauf.me](https://bmrauf.me).
