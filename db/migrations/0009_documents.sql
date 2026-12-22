-- Documents associés aux équipements, aux plans préventifs et aux bons de travail.
-- Le contenu est stocké dans la base (comme les modèles Crystal) : il est sauvegardé avec elle.
-- Un même document peut être lié à plusieurs fiches (ex. document d'un plan repris sur chaque BT généré) sans être copié.

do $$ begin
  if exists (select 1 from attachments) then
    raise exception 'La table attachments contient des données : migration à adapter.';
  end if;
end $$;
drop table attachments;   -- prévue à l'origine pour un stockage sur disque, jamais utilisée

create table documents (
  id uuid primary key default gen_random_uuid(),
  file_name text not null check (length(file_name) between 1 and 255),
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 20971520),   -- 20 Mo
  sha256 text not null,
  content bytea not null,
  uploaded_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table attachments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  entity_type text not null check (entity_type in ('equipment', 'preventive_plan', 'work_order')),
  entity_id uuid not null,
  title text check (length(title) <= 200),
  -- Sur un BT : document repris du plan préventif à la création du bon.
  origin_type text check (origin_type in ('preventive_plan')),
  origin_id uuid,
  attached_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (entity_type, entity_id, document_id)
);
create index on attachments (entity_type, entity_id);
create index on attachments (document_id);

-- Un document qui n'est plus lié à aucune fiche est effacé.
create function documents_purge_orphan() returns trigger language plpgsql as $$
begin
  delete from documents d where d.id = old.document_id
    and not exists (select 1 from attachments a where a.document_id = old.document_id);
  return null;
end $$;
create trigger attachments_purge_orphan after delete on attachments
  for each row execute function documents_purge_orphan();

-- Une fiche supprimée emporte ses liens de documents.
create function attachments_drop_for_entity() returns trigger language plpgsql as $$
begin
  delete from attachments where entity_type = tg_argv[0] and entity_id = old.id;
  return null;
end $$;
create trigger equipment_drop_attachments after delete on equipment
  for each row execute function attachments_drop_for_entity('equipment');
create trigger preventive_plans_drop_attachments after delete on preventive_plans
  for each row execute function attachments_drop_for_entity('preventive_plan');
create trigger work_orders_drop_attachments after delete on work_orders
  for each row execute function attachments_drop_for_entity('work_order');
