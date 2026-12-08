-- ==========================================================================
-- Apexly — clases y deportes fijos (box, taller de fútbol, yoga…)
-- Ejecutar en Supabase → SQL Editor después de 0006_item_rest.sql.
--
-- Son actividades extra con días fijos: aparecen en el calendario los días
-- que tocan, con un botón "Fui" que las anota como extra. NO son rutinas: si
-- no vas, no baja tu cumplimiento ni corta tu racha. Si vas, suman como
-- cualquier extra (+5 % al mes, salvan la racha).
-- ==========================================================================
create table if not exists public.fixed_extras (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 40),
  weekdays      smallint[] not null check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  duration_min  int check (duration_min between 1 and 1440),
  start_on      date not null default current_date,
  archived_on   date,          -- deja de aparecer desde este día (el historial queda)
  created_at    timestamptz not null default now(),
  check (archived_on is null or archived_on >= start_on)
);
create index if not exists fixed_extras_user_idx on public.fixed_extras (user_id);

drop trigger if exists fixed_extras_limit on public.fixed_extras;
create trigger fixed_extras_limit before insert on public.fixed_extras
  for each row execute function public.enforce_row_limit('50');

alter table public.fixed_extras enable row level security;
drop policy if exists "fixed_extras_own" on public.fixed_extras;
create policy "fixed_extras_own" on public.fixed_extras for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.fixed_extras from anon;

-- Cada extra anotado desde una clase fija recuerda de cuál vino
alter table public.extra_activities add column if not exists fixed_extra_id uuid references public.fixed_extras on delete set null;

drop policy if exists "extra_activities_own" on public.extra_activities;
create policy "extra_activities_own" on public.extra_activities for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (fixed_extra_id is null or exists (select 1 from public.fixed_extras f where f.id = fixed_extra_id and f.user_id = (select auth.uid())))
  );
