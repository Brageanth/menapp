import { describe, expect, it } from 'vitest';
import { createComponent, archiveComponent, type NewComponentInput } from './component';
import { createAssembledMeal, setEntry } from './meal-assembly';
import { createBatch } from './component-batch';
import {
  deriveShoppingListFromComponents,
  markPurchasedByIngredients,
  reconcileShoppingList,
  urgentShoppingItemsFromComponents,
  type DerivedShoppingItem,
  type ShoppingListItem,
} from './shopping-list';
import type { Ingredient } from './ingredient';
import type { InventoryItem } from './inventory';

function ing(id: string, name: string, extra: Partial<Ingredient> = {}): Ingredient {
  return { id, name, category: 'despensa', purchaseUnit: 'g', status: 'approved', createdAt: '', updatedAt: '', ...extra };
}

const catalog: Ingredient[] = [
  ing('pollo', 'Pechuga de pollo', { category: 'proteinas' }),
  ing('arroz', 'Arroz', { category: 'despensa' }),
  ing('huevo', 'Huevo', { category: 'proteinas', purchaseUnit: 'unidad', gramsPerUnit: 50 }),
  ing('banano', 'Banano', { category: 'verduras', purchaseUnit: 'unidad', gramsPerUnit: 120 }),
  ing('sal', 'Sal'),
  ing('huevo-batido', 'Huevo batido', { purchaseUnit: 'unidad', mergedInto: 'huevo' }),
];

function baseInput(overrides: Partial<NewComponentInput> = {}): NewComponentInput {
  return {
    name: 'Pollo',
    roles: ['proteina'],
    origin: 'simple',
    unit: 'g',
    portion: { typical: 150, min: 100, max: 250, step: 10 },
    weightState: 'crudo',
    macrosBasis: 'per100g',
    macros: { kcal: 165, protein: 31, carbs: 0, fat: 3.6 },
    ingredients: [{ ingredientId: 'pollo', quantity: 150, unit: 'g' }],
    ...overrides,
  };
}

const NOW = new Date('2026-10-12');
const pollo = createComponent('pollo', baseInput());
const arrozPreparado = createComponent(
  'arroz',
  baseInput({ name: 'Arroz cocido', roles: ['base'], origin: 'preparado', ingredients: [{ ingredientId: 'arroz', quantity: 500, unit: 'g' }], steps: ['Cocinar'] })
);

function mealWith(id: string, date: string, slot: 'A' | 'C' | 'D', componentId: string, qty: number) {
  return setEntry(createAssembledMeal(id, date, slot), componentId, qty);
}

