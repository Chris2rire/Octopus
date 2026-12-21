-- Numéro du plan dans l'ancien logiciel (import) : un plan déjà importé n'est jamais créé deux fois.
alter table preventive_plans add column if not exists external_ref text;
create unique index if not exists preventive_plans_external_ref on preventive_plans (external_ref) where external_ref is not null;
