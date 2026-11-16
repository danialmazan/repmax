// Rounding training weights to increments that real equipment can load.
// Barbells with standard plates usually step 2.5 kg / 5 lb; dumbbells and
// machines vary, so the increment is a user choice rather than assumed.

import { clean, type Unit } from './units.ts';

/** `null` means "no rounding". */
export type Increment = number | null;

export const ROUNDING_OPTIONS: Readonly<Record<Unit, readonly number[]>> = {
  kg: [0.5, 1, 1.25, 2.5, 5],
  lb: [1, 2.5, 5, 10],
};

export const DEFAULT_ROUNDING: Readonly<Record<Unit, Increment>> = { kg: 2.5, lb: 5 };

export const PERCENTAGES: readonly number[] = [100, 95, 90, 85, 80, 75, 70, 65, 60, 50];

export function isIncrement(value: unknown, unit: Unit): value is Increment {
  return value === null || (typeof value === 'number' && ROUNDING_OPTIONS[unit].includes(value));
}

/** Nearest multiple of `increment` (halves round up). Unchanged when `increment` is null. */
export function roundToIncrement(value: number, increment: Increment): number {
  if (!Number.isFinite(value)) return Number.NaN;
  if (increment === null || !(increment > 0)) return value;
  // Clean the quotient first so values such as 2.5 × 1.05 that land a hair
  // under a .5 boundary still round the way a person would expect.
  return clean(Math.floor(clean(value / increment) + 0.5) * increment);
}

/** Decimal places needed to show values on an increment's grid (1.25 → 2, 2.5 → 1, 5 → 0). */
export function decimalsFor(increment: number): number {
  const text = String(increment);
  const dot = text.indexOf('.');
  return dot === -1 ? 0 : text.length - dot - 1;
}

export interface PercentRow {
  percent: number;
  raw: number;
  rounded: number;
}

export function percentRows(
  oneRM: number,
  increment: Increment,
  percentages: readonly number[] = PERCENTAGES,
): PercentRow[] {
  return percentages.map((percent) => {
    const raw = (oneRM * percent) / 100;
    return { percent, raw, rounded: roundToIncrement(raw, increment) };
  });
}