describe('deriveShoppingListFromComponents', () => {
  it('un componente simple escala sus ingredientes a lo servido', () => {
    const { items } = deriveShoppingListFromComponents([mealWith('m1', '2026-10-12', 'A', 'pollo', 300)], [pollo], catalog, [], [], NOW);
    expect(items).toEqual([{ ingredientId: 'pollo', name: 'Pechuga de pollo', quantity: 300, unit: 'g', category: 'proteinas' }]);
  });

  it('resta lo que ya hay en la despensa del mismo ingrediente', () => {
    const inventory: InventoryItem[] = [{ id: 'i1', name: 'pollo', ingredientId: 'pollo', quantity: 100, unit: 'g', location: 'nevera', expiresAt: null, updatedAt: '' }];
    const { items } = deriveShoppingListFromComponents([mealWith('m1', '2026-10-12', 'A', 'pollo', 300)], [pollo], catalog, inventory, [], NOW);
    expect(items[0].quantity).toBe(200);
  });

  it('no pide nada si hay un lote usable del componente', () => {
    const batch = createBatch('b1', pollo, '2026-10-11T00:00:00.000Z', 4, 'nevera');
    const { items } = deriveShoppingListFromComponents([mealWith('m1', '2026-10-12', 'A', 'pollo', 300)], [pollo], catalog, [], [batch], NOW);
    expect(items).toEqual([]);
  });

  it('un preparado aporta su receta una sola vez aunque se use en varias comidas', () => {
    const meals = [mealWith('m1', '2026-10-12', 'A', 'arroz', 150), mealWith('m2', '2026-10-13', 'C', 'arroz', 150)];
    const { items } = deriveShoppingListFromComponents(meals, [arrozPreparado], catalog, [], [], NOW);
    expect(items).toEqual([{ ingredientId: 'arroz', name: 'Arroz', quantity: 500, unit: 'g', category: 'despensa' }]);
  });

  it('un componente archivado no entra en la lista', () => {
    const archived = archiveComponent(pollo);
    const { items, incomplete } = deriveShoppingListFromComponents([mealWith('m1', '2026-10-12', 'A', 'pollo', 300)], [archived], catalog, [], [], NOW);
    expect(items).toEqual([]);
    expect(incomplete).toEqual([]);
  });

  it('el nombre del plato nunca se vuelve ingrediente: un plato sin líneas se reporta como incompleto', () => {
    const sinReceta = { ...createComponent('x', baseInput({ name: 'Salteado de zucchini' })), ingredients: [] };
    const { items, incomplete } = deriveShoppingListFromComponents([mealWith('m1', '2026-10-12', 'C', 'x', 200)], [sinReceta], catalog, [], [], NOW);
    expect(items).toEqual([]);
    expect(incomplete.map((c) => c.name)).toEqual(['Salteado de zucchini']);
  });

  it('un ingrediente fusionado cuenta en el ingrediente vigente', () => {
    const tortilla = createComponent('t', baseInput({ name: 'Tortilla', origin: 'preparado', unit: 'unidad', macrosBasis: 'perUnit', portion: { typical: 1, min: 1, max: 2, step: 1 }, ingredients: [{ ingredientId: 'huevo-batido', quantity: 3, unit: 'unidad', prep: 'batido' }], steps: ['Batir'] }));
    const frito = createComponent('f', baseInput({ name: 'Huevo frito', unit: 'unidad', macrosBasis: 'perUnit', portion: { typical: 2, min: 1, max: 4, step: 1 }, ingredients: [{ ingredientId: 'huevo', quantity: 2, unit: 'unidad' }] }));
    const meals = [mealWith('m1', '2026-10-12', 'D', 'f', 2), mealWith('m2', '2026-10-12', 'C', 't', 1)];
    const { items } = deriveShoppingListFromComponents(meals, [frito, tortilla], catalog, [], [], NOW);
    expect(items).toEqual([expect.objectContaining({ ingredientId: 'huevo', name: 'Huevo', quantity: 5, unit: 'unidad' })]);
  });

  it('suma 100 g de huevo con 2 unidades usando los gramos por unidad', () => {
    const a = createComponent('a', baseInput({ name: 'A', ingredients: [{ ingredientId: 'huevo', quantity: 100, unit: 'g' }] }));
    const b = createComponent('b', baseInput({ name: 'B', ingredients: [{ ingredientId: 'huevo', quantity: 2, unit: 'unidad' }] }));
    const meals = [mealWith('m1', '2026-10-12', 'A', 'a', 150), mealWith('m2', '2026-10-12', 'C', 'b', 150)];
    const { items } = deriveShoppingListFromComponents(meals, [a, b], catalog, [], [], NOW);
    expect(items).toEqual([expect.objectContaining({ ingredientId: 'huevo', quantity: 4, unit: 'unidad' })]);
  });

  it('unidades incompatibles quedan en filas separadas, sin sumarse ni perderse', () => {
    const a = createComponent('a', baseInput({ name: 'A', ingredients: [{ ingredientId: 'sal', quantity: 5, unit: 'g' }] }));
    const b = createComponent('b', baseInput({ name: 'B', ingredients: [{ ingredientId: 'sal', quantity: 2, unit: 'unidad' }] }));
    const meals = [mealWith('m1', '2026-10-12', 'A', 'a', 150), mealWith('m2', '2026-10-12', 'C', 'b', 150)];
    const { items } = deriveShoppingListFromComponents(meals, [a, b], catalog, [], [], NOW);
    expect(items.map((i) => [i.ingredientId, i.quantity, i.unit]).sort()).toEqual([['sal', 2, 'unidad'], ['sal', 5, 'g']]);
  });

  it('2 unidades + 40 g de banano = 2.333 unidades, no 42', () => {
    const a = createComponent('a', baseInput({ name: 'A', ingredients: [{ ingredientId: 'banano', quantity: 2, unit: 'unidad' }] }));
    const b = createComponent('b', baseInput({ name: 'B', ingredients: [{ ingredientId: 'banano', quantity: 36, unit: 'g' }] }));
    const meals = [mealWith('m1', '2026-10-12', 'A', 'a', 150), mealWith('m2', '2026-10-12', 'C', 'b', 150)];
    const { items } = deriveShoppingListFromComponents(meals, [a, b], catalog, [], [], NOW);
    expect(items[0]).toMatchObject({ ingredientId: 'banano', unit: 'unidad', quantity: 2.3 });
  });
});

