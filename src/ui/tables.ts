// The three comparison tables. Rows are created once (fixed count) and only
// their text changes, so updates during a dial drag cause no layout jumps.

import { formatNumber, type Locale } from '../math/format.ts';
import { decimalsFor, ROUNDING_OPTIONS } from '../math/rounding.ts';
import { REPS_TABLE_ROWS, compareRepsTable, equivalentTable, percentTable, repsTable } from '../math/tables.ts';
import { EQUIVALENT_TARGETS } from '../math/formulas.ts';
import { weightIn } from '../math/units.ts';
import { t } from '../i18n.ts';
import type { State, Store } from '../store.ts';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

interface Table {
  table: HTMLTableElement;
  head: HTMLTableCellElement[];
  rows: { tr: HTMLTableRowElement; cells: HTMLTableCellElement[] }[];
}

/** Builds a table whose first column is a row header. */
function buildTable(columns: number, rowCount: number, className: string): Table {
  const table = el('table', `data ${className}`);
  const thead = el('thead');
  const headRow = el('tr');
  const head = Array.from({ length: columns }, (_, i) => {
    const th = el('th', i === 0 ? '' : 'num-col');
    th.scope = 'col';
    headRow.append(th);
    return th;
  });
  thead.append(headRow);
  const tbody = el('tbody');
  const rows = Array.from({ length: rowCount }, () => {
    const tr = el('tr');
    const cells = Array.from({ length: columns }, (_, i) => {
      const cell = i === 0 ? el('th', 'num') : el('td', 'num');
      if (i === 0) (cell as HTMLTableCellElement).scope = 'row';
      tr.append(cell);
      return cell as HTMLTableCellElement;
    });
    tbody.append(tr);
    return { tr, cells };
  });
  table.append(thead, tbody);
  return { table, head, rows };
}

function markCurrent(tr: HTMLTableRowElement, current: boolean): void {
  tr.classList.toggle('is-current', current);
  if (current) tr.setAttribute('aria-current', 'true');
  else tr.removeAttribute('aria-current');
}

/** Column header with a lower-case unit (headers are otherwise upper-cased). */
function setUnitHeader(th: HTMLTableCellElement, label: string, unit: string): void {
  th.textContent = `${label} `;
  th.append(el('span', 'data__unit', unit));
}

/** Tables always show one decimal so the digits line up. */
const tableNumber = (value: number, locale: Locale): string => formatNumber(value, locale, 1, 1);

// ── 1RM by repetitions (always visible) ──────────────────────────────

/** "A 1RM kg" style header: a coloured set badge, the label and the unit. */
function setSetHeader(th: HTMLTableCellElement, set: 'a' | 'b' | null, label: string, unit: string): void {
  th.textContent = '';
  if (set) th.append(el('span', `set-badge set-badge--${set}`, set.toUpperCase()), ' ');
  th.append(`${label} `, el('span', 'data__unit', unit));
}

export function createRepsTable(): { el: HTMLElement; render: (s: State) => void } {
  const section = el('section', 'table-card');
  const title = el('h2', 'table-card__title');
  const { table, head, rows } = buildTable(3, REPS_TABLE_ROWS, 'data--reps');
  section.append(title, table);

  return {
    el: section,
    render(s) {
      const b = s.compare ? s.b : null;
      title.textContent = t(s.lang, 'table.reps.title');
      head[0].textContent = t(s.lang, 'table.col.reps');
      setSetHeader(head[1], b ? 'a' : null, t(s.lang, 'table.col.oneRm'), s.unit);
      table.classList.toggle('is-compare', b !== null);
      if (!b) {
        repsTable(weightIn(s.weight, s.unit), s.reps, s.method).forEach((row, i) => {
          const { tr, cells } = rows[i];
          tr.classList.remove('is-gap', 'is-current-b');
          cells[0].textContent = String(row.reps);
          cells[1].textContent = tableNumber(row.oneRM, s.lang);
          cells[2].textContent = '';
          markCurrent(tr, row.current);
        });
        return;
      }
      setSetHeader(head[2], 'b', t(s.lang, 'table.col.oneRm'), s.unit);
      compareRepsTable(weightIn(s.weight, s.unit), s.reps, weightIn(b.weight, s.unit), b.reps, s.method).forEach((row, i) => {
        const { tr, cells } = rows[i];
        tr.classList.toggle('is-gap', row.gap);
        if (row.gap) {
          cells[0].textContent = '⋯';
          cells[1].textContent = cells[2].textContent = '';
          tr.classList.remove('is-current-b');
          markCurrent(tr, false);
          return;
        }
        cells[0].textContent = String(row.reps);
        cells[1].textContent = tableNumber(row.a, s.lang);
        cells[2].textContent = tableNumber(row.b, s.lang);
        markCurrent(tr, row.currentA);
        tr.classList.toggle('is-current-b', row.currentB);
      });
    },
  };
}

