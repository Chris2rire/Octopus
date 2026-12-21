-- Préventif : date d'ancrage (les échéances en mois et en années restent calées dessus, sans dériver),
-- consignes du plan, dernière réalisation.
alter table preventive_plans add column if not exists anchor_on date;
alter table preventive_plans add column if not exists instructions text;
alter table preventive_plans add column if not exists last_done_at timestamptz;

-- Le responsable peut aussi gérer les compteurs et saisir les relevés.
update roles set permissions = permissions || '{"meters":["read","create","update"]}'::jsonb
where name = 'responsable' and not (permissions ? 'meters');
