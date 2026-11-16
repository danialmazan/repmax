import { describe, expect, it } from 'vitest';
import {
  METHODS,
  MAX_REPS,
  MIN_REPS,
  coefficient,
  equivalentTargets,
  isLessReliable,
  isMethod,
  isValidReps,
  oneRepMax,
  repWindow,
  weightForReps,
} from '../../src/math/formulas.ts';

const allReps = Array.from({ length: MAX_REPS }, (_, i) => i + 1);

describe('oneRepMax', () => {
  it('returns the lifted weight exactly for a single repetition, for every method', () => {
    for (const m of METHODS) {
      expect(oneRepMax(50, 1, m)).toBe(50);
      expect(oneRepMax(137.25, 1, m)).toBe(137.25);
      expect(coefficient(1, m)).toBe(1);
    }
  });

  it('matches hand-computed values for 50 kg × 10', () => {
    expect(oneRepMax(50, 10, 'epley')).toBeCloseTo(66.6667, 4);
    expect(oneRepMax(50, 10, 'brzycki')).toBeCloseTo(66.6667, 4);
    expect(oneRepMax(50, 10, 'lombardi')).toBeCloseTo(62.9463, 4);
    expect(oneRepMax(50, 10, 'average')).toBeCloseTo(66.6667, 4);
  });

  it('distinguishes methods for 50 kg × 5', () => {
    expect(oneRepMax(50, 5, 'epley')).toBeCloseTo(58.3333, 4);
    expect(oneRepMax(50, 5, 'brzycki')).toBeCloseTo(56.25, 10);
    expect(oneRepMax(50, 5, 'lombardi')).toBeCloseTo(58.7309, 4);
    expect(oneRepMax(50, 5, 'average')).toBeCloseTo((58.333333333 + 56.25) / 2, 6);
  });

  it('applies each formula at 2 and 30 reps', () => {
    expect(oneRepMax(100, 2, 'epley')).toBeCloseTo(100 * (1 + 2 / 30), 10);
    expect(oneRepMax(100, 2, 'brzycki')).toBeCloseTo((100 * 36) / 35, 10);
    expect(oneRepMax(100, 2, 'lombardi')).toBeCloseTo(100 * 2 ** 0.1, 10);
    expect(oneRepMax(100, 30, 'epley')).toBeCloseTo(200, 10);
    expect(oneRepMax(100, 30, 'brzycki')).toBeCloseTo((100 * 36) / 7, 10);
    expect(oneRepMax(100, 30, 'lombardi')).toBeCloseTo(100 * 30 ** 0.1, 10);
  });

  it('handles decimal and extreme weights', () => {
    expect(oneRepMax(52.25, 8, 'epley')).toBeCloseTo(52.25 * (1 + 8 / 30), 10);
    expect(oneRepMax(0.25, 10, 'brzycki')).toBeCloseTo((0.25 * 36) / 27, 12);
    expect(oneRepMax(500, 30, 'brzycki')).toBeCloseTo((500 * 36) / 7, 9);
  });

  it('returns NaN for invalid input', () => {
    for (const w of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(oneRepMax(w, 5, 'epley')).toBeNaN();
    }
    for (const r of [0, -1, 31, 2.5, Number.NaN]) {
      expect(oneRepMax(50, r, 'epley')).toBeNaN();
      expect(coefficient(r, 'brzycki')).toBeNaN();
    }
  });

  it('keeps the Brzycki denominator positive across the whole range', () => {
    for (const r of allReps) {
      expect(Number.isFinite(coefficient(r, 'brzycki'))).toBe(true);
      expect(coefficient(r, 'brzycki')).toBeGreaterThan(0);
    }
  });

  it('grows monotonically with reps for every method', () => {
    for (const m of METHODS) {
      for (let r = 2; r <= MAX_REPS; r++) {
        expect(coefficient(r, m)).toBeGreaterThan(coefficient(r - 1, m));
      }
    }
  });

  it('defines the average as the mean of Epley and Brzycki', () => {
    for (const r of allReps) {
      const mean = (oneRepMax(80, r, 'epley') + oneRepMax(80, r, 'brzycki')) / 2;
      expect(oneRepMax(80, r, 'average')).toBeCloseTo(mean, 10);
    }
  });
});

