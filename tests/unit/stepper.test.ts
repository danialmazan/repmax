import { describe, expect, it } from 'vitest';
import { FAST_AFTER, REPEAT_FAST, REPEAT_SLOW, repeatInterval } from '../../src/ui/stepper.ts';

describe('hold-to-repeat timing', () => {
  it('repeats slowly at first, then speeds up', () => {
    expect(repeatInterval(400)).toBe(REPEAT_SLOW);
    expect(repeatInterval(FAST_AFTER - 1)).toBe(REPEAT_SLOW);
    expect(repeatInterval(FAST_AFTER)).toBe(REPEAT_FAST);
    expect(repeatInterval(5000)).toBe(REPEAT_FAST);
  });
});
