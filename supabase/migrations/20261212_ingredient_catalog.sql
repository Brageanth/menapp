-- Catálogo de ingredientes: tabla, ids en despensa/lista, y receta con ingredientId en TODOS los platos activos.
-- Idempotente solo en parte (crea tablas): correr UNA vez, en una transacción.
begin;

create table if not exists ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null check (category in ('verduras','proteinas','despensa','otros')),
  purchase_unit text not null check (purchase_unit in ('g','ml','unidad')),
  grams_per_unit numeric,
  status text not null default 'approved' check (status in ('approved','pending')),
  merged_into uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table ingredients enable row level security;
create policy "household access" on ingredients for all using (auth.uid() is not null) with check (auth.uid() is not null);

alter table inventory_items add column if not exists ingredient_id uuid;
alter table shopping_list_items add column if not exists ingredient_id uuid;

-- ── Catálogo (70 ingredientes) ──────────────────────────────────────────────
create temp table seed_ing (name text, category text, unit text, gpu numeric) on commit drop;
insert into seed_ing values
 ('arroz','despensa','g',null),('camarón','proteinas','g',null),('pechuga de pollo','proteinas','g',null),
 ('zanahoria','verduras','g',null),('zanahoria baby','verduras','g',null),('arvejas','verduras','g',null),
 ('cebolla','verduras','g',null),('cebolla larga','verduras','g',null),('zucchini','verduras','g',null),
 ('ajo','verduras','g',null),('tomate','verduras','g',null),('lechuga','verduras','g',null),
 ('espinaca','verduras','g',null),('brócoli','verduras','g',null),('cilantro','verduras','g',null),('perejil','verduras','g',null),
 ('papa','verduras','g',null),('papa criolla','verduras','g',null),
 ('banano','verduras','unidad',120),('arándanos','verduras','g',null),('fresas','verduras','g',null),
 ('guanábana','verduras','g',null),('mandarina','verduras','g',null),('mango','verduras','g',null),
 ('mora','verduras','g',null),('piña','verduras','g',null),
 ('aceite','despensa','ml',null),('aceite de oliva','despensa','ml',null),('salsa de soja','despensa','ml',null),
 ('sal','despensa','g',null),('pimienta negra','despensa','g',null),('azúcar','despensa','g',null),
 ('harina','despensa','g',null),('polvo de hornear','despensa','g',null),('vainilla','despensa','ml',null),
 ('panela','despensa','g',null),('pasta','despensa','g',null),('salsa de tomate','despensa','g',null),
 ('cereal','despensa','g',null),('proteína en polvo','despensa','g',null),
 ('cacao en polvo','despensa','g',null),('chocolate en polvo','despensa','g',null),('Milo','despensa','g',null),
 ('panko','despensa','g',null),('pan rallado','despensa','g',null),
 ('pan de hot dog','despensa','unidad',null),('pan de sándwich','despensa','unidad',null),
 ('pan integral','despensa','g',null),('tortilla de trigo','despensa','unidad',null),('raviolis','despensa','g',null),
 ('huevo','proteinas','unidad',50),('atún en lata','proteinas','g',null),('jamón','proteinas','g',null),
 ('tocineta','proteinas','g',null),('salchicha','proteinas','g',50),('chorizo santarosano','proteinas','g',null),
 ('lomo de cerdo','proteinas','g',null),('salmón','proteinas','g',null),('tilapia','proteinas','g',null),
 ('queso doble crema','proteinas','g',null),('queso pecorino','proteinas','g',null),('queso fresco','proteinas','g',null),
 ('arepas de queso','proteinas','g',null),
 ('yogurt griego','proteinas','g',null),('yogurt natural desnatado','proteinas','g',null),
 ('leche','otros','ml',null),('crema de leche','otros','ml',null),('mantequilla','otros','g',null),
 ('café','otros','g',null),('té','otros','g',null);

insert into ingredients (name, category, purchase_unit, grams_per_unit, status)
select name, category, unit, gpu, 'approved' from seed_ing;

