import { anthropic } from '@ai-sdk/anthropic';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { logAiUsage } from '@/data/log-ai-usage';
import { guardAi } from '@/data/ai-guard';
import { buildSuggestionPrompt, ingredientCatalogBlock, isDuplicateName, pickPreparationStyle } from '@/lib/ai-prompts';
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
  M: 'media mañana (algo liviano, tipo fruta o lácteo)',
  A: 'el almuerzo',
  O: 'onces/merienda de la tarde (algo liviano, tipo fruta, lácteo o algo dulce simple)',
  C: 'la cena (algo más liviano que el almuerzo, idealmente no frito ni pesado)',
};

export async function POST(req: Request) {
  const blocked = await guardAi(req);
  if (blocked) return blocked;

  const { role, slot, existingNames, catalog = [] } = (await req.json()) as {
    role: string;
    slot?: string;
    existingNames: string[];
    catalog?: { id: string; name: string }[];
  };
  if (!role) return Response.json({ error: 'falta el rol' }, { status: 400 });
  if (!Array.isArray(existingNames) || existingNames.length > 300) {
    return Response.json({ error: 'existingNames inválido' }, { status: 400 });
  }

  if (!Array.isArray(catalog) || catalog.length > 400) return Response.json({ error: 'catalog inválido' }, { status: 400 });
  const ingredientsBlock = ingredientCatalogBlock(catalog);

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
            ingredientsBlock,
          }),
        },
      ],
    });
    await logAiUsage('adjust-component', result.usage);
    if (!isDuplicateName(result.output.name, existingNames)) return Response.json(result.output);
  }
  return Response.json({ error: 'sin sugerencia nueva' }, { status: 422 });
}
