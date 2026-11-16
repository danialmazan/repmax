// One-repetition-maximum estimates and their inverses.
//
// Every method is expressed as a coefficient c(R) such that 1RM = W · c(R).
// That keeps the forward and inverse calculations exactly consistent
// (W = 1RM / c(R)) and makes the Epley–Brzycki average a plain average of
// coefficients, which has an exact inverse too.

export type Method = 'epley' | 'brzycki' | 'lombardi' | 'average';

export const METHODS: readonly Method[] = ['epley', 'brzycki', 'lombardi', 'average'];
export const DEFAULT_METHOD: Method = 'epley';

export const MIN_REPS = 1;
export const MAX_REPS = 30;

/** Repetition targets for the equivalent-weights table (current reps are added). */
export const EQUIVALENT_TARGETS: readonly number[] = [1, 3, 5, 6, 8, 10, 12, 15];

/** Above this many reps, estimates are flagged as less reliable. */
export const RELIABLE_MAX_REPS = 12;

export function isMethod(value: unknown): value is Method {
  return typeof value === 'string' && (METHODS as readonly string[]).includes(value);
}

export function isValidReps(reps: number): boolean {
  return Number.isInteger(reps) && reps >= MIN_REPS && reps <= MAX_REPS;
}

const epley = (r: number): number => 1 + r / 30;

function brzycki(r: number): number {
  const denominator = 37 - r;
  // Unreachable within 1–30 reps (denominator ≥ 7); guarded for safety.
  /* v8 ignore next */
  return denominator > 0 ? 36 / denominator : Number.NaN;
}

const lombardi = (r: number): number => Math.pow(r, 0.1);

/**
 * Ratio 1RM / W for a set of `reps` repetitions. Exactly 1 for a single
 * repetition with every method. NaN for reps outside 1–30 or non-integers.
 */
export function coefficient(reps: number, method: Method): number {
  if (!isValidReps(reps)) return Number.NaN;
  if (reps === 1) return 1;
  switch (method) {
    case 'epley':
      return epley(reps);
    case 'brzycki':
      return brzycki(reps);
    case 'lombardi':
      return lombardi(reps);
    case 'average':
      return (epley(reps) + brzycki(reps)) / 2;
  }
}

const isPositive = (n: number): boolean => Number.isFinite(n) && n > 0;

/** Estimated 1RM for `weight` lifted for `reps`. NaN on invalid input. */
export function oneRepMax(weight: number, reps: number, method: Method): number {
  if (!isPositive(weight)) return Number.NaN;
  return weight * coefficient(reps, method);
}

/** Weight that could be lifted for `reps` given an estimated 1RM. NaN on invalid input. */
export function weightForReps(oneRM: number, reps: number, method: Method): number {
  if (!isPositive(oneRM)) return Number.NaN;
  return oneRM / coefficient(reps, method);
}

/**
 * `size` consecutive repetition counts centred on `reps`, shifted (never
 * shortened) so the window stays inside MIN_REPS–MAX_REPS.
 * e.g. 10 → 7…13, 2 → 1…7, 29 → 24…30.
 */
export function repWindow(reps: number, size = 7): number[] {
  const span = Math.min(size, MAX_REPS - MIN_REPS + 1);
  const centre = Math.min(MAX_REPS, Math.max(MIN_REPS, Math.round(reps)));
  let start = centre - Math.floor(span / 2);
  start = Math.max(MIN_REPS, Math.min(start, MAX_REPS - span + 1));
  return Array.from({ length: span }, (_, i) => start + i);
}

/** Equivalent-weight targets including the current repetition count, sorted and unique. */
export function equivalentTargets(reps: number): number[] {
  const set = new Set(EQUIVALENT_TARGETS);
  if (isValidReps(reps)) set.add(reps);
  return [...set].sort((a, b) => a - b);
}

export function isLessReliable(reps: number): boolean {
  return reps > RELIABLE_MAX_REPS;
}
