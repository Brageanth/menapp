'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import { FEATURES } from '@/lib/feature-flags';
import { runReconcile } from '@/data/reconcile-shopping';
import { inventoryRepo } from '@/data/repositories/inventory-repo';
import { shoppingListRepo } from '@/data/repositories/shopping-list-repo';
import { componentRepo } from '@/data/repositories/component-repo';
import { assembledMealRepo } from '@/data/repositories/assembled-meal-repo';
import { componentBatchRepo } from '@/data/repositories/component-batch-repo';
import { ingredientRepo } from '@/data/repositories/ingredient-repo';
import { todayDate, toDateKey, weekDates } from '@/domain/date';
import { isDone, itemsForWeek, missingQuantity, setHaveQuantity, togglePurchased } from '@/domain/shopping-week';
import { useShoppingWeek } from '@/components/use-shopping-week';
import { HaveEditor } from '@/components/have-editor';
import {
  deriveShoppingListFromComponents,
  urgentShoppingItemsFromComponents,
  CATEGORY_LABELS,
} from '@/domain/shopping-list';
import type { ShoppingCategory, ShoppingListItem } from '@/domain/shopping-list';
import { formatAmount } from '@/domain/quantity';
import { pendingIngredients } from '@/domain/ingredient';
import { buildShoppingListShareText, shareViaWhatsApp } from '@/domain/share';

