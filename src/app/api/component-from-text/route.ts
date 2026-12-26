import { anthropic } from '@ai-sdk/anthropic';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { logAiUsage } from '@/data/log-ai-usage';
import { guardAi } from '@/data/ai-guard';
import type { Component } from '@/domain/component';
import { ingredientCatalogBlock, mealRangeBlock } from '@/lib/ai-prompts';
import { exceedsMealMax, isValidMealRange, mealRangeForSlots, portionMacros, type MealRange } from '@/domain/meal-range';
import { ALL_SLOTS, type MealSlot } from '@/domain/meal-slot';
import { aiRecipeLineSchema } from '@/lib/ai-ingredient-schema';

const roleIdSchema = z.enum(['proteina', 'base', 'verdura', 'fruta', 'lacteo', 'grasa', 'bebida', 'postre']);
const mealSlotSchema = z.enum(['D', 'A', 'O', 'C']);

const componentInputSchema = z.object({
  name: z.string(),
  roles: z.array(roleIdSchema),
  contributesRoles: z.array(roleIdSchema).nullable(),
  origin: z.enum(['simple', 'preparado']),
  unit: z.string(),
  portion: z.object({ typical: z.number(), min: z.number(), max: z.number(), step: z.number() }),
  weightState: z.enum(['crudo', 'cocido']),
  macrosBasis: z.enum(['per100g', 'perUnit']),
  macros: z.object({ kcal: z.number(), protein: z.number(), carbs: z.number(), fat: z.number() }),
  typicalSlots: z.array(mealSlotSchema).nullable(),
  flavorProfile: z.array(z.string()).nullable(),
  temperature: z.enum(['frio', 'caliente', 'ambiente']).nullable(),
  effort: z.enum(['bajo', 'medio', 'alto']).nullable(),
  cookedShelfLifeDays: z.number().nullable(),
  batchable: z.boolean().nullable(),
  ingredients: z.array(aiRecipeLineSchema),
  recipeBase: z.number().nullable(),
  recipeNote: z.string().nullable(),
  steps: z.array(z.string()).nullable(),
  isCompleteDish: z.boolean().nullable(),
  favorite: z.boolean(),
  notes: z.string().nullable(),
});

const OUTPUT_CONTRACT = `Reglas para completar el JSON:
- "roles": SOLO los roles para los que este componente tiene sentido como elección propia, de entrada, sin nada más — elegí uno o más de [proteina, base, verdura, fruta, lacteo, grasa, bebida, postre]. Pensalo así: "¿alguien podría armar su comida eligiendo ESTO como su proteína/base/etc., sin agregar nada más para cubrir ese rol?". No existe el concepto de "salsa" suelta: si la descripción es una salsa o aderezo atado a un alimento (ej. "pollo en salsa de queso", "pasta carbonara"), describí el PLATO completo y poné en "roles" el rol del alimento principal (ej. proteina).
- "contributesRoles": null salvo un caso puntual — cuando el componente, ADEMÁS de sus "roles", ya trae otro rol que por eso no hace falta completar aparte (ej. "pasta carbonara" con roles=["proteina"] pero contributesRoles=["base","lacteo","grasa"]: así el sistema no le suma arroz ni otra proteína, pero tampoco lo ofrece como base sola). No repitas en contributesRoles ningún valor que ya esté en "roles". Si el plato trae base y proteína juntas, marcá "isCompleteDish": true.
- "origin": "simple" salvo que la descripción implique una preparación con pasos propios, en ese caso "preparado" y completá "steps".
- "ingredients": SIEMPRE, también en platos simples (un huevo frito lleva huevo y aceite; un arroz blanco, arroz crudo). No los dejes vacíos.
- "weightState": "crudo" salvo que se indique que ya está cocido.
- "macrosBasis": "per100g" salvo que el alimento se mida naturalmente por unidad (ej. un huevo, una fruta entera), en ese caso "perUnit".
- Regla de coherencia OBLIGATORIA entre "macrosBasis", "unit" y "portion": si "macrosBasis" es "per100g", "unit" tiene que ser un peso o volumen real (g, ml) y la porción (typical/min/max) tiene que ser una cantidad de ese peso/volumen (normalmente ≥20) — nunca un conteo chico como 1-2. Si "macrosBasis" es "perUnit", "unit" tiene que nombrar la unidad contable (unidad, huevo, taza, rebanada...) y la porción es un conteo de esas unidades (típicamente 1-6) — y los macros son los de 1 unidad completa, no de 100g.
- "favorite": false por defecto.
- "portion": inferí un valor típico realista en la unidad elegida, con un rango mínimo/máximo razonable y un paso de ajuste.
- "macros": valores realistas y coherentes con la base elegida (per100g o perUnit).
- "typicalSlots": usá sentido común culinario para decidir en qué comidas tiene sentido este componente, aunque la descripción no lo diga explícitamente — ej. un churrasco/milanesa/guiso no va en D (desayuno) ni O (onces); un huevo frito o una fruta sí pueden ir en varias. Usá valores de [D, A, O, C] (desayuno, almuerzo, onces, cena). Devolvé null SOLO si el componente es realmente versátil para cualquier comida (ej. arroz blanco, una verdura de acompañamiento genérica) — null significa "sin restricción", no "no sé", así que para platos claramente atados a un momento del día siempre elegí los slots que correspondan.
- RECETAS NORMALIZADAS: "ingredients" y "steps" se escriben para UNA porción típica de UNA persona (la cantidad de "portion.typical"), nunca para una tanda grande. Las cantidades de "ingredients" tienen que ser coherentes con "macros": sumar las kcal/proteína/carbos/grasa de los ingredientes (con tablas nutricionales realistas) y repartirlas sobre "portion.typical" tiene que dar los "macros" declarados (tolerancia ~10%). Si no cuadran, corregí los macros o las cantidades — no los dejes inconsistentes. Los pasos no pueden mencionar cantidades distintas a las de "ingredients".
- INGREDIENTE INDIVISIBLE (ej. huevo, diente de ajo, 1 lata): si para una porción típica haría falta una fracción de una unidad entera (medio huevo), escribí la receta para la unidad completa, poné en "recipeBase" la cantidad servida (en "unit") que rinde esa receta completa (ej. 2 si la receta entera rinde 2 unidades servidas) y en "recipeNote" una frase corta del estilo "Para esta comida solo se come X; el resto se guarda para después". En cualquier otro caso "recipeBase" y "recipeNote" son null.
- Para "flavorProfile", "temperature", "effort", "cookedShelfLifeDays", "batchable", "steps", "isCompleteDish", "notes": devolvé null si no hay información clara para inferirlos (no inventes).`;

