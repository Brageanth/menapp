# Marcar lo comido — plan

**Spec:** `docs/superpowers/specs/2026-12-28-marcar-comido-design.md`
**Restricciones:** sin migración; commit, push y deploy solo con sí explícito.

## Tarea 1: dominio (TDD)
- `MealComponentEntry.eaten?: boolean`.
- `meal-eaten.ts`: `eatenState(meal): 'none'|'partial'|'all'`, `setEaten(meal, componentId | null, eaten)`, `withoutEaten(entries)`, `hasEaten(meal)`, `eatenMacros(meals, components)`.
- `setEntry` conserva la marca; `copyMeal` y `createSavedPlate` la quitan.

## Tarea 2: UI
- `eaten-check.tsx`: checkbox de tres estados. `eaten-summary.tsx`: comido / planeado / meta (kcal, proteína).
- Hoy: check del plato, checks por componente y resumen. Semana: check del plato en la fila (hasta hoy). Hoja de detalle: check por componente.
- Generar menú no sobrescribe comidas con algo marcado.

## Foco de revisión
Regenerar la semana con comidas marcadas; copiar o guardar un plato marcado; cambiar cantidad de un componente marcado; fechas futuras; componente borrado dentro de una comida.

## Verificación
`npm run test`, `npm run lint`, `npm run build`.
