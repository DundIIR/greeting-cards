import diceCopy from '../../content/dice.json';
import { labelSpec, type RollSpec } from './model';

/** User-facing copy is bundled from content/dice.json at build time.
 * Placeholder interpolation is plain text; React renders all values safely. */
export { diceCopy };
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (original, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : original,
  );
}

// Preserve the rules module's formula for numerical/technical die notation.
// Only the two natural-language mode labels are localized in the UI.
export function describeRoll(spec: RollSpec): string {
  if (spec.mode !== 'advantage' && spec.mode !== 'disadvantage') return labelSpec(spec);
  const title = fill(diceCopy.d20.resultLabel, { mode: diceCopy.d20.modes[spec.mode].title });
  return title + (spec.modifier > 0 ? ' + ' + spec.modifier : spec.modifier < 0 ? ' − ' + Math.abs(spec.modifier) : '');
}

export function describeRollError(error: unknown): string {
  if (!(error instanceof Error)) return diceCopy.errors.rollFailed;
  // The model's error strings are stable internal diagnostics and remain
  // untouched. Translate the known cases at the UI boundary.
  switch (error.message) {
    case 'Некорректный набор броска.': return diceCopy.errors.invalidSpec;
    case 'За один бросок можно бросить не более 20 кубиков.': return diceCopy.errors.tooMany;
    case 'В этом браузере нет безопасного генератора случайных чисел.': return diceCopy.errors.noRandom;
    case 'Ожидалось беззнаковое 32-битное число.': return diceCopy.errors.invalidRandom;
    default: return error.message || diceCopy.errors.rollFailed;
  }
}
