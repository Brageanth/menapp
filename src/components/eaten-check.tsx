'use client';

import { assembledMealRepo } from '@/data/repositories/assembled-meal-repo';
import type { AssembledMeal } from '@/domain/meal-assembly';
import { eatenState, setEaten } from '@/domain/meal-eaten';

/** Checkbox "comí": lleno, vacío o parcial. El área táctil es de 44px aunque la caja sea chica. */
function CheckButton({ checked, label, onToggle, caption }: { checked: boolean | 'mixed'; label: string; onToggle: () => void; caption?: string }) {
  const on = checked !== false;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      className="press"
      onClick={onToggle}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, minWidth: 44, minHeight: 44, flexShrink: 0, background: 'transparent', border: 'none', padding: 0 }}
    >
      {caption && <span style={{ fontSize: 12.5, fontWeight: 600, color: on ? '#3F7D4F' : '#766F64' }}>{caption}</span>}
      <span
        aria-hidden
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          border: `1.5px solid ${on ? '#3F7D4F' : '#766F64'}`,
          background: on ? '#3F7D4F' : 'transparent',
          color: '#fff',
          fontSize: 14,
          fontWeight: 700,
          lineHeight: '19px',
          textAlign: 'center',
        }}
      >
        {checked === 'mixed' ? '–' : checked ? '✓' : ''}
      </span>
    </button>
  );
}

/** Check del plato: marca o desmarca todos sus componentes. */
export function PlateEatenCheck({ meal, label, caption }: { meal: AssembledMeal; label: string; caption?: string }) {
  const state = eatenState(meal);
  return (
    <CheckButton
      checked={state === 'partial' ? 'mixed' : state === 'all'}
      label={`Comí ${label}`}
      caption={caption}
      onToggle={() => void assembledMealRepo.update(setEaten(meal, null, state !== 'all'))}
    />
  );
}

/** Check de un componente del plato. */
export function ComponentEatenCheck({ meal, componentId, label }: { meal: AssembledMeal; componentId: string; label: string }) {
  const eaten = !!meal.entries.find((e) => e.componentId === componentId)?.eaten;
  return <CheckButton checked={eaten} label={`Comí ${label}`} onToggle={() => void assembledMealRepo.update(setEaten(meal, componentId, !eaten))} />;
}
