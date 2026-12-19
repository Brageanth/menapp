import type { Component } from './component';
import type { InventoryItem } from './inventory';
import type { Ingredient } from './ingredient';
import type { ComponentBatch } from './component-batch';
import type { FlavorPair } from './flavor-pair';
import type { ComponentRating } from './component-rating';
import type { MealTemplate } from './meal-template';
import { createDefaultTemplate } from './meal-template';
import type { AssembledMeal, MealComponentEntry } from './meal-assembly';
import { completeMeal } from './meal-compose';
import type { MacroTarget } from './meal-sizing';
import { sizeDayWithComplements } from './meal-complement';
import { recentlyUsedComponentIds, recentUseCounts } from './suggestion';
import { SLOT_KCAL_WEIGHTS, slotKcalShares, type MealSlot } from './meal-slot';
import { mealRangeFor } from './meal-range';

export interface WeekPlanAssignment {
  date: string;
  slot: MealSlot;
  entries: MealComponentEntry[];
}

export interface WeekPlanInput {
  dates: string[];
  slots: MealSlot[];
  templates: MealTemplate[];
  components: Component[];
  inventory: InventoryItem[];
  catalog: Ingredient[];
  batches: ComponentBatch[];
  flavorPairs: FlavorPair[];
  ratings: ComponentRating[];
  /** Comidas ya existentes (otras semanas) — alimentan la ventana de variedad junto con lo generado en esta corrida. */
  existingMeals: AssembledMeal[];
  /** Meta diaria de macros, o null si no hay meta configurada (porciones típicas sin dimensionar). */
  dailyTarget: MacroTarget | null;
  varietyWindowDays: number;
  now: Date;
}

/** Días hacia atrás que cuentan para preferir lo menos usado (una semana). */
const USE_COUNT_HORIZON_DAYS = 7;

/** Peso de un uso el mismo día: supera a un uso reciente de otro día, así almuerzo y cena no repiten aunque todo esté en la ventana. */
const SAME_DAY_USE_WEIGHT = 10;

function withSameDayCounts(counts: Map<string, number>, sameDayEntries: MealComponentEntry[]): Map<string, number> {
  const merged = new Map(counts);
  for (const e of sameDayEntries) merged.set(e.componentId, (merged.get(e.componentId) ?? 0) + SAME_DAY_USE_WEIGHT);
  return merged;
}

/** La ventana de variedad solo mira días anteriores; lo ya elegido hoy en otras comidas también cuenta como usado. */
function withSameDayIds(recentlyUsed: Set<string>, sameDayEntries: MealComponentEntry[]): Set<string> {
  return new Set([...recentlyUsed, ...sameDayEntries.map((e) => e.componentId)]);
}

/**
 * E1/C5 a nivel semana: la versión "Generar menú" sobre componentes. Por cada día: (1) elige qué va en
 * cada comida con el motor de sugerencias, tratando lo ya generado como historial para no repetir
 * (ventana de variedad, 3 días por defecto), y (2) dimensiona las porciones del día completo contra la
 * meta diaria de macros con `sizeMeals`.
 */
export function generateWeekPlan(input: WeekPlanInput): WeekPlanAssignment[] {
  const { dates, slots, templates, components, dailyTarget, varietyWindowDays, now } = input;
  const generatedSoFar: AssembledMeal[] = [];
  // Con menos de 4 comidas en el día, cada parte se renormaliza (mismo criterio que mealKcalTargets).
  const shares = slotKcalShares(slots);
  const mealRanges = slots.map((slot, i) => (dailyTarget ? mealRangeFor(dailyTarget, slot, shares[i]) : null));
  const results: WeekPlanAssignment[] = [];

  for (const date of dates) {
    const dayMeals: MealComponentEntry[][] = [];

    for (const [slotIndex, slot] of slots.entries()) {
      const template = templates.find((t) => t.slot === slot) ?? createDefaultTemplate(`default-${slot}`, slot);
      const history = [...input.existingMeals, ...generatedSoFar];
      const recentlyUsed = withSameDayIds(recentlyUsedComponentIds(history, date, varietyWindowDays), dayMeals.flat());
      const useCounts = withSameDayCounts(recentUseCounts(history, date, USE_COUNT_HORIZON_DAYS), dayMeals.flat());
      const entries = completeMeal({
        template,
        slot,
        entries: [],
        components,
        inventory: input.inventory,
        catalog: input.catalog,
        batches: input.batches,
        flavorPairs: input.flavorPairs,
        ratings: input.ratings,
        recentlyUsedComponentIds: recentlyUsed,
        recentUseCounts: useCounts,
        slotKcalTarget: dailyTarget?.kcal != null ? dailyTarget.kcal * SLOT_KCAL_WEIGHTS[slot] : null,
        mealRange: mealRanges[slotIndex],
        onlyRequired: true,
        now,
      });
      dayMeals.push(entries);
      generatedSoFar.push({ id: `${date}-${slot}`, date, slot, entries, updatedAt: now.toISOString() });
    }

    const sized = dailyTarget
      ? sizeDayWithComplements({
          meals: dayMeals,
          components,
          target: dailyTarget,
          mealKcalTargets: dailyTarget.kcal != null ? shares.map((share) => dailyTarget.kcal! * share) : undefined,
          mealRanges,
          contextFor: (i) => ({
            candidates: components,
            slot: slots[i],
            inventory: input.inventory,
            catalog: input.catalog,
            batches: input.batches,
            flavorPairs: input.flavorPairs,
            ratings: input.ratings,
            recentlyUsedComponentIds: withSameDayIds(
              recentlyUsedComponentIds([...input.existingMeals, ...generatedSoFar], date, varietyWindowDays),
              dayMeals.flatMap((meal, j) => (j === i ? [] : meal))
            ),
            recentUseCounts: withSameDayCounts(
              recentUseCounts([...input.existingMeals, ...generatedSoFar], date, USE_COUNT_HORIZON_DAYS),
              dayMeals.flatMap((meal, j) => (j === i ? [] : meal))
            ),
            alreadyInMeal: dayMeals[i].map((e) => e.componentId),
            remainingKcal: null,
            now,
          }),
        })
      : dayMeals;
    slots.forEach((slot, i) => {
      results.push({ date, slot, entries: sized[i] });
      // el historial de variedad solo mira ids, pero dejamos la comida ya dimensionada para coherencia.
      generatedSoFar[generatedSoFar.length - slots.length + i].entries = sized[i];
    });
  }

  return results;
}
