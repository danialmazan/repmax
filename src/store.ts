// Single source of truth for the calculator, persisted to localStorage.
// Every input method (dial, ± buttons, typed entry) writes here and every
// output subscribes, so the inputs can never disagree.

import { DEFAULT_METHOD, isMethod, isValidReps, type Method } from './math/formulas.ts';
import type { Locale } from './math/format.ts';
import { DEFAULT_REPS } from './math/reps.ts';
import { DEFAULT_ROUNDING, isIncrement, type Increment } from './math/rounding.ts';
import { DEFAULT_WEIGHT_KG, isUnit, makeWeight, type Unit, type WeightValue } from './math/units.ts';
import { DEFAULT_BAR, isBar } from './math/plates.ts';
import { DEFAULT_LOCALE, isLocale } from './i18n.ts';

export type Theme = 'dark' | 'light';

/** What the plate calculator loads: set A or B, or the estimated 1RM. */
export type PlateSource = 'a' | 'b' | 'oneRm';
const isPlateSource = (v: unknown): v is PlateSource => v === 'a' || v === 'b' || v === 'oneRm';

/** One weight × reps combination. */
export interface LiftSet {
  weight: WeightValue;
  reps: number;
}

export interface State {
  weight: WeightValue;
  reps: number;
  method: Method;
  unit: Unit;
  theme: Theme;
  /** Effective interface language. */
  lang: Locale;
  /** True once the user has picked a language; only then is it stored. */
  langChosen: boolean;
  rounding: Record<Unit, Increment>;
  open: { equiv: boolean; percent: boolean; plates: boolean };
  plates: { source: PlateSource; bar: Record<Unit, number> };
  /** Comparison mode: a second set (B) next to the main one (A). */
  compare: boolean;
  /** Set B; kept while comparison is off so it comes back as it was. */
  b: LiftSet | null;
}

export const STORAGE_KEY = 'repmax:v1';

export function defaultState(presetLang: Locale = DEFAULT_LOCALE): State {
  return {
    weight: makeWeight(DEFAULT_WEIGHT_KG, 'kg'),
    reps: DEFAULT_REPS,
    method: DEFAULT_METHOD,
    unit: 'kg',
    theme: 'dark',
    lang: presetLang,
    langChosen: false,
    rounding: { ...DEFAULT_ROUNDING },
    open: { equiv: false, percent: false, plates: false },
    plates: { source: 'a', bar: { ...DEFAULT_BAR } },
    compare: false,
    b: null,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function sanitizeWeight<F>(raw: unknown, fallback: F): WeightValue | F {
  if (!isRecord(raw) || !isUnit(raw.source)) return fallback;
  const entered = raw[raw.source];
  if (typeof entered !== 'number' || !Number.isFinite(entered)) return fallback;
  // Rebuild from the entered figure: deterministic, so a valid record comes
  // back identical, and a hand-edited one becomes consistent and on-grid.
  return makeWeight(entered, raw.source);
}

function sanitizeSet(raw: unknown): LiftSet | null {
  if (!isRecord(raw) || typeof raw.reps !== 'number' || !isValidReps(raw.reps)) return null;
  const weight = sanitizeWeight(raw.weight, null);
  return weight ? { weight, reps: raw.reps } : null;
}

/** Validates anything read from storage, falling back field by field. */
export function sanitizeState(raw: unknown, presetLang: Locale = DEFAULT_LOCALE): State {
  const base = defaultState(presetLang);
  if (!isRecord(raw)) return base;
  const rounding = isRecord(raw.rounding) ? raw.rounding : {};
  const open = isRecord(raw.open) ? raw.open : {};
  const langChosen = isLocale(raw.lang);
  const weight = sanitizeWeight(raw.weight, base.weight);
  const reps = typeof raw.reps === 'number' && isValidReps(raw.reps) ? raw.reps : base.reps;
  const compare = raw.compare === true;
  const plates = isRecord(raw.plates) ? raw.plates : {};
  const bar = isRecord(plates.bar) ? plates.bar : {};
  return {
    weight,
    reps,
    method: isMethod(raw.method) ? raw.method : base.method,
    unit: isUnit(raw.unit) ? raw.unit : base.unit,
    theme: raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : base.theme,
    lang: langChosen ? (raw.lang as Locale) : base.lang,
    langChosen,
    rounding: {
      kg: isIncrement(rounding.kg, 'kg') ? rounding.kg : base.rounding.kg,
      lb: isIncrement(rounding.lb, 'lb') ? rounding.lb : base.rounding.lb,
    },
    open: {
      equiv: typeof open.equiv === 'boolean' ? open.equiv : base.open.equiv,
      percent: typeof open.percent === 'boolean' ? open.percent : base.open.percent,
      plates: typeof open.plates === 'boolean' ? open.plates : base.open.plates,
    },
    plates: {
      source: isPlateSource(plates.source) ? plates.source : base.plates.source,
      bar: { kg: isBar(bar.kg, 'kg') ? bar.kg : DEFAULT_BAR.kg, lb: isBar(bar.lb, 'lb') ? bar.lb : DEFAULT_BAR.lb },
    },
    compare,
    b: sanitizeSet(raw.b) ?? (compare ? { weight, reps } : null),
  };
}

/** The persisted shape: the language is only stored once chosen. */
export function serializeState(state: State): string {
  const { langChosen, lang, ...rest } = state;
  return JSON.stringify(langChosen ? { ...rest, lang } : rest);
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** localStorage, or null where it is unavailable (private mode, blocked storage). */
export function browserStorage(): StorageLike | null {
  try {
    const s = window.localStorage;
    const probe = '__repmax_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export function loadState(storage: StorageLike | null, presetLang: Locale = DEFAULT_LOCALE): State {
  if (!storage) return defaultState(presetLang);
  try {
    const text = storage.getItem(STORAGE_KEY);
    return sanitizeState(text ? JSON.parse(text) : null, presetLang);
  } catch {
    return defaultState(presetLang);
  }
}

/** Whether the stored record has `field` (e.g. to tell "never chosen" from a default). */
export function hasStoredField(storage: StorageLike | null, field: string): boolean {
  if (!storage) return false;
  try {
    const raw: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
    return isRecord(raw) && field in raw;
  } catch {
    return false;
  }
}

export type Listener = (state: State, previous: State) => void;

export interface Store {
  get(): State;
  set(patch: Partial<State> | ((state: State) => Partial<State>)): void;
  subscribe(listener: Listener): () => void;
  /** Writes any pending change to storage immediately. */
  flush(): void;
}

export function createStore(initial: State, storage: StorageLike | null, saveDelayMs = 250): Store {
  let state = initial;
  const listeners = new Set<Listener>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const save = (): void => {
    timer = null;
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, serializeState(state));
    } catch {
      // Quota or privacy errors: the app keeps working without persistence.
    }
  };

  return {
    get: () => state,
    set(patch) {
      const changes = typeof patch === 'function' ? patch(state) : patch;
      const previous = state;
      const next = { ...state, ...changes };
      const changed = (Object.keys(changes) as (keyof State)[]).some((k) => next[k] !== previous[k]);
      if (!changed) return;
      state = next;
      listeners.forEach((listener) => listener(state, previous));
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(save, saveDelayMs);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    flush() {
      if (timer !== null) {
        clearTimeout(timer);
        save();
      }
    },
  };
}
