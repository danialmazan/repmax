import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROUNDING,
  PERCENTAGES,
  ROUNDING_OPTIONS,
  decimalsFor,
  isIncrement,
  percentRows,
  roundToIncrement,
} from '../../src/math/rounding.ts';
import { PLACEHOLDER, formatEstimate, formatNumber, formatWeight } from '../../src/math/format.ts';

describe('roundToIncrement', () => {
  it('rounds to the nearest increment', () => {
    expect(roundToIncrement(53.3, 2.5)).toBe(52.5);
    expect(roundToIncrement(54, 2.5)).toBe(55);
    expect(roundToIncrement(53.3, 1.25)).toBe(53.75);
    expect(roundToIncrement(53.3, 0.5)).toBe(53.5);
    expect(roundToIncrement(53.3, 1)).toBe(53);
    expect(roundToIncrement(53.3, 5)).toBe(55);
    expect(roundToIncrement(117, 10)).toBe(120);
  });

  it('rounds halves up, even when float error lands just below the boundary', () => {
    expect(roundToIncrement(51.25, 2.5)).toBe(52.5);
    expect(roundToIncrement(2.5 * 1.05, 0.25)).toBe(2.75); // 2.625 → up
    expect(roundToIncrement(0.5, 1)).toBe(1);
  });

  it('produces clean grid values', () => {
    for (const unit of ['kg', 'lb'] as const) {
      for (const inc of ROUNDING_OPTIONS[unit]) {
        for (let v = 0; v < 300; v += 0.37) {
          const r = roundToIncrement(v, inc);
          expect(Math.abs(r - v)).toBeLessThanOrEqual(inc / 2 + 1e-9);
          expect(String(r).length).toBeLessThan(10);
        }
      }
    }
  });

  it('leaves the value unchanged with no increment', () => {
    expect(roundToIncrement(53.317, null)).toBe(53.317);
    expect(roundToIncrement(53.317, 0)).toBe(53.317);
  });

  it('propagates invalid values', () => {
    expect(roundToIncrement(Number.NaN, 2.5)).toBeNaN();
  });

  it('validates increments per unit', () => {
    expect(isIncrement(2.5, 'kg')).toBe(true);
    expect(isIncrement(null, 'lb')).toBe(true);
    expect(isIncrement(1.25, 'lb')).toBe(false);
    expect(isIncrement('5', 'lb')).toBe(false);
    expect(isIncrement(DEFAULT_ROUNDING.kg, 'kg')).toBe(true);
    expect(isIncrement(DEFAULT_ROUNDING.lb, 'lb')).toBe(true);
  });

  it('knows how many decimals an increment needs', () => {
    expect(decimalsFor(5)).toBe(0);
    expect(decimalsFor(2.5)).toBe(1);
    expect(decimalsFor(1.25)).toBe(2);
  });
});

describe('percentRows', () => {
  it('computes raw and rounded training weights', () => {
    const rows = percentRows(66.6667, 2.5);
    expect(rows.map((r) => r.percent)).toEqual([...PERCENTAGES]);
    const eighty = rows.find((r) => r.percent === 80)!;
    expect(eighty.raw).toBeCloseTo(53.3334, 4);
    expect(eighty.rounded).toBe(52.5);
    expect(rows[0].raw).toBeCloseTo(66.6667, 4);
  });

  it('keeps raw values when rounding is off', () => {
    const rows = percentRows(100, null, [50, 75]);
    expect(rows).toEqual([
      { percent: 50, raw: 50, rounded: 50 },
      { percent: 75, raw: 75, rounded: 75 },
    ]);
  });
});

describe('formatting', () => {
  it('uses the locale decimal separator and drops trailing zeros', () => {
    expect(formatWeight(50, 'es')).toBe('50');
    expect(formatWeight(50.25, 'es')).toBe('50,25');
    expect(formatWeight(112.5, 'es')).toBe('112,5');
    expect(formatWeight(112.5, 'en')).toBe('112.5');
  });

  it('shows estimates with at most one decimal', () => {
    expect(formatEstimate(66.66667, 'es')).toBe('66,7');
    expect(formatEstimate(66.66667, 'en')).toBe('66.7');
    expect(formatEstimate(60, 'en')).toBe('60');
  });

  it('does not group thousands', () => {
    expect(formatWeight(1102.5, 'en')).toBe('1102.5');
    expect(formatWeight(1102.5, 'es')).toBe('1102,5');
  });

  it('supports fixed decimals and avoids negative zero', () => {
    expect(formatNumber(52.5, 'es', 2, 2)).toBe('52,50');
    expect(formatNumber(-0.01, 'en', 1)).toBe('0');
  });

  it('shows a placeholder for invalid values', () => {
    expect(formatEstimate(Number.NaN, 'es')).toBe(PLACEHOLDER);
    expect(formatWeight(Number.POSITIVE_INFINITY, 'en')).toBe(PLACEHOLDER);
  });
});
