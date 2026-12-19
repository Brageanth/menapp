import type { MealRange } from '@/domain/meal-range';

interface SuggestionPromptInput {
  roleLabel: string;
  /** Fragmento ya formateado (con espacio inicial) o vacío. */
  mealContext: string;
  /** Tipo de preparación sorteado en código para forzar variedad; null = libre. */
  style: string | null;
  /** Catálogo de ingredientes ya formateado (`ingredientCatalogBlock`); vacío si no aplica. */
  ingredientsBlock?: string;
}

/**
 * Prompt corto y natural a propósito. No lista los nombres existentes: el modelo se ancla en lo que lee
 * y repite el patrón; los repetidos se descartan en código con `isDuplicateName`.
 */
export function buildSuggestionPrompt({ roleLabel, mealContext, style, ingredientsBlock = '' }: SuggestionPromptInput): string {
  const styleHint = style ? `, estilo ${style}` : '';
  return `Estoy en Colombia. Dame una idea simple y rica de "${roleLabel}"${mealContext}${styleHint}, algo que se combine con otras cosas en un plato.
Si lo único que tiene sentido es un plato completo (base y proteína juntas), marcá "isCompleteDish": true.
Macros realistas (por 100g, o por unidad si se cuenta por piezas), porción típica con mínimo/máximo y paso de ajuste (ej. 10g).
"ingredients": TODOS los ingredientes para una porción típica, también si el plato es simple (un huevo frito lleva huevo y aceite).${ingredientsBlock}`;
}

const RANGE_LABELS: [keyof MealRange, string, string][] = [
  ['kcal', 'kcal', ''],
  ['protein', 'g', ' de proteína'],
  ['carbs', 'g', ' de carbohidratos'],
  ['fat', 'g', ' de grasa'],
];

/** Bloque con los límites min–max de la comida para la IA; vacío si no hay rango. La pieza es solo una parte del plato. */
export function mealRangeBlock(range: MealRange | null | undefined): string {
  if (!range) return '';
  const parts = RANGE_LABELS.flatMap(([key, unit, label]) => {
    const r = range[key];
    return r ? [`${Math.round(r.min)}–${Math.round(r.max)} ${unit}${label}`] : [];
  });
  if (parts.length === 0) return '';
  return `\n\nLa comida completa (varias piezas juntas) tiene que quedar entre: ${parts.join(', ')}. Esto es solo una parte de esa comida: la porción típica no puede superar el máximo de ningún macro y debería aportar una fracción razonable, no la comida entera.`;
}

/** Regla y catálogo para que la IA elija ingredientes por id y no invente variantes. */
export const INGREDIENT_RULE = `Cada línea de "ingredients" usa un "ingredientId" de la lista; solo si ningún ingrediente de la lista es el mismo producto que se compra en la tienda, devolvé "ingredientId": null y "new" con nombre, categoría y unidad (g, ml o unidad). Mismo ingrediente = mismo producto que se compra en la tienda: "huevo batido" es "huevo" con "prep": "batido"; "pollo" y "jamón" son productos distintos. "prep" es solo texto (batido, picada, en cubos) y nunca cambia lo que se compra. No dejes nada del plato sin ingrediente.`;

export function ingredientCatalogBlock(catalog: { id: string; name: string }[]): string {
  const list = catalog.map((i) => `${i.id}|${i.name}`).join('\n');
  return `\n\n${INGREDIENT_RULE}\nIngredientes (id|nombre):\n${list}`;
}

/** Estilos por rol. Sin entrada = sin restricción. */
const PREPARATION_STYLES: Record<string, readonly string[]> = {
  verdura: [
    'ensalada',
    'al vapor',
    'asada al horno',
    'crema o sopa',
    'cruda con limón',
    'salteada',
    'en puré',
    'guisada',
    'gratinada',
    'rellena',
    'en tortilla',
  ],
};

export function pickPreparationStyle(role: string, rng: () => number = Math.random): string | null {
  const styles = PREPARATION_STYLES[role];
  if (!styles) return null;
  return styles[Math.min(styles.length - 1, Math.floor(rng() * styles.length))];
}

const STOPWORDS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'en', 'con', 'y', 'a', 'al']);

/** Tokens comparables: sin acentos ni plural, y SIN quitar la preparación (asada ≠ guisada). */
function nameTokens(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z]+/)
      .filter((t) => t && !STOPWORDS.has(t))
      .map((t) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t)),
  );
}

const isSubset = (a: Set<string>, b: Set<string>) => [...a].every((t) => b.has(t));

/** ¿Ya existe uno igual, o que contiene al otro (mismo ingrediente y preparación)? */
export function isDuplicateName(name: string, existingNames: string[]): boolean {
  const tokens = nameTokens(name);
  return existingNames.some((e) => {
    const other = nameTokens(e);
    return isSubset(tokens, other) || isSubset(other, tokens);
  });
}
