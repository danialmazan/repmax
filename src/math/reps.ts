import { MAX_REPS, MIN_REPS } from './formulas.ts';
import { parseNumber } from './units.ts';

export const DEFAULT_REPS = 10;

export function clampReps(value: number): number {
  return Math.min(MAX_REPS, Math.max(MIN_REPS, Math.round(value)));
}

/** Typed repetitions → integer in 1–30, or null if the text is not a number. */
export function normaliseRepsInput(text: string): number | null {
  const value = parseNumber(text);
  return Number.isFinite(value) ? clampReps(value) : null;
}
