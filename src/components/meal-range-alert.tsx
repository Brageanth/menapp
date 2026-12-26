'use client';

import { mealRangeFor, mealRangeViolations, type MacroKey, type RangeViolation } from '@/domain/meal-range';
import { mealMacros, type AssembledMeal } from '@/domain/meal-assembly';
import type { Component } from '@/domain/component';
import type { MacroTarget } from '@/domain/meal-sizing';

const LABELS: Record<MacroKey, { name: string; unit: string }> = {
  kcal: { name: 'Calorías', unit: 'kcal' },
  protein: { name: 'Proteína', unit: 'g' },
  carbs: { name: 'Carbohidratos', unit: 'g' },
  fat: { name: 'Grasa', unit: 'g' },
};

/** Texto de un macro fuera de rango: "Proteína baja: 32 g (rango 43–72 g)". */
export function describeViolation(v: RangeViolation): string {
  const { name, unit } = LABELS[v.macro];
  return `${name} ${v.status === 'bajo' ? 'baja' : 'alta'}: ${Math.round(v.value)} ${unit} (rango ${Math.round(v.min)}–${Math.round(v.max)} ${unit})`;
}

/** Aviso cuando una comida queda fuera del rango min/max de algún macro. No renderiza nada si todo está dentro. */
export function MealRangeAlert({ violations }: { violations: RangeViolation[] }) {
  if (violations.length === 0) return null;
  return (
    <div role="status" aria-live="polite" style={{ border: '1px solid #E3C9BF', background: '#FBF1EC', borderRadius: 10, padding: '10px 12px', margin: '6px 0 10px', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: '#A8412B' }}>Fuera del rango de esta comida</span>
      {violations.map((v) => (
        <span key={v.macro} style={{ fontSize: 13, color: '#2B2724', fontVariantNumeric: 'tabular-nums' }}>
          {describeViolation(v)}
        </span>
      ))}
    </div>
  );
}

/** El aviso de una comida ya armada contra la meta diaria; nada si no hay comida o meta. */
export function AssembledMealRangeAlert({ meal, components, dailyTarget }: { meal: AssembledMeal | undefined; components: Component[]; dailyTarget: MacroTarget | null }) {
  if (!meal || meal.entries.length === 0 || !dailyTarget) return null;
  const range = mealRangeFor(dailyTarget, meal.slot);
  return range ? <MealRangeAlert violations={mealRangeViolations(mealMacros(meal, components), range)} /> : null;
}
