import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';

import { METHODS, isLessReliable, oneRepMax, type Method } from './math/formulas.ts';
import { formatEstimate, formatNumber, formatWeight, type Locale } from './math/format.ts';
import { LIMITS, STEP, clean, makeWeight, normaliseWeightInput, stepWeight, weightIn, type Unit } from './math/units.ts';
import { clampReps, normaliseRepsInput } from './math/reps.ts';
import { applyTranslations, deviceLocale, methodName, repsLong, t, unitLong } from './i18n.ts';
import { browserStorage, createStore, hasStoredField, loadState, type LiftSet, type State } from './store.ts';
import { Dial } from './ui/dial.ts';
import { openNumericEntry } from './ui/numeric-entry.ts';
import { bindStepper } from './ui/stepper.ts';
import { createDisclosure } from './ui/disclosure.ts';
import { createEquivalentTable, createPercentTable, createRepsTable } from './ui/tables.ts';
import { createPlateCalculator } from './ui/plates.ts';
import { createUpdateToast, registerServiceWorker } from './pwa.ts';
import { MAX_REPS, MIN_REPS } from './math/formulas.ts';

const root = document.documentElement;
const storage = browserStorage();
// The device's language until the user picks one with the ES/EN button.
const loaded = loadState(storage, deviceLocale());
// On a desktop-sized first visit there is room for everything: open the
// secondary tables. Phones keep them collapsed; any later choice is remembered.
if (!hasStoredField(storage, 'open') && matchMedia('(min-width: 900px) and (min-height: 600px)').matches) {
  loaded.open = { equiv: true, percent: true, plates: true };
}
const store = createStore(loaded, storage);

// ── Weight dial index ↔ value ────────────────────────────────────────
const WEIGHT_PX_PER_STEP = 12;
const REPS_PX_PER_STEP = 36;
const DIAL_HEIGHT = 120;
/** Long tick + label every 1 kg (4 × 0.25) or every 2 lb (4 × 0.5). */
const WEIGHT_LABEL_EVERY = 4;

const toIndex = (value: number, unit: Unit): number => Math.round(value / STEP[unit]);
const toValue = (index: number, unit: Unit): number => clean(index * STEP[unit]);
const weightRange = (unit: Unit) => ({ min: toIndex(LIMITS[unit].min, unit), max: toIndex(LIMITS[unit].max, unit) });

// ── Static skeleton ──────────────────────────────────────────────────
const sunIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const moonIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

const minusIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>';
const plusIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

const infoIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6"/><circle cx="12" cy="7.5" r="0.6" fill="currentColor"/></svg>';

const compareIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h15l-4-4M20 16H5l4 4"/></svg>';

/** The REPMAX mark: a loaded barbell, plates in the accent colour. */
const logo =
  '<svg class="logo" viewBox="0 0 24 24" aria-hidden="true"><rect class="logo__bar" x="1" y="11" width="22" height="2" rx="1"/><rect x="4" y="5" width="3" height="14" rx="1"/><rect x="7.6" y="7.5" width="2" height="9" rx="0.8"/><rect x="17" y="5" width="3" height="14" rx="1"/><rect x="14.4" y="7.5" width="2" height="9" rx="0.8"/></svg>';

type Which = 'a' | 'b';
const SETS: readonly Which[] = ['a', 'b'];

/** Weight and reps of set A or B (B falls back to A until it exists). */
const getSet = (s: State, which: Which): LiftSet =>
  which === 'b' && s.b ? s.b : { weight: s.weight, reps: s.reps };
const patchSet = (s: State, which: Which, patch: Partial<LiftSet>): Partial<State> =>
  which === 'a' ? patch : { b: { ...getSet(s, 'b'), ...patch } };

/** One weight card and one reps card, for set A or B. */
const inputCards = (which: Which): string => {
  const badge = `<span class="set-badge set-badge--${which}" data-compare-only>${which.toUpperCase()}</span>`;
  const stepper = (field: string) => `
      <div class="stepper">
        <button type="button" class="stepper__btn" data-step="${which}:${field}:-1" data-i18n-label="input.decrease">${minusIcon}</button>
        <button type="button" class="stepper__btn" data-step="${which}:${field}:1" data-i18n-label="input.increase">${plusIcon}</button>
      </div>`;
  return `
    <div class="card">
      <div class="card__head"><span class="card__title">${badge}<span data-i18n="input.weight"></span></span><span class="card__unit" data-role="unit-label"></span></div>
      <div data-slot="weight-${which}"></div>${stepper('weight')}
    </div>
    <div class="card">
      <div class="card__head"><span class="card__title">${badge}<span data-i18n="input.reps"></span></span></div>
      <div data-slot="reps-${which}"></div>${stepper('reps')}
    </div>`;
};

