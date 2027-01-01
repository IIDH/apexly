# Apexly

Rutinas de entrenamiento en un calendario: checklist diario, historial, progreso por ejercicio, rachas y niveles.

**Stack:** React + Vite (PWA) · funciones Node en `/api` (Vercel) · Supabase (Auth + Postgres con RLS).

## Cómo funciona

- **Rutinas:** se asignan a días de la semana y se repiten todas las semanas. Si cambias los días, rigen desde hoy y el historial no se toca.
- **Calendario:** marca el día actual. Al tocar un día ves su checklist: hoy y los últimos 3 días se pueden marcar, los anteriores son historial de solo lectura y los futuros muestran lo programado.
- **Éxito:** al completar todo lo del día aparece "¡Éxito, lo lograste!".
- **Racha (semanas):** se enciende con tu primer día entrenado. Una semana suma si haces al menos el 50 % de cada uno de sus días de rutina (un día bajo eso con actividad extra cuenta como salvado). Semanas sin rutina o en pausa no suman ni cortan. Se corta si un día de rutina queda bajo el 50 % pasado el plazo de 3 días; el panel del día avisa cuánto falta y hasta cuándo. También se muestran los días entrenados (en la racha, este mes, este año y en total).
- **Niveles (meses):** un mes sube un nivel si completas al menos el 80 % de lo programado; cada actividad extra suma +5 % (tope +10 % al mes). Un mes bajo el 80 % vuelve el nivel a cero; un mes sin nada programado no suma ni corta.
- **Series sueltas:** un ejercicio a medias suma en proporción (2 de 3 series = 0,67) al día y al mes. Se guardan en `set_progress` (`0009_set_progress.sql`).
- **Kilos, repeticiones y tiempo:** cada ejercicio puede anotar peso × reps, peso corporal (con lastre), tiempo o distancia. Al tocar una serie queda lo de la última vez, ajustable con − y +. El mismo ejercicio en dos rutinas comparte historial (`0010_exercise_log.sql`). En Progreso, cada ejercicio tiene su gráfico, su mejor marca y sus récords 🏆 (más peso o, a igual peso, más repeticiones).
- **Kilos base:** cada ejercicio de la rutina puede tener los kilos con que parte la sesión; lo que se cambia al entrenar queda solo en ese día (`0012_base_weight.sql`).
- **Historial de entrenamientos:** en Progreso, qué se hizo cada día con sus kilos, repeticiones y récords.
- **Carga liviana:** al abrir se descargan solo las series de los últimos 3 meses; las anteriores se piden en Progreso o al ver un día antiguo (`0011_light_history.sql`; sin ella se descarga todo).

## Puesta en marcha

1. Crea un proyecto **nuevo** en Supabase y ejecuta `supabase/migrations/0001_init.sql` en el SQL Editor.
2. Completa `.env.local` con la URL y la clave publishable (plantilla en `.env.example`).
3. `npm install` y luego `npm run dev`.
4. En Vercel: crea el proyecto, agrega las variables de `.env.example` (la `SUPABASE_SERVICE_ROLE_KEY` solo en Vercel) y despliega.
5. En Supabase → Authentication → URL Configuration, pon la URL de Vercel como Site URL.

Íconos de la PWA: `npx --yes -p sharp node scripts/gen-icons.mjs` (a partir de `public/favicon.svg`).
