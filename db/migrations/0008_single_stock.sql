-- Suppression de la notion de magasin : un seul stock par site.
-- Les magasins d'un même site sont fusionnés dans un seul : quantités, seuils et quantités à recommander
-- additionnés, emplacement de rangement gardé (celui du magasin conservé en priorité). L'historique des
-- mouvements est conservé et rattaché au stock du site. La table « stores » reste comme support technique.

-- 1. Le magasin conservé pour chaque site : actif d'abord, puis le plus fourni, puis le plus ancien.
create temporary table store_map on commit drop as
select st.id as old_id,
       first_value(st.id) over (
         partition by st.site_id
         order by st.active desc, (select count(*) from part_stock ps where ps.store_id = st.id and ps.quantity > 0) desc, st.created_at, st.code
       ) as main_id
from stores st;

-- 2. Stock fusionné.
create temporary table merged_stock on commit drop as
select ps.part_id, m.main_id as store_id,
       sum(ps.quantity) as quantity,
       (array_agg(ps.bin order by (ps.store_id = m.main_id) desc, ps.bin) filter (where ps.bin is not null and ps.bin <> ''))[1] as bin,
       sum(ps.min_quantity) as min_quantity,
       sum(ps.reorder_quantity) as reorder_quantity
from part_stock ps join store_map m on m.old_id = ps.store_id
group by ps.part_id, m.main_id;

delete from part_stock;
insert into part_stock (part_id, store_id, quantity, bin, min_quantity, reorder_quantity)
select part_id, store_id, quantity, bin, min_quantity, reorder_quantity from merged_stock;

-- 3. Tout ce qui pointait vers un magasin fusionné pointe vers le stock du site.
update stock_movements x set store_id = m.main_id from store_map m where x.store_id = m.old_id and m.old_id <> m.main_id;
update inventories x set status = 'cancelled' from store_map m
  where x.store_id = m.old_id and m.old_id <> m.main_id and x.status = 'counting';
update inventories x set store_id = m.main_id from store_map m where x.store_id = m.old_id and m.old_id <> m.main_id;
update purchase_request_lines x set store_id = m.main_id from store_map m where x.store_id = m.old_id and m.old_id <> m.main_id;
update purchase_order_lines x set store_id = m.main_id from store_map m where x.store_id = m.old_id and m.old_id <> m.main_id;

delete from stores st using store_map m where st.id = m.old_id and m.old_id <> m.main_id;
update stores set active = true, updated_at = now();

-- 4. Chaque site a son stock, et un seul.
insert into stores (site_id, code, name)
select s.id, 'STOCK', 'Stock' from sites s where not exists (select 1 from stores st where st.site_id = s.id);
create unique index stores_one_per_site on stores (site_id);
