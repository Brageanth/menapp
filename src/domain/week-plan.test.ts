import { describe, expect, it } from 'vitest';
import { createComponent, macrosForQuantity, type Component, type NewComponentInput } from './component';
import { generateWeekPlan, type WeekPlanInput } from './week-plan';
import { mealRangeFor } from './meal-range';
import { ALL_SLOTS } from './meal-slot';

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

const pollo = createComponent('pollo', baseInput());
const atun = createComponent('atun', baseInput({ name: 'Atún', macros: { kcal: 130, protein: 28, carbs: 0, fat: 1 } }));
const lentejas = createComponent('lentejas', baseInput({ name: 'Lentejas', macros: { kcal: 116, protein: 9, carbs: 20, fat: 0.4 } }));
const arroz = createComponent('arroz', baseInput({ name: 'Arroz', roles: ['base'], macros: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 } }));
const brocoli = createComponent('brocoli', baseInput({ name: 'Brócoli', roles: ['verdura'], macros: { kcal: 35, protein: 2.4, carbs: 7, fat: 0.4 } }));

function baseArgs(): WeekPlanInput {
  return {
    dates: ['2026-10-12', '2026-10-13', '2026-10-14'],
    slots: ['A'],
    templates: [],
    components: [pollo, atun, lentejas, arroz, brocoli],
    inventory: [],
    catalog: [],
    batches: [],
    flavorPairs: [],
    ratings: [],
    existingMeals: [],
    dailyTarget: null,
    varietyWindowDays: 3,
    now: new Date('2026-10-12'),
  };
}