const app = document.getElementById('app')!;
app.className = 'app';
app.innerHTML = `
  <header class="topbar">
    <h1 class="wordmark"><span class="wordmark__text">REP<span>MAX</span></span>${logo}</h1>
    <div class="topbar__actions">
      <fieldset class="segmented" data-role="unit">
        <legend class="visually-hidden" data-i18n="unit.label"></legend>
        <label><input type="radio" name="unit" value="kg" /><span>kg</span></label>
        <label><input type="radio" name="unit" value="lb" /><span>lb</span></label>
      </fieldset>
      <button type="button" class="icon-btn" data-role="lang"></button>
      <button type="button" class="icon-btn" data-role="theme"></button>
    </div>
  </header>

  <div class="calc">
  <section class="inputs" data-i18n-label="set.a">${inputCards('a')}</section>
  <div class="panel__region compare-region" data-role="compare-region">
    <div class="panel__body">
      <section class="inputs-b" data-i18n-label="set.b">${inputCards('b')}</section>
    </div>
  </div>

  <section class="result">
    <div class="result__head">
      <h2 class="result__label" data-i18n="result.label"></h2>
      <div class="result__tools">
        <button type="button" class="pill-btn" data-role="compare" aria-pressed="false" data-i18n-title="compare.label">${compareIcon}<span data-i18n="compare.toggle"></span></button>
        <button type="button" class="result__info" data-role="info-toggle" aria-controls="info-panel" aria-expanded="false" data-i18n-label="result.info">${infoIcon}</button>
      </div>
    </div>
    <div class="result__value" aria-live="polite" aria-atomic="true">
      <span class="result__set result__set--a">
        <span class="set-badge set-badge--a" data-compare-only>A</span>
        <span class="result__number num" data-role="result"></span><span class="result__unit" data-role="result-unit"></span>
      </span>
      <span class="result__set result__set--b" data-compare-only>
        <span class="set-badge set-badge--b">B</span>
        <span class="result__number num" data-role="result-b"></span><span class="result__unit" data-role="result-unit-b"></span>
      </span>
      <span class="result__hint" data-role="hint" data-i18n="result.lessReliable" hidden></span>
    </div>
    <p class="result__diff" data-role="diff" data-compare-only></p>
    <fieldset class="segmented method" data-role="method">
      <legend class="visually-hidden" data-i18n="method.label"></legend>
      ${METHODS.map((m) => `<label><input type="radio" name="method" value="${m}" /><span data-method="${m}"></span></label>`).join('')}
    </fieldset>
    <div class="panel__region info" id="info-panel">
      <div class="panel__body">
        <div class="info__content" data-role="info"></div>
      </div>
    </div>
  </section>
  </div>

  <div class="tables" data-slot="tables"></div>

  <footer class="footer">
    <a class="footer__link" href="https://danielalmazan.com/">danielalmazan.com</a>
    <span class="footer__brand" aria-hidden="true"><span class="wordmark__text">REP<span>MAX</span></span>${logo}</span>
  </footer>
`;

const $ = <T extends Element>(selector: string): T => app.querySelector<T>(selector)!;

// ── Dials ────────────────────────────────────────────────────────────
const initial = store.get();
const unitNow = (): Unit => store.get().unit;
const locale = (): Locale => store.get().lang;
const setLabel = (which: Which, text: string): string =>
  store.get().compare ? `${text} ${which.toUpperCase()}` : text;

const weightText = (i: number): string => formatWeight(toValue(i, unitNow()), locale());
const weightAria = (i: number): string => `${weightText(i)} ${unitLong(locale(), unitNow())}`;
const repsAria = (i: number): string => `${i} ${repsLong(locale(), i)}`;

