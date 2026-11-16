// WCAG contrast checks for the colour tokens in both themes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) out[m[1]] = m[2];
  return out;
}

const dark = tokens(':root');
const light = { ...dark, ...tokens(":root[data-theme='light']") };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [foreground, background, minimum ratio]
const pairs: [string, string, number][] = [
  ['text', 'bg', 4.5],
  ['text', 'surface', 4.5],
  ['text', 'surface-2', 4.5],
  ['muted', 'bg', 4.5],
  ['muted', 'surface', 4.5],
  ['muted', 'surface-2', 4.5],
  ['accent-text', 'surface', 4.5], // result number, lime labels
  ['accent-text', 'surface-2', 4.5], // highlighted table rows
  ['on-accent', 'accent', 4.5], // selected segments
  ['accent-b-text', 'surface', 4.5], // set B result and table values
  ['accent-b-text', 'surface-2', 4.5],
  ['on-accent', 'accent-b', 4.5], // set B badge
  ['tick-major', 'surface', 3], // non-text UI marks
];

describe.each([
  ['dark', dark],
  ['light', light],
])('%s theme', (_name, theme) => {
  it.each(pairs)('%s on %s ≥ %s:1', (fg, bg, min) => {
    expect(theme[fg], `missing --${fg}`).toBeTruthy();
    expect(theme[bg], `missing --${bg}`).toBeTruthy();
    expect(contrast(theme[fg], theme[bg])).toBeGreaterThanOrEqual(min);
  });
});

it('parses both themes', () => {
  expect(dark.bg.toLowerCase()).toBe('#0b0b0b');
  expect(light.bg.toLowerCase()).toBe('#fafaf7');
});
