import Dexie, { type Table } from 'dexie';
import type { InventoryItem } from '@/domain/inventory';
import type { ShoppingListItem } from '@/domain/shopping-list';
import type { Profile } from '@/domain/profile';
import type { Receipt } from '@/domain/receipt';
import type { NotificationSettings } from '@/domain/notification';
import type { Component } from '@/domain/component';
import type { MealTemplate } from '@/domain/meal-template';
import type { AssembledMeal } from '@/domain/meal-assembly';
import type { SavedPlate } from '@/domain/saved-plate';
import type { ComponentBatch } from '@/domain/component-batch';
import type { FlavorPair } from '@/domain/flavor-pair';
import type { ComponentRating } from '@/domain/component-rating';
import type { Ingredient } from '@/domain/ingredient';

export interface PendingWrite {
  id: string;
  table: string;
  op: 'insert' | 'update' | 'delete';
  payload: object;
  createdAt: string;
}

export interface PendingPhoto {
  id: string;
  blob: Blob;
  /** Fotos adicionales del mismo ticket (la principal va en `blob`). */
  extraBlobs?: Blob[];
  createdAt: string;
}

class MenappDB extends Dexie {
  inventoryItems!: Table<InventoryItem, string>;
  shoppingListItems!: Table<ShoppingListItem, string>;
  profiles!: Table<Profile, string>;
  pendingWrites!: Table<PendingWrite, string>;
  receipts!: Table<Receipt, string>;
  pendingPhotos!: Table<PendingPhoto, string>;
  notificationSettings!: Table<NotificationSettings, string>;
  components!: Table<Component, string>;
  mealTemplates!: Table<MealTemplate, string>;
  assembledMeals!: Table<AssembledMeal, string>;
  savedPlates!: Table<SavedPlate, string>;
  componentBatches!: Table<ComponentBatch, string>;
  flavorPairs!: Table<FlavorPair, string>;
  componentRatings!: Table<ComponentRating, string>;
  ingredients!: Table<Ingredient, string>;

  constructor() {
    super('menapp');
    this.version(1).stores({
      inventoryItems: 'id, location, expiresAt',
      recipes: 'id, slot',
      menuDays: 'id, date, slot',
      shoppingListItems: 'id, category, purchased',
      profiles: 'id, personLabel',
      pendingWrites: 'id, table, createdAt',
    });
    this.version(2).stores({
      receipts: 'id, status, createdAt',
      pendingPhotos: 'id, createdAt',
    });
    this.version(3).stores({
      notificationSettings: 'id',
    });
    this.version(4).stores({
      recipeVersions: 'id, recipeId, version',
    });
    this.version(5).stores({
      components: 'id, status',
      mealTemplates: 'id, slot',
      assembledMeals: 'id, date, slot',
    });
    this.version(6).stores({
      savedPlates: 'id, slot, status',
    });
    this.version(7).stores({
      componentBatches: 'id, componentId, status',
    });
    this.version(8).stores({
      flavorPairs: 'id, componentAId, componentBId',
      componentRatings: 'id, componentId',
    });
    // Recetas/menú semanal (recipes, menuDays, recipeVersions) quedaron deprecados — el sistema de
    // componentes los reemplaza por completo. null borra la tabla para quien ya la tenía creada.
    this.version(9).stores({
      recipes: null,
      menuDays: null,
      recipeVersions: null,
    });
    // Catálogo de ingredientes: las recetas, la lista de compras y la despensa apuntan a su id.
    this.version(10).stores({
      ingredients: 'id, status, mergedInto',
      shoppingListItems: 'id, category, purchased, ingredientId',
      inventoryItems: 'id, location, expiresAt, ingredientId',
    });
  }
}

export const db = new MenappDB();
