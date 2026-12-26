import { describe, expect, it } from 'vitest';
import { dailyTargetFromProfiles, evaluateMealRange, exceedsMealMax, isValidMealRange, mealRangeForSlots, mealRangeFor, mealRangesFor, mealRangeViolations, portionMacros, widestMealRange, type MealRange } from './meal-range';

const DAY = { kcal: 2805, protein: 170, carbs: 356, fat: 78 };

describe('mealRangeFor', () => {
  it('almuerzo (35%): kcal ±15%, proteína -15%/+40%, carbs ±25%, grasa ±30%', () => {
    const r = mealRangeFor(DAY, 'A')!;
    expect(r.kcal!.min).toBeCloseTo(834.5, 0);
    expect(r.kcal!.max).toBeCloseTo(1129, 0);
    expect(r.protein!.min).toBeCloseTo(50.6, 0);
    expect(r.protein!.max).toBeCloseTo(83.3, 0);
    expect(r.carbs!.min).toBeCloseTo(93.5, 0);
    expect(r.carbs!.max).toBeCloseTo(155.8, 0);
    expect(r.fat!.min).toBeCloseTo(19.1, 0);
    expect(r.fat!.max).toBeCloseTo(35.5, 0);
  });

  it('onces (15%)', () => {
    const r = mealRangeFor(DAY, 'O')!;
    expect(r.kcal!.min).toBeCloseTo(357.6, 0);
    expect(r.kcal!.max).toBeCloseTo(483.9, 0);
  });

  it('sin meta de kcal → null', () => {
    expect(mealRangeFor({ kcal: null, protein: 100, carbs: 100, fat: 50 }, 'A')).toBeNull();
  });

  it('un macro sin meta queda sin límite (null)', () => {
    const r = mealRangeFor({ kcal: 2000, protein: null, carbs: null, fat: null }, 'D')!;
    expect(r.protein).toBeNull();
    expect(r.carbs).toBeNull();
    expect(r.fat).toBeNull();
    expect(r.kcal).not.toBeNull();
  });
});

describe('evaluateMealRange', () => {
  const range = mealRangeFor(DAY, 'O') as MealRange;

  it('dentro / bajo / alto por macro', () => {
    const s = evaluateMealRange({ kcal: 420, protein: 10, carbs: 90, fat: 12 }, range);
    expect(s.kcal).toBe('dentro');
    expect(s.protein).toBe('bajo');
    expect(s.carbs).toBe('alto');
    expect(s.fat).toBe('dentro');
  });

  it('mealRangeViolations lista solo los macros fuera con su dirección', () => {
    const v = mealRangeViolations({ kcal: 300, protein: 25, carbs: 50, fat: 12 }, range);
    expect(v).toEqual([{ macro: 'kcal', status: 'bajo', value: 300, min: range.kcal!.min, max: range.kcal!.max }]);
  });

  it('el borde exacto cuenta como dentro', () => {
    const s = evaluateMealRange({ kcal: range.kcal!.min, protein: range.protein!.max, carbs: range.carbs!.min, fat: range.fat!.max }, range);
    expect(Object.values(s)).toEqual(['dentro', 'dentro', 'dentro', 'dentro']);
  });
});

describe('exceedsMealMax', () => {
  const range = mealRangeFor(DAY, 'O') as MealRange; // kcal máx ≈ 484, grasa máx ≈ 15
  it('true si algún macro de la pieza supera el máximo de la comida', () => {
    expect(exceedsMealMax({ kcal: 600, protein: 5, carbs: 5, fat: 5 }, range)).toBe(true);
    expect(exceedsMealMax({ kcal: 200, protein: 5, carbs: 5, fat: 40 }, range)).toBe(true);
  });
  it('false si cabe en todos', () => {
    expect(exceedsMealMax({ kcal: 200, protein: 10, carbs: 30, fat: 5 }, range)).toBe(false);
  });
  it('null no limita', () => {
    expect(exceedsMealMax({ kcal: 9999, protein: 999, carbs: 999, fat: 999 }, null)).toBe(false);
  });
});

