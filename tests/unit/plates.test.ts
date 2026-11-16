import { describe, expect, it } from 'vitest';
import { BARS, PLATES, countPlates, loadBar } from '../../src/math/plates.ts';

describe('loadBar', () => {
  it('loads exact weights with the fewest plates, heaviest first', () => {
    expect(loadBar(142.5, 20, 'kg')).toEqual({ bar: 20, perSide: [25, 25, 10, 1.25], total: 142.5, diff: 0 });
    expect(loadBar(100, 20, 'kg').perSide).toEqual([25, 15]);
    expect(loadBar(60, 15, 'kg').perSide).toEqual([20, 2.5]);
    expect(loadBar(225, 45, 'lb').perSide).toEqual([45, 45]);
    expect(loadBar(185, 45, 'lb').perSide).toEqual([45, 25]);
  });

  it('rounds to the nearest loadable weight, halfway up', () => {
    expect(loadBar(166.67, 20, 'kg')).toMatchObject({ total: 167.5, diff: 0.83 });
    expect(loadBar(66.7, 20, 'kg')).toMatchObject({ total: 67.5 });
    expect(loadBar(21.25, 20, 'kg')).toMatchObject({ total: 22.5 }); // 0,625 per side → 1,25
    expect(loadBar(21.2, 20, 'kg')).toMatchObject({ total: 20, perSide: [] });
    expect(loadBar(137, 45, 'lb')).toMatchObject({ total: 135 });
  });

  it('never goes below the bar', () => {
    expect(loadBar(12, 20, 'kg')).toEqual({ bar: 20, perSide: [], total: 20, diff: 8 });
    expect(loadBar(20, 20, 'kg')).toMatchObject({ perSide: [], diff: 0 });
  });

  it('loads every weight on the grid of the smallest plate pair exactly, for every bar', () => {
    for (const unit of ['kg', 'lb'] as const) {
      const step = PLATES[unit][PLATES[unit].length - 1] * 2;
      for (const bar of BARS[unit]) {
        for (let total = bar; total <= bar + 300; total += step) {
          const load = loadBar(total, bar, unit);
          expect(load.diff).toBeCloseTo(0, 9);
          expect(load.perSide).toEqual([...load.perSide].sort((a, b) => b - a));
        }
      }
    }
  });
});

it('countPlates groups repeated plates', () => {
  expect(countPlates([25, 25, 10, 1.25])).toEqual([[25, 2], [10, 1], [1.25, 1]]);
  expect(countPlates([])).toEqual([]);
});
