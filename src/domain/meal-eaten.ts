import type { Component, Macros } from './component';
import { mealMacros, type AssembledMeal } from './meal-assembly';

export type EatenState = 'none' | 'partial' | 'all';

/** Estado del plato derivado de las marcas de sus componentes. */
export function eatenState(meal: AssembledMeal | undefined): EatenState {
  const entries = meal?.entries ?? [];
  const eaten = entries.filter((e) => e.eaten).length;
  if (eaten === 0) return 'none';
  return eaten === entries.length ? 'all' : 'partial';
}

export function hasEaten(meal: AssembledMeal | undefined): boolean {
  return eatenState(meal) !== 'none';
}

/** Marca o desmarca un componente; con componentId null, todo el plato. */
export function setEaten(meal: AssembledMeal, componentId: string | null, eaten: boolean): AssembledMeal {
  return {
    ...meal,
    entries: meal.entries.map((e) => (componentId === null || e.componentId === componentId ? { ...e, eaten } : e)),
    updatedAt: new Date().toISOString(),
  };
}

/** Macros de lo marcado como comido en las comidas dadas. */
export function eatenMacros(meals: AssembledMeal[], components: Component[]): Macros {
  const totals: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const meal of meals) {
    const m = mealMacros({ ...meal, entries: meal.entries.filter((e) => e.eaten) }, components);
    totals.kcal += m.kcal;
    totals.protein += m.protein;
    totals.carbs += m.carbs;
    totals.fat += m.fat;
  }
  return totals;
}
