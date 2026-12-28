# Marcar lo comido

## Intención
Marcar cada plato (la comida de una franja) y cada componente que sí se comió, y ver lo comido frente a lo planeado y la meta. Igual en celular y Mac.

## Enfoques
- **Elegido:** `eaten?: boolean` en cada entrada de `assembled_meals.entries` (jsonb). Sin migración, reusa la sincronización.
- Tabla `meal_eaten`: historial propio, pero requiere migración, RLS y sincronización nueva.
- Columna nueva en `assembled_meals`: requiere migración sin aportar sobre el JSON.

## Diseño
- Hoy y Semana: check del plato con tres estados (vacío, parcial, lleno) y un check por componente. Marcar el plato marca todos; el estado del plato se deriva de sus componentes.
- Hoy: resumen del día con comido / planeado / meta para kcal y proteína (meta del perfil: 2.700 / 120).
- Cambiar cantidad o fijar conserva la marca. Un componente nuevo o regenerado queda sin marcar. Copiar una comida no copia marcas.

## Límite aceptado
Lo comido se calcula con los macros actuales del componente: editar un componente cambia totales pasados. Sincronización last-write-wins por comida completa.