describe('weightForReps (inverse)', () => {
  it('round-trips the forward formula for every method and rep count', () => {
    for (const m of METHODS) {
      for (const r of allReps) {
        for (const w of [0.25, 50, 52.25, 500]) {
          expect(Math.abs(weightForReps(oneRepMax(w, r, m), r, m) - w)).toBeLessThan(1e-9);
        }
      }
    }
  });

  it('returns the 1RM itself for one repetition', () => {
    for (const m of METHODS) expect(weightForReps(120, 1, m)).toBe(120);
  });

  it('matches the explicit inverse formulas', () => {
    expect(weightForReps(100, 5, 'epley')).toBeCloseTo(100 / (1 + 5 / 30), 10);
    expect(weightForReps(100, 5, 'brzycki')).toBeCloseTo((100 * 32) / 36, 10);
    expect(weightForReps(100, 5, 'lombardi')).toBeCloseTo(100 / 5 ** 0.1, 10);
  });

  it('returns NaN for invalid input', () => {
    expect(weightForReps(0, 5, 'epley')).toBeNaN();
    expect(weightForReps(Number.NaN, 5, 'epley')).toBeNaN();
    expect(weightForReps(100, 0, 'epley')).toBeNaN();
    expect(weightForReps(100, 31, 'epley')).toBeNaN();
  });
});

describe('repWindow', () => {
  it('centres seven rows on the selected reps', () => {
    expect(repWindow(10)).toEqual([7, 8, 9, 10, 11, 12, 13]);
  });

  it('shifts rather than shrinks at the limits', () => {
    expect(repWindow(1)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(repWindow(2)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(repWindow(3)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(repWindow(4)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(repWindow(5)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(repWindow(27)).toEqual([24, 25, 26, 27, 28, 29, 30]);
    expect(repWindow(28)).toEqual([24, 25, 26, 27, 28, 29, 30]);
    expect(repWindow(29)).toEqual([24, 25, 26, 27, 28, 29, 30]);
    expect(repWindow(30)).toEqual([24, 25, 26, 27, 28, 29, 30]);
  });

  it('always has seven rows inside the valid range', () => {
    for (const r of allReps) {
      const rows = repWindow(r);
      expect(rows).toHaveLength(7);
      expect(rows).toContain(r);
      expect(rows[0]).toBeGreaterThanOrEqual(MIN_REPS);
      expect(rows[6]).toBeLessThanOrEqual(MAX_REPS);
    }
  });

  it('clamps out-of-range input', () => {
    expect(repWindow(0)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(repWindow(99)).toEqual([24, 25, 26, 27, 28, 29, 30]);
  });
});

describe('equivalentTargets', () => {
  it('uses the suggested targets when the current reps are already among them', () => {
    expect(equivalentTargets(10)).toEqual([1, 3, 5, 6, 8, 10, 12, 15]);
  });

  it('adds the current reps in order', () => {
    expect(equivalentTargets(7)).toEqual([1, 3, 5, 6, 7, 8, 10, 12, 15]);
    expect(equivalentTargets(20)).toEqual([1, 3, 5, 6, 8, 10, 12, 15, 20]);
  });

  it('ignores invalid reps', () => {
    expect(equivalentTargets(0)).toEqual([1, 3, 5, 6, 8, 10, 12, 15]);
  });
});

describe('guards', () => {
  it('recognises methods and valid reps', () => {
    expect(isMethod('lombardi')).toBe(true);
    expect(isMethod('wathan')).toBe(false);
    expect(isMethod(3)).toBe(false);
    expect(isValidReps(1)).toBe(true);
    expect(isValidReps(30)).toBe(true);
    expect(isValidReps(31)).toBe(false);
  });

  it('flags reps above 12 as less reliable', () => {
    expect(isLessReliable(12)).toBe(false);
    expect(isLessReliable(13)).toBe(true);
  });
});
