// Interface strings. Spanish is the default language.

import type { Method } from './math/formulas.ts';
import type { Locale } from './math/format.ts';
import type { Unit } from './math/units.ts';

export const LOCALES: readonly Locale[] = ['es', 'en'];
export const DEFAULT_LOCALE: Locale = 'es';

export function isLocale(value: unknown): value is Locale {
  return value === 'es' || value === 'en';
}

/**
 * The device's language: the first Spanish or English entry in the user's
 * preference list, English for anything else (the more widely read of the two).
 */
export function deviceLocale(
  languages: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language],
): Locale {
  for (const tag of languages) {
    const code = String(tag).slice(0, 2).toLowerCase();
    if (isLocale(code)) return code;
  }
  return 'en';
}

const es = {
  'app.tagline': 'Calculadora de 1RM',
  'input.weight': 'Peso',
  'input.reps': 'Reps',
  'input.repsLong': 'Repeticiones',
  'input.decrease': 'Restar',
  'input.increase': 'Sumar',
  'input.edit': 'Toca para escribir',
  'result.label': '1RM estimado',
  'method.label': 'Fórmula',
  'method.epley': 'Epley',
  'method.brzycki': 'Brzycki',
  'method.lombardi': 'Lombardi',
  'method.average': 'Media E-B',
  'unit.label': 'Unidad',
  'unit.kg.long': 'kilogramos',
  'unit.lb.long': 'libras',
  'reps.long.one': 'repetición',
  'reps.long.other': 'repeticiones',
  'settings.open': 'Ajustes',
  'settings.theme': 'Tema',
  'settings.dark': 'Oscuro',
  'settings.light': 'Claro',
  'settings.language': 'Idioma',
  'result.info': 'Fórmulas y límites',
  'result.lessReliable': 'Menos fiable por encima de 12 reps',
  'info.formulas': 'Fórmulas',
  'info.weightReps': 'P = peso levantado, R = repeticiones completadas.',
  'info.average': 'Media E-B: promedio de Epley y Brzycki. No es más precisa; solo combina dos estimaciones.',
  'info.single': 'Con 1 repetición, el 1RM es el propio peso con todas las fórmulas.',
  'info.limits': 'Límites',
  'info.limit1': 'Son estimaciones. Funcionan mejor entre 2 y 10 repeticiones; por encima de ~12 las fórmulas se separan cada vez más.',
  'info.limit2': 'Suponen una serie llevada cerca del fallo. Si te quedaban repeticiones, tu 1RM real será mayor.',
  'info.limit3': 'Varían según el ejercicio y la persona. Acércate a un intento máximo de forma progresiva y segura.',
  'table.reps.title': '1RM según repeticiones',
  'table.col.reps': 'Reps',
  'table.col.oneRm': '1RM',
  'table.col.weight': 'Peso',
  'table.col.percent': '% 1RM',
  'table.col.exact': 'Exacto',
  'table.current': 'tu serie',
  'equiv.title': 'Peso equivalente por repeticiones',
  'equiv.note': 'Peso aproximado que podrías mover a otras repeticiones, a partir de tu 1RM estimado.',
  'equiv.lessReliable': 'Menos fiable por encima de 12 repeticiones.',
  'percent.title': '% del 1RM',
  'percent.rounding': 'Redondear a',
  'percent.off': 'Exacto',
  'percent.note': 'Pesos redondeados al incremento de tu material, con el valor exacto al lado.',
  'update.available': 'Nueva versión disponible',
  'update.action': 'Actualizar',
  'update.dismiss': 'Cerrar',
  'plates.title': 'Discos en la barra',
  'plates.note': 'Qué discos poner a cada lado para cargar ese peso, con un juego de discos estándar.',
  'plates.load': 'Cargar',
  'plates.set': 'Tu serie',
  'plates.bar': 'Barra',
  'plates.perSide': 'Por lado',
  'plates.barOnly': 'Solo la barra',
  'plates.exact': 'exacto',
  'plates.target': 'objetivo',
  'compare.toggle': 'Comparar',
  'compare.label': 'Comparar con otra serie',
  'compare.diff': 'B frente a A',
  'set.a': 'Serie A',
  'set.b': 'Serie B',
} as const;

