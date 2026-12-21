-- Moteur de tâches : planification et état de chaque tâche du catalogue (lib/jobs/catalog.ts).
-- Les exécutions sont tracées dans job_runs (table existante).
create table scheduled_jobs (
  key text primary key,
  enabled boolean not null default true,
  schedule jsonb not null,
  next_run_at timestamptz,
  running_since timestamptz,                  -- exécution en cours (verrou) ; libérée après 2 h si le serveur s'est arrêté
  last_run_at timestamptz,
  last_ok boolean,
  last_summary text,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index on scheduled_jobs (next_run_at) where enabled;
