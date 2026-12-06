-- ==========================================================================
-- Apexly — descanso entre series
-- Ejecutar en Supabase → SQL Editor después de 0005_expeditions.sql.
--
-- rest_sec: segundos de descanso entre series del ejercicio (opcional). En el
-- día, con "⏱ Descanso" activo, el temporizador parte solo al tocar cada serie.
-- Sin esta migración la app funciona igual: el descanso se elige y se guarda
-- en el teléfono.
-- ==========================================================================
alter table public.routine_items add column if not exists rest_sec smallint
  check (rest_sec is null or rest_sec between 10 and 900);
