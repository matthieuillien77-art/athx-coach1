-- À coller dans Supabase → SQL Editor → Run.
-- Une seule table, une seule ligne ("main") qui contient toutes tes données en JSON.
-- L'app y accède uniquement côté serveur avec la clé service_role : RLS activé, aucune politique publique.

create table if not exists public.athx_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.athx_state enable row level security;