-- ── Líneas de receta (ingrediente, cantidad por porción típica, unidad, preparación) ──
create temp table seed_line (component text, ing text, qty numeric, unit text, prep text) on commit drop;
insert into seed_line values
 -- preparados (los "queso" genéricos → doble crema; "huevo batido" en g → unidades de ~50 g)
 ('Arroz oriental con proteína y vegetales','arroz',70,'g',null),
 ('Arroz oriental con proteína y vegetales','camarón',80,'g',null),
 ('Arroz oriental con proteína y vegetales','zanahoria',40,'g',null),
 ('Arroz oriental con proteína y vegetales','arvejas',30,'g',null),
 ('Arroz oriental con proteína y vegetales','cebolla',20,'g',null),
 ('Arroz oriental con proteína y vegetales','aceite',8,'ml',null),
 ('Arroz oriental con proteína y vegetales','salsa de soja',10,'ml',null),
 ('Arroz oriental con proteína y vegetales','ajo',5,'g',null),
 ('Bolas de pollo rellenas de queso','pechuga de pollo',100,'g','desmenuzada'),
 ('Bolas de pollo rellenas de queso','queso doble crema',20,'g',null),
 ('Bolas de pollo rellenas de queso','panko',15,'g',null),
 ('Bolas de pollo rellenas de queso','huevo',0.24,'unidad','batido'),
 ('Bolas de pollo rellenas de queso','sal',1,'g',null),
 ('Bolas de pollo rellenas de queso','pimienta negra',0.5,'g',null),
 ('Cheesecake de arándanos','yogurt griego',100,'g',null),
 ('Cheesecake de arándanos','huevo',1,'unidad',null),
 ('Cheesecake de arándanos','banano',40,'g',null),
 ('Cheesecake de arándanos','arándanos',35,'g',null),
 ('Chocolate caliente','leche',230,'ml',null),
 ('Chocolate caliente','chocolate en polvo',17,'g',null),
 ('Chocolate caliente','azúcar',6,'g',null),
 ('Crepe','harina',100,'g',null),
 ('Crepe','huevo',1,'unidad','batido'),
 ('Crepe','leche',250,'ml',null),
 ('Crepe','mantequilla',15,'g',null),
 ('Crepe','sal',1,'g',null),
 ('Croquetas de atún en freidora de aire','atún en lata',200,'g',null),
 ('Croquetas de atún en freidora de aire','huevo',1,'unidad','batido'),
 ('Croquetas de atún en freidora de aire','pan rallado',50,'g',null),
 ('Croquetas de atún en freidora de aire','cebolla',30,'g',null),
 ('Croquetas de atún en freidora de aire','perejil',10,'g',null),
 ('Croquetas de atún en freidora de aire','sal',5,'g',null),
 ('Croquetas de atún en freidora de aire','aceite',10,'ml',null),
 ('Huevo tomate y cebolla','huevo',2,'unidad',null),
 ('Huevo tomate y cebolla','tomate',150,'g',null),
 ('Huevo tomate y cebolla','cebolla',80,'g',null),
 ('Huevo tomate y cebolla','aceite de oliva',10,'ml',null),
 ('Pancakes','harina',200,'g',null),
 ('Pancakes','huevo',2,'unidad','batido'),
 ('Pancakes','leche',250,'ml',null),
 ('Pancakes','azúcar',30,'g',null),
 ('Pancakes','polvo de hornear',5,'g',null),
 ('Pancakes','sal',1,'g',null),
 ('Pancakes','mantequilla',30,'g',null),
 ('Papás fritas','papa',500,'g',null),
 ('Papás fritas','aceite',15,'ml',null),
 ('Papás fritas','sal',3,'g',null),
 ('Pasta carbonara','pasta',300,'g',null),
 ('Pasta carbonara','huevo',3,'unidad','batido'),
 ('Pasta carbonara','queso pecorino',100,'g',null),
 ('Pasta carbonara','tocineta',150,'g',null),
 ('Pasta carbonara','pimienta negra',2,'g',null),
 ('Pasta carbonara','sal',10,'g',null),
 ('Perro caliente con papas','pan de hot dog',1,'unidad',null),
 ('Perro caliente con papas','salchicha',1,'unidad',null),
 ('Perro caliente con papas','papa',150,'g','en air fryer'),
 ('Perro caliente con papas','cebolla',30,'g','picada'),
 ('Pollo en salsa de queso doble crema','pechuga de pollo',150,'g','en cubos'),
 ('Pollo en salsa de queso doble crema','queso doble crema',40,'g',null),
 ('Pollo en salsa de queso doble crema','crema de leche',20,'ml',null),
 ('Pollo en salsa de queso doble crema','sal',1,'g',null),
 ('Pollo en salsa de queso doble crema','pimienta negra',0.5,'g',null),
 ('Raviolis con salsa de tomate','raviolis',230,'g',null),
 ('Raviolis con salsa de tomate','salsa de tomate',70,'g',null),
 ('Sándwich jamón y queso','pan de sándwich',2,'unidad',null),
 ('Sándwich jamón y queso','jamón',60,'g',null),
 ('Sándwich jamón y queso','queso doble crema',40,'g',null),
 ('Waffles','harina',200,'g',null),
 ('Waffles','huevo',2,'unidad','batido'),
 ('Waffles','leche',250,'ml',null),
 ('Waffles','mantequilla',50,'g',null),
 ('Waffles','azúcar',30,'g',null),
 ('Waffles','polvo de hornear',10,'g',null),
 ('Waffles','sal',2,'g',null),
 ('Waffles','vainilla',5,'ml',null),
 ('Wrap jamón y queso','tortilla de trigo',1,'unidad',null),
 ('Wrap jamón y queso','jamón',50,'g',null),
 ('Wrap jamón y queso','queso doble crema',40,'g',null),
 -- simples: ahora también llevan ingredientes (lo que se compra, no el nombre del plato)
 ('Aguapanela','panela',30,'g',null),
 ('Arepa de queso (arepas de maíz rellenas)','arepas de queso',150,'g',null),
 ('Arroz blanco','arroz',60,'g',null),
 ('Banano','banano',1,'unidad',null),
 ('Brócoli al vapor','brócoli',150,'g',null),
 ('Cafe','café',8,'g',null),
 ('Latte','café',8,'g',null),
 ('Latte','leche',150,'ml',null),
 ('Cereal con leche y yogurt griego','cereal',40,'g',null),
 ('Cereal con leche y yogurt griego','leche',120,'ml',null),
 ('Cereal con leche y yogurt griego','yogurt griego',100,'g',null),
 ('Chorizo santarosano','chorizo santarosano',50,'g',null),
 ('Ensalada de lechuga y tomate','lechuga',80,'g',null),
 ('Ensalada de lechuga y tomate','tomate',70,'g',null),
 ('Ensalada de tomate, cebolla y cilantro','tomate',70,'g',null),
 ('Ensalada de tomate, cebolla y cilantro','cebolla',20,'g',null),
 ('Ensalada de tomate, cebolla y cilantro','cilantro',10,'g',null),
 ('Espinaca cocida','espinaca',150,'g',null),
 ('Filete de tilapia a la plancha','tilapia',150,'g',null),
 ('Guanabana fresca en trozos','guanábana',150,'g',null),
 ('Huevo frito','huevo',2,'unidad',null),
 ('Huevo frito','aceite',5,'ml',null),
 ('Lomo de cerdo a la plancha','lomo de cerdo',150,'g',null),
 ('Mandarina fresca pelada','mandarina',120,'g',null),
 ('Mango fresco','mango',150,'g',null),
 ('Milo','Milo',25,'g',null),
 ('Mora fresca','mora',150,'g',null),
 ('Papas criollas','papa criolla',150,'g',null),
 ('Pechuga de pollo a la plancha','pechuga de pollo',150,'g',null),
 ('Piña','piña',150,'g',null),
 ('Queso fresco','queso fresco',60,'g',null),
 ('Salchicha','salchicha',100,'g',null),
 ('Salmón a la plancha','salmón',150,'g',null),
 ('Salteado de zucchini y zanahoria con cebolla larga','zucchini',60,'g',null),
 ('Salteado de zucchini y zanahoria con cebolla larga','zanahoria',40,'g',null),
 ('Salteado de zucchini y zanahoria con cebolla larga','cebolla larga',30,'g',null),
 ('Salteado de zucchini y zanahoria con cebolla larga','aceite',5,'ml',null),
 ('Té','té',2,'g',null),
 ('Té chai','té',2,'g','chai'),
 ('Tomate guisado','tomate',100,'g',null),
 ('Tomate guisado','cebolla',20,'g',null),
 ('Tomate guisado','aceite',5,'ml',null),
 ('Tostada de pan integral','pan integral',50,'g',null),
 ('Yogurt griego con cacao y arándanos','yogurt griego',100,'g',null),
 ('Yogurt griego con cacao y arándanos','cacao en polvo',8,'g',null),
 ('Yogurt griego con cacao y arándanos','arándanos',30,'g',null),
 ('Yogurt griego con proteína en polvo y fresas','yogurt griego',150,'g',null),
 ('Yogurt griego con proteína en polvo y fresas','proteína en polvo',25,'g',null),
 ('Yogurt griego con proteína en polvo y fresas','fresas',80,'g',null),
 ('Yogurt natural desnatado','yogurt natural desnatado',150,'g',null),
 ('Zanahoria baby','zanahoria baby',100,'g',null);

