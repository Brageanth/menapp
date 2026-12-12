import { describe, expect, it } from 'vitest';
import { createComponent, type NewComponentInput } from './component';
import { sizeDayWithComplements, suggestComplement } from './meal-complement';
import type { SuggestionContext } from './suggestion';

function input(overrides: Partial<NewComponentInput>): NewComponentInput {
  return {
    name: 'X',
    roles: ['fruta'],
    origin: 'simple',
    unit: 'g',
    portion: { typical: 100, min: 50, max: 200, step: 10 },
    weightState: 'cocido',
    macrosBasis: 'per100g',
    macros: { kcal: 50, protein: 1, carbs: 10, fat: 0 },
    ingredients: [{ ingredientId: 'ing-generic', quantity: 1, unit: 'g' }],
    ...overrides,
  };
}

const aguapanela = createComponent('aguapanela', input({ name: 'Aguapanela', roles: ['bebida'] }));
const chocolate = createComponent('chocolate', input({ name: 'Chocolate caliente', roles: ['bebida'] }));
const banano = createComponent('banano', input({ name: 'Banano', roles: ['fruta'] }));

function ctx(candidates = [aguapanela, chocolate, banano]): Omit<SuggestionContext, 'role'> {
  return {
    candidates,
    inventory: [],
    catalog: [],
    batches: [],
    flavorPairs: [],
    ratings: [],
    recentlyUsedComponentIds: new Set(),
    alreadyInMeal: ['aguapanela'],
    remainingKcal: null,
    now: new Date('2026-10-12'),
  };
}

describe('suggestComplement', () => {
  it('no suma una segunda bebida si la comida ya tiene una', () => {
    const entries = [{ componentId: 'aguapanela', quantity: 250, locked: false }];
    const result = suggestComplement(ctx(), entries);
    expect(result?.id).not.toBe('chocolate');
  });

  it('devuelve null si lo único disponible es otra bebida', () => {
    const entries = [{ componentId: 'aguapanela', quantity: 250, locked: false }];
    expect(suggestComplement(ctx([aguapanela, chocolate]), entries)).toBeNull();
  });

  it('sí sugiere bebida cuando la comida no tiene ninguna', () => {
    const entries = [{ componentId: 'banano', quantity: 100, locked: false }];
    const result = suggestComplement({ ...ctx([chocolate, banano]), alreadyInMeal: ['banano'] }, entries);
    expect(result?.id).toBe('chocolate');
  });
});

describe('sizeDayWithComplements', () => {
  const base1 = createComponent('b1', input({ name: 'Base 1', roles: ['base'], macros: { kcal: 100, protein: 0, carbs: 20, fat: 0 }, portion: { typical: 100, min: 50, max: 300, step: 10 } }));
  const base2 = createComponent('b2', input({ name: 'Base 2', roles: ['base'], macros: { kcal: 100, protein: 0, carbs: 20, fat: 0 }, portion: { typical: 100, min: 50, max: 300, step: 10 } }));
  const fruta = createComponent('fruta', input({ name: 'Fruta', roles: ['fruta'], macros: { kcal: 300, protein: 0, carbs: 70, fat: 0 }, portion: { typical: 100, min: 50, max: 200, step: 10 } }));
  const components = [base1, base2, fruta];
  const meals = [[{ componentId: 'b1', quantity: 100, locked: false }], [{ componentId: 'b2', quantity: 100, locked: false }]];
  const target = { kcal: 600, protein: null, carbs: null, fat: null };
  const contextFor = (): Omit<SuggestionContext, 'role'> => ({ ...ctx(components), alreadyInMeal: [] });

  it('suma el complemento a la comida que va más corta de su presupuesto', () => {
    const result = sizeDayWithComplements({ meals, components, target, contextFor, mealKcalTargets: [100, 500] });
    expect(result[1].some((e) => e.componentId === 'fruta')).toBe(true);
    expect(result[0].some((e) => e.componentId === 'fruta')).toBe(false);
  });
});
