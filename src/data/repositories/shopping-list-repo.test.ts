import { describe, expect, it, vi } from 'vitest';

const { update, enqueueWrite } = vi.hoisted(() => ({ update: vi.fn(), enqueueWrite: vi.fn() }));
vi.mock('../local-db', () => ({ db: { shoppingListItems: { update } } }));
vi.mock('../sync-queue', () => ({ enqueueWrite }));
vi.mock('../sync-pull', () => ({ mergePulledRows: vi.fn() }));
vi.mock('../supabase-client', () => ({ supabase: {} }));

import { shoppingListRepo } from './shopping-list-repo';

describe('updateDerived', () => {
  it('reconciliar no toca la marca, la semana, el "tengo" ni updated_at', async () => {
    await shoppingListRepo.updateDerived({
      id: '1', ingredientId: 'papa', name: 'Papa', quantity: 1300, unit: 'g', category: 'verduras',
      purchased: false, weekStart: '2026-12-20', haveQuantity: 5, updatedAt: 'vieja',
    });
    const derived = { name: 'Papa', quantity: 1300, unit: 'g', category: 'verduras' };
    expect(update).toHaveBeenCalledWith('1', derived);
    expect(enqueueWrite).toHaveBeenCalledWith('shopping_list_items', 'update', { id: '1', ingredient_id: 'papa', ...derived });
  });
});
