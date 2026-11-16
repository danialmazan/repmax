// Plate calculator: a drawing of the loaded barbell, plus what goes on each side.

import { formatEstimate, formatNumber, formatWeight, type Locale } from '../math/format.ts';
import { oneRepMax } from '../math/formulas.ts';
import { BARS, countPlates, loadBar } from '../math/plates.ts';
import { weightIn, type Unit } from '../math/units.ts';
import { t } from '../i18n.ts';
import type { PlateSource, State, Store } from '../store.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';
const W = 360;
const H = 120;
const MID = H / 2;
/** Where the plates start (against the collars) and how much sleeve they can use. */
const INNER_LEFT = 128;
const INNER_RIGHT = W - INNER_LEFT;
const SLEEVE = INNER_LEFT - 6;
const GAP = 1.5;

interface PlateLook {
  colour: string;
  /** Height as a share of the full (bumper) diameter. */
  size: number;
  /** Thickness in px before any squeezing to fit. */
  width: number;
}

// Competition colours by weight class: red 25, blue 20, yellow 15, green 10,
// white 5, then small change plates. Pounds follow the same order.
const LOOK: Record<Unit, Record<string, PlateLook>> = {
  kg: {
    25: { colour: '#e03131', size: 1, width: 18 },
    20: { colour: '#1c64f2', size: 1, width: 15 },
    15: { colour: '#f5c518', size: 1, width: 12 },
    10: { colour: '#2f9e44', size: 1, width: 10 },
    5: { colour: '#f1f1ee', size: 0.62, width: 8 },
    2.5: { colour: '#e03131', size: 0.5, width: 6 },
    1.25: { colour: '#b4b4b0', size: 0.44, width: 5 },
  },
  lb: {
    45: { colour: '#1c64f2', size: 1, width: 18 },
    35: { colour: '#f5c518', size: 1, width: 15 },
    25: { colour: '#2f9e44', size: 1, width: 12 },
    10: { colour: '#f1f1ee', size: 0.66, width: 9 },
    5: { colour: '#e03131', size: 0.54, width: 7 },
    2.5: { colour: '#b4b4b0', size: 0.44, width: 5 },
  },
};

const PLATE_MAX_H = 104;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** The empty bar: sleeves, collars and the shaft between them. */
function drawBar(root: SVGSVGElement): SVGGElement {
  root.append(
    svg('rect', { class: 'plates__sleeve', x: 0, y: MID - 5, width: INNER_LEFT - 4, height: 10, rx: 2 }),
    svg('rect', { class: 'plates__sleeve', x: INNER_RIGHT + 4, y: MID - 5, width: INNER_LEFT - 4, height: 10, rx: 2 }),
    svg('rect', { class: 'plates__shaft', x: INNER_LEFT + 4, y: MID - 3, width: INNER_RIGHT - INNER_LEFT - 8, height: 6 }),
    svg('rect', { class: 'plates__knurl', x: INNER_LEFT + 30, y: MID - 3, width: INNER_RIGHT - INNER_LEFT - 60, height: 6 }),
    svg('rect', { class: 'plates__collar', x: INNER_LEFT - 4, y: MID - 13, width: 8, height: 26, rx: 2 }),
    svg('rect', { class: 'plates__collar', x: INNER_RIGHT - 4, y: MID - 13, width: 8, height: 26, rx: 2 }),
  );
  const plates = svg('g', {});
  root.append(plates);
  return plates;
}

/** Draws one side's plates outward from each collar, squeezing them to fit the sleeve. */
/** Light plates (yellow, white, chrome) take dark labels. */
const DARK_LABEL = new Set(['#f5c518', '#f1f1ee', '#b4b4b0']);

function drawPlates(group: SVGGElement, perSide: readonly number[], unit: Unit, lang: Locale): void {
  group.replaceChildren();
  const looks = perSide.map((p) => ({ ...LOOK[unit][String(p)], plate: p }));
  const natural = looks.reduce((sum, l) => sum + l.width + GAP, 0);
  const squeeze = natural > SLEEVE ? SLEEVE / natural : 1;
  for (const side of [-1, 1]) {
    let x = side < 0 ? INNER_LEFT - 4 : INNER_RIGHT + 4;
    for (const look of looks) {
      const w = look.width * squeeze;
      const h = PLATE_MAX_H * look.size;
      const left = side < 0 ? x - w : x;
      group.append(svg('rect', { class: 'plates__plate', x: left.toFixed(2), y: MID - h / 2, width: w.toFixed(2), height: h, rx: Math.min(3, w / 3), fill: look.colour }));
      // Weight printed up the plate, as on real bumpers, where it fits.
      if (w >= 9 && look.size === 1) {
        const label = svg('text', {
          class: 'plates__label',
          x: 0,
          y: 0,
          transform: `translate(${(left + w / 2).toFixed(2)} ${MID - h / 2 + 16}) rotate(-90)`,
          fill: DARK_LABEL.has(look.colour) ? '#111' : '#fff',
        });
        label.textContent = formatNumber(look.plate, lang, 2);
        group.append(label);
      }
      x += side * (w + GAP * squeeze);
    }
  }
}

