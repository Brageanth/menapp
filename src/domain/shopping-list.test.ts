import { describe, expect, it } from 'vitest';
import { createComponent, type NewComponentInput } from './component';
import { createAssembledMeal, setEntry } from './meal-assembly';
import { createBatch } from './component-batch';
import {
  deriveShoppingListFromComponents,
  markPurchasedByNames,
  reconcileShoppingList,
  guessCategory,
  urgentShoppingItemsFromComponents,
} from './shopping-list';
import type { InventoryItem } from './inventory';
import type { ShoppingListItem } from './shopping-list';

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
    ...overrides,
  };
}

const pollo = createComponent('pollo', baseInput());
const arrozPreparado = createComponent(
  'arroz',
  baseInput({ name: 'Arroz cocido', roles: ['base'], origin: 'preparado', ingredients: [{ name: 'arroz crudo', quantity: 500, unit: 'g' }], steps: ['Cocinar'] })
);

describe('deriveShoppingListFromComponents', () => {
  it('pide un componente simple que falta en inventario', () => {
    let meal = createAssembledMeal('m1', '2026-10-12', 'A');
    meal = setEntry(meal, 'pollo', 300);
    const result = deriveShoppingListFromComponents([meal], [pollo], [], [], new Date('2026-10-12'));
    expect(result).toEqual([{ name: 'Pollo', quantity: 300, unit: 'g', category: 'proteinas' }]);
  });

  it('resta lo que ya hay en inventario', () => {
    let meal = createAssembledMeal('m1', '2026-10-12', 'A');
    meal = setEntry(meal, 'pollo', 300);
    const inventory: InventoryItem[] = [{ id: 'i1', name: 'Pollo', quantity: 100, unit: 'g', location: 'nevera', expiresAt: null, updatedAt: '' }];
    const result = deriveShoppingListFromComponents([meal], [pollo], inventory, [], new Date('2026-10-12'));
    expect(result[0].quantity).toBe(200);
  });

  it('no pide nada si hay un lote usable del componente', () => {
    let meal = createAssembledMeal('m1', '2026-10-12', 'A');
    meal = setEntry(meal, 'pollo', 300);
    const batch = createBatch('b1', pollo, '2026-10-11T00:00:00.000Z', 4, 'nevera');
    const result = deriveShoppingListFromComponents([meal], [pollo], [], [batch], new Date('2026-10-12'));
    expect(result).toEqual([]);
  });

  it('expande un componente preparado en sus ingredientes crudos', () => {
    let meal = createAssembledMeal('m1', '2026-10-12', 'A');
    meal = setEntry(meal, 'arroz', 150);
    const result = deriveShoppingListFromComponents([meal], [arrozPreparado], [], [], new Date('2026-10-12'));
    expect(result).toEqual([{ name: 'arroz crudo', quantity: 500, unit: 'g', category: 'despensa' }]);
  });

  it('no repite ingredientes de un preparado usado en varias comidas', () => {
    let m1 = createAssembledMeal('m1', '2026-10-12', 'A');
    m1 = setEntry(m1, 'arroz', 150);
    let m2 = createAssembledMeal('m2', '2026-10-13', 'C');
    m2 = setEntry(m2, 'arroz', 150);
    const result = deriveShoppingListFromComponents([m1, m2], [arrozPreparado], [], [], new Date('2026-10-12'));
    expect(result).toEqual([{ name: 'arroz crudo', quantity: 500, unit: 'g', category: 'despensa' }]);
  });

});

describe('urgentShoppingItemsFromComponents', () => {
  const pending: ShoppingListItem = { id: 'i1', name: 'Pollo', quantity: 300, unit: 'g', category: 'proteinas', purchased: false, updatedAt: '' };

  it('marca urgente un item pendiente necesario hoy', () => {
    let meal = createAssembledMeal('m1', '2026-10-12', 'A');
    meal = setEntry(meal, 'pollo', 300);
    const result = urgentShoppingItemsFromComponents([pending], [meal], [pollo], [], '2026-10-12', '2026-10-13', new Date('2026-10-12'));
    expect(result).toHaveLength(1);
    expect(result[0].neededFor).toBe('Pollo');
  });

  it('no marca urgente si ya está comprado', () => {
    const bought = { ...pending, purchased: true };
    let meal = createAssembledMeal('m1', '2026-10-12', 'A');
    meal = setEntry(meal, 'pollo', 300);
    const result = urgentShoppingItemsFromComponents([bought], [meal], [pollo], [], '2026-10-12', '2026-10-13', new Date('2026-10-12'));
    expect(result).toEqual([]);
  });

  it('no marca urgente si ya hay un lote usable', () => {
    let meal = createAssembledMeal('m1', '2026-10-12', 'A');
    meal = setEntry(meal, 'pollo', 300);
    const batch = createBatch('b1', pollo, '2026-10-11T00:00:00.000Z', 4, 'nevera');
    const result = urgentShoppingItemsFromComponents([pending], [meal], [pollo], [batch], '2026-10-12', '2026-10-13', new Date('2026-10-12'));
    expect(result).toEqual([]);
  });

  it('ignora fechas fuera de hoy/mañana', () => {
    let meal = createAssembledMeal('m1', '2026-10-20', 'A');
    meal = setEntry(meal, 'pollo', 300);
    const result = urgentShoppingItemsFromComponents([pending], [meal], [pollo], [], '2026-10-12', '2026-10-13', new Date('2026-10-12'));
    expect(result).toEqual([]);
  });
});

