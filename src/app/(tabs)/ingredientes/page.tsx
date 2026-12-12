'use client';

import { useState } from 'react';
import Link from 'next/link';
import { IngredientPicker, useIngredientCatalog } from '@/components/ingredient-picker';
import { ingredientRepo } from '@/data/repositories/ingredient-repo';
import { approveIngredient, pendingIngredients, type Ingredient } from '@/domain/ingredient';

const button: React.CSSProperties = { padding: '10px 14px', borderRadius: 8, fontSize: 13.5, fontWeight: 600, border: '1px solid #2B2724', cursor: 'pointer' };

/** Ingredientes que creó la IA: se aprueban como nuevos o se fusionan en uno que ya existía. */
export default function IngredientesPage() {
  const catalog = useIngredientCatalog();
  const pending = pendingIngredients(catalog);
  const [merging, setMerging] = useState<string | null>(null);

  return (
    <div style={{ padding: '26px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Link href="/compras" style={{ fontSize: 13, color: '#766F64' }}>← Compras</Link>
      <h1 className="font-serif" style={{ fontSize: 26, fontWeight: 400 }}>Ingredientes por revisar</h1>
      {pending.length === 0 && <p style={{ fontSize: 14, color: '#766F64' }}>No hay nada pendiente.</p>}
      {pending.map((ing) => (
        <PendingRow
          key={ing.id}
          ingredient={ing}
          merging={merging === ing.id}
          onStartMerge={() => setMerging(ing.id)}
          onCancelMerge={() => setMerging(null)}
          onApprove={() => ingredientRepo.update(approveIngredient(ing))}
          onMerge={async (targetId) => {
            await ingredientRepo.mergeInto(ing.id, targetId);
            setMerging(null);
          }}
        />
      ))}
    </div>
  );
}

function PendingRow({
  ingredient,
  merging,
  onStartMerge,
  onCancelMerge,
  onApprove,
  onMerge,
}: {
  ingredient: Ingredient;
  merging: boolean;
  onStartMerge: () => void;
  onCancelMerge: () => void;
  onApprove: () => void;
  onMerge: (targetId: string) => void;
}) {
  return (
    <div style={{ border: '1px solid #E3DED3', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div>
        <div style={{ fontSize: 16 }}>{ingredient.name}</div>
        <div style={{ fontSize: 12.5, color: '#766F64' }}>{ingredient.category} · se compra en {ingredient.purchaseUnit}</div>
      </div>
      {merging ? (
        <>
          <IngredientPicker value={null} exclude={[ingredient.id]} allowCreate={false} placeholder="Es igual a…" onChange={onMerge} />
          <button type="button" onClick={onCancelMerge} style={{ ...button, background: 'transparent', color: '#2B2724' }}>Cancelar</button>
        </>
      ) : (
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={onApprove} style={{ ...button, flex: 1, background: '#2B2724', color: '#FAF8F4' }}>Es nuevo</button>
          <button type="button" onClick={onStartMerge} style={{ ...button, flex: 1, background: 'transparent', color: '#2B2724' }}>Es igual a…</button>
        </div>
      )}
    </div>
  );
}
