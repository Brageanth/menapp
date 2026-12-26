import type { InventoryItem } from './inventory';
import { stockAvailable } from './inventory';
import { lineAmountInPurchaseUnit, resolveIngredientId, type Ingredient, type IngredientCategory } from './ingredient';
import { canonicalAmount, roundAmount } from './quantity';
import type { Component } from './component';
import type { AssembledMeal } from './meal-assembly';
import type { ComponentBatch } from './component-batch';
import { usableBatchesForComponent } from './component-batch';
import { scaleIngredients } from './recipe-scaling';
import { isDone, itemsForWeek } from './shopping-week';

export type ShoppingCategory = IngredientCategory;

export const CATEGORY_LABELS: Record<ShoppingCategory, string> = {
  verduras: 'Verduras',
  proteinas: 'Proteínas',
  despensa: 'Despensa',
  otros: 'Otros',
};

export interface ShoppingListItem {
  id: string;
  /** null = fila vieja sin ingrediente: se descarta en la próxima reconciliación. */
  ingredientId: string | null;
  name: string;
  quantity: number;
  unit: string;
  category: ShoppingCategory;
  /** Marca manual de la semana `weekStart`; lo cubierto por `haveQuantity` se calcula (ver shopping-week). */
  purchased: boolean;
  weekStart?: string | null;
  /** Cuánto hay en casa, en `unit`. */
  haveQuantity?: number | null;
  updatedAt: string;
}

export interface DerivedShoppingItem {
  ingredientId: string;
  name: string;
  quantity: number;
  unit: string;
  category: ShoppingCategory;
}

export interface ShoppingDerivation {
  items: DerivedShoppingItem[];
  /** Platos armados cuya receta no tiene ingredientes utilizables: no se compra nada por ellos hasta completarlos. */
  incomplete: Component[];
}

interface Need {
  ingredient: Ingredient;
  unit: string;
  quantity: number;
}

function needKey(ingredientId: string, unit: string): string {
  return `${ingredientId}|${unit}`;
}

/** Componentes activos que se necesitan comprar: sin lote usable y, si es preparado, una sola vez. */
function componentsToBuy(meals: AssembledMeal[], componentMap: Map<string, Component>, batches: ComponentBatch[], now: Date) {
  const result: { component: Component; served: number }[] = [];
  const preparadoHandled = new Set<string>();
  for (const meal of meals) {
    for (const entry of meal.entries) {
      const component = componentMap.get(entry.componentId);
      if (!component || component.status === 'archived') continue;
      if (usableBatchesForComponent(batches, component.id, now).length > 0) continue;
      if (component.origin === 'preparado') {
        if (preparadoHandled.has(component.id)) continue;
        preparadoHandled.add(component.id);
      }
      result.push({ component, served: entry.quantity });
    }
  }
  return result;
}

function ingredientsById(catalog: Ingredient[]): (id: string) => Ingredient | undefined {
  const byId = new Map(catalog.map((i) => [i.id, i]));
  return (id) => byId.get(resolveIngredientId(catalog, id));
}

/**
 * G1: lo que falta comprar para las comidas armadas con componentes (Armar). Todo sale de las líneas de
 * receta de cada plato (también los simples): se agrupa por ingrediente del catálogo y nunca por texto.
 * Un componente con un lote usable se asume cubierto; un preparado aporta su receta una sola vez aunque
 * se use en varias comidas; los archivados no cuentan. Las cantidades se suman en la unidad de compra
 * del ingrediente cuando se pueden comparar (usando sus gramos por unidad); si no, quedan en filas
 * aparte en vez de sumarse a ciegas. Un plato sin ingredientes nunca se compra por su nombre: se
 * devuelve en `incomplete`.
 */
export function deriveShoppingListFromComponents(
  meals: AssembledMeal[],
  components: Component[],
  catalog: Ingredient[],
  inventory: InventoryItem[],
  batches: ComponentBatch[],
  now: Date
): ShoppingDerivation {
  const componentMap = new Map(components.map((c) => [c.id, c]));
  const lookup = ingredientsById(catalog);
  const needed = new Map<string, Need>();
  const incomplete = new Map<string, Component>();

  for (const { component, served } of componentsToBuy(meals, componentMap, batches, now)) {
    const lines = scaleIngredients(component, served);
    let usable = 0;
    for (const line of lines) {
      const ingredient = lookup(line.ingredientId);
      if (!ingredient) continue;
      usable++;
      const converted = lineAmountInPurchaseUnit(line, ingredient);
      const amount = converted !== null ? { quantity: converted, unit: ingredient.purchaseUnit } : canonicalAmount(line.quantity, line.unit);
      const key = needKey(ingredient.id, amount.unit);
      const existing = needed.get(key);
      needed.set(key, { ingredient, unit: amount.unit, quantity: roundAmount((existing?.quantity ?? 0) + amount.quantity) });
    }
    if (usable === 0) incomplete.set(component.id, component);
  }

  const items: DerivedShoppingItem[] = [];
  for (const { ingredient, unit, quantity } of needed.values()) {
    // Sin stock comparable (ej. hay "3 unidades" y se pide en g) no se descuenta nada: mejor comprar de más.
    const have = stockAvailable(inventory, ingredient.id, unit, ingredient.gramsPerUnit) ?? 0;
    const missing = roundAmount(quantity - have);
    if (missing > 0) items.push({ ingredientId: ingredient.id, name: ingredient.name, quantity: missing, unit, category: ingredient.category });
  }
  return { items, incomplete: [...incomplete.values()] };
}