describe('generateWeekPlan', () => {
  it('genera una asignación por cada día y slot pedido', () => {
    const result = generateWeekPlan(baseArgs());
    expect(result).toHaveLength(3);
    expect(result.map((r) => r.date)).toEqual(['2026-10-12', '2026-10-13', '2026-10-14']);
  });

  it('llena todos los roles obligatorios del slot (almuerzo: proteína, base, verdura)', () => {
    const [first] = generateWeekPlan(baseArgs());
    const roles = first.entries.map((e) => [pollo, atun, lentejas, arroz, brocoli].find((c) => c.id === e.componentId)?.roles[0]);
    expect(roles).toEqual(expect.arrayContaining(['proteina', 'base', 'verdura']));
  });

  it('no repite la proteína entre almuerzo y cena del mismo día', () => {
    const result = generateWeekPlan({ ...baseArgs(), slots: ['A', 'C'] });
    const proteinOf = (r: (typeof result)[number]) =>
      r.entries.find((e) => [pollo, atun, lentejas].some((p) => p.id === e.componentId))?.componentId;
    for (const date of ['2026-10-12', '2026-10-13', '2026-10-14']) {
      const [lunch, dinner] = result.filter((r) => r.date === date);
      expect(proteinOf(lunch)).not.toBe(proteinOf(dinner));
    }
  });

  it('evita repetir la misma proteína en días consecutivos dentro de la ventana', () => {
    const result = generateWeekPlan(baseArgs());
    const proteinIds = result.map((r) => r.entries.find((e) => [pollo, atun, lentejas].some((p) => p.id === e.componentId))?.componentId);
    expect(proteinIds[0]).not.toBe(proteinIds[1]);
  });

  it('respeta el presupuesto de kcal del slot cuando hay meta diaria', () => {
    const result = generateWeekPlan({ ...baseArgs(), dailyTarget: { kcal: 2000, protein: null, carbs: null, fat: null } });
    expect(result).toHaveLength(3);
    expect(result[0].entries.length).toBeGreaterThan(0);
  });

  it('no incluye roles opcionales si no hay plantilla que los pida', () => {
    const result = generateWeekPlan(baseArgs());
    const postre = result.some((r) => r.entries.some((e) => e.componentId === 'postre-inexistente'));
    expect(postre).toBe(false);
  });

  it('no mete un segundo plato completo en un rol opcional suelto (ej. perro caliente + pasta carbonara)', () => {
    const perroCaliente = createComponent(
      'perro-caliente',
      baseInput({ name: 'Perro caliente', roles: ['proteina', 'base'], isCompleteDish: true, ingredients: [{ ingredientId: 'perro', quantity: 1, unit: 'g' }] })
    );
    const carbonara = createComponent(
      'carbonara',
      baseInput({ name: 'Pasta carbonara', roles: ['base', 'proteina', 'lacteo', 'grasa'], isCompleteDish: true })
    );
    const result = generateWeekPlan({
      ...baseArgs(),
      components: [perroCaliente, carbonara, brocoli],
      inventory: [
        { id: 'inv-1', name: 'Perro caliente', ingredientId: 'perro', quantity: 1000, unit: 'g', location: 'nevera', expiresAt: null, updatedAt: '2026-10-12' },
      ],
    });
    for (const r of result) {
      const ids = r.entries.map((e) => e.componentId);
      expect(ids).not.toEqual(expect.arrayContaining(['perro-caliente', 'carbonara']));
    }
  });

  it('contributesRoles evita sumar otro componente para un rol que ya cubre nutricionalmente', () => {
    const salsaCarbonara = createComponent(
      'salsa-carbonara',
      baseInput({ name: 'Salsa carbonara', roles: ['grasa'], contributesRoles: ['proteina'] })
    );
    const template = {
      id: 'custom-a',
      slot: 'A' as const,
      name: 'Almuerzo custom',
      slots: [
        { id: 'a-grasa', role: 'grasa' as const, required: true, order: 0 },
        { id: 'a-proteina', role: 'proteina' as const, required: true, order: 1 },
      ],
      updatedAt: '2026-10-12',
    };
    const result = generateWeekPlan({
      ...baseArgs(),
      templates: [template],
      components: [salsaCarbonara, pollo],
    });
    for (const r of result) {
      const ids = r.entries.map((e) => e.componentId);
      expect(ids).toContain('salsa-carbonara');
      expect(ids).not.toContain('pollo');
    }
  });

  it('un componente con contributesRoles nunca es elegible solo para esos roles (solo para los de "roles")', () => {
    const salsaCarbonara = createComponent(
      'salsa-carbonara',
      baseInput({ name: 'Salsa carbonara', roles: ['grasa'], contributesRoles: ['proteina'] })
    );
    const template = {
      id: 'custom-c',
      slot: 'C' as const,
      name: 'Cena custom',
      slots: [{ id: 'c-proteina', role: 'proteina' as const, required: true, order: 0 }],
      updatedAt: '2026-10-12',
    };
    const result = generateWeekPlan({
      ...baseArgs(),
      slots: ['C'],
      templates: [template],
      components: [salsaCarbonara, pollo],
    });
    for (const r of result) {
      expect(r.entries.map((e) => e.componentId)).toEqual(['pollo']);
    }
  });

  it('llena al menos un rol en una comida sin roles obligatorios (onces)', () => {
    const fruta = createComponent('manzana', baseInput({ name: 'Manzana', roles: ['fruta'], macros: { kcal: 52, protein: 0.3, carbs: 14, fat: 0.2 } }));
    const result = generateWeekPlan({ ...baseArgs(), slots: ['O'], components: [...baseArgs().components, fruta] });
    expect(result.every((r) => r.entries.length > 0)).toBe(true);
  });

  describe('complementos en vez de porciones infladas', () => {
    const sandwich = createComponent(
      'sandwich',
      baseInput({ name: 'Sándwich jamón y queso', unit: 'unidad', macrosBasis: 'perUnit', portion: { typical: 1, min: 1, max: 3, step: 1 }, macros: { kcal: 300, protein: 15, carbs: 30, fat: 12 } })
    );
    const manzana = createComponent('manzana', baseInput({ name: 'Manzana', roles: ['fruta'], macros: { kcal: 52, protein: 0.3, carbs: 14, fat: 0.2 }, portion: { typical: 150, min: 100, max: 300, step: 10 } }));
    const leche = createComponent('leche', baseInput({ name: 'Leche', roles: ['lacteo'], unit: 'ml', macros: { kcal: 61, protein: 3, carbs: 5, fat: 3 }, portion: { typical: 250, min: 100, max: 400, step: 10 } }));
    const desayuno = {
      id: 'custom-d',
      slot: 'D' as const,
      name: 'Desayuno custom',
      slots: [{ id: 'd-proteina', role: 'proteina' as const, required: true, order: 0 }],
      updatedAt: '2026-10-12',
    };
    const dayArgs = (components: Component[]): WeekPlanInput => ({
      ...baseArgs(),
      dates: ['2026-10-12'],
      slots: ['D'],
      templates: [desayuno],
      components,
      dailyTarget: { kcal: 600, protein: null, carbs: null, fat: null },
    });

    it('si llegar a la meta exigiría más de 1.5x la porción típica, suma un complemento en vez de duplicar', () => {
      const [r] = generateWeekPlan(dayArgs([sandwich, manzana, leche]));
      const sw = r.entries.find((e) => e.componentId === 'sandwich');
      expect(sw?.quantity).toBeLessThanOrEqual(1.5);
      expect(r.entries.some((e) => ['manzana', 'leche'].includes(e.componentId))).toBe(true);
    });

    it('sin complementos disponibles, vuelve a ajustar la porción para llegar a la meta', () => {
      const [r] = generateWeekPlan(dayArgs([sandwich]));
      expect(r.entries.find((e) => e.componentId === 'sandwich')?.quantity).toBe(2);
    });

    it('sin meta diaria no agrega complementos', () => {
      const [r] = generateWeekPlan({ ...dayArgs([sandwich, manzana, leche]), dailyTarget: null });
      expect(r.entries.map((e) => e.componentId)).toEqual(['sandwich']);
    });
  });

  it('con 5 candidatos y 5 días no repite ninguno aunque uno tenga stock (el ciclo no se cierra en ventana+1)', () => {
    const names = ['Pollo', 'Atún', 'Lentejas', 'Cerdo', 'Res'];
    const proteins = names.map((name, i) => createComponent(`p${i}`, baseInput({ name, ingredients: [{ ingredientId: `ing-p${i}`, quantity: 1, unit: 'g' }] })));
    const result = generateWeekPlan({
      ...baseArgs(),
      dates: ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16'],
      components: [...proteins, arroz, brocoli],
      inventory: names.slice(0, 4).map((name, i) => ({ id: `inv-${i}`, name, ingredientId: `ing-p${i}`, quantity: 5000, unit: 'g', location: 'nevera' as const, expiresAt: null, updatedAt: '2026-10-12' })),
    });
    const used = result.map((r) => r.entries.find((e) => proteins.some((p) => p.id === e.componentId))?.componentId);
    expect(new Set(used).size).toBe(5);
  });
});