export default function ComprasPage() {
  const storedItems = useLiveQuery(() => shoppingListRepo.list(), [], []);
  const week = useShoppingWeek();
  const items = useMemo(() => itemsForWeek(storedItems, week), [storedItems, week]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const components = useLiveQuery(() => componentRepo.list(), [], []);
  const assembledMeals = useLiveQuery(() => assembledMealRepo.list(), [], []);
  const batches = useLiveQuery(() => componentBatchRepo.list(), [], []);
  const catalog = useLiveQuery(() => ingredientRepo.list(), [], []);

  const inventoryLive = useLiveQuery(() => inventoryRepo.list(), []);

  // Reconcilia la lista de compras contra la semana actual — escribe en Dexie, no sincroniza estado de React
  // directamente; los `useLiveQuery` de arriba reflejan el resultado solos en cuanto termina. Se vuelve a
  // correr cuando cambian componentes, comidas, lotes o despensa: el pull inicial de Supabase termina DESPUÉS
  // de montar esta pantalla, y reconciliar una sola vez lo haría contra datos viejos. El debounce junta las
  // escrituras que el pull hace fila por fila; la reconciliación lee directo de los repos, no de estos valores.
  useEffect(() => {
    const timer = setTimeout(() => {
      void runReconcile();
    }, 600);
    return () => clearTimeout(timer);
  }, [components, assembledMeals, batches, inventoryLive, catalog, week]);

  const urgentItems = useMemo(() => {
    const todayKey = todayDate();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowKey = toDateKey(tomorrow);
    return urgentShoppingItemsFromComponents(items, assembledMeals, components, catalog, batches, todayKey, tomorrowKey, new Date());
  }, [items, assembledMeals, components, catalog, batches]);

  async function toggle(item: ShoppingListItem) {
    await shoppingListRepo.update(togglePurchased(item, week, new Date().toISOString()));
  }

  async function saveHave(item: ShoppingListItem, have: number | null) {
    setEditingId(null);
    const next = setHaveQuantity(item, have, week, new Date().toISOString());
    if (next !== item) await shoppingListRepo.update(next);
  }

  const grouped = useMemo(() => {
    const groups: Record<ShoppingCategory, ShoppingListItem[]> = { verduras: [], proteinas: [], despensa: [], otros: [] };
    for (const item of items) groups[item.category].push(item);
    return groups;
  }, [items]);

  const pendingCount = items.filter((i) => !isDone(i)).length;

  // Platos de la semana sin ingredientes utilizables: no se compra nada por ellos hasta completarlos.
  const incomplete = useMemo(() => {
    const dates = weekDates(new Date(`${week}T00:00:00`));
    const weekMeals = assembledMeals.filter((m) => dates.includes(m.date));
    return deriveShoppingListFromComponents(weekMeals, components, catalog, inventoryLive ?? [], batches, new Date()).incomplete;
  }, [assembledMeals, components, catalog, inventoryLive, batches, week]);
  const toReview = useMemo(() => pendingIngredients(catalog).length, [catalog]);

  async function handleCopy() {
    await navigator.clipboard.writeText(buildShoppingListShareText(items));
  }

  function handleWhatsApp() {
    shareViaWhatsApp(buildShoppingListShareText(items));
  }

  return (
    <div style={{ padding: '26px 24px 100px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ fontSize: 32 }}>Compras</h1>
        <span style={{ fontSize: 13, color: '#766F64' }}>{pendingCount} pendiente{pendingCount === 1 ? '' : 's'}</span>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        <button onClick={handleCopy} style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: '1px solid #2B2724', background: 'transparent' }}>Copiar texto</button>
        <button onClick={handleWhatsApp} style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: '1px solid #2B2724', background: 'transparent' }}>WhatsApp</button>
      </div>

      {incomplete.length > 0 && (
        <div role="alert" style={{ padding: '10px 12px', borderRadius: 6, background: 'var(--accent-soft)', marginBottom: 14, fontSize: 13.5 }}>
          <strong>Faltan ingredientes en {incomplete.length === 1 ? 'un plato' : `${incomplete.length} platos`}:</strong>{' '}
          {incomplete.map((c) => c.name).join(', ')}. No se compra nada por ellos hasta que los completes en Platos.
        </div>
      )}

      {toReview > 0 && (
        <Link href="/ingredientes" style={{ display: 'block', padding: '10px 12px', borderRadius: 6, border: '1px solid #2B2724', marginBottom: 14, fontSize: 13.5, fontWeight: 600 }}>
          {toReview} ingrediente{toReview === 1 ? '' : 's'} por revisar →
        </Link>
      )}

      {urgentItems.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
            <h3 style={{ fontSize: 17 }}>Para comprar hoy</h3>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>Los necesitas en menos de 24 horas</span>
          </div>
          {urgentItems.map((item) => (
            <button
              key={item.id}
              role="checkbox"
              aria-checked={false}
              onClick={() => toggle(item)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', padding: '12px', borderRadius: 6, border: 'none', background: 'var(--accent-soft)', marginBottom: 6 }}
            >
              <span style={{ width: 19, height: 19, borderRadius: 4, border: '1.5px solid #2B2724', flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>{item.name}</div>
                <div style={{ fontSize: 12.5, color: 'var(--accent-soft-foreground)', marginTop: 1 }}>
                  Lo necesitas para {item.neededFor} en menos de 24 horas
                </div>
              </div>
              <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' }}>{formatAmount({ quantity: missingQuantity(item), unit: item.unit })}</span>
            </button>
          ))}
        </div>
      )}

      {(Object.keys(CATEGORY_LABELS) as ShoppingCategory[]).map((cat) => {
        if (!grouped[cat].length) return null;
        return (
          <div key={cat} style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#766F64', marginBottom: 8 }}>{CATEGORY_LABELS[cat]}</div>
            {grouped[cat].map((item) => {
              const done = isDone(item);
              const missing = formatAmount({ quantity: missingQuantity(item), unit: item.unit });
              const partial = !done && !!item.haveQuantity;
              return (
                <div key={item.id} style={{ borderBottom: '1px solid #E3DED3' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: done ? 0.45 : 1 }}>
                    <button
                      role="checkbox"
                      aria-checked={done}
                      onClick={() => toggle(item)}
                      style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0, textAlign: 'left', padding: '10px 0', border: 'none', background: 'transparent' }}
                    >
                      <span style={{ width: 18, height: 18, borderRadius: 4, border: '1px solid #2B2724', background: done ? '#2B2724' : 'transparent', flexShrink: 0 }} />
                      <span style={{ textDecoration: done ? 'line-through' : 'none' }}>{item.name}</span>
                    </button>
                    <button
                      onClick={() => setEditingId(editingId === item.id ? null : item.id)}
                      aria-expanded={editingId === item.id}
                      aria-label={`Cuánto tengo de ${item.name}`}
                      style={{ minHeight: 40, padding: '4px 0 4px 12px', border: 'none', background: 'transparent', textAlign: 'right', fontSize: 12.5, color: '#766F64' }}
                    >
                      <span style={{ display: 'block', fontWeight: partial ? 600 : 400, color: partial ? '#2B2724' : undefined }}>
                        {partial ? `faltan ${missing}` : formatAmount(item)}
                      </span>
                      {!!item.haveQuantity && (
                        <span style={{ display: 'block', fontSize: 11.5 }}>
                          {partial ? `pide ${formatAmount(item)} · ` : ''}tienes {formatAmount({ quantity: item.haveQuantity, unit: item.unit })}
                        </span>
                      )}
                    </button>
                  </div>
                  {editingId === item.id && <HaveEditor item={item} onSave={(have) => saveHave(item, have)} onCancel={() => setEditingId(null)} />}
                </div>
              );
            })}
          </div>
        );
      })}

      {FEATURES.pantry && (
        <Link
          href="/despensa/captura"
          style={{ display: 'block', textAlign: 'center', padding: '13px', fontSize: 13.5, fontWeight: 600, marginTop: 8 }}
        >
          Ya compré, cargar la factura
        </Link>
      )}
    </div>
  );
}
