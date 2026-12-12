import { db } from '../local-db';
import { enqueueWrite } from '../sync-queue';
import { mergePulledRows } from '../sync-pull';
import { supabase } from '../supabase-client';
import { componentRepo } from './component-repo';
import { inventoryRepo } from './inventory-repo';
import { mergeIngredientInto, type Ingredient } from '@/domain/ingredient';

/** Supabase columns are snake_case; local/domain objects are camelCase. */
function toRow(ingredient: Ingredient) {
  return {
    id: ingredient.id,
    name: ingredient.name,
    category: ingredient.category,
    purchase_unit: ingredient.purchaseUnit,
    grams_per_unit: ingredient.gramsPerUnit ?? null,
    status: ingredient.status,
    merged_into: ingredient.mergedInto ?? null,
    created_at: ingredient.createdAt,
    updated_at: ingredient.updatedAt,
  };
}

function fromRow(row: Record<string, unknown>): Ingredient {
  return {
    id: row.id as string,
    name: row.name as string,
    category: row.category as Ingredient['category'],
    purchaseUnit: row.purchase_unit as Ingredient['purchaseUnit'],
    ...(row.grams_per_unit != null && { gramsPerUnit: Number(row.grams_per_unit) }),
    status: row.status as Ingredient['status'],
    ...(row.merged_into ? { mergedInto: row.merged_into as string } : {}),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export const ingredientRepo = {
  async list(): Promise<Ingredient[]> {
    return db.ingredients.toArray();
  },

  async add(ingredient: Ingredient): Promise<void> {
    await db.ingredients.add(ingredient);
    await enqueueWrite('ingredients', 'insert', toRow(ingredient));
  },

  async update(ingredient: Ingredient): Promise<void> {
    await db.ingredients.put(ingredient);
    await enqueueWrite('ingredients', 'update', toRow(ingredient));
  },

  /** "Es igual a…": reescribe recetas y despensa al ingrediente destino y deja el origen como fusionado. */
  async mergeInto(sourceId: string, targetId: string): Promise<void> {
    const [catalog, components, inventory] = await Promise.all([this.list(), componentRepo.list(), inventoryRepo.list()]);
    const result = mergeIngredientInto(sourceId, targetId, { catalog, components, inventory });
    for (const component of result.components) await componentRepo.update(component);
    for (const item of result.inventory) await inventoryRepo.update(item);
    for (const ingredient of result.ingredients) await this.update(ingredient);
  },

  async pullFromRemote(): Promise<void> {
    const { data } = await supabase.from('ingredients').select('*');
    if (data) await mergePulledRows(db.ingredients, data.map(fromRow), (i) => i.updatedAt);
  },
};
