'use client';

import type { Component } from '@/domain/component';
import { formatQuantity, roleLabel } from '@/domain/component';
import { formatIngredientQuantity, scaleIngredients } from '@/domain/recipe-scaling';
import { useLockBodyScroll } from '@/hooks/use-lock-body-scroll';
import { resolveIngredientId } from '@/domain/ingredient';
import { useIngredientCatalog } from './ingredient-picker';

const sectionTitle: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: '#766F64', letterSpacing: 0.3, textTransform: 'uppercase', marginBottom: 6 };

/** Vista de solo lectura de una receta/componente: qué lleva, cómo se hace y qué aporta. Editar es una acción aparte. */
export function RecipeDetailSheet({
  component,
  quantity,
  onEdit,
  onClose,
}: {
  component: Component;
  /** Cantidad servida en la comida actual; si no viene se muestra la porción típica. */
  quantity?: number;
  onEdit?: () => void;
  onClose: () => void;
}) {
  useLockBodyScroll(onClose);
  const catalog = useIngredientCatalog();
  const nameOf = (id: string) => catalog.find((i) => i.id === resolveIngredientId(catalog, id))?.name ?? 'Ingrediente';
  const served = quantity ?? component.portion.typical;
  const factor = component.macrosBasis === 'per100g' ? served / 100 : served;
  const macros = {
    kcal: Math.round(component.macros.kcal * factor),
    protein: Math.round(component.macros.protein * factor),
    carbs: Math.round(component.macros.carbs * factor),
    fat: Math.round(component.macros.fat * factor),
  };
  const ingredients = scaleIngredients(component, served);
  const hasIngredients = ingredients.length > 0;
  const hasSteps = (component.steps?.length ?? 0) > 0;

  return (
    <div style={{ position: 'fixed', inset: 0, height: '100dvh', background: 'rgba(43,39,36,0.4)', display: 'flex', alignItems: 'flex-end', zIndex: 70 }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={component.name}
        onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', background: '#FAF8F4', borderRadius: '16px 16px 0 0', padding: '22px 24px calc(16px + env(safe-area-inset-bottom, 0px))', display: 'flex', flexDirection: 'column', gap: 18, maxHeight: '90dvh', overflowY: 'auto' }}
      >
        <div>
          <div style={{ fontSize: 12.5, color: '#766F64' }}>{component.roles.map(roleLabel).join(' · ')}</div>
          <h2 style={{ fontSize: 26, marginTop: 2 }}>{component.name}</h2>
          <div style={{ fontSize: 13, color: '#766F64', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {formatQuantity(component, served)} · {macros.kcal} kcal · {macros.protein} g prot · {macros.carbs} g carb · {macros.fat} g grasa
          </div>
        </div>

        {hasIngredients && (
          <div>
            <div style={sectionTitle}>Ingredientes</div>
            {ingredients.map((ing, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #E3DED3', fontSize: 14.5 }}>
                <span>{nameOf(ing.ingredientId)}{ing.prep ? ` (${ing.prep})` : ''}</span>
                <span style={{ color: '#766F64', fontVariantNumeric: 'tabular-nums' }}>
                  {formatIngredientQuantity(ing)}
                </span>
              </div>
            ))}
            {component.recipeNote && <p style={{ fontSize: 13, color: '#766F64', marginTop: 8, lineHeight: 1.4 }}>{component.recipeNote}</p>}
          </div>
        )}

        {hasSteps && (
          <div>
            <div style={sectionTitle}>Preparación</div>
            <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14.5, lineHeight: 1.4 }}>
              {component.steps!.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
        )}

        {!hasIngredients && !hasSteps && (
          <p style={{ fontSize: 13.5, color: '#766F64' }}>
            {component.origin === 'simple' ? 'Es un ingrediente simple, no tiene preparación.' : 'Todavía no cargaste ingredientes ni pasos.'}
          </p>
        )}

        {component.notes && (
          <div>
            <div style={sectionTitle}>Notas</div>
            <p style={{ fontSize: 14, lineHeight: 1.4 }}>{component.notes}</p>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          {onEdit && (
            <button className="press" onClick={onEdit} style={{ flex: 1, padding: 14, borderRadius: 10, border: '1px solid #2B2724', background: 'transparent', color: '#2B2724', fontWeight: 600, fontSize: 14.5 }}>
              Editar
            </button>
          )}
          <button className="press" onClick={onClose} style={{ flex: 1, padding: 14, borderRadius: 10, border: '1px solid #2B2724', background: '#2B2724', color: '#FAF8F4', fontWeight: 600, fontSize: 14.5 }}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