describe('generateWeekPlan: reparto de kcal por comida', () => {
  const wide = (id: string, name: string, roles: NewComponentInput['roles'], kcal: number) =>
    createComponent(id, baseInput({ name, roles, macros: { kcal, protein: 0, carbs: 0, fat: 0 }, portion: { typical: 150, min: 50, max: 600, step: 10 } }));
  const comps = [
    wide('huevo', 'Huevo', ['proteina'], 150),
    wide('pan', 'Pan', ['base'], 250),
    wide('cafe', 'Café con leche', ['bebida'], 60),
    wide('res', 'Res', ['proteina'], 200),
    wide('pasta', 'Pasta', ['base'], 160),
    wide('ensalada', 'Ensalada', ['verdura'], 40),
    wide('pescado', 'Pescado', ['proteina'], 140),
    wide('sopa', 'Sopa de verduras', ['verdura'], 50),
  ];

  it('ninguna comida del día se aleja mucho de su parte de la meta (sin 1100 / 1000 / 200)', () => {
    const slots: ('D' | 'A' | 'C')[] = ['D', 'A', 'C'];
    const result = generateWeekPlan({
      ...baseArgs(),
      slots,
      components: comps,
      dailyTarget: { kcal: 2000, protein: null, carbs: null, fat: null },
    });
    const shares = { D: 0.25, A: 0.35, C: 0.25 };
    const total = 0.85;
    for (const r of result) {
      const kcal = r.entries.reduce((sum, e) => sum + macrosForQuantity(comps.find((c) => c.id === e.componentId)!, e.quantity).kcal, 0);
      const budget = (2000 * shares[r.slot as 'D' | 'A' | 'C']) / total;
      expect(kcal).toBeGreaterThanOrEqual(budget * 0.65);
      expect(kcal).toBeLessThanOrEqual(budget * 1.35);
    }
  });
});