/** G2: al confirmar una factura, lo que ya se compró deja de hacer falta en la lista. */
export function markPurchasedByIngredients(items: ShoppingListItem[], ingredientIds: string[], week: string): ShoppingListItem[] {
  const now = new Date().toISOString();
  const bought = new Set(ingredientIds);
  return items.map((item) => {
    const [current] = itemsForWeek([item], week);
    if (current.purchased || !item.ingredientId || !bought.has(item.ingredientId)) return item;
    return { ...current, purchased: true, updatedAt: now };
  });
}

/**
 * Items pendientes que hacen falta para una comida armada hoy o mañana (ventana de 24h), para la
 * sección "Comprar pronto" de Avisos/Hoy. Un item puede aparecer en varios componentes; se devuelve
 * una vez con el primero que lo necesita.
 */
export interface UrgentShoppingItem extends ShoppingListItem {
  neededFor: string;
}

export function urgentShoppingItemsFromComponents(
  items: ShoppingListItem[],
  meals: AssembledMeal[],
  components: Component[],
  catalog: Ingredient[],
  batches: ComponentBatch[],
  todayDateKey: string,
  tomorrowDateKey: string,
  now: Date
): UrgentShoppingItem[] {
  const componentMap = new Map(components.map((c) => [c.id, c]));
  const soon = meals.filter((m) => m.date === todayDateKey || m.date === tomorrowDateKey);
  const neededBy = new Map<string, string>();

  for (const { component } of componentsToBuy(soon, componentMap, batches, now)) {
    for (const line of component.ingredients ?? []) {
      const id = resolveIngredientId(catalog, line.ingredientId);
      if (!neededBy.has(id)) neededBy.set(id, component.name);
    }
  }

  const result: UrgentShoppingItem[] = [];
  for (const item of items) {
    if (isDone(item) || !item.ingredientId) continue;
    const neededFor = neededBy.get(item.ingredientId);
    if (neededFor) result.push({ ...item, neededFor });
  }
  return result;
}

export function reconcileShoppingList(
  derived: DerivedShoppingItem[],
  existing: ShoppingListItem[],
  week?: string
): { toAdd: ShoppingListItem[]; toUpdate: ShoppingListItem[]; toRemove: string[] } {
  const now = new Date().toISOString();
  const keyOf = (i: { ingredientId: string | null; unit: string }) => (i.ingredientId ? needKey(i.ingredientId, i.unit) : null);

  // Filas repetidas del mismo ingrediente y unidad: sobrevive una sola — la que tenga marca o "tengo" de
  // esta semana (la más reciente); si ninguna, la pendiente (una comprada vieja no cubre lo que falta), si
  // no la primera. Las filas sin ingrediente son legado: se descartan.
  const hasState = (e: ShoppingListItem) => !!week && e.weekStart === week && (e.purchased || !!e.haveQuantity);
  const beats = (e: ShoppingListItem, kept: ShoppingListItem) =>
    hasState(e) ? !hasState(kept) || e.updatedAt > kept.updatedAt : !hasState(kept) && kept.purchased && !e.purchased;
  const keptByKey = new Map<string, ShoppingListItem>();
  const toRemove: string[] = [];
  for (const e of existing) {
    const key = keyOf(e);
    if (!key) {
      toRemove.push(e.id);
      continue;
    }
    const kept = keptByKey.get(key);
    if (!kept) keptByKey.set(key, e);
    else if (beats(e, kept)) {
      toRemove.push(kept.id);
      keptByKey.set(key, e);
    } else toRemove.push(e.id);
  }
  const derivedKeys = new Set(derived.map((d) => needKey(d.ingredientId, d.unit)));
  for (const [key, row] of keptByKey) if (!derivedKeys.has(key)) toRemove.push(row.id);

  const toAdd: ShoppingListItem[] = [];
  const toUpdate: ShoppingListItem[] = [];
  for (const d of derived) {
    const match = keptByKey.get(needKey(d.ingredientId, d.unit));
    if (!match) {
      toAdd.push({ id: crypto.randomUUID(), ingredientId: d.ingredientId, name: d.name, quantity: d.quantity, unit: d.unit, category: d.category, purchased: false, updatedAt: now });
    } else if (match.name !== d.name || match.quantity !== d.quantity || match.category !== d.category) {
      toUpdate.push({ ...match, name: d.name, quantity: d.quantity, category: d.category, updatedAt: now });
    }
  }
  return { toAdd, toUpdate, toRemove: [...new Set(toRemove)] };
}
