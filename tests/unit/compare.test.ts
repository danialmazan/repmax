import { describe, expect, it } from 'vitest';
import { deviceLocale } from '../../src/i18n.ts';
import { oneRepMax } from '../../src/math/formulas.ts';
import { REPS_TABLE_ROWS, compareRepsTable } from '../../src/math/tables.ts';
import { makeWeight } from '../../src/math/units.ts';
import { sanitizeState, serializeState } from '../../src/store.ts';

describe('deviceLocale', () => {
  it('uses the first Spanish or English preference', () => {
    expect(deviceLocale(['es-ES'])).toBe('es');
    expect(deviceLocale(['es-419', 'en'])).toBe('es');
    expect(deviceLocale(['EN-gb'])).toBe('en');
    expect(deviceLocale(['ca-ES', 'es-ES', 'en'])).toBe('es');
    expect(deviceLocale(['fr-FR', 'en-US'])).toBe('en');
  });

  it('falls back to English for any other language or none', () => {
    expect(deviceLocale(['de-DE'])).toBe('en');
    expect(deviceLocale([])).toBe('en');
  });
});

describe('compareRepsTable', () => {
  const reps = (rows: ReturnType<typeof compareRepsTable>) => rows.map((r) => (r.gap ? null : r.reps));

  it('always has the same number of rows', () => {
    for (let a = 1; a <= 30; a++) {
      for (let b = 1; b <= 30; b++) expect(compareRepsTable(50, a, 40, b, 'epley')).toHaveLength(REPS_TABLE_ROWS);
    }
  });

  it('centres one window between close rep counts and marks both sets', () => {
    const rows = compareRepsTable(50, 10, 60, 5, 'epley');
    expect(reps(rows)).toEqual([5, 6, 7, 8, 9, 10, 11]);
    const a = rows.find((r) => !r.gap && r.currentA);
    const b = rows.find((r) => !r.gap && r.currentB);
    expect(a).toMatchObject({ reps: 10, a: oneRepMax(50, 10, 'epley') });
    expect(b).toMatchObject({ reps: 5, b: oneRepMax(60, 5, 'epley') });
  });

  it('marks one row twice when both sets have the same reps', () => {
    const rows = compareRepsTable(50, 8, 55, 8, 'brzycki');
    expect(reps(rows)).toEqual([5, 6, 7, 8, 9, 10, 11]);
    expect(rows.filter((r) => !r.gap && r.currentA && r.currentB)).toHaveLength(1);
  });

  it('splits far-apart rep counts into two groups with a gap', () => {
    expect(reps(compareRepsTable(50, 3, 40, 20, 'epley'))).toEqual([2, 3, 4, null, 19, 20, 21]);
    expect(reps(compareRepsTable(50, 30, 40, 1, 'epley'))).toEqual([1, 2, 3, null, 28, 29, 30]);
  });

  it('keeps both rep counts visible at every combination', () => {
    for (let a = 1; a <= 30; a++) {
      for (let b = 1; b <= 30; b++) {
        const shown = reps(compareRepsTable(50, a, 40, b, 'epley'));
        expect(shown).toContain(a);
        expect(shown).toContain(b);
      }
    }
  });
});

describe('stored comparison', () => {
  it('is off with no set B by default', () => {
    expect(sanitizeState({})).toMatchObject({ compare: false, b: null });
  });

  it('round-trips set B', () => {
    const state = { ...sanitizeState({}), compare: true, b: { weight: makeWeight(62.5, 'kg'), reps: 6 } };
    expect(sanitizeState(JSON.parse(serializeState(state)))).toEqual(state);
  });

  it('rejects a broken set B, copying set A when comparison is on', () => {
    expect(sanitizeState({ b: { weight: 'x', reps: 5 } }).b).toBeNull();
    expect(sanitizeState({ b: { weight: { kg: 60, lb: 132.5, source: 'kg' }, reps: 99 } }).b).toBeNull();
    const s = sanitizeState({ compare: true, reps: 7, b: null });
    expect(s.b).toEqual({ weight: s.weight, reps: 7 });
  });
});
