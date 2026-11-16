import { describe, expect, it } from 'vitest';
import {
  KG_PER_LB,
  LIMITS,
  STEP,
  clean,
  convert,
  isUnit,
  kgToLb,
  lbToKg,
  makeWeight,
  normaliseWeightInput,
  parseNumber,
  snapWeight,
  stepWeight,
  weightIn,
  type Unit,
} from '../../src/math/units.ts';
import { clampReps, normaliseRepsInput } from '../../src/math/reps.ts';

describe('conversion', () => {
  it('uses the exact pound definition', () => {
    expect(KG_PER_LB).toBe(0.45359237);
    expect(lbToKg(1)).toBe(0.45359237);
    expect(kgToLb(0.45359237)).toBeCloseTo(1, 12);
    expect(kgToLb(100)).toBeCloseTo(220.462262, 6);
  });

  it('round-trips at full precision', () => {
    for (const v of [0.25, 50, 52.25, 137.5, 500]) {
      expect(lbToKg(kgToLb(v))).toBeCloseTo(v, 10);
      expect(convert(convert(v, 'kg', 'lb'), 'lb', 'kg')).toBeCloseTo(v, 10);
    }
    expect(convert(42, 'kg', 'kg')).toBe(42);
  });
});

describe('snapping', () => {
  it('snaps to 0.25 kg and 0.5 lb grids without float artefacts', () => {
    expect(snapWeight(50.1, 'kg')).toBe(50);
    expect(snapWeight(50.13, 'kg')).toBe(50.25);
    expect(snapWeight(0.1 + 0.2 + 52, 'kg')).toBe(52.25);
    expect(snapWeight(220.462, 'lb')).toBe(220.5);
    expect(snapWeight(135.24, 'lb')).toBe(135);
  });

  it('clamps to the unit limits', () => {
    expect(snapWeight(0, 'kg')).toBe(LIMITS.kg.min);
    expect(snapWeight(9999, 'kg')).toBe(500);
    expect(snapWeight(0, 'lb')).toBe(0.5);
    expect(LIMITS.lb.max).toBe(1102.5);
    expect(snapWeight(9999, 'lb')).toBe(1102.5);
  });

  it('cleans float noise', () => {
    expect(clean(0.1 + 0.2)).toBe(0.3);
  });

  it('every step on the grid is exactly representable after cleaning', () => {
    for (const unit of ['kg', 'lb'] as Unit[]) {
      let w = makeWeight(LIMITS[unit].min, unit);
      for (let i = 0; i < 400; i++) w = stepWeight(w, unit, 1);
      const expected = clean(LIMITS[unit].min + 400 * STEP[unit]);
      expect(w[unit]).toBe(expected);
    }
  });
});

describe('WeightValue (drift-free switching)', () => {
  it('stores the entered value exactly and a snapped conversion', () => {
    const w = makeWeight(100, 'kg');
    expect(w).toEqual({ kg: 100, lb: 220.5, source: 'kg' });
    expect(weightIn(w, 'lb')).toBe(220.5);
    expect(weightIn(w, 'kg')).toBe(100);
  });

  it('never drifts across 100 unit toggles', () => {
    const w = makeWeight(52.25, 'kg');
    let unit: Unit = 'kg';
    for (let i = 0; i < 100; i++) {
      unit = unit === 'kg' ? 'lb' : 'kg';
      weightIn(w, unit);
    }
    expect(weightIn(w, 'kg')).toBe(52.25);
    expect(weightIn(w, 'lb')).toBe(115);
  });

  it('makes the edited unit the new source', () => {
    const w = makeWeight(135, 'lb');
    expect(w.source).toBe('lb');
    expect(w.lb).toBe(135);
    expect(w.kg).toBe(61.25); // 61.235 kg snapped to 0.25
  });

  it('steps in the active unit', () => {
    expect(stepWeight(makeWeight(50, 'kg'), 'kg', 1).kg).toBe(50.25);
    expect(stepWeight(makeWeight(50, 'kg'), 'kg', -1).kg).toBe(49.75);
    expect(stepWeight(makeWeight(135, 'lb'), 'lb', 1).lb).toBe(135.5);
    expect(stepWeight(makeWeight(0.25, 'kg'), 'kg', -1).kg).toBe(0.25);
    expect(stepWeight(makeWeight(500, 'kg'), 'kg', 1).kg).toBe(500);
  });

  it('keeps both figures inside their limits at the extremes', () => {
    const top = makeWeight(500, 'kg');
    expect(top.lb).toBeLessThanOrEqual(LIMITS.lb.max);
    const bottom = makeWeight(0.5, 'lb');
    expect(bottom.kg).toBeGreaterThanOrEqual(LIMITS.kg.min);
  });

  it('recognises units', () => {
    expect(isUnit('kg')).toBe(true);
    expect(isUnit('lbs')).toBe(false);
  });
});

describe('typed input', () => {
  it('accepts comma or dot decimals and spaces', () => {
    expect(parseNumber('50,5')).toBe(50.5);
    expect(parseNumber(' 50.5 ')).toBe(50.5);
    expect(parseNumber('50')).toBe(50);
    expect(parseNumber('50.')).toBe(50);
    expect(parseNumber(',5')).toBe(0.5);
  });

  it('rejects anything that is not a plain positive number', () => {
    for (const text of ['', ' ', 'abc', '-5', '+5', '5e2', '1,2,3', '1.2.3', '50kg', '.']) {
      expect(parseNumber(text)).toBeNaN();
    }
  });

  it('normalises typed weights to the grid and limits', () => {
    expect(normaliseWeightInput('50,3', 'kg')).toBe(50.25);
    expect(normaliseWeightInput('52.4', 'kg')).toBe(52.5);
    expect(normaliseWeightInput('0', 'kg')).toBe(0.25);
    expect(normaliseWeightInput('9000', 'kg')).toBe(500);
    expect(normaliseWeightInput('135,2', 'lb')).toBe(135);
    expect(normaliseWeightInput('abc', 'kg')).toBeNull();
    expect(normaliseWeightInput('', 'kg')).toBeNull();
  });

  it('normalises typed reps to integers in 1–30', () => {
    expect(normaliseRepsInput('8')).toBe(8);
    expect(normaliseRepsInput('8,4')).toBe(8);
    expect(normaliseRepsInput('8.5')).toBe(9);
    expect(normaliseRepsInput('0')).toBe(1);
    expect(normaliseRepsInput('45')).toBe(30);
    expect(normaliseRepsInput('x')).toBeNull();
    expect(clampReps(-3)).toBe(1);
  });
});