describe('dailyTargetFromProfiles', () => {
  const profile = { id: '1', kcalTarget: 2700, proteinTarget: 120, carbsTarget: 375, fatTarget: 80 };

  it('usa el perfil "yo" aunque no sea el primero', () => {
    const target = dailyTargetFromProfiles([
      { ...profile, personLabel: 'pareja', kcalTarget: 1800 },
      { ...profile, personLabel: 'yo' },
    ]);
    expect(target).toEqual({ kcal: 2700, protein: 120, carbs: 375, fat: 80 });
  });

  it('es null sin perfil o sin meta de kcal', () => {
    expect(dailyTargetFromProfiles([])).toBeNull();
    expect(dailyTargetFromProfiles([{ ...profile, personLabel: 'yo', kcalTarget: null }])).toBeNull();
  });
});

describe('portionMacros', () => {
  const macros = { kcal: 200, protein: 10, carbs: 20, fat: 8 };

  it('escala por 100 g', () => {
    expect(portionMacros(macros, 'per100g', 150)).toEqual({ kcal: 300, protein: 15, carbs: 30, fat: 12 });
  });

  it('escala por unidad', () => {
    expect(portionMacros(macros, 'perUnit', 2)).toEqual({ kcal: 400, protein: 20, carbs: 40, fat: 16 });
  });
});

describe('widestMealRange', () => {
  const ranges = mealRangesFor(DAY)!;

  it('toma el mínimo más bajo y el máximo más alto de las comidas dadas', () => {
    const widest = widestMealRange([ranges.O, ranges.A])!;
    expect(widest.kcal).toEqual({ min: ranges.O.kcal!.min, max: ranges.A.kcal!.max });
  });

  it('es null sin rangos y conserva null en macros sin meta', () => {
    expect(widestMealRange([])).toBeNull();
    const sinProteina = mealRangesFor({ ...DAY, protein: null })!;
    expect(widestMealRange([sinProteina.D, sinProteina.A])!.protein).toBeNull();
  });
});

describe('mealRangesFor', () => {
  it('da el mismo rango que mealRangeFor en cada comida', () => {
    expect(mealRangesFor(DAY)!.C).toEqual(mealRangeFor(DAY, 'C'));
  });

  it('es null sin meta de kcal', () => {
    expect(mealRangesFor({ kcal: null, protein: 100, carbs: null, fat: null })).toBeNull();
  });
});

describe('isValidMealRange', () => {
  it('acepta un rango derivado de la meta, con macros sin límite', () => {
    expect(isValidMealRange(mealRangeFor({ ...DAY, fat: null }, 'A'))).toBe(true);
  });

  it('rechaza formas rotas o min > max', () => {
    const range = mealRangeFor(DAY, 'A')!;
    expect(isValidMealRange(null)).toBe(false);
    expect(isValidMealRange({})).toBe(false);
    expect(isValidMealRange({ ...range, kcal: { min: 10, max: 1 } })).toBe(false);
    expect(isValidMealRange({ ...range, kcal: { min: '1', max: 2 } })).toBe(false);
  });
});

describe('mealRangeForSlots', () => {
  const ranges = mealRangesFor(DAY)!;

  it('limita a las comidas donde va la pieza', () => {
    expect(mealRangeForSlots(ranges, ['O'])).toEqual(ranges.O);
  });

  it('sin comidas declaradas (versátil) usa el más permisivo de todas', () => {
    expect(mealRangeForSlots(ranges, null)!.kcal!.max).toBe(ranges.A.kcal!.max);
    expect(mealRangeForSlots(ranges, [])!.kcal!.max).toBe(ranges.A.kcal!.max);
  });

  it('sin rangos no limita', () => {
    expect(mealRangeForSlots(null, ['A'])).toBeNull();
  });
});
