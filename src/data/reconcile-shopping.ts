import { inventoryRepo } from './repositories/inventory-repo';
import { shoppingListRepo } from './repositories/shopping-list-repo';
import { componentRepo } from './repositories/component-repo';
import { assembledMealRepo } from './repositories/assembled-meal-repo';
import { componentBatchRepo } from './repositories/component-batch-repo';
import { ingredientRepo } from './repositories/ingredient-repo';
import { FEATURES } from '@/lib/feature-flags';
import { deriveShoppingListFromComponents, reconcileShoppingList } from '@/domain/shopping-list';
import { shoppingWeekDates, shoppingWeekStart } from '@/domain/shopping-week';

let reconciling = false;
let reconcileAgain = false;

/** Una reconciliación a la vez: dos corriendo juntas leían la misma lista y agregaban/borraban las mismas filas dos veces. */
export async function runReconcile() {
  if (reconciling) {
    reconcileAgain = true;
    return;
  }
  reconciling = true;
  try {
    do {
      reconcileAgain = false;
      await reconcileOnce().catch((err) => console.error('[compras] reconcile failed', err));
    } while (reconcileAgain);
  } finally {
    reconciling = false;
  }
}

async function reconcileOnce() {
  const now = new Date();
  const dates = shoppingWeekDates(now);
  const [inv, existing, comps, meals, bats, catalog] = await Promise.all([
    inventoryRepo.list(),
    shoppingListRepo.list(),
    componentRepo.list(),
    assembledMealRepo.list(),
    componentBatchRepo.list(),
    ingredientRepo.list(),
  ]);
  const weekMeals = meals.filter((m) => dates.includes(m.date));
  const { items: derived } = deriveShoppingListFromComponents(weekMeals, comps, catalog, FEATURES.pantry ? inv : [], bats, now);
  const { toAdd, toUpdate, toRemove } = reconcileShoppingList(derived, existing, shoppingWeekStart(now));
  await Promise.all([
    ...toAdd.map((i) => shoppingListRepo.add(i)),
    ...toUpdate.map((i) => shoppingListRepo.updateDerived(i)),
    ...toRemove.map((id) => shoppingListRepo.remove(id)),
  ]);
}