function createDials(which: Which): { weight: Dial; reps: Dial } {
  const start = getSet(initial, which);
  const suffix = which === 'a' ? '' : '-b';
  const weight: Dial = new Dial({
    ...weightRange(initial.unit),
    value: toIndex(weightIn(start.weight, initial.unit), initial.unit),
    pxPerStep: WEIGHT_PX_PER_STEP,
    labelEvery: WEIGHT_LABEL_EVERY,
    height: DIAL_HEIGHT,
    className: `dial--weight${suffix}`,
    toValue: (i) => toValue(i, unitNow()),
    format: weightText,
    ariaText: weightAria,
    onChange: (i) => store.set((s) => patchSet(s, which, { weight: makeWeight(toValue(i, s.unit), s.unit) })),
    onTap: () => {
      const s = store.get();
      openNumericEntry(weight, {
        value: formatWeight(weightIn(getSet(s, which).weight, s.unit), s.lang),
        inputMode: 'decimal',
        label: `${setLabel(which, t(s.lang, 'input.weight'))} (${s.unit})`,
        commit: (text) => {
          const unit = store.get().unit;
          const value = normaliseWeightInput(text, unit);
          if (value === null) return false;
          store.set((st) => patchSet(st, which, { weight: makeWeight(value, unit) }));
          return true;
        },
      });
    },
  });
  const reps: Dial = new Dial({
    min: MIN_REPS,
    max: MAX_REPS,
    value: start.reps,
    pxPerStep: REPS_PX_PER_STEP,
    labelEvery: 1,
    height: DIAL_HEIGHT,
    className: `dial--reps${suffix}`,
    toValue: (i) => i,
    format: (i) => String(i),
    ariaText: repsAria,
    onChange: (i) => store.set((s) => patchSet(s, which, { reps: i })),
    onTap: () => {
      const s = store.get();
      openNumericEntry(reps, {
        value: String(getSet(s, which).reps),
        inputMode: 'numeric',
        label: setLabel(which, t(s.lang, 'input.repsLong')),
        commit: (text) => {
          const value = normaliseRepsInput(text);
          if (value === null) return false;
          store.set((st) => patchSet(st, which, { reps: value }));
          return true;
        },
      });
    },
  });
  weight.el.dataset.kind = 'weight';
  reps.el.dataset.kind = 'reps';
  $(`[data-slot="weight-${which}"]`).replaceWith(weight.el);
  $(`[data-slot="reps-${which}"]`).replaceWith(reps.el);
  return { weight, reps };
}

const dials: Record<Which, { weight: Dial; reps: Dial }> = { a: createDials('a'), b: createDials('b') };

// ── Controls ─────────────────────────────────────────────────────────
app.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((button) => {
  const [which, field, dir] = button.dataset.step!.split(':') as [Which, string, string];
  const delta = Number(dir);
  bindStepper(button, () =>
    store.set((s) => {
      const set = getSet(s, which);
      return patchSet(
        s,
        which,
        field === 'weight' ? { weight: stepWeight(set.weight, s.unit, delta) } : { reps: clampReps(set.reps + delta) },
      );
    }),
  );
});

$('[data-role="compare"]').addEventListener('click', () => {
  store.set((s) => ({ compare: !s.compare, b: s.b ?? { weight: s.weight, reps: s.reps } }));
});

// ── Tables ───────────────────────────────────────────────────────────
const repsTableView = createRepsTable();
const equivView = createEquivalentTable();
const percentView = createPercentTable(store);
const equivPanel = createDisclosure({
  className: 'panel--equiv',
  open: initial.open.equiv,
  onToggle: (open) => store.set((s) => ({ open: { ...s.open, equiv: open } })),
});
const percentPanel = createDisclosure({
  className: 'panel--percent',
  open: initial.open.percent,
  onToggle: (open) => store.set((s) => ({ open: { ...s.open, percent: open } })),
});
const platesView = createPlateCalculator(store);
const platesPanel = createDisclosure({
  className: 'panel--plates',
  open: initial.open.plates,
  onToggle: (open) => store.set((s) => ({ open: { ...s.open, plates: open } })),
});
equivPanel.body.append(equivView.el);
percentPanel.body.append(percentView.el);
platesPanel.body.append(platesView.el);
$('[data-slot="tables"]').append(repsTableView.el, equivPanel.el, percentPanel.el, platesPanel.el);

const infoToggle = $<HTMLButtonElement>('[data-role="info-toggle"]');
infoToggle.addEventListener('click', () => {
  const open = infoToggle.getAttribute('aria-expanded') !== 'true';
  infoToggle.setAttribute('aria-expanded', String(open));
  $('#info-panel').classList.toggle('is-open', open);
});

