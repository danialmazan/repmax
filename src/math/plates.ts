// Which plates to put on each side of a barbell to load a target weight.

import { clean, type Unit } from './units.ts';

/** A standard plate set, heaviest first. */
export const PLATES: Record<Unit, readonly number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lb: [45, 35, 25, 10, 5, 2.5],
};

/** Common bars: Olympic men's, women's and a technique bar. */
export const BARS: Record<Unit, readonly number[]> = {
  kg: [20, 15, 10],
  lb: [45, 35, 25],
};

export const DEFAULT_BAR: Record<Unit, number> = { kg: 20, lb: 45 };

export const isBar = (value: unknown, unit: Unit): value is number =>
  typeof value === 'number' && BARS[unit].includes(value);

export interface BarLoad {
  bar: number;
  /** Plates on one side, heaviest (innermost) first. */
  perSide: number[];
  /** Bar plus both sides. */
  total: number;
  /** total − target: 0 when the target loads exactly. */
  diff: number;
}

/**
 * Loads the nearest weight to `target` that the plate set can make (both
 * sides equal), never less than the bar. Halfway cases round up.
 */
export function loadBar(target: number, bar: number, unit: Unit): BarLoad {
  const plates = PLATES[unit];
  const smallest = plates[plates.length - 1];
  let side = target > bar ? clean(Math.round((target - bar) / 2 / smallest) * smallest) : 0;
  const perSide: number[] = [];
  for (const plate of plates) {
    while (side >= plate - 1e-9) {
      perSide.push(plate);
      side = clean(side - plate);
    }
  }
  const total = clean(bar + 2 * perSide.reduce((sum, p) => sum + p, 0));
  return { bar, perSide, total, diff: clean(total - target) };
}

/** [plate, count] pairs for a list like [25, 25, 10]. */
export function countPlates(perSide: readonly number[]): [number, number][] {
  const counts: [number, number][] = [];
  for (const plate of perSide) {
    const last = counts[counts.length - 1];
    if (last && last[0] === plate) last[1]++;
    else counts.push([plate, 1]);
  }
  return counts;
}
