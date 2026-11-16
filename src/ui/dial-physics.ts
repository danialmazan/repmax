// Pure motion maths for the vertical dial, kept free of DOM so it can be
// unit-tested. Positions are measured in steps (floats); velocities in
// steps per millisecond unless stated otherwise.

/** Drag speeds (px/ms) between which the acceleration gain ramps 1× → MAX_GAIN. */
export const GAIN_START = 0.5;
export const GAIN_FULL = 2;
export const MAX_GAIN = 4;

/** Fling decay time constant (ms), close to iOS scroll deceleration. */
export const FLING_TAU = 325;
/** Settle time constant (ms) for snapping and button/keyboard moves (~120 ms to land). */
export const SNAP_TAU = 40;
/** Below this release speed (px/ms) there is no fling, only a snap. */
export const FLING_MIN_SPEED = 0.3;
/** Distance (steps) under which an animation is considered landed. */
export const LAND_EPSILON = 0.004;
/** How far (steps) the dial may be pulled past either end while dragging. */
export const OVERSCROLL_MAX = 1.5;

/** Tap detection: total movement and duration limits. */
export const TAP_MAX_MOVE_PX = 6;
export const TAP_MAX_MS = 250;

/**
 * Speed-dependent gain: slow, deliberate movements are exactly 1 step per
 * pxPerStep; fast flicks multiply up to MAX_GAIN so large changes stay quick.
 */
export function gain(speedPxPerMs: number): number {
  const s = Math.abs(speedPxPerMs);
  if (s <= GAIN_START) return 1;
  if (s >= GAIN_FULL) return MAX_GAIN;
  return 1 + ((s - GAIN_START) / (GAIN_FULL - GAIN_START)) * (MAX_GAIN - 1);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Resistance when dragged past an end: the first excess step moves at
 * reduced rate, approaching OVERSCROLL_MAX asymptotically.
 */
export function rubberBand(position: number, min: number, max: number): number {
  const resist = (excess: number): number => OVERSCROLL_MAX * (1 - 1 / (excess / OVERSCROLL_MAX + 1));
  if (position < min) return min - resist(min - position);
  if (position > max) return max + resist(position - max);
  return position;
}

/**
 * Where a release at `velocity` (steps/ms) will come to rest: the natural
 * exponential-decay travel (v·τ), rounded to a whole step and clamped.
 * Computing the landing point up front makes every fling end exactly on a value.
 */
export function restingTarget(position: number, velocity: number, min: number, max: number, tau = FLING_TAU): number {
  return clamp(Math.round(position + velocity * tau), min, max);
}

/**
 * Advances an exponential approach towards `target` by `dt` ms. With
 * τ = FLING_TAU the start speed equals (target − position)/τ, which matches
 * the release velocity, so a fling feels continuous and still lands on-grid.
 */
export function approach(position: number, target: number, dt: number, tau: number): number {
  const next = target - (target - position) * Math.exp(-dt / tau);
  return Math.abs(target - next) < LAND_EPSILON ? target : next;
}

/** Rounded index displayed for a continuous position, clamped to range. */
export function indexAt(position: number, min: number, max: number): number {
  return clamp(Math.round(position), min, max);
}

/** Tracks recent pointer samples and reports velocity in px/ms. */
export class VelocityTracker {
  private samples: { t: number; y: number }[] = [];

  constructor(private readonly windowMs = 100) {}

  reset(t: number, y: number): void {
    this.samples = [{ t, y }];
  }

  add(t: number, y: number): void {
    this.samples.push({ t, y });
    const cutoff = t - this.windowMs;
    while (this.samples.length > 2 && this.samples[0].t < cutoff) this.samples.shift();
  }

  /** Velocity (px/ms) over the recent window; 0 if the pointer has rested. */
  velocity(now: number): number {
    const n = this.samples.length;
    if (n < 2) return 0;
    const last = this.samples[n - 1];
    // A pause before release means no fling.
    if (now - last.t > 60) return 0;
    const first = this.samples[0];
    const dt = last.t - first.t;
    return dt > 0 ? (last.y - first.y) / dt : 0;
  }
}

export type WheelKind = 'notch' | 'smooth';

/**
 * Classifies a wheel event. Line/page deltas and large pixel deltas come
 * from mouse wheels (one step per notch); small pixel deltas come from
 * trackpads (accumulated continuously).
 */
export function wheelKind(deltaY: number, deltaMode: number): WheelKind {
  if (deltaMode !== 0) return 'notch';
  return Math.abs(deltaY) >= 60 ? 'notch' : 'smooth';
}
