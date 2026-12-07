export type MealSlot = 'D' | 'M' | 'A' | 'O' | 'C';

/** Reparto de kcal diarias por slot. Suma 1. */
export const SLOT_KCAL_WEIGHTS: Record<MealSlot, number> = {
  D: 0.25,
  M: 0.1,
  A: 0.35,
  O: 0.1,
  C: 0.2,
};

/** Reparto de kcal entre los slots dados (los pesos de `SLOT_KCAL_WEIGHTS` renormalizados para que sumen 1). */
export function slotKcalShares(slots: MealSlot[]): number[] {
  const total = slots.reduce((sum, s) => sum + SLOT_KCAL_WEIGHTS[s], 0);
  return slots.map((s) => (total > 0 ? SLOT_KCAL_WEIGHTS[s] / total : 0));
}

export const SLOT_LABELS: Record<MealSlot, string> = {
  D: 'Desayuno',
  M: 'Media mañana',
  A: 'Almuerzo',
  O: 'Onces',
  C: 'Cena',
};

export const ALL_SLOTS: MealSlot[] = ['D', 'M', 'A', 'O', 'C'];
