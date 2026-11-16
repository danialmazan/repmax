// Row data for the three comparison tables. Pure functions over the inputs,
// so every table uses the selected method and full precision consistently.

import { equivalentTargets, isLessReliable, oneRepMax, repWindow, weightForReps, type Method } from './formulas.ts';
import { percentRows, type Increment, type PercentRow } from './rounding.ts';

export interface RepsRow {
  reps: number;
  oneRM: number;
  current: boolean;
}

/** Same weight, R−3…R+3 reps (window shifted at the 1–30 limits). */
export function repsTable(weight: number, reps: number, method: Method): RepsRow[] {
  return repWindow(reps).map((r) => ({ reps: r, oneRM: oneRepMax(weight, r, method), current: r === reps }));
}

export interface EquivalentRow {
  reps: number;
  weight: number;
  /** Share of the estimated 1RM, 0–100. */
  percent: number;
  current: boolean;
  lessReliable: boolean;
}

/**
 * "If I can lift `weight` for `reps`, what could I lift for N reps?"
 * Inverts the selected formula from the estimated 1RM. The current
 * repetition count always maps back to the entered weight.
 */
export function equivalentTable(weight: number, reps: number, method: Method): EquivalentRow[] {
  const oneRM = oneRepMax(weight, reps, method);
  return equivalentTargets(reps).map((r) => {
    const w = r === reps ? weight : weightForReps(oneRM, r, method);
    return { reps: r, weight: w, percent: (w / oneRM) * 100, current: r === reps, lessReliable: isLessReliable(r) };
  });
}

/** Training weights at fixed percentages of the estimated 1RM. */
export function percentTable(weight: number, reps: number, method: Method, increment: Increment): PercentRow[] {
  return percentRows(oneRepMax(weight, reps, method), increment);
}

/** Rows shown by the reps table, comparison or not (fixed, so it never changes height). */
export const REPS_TABLE_ROWS = 7;

export type CompareRepsRow =
  | { gap: true }
  | { gap: false; reps: number; a: number; b: number; currentA: boolean; currentB: boolean };

/**
 * The reps table with two sets: 1RM for weight A and weight B at each rep
 * count. When both rep counts fit in one 7-row window it is centred between
 * them; otherwise it shows 3 rows around each, separated by a gap row.
 */
export function compareRepsTable(
  weightA: number,
  repsA: number,
  weightB: number,
  repsB: number,
  method: Method,
): CompareRepsRow[] {
  const lo = Math.min(repsA, repsB);
  const hi = Math.max(repsA, repsB);
  const reps: (number | null)[] =
    hi - lo < REPS_TABLE_ROWS ? repWindow(Math.round((lo + hi) / 2)) : [...repWindow(lo, 3), null, ...repWindow(hi, 3)];
  return reps.map((r) =>
    r === null
      ? { gap: true }
      : {
          gap: false,
          reps: r,
          a: oneRepMax(weightA, r, method),
          b: oneRepMax(weightB, r, method),
          currentA: r === repsA,
          currentB: r === repsB,
        },
  );
}
