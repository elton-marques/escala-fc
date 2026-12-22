# Escala FC

[![CI](https://github.com/elton-marques/escala-fc/actions/workflows/ci.yml/badge.svg)](https://github.com/elton-marques/escala-fc/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)

🇺🇸 **English** · 🇧🇷 [Português (Brasil)](./README.md)

> **Disclaimer:** This is an independent, unofficial tool. Displayed dates are a forecast — when in doubt, always confirm with the company's official schedule.

A free, offline-first, zero-dependency Progressive Web App (PWA) for checking 5×2 workdays, days off, holidays, and personal schedule exceptions directly from your phone.

**Live app:** https://escala.eltonmarques.com

---

## Screenshots

| Home (dark theme) | Calendar (dark theme) | Settings (light theme) |
| :---: | :---: | :---: |
| <img src="./docs/screenshots/inicio-dark.png?raw=true&v=1.2.0" alt="Home screen in dark theme" width="240" /> | <img src="./docs/screenshots/calendario-dark.png?raw=true&v=1.2.0" alt="Monthly calendar in dark theme" width="240" /> | <img src="./docs/screenshots/config-light.png?raw=true&v=1.2.0" alt="Settings screen in light theme" width="240" /> |

## Features (v1.8.0)

- **30 groups with instant search:** on first visit and under **Settings → Group**, users choose from 30 available groups (`D1–D4`, `HP1`, `HP2`, `I1`, `N1–N7`, `Q1–Q4`, `QE1–QE4`, `S`, `W1–W4`, `X`, `Y`, and `Z`) with an instant search filter.
  - **14 full-year cycles:** `D1`, `D4`, `HP1` (4-week), `S` & `N7` (fixed days off), `X`, `Y`, `Z` (3-week), and `N1–N6` (6-week).
  - **16 partial 3-week schedules (`2026-12-14` through `2027-01-03`):** `D2`, `D3`, `HP2`, `I1`, `Q1–Q4`, `QE1–QE4`, and `W1–W4`, capped via `vigenteAte` until week 4 is confirmed (zero fabricated projections).
- **Home dashboard:** today's status (**Work** / **Day off**), current cycle week (or *Fixed days off*), next day off (with consecutive days counter), current month counters (total days off and worked Sundays, with a partial-month note whenever days lack a registered schedule), upcoming 7 days (including holidays), and collapsible **Full cycle** overview.
- **Monthly & annual calendar:** Monday-first monthly grid with interactive horizontal **swipe** gestures across tabs and calendar views, previous/next/Today controls (with swipe animation), period summary (days off and worked Sundays), **common day-off comparison** with another group (persisted locally, showing next common day off and `vigenteAte` warnings in both monthly and annual views), clean color-coded cells without abbreviations, monthly holiday card above the legend, clickable 12-month annual overview, and day details dialog.
- **Appearance selector:** choose between **Dark** (default), **Light**, or **Auto** (follows device system theme) with zero theme flash on load (`tema-init.js`).
- **Personal exceptions & day-off swap:** register **Comp time off** (`folga_banco_horas`), **Holiday off** (`folga_feriado`), **Extra day off** (`folga_extra`), **Extra workday** (`trabalho_extra`), **Vacation** (`ferias`), or **Leave** (`afastamento`) for a single date or date range, plus one-off **day-off swaps** (atomically linking both dates while keeping the rest of the cycle unchanged), automatic grouping of consecutive dates, collapsible past history, conflict detection, and explicit confirmation. *(Custom shift hours and department filters remain in standby in the codebase for future activation.)*
- **Calendar export (`.ics`):** RFC 5545 compliant export for the next **30** or **90 days** with an automatic previous-evening reminder at 19:00 and `vigenteAte` cap warning.
- **Full cycle overview:** available on **Home** and under **Settings → Group → View full cycle**, letting users check their group's repeating weekly day-off pattern at a glance.
- **Backup & privacy:** no login, no backend, no tracking cookies, and no third-party analytics. All user data stays locally in the browser's `localStorage` (`escala-fc:dados`), with atomic JSON backup export and validated import preview.
- **Offline PWA & controlled updates:** optimized custom app icons (`64×64` header mark, `192×192`, `512×512`, `maskable`, and `180×180` Apple touch icon), full offline support after initial precache, installed-app status indicator in Settings, and user-controlled updates via an **"Update available"** banner (plus tap-logo update check) that never wipes local data.

## Architecture & project structure

Built with vanilla HTML, CSS, and native ES Modules — no frameworks, no build step, and zero runtime dependencies.

```text
escala-fc/
  public/
    index.html
    manifest.webmanifest
    sw.js
    _headers
    css/styles.css
    js/
      tema-init.js
      ui.js
      app.js
      motor.js
      storage.js
      ics.js
      views/
        inicio.js
        calendario.js
        excecoes.js
        config.js
    data/
      grupos.json
      feriados.json
    icons/
  tests/
    motor.test.js
    calendario.test.js
    inicio.test.js
    storage.test.js
    ics.test.js
    pwa.test.js
  package.json
  wrangler.jsonc
  CHANGELOG.md
  README.md
  README.en.md
```

## Running tests & local server

Requirements: **Node.js 20+** (tested on Node 24). No `npm install` needed.

```bash
# Run the full test suite (49 tests via node --test)
npm test
```

To run locally over HTTP (required for ES Modules and Service Worker):

```bash
# Using Cloudflare Wrangler
npx wrangler dev

# Or any static server pointing to public/
npx serve public
```

## Adding a new group

Groups are configured declaratively in `public/data/grupos.json` — no changes to the calculation engine or UI views are required.

1. Remove the group from `gruposEmBreve` (if present) and add it to the `grupos` array in `public/data/grupos.json`:

```json
{
  "id": "d1",
  "nome": "D1",
  "categoria": "Masculino",
  "escalas": [
    {
      "vigenteDesde": "2027-01-04",
      "ancora": "2027-01-04",
      "semanas": [
        [3, 7],
        [1, 7],
        [2, 4],
        [2, 3]
      ],
      "entrada": "07:45",
      "saida": "17:39",
      "intervalo": ["11:30", "13:00"]
    }
  ]
}
```

2. Required validation rules:
   - `id`: unique, lowercase identifier (e.g., `d1`, `d4`, `hp1`, `i1`).
   - `vigenteDesde` and `ancora`: valid `YYYY-MM-DD` dates; `ancora` **must be a Monday** and cannot be later than `vigenteDesde`. Optional `vigenteAte` caps the end date of a partial schedule.
   - `semanas`: between 1 and 12 weeks (e.g., 1 for fixed days off, or 3, 4, 6 for rotating cycles); each week lists day-off numbers from `1` (Monday) to `7` (Sunday), with no duplicates.
   - `entrada`, `saida`, and `intervalo`: `HH:mm` format with `entrada < intervalo[0] < intervalo[1] < saida`.
   - To update a group's schedule in the future **without altering historical dates**, append a new version to `escalas` with a later `vigenteDesde` (sorted ascending). You may keep the previous `ancora` to preserve cycle phase.

3. Run `npm test` to validate the configuration before deploying.

## Updating holidays

Holidays live in `public/data/feriados.json`, keyed by `YYYY-MM-DD`:

```json
{
  "2026-12-25": {
    "nome": "Natal",
    "status": "loja_fechada",
    "previsto": false
  }
}
```

- `status`: `"trabalhado"` (store open) or `"loja_fechada"` (store closed).
- `previsto`: required boolean.
  - `previsto: true` (forecast) is informational only and **never modifies the base schedule**.
  - `previsto: false` (confirmed) with `"loja_fechada"` turns the day into a day off (unless overridden by a personal exception).
- After editing, run `npm test` and bump `CACHE_NAME` in `public/sw.js` and `VERSAO_APP` in `public/js/app.js`.

## Deployment (Cloudflare Workers Static Assets)

The project deploys `./public/` as static assets (including `public/_headers` with strict CSP, `X-Frame-Options: DENY`, and `X-Robots-Tag: noindex`) using `wrangler.jsonc`.

```bash
# 1. Authenticate with Cloudflare (first time)
npx wrangler login

# 2. Deploy
npx wrangler deploy
```

> **Reminder:** before deploying a new release, bump `CACHE_NAME` (`public/sw.js`) and `VERSAO_APP` (`public/js/app.js`) so installed clients receive the **"Update available"** prompt.

## Mobile validation checklist

- **Android (Chrome):** open the HTTPS URL, select a group, install via **Install app**, enable airplane mode, and verify full offline navigation across all tabs.
- **iPhone (Safari):** open the HTTPS URL, tap **Share → Add to Home Screen**, launch from the home icon, and verify offline usage.
- **Controlled updates:** after publishing a new version, confirm the **"Update available"** banner appears, reloads once when tapped, and preserves all saved `localStorage` exceptions.

## Roadmap

1. **Complete week 4 for partial groups:** once week 4 is confirmed for `D2`, `D3`, `HP2`, `I1`, `Q1–Q4`, `QE1–QE4`, and `W1–W4`, remove `vigenteAte` to unlock full-year calculations.
2. **Confirm 2027 holidays:** flip `previsto: false` as official announcements are published.
3. **Department & shift-hour options (optional):** re-enable department filtering and custom shift hours once store/department mappings are confirmed.
4. **Daily tasks & demands:** allow users to record tasks or responsibilities for specific dates, integrated into the calendar and daily summary.
5. **Further UI/UX refinement:** ongoing polish based on real team feedback (including refreshed screenshots in `docs/screenshots/`).

## License

Distributed under the [MIT License](./LICENSE).

## Author

Built by [Elton Marques](https://eltonmarques.com).
