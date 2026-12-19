export type MealSlot = 'D' | 'A' | 'O' | 'C';

/** Reparto de kcal diarias por comida. Suma 1. */
export const SLOT_KCAL_WEIGHTS: Record<MealSlot, number> = {
  D: 0.25,
  A: 0.35,
  O: 0.15,
  C: 0.25,
};

/** Reparto de kcal entre las comidas dadas (los pesos de `SLOT_KCAL_WEIGHTS` renormalizados para que sumen 1). */
export function slotKcalShares(slots: MealSlot[]): number[] {
  const total = slots.reduce((sum, s) => sum + SLOT_KCAL_WEIGHTS[s], 0);
  return slots.map((s) => (total > 0 ? SLOT_KCAL_WEIGHTS[s] / total : 0));
}

export const SLOT_LABELS: Record<MealSlot, string> = {
  D: 'Desayuno',
  A: 'Almuerzo',
  O: 'Onces',
  C: 'Cena',
};

export const ALL_SLOTS: MealSlot[] = ['D', 'A', 'O', 'C'];

/**
 * "M" (media mañana) ya no existe como comida. Los datos viejos que la nombran en `typicalSlots` se
 * reparten entre desayuno y onces (lo liviano de media mañana). Las filas históricas de `assembled_meals`
 * con slot M se conservan en la base pero no se muestran ni cuentan.
 */
const LEGACY_SLOT_MAP: Record<string, MealSlot[]> = { M: ['D', 'O'] };

/** Normaliza `typicalSlots` de datos guardados: descarta valores desconocidos, mapea M legacy y quita duplicados. null/undefined = sin restricción. */
export function normalizeTypicalSlots(raw: readonly string[] | null | undefined): MealSlot[] | undefined {
  if (!raw) return undefined;
  const out: MealSlot[] = [];
  const push = (s: MealSlot) => {
    if (!out.includes(s)) out.push(s);
  };
  for (const value of raw) {
    if ((ALL_SLOTS as string[]).includes(value)) push(value as MealSlot);
    else LEGACY_SLOT_MAP[value]?.forEach(push);
  }
  return out;
}