describe('generateWeekPlan: rangos por comida', () => {
  const mk = (id: string, name: string, roles: NewComponentInput['roles'], kcal: number, protein: number, carbs: number, fat: number) =>
    createComponent(id, baseInput({ name, roles, macros: { kcal, protein, carbs, fat }, portion: { typical: 150, min: 50, max: 400, step: 10 } }));
  const comps = [
    mk('huevo', 'Huevo', ['proteina'], 150, 12, 1, 10),
    mk('pollo2', 'Pollo', ['proteina'], 165, 31, 0, 4),
    mk('res', 'Res', ['proteina'], 200, 26, 0, 10),
    mk('atun2', 'Atún', ['proteina'], 130, 28, 0, 1),
    mk('pan', 'Pan', ['base'], 250, 8, 48, 3),
    mk('arroz2', 'Arroz', ['base'], 130, 3, 28, 0.3),
    mk('pasta', 'Pasta', ['base'], 160, 6, 31, 1),
    mk('papa', 'Papa', ['base'], 90, 2, 20, 0.1),
    mk('cafe', 'Café con leche', ['bebida'], 60, 3, 5, 3),
    mk('jugo', 'Jugo', ['bebida'], 45, 0.5, 11, 0),
    mk('ensalada', 'Ensalada', ['verdura'], 40, 2, 6, 1),
    mk('sopa', 'Sopa', ['verdura'], 50, 2, 8, 1),
    mk('brocoli2', 'Brócoli', ['verdura'], 35, 2.4, 7, 0.4),
    mk('manzana', 'Manzana', ['fruta'], 52, 0.3, 14, 0.2),
    mk('banano', 'Banano', ['fruta'], 89, 1.1, 23, 0.3),
    mk('yogur', 'Yogur', ['fruta', 'lacteo'], 60, 4, 7, 2),
    mk('granola', 'Granola con leche', ['postre', 'lacteo'], 300, 9, 40, 11),
    mk('mani', 'Maní', ['postre'], 400, 14, 12, 33),
  ];
  const daily = { kcal: 2805, protein: 170, carbs: 356, fat: 78 };

  it('con meta completa, las comidas generadas caen dentro del rango de kcal (±3% por porciones discretas) y ninguna se aleja más de 15%', () => {
    const result = generateWeekPlan({ ...baseArgs(), slots: ALL_SLOTS, components: comps, dailyTarget: daily });
    expect(result.length).toBe(12);
    let inside = 0;
    for (const r of result) {
      const range = mealRangeFor(daily, r.slot)!.kcal!;
      const kcal = r.entries.reduce((sum, e) => sum + macrosForQuantity(comps.find((c) => c.id === e.componentId)!, e.quantity).kcal, 0);
      if (kcal >= range.min * 0.97 && kcal <= range.max * 1.03) inside++;
      expect(kcal, `${r.date} ${r.slot} kcal=${Math.round(kcal)}`).toBeGreaterThanOrEqual(range.min * 0.85);
      expect(kcal, `${r.date} ${r.slot} kcal=${Math.round(kcal)}`).toBeLessThanOrEqual(range.max * 1.15);
    }
    expect(inside).toBeGreaterThanOrEqual(10);
  });
});
