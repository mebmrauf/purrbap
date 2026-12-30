# Contributing to PurrBap

Thank you for helping improve PurrBap. Contributions of bug fixes, site adapters, cat artwork, translations, tests, and documentation are welcome.

## Development Setup

Requirements: Node.js 20 or newer and npm.

```bash
git clone https://github.com/mebmrauf/purrbap.git
cd purrbap
npm install
npm run typecheck
npm test
npm run build
```

Load the generated `dist/` directory in `chrome://extensions` (or `edge://extensions` / `brave://extensions`) with **Developer mode** enabled to test your changes live.

## Branch & Pull Request Workflow

- `main` is protected. Always create a branch from `main` (for example `feat/my-feature`, `fix/youtube-bug`, or `docs/update-guide`).
- Keep pull requests focused on a single concern.
- Ensure CI passes (`typecheck`, `test`, `build`, and text hygiene checks).
- Merged branches are automatically deleted.

## Core Design Rules

1. **Zero external APIs and zero telemetry:** PurrBap must work offline with no shared API keys, remote backends, or tracking.
2. **Privacy first:** Never read or store passwords, cookies, form values, emails, or keystroke characters.
3. **Device friendly:** Content scripts stay lightweight inside a closed Shadow DOM, pause animations on hidden tabs, and never bundle ML/ONNX runtimes. Heavy optional models belong strictly in the singleton Offscreen Document.
4. **UI copy style:** Use inline SVG icons and illustrations instead of emojis, and avoid em dashes or double-hyphen prose dashes in UI text and docs.
5. **Strict TypeScript and tests:** Keep `npm run typecheck` clean and add Vitest unit tests under `tests/` for classifier, state machine, or utility changes.

## Project Layout

- `src/shared/`: types, constants, storage wrappers, cat SVG profiles, goal suggester.
- `src/background/`: MV3 service worker, state machine, 3-tier classifier, offscreen manager.
- `src/content/`: isolated Shadow DOM cat overlay, Focus Lens CSS, metadata reader, Web Audio SFX.
- `src/offscreen/`: singleton sandbox for procedural ambient audio and opt-in semantic embeddings.
- `src/popup/`, `src/options/`, `src/pages/`: extension UI surfaces and standalone Focus Tab.
- `tests/`: Vitest unit test suites.

## Reporting Bugs & Suggesting Features

Use the GitHub issue templates so reports include browser, OS, and reproduction steps. For security or privacy issues, please follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