// ── Equivalent weights (collapsible) ─────────────────────────────────

export function createEquivalentTable(): { el: HTMLElement; title: (l: Locale) => string; render: (s: State) => void } {
  const wrap = el('div', 'table-wrap');
  const note = el('p', 'table-note');
  const maxRows = EQUIVALENT_TARGETS.length + 1;
  const { table, head, rows } = buildTable(3, maxRows, 'data--equiv');
  const foot = el('p', 'table-note table-note--foot');
  wrap.append(note, table, foot);

  return {
    el: wrap,
    title: (l) => t(l, 'equiv.title'),
    render(s) {
      note.textContent = t(s.lang, 'equiv.note');
      foot.textContent = `* ${t(s.lang, 'equiv.lessReliable')}`;
      head[0].textContent = t(s.lang, 'table.col.reps');
      setUnitHeader(head[1], t(s.lang, 'table.col.weight'), s.unit);
      head[2].textContent = t(s.lang, 'table.col.percent');
      const data = equivalentTable(weightIn(s.weight, s.unit), s.reps, s.method);
      rows.forEach(({ tr, cells }, i) => {
        const row = data[i];
        tr.hidden = !row;
        if (!row) return;
        cells[0].textContent = `${row.reps}${row.lessReliable ? '*' : ''}`;
        cells[1].textContent = tableNumber(row.weight, s.lang);
        cells[2].textContent = `${formatNumber(row.percent, s.lang, 0)}%`;
        tr.classList.toggle('is-unreliable', row.lessReliable);
        markCurrent(tr, row.current);
        cells[0].title = row.current ? t(s.lang, 'table.current') : '';
      });
    },
  };
}

// ── Percentage of 1RM (collapsible) ──────────────────────────────────

export function createPercentTable(store: Store): { el: HTMLElement; title: (l: Locale) => string; render: (s: State) => void } {
  const wrap = el('div', 'table-wrap');
  const note = el('p', 'table-note');
  const chips = el('fieldset', 'segmented chips');
  const legend = el('legend', 'chips__legend');
  chips.append(legend);
  const { table, head, rows } = buildTable(3, 10, 'data--percent');
  wrap.append(note, chips, table);

  let chipsFor = '';
  const renderChips = (s: State): void => {
    const key = `${s.unit}|${s.lang}`;
    if (key !== chipsFor) {
      chipsFor = key;
      chips.querySelectorAll('label').forEach((l) => l.remove());
      const options: (number | null)[] = [null, ...ROUNDING_OPTIONS[s.unit]];
      for (const option of options) {
        const label = el('label');
        const input = el('input');
        input.type = 'radio';
        input.name = 'rounding';
        input.value = option === null ? 'off' : String(option);
        const span = el('span', option === null ? '' : 'num', option === null ? t(s.lang, 'percent.off') : formatNumber(option, s.lang, 2));
        label.append(input, span);
        chips.append(label);
      }
    }
    legend.textContent = `${t(s.lang, 'percent.rounding')} (${s.unit})`;
    const current = s.rounding[s.unit];
    const value = current === null ? 'off' : String(current);
    chips.querySelectorAll<HTMLInputElement>('input').forEach((input) => {
      input.checked = input.value === value;
    });
  };

  chips.addEventListener('change', (e) => {
    const value = (e.target as HTMLInputElement).value;
    store.set((s) => ({ rounding: { ...s.rounding, [s.unit]: value === 'off' ? null : Number(value) } }));
  });

  return {
    el: wrap,
    title: (l) => t(l, 'percent.title'),
    render(s) {
      note.textContent = t(s.lang, 'percent.note');
      renderChips(s);
      const increment = s.rounding[s.unit];
      head[0].textContent = '%';
      setUnitHeader(head[1], t(s.lang, 'table.col.weight'), s.unit);
      head[2].textContent = t(s.lang, 'table.col.exact');
      table.classList.toggle('is-exact', increment === null);
      const places = increment === null ? 1 : decimalsFor(increment);
      const shown = (v: number) => formatNumber(v, s.lang, places, places);
      percentTable(weightIn(s.weight, s.unit), s.reps, s.method, increment).forEach((row, i) => {
        const { tr, cells } = rows[i];
        const rounded = shown(row.rounded);
        const raw = tableNumber(row.raw, s.lang);
        cells[0].textContent = `${row.percent}%`;
        cells[1].textContent = rounded;
        cells[2].textContent = increment === null ? '' : raw;
        tr.classList.toggle('is-anchor', row.percent === 100);
      });
    },
  };
}
