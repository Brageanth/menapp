import type { Component, RoleId } from './component';
import { macrosForQuantity } from './component';
import type { MealComponentEntry } from './meal-assembly';
import type { MacroTarget } from './meal-sizing';
import type { MealRange } from './meal-range';
import { sizeMeals } from './meal-sizing';
import type { SuggestionContext } from './suggestion';
import { suggestComponentsForRole } from './suggestion';

/** Cuánto se permite estirar una porción sobre la típica antes de preferir sumar otro componente. */
export const STRETCH_LIMIT = 1.5;
/** Roles que sirven de complemento cuando una comida no llega a la meta sin inflar porciones. */
export const COMPLEMENT_ROLES: RoleId[] = ['fruta', 'lacteo', 'bebida', 'postre'];
/** Roles de los que una comida lleva uno solo: no se suma un segundo complemento del mismo rol (ej. 2 bebidas). */
const SINGLE_COMPLEMENT_ROLES: RoleId[] = ['bebida'];
const MAX_COMPLEMENTS_PER_MEAL = 2;
/** Por debajo de este % de la meta de kcal se considera que el día queda corto. */
const SHORTFALL_RATIO = 0.9;

function cappedMax(c: Component): number {
  const { typical, min, max, step } = c.portion;
  const limit = typical * STRETCH_LIMIT;
  if (limit >= max) return max;
  const steps = Math.floor((limit - min) / step + 1e-9);
  return Math.max(typical, Math.round((min + steps * step) * 100) / 100);
}

/** Copia de los componentes con la porción máxima limitada a `STRETCH_LIMIT` × típica. */
function withStretchCap(components: Component[]): Component[] {
  return components.map((c) => ({ ...c, portion: { ...c.portion, max: cappedMax(c) } }));
}

type ComplementContext = Omit<SuggestionContext, 'role'>;

/** Mejor complemento (fruta/lácteo/bebida/postre) que la comida todavía no tenga, o null si no hay. */
export function suggestComplement(ctx: ComplementContext, entries: MealComponentEntry[]): Component | null {
  const inMeal = new Set(entries.map((e) => e.componentId));
  const coveredRoles = new Set(
    ctx.candidates.filter((c) => inMeal.has(c.id)).flatMap((c) => [...c.roles, ...(c.contributesRoles ?? [])])
  );
  let best: { component: Component; score: number } | null = null;
  for (const role of COMPLEMENT_ROLES) {
    if (SINGLE_COMPLEMENT_ROLES.includes(role) && coveredRoles.has(role)) continue;
    const [top] = suggestComponentsForRole({ ...ctx, role }, 1).filter((s) => !inMeal.has(s.component.id));
    if (top && (!best || top.score > best.score)) best = top;
  }
  return best?.component ?? null;
}

/**
 * Índice de la comida elegible que va más corta de su presupuesto de kcal (kcal / presupuesto más bajo).
 * Sin presupuesto, la primera elegible. -1 si ninguna es elegible.
 */
function mostShortMealIndex(
  meals: MealComponentEntry[][],
  byId: Map<string, Component>,
  mealKcalTargets: (number | null)[] | undefined,
  eligible: (entries: MealComponentEntry[], index: number) => boolean
): number {
  const fill = (entries: MealComponentEntry[], i: number): number => {
    const budget = mealKcalTargets?.[i];
    if (budget == null || budget <= 0) return 0;
    const kcal = entries.reduce((sum, e) => {
      const c = byId.get(e.componentId);
      return c ? sum + macrosForQuantity(c, e.quantity).kcal : sum;
    }, 0);
    return kcal / budget;
  };
  let best = -1;
  meals.forEach((entries, i) => {
    if (!eligible(entries, i)) return;
    if (best < 0 || fill(entries, i) < fill(meals[best], best)) best = i;
  });
  return best;
}

export interface SizeDayInput {
  meals: MealComponentEntry[][];
  components: Component[];
  target: MacroTarget;
  /** Contexto de sugerencia para elegir complementos, por comida (mismo índice que `meals`). */
  contextFor: (mealIndex: number) => ComplementContext;
  /** kcal que le tocan a cada comida (mismo índice que `meals`) — el complemento va a la que más corta queda. */
  mealKcalTargets?: (number | null)[];
  /** Rango min/max de macros de cada comida (mismo índice que `meals`) — el dimensionado no las saca de ahí. */
  mealRanges?: (MealRange | null)[];
}

/**
 * Dimensiona un día completo contra la meta. Primero con las porciones estiradas como mucho a
 * `STRETCH_LIMIT`; si el día queda corto de kcal y alguna comida ya está al tope, le suma un complemento
 * (hasta 2 por comida) en lugar de agrandar el plato (ej. 2 sándwiches → 1 sándwich + fruta).
 * Sin complementos disponibles, vuelve al ajuste libre de `sizeMeals`.
 */
export function sizeDayWithComplements({ meals, components, target, contextFor, mealKcalTargets, mealRanges }: SizeDayInput): MealComponentEntry[][] {
  const capped = withStretchCap(components);
  const byId = new Map(capped.map((c) => [c.id, c]));
  let result = sizeMeals({ meals, components: capped, target, mealKcalTargets, mealRanges });
  const added = meals.map(() => 0);
  let addedAny = false;

  const mealKcalOf = (entries: MealComponentEntry[]) =>
    entries.reduce((sum, e) => {
      const c = byId.get(e.componentId);
      return c ? sum + macrosForQuantity(c, e.quantity).kcal : sum;
    }, 0);
  const belowMealMin = () => result.meals.some((entries, i) => {
    const min = mealRanges?.[i]?.kcal?.min;
    return min != null && mealKcalOf(entries) < min;
  });
  const isShort = () => (target.kcal != null && result.totals.kcal < target.kcal * SHORTFALL_RATIO) || belowMealMin();
  const atCap = (entries: MealComponentEntry[]) =>
    entries.some((e) => {
      const c = byId.get(e.componentId);
      return c != null && !e.locked && e.quantity >= c.portion.max;
    });

  while (isShort()) {
    const idx = mostShortMealIndex(result.meals, byId, mealKcalTargets, (entries, i) => added[i] < MAX_COMPLEMENTS_PER_MEAL && atCap(entries));
    if (idx < 0) break;
    const complement = suggestComplement(contextFor(idx), result.meals[idx]);
    if (!complement) break;
    const next = result.meals.map((entries, i) =>
      i === idx ? [...entries, { componentId: complement.id, quantity: complement.portion.typical, locked: false }] : entries
    );
    added[idx]++;
    addedAny = true;
    result = sizeMeals({ meals: next, components: capped, target, mealKcalTargets, mealRanges });
  }

  return addedAny ? result.meals : sizeMeals({ meals, components, target, mealKcalTargets, mealRanges }).meals;
}
