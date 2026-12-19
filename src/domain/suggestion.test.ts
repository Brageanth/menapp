import { describe, expect, it } from 'vitest';
import { createComponent, type NewComponentInput } from './component';
import { createFlavorPair } from './flavor-pair';
import { createBatch } from './component-batch';
import { nextAlternative, recentlyUsedComponentIds, suggestComponentsForRole, type SuggestionContext } from './suggestion';
import { createAssembledMeal, setEntry } from './meal-assembly';
import type { InventoryItem } from './inventory';
import type { Ingredient } from './ingredient';

function baseInput(overrides: Partial<NewComponentInput> = {}): NewComponentInput {
  return {
    name: 'Pollo',
    roles: ['proteina'],
    origin: 'simple',
    unit: 'g',
    portion: { typical: 150, min: 100, max: 250, step: 10 },
    weightState: 'cocido',
    macrosBasis: 'per100g',
    macros: { kcal: 165, protein: 31, carbs: 0, fat: 3.6 },
    ingredients: [{ ingredientId: 'ing-generic', quantity: 1, unit: 'g' }],
    ...overrides,
  };
}

const CATALOG: Ingredient[] = ['pollo', 'lentejas', 'atun'].map((id) => ({
  id, name: id, category: 'proteinas' as const, purchaseUnit: 'g' as const, status: 'approved' as const, createdAt: '', updatedAt: '',
}));
const withLine = (id: string, quantity = 150) => ({ ingredients: [{ ingredientId: id, quantity, unit: 'g' }] });

const pollo = createComponent('pollo', baseInput(withLine('pollo')));
const lentejas = createComponent('lentejas', baseInput({ ...withLine('lentejas'), name: 'Lentejas', macros: { kcal: 116, protein: 9, carbs: 20, fat: 0.4 } }));
const atun = createComponent('atun', baseInput({ ...withLine('atun'), name: 'Atún', macros: { kcal: 130, protein: 28, carbs: 0, fat: 1 }, effort: 'alto' }));

function baseContext(overrides: Partial<SuggestionContext> = {}): SuggestionContext {
  return {
    role: 'proteina',
    candidates: [pollo, lentejas, atun],
    inventory: [],
    catalog: CATALOG,
    batches: [],
    flavorPairs: [],
    ratings: [],
    recentlyUsedComponentIds: new Set(),
    alreadyInMeal: [],
    remainingKcal: null,
    now: new Date('2026-10-12'),
    ...overrides,
  };
}

describe('suggestComponentsForRole', () => {
  it('devuelve al menos 3 alternativas', () => {
    const result = suggestComponentsForRole(baseContext());
    expect(result.length).toBeGreaterThanOrEqual(3);
  });

  it('solo incluye componentes que tienen el rol pedido', () => {
    const verdura = createComponent('verdura', baseInput({ name: 'Brócoli', roles: ['verdura'] }));
    const result = suggestComponentsForRole(baseContext({ candidates: [pollo, verdura] }));
    expect(result.map((r) => r.component.id)).not.toContain('verdura');
  });

  it('prioriza lo que vence pronto por encima de todo', () => {
    const inventory: InventoryItem[] = [{ id: 'i1', name: 'Pollo', ingredientId: 'pollo', quantity: 200, unit: 'g', location: 'nevera', expiresAt: '2026-10-13', updatedAt: '' }];
    const result = suggestComponentsForRole(baseContext({ inventory, remainingKcal: 100 }));
    expect(result[0].component.id).toBe('pollo');
    expect(result[0].reason).toContain('vence');
  });

  it('descarta por completo un "evitar" explícito', () => {
    const pairs = [createFlavorPair('p1', 'pollo', 'lentejas', 'evitar')];
    const result = suggestComponentsForRole(baseContext({ flavorPairs: pairs, alreadyInMeal: ['lentejas'] }));
    expect(result.map((r) => r.component.id)).not.toContain('pollo');
  });

  it('favorece lo que "va bien" explícitamente', () => {
    const pairs = [createFlavorPair('p1', 'pollo', 'lentejas', 'bien')];
    const result = suggestComponentsForRole(baseContext({ flavorPairs: pairs, alreadyInMeal: ['lentejas'] }));
    const pollito = result.find((r) => r.component.id === 'pollo');
    expect(pollito?.reason).toContain('combina bien');
  });

  it('penaliza lo usado recientemente para dar variedad', () => {
    const recent = suggestComponentsForRole(baseContext({ recentlyUsedComponentIds: new Set(['pollo']) }));
    const fresh = suggestComponentsForRole(baseContext());
    const polloRecent = recent.find((r) => r.component.id === 'pollo')!;
    const polloFresh = fresh.find((r) => r.component.id === 'pollo')!;
    expect(polloRecent.score).toBeLessThan(polloFresh.score);
  });

  it('prefiere lo disponible en lote usable', () => {
    const batch = createBatch('b1', atun, '2026-10-11T00:00:00.000Z', 4, 'nevera');
    const result = suggestComponentsForRole(baseContext({ batches: [batch] }));
    const atunScore = result.find((r) => r.component.id === 'atun')!;
    expect(atunScore.reason).toBe('ya la tenés disponible');
  });

  it('ajusta el orden según calificaciones previas', () => {
    const ratings = [{ id: 'lentejas', componentId: 'lentejas', score: 10, updatedAt: '' }];
    const result = suggestComponentsForRole(baseContext({ ratings }));
    expect(result[0].component.id).toBe('lentejas');
  });
});

