import { describe, expect, it } from 'vitest';
import { formatIngredientQuantity, recipeBaseOf, scaleIngredients } from './recipe-scaling';

const base = {
  unit: 'g',
  macrosBasis: 'per100g' as const,
  portion: { typical: 250, min: 100, max: 500, step: 10 },
  ingredients: [
    { name: 'harina', quantity: 100, unit: 'g' },
    { name: 'huevo', quantity: 2, unit: 'unidad' },
  ],
};

describe('recipeBaseOf', () => {
  it('usa la porción típica si no hay base explícita', () => {
    expect(recipeBaseOf(base)).toBe(250);
  });
  it('usa recipeBase si existe', () => {
    expect(recipeBaseOf({ ...base, recipeBase: 500 })).toBe(500);
  });
  it('ignora una base inválida', () => {
    expect(recipeBaseOf({ ...base, recipeBase: 0 })).toBe(250);
  });
});

describe('scaleIngredients', () => {
  it('no escala cuando se sirve la cantidad base', () => {
    expect(scaleIngredients(base, 250).map((i) => i.quantity)).toEqual([100, 2]);
  });
  it('escala proporcional a lo servido', () => {
    expect(scaleIngredients(base, 125).map((i) => i.quantity)).toEqual([50, 1]);
  });
  it('usa recipeBase como denominador (receta de unidad completa)', () => {
    const r = { ...base, recipeBase: 500 };
    expect(scaleIngredients(r, 250).map((i) => i.quantity)).toEqual([50, 1]);
  });
  it('devuelve vacío sin ingredientes', () => {
    expect(scaleIngredients({ ...base, ingredients: undefined }, 100)).toEqual([]);
  });
});

describe('formatIngredientQuantity', () => {
  it('redondea gramos a entero y unidades a 0.5', () => {
    expect(formatIngredientQuantity({ name: 'a', quantity: 33.3, unit: 'g' })).toBe('33 g');
    expect(formatIngredientQuantity({ name: 'a', quantity: 1.26, unit: 'unidad' })).toBe('1.5 unidad');
  });
});
