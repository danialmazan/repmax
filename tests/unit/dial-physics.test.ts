import { describe, expect, it } from 'vitest';
import {
  FLING_TAU,
  GAIN_FULL,
  GAIN_START,
  LAND_EPSILON,
  MAX_GAIN,
  OVERSCROLL_MAX,
  VelocityTracker,
  approach,
  clamp,
  gain,
  indexAt,
  restingTarget,
  rubberBand,
  wheelKind,
} from '../../src/ui/dial-physics.ts';

describe('gain', () => {
  it('is exactly 1 for slow, precise movement in either direction', () => {
    for (const v of [0, 0.1, 0.3, GAIN_START, -0.4]) expect(gain(v)).toBe(1);
  });

  it('ramps linearly to the maximum for fast flicks', () => {
    expect(gain((GAIN_START + GAIN_FULL) / 2)).toBeCloseTo((1 + MAX_GAIN) / 2, 10);
    expect(gain(GAIN_FULL)).toBe(MAX_GAIN);
    expect(gain(10)).toBe(MAX_GAIN);
    expect(gain(-10)).toBe(MAX_GAIN);
  });

  it('never decreases with speed', () => {
    let last = 0;
    for (let v = 0; v < 3; v += 0.05) {
      expect(gain(v)).toBeGreaterThanOrEqual(last);
      last = gain(v);
    }
  });
});

describe('rubberBand', () => {
  it('leaves in-range positions untouched', () => {
    expect(rubberBand(5, 1, 30)).toBe(5);
    expect(rubberBand(1, 1, 30)).toBe(1);
  });

  it('resists overscroll and never exceeds the limit', () => {
    expect(rubberBand(0, 1, 30)).toBeGreaterThan(1 - OVERSCROLL_MAX);
    expect(rubberBand(0, 1, 30)).toBeLessThan(1);
    expect(rubberBand(-1000, 1, 30)).toBeGreaterThan(1 - OVERSCROLL_MAX);
    expect(rubberBand(1000, 1, 30)).toBeLessThan(30 + OVERSCROLL_MAX);
    expect(rubberBand(31, 1, 30) - 30).toBeLessThan(1);
  });
});

describe('restingTarget', () => {
  it('rounds the natural decay distance to a whole step', () => {
    expect(restingTarget(10.2, 0, 1, 30)).toBe(10);
    expect(restingTarget(10, 0.01, 1, 2000)).toBe(Math.round(10 + 0.01 * FLING_TAU));
    expect(restingTarget(10, -0.01, 1, 2000)).toBe(Math.round(10 - 0.01 * FLING_TAU));
  });

  it('clamps to the range', () => {
    expect(restingTarget(25, 1, 1, 30)).toBe(30);
    expect(restingTarget(3, -1, 1, 30)).toBe(1);
  });
});

describe('approach', () => {
  it('moves towards the target without overshooting', () => {
    let p = 0;
    for (let i = 0; i < 20; i++) {
      const next = approach(p, 10, 16, 40);
      expect(next).toBeGreaterThan(p);
      expect(next).toBeLessThanOrEqual(10);
      p = next;
    }
  });

  it('lands exactly on the target', () => {
    let p = 3.7;
    let frames = 0;
    while (p !== 8 && frames < 1000) {
      p = approach(p, 8, 16, 40);
      frames++;
    }
    expect(p).toBe(8);
    // ~120 ms settle for a short move at the snap time constant
    expect(frames * 16).toBeLessThan(400);
  });

  it('starts at the release velocity when the target is v·τ away', () => {
    const v = 0.02; // steps per ms
    const target = v * FLING_TAU;
    const moved = approach(0, target, 1, FLING_TAU);
    expect(moved).toBeCloseTo(v, 3);
  });

  it('snaps when within epsilon', () => {
    expect(approach(5 - LAND_EPSILON / 2, 5, 1, 40)).toBe(5);
  });
});

describe('helpers', () => {
  it('rounds and clamps the displayed index', () => {
    expect(indexAt(10.49, 1, 30)).toBe(10);
    expect(indexAt(10.5, 1, 30)).toBe(11);
    expect(indexAt(-3, 1, 30)).toBe(1);
    expect(indexAt(31.2, 1, 30)).toBe(30);
    expect(clamp(5, 1, 3)).toBe(3);
  });

  it('classifies wheel input', () => {
    expect(wheelKind(100, 0)).toBe('notch');
    expect(wheelKind(-120, 0)).toBe('notch');
    expect(wheelKind(3, 1)).toBe('notch'); // lines
    expect(wheelKind(1, 2)).toBe('notch'); // pages
    expect(wheelKind(4, 0)).toBe('smooth');
    expect(wheelKind(-12.5, 0)).toBe('smooth');
  });
});

describe('VelocityTracker', () => {
  it('measures px per ms over the recent window', () => {
    const t = new VelocityTracker(100);
    t.reset(0, 0);
    for (let i = 1; i <= 10; i++) t.add(i * 10, -i * 20);
    expect(t.velocity(100)).toBeCloseTo(-2, 5);
  });

  it('drops samples older than the window', () => {
    const t = new VelocityTracker(100);
    t.reset(0, 0);
    t.add(50, 500); // a fast start…
    for (let i = 1; i <= 20; i++) t.add(50 + i * 20, 500 + i * 2); // …then slow
    expect(t.velocity(450)).toBeCloseTo(0.1, 5);
  });

  it('reports zero after a pause or with too few samples', () => {
    const t = new VelocityTracker();
    t.reset(0, 0);
    expect(t.velocity(0)).toBe(0);
    t.add(10, 50);
    expect(t.velocity(100)).toBe(0);
    t.reset(0, 0);
    t.add(0, 10);
    expect(t.velocity(0)).toBe(0);
  });
});
