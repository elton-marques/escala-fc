# Escala FC

[![CI](https://github.com/elton-marques/escala-fc/actions/workflows/ci.yml/badge.svg)](https://github.com/elton-marques/escala-fc/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)

🇺🇸 **English** · 🇧🇷 [Português (Brasil)](./README.md)

> **Disclaimer:** This is an independent, unofficial tool. Displayed dates are a forecast — when in doubt, always confirm with the company's official schedule.

A free, offline-first, zero-dependency Progressive Web App (PWA) for Loss Prevention team members to check workdays, days off, holidays, and personal schedule exceptions directly from their phones.

**Live app:** https://escala.eltonmarques.com

---

## Screenshots

| Home (dark theme) | Calendar (dark theme) | Settings (light theme) |
| :---: | :---: | :---: |
| <img src="./docs/screenshots/inicio-dark.png?raw=true&v=1.2.0" alt="Home screen in dark theme" width="240" /> | <img src="./docs/screenshots/calendario-dark.png?raw=true&v=1.2.0" alt="Monthly calendar in dark theme" width="240" /> | <img src="./docs/screenshots/config-light.png?raw=true&v=1.2.0" alt="Settings screen in light theme" width="240" /> |

## Features (v1.2.0)

- **Guided first-run setup:** on first visit, users choose their primary shift (**Opening** or **Closing**) and group (**Men: D1–D4** and **Women: HP1, HP2, I1** — with **D4** active and the others listed as *Coming soon*), followed by a PWA install prompt.
- **Home dashboard:** today's status (with shift and break hours on workdays), selected group and current cycle week (1–4), next day off, upcoming 7 days (including holidays), and current month counters (total days off and worked Sundays, with a partial-month note when the schedule starts mid-month).
- **Monthly & annual calendar:** Monday-first monthly grid with interactive horizontal **swipe** gestures across tabs and calendar views, previous/next/Today controls, clean color-coded cells without abbreviations (box and number colors distinguish days off, Sundays, confirmed/forecast/day-off holidays, personal exceptions, and Today), monthly holiday card above the legend, clickable 12-month annual overview, and day details dialog.
- **Appearance selector:** choose between **Dark** (default), **Light**, or **Auto** (follows device system theme).
- **Exceptions & day-off swaps:** register `folga_extra` (extra day off), `trabalho_extra` (extra workday), `ferias` (vacation), or `afastamento` (leave) for a single date or date range, with conflict detection and explicit confirmation, plus atomic linked day-off swaps (`trocaId`) with paired editing and deletion.
- **Custom shift hours:** under **Settings → My hours**, one-tap switch between **Opening** (`07:45–17:39`, Sundays/holidays `08:45–18:19` with `12:00–13:10` break) and **Closing** (`11:00–20:54`), plus a preset for **Mid-shift** (`09:00–18:54`) and manual editing of start, end, and break times.
- **Backup & privacy:** no login, no backend, no tracking cookies, and no third-party analytics. All user data stays locally in the browser's `localStorage` (`escala-fc:dados`), with atomic JSON backup export and validated import preview.
- **Offline PWA & controlled updates:** custom app icons (`192×192`, `512×512`, `maskable`, and `180×180` Apple touch icon), full offline support after initial precache, and user-controlled updates via an **"Update available"** banner that never wipes local data.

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
      app.js
      motor.js
      storage.js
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
# Run the full test suite (39 tests via node --test)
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
   - `vigenteDesde` and `ancora`: valid `YYYY-MM-DD` dates; `ancora` **must be a Monday** and cannot be later than `vigenteDesde`.
   - `semanas`: exactly 4 weeks; each week lists day-off numbers from `1` (Monday) to `7` (Sunday), with no duplicates.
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

- **Android (Chrome):** open the HTTPS URL, select shift and group, install via **Install app**, enable airplane mode, and verify full offline navigation across all tabs.
- **iPhone (Safari):** open the HTTPS URL, tap **Share → Add to Home Screen**, launch from the home icon, and verify offline usage.
- **Controlled updates:** after publishing a new version, confirm the **"Update available"** banner appears, reloads once when tapped, and preserves all saved `localStorage` exceptions.

## Roadmap

1. **Additional confirmed groups:** add official schedules for **D1–D3** (Men) and **HP1, HP2, I1** (Women) in `public/data/grupos.json`, plus confirmed Sunday/holiday **Closing** hours.
2. **Expanded individual schedule management:** evolve shift and schedule options for different team/department needs.
3. **Daily tasks & demands:** allow users to record tasks or responsibilities for specific dates, integrated into the calendar and daily summary.
4. **`.ics` export (Google Calendar):** export cycle days off as an `.ics` file for native calendar reminders.
5. **Further UI/UX refinement:** dedicated visual polish pass based on real team feedback.

## License

Distributed under the [MIT License](./LICENSE).

## Author

Built by [Elton Marques](https://eltonmarques.com).
