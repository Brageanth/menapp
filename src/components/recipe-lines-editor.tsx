'use client';

import type { Ingredient, RecipeLine } from '@/domain/ingredient';
import type { CanonicalUnit } from '@/domain/quantity';
import { IngredientPicker } from './ingredient-picker';

const fieldStyle: React.CSSProperties = { padding: '10px 12px', borderRadius: 8, border: '1px solid #E3DED3', background: '#fff', fontSize: 14, color: '#2B2724', minWidth: 0 };
const UNITS = ['g', 'ml', 'unidad', 'cda', 'cdita', 'taza'];

/** Una fila por ingrediente: catálogo, cantidad, unidad y preparación (solo texto). */
export function RecipeLinesEditor({
  lines,
  extra,
  onChange,
}: {
  lines: RecipeLine[];
  extra?: Ingredient[];
  onChange: (lines: RecipeLine[]) => void;
}) {
  const patch = (index: number, change: Partial<RecipeLine>) => onChange(lines.map((l, i) => (i === index ? { ...l, ...change } : l)));
  const unitHint = (unit: string): CanonicalUnit => (unit === 'ml' ? 'ml' : unit === 'unidad' ? 'unidad' : 'g');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {lines.map((line, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, border: '1px solid #E3DED3', borderRadius: 10 }}>
          <IngredientPicker value={line.ingredientId || null} extra={extra} defaultUnit={unitHint(line.unit)} onChange={(id) => patch(i, { ingredientId: id })} />
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={line.quantity || ''}
              onChange={(e) => patch(i, { quantity: Number(e.target.value) })}
              aria-label="Cantidad"
              style={{ ...fieldStyle, width: 80 }}
            />
            <select value={line.unit} onChange={(e) => patch(i, { unit: e.target.value })} aria-label="Unidad" style={fieldStyle}>
              {[...new Set([...UNITS, line.unit])].map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <input value={line.prep ?? ''} onChange={(e) => patch(i, { prep: e.target.value || undefined })} placeholder="prep (batido, picada…)" style={{ ...fieldStyle, flex: 1 }} />
            <button type="button" onClick={() => onChange(lines.filter((_, j) => j !== i))} aria-label="Quitar ingrediente" style={{ ...fieldStyle, cursor: 'pointer' }}>
              ✕
            </button>
          </div>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...lines, { ingredientId: '', quantity: 0, unit: 'g' }])} style={{ ...fieldStyle, cursor: 'pointer' }}>
        + Ingrediente
      </button>
    </div>
  );
}
