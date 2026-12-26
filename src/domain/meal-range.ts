import type { Component, Macros } from './component';
import type { Profile } from './profile';
import type { MacroTarget } from './meal-sizing';
import { ALL_SLOTS, SLOT_KCAL_WEIGHTS, type MealSlot } from './meal-slot';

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

/** Meta diaria del perfil propio; null si no hay meta de kcal (sin base para repartir). */
export function dailyTargetFromProfiles(profiles: Profile[]): MacroTarget | null {
  const profile = profiles.find((p) => p.personLabel === 'yo') ?? profiles[0];
  if (!profile?.kcalTarget) return null;
  return { kcal: profile.kcalTarget, protein: profile.proteinTarget, carbs: profile.carbsTarget, fat: profile.fatTarget };
}

/** Rango de cada comida del día; null sin meta de kcal. */
export function mealRangesFor(daily: MacroTarget): Record<MealSlot, MealRange> | null {
  if (daily.kcal == null) return null;
  return Object.fromEntries(ALL_SLOTS.map((slot) => [slot, mealRangeFor(daily, slot)!])) as Record<MealSlot, MealRange>;
}

/** El rango más permisivo entre varios: para piezas que pueden ir en más de una comida. */
export function widestMealRange(ranges: MealRange[]): MealRange | null {
  if (ranges.length === 0) return null;
  const widest = {} as MealRange;
  for (const key of MACRO_KEYS) {
    const present = ranges.flatMap((r) => r[key] ?? []);
    widest[key] = present.length ? { min: Math.min(...present.map((r) => r.min)), max: Math.max(...present.map((r) => r.max)) } : null;
  }
  return widest;
}

/** Macros de una porción, según la base (por 100 g o por unidad). */
export function portionMacros(macros: Macros, basis: Component['macrosBasis'], portion: number): Macros {
  const factor = basis === 'per100g' ? portion / 100 : portion;
  return { kcal: macros.kcal * factor, protein: macros.protein * factor, carbs: macros.carbs * factor, fat: macros.fat * factor };
}

/** Valida un rango que llega de afuera (body de una API). */
export function isValidMealRange(range: unknown): range is MealRange {
  if (typeof range !== 'object' || range === null) return false;
  return MACRO_KEYS.every((key) => {
    const r = (range as Record<string, unknown>)[key];
    if (r === null) return true;
    if (typeof r !== 'object' || r === undefined) return false;
    const { min, max } = r as { min?: unknown; max?: unknown };
    return typeof min === 'number' && typeof max === 'number' && Number.isFinite(min) && Number.isFinite(max) && min <= max;
  });
}

/** Rango contra el que se valida una pieza: el más permisivo de las comidas donde va (todas si no declara). */
export function mealRangeForSlots(ranges: Record<MealSlot, MealRange> | null, slots: readonly MealSlot[] | null): MealRange | null {
  if (!ranges) return null;
  return widestMealRange((slots?.length ? slots : ALL_SLOTS).map((slot) => ranges[slot]));
}
