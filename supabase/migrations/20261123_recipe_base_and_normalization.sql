-- 1) Columnas nuevas
alter table components add column if not exists recipe_base numeric;
alter table components add column if not exists recipe_note text;

-- 2) Normalización de recetas (recipe_base = cantidad servida que rinden los ingredientes, en la unidad del componente)

-- Bolas de pollo: 4 bolas; huevo en g para poder escalar
update components set recipe_base = 4,
  macros = '{"kcal":78,"protein":10,"carbs":3,"fat":3}',
  ingredients = '[{"name":"pechuga de pollo desmenuzada","unit":"g","quantity":100},{"name":"queso","unit":"g","quantity":20},{"name":"panko","unit":"g","quantity":15},{"name":"huevo batido","unit":"g","quantity":12},{"name":"sal","unit":"g","quantity":1},{"name":"pimienta","unit":"g","quantity":0.5}]',
  updated_at = now()
where id = 'ac0bd5f5-ab77-4d40-a056-0f9c9978870d';

-- Cheesecake: 1 huevo entero rinde ~200 g (≈93 kcal/100g, antes 220)
update components set recipe_base = 200,
  recipe_note = 'La receta usa 1 huevo entero y rinde ~200 g. En esta comida solo se come la porción indicada; el resto se guarda en nevera.',
  macros = '{"kcal":93,"protein":8.5,"carbs":9.5,"fat":4.6}',
  ingredients = '[{"name":"yogurt griego","unit":"g","quantity":100},{"name":"huevo","unit":"unidad","quantity":1},{"name":"banano","unit":"g","quantity":40},{"name":"arándanos","unit":"g","quantity":35}]',
  steps = '["Mezclar yogurt griego con el huevo","Incorporar banano pisado","Verter en molde pequeño","Hornear a 180°C durante 20-25 minutos","Enfriar completamente","Decorar con arándanos frescos"]',
  updated_at = now()
where id = '2ac2856b-9b2f-4904-98ce-5fb355778cd1';

-- Chocolate caliente: escalado a 250 ml
update components set recipe_base = 250,
  macros = '{"kcal":95,"protein":3.5,"carbs":11.5,"fat":3.4}',
  ingredients = '[{"name":"leche","unit":"ml","quantity":230},{"name":"chocolate en polvo","unit":"g","quantity":17},{"name":"azúcar","unit":"g","quantity":6}]',
  updated_at = now()
where id = '3f191dad-4569-4faa-b568-f613591f426b';

-- Crepe: masa para 5 crepes
update components set recipe_base = 5,
  macros = '{"kcal":140,"protein":5,"carbs":18,"fat":5}',
  ingredients = '[{"name":"harina","unit":"g","quantity":100},{"name":"huevo batido","unit":"g","quantity":50},{"name":"leche","unit":"ml","quantity":250},{"name":"mantequilla","unit":"g","quantity":15},{"name":"sal","unit":"g","quantity":1}]',
  steps = '["Mezclar harina y sal en un bol","Hacer un hueco en el centro y agregar el huevo batido","Verter la leche gradualmente mientras se mezcla","Agregar mantequilla derretida y dejar reposar 30 minutos","Calentar una sartén antiadherente a fuego medio","Verter una pequeña cantidad de masa y girar la sartén para distribuir","Cocinar 1-2 minutos por cada lado hasta que esté dorada"]',
  updated_at = now()
where id = '253f1592-2bee-434d-9527-e3022da739a1';

-- Croquetas de atún: 10 croquetas; aceite = el que absorben (no 200 ml)
update components set recipe_base = 10,
  macros = '{"kcal":87,"protein":7,"carbs":6.5,"fat":4}',
  ingredients = '[{"name":"atún en lata","unit":"g","quantity":200},{"name":"papa","unit":"g","quantity":150},{"name":"huevo batido","unit":"g","quantity":50},{"name":"pan rallado","unit":"g","quantity":50},{"name":"cebolla","unit":"g","quantity":30},{"name":"perejil","unit":"g","quantity":10},{"name":"sal","unit":"g","quantity":5},{"name":"aceite","unit":"ml","quantity":30}]',
  steps = '["Cocinar y aplastar las papas","Desmenuzar el atún drenado","Mezclar atún, papas y cebolla picada","Incorporar huevo y perejil","Formar cilindros pequeños","Rebozar con pan rallado","Freír en sartén con poco aceite caliente hasta dorar","Escurrir sobre papel absorbente"]',
  updated_at = now()
where id = '32104793-2da0-4dce-97ac-739713f2bb40';

