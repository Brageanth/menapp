import { describe, expect, it } from 'vitest';
import {
  createIngredient,
  findIngredientByName,
  lineAmountInPurchaseUnit,
  mergeIngredientInto,
  normalizeIngredientName,
  pendingIngredients,
  resolveAiLines,
  resolveIngredientId,
  searchIngredients,
  type Ingredient,
  type RecipeLine,
} from './ingredient';
import type { Component } from './component';
import type { InventoryItem } from './inventory';

function ing(id: string, name: string, extra: Partial<Ingredient> = {}): Ingredient {
  return {
    id,
    name,
    category: 'despensa',
    purchaseUnit: 'g',
    status: 'approved',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...extra,
  };
}

describe('normalizeIngredientName', () => {
  it('ignora mayúsculas, acentos y espacios repetidos, nada más', () => {
    expect(normalizeIngredientName('  Café  Molido ')).toBe('cafe molido');
    expect(normalizeIngredientName('huevos')).not.toBe(normalizeIngredientName('huevo'));
  });
});

describe('findIngredientByName / searchIngredients', () => {
  const catalog = [ing('a', 'Huevo'), ing('b', 'Café'), ing('c', 'Cebolla', { mergedInto: 'x' })];

  it('encuentra por nombre exacto normalizado y salta los fusionados', () => {
    expect(findIngredientByName(catalog, 'cafe')?.id).toBe('b');
    expect(findIngredientByName(catalog, 'cebolla')).toBeUndefined();
    expect(findIngredientByName(catalog, 'huev')).toBeUndefined();
  });

  it('el buscador filtra por subcadena, prefijos primero, sin fusionados', () => {
    const catalog2 = [ing('1', 'Pan de sándwich'), ing('2', 'Pan integral'), ing('3', 'Sal'), ing('4', 'Pan rallado', { mergedInto: '2' })];
    expect(searchIngredients(catalog2, 'pan').map((i) => i.id)).toEqual(['1', '2']);
    expect(searchIngredients(catalog2, 'int').map((i) => i.id)).toEqual(['2']);
    expect(searchIngredients(catalog2, '').length).toBe(3);
  });
});

describe('resolveIngredientId', () => {
  it('sigue la cadena merged_into hasta el ingrediente vigente', () => {
    const catalog = [ing('a', 'A', { mergedInto: 'b' }), ing('b', 'B', { mergedInto: 'c' }), ing('c', 'C')];
    expect(resolveIngredientId(catalog, 'a')).toBe('c');
    expect(resolveIngredientId(catalog, 'c')).toBe('c');
  });

  it('un id desconocido queda igual y un ciclo no cuelga', () => {
    expect(resolveIngredientId([], 'zzz')).toBe('zzz');
    const loop = [ing('a', 'A', { mergedInto: 'b' }), ing('b', 'B', { mergedInto: 'a' })];
    expect(() => resolveIngredientId(loop, 'a')).not.toThrow();
  });
});

describe('createIngredient', () => {
  it('crea aprobado desde el formulario manual y pendiente desde la IA', () => {
    const manual = createIngredient('i1', { name: ' Zucchini ', category: 'verduras', purchaseUnit: 'g' }, 'approved');
    expect(manual).toMatchObject({ id: 'i1', name: 'Zucchini', status: 'approved' });
    expect(createIngredient('i2', { name: 'x', category: 'otros', purchaseUnit: 'unidad' }, 'pending').status).toBe('pending');
  });

  it('rechaza nombres vacíos', () => {
    expect(() => createIngredient('i', { name: '  ', category: 'otros', purchaseUnit: 'g' }, 'approved')).toThrow();
  });
});

describe('lineAmountInPurchaseUnit', () => {
  const huevo = ing('h', 'Huevo', { purchaseUnit: 'unidad', gramsPerUnit: 50 });
  const sal = ing('s', 'Sal');

  it('convierte con gramos por unidad en ambos sentidos', () => {
    expect(lineAmountInPurchaseUnit({ ingredientId: 'h', quantity: 100, unit: 'g' }, huevo)).toBe(2);
    expect(lineAmountInPurchaseUnit({ ingredientId: 'h', quantity: 2, unit: 'unidad' }, huevo)).toBe(2);
    const banano = ing('b', 'Banano', { purchaseUnit: 'unidad', gramsPerUnit: 120 });
    expect(lineAmountInPurchaseUnit({ ingredientId: 'b', quantity: 60, unit: 'g' }, banano)).toBe(0.5);
  });

  it('null si no hay forma de comparar las unidades', () => {
    expect(lineAmountInPurchaseUnit({ ingredientId: 's', quantity: 2, unit: 'unidad' }, sal)).toBeNull();
  });

  it('kg y L se llevan a g y ml', () => {
    expect(lineAmountInPurchaseUnit({ ingredientId: 's', quantity: 0.5, unit: 'kg' }, sal)).toBe(500);
  });
});

