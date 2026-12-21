-- Modèles Crystal Reports (.rpt) conservés dans Octopus, avec leurs versions.
-- Octopus ne les exécute pas : ils servent de référence, et l'édition liée affiche le nom du modèle à modifier.
create table report_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 120),
  description text,
  edition text unique,                         -- édition d'Octopus correspondante (ex. 'fiche-bt'), une seule par modèle
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table report_template_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references report_templates(id) on delete cascade,
  version integer not null check (version > 0),
  file_name text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 20971520),   -- 20 Mo
  content bytea not null,
  comment text,
  uploaded_by uuid references users(id) on delete set null,
  uploaded_at timestamptz not null default now(),
  unique (template_id, version)
);
create index on report_template_versions (template_id, version desc);
