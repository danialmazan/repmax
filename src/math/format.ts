// Locale-aware number display. Full precision is kept everywhere else;
// rounding happens only here.

export type Locale = 'es' | 'en';

export const PLACEHOLDER = '—';

const cache = new Map<string, Intl.NumberFormat>();

function formatter(locale: Locale, min: number, max: number): Intl.NumberFormat {
  const key = `${locale}|${min}|${max}`;
  let nf = cache.get(key);
  if (!nf) {
    nf = new Intl.NumberFormat(locale === 'es' ? 'es-ES' : 'en-GB', {
      minimumFractionDigits: min,
      maximumFractionDigits: max,
      useGrouping: false,
    });
    cache.set(key, nf);
  }
  return nf;
}

/** Formats with up to `maxDecimals` decimals, dropping trailing zeros. */
export function formatNumber(value: number, locale: Locale, maxDecimals: number, minDecimals = 0): string {
  if (!Number.isFinite(value)) return PLACEHOLDER;
  const text = formatter(locale, minDecimals, maxDecimals).format(value);
  // Avoid "-0" after rounding tiny negatives.
  return /^-0(?:[.,]0+)?$/.test(text) ? text.slice(1) : text;
}

/** Input weights: up to 2 decimals (50, 50,25, 112,5). */
export const formatWeight = (value: number, locale: Locale): string => formatNumber(value, locale, 2);

/** Estimates (1RM, equivalents, raw percentages): up to 1 decimal. */
export const formatEstimate = (value: number, locale: Locale): string => formatNumber(value, locale, 1);
