'use client';

import type { Macros } from '@/domain/component';
import type { MacroTarget } from '@/domain/meal-sizing';

const ROWS = [
  { key: 'kcal', label: 'Calorías', unit: 'kcal' },
  { key: 'protein', label: 'Proteína', unit: 'g' },
] as const;

/** Lo comido del día frente a lo planeado y la meta. La barra mide lo comido contra la meta. */
export function EatenSummary({ eaten, planned, target }: { eaten: Macros; planned: Macros; target: MacroTarget | null }) {
  return (
    <section aria-label="Comido hoy" style={{ border: '1px solid var(--border)', borderRadius: 12, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
      {ROWS.map(({ key, label, unit }) => {
        const goal = target?.[key] ?? null;
        return (
          <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
              <span style={{ fontSize: 16, fontWeight: 600 }}>
                {Math.round(eaten[key])} {unit} comidas
              </span>
            </div>
            {goal != null && (
              <div style={{ height: 4, borderRadius: 2, background: 'var(--border)', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(eaten[key] / goal, 1) * 100}%`, height: '100%', background: '#3F7D4F', transition: 'width 200ms cubic-bezier(0.23, 1, 0.32, 1)' }} />
              </div>
            )}
            <div className="text-muted" style={{ fontSize: 12.5, textAlign: 'right' }}>
              Planeado {Math.round(planned[key])}
              {goal != null && ` · Meta ${Math.round(goal)}`} {unit}
            </div>
          </div>
        );
      })}
    </section>
  );
}