export type MessageKey = keyof typeof es;

const en: Record<MessageKey, string> = {
  'app.tagline': '1RM calculator',
  'input.weight': 'Weight',
  'input.reps': 'Reps',
  'input.repsLong': 'Repetitions',
  'input.decrease': 'Decrease',
  'input.increase': 'Increase',
  'input.edit': 'Tap to type',
  'result.label': 'Estimated 1RM',
  'method.label': 'Formula',
  'method.epley': 'Epley',
  'method.brzycki': 'Brzycki',
  'method.lombardi': 'Lombardi',
  'method.average': 'Avg. E-B',
  'unit.label': 'Unit',
  'unit.kg.long': 'kilograms',
  'unit.lb.long': 'pounds',
  'reps.long.one': 'repetition',
  'reps.long.other': 'repetitions',
  'settings.open': 'Settings',
  'settings.theme': 'Theme',
  'settings.dark': 'Dark',
  'settings.light': 'Light',
  'settings.language': 'Language',
  'result.info': 'Formulas and limits',
  'result.lessReliable': 'Less reliable above 12 reps',
  'info.formulas': 'Formulas',
  'info.weightReps': 'W = weight lifted, R = repetitions completed.',
  'info.average': 'Avg. E-B: the mean of Epley and Brzycki. It is not more accurate; it just combines two estimates.',
  'info.single': 'For a single repetition, the 1RM is the weight itself with every formula.',
  'info.limits': 'Limits',
  'info.limit1': 'These are estimates. They work best between 2 and 10 reps; above ~12 the formulas drift further apart.',
  'info.limit2': 'They assume a set taken close to failure. If you had reps left, your real 1RM will be higher.',
  'info.limit3': 'They vary by exercise and by person. Work up to a true max attempt gradually and safely.',
  'table.reps.title': '1RM by repetitions',
  'table.col.reps': 'Reps',
  'table.col.oneRm': '1RM',
  'table.col.weight': 'Weight',
  'table.col.percent': '% 1RM',
  'table.col.exact': 'Exact',
  'table.current': 'your set',
  'equiv.title': 'Equivalent weight by repetitions',
  'equiv.note': 'Approximate weight you could lift for other rep counts, based on your estimated 1RM.',
  'equiv.lessReliable': 'Less reliable above 12 repetitions.',
  'percent.title': '% of 1RM',
  'percent.rounding': 'Round to',
  'percent.off': 'Exact',
  'percent.note': 'Weights rounded to your equipment’s increment, with the exact value alongside.',
  'update.available': 'New version available',
  'update.action': 'Update',
  'update.dismiss': 'Close',
  'plates.title': 'Plate calculator',
  'plates.note': 'Which plates go on each side to load that weight, using a standard plate set.',
  'plates.load': 'Load',
  'plates.set': 'Your set',
  'plates.bar': 'Bar',
  'plates.perSide': 'Per side',
  'plates.barOnly': 'Bar only',
  'plates.exact': 'exact',
  'plates.target': 'target',
  'compare.toggle': 'Compare',
  'compare.label': 'Compare with another set',
  'compare.diff': 'B vs A',
  'set.a': 'Set A',
  'set.b': 'Set B',
};

const messages: Record<Locale, Record<MessageKey, string>> = { es, en };

export function t(locale: Locale, key: MessageKey): string {
  return messages[locale][key];
}

export const methodName = (locale: Locale, method: Method): string => t(locale, `method.${method}`);

export const unitLong = (locale: Locale, unit: Unit): string => t(locale, `unit.${unit}.long`);

export const repsLong = (locale: Locale, reps: number): string =>
  t(locale, reps === 1 ? 'reps.long.one' : 'reps.long.other');

/**
 * Applies translations to every element under `root` carrying
 * data-i18n (text), data-i18n-label (aria-label) or data-i18n-title (title).
 */
export function applyTranslations(root: ParentNode, locale: Locale): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(locale, el.dataset.i18n as MessageKey);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-label]').forEach((el) => {
    el.setAttribute('aria-label', t(locale, el.dataset.i18nLabel as MessageKey));
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    el.title = t(locale, el.dataset.i18nTitle as MessageKey);
  });
}