describe('recentlyUsedComponentIds', () => {
  it('incluye componentes usados dentro de la ventana', () => {
    let meal = createAssembledMeal('m1', '2026-10-10', 'A');
    meal = setEntry(meal, 'pollo', 150);
    const ids = recentlyUsedComponentIds([meal], '2026-10-12', 3);
    expect(ids.has('pollo')).toBe(true);
  });

  it('excluye lo usado fuera de la ventana', () => {
    let meal = createAssembledMeal('m1', '2026-10-05', 'A');
    meal = setEntry(meal, 'pollo', 150);
    const ids = recentlyUsedComponentIds([meal], '2026-10-12', 3);
    expect(ids.has('pollo')).toBe(false);
  });

  it('excluye la propia comida que se está armando', () => {
    let meal = createAssembledMeal('m1', '2026-10-12', 'A');
    meal = setEntry(meal, 'pollo', 150);
    const ids = recentlyUsedComponentIds([meal], '2026-10-12', 3, 'm1');
    expect(ids.has('pollo')).toBe(false);
  });
});

describe('suggestComponentsForRole — typicalSlots', () => {
  const huevo = createComponent('huevo', baseInput({ name: 'Huevo', typicalSlots: ['D', 'O'] }));
  const chorizo = createComponent('chorizo', baseInput({ name: 'Chorizo', typicalSlots: ['A', 'C'] }));

  it('descarta un componente cuya comida típica no coincide con el slot pedido', () => {
    const result = suggestComponentsForRole(baseContext({ candidates: [huevo, chorizo], slot: 'C' }));
    expect(result.map((r) => r.component.id)).not.toContain('huevo');
    expect(result.map((r) => r.component.id)).toContain('chorizo');
  });

  it('un componente sin typicalSlots sirve para cualquier comida', () => {
    const result = suggestComponentsForRole(baseContext({ candidates: [pollo, huevo], slot: 'C' }));
    expect(result.map((r) => r.component.id)).toContain('pollo');
  });

  it('si filtrar deja todo vacío, cae de nuevo a mostrar algo', () => {
    const result = suggestComponentsForRole(baseContext({ candidates: [huevo], slot: 'C' }));
    expect(result.map((r) => r.component.id)).toContain('huevo');
  });
});

describe('suggestComponentsForRole — isCompleteDish', () => {
  const carbonara = createComponent(
    'carbonara',
    baseInput({ name: 'Pasta carbonara', roles: ['base', 'proteina', 'lacteo', 'grasa'], isCompleteDish: true })
  );
  const perroCaliente = createComponent(
    'perro-caliente',
    baseInput({ name: 'Perro caliente', roles: ['proteina', 'base'], isCompleteDish: true })
  );
  const brocoli = createComponent('brocoli', baseInput({ name: 'Brócoli', roles: ['verdura'] }));

  it('no sugiere un segundo plato completo si ya hay uno en la comida', () => {
    const result = suggestComponentsForRole(
      baseContext({ role: 'base', candidates: [carbonara, perroCaliente], alreadyInMeal: ['perro-caliente'] })
    );
    expect(result.map((r) => r.component.id)).not.toContain('carbonara');
  });

  it('sigue sugiriendo componentes que no son plato completo', () => {
    const result = suggestComponentsForRole(
      baseContext({ role: 'verdura', candidates: [brocoli, carbonara], alreadyInMeal: ['perro-caliente', 'brocoli'] })
    );
    expect(result.map((r) => r.component.id)).toContain('brocoli');
  });
});

describe('nextAlternative', () => {
  it('devuelve la siguiente sugerencia no mostrada', () => {
    const all = suggestComponentsForRole(baseContext());
    const shown = [all[0].component.id];
    const next = nextAlternative(all, shown);
    expect(next?.component.id).toBe(all[1].component.id);
  });

  it('null si ya se mostraron todas', () => {
    const all = suggestComponentsForRole(baseContext());
    const shown = all.map((s) => s.component.id);
    expect(nextAlternative(all, shown)).toBeNull();
  });
});

describe('suggestComponentsForRole · rango de la comida', () => {
  const range = {
    kcal: { min: 100, max: 200 },
    protein: null,
    carbs: null,
    fat: null,
  };

  it('manda al final al candidato cuya porción típica saca la comida de su máximo', () => {
    // pollo típico = 247 kcal (> 200); lentejas 174 y atún 195 caben.
    const result = suggestComponentsForRole(baseContext({ mealRange: range, mealSoFar: { kcal: 0, protein: 0, carbs: 0, fat: 0 } }));
    expect(result[result.length - 1].component.id).toBe('pollo');
  });

  it('cuenta lo que la comida ya tiene: con 100 kcal puestas, solo cabe lo de <=100', () => {
    const result = suggestComponentsForRole(baseContext({ mealRange: range, mealSoFar: { kcal: 100, protein: 0, carbs: 0, fat: 0 } }));
    // ninguno cabe, pero el que menos se pasa (lentejas) queda primero
    expect(result[0].component.id).toBe('lentejas');
  });

  it('sin rango el orden no cambia por kcal', () => {
    const a = suggestComponentsForRole(baseContext());
    const b = suggestComponentsForRole(baseContext({ mealRange: null, mealSoFar: undefined }));
    expect(b.map((r) => r.component.id)).toEqual(a.map((r) => r.component.id));
  });
});
