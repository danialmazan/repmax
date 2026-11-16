import { describe, expect, it } from 'vitest';
import { equivalentTable, percentTable, repsTable } from '../../src/math/tables.ts';
import { METHODS, oneRepMax, weightForReps } from '../../src/math/formulas.ts';

describe('repsTable', () => {
  it('shows R−3…R+3 with the same weight and method', () => {
    const rows = repsTable(50, 10, 'epley');
    expect(rows.map((r) => r.reps)).toEqual([7, 8, 9, 10, 11, 12, 13]);
    expect(rows[3]).toEqual({ reps: 10, oneRM: oneRepMax(50, 10, 'epley'), current: true });
    expect(rows.filter((r) => r.current)).toHaveLength(1);
    expect(rows[0].oneRM).toBeCloseTo(50 * (1 + 7 / 30), 10);
  });

  it('respects the 1–30 limits and keeps seven rows', () => {
    expect(repsTable(50, 1, 'brzycki').map((r) => r.reps)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(repsTable(50, 30, 'brzycki').map((r) => r.reps)).toEqual([24, 25, 26, 27, 28, 29, 30]);
    expect(repsTable(50, 1, 'brzycki')[0]).toMatchObject({ oneRM: 50, current: true });
  });

  it('follows the selected method', () => {
    for (const m of METHODS) {
      for (const row of repsTable(80, 6, m)) expect(row.oneRM).toBe(oneRepMax(80, row.reps, m));
    }
  });
});

describe('equivalentTable', () => {
  it('maps the current reps back to the entered weight exactly', () => {
    for (const m of METHODS) {
      for (const r of [1, 5, 7, 10, 20, 30]) {
        const current = equivalentTable(52.25, r, m).find((row) => row.current)!;
        expect(current.reps).toBe(r);
        expect(current.weight).toBe(52.25);
      }
    }
  });

  it('inverts the selected formula from the estimated 1RM', () => {
    const rows = equivalentTable(50, 10, 'brzycki');
    const oneRM = oneRepMax(50, 10, 'brzycki');
    expect(rows.map((r) => r.reps)).toEqual([1, 3, 5, 6, 8, 10, 12, 15]);
    expect(rows[0].weight).toBeCloseTo(oneRM, 10);
    expect(rows[0].percent).toBeCloseTo(100, 10);
    expect(rows[2].weight).toBeCloseTo(weightForReps(oneRM, 5, 'brzycki'), 10);
    expect(rows[2].weight).toBeCloseTo((oneRM * 32) / 36, 10);
  });

  it('decreases as reps increase', () => {
    for (const m of METHODS) {
      const rows = equivalentTable(100, 8, m);
      for (let i = 1; i < rows.length; i++) expect(rows[i].weight).toBeLessThan(rows[i - 1].weight);
    }
  });

  it('includes off-list reps and flags rows above 12', () => {
    const rows = equivalentTable(60, 20, 'epley');
    expect(rows.map((r) => r.reps)).toEqual([1, 3, 5, 6, 8, 10, 12, 15, 20]);
    expect(rows.filter((r) => r.lessReliable).map((r) => r.reps)).toEqual([15, 20]);
    expect(rows[rows.length - 1]).toMatchObject({ current: true, weight: 60 });
  });
});

describe('percentTable', () => {
  it('uses the estimated 1RM and the chosen rounding', () => {
    const rows = percentTable(50, 10, 'epley', 2.5);
    expect(rows[0]).toMatchObject({ percent: 100, rounded: 67.5 });
    expect(rows[0].raw).toBeCloseTo(66.6667, 4);
    const eighty = rows.find((r) => r.percent === 80)!;
    expect(eighty.raw).toBeCloseTo(53.3333, 4);
    expect(eighty.rounded).toBe(52.5);
  });

  it('keeps exact values when rounding is off', () => {
    for (const row of percentTable(50, 10, 'lombardi', null)) expect(row.rounded).toBe(row.raw);
  });
});
