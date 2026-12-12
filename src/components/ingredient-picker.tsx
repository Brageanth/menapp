'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ingredientRepo } from '@/data/repositories/ingredient-repo';
import {
  createIngredient,
  findIngredientByName,
  searchIngredients,
  type Ingredient,
} from '@/domain/ingredient';
import type { CanonicalUnit } from '@/domain/quantity';

const inputStyle: React.CSSProperties = { width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #E3DED3', background: '#fff', fontSize: 14, color: '#2B2724' };
const optionStyle: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', border: 'none', borderBottom: '1px solid #E3DED3', background: '#fff', fontSize: 14, color: '#2B2724', cursor: 'pointer' };

/** Catálogo vivo (Dexie). Los componentes que solo necesitan leerlo usan este hook. */
export function useIngredientCatalog(): Ingredient[] {
  return useLiveQuery(() => ingredientRepo.list(), [], []);
}

/**
 * Busca en el catálogo. Si lo escrito no existe, ofrece crearlo (queda aprobado: lo escribió una persona).
 * `extra` son ingredientes aún no guardados (los que propone la IA) para que también se puedan elegir y mostrar.
 */
export function IngredientPicker({
  value,
  extra = [],
  defaultUnit = 'g',
  onChange,
  placeholder = 'Ingrediente',
  exclude = [],
  allowCreate = true,
}: {
  value: string | null;
  extra?: Ingredient[];
  defaultUnit?: CanonicalUnit;
  onChange: (ingredientId: string) => void;
  placeholder?: string;
  /** Ids que no se ofrecen (p. ej. el propio ingrediente al fusionar). */
  exclude?: string[];
  allowCreate?: boolean;
}) {
  const live = useIngredientCatalog();
  const catalog = useMemo(() => [...live, ...extra.filter((e) => !live.some((l) => l.id === e.id))], [live, extra]);
  const selected = value ? catalog.find((i) => i.id === value) : undefined;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const results = useMemo(() => searchIngredients(catalog, query).filter((i) => !exclude.includes(i.id)).slice(0, 8), [catalog, query, exclude]);
  const canCreate = allowCreate && query.trim().length > 0 && !findIngredientByName(catalog, query);

  async function create() {
    const fresh = createIngredient(crypto.randomUUID(), { name: query, category: 'otros', purchaseUnit: defaultUnit }, 'approved');
    await ingredientRepo.add(fresh);
    pick(fresh.id);
  }

  function pick(id: string) {
    onChange(id);
    setQuery('');
    setOpen(false);
  }

  return (
    <div style={{ position: 'relative' }}>
      <input
        value={open ? query : (selected?.name ?? query)}
        onFocus={() => {
          setQuery('');
          setOpen(true);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        style={inputStyle}
      />
      {open && (results.length > 0 || canCreate) && (
        <div style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, top: '100%', border: '1px solid #E3DED3', borderRadius: 8, overflow: 'hidden', maxHeight: 240, overflowY: 'auto' }}>
          {results.map((i) => (
            <button key={i.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(i.id)} style={optionStyle}>
              {i.name}
              {i.status === 'pending' && <span style={{ color: '#766F64' }}> · por revisar</span>}
            </button>
          ))}
          {canCreate && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => void create()} style={{ ...optionStyle, fontWeight: 600 }}>
              Crear «{query.trim()}»
            </button>
          )}
        </div>
      )}
    </div>
  );
}