function chips(name: string): {
  fieldset: HTMLFieldSetElement;
  set: (legend: string, options: [string, string][], value: string) => void;
} {
  const fieldset = el('fieldset', 'segmented chips plates__chips');
  const legendEl = el('legend', 'chips__legend');
  fieldset.append(legendEl);
  let key = '';
  return {
    fieldset,
    set(legend, options, value) {
      legendEl.textContent = legend;
      const nextKey = options.map((o) => o.join('=')).join('|');
      if (nextKey !== key) {
        key = nextKey;
        fieldset.querySelectorAll('label').forEach((l) => l.remove());
        for (const [optionValue, text] of options) {
          const label = el('label');
          const input = el('input');
          input.type = 'radio';
          input.name = name;
          input.value = optionValue;
          label.append(input, el('span', 'num', text));
          fieldset.append(label);
        }
      }
      fieldset.querySelectorAll<HTMLInputElement>('input').forEach((input) => {
        input.checked = input.value === value;
      });
    },
  };
}

/** The weight a source stands for, in the display unit. */
export function plateTarget(s: State, source: PlateSource): number {
  if (source === 'oneRm') return oneRepMax(weightIn(s.weight, s.unit), s.reps, s.method);
  if (source === 'b' && s.compare && s.b) return weightIn(s.b.weight, s.unit);
  return weightIn(s.weight, s.unit);
}

export function createPlateCalculator(store: Store): {
  el: HTMLElement;
  title: (l: Locale) => string;
  render: (s: State) => void;
} {
  const wrap = el('div', 'table-wrap plates');
  const note = el('p', 'table-note');
  const controls = el('div', 'plates__controls');
  const source = chips('plate-source');
  const bar = chips('plate-bar');

  const figure = el('figure', 'plates__figure');
  const drawing = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plates__svg', role: 'img' });
  const plateGroup = drawBar(drawing);
  figure.append(drawing);

  const total = el('p', 'plates__total');
  const totalValue = el('span', 'plates__total-value num');
  const totalDiff = el('span', 'plates__total-diff');
  total.append(totalValue, totalDiff);
  const sideLabel = el('span', 'plates__side-label');
  const sideList = el('span', 'plates__side-list');
  const side = el('p', 'plates__side');
  side.append(sideLabel, sideList);

  controls.append(source.fieldset, bar.fieldset);
  wrap.append(note, controls, figure, total, side);

  source.fieldset.addEventListener('change', (e) => {
    const value = (e.target as HTMLInputElement).value as PlateSource;
    store.set((s) => ({ plates: { ...s.plates, source: value } }));
  });
  bar.fieldset.addEventListener('change', (e) => {
    const value = Number((e.target as HTMLInputElement).value);
    store.set((s) => ({ plates: { ...s.plates, bar: { ...s.plates.bar, [s.unit]: value } } }));
  });

  return {
    el: wrap,
    title: (l) => t(l, 'plates.title'),
    render(s) {
      const lang = s.lang;
      note.textContent = t(lang, 'plates.note');
      const choice: PlateSource = s.plates.source === 'b' && !s.compare ? 'a' : s.plates.source;
      const sources: [string, string][] = s.compare
        ? [
            ['a', t(lang, 'set.a')],
            ['b', t(lang, 'set.b')],
            ['oneRm', '1RM'],
          ]
        : [
            ['a', t(lang, 'plates.set')],
            ['oneRm', '1RM'],
          ];
      source.set(t(lang, 'plates.load'), sources, choice);
      bar.set(
        `${t(lang, 'plates.bar')} (${s.unit})`,
        BARS[s.unit].map((b) => [String(b), formatNumber(b, lang, 2)]),
        String(s.plates.bar[s.unit]),
      );

      const target = plateTarget(s, choice);
      const load = loadBar(target, s.plates.bar[s.unit], s.unit);
      drawPlates(plateGroup, load.perSide, s.unit, lang);

      totalValue.textContent = `${formatWeight(load.total, lang)} ${s.unit}`;
      const exact = Math.abs(load.diff) < 0.005;
      const sign = load.diff > 0 ? '+' : '−';
      totalDiff.textContent = exact
        ? t(lang, 'plates.exact')
        : `${sign}${formatEstimate(Math.abs(load.diff), lang)} ${s.unit} · ${t(lang, 'plates.target')} ${formatEstimate(target, lang)}`;
      totalDiff.classList.toggle('is-exact', exact);

      sideLabel.textContent = `${t(lang, 'plates.perSide')}:`;
      sideList.replaceChildren();
      const counts = countPlates(load.perSide);
      if (counts.length === 0) sideList.append(el('span', 'plate-chip plate-chip--none', t(lang, 'plates.barOnly')));
      for (const [plate, count] of counts) {
        const chip = el('span', 'plate-chip num');
        chip.style.setProperty('--plate', LOOK[s.unit][String(plate)].colour);
        chip.append(el('span', 'plate-chip__dot'), formatNumber(plate, lang, 2), count > 1 ? el('span', 'plate-chip__count', `×${count}`) : '');
        sideList.append(chip);
      }
      const spoken = counts.map(([p, c]) => (c > 1 ? `${c} × ${formatNumber(p, lang, 2)}` : formatNumber(p, lang, 2))).join(', ');
      drawing.setAttribute(
        'aria-label',
        `${formatWeight(load.total, lang)} ${s.unit}. ${t(lang, 'plates.perSide')}: ${spoken || t(lang, 'plates.barOnly')}`,
      );
    },
  };
}
