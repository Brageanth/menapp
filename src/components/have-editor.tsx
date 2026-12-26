'use client';

import { useState } from 'react';
import { canonicalAmount, UNIT_CHOICES } from '@/domain/quantity';
import { parseHave } from '@/domain/shopping-week';
import type { ShoppingListItem } from '@/domain/shopping-list';

/** "Tengo ___" en la unidad del ítem (o kg / L). */
export function HaveEditor({ item, onSave, onCancel }: { item: ShoppingListItem; onSave: (have: number | null) => void; onCancel: () => void }) {
  const unit = canonicalAmount(0, item.unit).unit;
  const choices = UNIT_CHOICES.filter((c) => c.canonical === unit);
  const [text, setText] = useState(item.haveQuantity ? String(item.haveQuantity) : '');
  const [factor, setFactor] = useState(1);
  const value = parseHave(text, factor);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() === '' || value !== null) onSave(value);
      }}
      style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 0 10px 30px', fontSize: 13.5 }}
    >
      <label htmlFor={`have-${item.id}`}>Tengo</label>
      <input
        id={`have-${item.id}`}
        inputMode="decimal"
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        style={{ width: 80, padding: '7px 8px', borderRadius: 6, border: '1px solid #2B2724', background: 'transparent', fontSize: 16 }}
      />
      {choices.length > 1 ? (
        <select
          aria-label="Unidad"
          value={factor}
          onChange={(e) => setFactor(Number(e.target.value))}
          style={{ padding: '7px 4px', borderRadius: 6, border: '1px solid #2B2724', background: 'transparent', fontSize: 16 }}
        >
          {choices.map((c) => (
            <option key={c.id} value={c.factor}>{c.label}</option>
          ))}
        </select>
      ) : (
        <span>{choices[0]?.label ?? item.unit}</span>
      )}
      <button type="submit" style={{ padding: '7px 12px', borderRadius: 6, border: 'none', background: '#2B2724', color: '#fff', fontWeight: 600 }}>Guardar</button>
      <button type="button" onClick={onCancel} style={{ padding: '7px 4px', border: 'none', background: 'transparent', color: '#766F64' }}>Cancelar</button>
    </form>
  );
}