-- Huevo tomate y cebolla: 2 huevos enteros rinden ~280 g (proteína real ≈5.3/100g, antes 12)
update components set recipe_base = 280,
  recipe_note = 'La receta usa 2 huevos enteros y rinde ~280 g. Si en esta comida comés menos, el resto se guarda para después.',
  macros = '{"kcal":104,"protein":5.3,"carbs":5,"fat":7.3}',
  updated_at = now()
where id = '81ddf3fa-6357-4227-8b09-00f101767aef';

-- Pancakes: 12 pancakes
update components set recipe_base = 12,
  macros = '{"kcal":113,"protein":3.5,"carbs":16,"fat":3.7}',
  ingredients = '[{"name":"harina","unit":"g","quantity":200},{"name":"huevo batido","unit":"g","quantity":100},{"name":"leche","unit":"ml","quantity":250},{"name":"azúcar","unit":"g","quantity":30},{"name":"polvo de hornear","unit":"g","quantity":5},{"name":"sal","unit":"g","quantity":1},{"name":"mantequilla","unit":"g","quantity":30}]',
  steps = '["Mezclar harina, azúcar, polvo de hornear y sal en un recipiente","Batir huevos con leche en otro recipiente","Combinar ingredientes secos y húmedos hasta obtener una masa homogénea","Calentar una plancha o sartén a fuego medio con mantequilla","Verter porciones de masa y cocinar hasta que aparezcan burbujas en la superficie","Voltear y cocinar el otro lado hasta dorar"]',
  updated_at = now()
where id = 'b1561a58-eee1-446d-9845-d71bc9d07973';

-- Papás fritas (air fryer): 500 g crudas rinden ~350 g; macros eran de fritura profunda (310 kcal)
update components set recipe_base = 350,
  macros = '{"kcal":148,"protein":2.9,"carbs":24,"fat":4.3}',
  updated_at = now()
where id = '214ef614-94b6-464c-8ea9-284acfcd4f32';

-- Pasta carbonara: rinde ~1000 g (≈222 kcal/100g, antes 190)
update components set recipe_base = 1000,
  macros = '{"kcal":222,"protein":10.5,"carbs":23,"fat":12}',
  ingredients = '[{"name":"pasta seca","unit":"g","quantity":300},{"name":"huevo batido","unit":"g","quantity":150},{"name":"queso pecorino","unit":"g","quantity":100},{"name":"panceta o guancial","unit":"g","quantity":150},{"name":"pimienta negra","unit":"g","quantity":2},{"name":"sal","unit":"g","quantity":10}]',
  updated_at = now()
where id = '37405572-5c5e-43aa-962e-85b0e81b1156';

-- Pollo en salsa de queso: ingredientes rinden ~170 g
update components set recipe_base = 170, updated_at = now()
where id = '5ba9f227-ebea-4e15-a949-968a3de2ba45';

-- Sándwich jamón y queso: proteína real ≈26 (antes 18)
update components set macros = '{"kcal":365,"protein":26,"carbs":31,"fat":15}', updated_at = now()
where id = '0aae5a32-b2ab-4c63-9b33-185885f956ad';

-- Waffles: 7 waffles
update components set recipe_base = 7,
  macros = '{"kcal":215,"protein":6,"carbs":27,"fat":9}',
  ingredients = '[{"name":"harina","unit":"g","quantity":200},{"name":"huevo batido","unit":"g","quantity":100},{"name":"leche","unit":"ml","quantity":250},{"name":"mantequilla","unit":"g","quantity":50},{"name":"azúcar","unit":"g","quantity":30},{"name":"polvo de hornear","unit":"g","quantity":10},{"name":"sal","unit":"g","quantity":2},{"name":"vainilla","unit":"ml","quantity":5}]',
  updated_at = now()
where id = 'f3641818-6a93-4474-808a-5453cf4dd4b0';

-- Wrap jamón y queso: macros coherentes con ingredientes
update components set macros = '{"kcal":350,"protein":22,"carbs":27,"fat":17}', updated_at = now()
where id = '514143b0-6de9-481c-a7e5-6ccdd2f5d70c';

-- Sin cambios: Perro caliente con papas, Raviolis con salsa de tomate (ya coherentes).

-- 3) OPCIONAL (aparte, solo con OK explícito): limpiar columnas legacy
-- alter table components drop column if exists is_treat;
-- alter table assembled_meals drop column if exists is_free_meal, drop column if exists free_meal_description, drop column if exists free_meal_estimated_macros;
-- alter table profiles drop column if exists treat_budget_kcal, drop column if exists treat_budget_period;
