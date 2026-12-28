import type { MealSlot } from './meal-slot';
import type { Component, Macros } from './component';
import { macrosForQuantity } from './component';

export interface MealComponentEntry {
  componentId: string;
  quantity: number;
  /** Candado: el ajuste automático nunca puede tocar esta entrada. */
  locked: boolean;
  /** Marcado como comido. */
  eaten?: boolean;
}

/** C1: una comida armada para una fecha/slot con componentes. */
export interface AssembledMeal {
  id: string;
  date: string;
  slot: MealSlot;
  entries: MealComponentEntry[];
  updatedAt: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function createAssembledMeal(id: string, date: string, slot: MealSlot): AssembledMeal {
  return { id, date, slot, entries: [], updatedAt: nowIso() };
}

/** C1: agrega o actualiza la cantidad de un componente en la comida. */
export function setEntry(meal: AssembledMeal, componentId: string, quantity: number, locked = false): AssembledMeal {
  const previous = meal.entries.find((e) => e.componentId === componentId);
  const entries = meal.entries.filter((e) => e.componentId !== componentId);
  entries.push({ componentId, quantity, locked, ...(previous?.eaten ? { eaten: true } : {}) });
  return { ...meal, entries, updatedAt: nowIso() };
}

export function removeEntry(meal: AssembledMeal, componentId: string): AssembledMeal {
  return { ...meal, entries: meal.entries.filter((e) => e.componentId !== componentId), updatedAt: nowIso() };
}

export function toggleLock(meal: AssembledMeal, componentId: string, locked: boolean): AssembledMeal {
  return {
    ...meal,
    entries: meal.entries.map((e) => (e.componentId === componentId ? { ...e, locked } : e)),
    updatedAt: nowIso(),
  };
}

/** Suma de macros de la comida: componentes por cantidad. */
export function mealMacros(meal: AssembledMeal, components: Component[]): Macros {
  const componentMap = new Map(components.map((c) => [c.id, c]));
  const totals: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const entry of meal.entries) {
    const component = componentMap.get(entry.componentId);
    if (!component) continue;
    const m = macrosForQuantity(component, entry.quantity);
    totals.kcal += m.kcal;
    totals.protein += m.protein;
    totals.carbs += m.carbs;
    totals.fat += m.fat;
  }
  return totals;
}

/** Entradas sin marcas de comido: lo comido pertenece a una fecha, no viaja con la combinación. */
export function withoutEaten(entries: MealComponentEntry[]): MealComponentEntry[] {
  return entries.map((entry) => {
    const copy = { ...entry };
    delete copy.eaten;
    return copy;
  });
}

/** C4: copia las entradas de una comida a otra fecha/slot (repetir un día o una comida puntual). */
export function copyMeal(meal: AssembledMeal, newId: string, newDate: string, newSlot: MealSlot = meal.slot): AssembledMeal {
  return {
    id: newId,
    date: newDate,
    slot: newSlot,
    entries: withoutEaten(meal.entries),
    updatedAt: nowIso(),
  };
}
