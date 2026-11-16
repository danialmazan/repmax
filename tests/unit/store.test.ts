import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STORAGE_KEY,
  createStore,
  defaultState,
  loadState,
  sanitizeState,
  serializeState,
  type StorageLike,
} from '../../src/store.ts';
import { makeWeight } from '../../src/math/units.ts';
import { LOCALES, applyTranslations, methodName, repsLong, t, unitLong } from '../../src/i18n.ts';
import { METHODS } from '../../src/math/formulas.ts';

class MemoryStorage implements StorageLike {
  data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

describe('defaults', () => {
  it('match the first-visit specification', () => {
    const s = defaultState();
    expect(s.weight).toEqual({ kg: 50, lb: 110, source: 'kg' });
    expect(s.reps).toBe(10);
    expect(s.method).toBe('epley');
    expect(s.unit).toBe('kg');
    expect(s.theme).toBe('dark');
    expect(s.lang).toBe('es');
    expect(s.langChosen).toBe(false);
    expect(s.rounding).toEqual({ kg: 2.5, lb: 5 });
    expect(s.open).toEqual({ equiv: false, percent: false, plates: false });
    expect(s.plates).toEqual({ source: 'a', bar: { kg: 20, lb: 45 } });
  });

  it('honour the page language preset', () => {
    expect(defaultState('en').lang).toBe('en');
  });
});

describe('persistence', () => {
  it('round-trips a full state', () => {
    const state = {
      ...defaultState(),
      weight: makeWeight(135, 'lb'),
      reps: 5,
      method: 'brzycki' as const,
      unit: 'lb' as const,
      theme: 'light' as const,
      lang: 'en' as const,
      langChosen: true,
      rounding: { kg: 1.25, lb: null },
      open: { equiv: true, percent: false, plates: true },
      plates: { source: 'oneRm' as const, bar: { kg: 15, lb: 35 } },
    };
    expect(sanitizeState(JSON.parse(serializeState(state)))).toEqual(state);
  });

  it('stores the language only after the user chooses one', () => {
    expect(JSON.parse(serializeState(defaultState('en')))).not.toHaveProperty('lang');
    expect(loadState(new MemoryStorage(), 'en').lang).toBe('en');
    const chosen = { ...defaultState(), lang: 'en' as const, langChosen: true };
    expect(JSON.parse(serializeState(chosen)).lang).toBe('en');
    // A chosen language wins over the page preset.
    expect(sanitizeState(JSON.parse(serializeState(chosen)), 'es').lang).toBe('en');
  });

  it('falls back field by field on corrupt or out-of-range data', () => {
    const s = sanitizeState({
      weight: { kg: 'heavy', source: 'kg' },
      reps: 45,
      method: 'wathan',
      unit: 'stone',
      theme: 'blue',
      lang: 'fr',
      rounding: { kg: 3, lb: 2.5 },
      open: { equiv: 'yes', percent: true },
      plates: { source: 'max', bar: { kg: 17, lb: 35 } },
    });
    expect(s.plates).toEqual({ source: 'a', bar: { kg: 20, lb: 35 } });
    expect(s.weight).toEqual(defaultState().weight);
    expect(s.reps).toBe(10);
    expect(s.method).toBe('epley');
    expect(s.unit).toBe('kg');
    expect(s.theme).toBe('dark');
    expect(s.lang).toBe('es');
    expect(s.rounding).toEqual({ kg: 2.5, lb: 2.5 });
    expect(s.open).toEqual({ equiv: false, percent: true, plates: false });
  });

  it('snaps and clamps stored weights', () => {
    expect(sanitizeState({ weight: { kg: 50.1, source: 'kg' } }).weight.kg).toBe(50);
    expect(sanitizeState({ weight: { kg: 9999, source: 'kg' } }).weight.kg).toBe(500);
    expect(sanitizeState({ weight: { lb: 135, kg: 1, source: 'lb' } }).weight).toEqual(makeWeight(135, 'lb'));
    expect(sanitizeState({ weight: { source: 'lb' } }).weight).toEqual(defaultState().weight);
  });

  it('survives non-object, unparsable and throwing storage', () => {
    expect(sanitizeState(null)).toEqual(defaultState());
    expect(sanitizeState('x')).toEqual(defaultState());
    const bad = new MemoryStorage();
    bad.setItem(STORAGE_KEY, '{not json');
    expect(loadState(bad)).toEqual(defaultState());
    const throwing: StorageLike = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
    };
    expect(loadState(throwing)).toEqual(defaultState());
    expect(loadState(null, 'en')).toEqual(defaultState('en'));
    const store = createStore(defaultState(), throwing, 0);
    expect(() => {
      store.set({ reps: 3 });
      store.flush();
    }).not.toThrow();
  });
});

