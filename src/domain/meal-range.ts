import type { Macros } from './component';
import type { MacroTarget } from './meal-sizing';
import { SLOT_KCAL_WEIGHTS, type MealSlot } from './meal-slot';

export interface Range {
  min: number;
  max: number;
}

export type MacroKey = keyof Macros;

/** Mínimo y máximo por macro de UNA comida. null = ese macro no se limita (no hay meta diaria para él). */
export type MealRange = Record<MacroKey, Range | null>;

export type RangeStatus = 'dentro' | 'bajo' | 'alto';
export type MealRangeReport = Record<MacroKey, RangeStatus | null>;

export interface RangeViolation {
  macro: MacroKey;
  status: 'bajo' | 'alto';
  value: number;
  min: number;
  max: number;
}

/** Holguras por comida respecto a su parte de la meta diaria (min = parte × minFactor, max = parte × maxFactor). */
export const MEAL_RANGE_FACTORS: Record<MacroKey, { min: number; max: number }> = {
  kcal: { min: 0.85, max: 1.15 },
  protein: { min: 0.85, max: 1.4 },
  carbs: { min: 0.75, max: 1.25 },
  fat: { min: 0.7, max: 1.3 },
};

const MACRO_KEYS: MacroKey[] = ['kcal', 'protein', 'carbs', 'fat'];

/** Rango de macros de una comida a partir de la meta diaria y su parte (por defecto el peso de la comida; con menos comidas en el día, la parte renormalizada). null si no hay meta de kcal (sin base para repartir). */
export function mealRangeFor(daily: MacroTarget, slot: MealSlot, share: number = SLOT_KCAL_WEIGHTS[slot]): MealRange | null {
  if (daily.kcal == null) return null;
  const weight = share;
  const range = {} as MealRange;
  for (const key of MACRO_KEYS) {
    const target = daily[key];
    range[key] = target == null ? null : { min: target * weight * MEAL_RANGE_FACTORS[key].min, max: target * weight * MEAL_RANGE_FACTORS[key].max };
  }
  return range;
}

/** Estado de cada macro contra el rango de la comida; los bordes cuentan como dentro. */
export function evaluateMealRange(totals: Macros, range: MealRange): MealRangeReport {
  const report = {} as MealRangeReport;
  for (const key of MACRO_KEYS) {
    const r = range[key];
    report[key] = r == null ? null : totals[key] < r.min ? 'bajo' : totals[key] > r.max ? 'alto' : 'dentro';
  }
  return report;
}

/** Solo los macros que quedaron fuera de rango, con su dirección — lo que la app avisa. */
export function mealRangeViolations(totals: Macros, range: MealRange): RangeViolation[] {
  const report = evaluateMealRange(totals, range);
  const out: RangeViolation[] = [];
  for (const key of MACRO_KEYS) {
    const status = report[key];
    const r = range[key];
    if (r && (status === 'bajo' || status === 'alto')) out.push({ macro: key, status, value: totals[key], min: r.min, max: r.max });
  }
  return out;
}

/** ¿Alguno de los macros (de una pieza o de la comida) supera el máximo del rango? Sin rango no limita. */
export function exceedsMealMax(macros: Macros, range: MealRange | null): boolean {
  if (!range) return false;
  return MACRO_KEYS.some((key) => {
    const r = range[key];
    return r != null && macros[key] > r.max;
  });
}
