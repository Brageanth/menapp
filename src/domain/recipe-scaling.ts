import type { Component } from './component';
import type { RecipeLine } from './ingredient';

type RecipeSource = Pick<Component, 'portion' | 'ingredients' | 'recipeBase'>;

/** Cantidad (en la unidad del componente) que rinden los ingredientes tal como están escritos. */
export function recipeBaseOf(c: Pick<Component, 'portion' | 'recipeBase'>): number {
  return c.recipeBase && c.recipeBase > 0 ? c.recipeBase : c.portion.typical;
}

/** Ingredientes escalados a la cantidad servida. */
export function scaleIngredients(c: RecipeSource, served: number): RecipeLine[] {
  const factor = served / recipeBaseOf(c);
  return (c.ingredients ?? []).map((i) => ({ ...i, quantity: i.quantity * factor }));
}

const COUNT_UNITS = ['unidad', 'unidades', 'u', 'huevo', 'huevos', 'diente', 'dientes', 'rebanada', 'rebanadas'];

/** Texto legible: gramos/ml enteros (o 1 decimal si <10), unidades contables a medios. */
export function formatIngredientQuantity(i: Pick<RecipeLine, 'quantity' | 'unit'>): string {
  const unit = i.unit.trim().toLowerCase();
  let q: number;
  if (COUNT_UNITS.includes(unit)) q = Math.round(i.quantity * 2) / 2;
  else if (i.quantity < 10) q = Math.round(i.quantity * 10) / 10;
  else q = Math.round(i.quantity);
  return `${q} ${i.unit}`;
}