-- Seguridad: cada componente activo debe quedar con líneas y cada nombre de ingrediente debe existir.
do $$
declare missing int;
begin
  select count(*) into missing from seed_line l left join seed_ing i on i.name = l.ing where i.name is null;
  if missing > 0 then raise exception 'ingredientes de receta sin catálogo: %', missing; end if;
  select count(*) into missing from components c where c.status='active' and not exists (select 1 from seed_line l where l.component = c.name);
  if missing > 0 then raise exception 'componentes activos sin líneas: %', missing; end if;
  select count(*) into missing from seed_line l where not exists (select 1 from components c where c.status='active' and c.name = l.component);
  if missing > 0 then raise exception 'líneas con componente inexistente: %', missing; end if;
end $$;

update components c set
  ingredients = sub.lines,
  updated_at = now()
from (
  select l.component,
         jsonb_agg(
           jsonb_strip_nulls(jsonb_build_object('ingredientId', i.id, 'quantity', l.qty, 'unit', l.unit, 'prep', l.prep))
           order by l.ctid
         ) as lines
  from seed_line l join ingredients i on i.name = l.ing
  group by l.component
) sub
where c.status = 'active' and c.name = sub.component;

-- Despensa: solo los productos que son claramente el mismo ingrediente; el resto queda sin id (se asigna a mano).
update inventory_items set ingredient_id = (select id from ingredients where name = 'atún en lata'), updated_at = now()
  where lower(name) like 'atún%';
update inventory_items set ingredient_id = (select id from ingredients where name = 'cereal'), updated_at = now()
  where lower(trim(name)) = 'cereal';
update inventory_items set ingredient_id = (select id from ingredients where name = 'crema de leche'), updated_at = now()
  where lower(trim(name)) = 'crema leche';
update inventory_items set ingredient_id = (select id from ingredients where name = 'salsa de tomate'), updated_at = now()
  where lower(trim(name)) = 'salsa de tomate';

-- La receta archivada "encurtida" sale de las dos cenas; el stock ya no depende de ella.
update assembled_meals set
  entries = (select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(entries) e
             where e->>'componentId' <> '66f1bd1b-2b5f-4117-b275-d2cff2735977'),
  updated_at = now()
where id in ('2026-12-07-C','2026-12-13-C');

-- La lista de compras es derivada: las filas viejas (sin ingredient_id) las reemplaza la app al reconciliar.
commit;
