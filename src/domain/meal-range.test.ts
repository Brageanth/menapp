import { describe, expect, it } from 'vitest';
import { evaluateMealRange, exceedsMealMax, mealRangeFor, mealRangeViolations, type MealRange } from './meal-range';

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
