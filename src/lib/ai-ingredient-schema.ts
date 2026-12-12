import { z } from 'zod';

/** Línea de receta que devuelve la IA: un id del catálogo, o `new` cuando ningún ingrediente existente es el mismo producto. */
export const aiRecipeLineSchema = z.object({
  ingredientId: z.string().nullable(),
  quantity: z.number(),
  unit: z.string(),
  prep: z.string().nullable(),
  new: z
    .object({
      name: z.string(),
      category: z.enum(['verduras', 'proteinas', 'despensa', 'otros']),
      unit: z.enum(['g', 'ml', 'unidad']),
    })
    .nullable(),
});