function renderInfo(lang: Locale): void {
  const W = lang === 'es' ? 'P' : 'W';
  const formula = (name: string, body: string) => `<dt>${name}</dt><dd class="num">1RM = ${body}</dd>`;
  $('[data-role="info"]').innerHTML = `
    <h3>${t(lang, 'info.formulas')}</h3>
    <dl class="formulas">
      ${formula('Epley', `${W} × (1 + R / 30)`)}
      ${formula('Brzycki', `${W} × 36 / (37 − R)`)}
      ${formula('Lombardi', `${W} × R<sup>${formatNumber(0.1, lang, 1)}</sup>`)}
    </dl>
    <p class="info__small">${t(lang, 'info.weightReps')}</p>
    <p>${t(lang, 'info.average')}</p>
    <p>${t(lang, 'info.single')}</p>
    <h3>${t(lang, 'info.limits')}</h3>
    <ul>
      <li>${t(lang, 'info.limit1')}</li>
      <li>${t(lang, 'info.limit2')}</li>
      <li>${t(lang, 'info.limit3')}</li>
    </ul>`;
}

$('[data-role="unit"]').addEventListener('change', (e) => {
  const unit = (e.target as HTMLInputElement).value as Unit;
  store.set({ unit });
});

$('[data-role="method"]').addEventListener('change', (e) => {
  store.set({ method: (e.target as HTMLInputElement).value as Method });
});

$('[data-role="lang"]').addEventListener('click', () => {
  store.set((s) => ({ lang: s.lang === 'es' ? 'en' : 'es', langChosen: true }));
});

$('[data-role="theme"]').addEventListener('click', () => {
  store.set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' }));
});

// ── Rendering ────────────────────────────────────────────────────────
const MINUS = '\u2212';

/** "+3,3 kg (+4,8 %)": B relative to A, in the display unit. */
function formatDiff(a: number, b: number, s: State): string {
  const diff = b - a;
  const sign = Math.abs(diff) < 0.05 ? '±' : diff > 0 ? '+' : MINUS;
  const pct = (Math.abs(diff) / a) * 100;
  const space = s.lang === 'es' ? '\u00a0' : '';
  return `${sign}${formatEstimate(Math.abs(diff), s.lang)} ${s.unit} (${sign}${formatNumber(pct, s.lang, 1)}${space}%)`;
}

function renderResult(s: State): void {
  const oneRmA = oneRepMax(weightIn(s.weight, s.unit), s.reps, s.method);
  $('[data-role="result"]').textContent = formatEstimate(oneRmA, s.lang);
  $('[data-role="result-unit"]').textContent = s.unit;
  let reliable = !isLessReliable(s.reps);
  if (s.compare && s.b) {
    const oneRmB = oneRepMax(weightIn(s.b.weight, s.unit), s.b.reps, s.method);
    $('[data-role="result-b"]').textContent = formatEstimate(oneRmB, s.lang);
    $('[data-role="result-unit-b"]').textContent = s.unit;
    $('[data-role="diff"]').textContent = `${t(s.lang, 'compare.diff')}: ${formatDiff(oneRmA, oneRmB, s)}`;
    reliable = reliable && !isLessReliable(s.b.reps);
  }
  $<HTMLElement>('[data-role="hint"]').hidden = reliable;
  repsTableView.render(s);
  equivView.render(s);
  percentView.render(s);
  platesView.render(s);
}

/** Dims a ± button at its limit (kept enabled so a held press is never cut off). */
function renderLimits(s: State): void {
  const atLimit: Record<string, boolean> = {};
  for (const which of SETS) {
    const set = getSet(s, which);
    const w = weightIn(set.weight, s.unit);
    atLimit[`${which}:weight:-1`] = w <= LIMITS[s.unit].min;
    atLimit[`${which}:weight:1`] = w >= LIMITS[s.unit].max;
    atLimit[`${which}:reps:-1`] = set.reps <= MIN_REPS;
    atLimit[`${which}:reps:1`] = set.reps >= MAX_REPS;
  }
  app.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) => {
    b.classList.toggle('is-limit', atLimit[b.dataset.step!]);
  });
}

