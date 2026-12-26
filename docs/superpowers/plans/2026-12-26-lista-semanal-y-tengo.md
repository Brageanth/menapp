# Lista semanal y "Tengo" Implementation Plan

**Goal:** lista desmarcada cada sábado y cantidad "tengo" por ítem.
**Architecture:** estado semanal sellado con `week_start`; `purchased` sigue siendo la marca manual y `isDone` suma la cobertura, así nunca se persiste estado derivado.
**Spec:** ../specs/2026-12-26-lista-semanal-y-tengo-design.md
**Ejecución:** en esta sesión, TDD. Commit, migración, push y deploy: cada uno con sí explícito.

## Review Focus
- Sábado 00:00 y domingo: misma semana de compras.
- App abierta desde el viernes: al volver el sábado cambia de semana.
- Cantidad del menú sube tras cubrir: vuelve a pendiente.
- Entrada "0,3" con coma, vacía o negativa.
- Fila antigua sin `week_start`: sale desmarcada.

## Task 1: dominio (`src/domain/shopping-week.ts` + test)
`shoppingWeekStart(now): string`, `shoppingWeekDates(now): string[]`, `itemsForWeek(items, week)`, `isDone(item)`, `missingQuantity(item)`, `togglePurchased(item, week, updatedAt)`, `setHaveQuantity(item, have|null, week, updatedAt)`, `parseHave(text, factor): number|null`, `wallClockIn(timeZone, now): Date`.

## Task 2: consumidores (`shopping-list.ts`, `share.ts`, `notification.ts`)
`isDone` en urgentes, avisos y texto compartido; texto usa lo que falta; `markPurchasedByIngredients(items, ids, week)`.

## Task 3: datos y UI
Columnas en repo y ruta de notificaciones; migración `supabase/migrations/20261227_shopping_week_state.sql`; Compras, Hoy, Avisos, Semana, confirmar factura; despensa ignorada con flag apagado.
