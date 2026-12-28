'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { Component } from '@/domain/component';
import { formatQuantity } from '@/domain/component';
import type { AssembledMeal } from '@/domain/meal-assembly';
import { mealMacros } from '@/domain/meal-assembly';
import { SLOT_LABELS } from '@/domain/meal-slot';
import { useLockBodyScroll } from '@/hooks/use-lock-body-scroll';
import { RecipeDetailSheet } from '@/components/recipe-detail-sheet';
import { ComponentEatenCheck, PlateEatenCheck } from '@/components/eaten-check';
import { todayDate } from '@/domain/date';

/** Detalle de una comida del menú: lista sus platos; tocar uno abre su receta. */
export function MealDetailSheet({
  meal,
  date,
  slot,
  componentMap,
  onClose,
}: {
  meal: AssembledMeal | undefined;
  date: string;
  slot: AssembledMeal['slot'];
  componentMap: Map<string, Component>;
  onClose: () => void;
}) {
  const [recipe, setRecipe] = useState<{ component: Component; quantity: number } | null>(null);
  useLockBodyScroll(onClose);

  const entries = meal?.entries ?? [];
  const macros = meal ? mealMacros(meal, Array.from(componentMap.values())) : null;
  const canMarkEaten = date <= todayDate();
  const armarHref = `/armar?date=${date}&slot=${slot}`;

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, height: '100dvh', background: 'rgba(43,39,36,0.4)', display: 'flex', alignItems: 'flex-end', zIndex: 60 }} onClick={onClose}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label={SLOT_LABELS[slot]}
          onClick={(e) => e.stopPropagation()}
          style={{ width: '100%', background: '#FAF8F4', borderRadius: '16px 16px 0 0', padding: '22px 24px calc(16px + env(safe-area-inset-bottom, 0px))', display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '88dvh', overflowY: 'auto' }}
        >
          <div>
            <div style={{ fontSize: 12.5, color: '#766F64' }}>{date.slice(5)}</div>
            <h2 style={{ fontSize: 26 }}>{SLOT_LABELS[slot]}</h2>
            {macros && entries.length > 0 && (
              <div style={{ fontSize: 13, color: '#766F64', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
                {Math.round(macros.kcal)} kcal · {Math.round(macros.protein)} g prot · {Math.round(macros.carbs)} g carb · {Math.round(macros.fat)} g grasa
              </div>
            )}
          </div>

          {meal && canMarkEaten && entries.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <PlateEatenCheck meal={meal} label="todo el plato" caption="Comí todo" />
            </div>
          )}

          {entries.length === 0 && <p style={{ fontSize: 14, color: '#766F64' }}>Sin asignar todavía.</p>}

          {(
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {entries.map((e) => {
                const c = componentMap.get(e.componentId);
                if (!c) return null;
                const hasRecipe = (c.ingredients?.length ?? 0) > 0 || (c.steps?.length ?? 0) > 0;
                return (
                  <div key={e.componentId} style={{ display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid #E3DED3' }}>
                  {meal && canMarkEaten && <ComponentEatenCheck meal={meal} componentId={e.componentId} label={c.name} />}
                  <button
                    className="press"
                    onClick={() => setRecipe({ component: c, quantity: e.quantity })}
                    style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '14px 0', background: 'transparent', textAlign: 'left', minHeight: 52 }}
                  >
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 16, fontWeight: 600, color: '#2B2724' }}>{c.name}</span>
                      <span style={{ fontSize: 12.5, color: '#766F64' }}>{hasRecipe ? 'Ver receta' : 'Ver detalle'}</span>
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: '#2B2724', fontVariantNumeric: 'tabular-nums' }}>{formatQuantity(c, e.quantity)}</span>
                    <span aria-hidden style={{ color: '#766F64' }}>›</span>
                  </button>
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10 }}>
            <Link href={armarHref} className="press" style={{ flex: 1, textAlign: 'center', padding: 14, borderRadius: 10, border: '1px solid #2B2724', color: '#2B2724', fontWeight: 600, fontSize: 14.5 }}>
              {entries.length === 0 ? 'Armar' : 'Editar comida'}
            </Link>
            <button className="press" onClick={onClose} style={{ flex: 1, padding: 14, borderRadius: 10, border: '1px solid #2B2724', background: '#2B2724', color: '#FAF8F4', fontWeight: 600, fontSize: 14.5 }}>
              Cerrar
            </button>
          </div>
        </div>
      </div>
      {recipe && <RecipeDetailSheet component={recipe.component} quantity={recipe.quantity} onClose={() => setRecipe(null)} />}
    </>
  );
}
