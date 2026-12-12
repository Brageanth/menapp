import type { Component } from './component';
import type { InventoryItem } from './inventory';
import { convertToUnit, type CanonicalUnit } from './quantity';

export type IngredientCategory = 'verduras' | 'proteinas' | 'despensa' | 'otros';
export type IngredientStatus = 'approved' | 'pending';

/**
 * Un producto que se compra en la tienda. Dos líneas de receta son el mismo ingrediente solo si
 * apuntan al mismo `id`: nunca se decide por parecido de texto.
 */
export interface Ingredient {
  id: string;
  name: string;
  category: IngredientCategory;
  /** Unidad en la que se compra y se lleva el stock: g, ml o unidad. */
  purchaseUnit: CanonicalUnit;
  /** Gramos por unidad — permite comparar "2 unidades" contra "40 g". */
  gramsPerUnit?: number;
  status: IngredientStatus;
  /** Si no es null, este ingrediente se fusionó en ese otro y ya no se usa. */
  mergedInto?: string;
  createdAt: string;
  updatedAt: string;
}

/** Línea de receta. `prep` (batido, picada…) es solo texto: nunca cambia lo que se compra. */
export interface RecipeLine {
  ingredientId: string;
  quantity: number;
  unit: string;
  prep?: string;
}

export interface NewIngredientInput {
  name: string;
  category: IngredientCategory;
  purchaseUnit: CanonicalUnit;
  gramsPerUnit?: number;
}

/** Misma identidad de nombre: sin mayúsculas, acentos ni espacios repetidos. No agrupa variantes. */
export function normalizeIngredientName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ');
}

/** Ingredientes vigentes (los fusionados en otro quedan fuera). */
export function activeIngredients(catalog: Ingredient[]): Ingredient[] {
  return catalog.filter((i) => !i.mergedInto);
}

export function findIngredientByName(catalog: Ingredient[], name: string): Ingredient | undefined {
  const key = normalizeIngredientName(name);
  if (!key) return undefined;
  return activeIngredients(catalog).find((i) => normalizeIngredientName(i.name) === key);
}

/** Para el buscador del catálogo: subcadena, los que empiezan por la consulta primero. */
export function searchIngredients(catalog: Ingredient[], query: string): Ingredient[] {
  const q = normalizeIngredientName(query);
  const active = activeIngredients(catalog);
  if (!q) return [...active].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const hits = active.filter((i) => normalizeIngredientName(i.name).includes(q));
  const starts = (i: Ingredient) => (normalizeIngredientName(i.name).startsWith(q) ? 0 : 1);
  return hits.sort((a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name, 'es'));
}

/** El id vigente de un ingrediente: sigue merged_into hasta el final (con tope contra ciclos). */
export function resolveIngredientId(catalog: Ingredient[], id: string): string {
  const byId = new Map(catalog.map((i) => [i.id, i]));
  let current = id;
  for (let hops = 0; hops < 20; hops++) {
    const next = byId.get(current)?.mergedInto;
    if (!next) return current;
    current = next;
  }
  return current;
}

export function createIngredient(id: string, input: NewIngredientInput, status: IngredientStatus): Ingredient {
  const name = input.name.trim();
  if (!name) throw new Error('El ingrediente necesita un nombre.');
  const now = new Date().toISOString();
  return {
    id,
    name,
    category: input.category,
    purchaseUnit: input.purchaseUnit,
    ...(input.gramsPerUnit && input.gramsPerUnit > 0 ? { gramsPerUnit: input.gramsPerUnit } : {}),
    status,
    createdAt: now,
    updatedAt: now,
  };
}

export function pendingIngredients(catalog: Ingredient[]): Ingredient[] {
  return activeIngredients(catalog).filter((i) => i.status === 'pending');
}

export function approveIngredient(ingredient: Ingredient): Ingredient {
  return { ...ingredient, status: 'approved', updatedAt: new Date().toISOString() };
}

/** Cantidad de una línea expresada en la unidad de compra del ingrediente, o null si no se pueden comparar. */
export function lineAmountInPurchaseUnit(line: RecipeLine, ingredient: Ingredient): number | null {
  return convertToUnit({ quantity: line.quantity, unit: line.unit }, ingredient.purchaseUnit, ingredient.gramsPerUnit);
}

/** Líneas bien formadas: las de recetas viejas (solo con nombre) se ignoran en vez de adivinarse. */
export function validLines(c: Pick<Component, 'ingredients'>): RecipeLine[] {
  return (c.ingredients ?? []).filter((l) => typeof l?.ingredientId === 'string' && l.ingredientId.length > 0);
}

export interface MergeInput {
  catalog: Ingredient[];
  components: Component[];
  inventory: InventoryItem[];
}

export interface MergeResult {
  /** Filas del catálogo que cambiaron (el fusionado y los que apuntaban a él). */
  ingredients: Ingredient[];
  /** Solo los componentes cuyas líneas se reescribieron. */
  components: Component[];
  /** Solo las filas de despensa que se reasignaron. */
  inventory: InventoryItem[];
}

/**
 * "Es igual a…": reescribe las líneas (y la despensa) del ingrediente `sourceId` al id destino y deja
 * `sourceId` con merged_into. Sin auditoría ni parecido de texto: lo decide quien lo llama.
 */
export function mergeIngredientInto(sourceId: string, targetId: string, input: MergeInput): MergeResult {
  if (sourceId === targetId) throw new Error('No se puede fusionar un ingrediente consigo mismo.');
  const source = input.catalog.find((i) => i.id === sourceId);
  const target = input.catalog.find((i) => i.id === targetId);
  if (!source || !target) throw new Error('Ingrediente no encontrado.');
  if (target.mergedInto) throw new Error('El destino ya fue fusionado en otro ingrediente.');
  const now = new Date().toISOString();

  const ingredients: Ingredient[] = [{ ...source, mergedInto: targetId, status: 'approved', updatedAt: now }];
  for (const i of input.catalog) {
    if (i.mergedInto === sourceId) ingredients.push({ ...i, mergedInto: targetId, updatedAt: now });
  }

  const components = input.components
    .filter((c) => c.ingredients?.some((l) => l.ingredientId === sourceId))
    .map((c) => ({
      ...c,
      ingredients: c.ingredients!.map((l) => (l.ingredientId === sourceId ? { ...l, ingredientId: targetId } : l)),
      updatedAt: now,
    }));

  const inventory = input.inventory
    .filter((i) => i.ingredientId === sourceId)
    .map((i) => ({ ...i, ingredientId: targetId, updatedAt: now }));

  return { ingredients, components, inventory };
}
