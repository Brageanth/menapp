import { describe, expect, it } from 'vitest';
import { createComponent } from './component';
import { copyMeal, createAssembledMeal, setEntry } from './meal-assembly';
import { eatenMacros, eatenState, hasEaten, setEaten } from './meal-eaten';
import { createSavedPlate } from './saved-plate';

const input = {
  name: 'Pollo',
  roles: ['proteina' as const],
  origin: 'simple' as const,
  unit: 'g' as const,
  portion: { typical: 150, min: 100, max: 250, step: 10 },
  weightState: 'cocido' as const,
  macrosBasis: 'per100g' as const,
  macros: { kcal: 165, protein: 31, carbs: 0, fat: 3.6 },
  ingredients: [{ ingredientId: 'ing', quantity: 1, unit: 'g' as const }],
};
const pollo = createComponent('pollo', input);
const arroz = createComponent('arroz', { ...input, name: 'Arroz', macros: { kcal: 130, protein: 3, carbs: 28, fat: 0 } });

function plate() {
  return setEntry(setEntry(createAssembledMeal('m', '2026-12-28', 'A'), 'pollo', 200), 'arroz', 100);
}

describe('eatenState', () => {
  it('none, partial y all según los componentes marcados', () => {
    expect(eatenState(plate())).toBe('none');
    const partial = setEaten(plate(), 'pollo', true);
    expect(eatenState(partial)).toBe('partial');
    expect(eatenState(setEaten(partial, 'arroz', true))).toBe('all');
  });

  it('comida vacía o inexistente es none', () => {
    expect(eatenState(undefined)).toBe('none');
    expect(eatenState(createAssembledMeal('m', '2026-12-28', 'A'))).toBe('none');
  });
});

describe('setEaten', () => {
  it('con null marca y desmarca todo el plato', () => {
    const all = setEaten(plate(), null, true);
    expect(eatenState(all)).toBe('all');
    expect(hasEaten(setEaten(all, null, false))).toBe(false);
  });

  it('desmarcar un componente deja el plato parcial sin reordenar', () => {
    const meal = setEaten(setEaten(plate(), null, true), 'pollo', false);
    expect(eatenState(meal)).toBe('partial');
    expect(meal.entries.map((e) => e.componentId)).toEqual(['pollo', 'arroz']);
  });
});

describe('eatenMacros', () => {
  it('suma solo lo marcado e ignora componentes que ya no existen', () => {
    const meal = setEaten(setEntry(setEaten(plate(), 'pollo', true), 'borrado', 1), 'borrado', true);
    const totals = eatenMacros([meal], [pollo, arroz]);
    expect(totals.kcal).toBeCloseTo(330);
    expect(totals.protein).toBeCloseTo(62);
  });
});

describe('marcas al editar, copiar y guardar', () => {
  it('cambiar la cantidad conserva la marca', () => {
    const meal = setEntry(setEaten(plate(), 'pollo', true), 'pollo', 250);
    expect(meal.entries.find((e) => e.componentId === 'pollo')?.eaten).toBe(true);
  });

  it('copiar una comida o guardarla como plato no lleva marcas', () => {
    const eaten = setEaten(plate(), null, true);
    expect(hasEaten(copyMeal(eaten, 'm2', '2026-12-29'))).toBe(false);
    expect(createSavedPlate('p', 'Plato', 'A', eaten.entries).entries.some((e) => e.eaten)).toBe(false);
  });
});