describe('markPurchasedByNames', () => {
  const items: ShoppingListItem[] = [
    { id: 'i1', name: 'Pollo', quantity: 300, unit: 'g', category: 'proteinas', purchased: false, updatedAt: '' },
    { id: 'i2', name: 'Arroz', quantity: 500, unit: 'g', category: 'despensa', purchased: false, updatedAt: '' },
  ];

  it('marca comprados los que coinciden por nombre', () => {
    const result = markPurchasedByNames(items, ['pollo']);
    expect(result.find((i) => i.id === 'i1')?.purchased).toBe(true);
    expect(result.find((i) => i.id === 'i2')?.purchased).toBe(false);
  });

  it('no toca los que ya estaban comprados', () => {
    const already = [{ ...items[0], purchased: true, updatedAt: 'orig' }];
    const result = markPurchasedByNames(already, ['pollo']);
    expect(result[0].updatedAt).toBe('orig');
  });
});

describe('huevo frito vs huevo', () => {
  const huevoFrito = createComponent(
    'hf',
    baseInput({ name: 'Huevo frito', unit: 'unidad', macrosBasis: 'perUnit', portion: { typical: 2, min: 1, max: 4, step: 1 }, shoppingName: 'huevo' })
  );
  const tortilla = createComponent(
    'tortilla',
    baseInput({ name: 'Tortilla', origin: 'preparado', unit: 'unidad', macrosBasis: 'perUnit', portion: { typical: 1, min: 1, max: 2, step: 1 }, ingredients: [{ name: 'huevos', quantity: 3, unit: 'unidad' }], steps: ['Batir'] })
  );

  it('un componente simple se compra con su shoppingName y se suma con huevos de recetas', () => {
    let m1 = createAssembledMeal('m1', '2026-10-12', 'D');
    m1 = setEntry(m1, 'hf', 2);
    let m2 = createAssembledMeal('m2', '2026-10-12', 'C');
    m2 = setEntry(m2, 'tortilla', 1);
    const result = deriveShoppingListFromComponents([m1, m2], [huevoFrito, tortilla], [], [], new Date('2026-10-12'));
    expect(result).toEqual([expect.objectContaining({ name: 'huevo', quantity: 5, unit: 'unidad' })]);
  });

  it('una ensalada con varios productos reparte la cantidad entre ellos', () => {
    const ensalada = createComponent('ens', baseInput({ name: 'Ensalada de lechuga y tomate', shoppingName: 'lechuga, tomate' }));
    let m = createAssembledMeal('m1', '2026-10-12', 'A');
    m = setEntry(m, 'ens', 320);
    const result = deriveShoppingListFromComponents([m], [ensalada], [], [], new Date('2026-10-12'));
    expect(result.map((r) => [r.name, r.quantity])).toEqual([['lechuga', 160], ['tomate', 160]]);
  });

  it('reconcile quita "Huevo frito" y deja una sola fila de huevo', () => {
    const row = (id: string, name: string): ShoppingListItem => ({ id, name, quantity: 3, unit: 'unidad', category: 'proteinas', purchased: false, updatedAt: '' });
    const derived = [{ name: 'huevo', quantity: 5, unit: 'unidad', category: 'proteinas' as const }];
    const { toAdd, toUpdate, toRemove } = reconcileShoppingList(derived, [row('a', 'huevos'), row('b', 'Huevo frito'), row('c', 'huevo')]);
    expect(toAdd).toEqual([]);
    expect(toUpdate.map((i) => i.id)).toEqual(['a']);
    expect(toRemove.sort()).toEqual(['b', 'c']);
  });
});

describe('reconcileShoppingList con nombres de preparación', () => {
  const row = (id: string, name: string, purchased: boolean): ShoppingListItem => ({ id, name, quantity: 110, unit: 'g', category: 'verduras', purchased, updatedAt: '' });

  it('"cebolla picada" y "cebolla" son una sola fila: queda la pendiente, con el nombre limpio', () => {
    const derived = [{ name: 'cebolla', quantity: 140, unit: 'g', category: 'verduras' as const }];
    const { toAdd, toUpdate, toRemove } = reconcileShoppingList(derived, [row('a', 'cebolla', true), row('b', 'cebolla picada', false)]);
    expect(toAdd).toEqual([]);
    expect(toRemove).toEqual(['a']);
    expect(toUpdate).toEqual([expect.objectContaining({ id: 'b', name: 'cebolla', quantity: 140 })]);
  });
});

