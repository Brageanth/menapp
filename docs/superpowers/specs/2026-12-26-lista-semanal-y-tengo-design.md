# Lista nueva cada sábado y "Tengo" por ítem

Aprobado 2026-12-26.

## Objetivo
El sábado (día de mercado) la lista de la semana que empieza el domingo sale desmarcada. Cada ítem permite decir cuánto hay en casa y muestra solo lo que falta.

## Enfoques
- A (elegido): solo en la lista, 2 columnas nuevas, se reinicia sola.
- B: reutilizar la despensa apagada. Descartado: es stock permanente, habría que vaciarlo cada semana.

## Diseño
- Semana de compras = domingo de `hoy + 1 día`.
- `shopping_list_items.week_start date` y `have_quantity numeric` (en la unidad del ítem). Marca y "tengo" valen solo si `week_start` es la semana de compras; si no, se ven en blanco. No hay escrituras de reinicio.
- Cubierto (`have >= quantity`) cuenta como listo; si la cantidad sube, vuelve a pendiente. Desmarcar un cubierto borra el "tengo".
- UI: el cuadro marca; la cantidad abre "Tengo ___" (g/kg, ml/L, unidades). Fila: "faltan X" y "pide Y · tienes Z".
- WhatsApp, copiar, Hoy, Avisos y notificación del servidor usan lo que falta y respetan la semana (zona America/Bogota en el servidor).
- Con la despensa apagada, la lista no resta `inventory_items` (no se borran datos).
- Offline: Dexie + cola, last-write-wins por fila; RLS sin cambios.
- Reconciliar solo escribe nombre, cantidad, unidad y categoría (nunca marca, "tengo" ni `updated_at`); corre al arrancar la app y en Compras.
- Límite: la notificación del servidor cuenta las filas que haya; si el sábado nadie ha abierto la app, el número es el de la lista anterior desmarcada.
