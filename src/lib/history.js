// Qué parte del historial se descarga. Al abrir: todos los ✓ (los usan la racha
// y el nivel) y las series anotadas de los últimos meses. Las más antiguas se
// piden solo cuando hacen falta. Necesita 0011_light_history.sql; sin ella se
// descarga todo, como antes.
import { supabase } from './supabase'
import { doneKey, monthStart, shiftMonth } from './training'

/** Meses de series que se cargan al abrir: el actual y los dos anteriores. */
const RECENT_MONTHS = 3
const LOG_COLUMNS = 'item_id, done_on, set_no, weight_kg, reps, seconds, distance_m'

/** Supabase entrega máximo 1000 filas por consulta: pagina hasta traer todo. */
export async function fetchAll(build) {
  const size = 1000
  const rows = []
  for (let from = 0; ; from += size) {
    const { data, error } = await build().range(from, from + size - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < size) return rows
  }
}

/** Primer día de las series que se cargan al abrir. */
export function recentStart(today) {
  const { year, month } = shiftMonth({ year: +today.slice(0, 4), month: +today.slice(5, 7) }, 1 - RECENT_MONTHS)
  return monthStart(year, month)
}

/** Set de `${item_id}|${fecha}` con todos los ✓ desde `since`. */
export async function fetchDone(since) {
  try {
    const rows = await fetchAll(() => supabase.rpc('completion_days', { p_since: since }).order('item_id'))
    return new Set(rows.flatMap((r) => r.days.map((d) => doneKey(r.item_id, d))))
  } catch {
    const rows = await fetchAll(() => supabase.from('completions').select('item_id, done_on').gte('done_on', since).order('done_on').order('item_id'))
    return new Set(rows.map((r) => doneKey(r.item_id, r.done_on)))
  }
}

const logsQuery = () => supabase.from('set_logs').select(LOG_COLUMNS).order('done_on').order('item_id').order('set_no')
export const fetchRecentLogs = (from) => fetchAll(() => logsQuery().gte('done_on', from))
export const fetchOlderLogs = (from) => fetchAll(() => logsQuery().lt('done_on', from))

/**
 * Lo mínimo anterior a `from`: mejor serie y última sesión de cada ejercicio.
 * Si falta la migración trae todo. `full` dice si quedó el historial completo.
 */
export async function fetchBaseline(from) {
  try {
    const rows = await fetchAll(() => supabase.rpc('set_logs_baseline', { p_before: from }).order('done_on').order('item_id').order('set_no'))
    return { rows, full: false }
  } catch {
    return { rows: await fetchOlderLogs(from), full: true }
  }
}