describe('urgentShoppingItemsFromComponents', () => {
  const pending: ShoppingListItem = { id: 'i1', ingredientId: 'pollo', name: 'Pechuga de pollo', quantity: 300, unit: 'g', category: 'proteinas', purchased: false, updatedAt: '' };
  const urgent = (items: ShoppingListItem[], meals: ReturnType<typeof mealWith>[], batches: ReturnType<typeof createBatch>[] = []) =>
    urgentShoppingItemsFromComponents(items, meals, [pollo], catalog, batches, '2026-10-12', '2026-10-13', NOW);

  it('marca urgente un item pendiente necesario hoy', () => {
    const result = urgent([pending], [mealWith('m1', '2026-10-12', 'A', 'pollo', 300)]);
    expect(result).toHaveLength(1);
    expect(result[0].neededFor).toBe('Pollo');
  });

  it('no marca urgente si ya está comprado', () => {
    expect(urgent([{ ...pending, purchased: true }], [mealWith('m1', '2026-10-12', 'A', 'pollo', 300)])).toEqual([]);
  });

  it('no marca urgente si ya hay un lote usable', () => {
    const batch = createBatch('b1', pollo, '2026-10-11T00:00:00.000Z', 4, 'nevera');
    expect(urgent([pending], [mealWith('m1', '2026-10-12', 'A', 'pollo', 300)], [batch])).toEqual([]);
  });

  it('ignora fechas fuera de hoy/mañana', () => {
    expect(urgent([pending], [mealWith('m1', '2026-10-20', 'A', 'pollo', 300)])).toEqual([]);
  });
});

describe('markPurchasedByIngredients', () => {
  const items: ShoppingListItem[] = [
    { id: 'i1', ingredientId: 'pollo', name: 'Pollo', quantity: 300, unit: 'g', category: 'proteinas', purchased: false, weekStart: '2026-10-11', updatedAt: '' },
    { id: 'i2', ingredientId: 'arroz', name: 'Arroz', quantity: 500, unit: 'g', category: 'despensa', purchased: false, updatedAt: '' },
  ];

  it('marca comprados los del ingrediente indicado', () => {
    const result = markPurchasedByIngredients(items, ['pollo'], '2026-10-11');
    expect(result.find((i) => i.id === 'i1')?.purchased).toBe(true);
    expect(result.find((i) => i.id === 'i2')?.purchased).toBe(false);
  });

  it('no toca los que ya estaban comprados', () => {
    const already = [{ ...items[0], purchased: true, updatedAt: 'orig' }];
    expect(markPurchasedByIngredients(already, ['pollo'], '2026-10-11')[0].updatedAt).toBe('orig');
  });
});

describe('reconcileShoppingList', () => {
  const row = (id: string, ingredientId: string | null, over: Partial<ShoppingListItem> = {}): ShoppingListItem =>
    ({ id, ingredientId, name: 'Huevo', quantity: 3, unit: 'unidad', category: 'proteinas', purchased: false, updatedAt: '', ...over });
  const huevo = (quantity: number, unit = 'unidad'): DerivedShoppingItem => ({ ingredientId: 'huevo', name: 'Huevo', quantity, unit, category: 'proteinas' });

  it('agrega lo nuevo, actualiza la cantidad y quita lo que ya no hace falta', () => {
    const { toAdd, toUpdate, toRemove } = reconcileShoppingList([huevo(5), { ...huevo(1), ingredientId: 'sal', name: 'Sal', unit: 'g' }], [row('a', 'huevo'), row('z', 'pollo')]);
    expect(toAdd.map((i) => i.ingredientId)).toEqual(['sal']);
    expect(toUpdate.map((i) => [i.id, i.quantity])).toEqual([['a', 5]]);
    expect(toRemove).toEqual(['z']);
  });

  it('filas repetidas del mismo ingrediente y unidad: queda una, la pendiente', () => {
    const { toRemove, toUpdate } = reconcileShoppingList([huevo(5)], [row('a', 'huevo', { purchased: true }), row('b', 'huevo')]);
    expect(toRemove).toEqual(['a']);
    expect(toUpdate.map((i) => i.id)).toEqual(['b']);
  });

  it('filas viejas sin ingrediente (por nombre) se descartan', () => {
    const { toRemove } = reconcileShoppingList([huevo(5)], [row('legacy', null, { name: 'de zucchini y zanahoria con cebolla larga' })]);
    expect(toRemove).toEqual(['legacy']);
  });

  it('misma pareja ingrediente+unidad distinta es otra fila', () => {
    const { toAdd } = reconcileShoppingList([huevo(100, 'g')], [row('a', 'huevo')]);
    expect(toAdd).toHaveLength(1);
  });
});
