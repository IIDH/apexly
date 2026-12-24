-- ==========================================================================
-- Apexly — series sueltas: avance de un ejercicio que quedó a medias.
-- Ejecutar en Supabase → SQL Editor después de 0008_training_since.sql.
--
-- 2 de 3 series suman 0,67 de ejercicio al día y al mes. Va en su propia tabla:
-- `completions` sigue siendo "ejercicio terminado". sets_total guarda cuántas
-- series tenía ese día, para que editar la rutina no cambie el historial.
-- Sin esta migración la app funciona igual, pero el avance queda solo en el
-- teléfono y se pierde pasado el plazo de 3 días.
-- ==========================================================================
create table if not exists public.set_progress (
  item_id     uuid not null references public.routine_items on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  done_on     date not null,
  sets_done   smallint not null check (sets_done >= 1),
  sets_total  smallint not null check (sets_total between 1 and 20),
  created_at  timestamptz not null default now(),
  primary key (item_id, done_on),
  check (sets_done < sets_total)
);
create index if not exists set_progress_user_date_idx on public.set_progress (user_id, done_on);

-- Mismo plazo que los checks: hoy y los últimos 3 días
drop trigger if exists set_progress_guard_date on public.set_progress;
create trigger set_progress_guard_date
  before insert or update or delete on public.set_progress
  for each row execute function public.guard_completion_date();

alter table public.set_progress enable row level security;
drop policy if exists "set_progress_own" on public.set_progress;
create policy "set_progress_own" on public.set_progress for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.routine_items i where i.id = item_id and i.user_id = (select auth.uid())));
revoke all on public.set_progress from anon;