describe('store', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('notifies subscribers with the previous state', () => {
    const store = createStore(defaultState(), null);
    const listener = vi.fn();
    store.subscribe(listener);
    store.set({ reps: 12 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].reps).toBe(12);
    expect(listener.mock.calls[0][1].reps).toBe(10);
  });

  it('ignores patches that change nothing', () => {
    const store = createStore(defaultState(), null);
    const listener = vi.fn();
    store.subscribe(listener);
    store.set({ reps: 10, unit: 'kg' });
    expect(listener).not.toHaveBeenCalled();
  });

  it('accepts updater functions and unsubscribes', () => {
    const store = createStore(defaultState(), null);
    const listener = vi.fn();
    const off = store.subscribe(listener);
    store.set((s) => ({ reps: s.reps + 1 }));
    off();
    store.set((s) => ({ reps: s.reps + 1 }));
    expect(store.get().reps).toBe(12);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('debounces writes during rapid changes and can flush', () => {
    const storage = new MemoryStorage();
    const spy = vi.spyOn(storage, 'setItem');
    const store = createStore(defaultState(), storage, 250);
    for (let r = 1; r <= 20; r++) store.set({ reps: r });
    expect(spy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(loadState(storage).reps).toBe(20);
    store.set({ reps: 7 });
    store.flush();
    expect(loadState(storage).reps).toBe(7);
    store.flush(); // nothing pending: no extra write
    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe('i18n', () => {
  it('has every string in both languages', () => {
    for (const locale of LOCALES) {
      for (const m of METHODS) expect(methodName(locale, m)).toBeTruthy();
      expect(unitLong(locale, 'kg')).toBeTruthy();
      expect(repsLong(locale, 1)).not.toBe(repsLong(locale, 2));
    }
    expect(t('es', 'result.label')).toBe('1RM estimado');
    expect(t('en', 'result.label')).toBe('Estimated 1RM');
  });

  it('applies translations to marked elements', () => {
    const make = (data: Record<string, string>) => {
      const attrs: Record<string, string> = {};
      return {
        dataset: data,
        textContent: '',
        title: '',
        setAttribute: (k: string, v: string) => (attrs[k] = v),
        attrs,
      };
    };
    const text = make({ i18n: 'input.weight' });
    const label = make({ i18nLabel: 'settings.open' });
    const title = make({ i18nTitle: 'input.edit' });
    const root = {
      querySelectorAll: (sel: string) =>
        sel === '[data-i18n]' ? [text] : sel === '[data-i18n-label]' ? [label] : [title],
    } as unknown as ParentNode;
    applyTranslations(root, 'en');
    expect(text.textContent).toBe('Weight');
    expect(label.attrs['aria-label']).toBe('Settings');
    expect(title.title).toBe('Tap to type');
  });
});

describe('hasStoredField', () => {
  it('tells a stored field from a missing one', async () => {
    const { hasStoredField } = await import('../../src/store.ts');
    const storage = new MemoryStorage();
    expect(hasStoredField(storage, 'open')).toBe(false);
    expect(hasStoredField(null, 'open')).toBe(false);
    storage.setItem(STORAGE_KEY, JSON.stringify({ reps: 5 }));
    expect(hasStoredField(storage, 'open')).toBe(false);
    storage.setItem(STORAGE_KEY, JSON.stringify({ open: { equiv: false } }));
    expect(hasStoredField(storage, 'open')).toBe(true);
    storage.setItem(STORAGE_KEY, '{bad');
    expect(hasStoredField(storage, 'open')).toBe(false);
  });
});
