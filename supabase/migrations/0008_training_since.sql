-- ==========================================================================
-- Apexly — "Entreno desde": año en que el usuario empezó a entrenar.
-- Ejecutar en Supabase → SQL Editor después de 0007_fixed_extras.sql.
--
-- Solo se muestra (perfil y póster para compartir); no regala niveles ni cumbres.
-- ==========================================================================
alter table public.profiles add column if not exists training_since smallint
  check (training_since between 1950 and 2100);