describe('guessCategory', () => {
  it('compara palabras completas: "fresca" no es "res"', () => {
    expect(guessCategory('Guanabana fresca en trozos')).toBe('verduras');
    expect(guessCategory('Mango')).toBe('verduras');
    expect(guessCategory('Pechuga de pollo')).toBe('proteinas');
    expect(guessCategory('Chorizo santarosano')).toBe('proteinas');
    expect(guessCategory('Cereal con leche')).toBe('despensa');
  });
});

describe('productos genéricos vs específicos', () => {
  const comp = (id: string, name: string, shoppingName?: string) =>
    createComponent(id, baseInput({ name, roles: ['proteina'], shoppingName }));
  const derive = (components: ReturnType<typeof comp>[], qty = 60) => {
    const meals = components.map((c, i) => setEntry(createAssembledMeal(`m${i}`, '2026-10-12', 'A'), c.id, qty));
    return deriveShoppingListFromComponents(meals, components, [], [], new Date('2026-10-12'));
  };

  it('un genérico ("queso") lo cubre cualquier específico que ya hay que comprar', () => {
    const result = derive([comp('q', 'Queso'), comp('qd', 'Queso doble crema')]);
    expect(result).toEqual([{ name: 'Queso doble crema', quantity: 120, unit: 'g', category: 'despensa' }]);
  });

  it('el genérico se suma al específico con más cantidad', () => {
    const meals = [
      setEntry(createAssembledMeal('m0', '2026-10-12', 'A'), 'q', 20),
      setEntry(createAssembledMeal('m1', '2026-10-12', 'C'), 'qf', 30),
      setEntry(createAssembledMeal('m2', '2026-10-13', 'C'), 'qd', 80),
    ];
    const components = [comp('q', 'Queso'), comp('qf', 'Queso fresco'), comp('qd', 'Queso doble crema')];
    const result = deriveShoppingListFromComponents(meals, components, [], [], new Date('2026-10-12'));
    expect(result.map((r) => [r.name, r.quantity]).sort()).toEqual([['Queso doble crema', 100], ['Queso fresco', 30]]);
  });

  it('un específico nunca se reemplaza por otro específico ni por el genérico', () => {
    const result = derive([comp('qf', 'Queso fresco'), comp('qd', 'Queso doble crema')]);
    expect(result.map((r) => r.name).sort()).toEqual(['Queso doble crema', 'Queso fresco']);
  });

  it('un genérico solo, se queda como está', () => {
    expect(derive([comp('q', 'Queso')]).map((r) => r.name)).toEqual(['Queso']);
  });

  it('no mezcla productos que solo comparten palabra (crema de leche, salsa de queso)', () => {
    const result = derive([comp('cl', 'Crema de leche'), comp('sq', 'Salsa de queso'), comp('l', 'Leche')]);
    expect(result.map((r) => r.name).sort()).toEqual(['Crema de leche', 'Leche', 'Salsa de queso']);
  });

  it('no absorbe si las unidades no se pueden comparar', () => {
    const meals = [
      setEntry(createAssembledMeal('m0', '2026-10-12', 'A'), 'q', 2),
      setEntry(createAssembledMeal('m1', '2026-10-12', 'C'), 'qd', 80),
    ];
    const components = [createComponent('q', baseInput({ name: 'Queso', unit: 'unidad' })), comp('qd', 'Queso doble crema')];
    const result = deriveShoppingListFromComponents(meals, components, [], [], new Date('2026-10-12'));
    expect(result.map((r) => r.name).sort()).toEqual(['Queso', 'Queso doble crema']);
  });

  it('lista cada producto aparte cuando el componente los separa por coma', () => {
    const result = derive([comp('cx', 'Cereal con leche y yogurt griego', 'cereal, leche, yogurt griego')]);
    expect(result.map((r) => r.name).sort()).toEqual(['cereal', 'leche', 'yogurt griego']);
  });

  it('"Comprar pronto" encuentra el específico que cubre al genérico que pide la comida', () => {
    const items: ShoppingListItem[] = [
      { id: '1', name: 'Queso doble crema', quantity: 120, unit: 'g', category: 'despensa', purchased: false, updatedAt: '' },
    ];
    const meal = setEntry(createAssembledMeal('m', '2026-10-12', 'A'), 'q', 60);
    const urgent = urgentShoppingItemsFromComponents(items, [meal], [comp('q', 'Queso')], [], '2026-10-12', '2026-10-13', new Date('2026-10-12'));
    expect(urgent.map((u) => u.name)).toEqual(['Queso doble crema']);
  });
});
