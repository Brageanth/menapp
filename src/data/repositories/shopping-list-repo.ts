import { db } from '../local-db';
import { enqueueWrite } from '../sync-queue';
import { mergePulledRows } from '../sync-pull';
import { supabase } from '../supabase-client';
import type { ShoppingListItem } from '@/domain/shopping-list';

/** Supabase columns are snake_case; local/domain objects are camelCase. */
function toRow(item: ShoppingListItem) {
  return {
    id: item.id,
    ingredient_id: item.ingredientId,
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    category: item.category,
    purchased: item.purchased,
    week_start: item.weekStart ?? null,
    have_quantity: item.haveQuantity ?? null,
    updated_at: item.updatedAt,
  };
}

function fromRow(row: Record<string, unknown>): ShoppingListItem {
  return {
    id: row.id as string,
    ingredientId: (row.ingredient_id as string | null) ?? null,
    name: row.name as string,
    quantity: Number(row.quantity),
    unit: row.unit as string,
    category: row.category as ShoppingListItem['category'],
    purchased: Boolean(row.purchased),
    weekStart: (row.week_start as string | null) ?? null,
    haveQuantity: row.have_quantity != null ? Number(row.have_quantity) : null,
    updatedAt: row.updated_at as string,
  };
}

export const shoppingListRepo = {
  async list(): Promise<ShoppingListItem[]> {
    return db.shoppingListItems.toArray();
  },

  async add(item: ShoppingListItem): Promise<void> {
    await db.shoppingListItems.add(item);
    await enqueueWrite('shopping_list_items', 'insert', toRow(item));
  },

  async update(item: ShoppingListItem): Promise<void> {
    await db.shoppingListItems.put(item);
    await enqueueWrite('shopping_list_items', 'update', toRow(item));
  },

  /**
   * Lo que sale del menú, sin la marca, la semana, el "tengo" ni updated_at: un celular con datos viejos
   * puede reconciliar sin pisar lo que se marcó en el otro.
   */
  async updateDerived(item: ShoppingListItem): Promise<void> {
    const derived = { name: item.name, quantity: item.quantity, unit: item.unit, category: item.category };
    await db.shoppingListItems.update(item.id, derived);
    await enqueueWrite('shopping_list_items', 'update', { id: item.id, ingredient_id: item.ingredientId, ...derived });
  },

  async remove(id: string): Promise<void> {
    await db.shoppingListItems.delete(id);
    await enqueueWrite('shopping_list_items', 'delete', { id });
  },

  async pullFromRemote(): Promise<void> {
    const { data } = await supabase.from('shopping_list_items').select('*');
    if (data) await mergePulledRows(db.shoppingListItems, data.map(fromRow), (r) => r.updatedAt);
  },

  /** Re-pushes every locally held item, bypassing the write queue — used for one-time disaster recovery. */
  async resyncAll(): Promise<void> {
    const all = await db.shoppingListItems.toArray();
    for (const item of all) await enqueueWrite('shopping_list_items', 'update', toRow(item));
  },
};
