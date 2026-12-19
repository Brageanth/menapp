import { anthropic } from '@ai-sdk/anthropic';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { logAiUsage } from '@/data/log-ai-usage';
import { guardAi } from '@/data/ai-guard';
import { buildSuggestionPrompt, ingredientCatalogBlock, isDuplicateName, mealRangeBlock, pickPreparationStyle } from '@/lib/ai-prompts';
import { exceedsMealMax, type MealRange } from '@/domain/meal-range';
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

function isValidRange(range: unknown): range is MealRange {
  if (typeof range !== 'object' || range === null) return false;
  return (['kcal', 'protein', 'carbs', 'fat'] as const).every((key) => {
    const r = (range as Record<string, unknown>)[key];
    if (r === null) return true;
    if (typeof r !== 'object' || r === undefined) return false;
    const { min, max } = r as { min?: unknown; max?: unknown };
    return typeof min === 'number' && typeof max === 'number' && Number.isFinite(min) && Number.isFinite(max) && min <= max;
  });
}

/** Macros de la porción típica sugerida, según la base (por 100 g o por unidad). */
function typicalPortionMacros(s: z.infer<typeof schema>) {
  const factor = s.macrosBasis === 'per100g' ? s.portionTypical / 100 : s.portionTypical;
  return { kcal: s.macros.kcal * factor, protein: s.macros.protein * factor, carbs: s.macros.carbs * factor, fat: s.macros.fat * factor };
}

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

  if (range !== null && !isValidRange(range)) return Response.json({ error: 'range inválido' }, { status: 400 });

  const mealContext = slot && SLOT_LABELS[slot] ? ` pensado específicamente para ${SLOT_LABELS[slot]} (no propongas algo que no tendría sentido ahí)` : '';

  const MAX_ATTEMPTS = 3;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const result = await generateText({
      model: anthropic('claude-sonnet-5-5'),
      maxOutputTokens: 1200,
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
    if (exceedsMealMax(typicalPortionMacros(result.output), range)) continue;
    return Response.json(result.output);
  }
  return Response.json({ error: 'sin sugerencia nueva' }, { status: 422 });
}