describe('mergeIngredientInto', () => {
  const line = (ingredientId: string, prep?: string): RecipeLine => ({ ingredientId, quantity: 1, unit: 'g', ...(prep ? { prep } : {}) });
  const comp = (id: string, ingredients: RecipeLine[]): Component =>
    ({ id, name: id, ingredients, status: 'active', updatedAt: '2026-12-01T00:00:00.000Z' }) as Component;
  const stock = (id: string, ingredientId: string | null): InventoryItem =>
    ({ id, name: id, quantity: 1, unit: 'g', ingredientId, location: 'alacena', expiresAt: null, updatedAt: '2026-12-01T00:00:00.000Z' });

  const catalog = [ing('a', 'Huevo batido', { status: 'pending' }), ing('b', 'Huevo'), ing('c', 'Cebolla', { mergedInto: undefined })];

  it('reescribe las líneas, conserva prep y marca merged_into', () => {
    const result = mergeIngredientInto('a', 'b', {
      catalog,
      components: [comp('k1', [line('a', 'batido'), line('c')]), comp('k2', [line('c')])],
      inventory: [stock('s1', 'a'), stock('s2', 'c')],
    });
    expect(result.components.map((c) => c.id)).toEqual(['k1']);
    expect(result.components[0].ingredients).toEqual([line('b', 'batido'), line('c')]);
    expect(result.inventory.map((i) => [i.id, i.ingredientId])).toEqual([['s1', 'b']]);
    expect(result.ingredients.find((i) => i.id === 'a')).toMatchObject({ mergedInto: 'b', status: 'approved' });
  });

  it('repunta lo que ya apuntaba al fusionado', () => {
    const chained = [ing('a', 'A'), ing('b', 'B'), ing('z', 'Z', { mergedInto: 'a' })];
    const result = mergeIngredientInto('a', 'b', { catalog: chained, components: [], inventory: [] });
    expect(result.ingredients.find((i) => i.id === 'z')?.mergedInto).toBe('b');
  });

  it('no deja fusionar consigo mismo ni contra uno ya fusionado', () => {
    expect(() => mergeIngredientInto('a', 'a', { catalog, components: [], inventory: [] })).toThrow();
    const withMerged = [...catalog, ing('d', 'D', { mergedInto: 'b' })];
    expect(() => mergeIngredientInto('a', 'd', { catalog: withMerged, components: [], inventory: [] })).toThrow();
  });
});

describe('pendingIngredients', () => {
  it('solo pendientes no fusionados', () => {
    const catalog = [ing('a', 'A', { status: 'pending' }), ing('b', 'B'), ing('c', 'C', { status: 'pending', mergedInto: 'b' })];
    expect(pendingIngredients(catalog).map((i) => i.id)).toEqual(['a']);
  });
});

describe('resolveAiLines', () => {
  const catalog = [ing('i-huevo', 'huevo', { purchaseUnit: 'unidad' }), ing('i-old', 'cebolla vieja', { mergedInto: 'i-ceb' }), ing('i-ceb', 'cebolla')];
  let n = 0;
  const newId = () => `new-${++n}`;

  it('usa el id existente y sigue merged_into', () => {
    const r = resolveAiLines(
      [
        { ingredientId: 'i-huevo', quantity: 2, unit: 'unidad', prep: 'batido', new: null },
        { ingredientId: 'i-old', quantity: 50, unit: 'g', prep: null, new: null },
      ],
      catalog,
      newId,
    );
    expect(r.lines).toEqual([
      { ingredientId: 'i-huevo', quantity: 2, unit: 'unidad', prep: 'batido' },
      { ingredientId: 'i-ceb', quantity: 50, unit: 'g' },
    ]);
    expect(r.created).toEqual([]);
  });

  it('crea pendiente lo nuevo; nombre idéntico exacto reutiliza el existente', () => {
    const r = resolveAiLines(
      [
        { ingredientId: null, quantity: 80, unit: 'g', prep: null, new: { name: 'Tocineta', category: 'proteinas', unit: 'g' } },
        { ingredientId: null, quantity: 1, unit: 'unidad', prep: null, new: { name: 'HUEVO', category: 'proteinas', unit: 'unidad' } },
        { ingredientId: null, quantity: 20, unit: 'g', prep: null, new: { name: 'tocineta', category: 'proteinas', unit: 'g' } },
      ],
      catalog,
      newId,
    );
    expect(r.created).toHaveLength(1);
    expect(r.created[0]).toMatchObject({ name: 'Tocineta', status: 'pending', purchaseUnit: 'g' });
    expect(r.lines.map((l) => l.ingredientId)).toEqual([r.created[0].id, 'i-huevo', r.created[0].id]);
  });

  it('ignora líneas con id desconocido y sin "new"', () => {
    const r = resolveAiLines([{ ingredientId: 'nope', quantity: 1, unit: 'g', prep: null, new: null }], catalog, newId);
    expect(r.lines).toEqual([]);
  });
});