function buildCreatePrompt(description: string, catalog: string): string {
  return `Convertí esta descripción en lenguaje natural de un componente de comida en un objeto JSON estructurado.

Descripción: "${description}"

${OUTPUT_CONTRACT}${catalog}`;
}

function buildEditPrompt(description: string, existing: Component, catalog: string): string {
  return `Tenés este componente existente (JSON completo):
${JSON.stringify(existing)}

El usuario pide este cambio en lenguaje natural: "${description}"

Devolvé el componente COMPLETO con el cambio aplicado — no un diff — manteniendo todos los campos que no se mencionan exactamente iguales a los del componente existente.

${OUTPUT_CONTRACT}${catalog}`;
}

export async function POST(req: Request) {
  const blocked = await guardAi(req);
  if (blocked) return blocked;

  const { description, existing, catalog = [], ranges = null } = (await req.json()) as {
    description: string;
    existing?: Component;
    catalog?: { id: string; name: string }[];
    /** Rango de macros de cada comida (de la meta del usuario); la porción típica no puede pasarse de su máximo. */
    ranges?: Record<MealSlot, MealRange> | null;
  };

  if (!description?.trim()) return Response.json({ error: 'falta la descripción' }, { status: 400 });
  if (description.length > 1000) return Response.json({ error: 'descripción demasiado larga' }, { status: 400 });

  if (!Array.isArray(catalog) || catalog.length > 400) return Response.json({ error: 'catalog inválido' }, { status: 400 });
  if (ranges !== null && !ALL_SLOTS.every((slot) => isValidMealRange(ranges[slot]))) {
    return Response.json({ error: 'ranges inválido' }, { status: 400 });
  }
  const block = ingredientCatalogBlock(catalog) + mealRangeBlock(mealRangeForSlots(ranges, null));
  const prompt = existing ? buildEditPrompt(description, existing, block) : buildCreatePrompt(description, block);

  // Se valida en código: un modelo puede ignorar el rango del prompt.
  const MAX_ATTEMPTS = 3;
  for (let attempt = 1; ; attempt++) {
    const result = await generateText({
      model: anthropic('claude-haiku-4-5-20251001'),
      maxOutputTokens: 3000,
      output: Output.object({ schema: componentInputSchema }),
      messages: [{ role: 'user', content: prompt }],
    });
    await logAiUsage('component-from-text', result.usage);

    const { macros, macrosBasis, portion, typicalSlots } = result.output;
    const tooBig = exceedsMealMax(portionMacros(macros, macrosBasis, portion.typical), mealRangeForSlots(ranges, typicalSlots));
    // Lo describió el usuario: tras el último intento se devuelve igual y lo revisa en el formulario.
    if (!tooBig || attempt === MAX_ATTEMPTS) return Response.json(result.output);
  }
}
