// Weight units, input grids and drift-free unit switching.

export type Unit = 'kg' | 'lb';

/** Exact international avoirdupois pound. */
export const KG_PER_LB = 0.45359237;

/** Dial / ± button increment per unit. */
export const STEP: Readonly<Record<Unit, number>> = { kg: 0.25, lb: 0.5 };

export const DEFAULT_WEIGHT_KG = 50;

/** Removes binary floating-point artefacts (e.g. 0.1 + 0.2) from grid values. */
export function clean(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function kgToLb(kg: number): number {
  return kg / KG_PER_LB;
}

export function lbToKg(lb: number): number {
  return lb * KG_PER_LB;
}

export function convert(value: number, from: Unit, to: Unit): number {
  if (from === to) return value;
  return from === 'kg' ? kgToLb(value) : lbToKg(value);
}

function snapRaw(value: number, unit: Unit): number {
  const step = STEP[unit];
  return clean(Math.round(value / step) * step);
}

/** Input limits per unit. The lb range covers the whole kg range. */
export const LIMITS: Readonly<Record<Unit, { min: number; max: number }>> = {
  kg: { min: 0.25, max: 500 },
  lb: { min: 0.5, max: snapRaw(kgToLb(500), 'lb') }, // 1102.5 lb
};

export function clampWeight(value: number, unit: Unit): number {
  const { min, max } = LIMITS[unit];
  return Math.min(max, Math.max(min, value));
}

/** Nearest value on the unit's grid, clamped to the unit's limits. */
export function snapWeight(value: number, unit: Unit): number {
  return clampWeight(snapRaw(value, unit), unit);
}

export function isUnit(value: unknown): value is Unit {
  return value === 'kg' || value === 'lb';
}

/**
 * Weight held in both units. Each figure sits on its own unit's grid. The
 * `source` unit carries exactly what the user entered and the other is a
 * snapped conversion. Switching units only changes which figure is shown,
 * so toggling back and forth never drifts (100 kg → 220.5 lb → 100 kg).
 */
export interface WeightValue {
  kg: number;
  lb: number;
  source: Unit;
}

/** Creates a weight from a value entered in `unit` (snapped and clamped). */
export function makeWeight(value: number, unit: Unit): WeightValue {
  const entered = snapWeight(value, unit);
  const other: Unit = unit === 'kg' ? 'lb' : 'kg';
  const converted = snapWeight(convert(entered, unit, other), other);
  return unit === 'kg'
    ? { kg: entered, lb: converted, source: 'kg' }
    : { kg: converted, lb: entered, source: 'lb' };
}

export function weightIn(weight: WeightValue, unit: Unit): number {
  return weight[unit];
}

/** Moves the weight by whole grid steps in `unit`. */
export function stepWeight(weight: WeightValue, unit: Unit, steps: number): WeightValue {
  return makeWeight(weight[unit] + steps * STEP[unit], unit);
}

/**
 * Parses a user-typed number. Accepts "," or "." as the decimal separator
 * and surrounding spaces. Returns NaN for anything else (signs, letters,
 * several separators, empty input).
 */
export function parseNumber(text: string): number {
  const normalised = text.trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(normalised)) return Number.NaN;
  return Number(normalised);
}

/** Typed weight → grid value in `unit`, or null if the text is not a number. */
export function normaliseWeightInput(text: string, unit: Unit): number | null {
  const value = parseNumber(text);
  return Number.isFinite(value) ? snapWeight(value, unit) : null;
}
