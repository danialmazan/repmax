# REPMAX

A fast, minimalist one-repetition maximum (1RM) calculator, built mobile-first for use between sets. It runs as a static app on GitHub Pages at `https://danielalmazan.com/repmax/`: Spanish at `/`, English at `/en/`.

## Development

```sh
npm install
npm run dev       # http://127.0.0.1:5197/repmax/
npm run dev:lan   # same, reachable from a phone on the local network
npm run check     # type-check + unit tests
npm run test:e2e  # Playwright: Chromium + WebKit phones, desktop Chromium
npm run coverage  # math-module coverage
npm run build     # static output in dist/
```

## Structure

- `src/math/` holds pure calculation modules with no DOM access:
  - `formulas.ts`: Epley, Brzycki, Lombardi and their average, expressed as coefficients `1RM = W · c(R)` so the inverse is exactly `W = 1RM / c(R)`. `c(1) = 1` for every method. Repetitions are integers from 1 to 30.
  - `units.ts`: kg/lb conversion (`1 lb = 0.45359237 kg`), 0.25 kg / 0.5 lb grids, and parsing of typed input. It also holds `WeightValue`: the weight is stored in both units with the entered unit as the source, so switching units never drifts.
  - `reps.ts`: clamping and parsing of repetitions.
  - `rounding.ts`: rounding training weights to equipment increments, and the percentage rows.
  - `format.ts`: locale-aware display (ES uses a decimal comma). Values are rounded only here.
- `src/store.ts` is the single source of truth. Every input writes to it and every output subscribes. It persists to `localStorage` (`repmax:v1`) with debounced, validated reads and writes.
- `src/i18n.ts` holds the ES/EN strings. The language is only stored once the user picks one.
- `src/ui/dial.ts` is the vertical dial, built on Pointer Events with transform-only rendering and recycled rows. Its motion maths lives in `src/ui/dial-physics.ts` and is unit-tested:
  - Slow drags move 1 step per 12 px (weight) or 36 px (reps); fast flicks speed up to 4×.
  - Inertia decays exponentially, landing points are worked out up front, and the dial rubber-bands at both ends.
  - A mouse wheel moves one step per notch, and trackpad scrolling is continuous.
  - It works as a keyboard spinbutton.
- `public/fonts/` holds the self-hosted Barlow Condensed (numbers, with tabular figures) and Geist (text). `node tools/copy-fonts.mjs` refreshes them from the pinned packages.
- Layout ([components.css](src/styles/components.css)): phones get one column.
  - **Landscape phones** (≥ 640 px wide, < 600 px tall) put inputs and result side by side.
  - **Desktop** (≥ 900 × 600) keeps the calculator sticky on the left and the tables on the right, and opens the secondary tables on a first visit.
- `tests/unit/` contains the Vitest tests, including WCAG contrast checks for both themes. `tests/e2e/` contains the Playwright tests: dial, entry, tables, layout and fonts, and a check that the page makes no requests to other origins.

## Offline and installing

- `public/manifest.webmanifest` together with `public/icons/` makes the app installable. The icons and `public/share.png` are rendered with the app's own font by `node tools/build-icons.mjs`.
- `src/sw/sw.js` is a template. At build time, the `repmax-sw` plugin in `vite.config.ts` emits `dist/sw.js`, filling in every file to precache and a version taken from their content.
  - Everything is served cache-first, so the app opens instantly on poor gym signal.
  - A new deploy installs in the background, and the page offers "Actualizar"; it never reloads on its own.
  - Only `repmax-*` caches under `/repmax/` are touched.
- `npx playwright test --project=pwa-chromium` builds the app and checks it against `vite preview`: install metadata, precache coverage, offline use in both languages, and update and dismiss.
- `docs/QA.md` is the manual checklist for real devices.

Deployment uses `.github/workflows/pages.yml`, which runs check, then build, then the GitHub Pages artifact.
