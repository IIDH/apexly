-- ==========================================================================
-- Apexly — abrir la app sin descargar todo el historial.
-- Ejecutar en Supabase → SQL Editor después de 0010_exercise_log.sql.
--
-- Al abrir se piden solo las series anotadas de los últimos meses; el resto se
-- pide al ver el progreso por ejercicio o un día más antiguo.
-- No crea tablas ni cambia datos: son dos consultas. Corren con los permisos de
-- quien llama, así que cada cuenta sigue viendo solo lo suyo (RLS).
-- Sin esta migración la app funciona igual, pero descarga todo como antes.
-- ==========================================================================

-- Los ✓ completos (la racha y el nivel los necesitan todos), en una fila por
-- ejercicio con sus fechas en vez de una fila por ✓.
create or replace function public.completion_days(p_since date)
returns table (item_id uuid, days date[])
language sql stable security invoker set search_path = '' as $$
  select c.item_id, array_agg(c.done_on order by c.done_on)
  from public.completions c
  where c.user_id = (select auth.uid()) and c.done_on >= p_since
  group by c.item_id
$$;

-- De lo anterior a p_before, lo justo para avisar récords y proponer "la última
-- vez": la mejor serie de cada ejercicio y todas las de su última sesión.
-- El orden de una marca es el mismo de score() en src/lib/exercises.js.
create or replace function public.set_logs_baseline(p_before date)
returns table (item_id uuid, done_on date, set_no smallint, weight_kg numeric, reps smallint, seconds int, distance_m int)
language sql stable security invoker set search_path = '' as $$
  with old as (
    select l.item_id, l.done_on, l.set_no, l.weight_kg, l.reps, l.seconds, l.distance_m,
      dense_rank() over (partition by e.id order by l.done_on desc) as day_rank,
      row_number() over (partition by e.id order by
        case e.kind when 'tiempo' then coalesce(l.seconds, 0) when 'cardio' then coalesce(l.distance_m, 0) else coalesce(l.weight_kg, 0) end desc,
        case
          when e.kind = 'tiempo' then 0
          when e.kind = 'cardio' and coalesce(l.distance_m, 0) = 0 then coalesce(l.seconds, 0)
          when e.kind = 'cardio' then coalesce(-nullif(l.seconds, 0), -2147483647)
          else coalesce(l.reps, 0)
        end desc,
        l.done_on, l.item_id, l.set_no) as best_rank
    from public.set_logs l
    join public.routine_items i on i.id = l.item_id
    join public.exercises e on e.id = i.exercise_id
    where l.user_id = (select auth.uid()) and l.done_on < p_before
      -- Solo series con datos del tipo actual del ejercicio
      and case e.kind
        when 'tiempo' then l.seconds is not null
        when 'cardio' then num_nonnulls(l.distance_m, l.seconds) > 0
        else num_nonnulls(l.weight_kg, l.reps) > 0
      end
  )
  select o.item_id, o.done_on, o.set_no, o.weight_kg, o.reps, o.seconds, o.distance_m
  from old o
  where o.day_rank = 1 or o.best_rank = 1
$$;

revoke all on function public.completion_days(date) from public, anon;
revoke all on function public.set_logs_baseline(date) from public, anon;
grant execute on function public.completion_days(date) to authenticated;
grant execute on function public.set_logs_baseline(date) to authenticated;
