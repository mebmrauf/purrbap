# Privacy Policy for PurrBap

Last updated: 2026-12-30

PurrBap is built by [B M Rauf](https://bmrauf.me) with a strict local-first privacy design.

## 1. Data Stored Locally

All data is stored exclusively on your own device in local extension storage (`chrome.storage.local`):

- Your settings (chosen cat breed, persona, accessory, name, language, strictness, focus intervention style, room theme and props, web-page mini room toggle, custom allow/block lists, typing sound style, ambient soundscape preference, quiet mode, SFX volume, optional Focus Tab search engine, and toggle states).
- Focus timer state, active timed passes, and the current session's short rolling tab-drift list plus last study tab anchor (cleared automatically when a session ends or moves to break).
- Your Break Queue (tabs you explicitly parked for break, plus tabs automatically parked on strike 3+ during an active focus session), local treats, bond level, earned scrapbook stickers, total focus minutes, daily streak, Small Win Jar items, mood check-in, weekly care count, daily counts, and 7x24 distraction heatmap. JSON backup export/import stays entirely local.

PurrBap has **no backend server**, **no user accounts**, **no analytics**, and **no telemetry**.

## 2. Keyboard Typing & Sensitive Data

PurrBap **does not** log, store, cache, or transmit anything you type.

- Typing events are used solely in real time to animate the cat's paws, show a generic non-character floating badge (`tap`, `space`, `return`, `back`, `tab`, `shift`), and play a local synthesized click sound.
- Keystrokes inside password fields, `type="tel"` / `type="number"`, `inputmode="numeric"` / `"decimal"`, open shadow-DOM password inputs, credit-card/OTP autocomplete inputs, and fields (including `contenteditable` editors) hinted as PIN/OTP/CVV/2FA/passcode skip both animation and sound completely (preventing keystroke timing feedback). Non-sensitive rich-text editors only emit generic non-character paw/badge pulses.
- PurrBap never reads or stores cookies, form values, emails, private messages, or clipboard contents.

## 3. Page Metadata & Local Files

- During an **active focus session** (`studying` phase only), PurrBap inspects compact page metadata locally (hostname, pathname, stripped query parameters except YouTube video ID `v` and an active YouTube miniplayer title label `?mini=...`, page title, first heading, meta description, channel name, or subreddit name) strictly to decide whether a tab matches your study goal. This metadata never leaves your browser.
- When you are not in a focus session (idle or on break), no page metadata is sent to the classifier.
- PurrBap includes `file://*/*` content script support so your cat companion stays active when you read local HTML/PDF study files (only when you enable local file access in your browser's extension settings).

## 4. Optional On-Device AI

- **Built-in browser AI:** Runs entirely on-device inside supported browsers. No data is transmitted to external servers.
- **Optional fallback semantic model (`all-MiniLM-L6-v2`):** Strictly opt-in. Nothing is downloaded unless you click Download in Settings. Only the model weights (~23 MB) are fetched from Hugging Face CDN and cached locally in your browser. Zero browsing data or study goals are sent to Hugging Face or any third party. You can delete the cached model at any time in Settings.

## 5. Contact

Questions or privacy concerns can be sent via GitHub Security Advisories at `https://github.com/mebmrauf/purrbap/security` or through [bmrauf.me](https://bmrauf.me).
