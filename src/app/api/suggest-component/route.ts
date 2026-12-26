import { anthropic } from '@ai-sdk/anthropic';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { logAiUsage } from '@/data/log-ai-usage';
import { guardAi } from '@/data/ai-guard';
import { buildSuggestionPrompt, ingredientCatalogBlock, isDuplicateName, mealRangeBlock, pickPreparationStyle } from '@/lib/ai-prompts';
import { exceedsMealMax, isValidMealRange, portionMacros, type MealRange } from '@/domain/meal-range';
import { aiRecipeLineSchema } from '@/lib/ai-ingredient-schema';

const schema = z.object({
  name: z.string(),
  unit: z.string(),
  portionTypical: z.number(),
  portionMin: z.number(),
  portionMax: z.number(),
  portionStep: z.number(),
  macrosBasis: z.enum(['per100g', 'perUnit']),
  macros: z.object({ kcal: z.number(), protein: z.number(), carbs: z.number(), fat: z.number() }),
  isCompleteDish: z.boolean(),
  ingredients: z.array(aiRecipeLineSchema),
});

const ROLE_LABELS: Record<string, string> = {
  proteina: 'proteína',
  base: 'base (carbohidrato principal)',
  verdura: 'verdura',
  fruta: 'fruta',
  lacteo: 'lácteo',
  grasa: 'grasa/extra',
  bebida: 'bebida',
  postre: 'postre',
};

const SLOT_LABELS: Record<string, string> = {
  D: 'el desayuno',
  A: 'el almuerzo',
  O: 'onces/merienda de la tarde (algo liviano, tipo fruta, lácteo o algo dulce simple)',
  C: 'la cena (algo más liviano que el almuerzo, idealmente no frito ni pesado)',
};

export async function POST(req: Request) {
  const blocked = await guardAi(req);
  if (blocked) return blocked;

  const { role, slot, existingNames, catalog = [], range = null } = (await req.json()) as {
    role: string;
    slot?: string;
    /** Rango min/max de macros de la comida (de la meta del usuario); la sugerencia no puede pasarse de su máximo. */
    range?: MealRange | null;
    existingNames: string[];
    catalog?: { id: string; name: string }[];
  };
  if (!role) return Response.json({ error: 'falta el rol' }, { status: 400 });
  if (!Array.isArray(existingNames) || existingNames.length > 300) {
    return Response.json({ error: 'existingNames inválido' }, { status: 400 });
  }

  if (!Array.isArray(catalog) || catalog.length > 400) return Response.json({ error: 'catalog inválido' }, { status: 400 });
  const ingredientsBlock = ingredientCatalogBlock(catalog);

  if (range !== null && !isValidMealRange(range)) return Response.json({ error: 'range inválido' }, { status: 400 });

  const mealContext = slot && SLOT_LABELS[slot] ? ` pensado específicamente para ${SLOT_LABELS[slot]} (no propongas algo que no tendría sentido ahí)` : '';

  const MAX_ATTEMPTS = 3;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const result = await generateText({
      model: anthropic('claude-haiku-4-5-20251001'),
      maxOutputTokens: 3000,
      output: Output.object({ schema }),
      messages: [
        {
          role: 'user',
          content: buildSuggestionPrompt({
            roleLabel: ROLE_LABELS[role] ?? role,
            mealContext,
            style: pickPreparationStyle(role),
            ingredientsBlock: ingredientsBlock + mealRangeBlock(range),
          }),
        },
      ],
    });
    await logAiUsage('adjust-component', result.usage);
    if (isDuplicateName(result.output.name, existingNames)) continue;
    // Se valida en código: un modelo puede ignorar el rango del prompt.
    if (exceedsMealMax(portionMacros(result.output.macros, result.output.macrosBasis, result.output.portionTypical), range)) continue;
    return Response.json(result.output);
  }
  return Response.json({ error: 'sin sugerencia nueva' }, { status: 422 });
}
