-- ==========================================================================
-- Apexly — kilos, repeticiones y tiempo por serie.
-- Ejecutar en Supabase → SQL Editor después de 0009_set_progress.sql.
--
--   exercises      lista de ejercicios del usuario. El mismo ejercicio en dos
--                  rutinas comparte historial. kind dice qué se anota:
--                  peso (kg × reps) · corporal (reps, lastre opcional) ·
--                  tiempo (segundos) · cardio (distancia y tiempo)
--   routine_items  apunta a su ejercicio (null = solo ✓) y guarda el objetivo
--   set_logs       lo que se hizo en cada serie
--
-- Sin esta migración la app funciona igual que antes, solo con checks.
-- ==========================================================================
create table if not exists public.exercises (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  kind        text not null check (kind in ('peso', 'corporal', 'tiempo', 'cardio')),
  per_hand    boolean not null default false,  -- los kilos son por mano (mancuernas)
  created_at  timestamptz not null default now()
);
create unique index if not exists exercises_user_name_idx on public.exercises (user_id, lower(btrim(name)));

drop trigger if exists exercises_limit on public.exercises;
create trigger exercises_limit before insert on public.exercises
  for each row execute function public.enforce_row_limit('500');

alter table public.exercises enable row level security;
drop policy if exists "exercises_own" on public.exercises;
create policy "exercises_own" on public.exercises for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.exercises from anon;

-- ---------------------------------------------------------------- ejercicio y objetivo de cada ítem
alter table public.routine_items add column if not exists exercise_id uuid references public.exercises on delete set null;
-- Objetivo por serie: repeticiones, o segundos si es por tiempo
alter table public.routine_items add column if not exists goal_min smallint check (goal_min between 1 and 3600);
alter table public.routine_items add column if not exists goal_max smallint check (goal_max between 1 and 3600);
create index if not exists routine_items_exercise_idx on public.routine_items (exercise_id);

-- Un ítem solo puede apuntar a un ejercicio del mismo usuario
drop policy if exists "items_own" on public.routine_items;
create policy "items_own" on public.routine_items for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.routines r where r.id = routine_id and r.user_id = (select auth.uid()))
    and (exercise_id is null or exists (select 1 from public.exercises e where e.id = exercise_id and e.user_id = (select auth.uid()))));

-- ---------------------------------------------------------------- registro por serie
create table if not exists public.set_logs (
  item_id     uuid not null references public.routine_items on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  done_on     date not null,
  set_no      smallint not null check (set_no between 1 and 20),
  weight_kg   numeric(6,2) check (weight_kg between 0 and 2000),
  reps        smallint check (reps between 0 and 1000),
  seconds     int check (seconds between 0 and 86400),
  distance_m  int check (distance_m between 0 and 1000000),
  created_at  timestamptz not null default now(),
  primary key (item_id, done_on, set_no),
  check (num_nonnulls(weight_kg, reps, seconds, distance_m) > 0)
);
create index if not exists set_logs_user_date_idx on public.set_logs (user_id, done_on);

-- Mismo plazo que los checks: hoy y los últimos 3 días
drop trigger if exists set_logs_guard_date on public.set_logs;
create trigger set_logs_guard_date
  before insert or update or delete on public.set_logs
  for each row execute function public.guard_completion_date();

alter table public.set_logs enable row level security;
drop policy if exists "set_logs_own" on public.set_logs;
create policy "set_logs_own" on public.set_logs for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.routine_items i where i.id = item_id and i.user_id = (select auth.uid())));
revoke all on public.set_logs from anon;
