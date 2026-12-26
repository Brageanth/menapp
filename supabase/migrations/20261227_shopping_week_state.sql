-- Estado semanal de la lista: la marca y el "tengo" valen solo para la semana `week_start`.
alter table public.shopping_list_items
  add column if not exists week_start date,
  add column if not exists have_quantity numeric check (have_quantity >= 0);