function renderChrome(s: State): void {
  root.lang = s.lang;
  root.dataset.theme = s.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', s.theme === 'dark' ? '#0B0B0B' : '#FAFAF7');
  applyTranslations(app, s.lang);
  app.querySelectorAll<HTMLElement>('[data-method]').forEach((el) => {
    el.textContent = methodName(s.lang, el.dataset.method as Method);
  });
  $<HTMLInputElement>(`input[name="unit"][value="${s.unit}"]`).checked = true;
  $<HTMLInputElement>(`input[name="method"][value="${s.method}"]`).checked = true;
  app.querySelectorAll('[data-role="unit-label"]').forEach((el) => (el.textContent = s.unit));
  app.classList.toggle('is-compare', s.compare);
  $('[data-role="compare-region"]').classList.toggle('is-open', s.compare);
  $('[data-role="compare"]').setAttribute('aria-pressed', String(s.compare));
  const langBtn = $<HTMLButtonElement>('[data-role="lang"]');
  langBtn.textContent = s.lang === 'es' ? 'EN' : 'ES';
  langBtn.setAttribute('aria-label', `${t(s.lang, 'settings.language')}: ${s.lang === 'es' ? 'English' : 'Español'}`);
  const themeBtn = $<HTMLButtonElement>('[data-role="theme"]');
  themeBtn.innerHTML = s.theme === 'dark' ? sunIcon : moonIcon;
  themeBtn.setAttribute('aria-label', `${t(s.lang, 'settings.theme')}: ${t(s.lang, s.theme === 'dark' ? 'settings.light' : 'settings.dark')}`);
  equivPanel.title.textContent = equivView.title(s.lang);
  percentPanel.title.textContent = percentView.title(s.lang);
  platesPanel.title.textContent = platesView.title(s.lang);
  for (const which of SETS) {
    dials[which].weight.setLabel(`${setLabel(which, t(s.lang, 'input.weight'))} (${s.unit})`);
    dials[which].reps.setLabel(setLabel(which, t(s.lang, 'input.repsLong')));
  }
}

store.subscribe((s, prev) => {
  for (const which of SETS) {
    const set = getSet(s, which);
    const before = getSet(prev, which);
    const { weight, reps } = dials[which];
    if (s.unit !== prev.unit) {
      const { min, max } = weightRange(s.unit);
      weight.setRange(min, max, toIndex(weightIn(set.weight, s.unit), s.unit));
    } else if (set.weight !== before.weight) {
      weight.setIndex(toIndex(weightIn(set.weight, s.unit), s.unit));
    }
    if (set.reps !== before.reps) reps.setIndex(set.reps);
    if (s.lang !== prev.lang) {
      weight.setFormat(weightText, weightAria);
      reps.setFormat(String, repsAria);
    }
  }
  if (s.lang !== prev.lang) renderInfo(s.lang);
  if (
    s.lang !== prev.lang ||
    s.theme !== prev.theme ||
    s.unit !== prev.unit ||
    s.method !== prev.method ||
    s.compare !== prev.compare
  ) {
    renderChrome(s);
  }
  renderResult(s);
  renderLimits(s);
  if (s.method !== prev.method) {
    flash($('[data-role="result"]'));
    if (s.compare) flash($('[data-role="result-b"]'));
  }
});

/** Restarts the short "new value" animation on an element. */
function flash(node: HTMLElement): void {
  node.classList.remove('is-flash');
  void node.offsetWidth;
  node.classList.add('is-flash');
}

renderInfo(initial.lang);
renderChrome(initial);
renderResult(initial);
renderLimits(initial);

// ── Behaviour around the layout ──────────────────────────────────────

// Focus rings only for keyboard use: a tap or click never leaves a frame.
addEventListener('pointerdown', () => (root.dataset.modality = 'pointer'), true);
addEventListener(
  'keydown',
  (e) => {
    if (!e.metaKey && !e.ctrlKey) root.dataset.modality = 'keyboard';
  },
  true,
);

// The phone header stays pinned; a hairline appears once content scrolls under it.
const topbar = $<HTMLElement>('.topbar');
const markScrolled = (): void => {
  topbar.classList.toggle('is-scrolled', scrollY > 2);
};
addEventListener('scroll', markScrolled, { passive: true });
markScrolled();

// Desktop: the calculator column is sticky. When it is taller than the
// window (formula info open, comparison on) it scrolls with the page until
// its bottom is in view, and only then sticks.
const calc = $<HTMLElement>('.calc');
const STICKY_GAP = 16;
const placeCalc = (): void => {
  calc.style.setProperty('--calc-top', `${Math.min(STICKY_GAP, innerHeight - calc.offsetHeight - STICKY_GAP)}px`);
};
if (typeof ResizeObserver === 'function') new ResizeObserver(placeCalc).observe(calc);
addEventListener('resize', placeCalc);
placeCalc();

// Persist promptly when the page is hidden or closed (debounced otherwise).
addEventListener('pagehide', () => store.flush());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') store.flush();
});

// Offline support (production builds only; the dev server has no worker).
if (import.meta.env.PROD) {
  registerServiceWorker(
    createUpdateToast(() => {
      const lang = store.get().lang;
      return { message: t(lang, 'update.available'), action: t(lang, 'update.action'), dismiss: t(lang, 'update.dismiss') };
    }),
    import.meta.env.BASE_URL,
  );
}
