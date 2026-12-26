import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { friendlyError } from '../lib/format'
import { supabase } from '../lib/supabase'
import { buildSessions } from '../lib/exercises'
import { mergeLogs, saveLog, withLog } from '../lib/setLogs'
import { mergeSets, saveSets } from '../lib/setProgress'
import { buildMarks, doneKey, earliestStart, progressHistory, todayISO } from '../lib/training'
import { useApp } from './AppContext'

const Ctx = createContext(null)

/** Supabase entrega máximo 1000 filas por consulta: pagina hasta traer todo. */
async function fetchAll(build) {
  const size = 1000
  const rows = []
  for (let from = 0; ; from += size) {
    const { data, error } = await build().range(from, from + size - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < size) return rows
  }
}

export function TrainingProvider({ children }) {
  const { user, notify } = useApp()
  const [routines, setRoutines] = useState(null)
  const [goals, setGoals] = useState(null)
  const [extras, setExtras] = useState(null)
  const [plans, setPlans] = useState([])
  const [pauses, setPauses] = useState([])
  const [fixedExtras, setFixedExtras] = useState([])
  const [done, setDone] = useState(() => new Set())
  const [sets, setSets] = useState(() => new Map()) // series sueltas de ejercicios sin terminar
  const [exercises, setExercises] = useState(null) // null = falta 0010_exercise_log.sql: solo checks
  const [logs, setLogs] = useState(() => new Map()) // kilos, reps y tiempo de cada serie
  const [error, setError] = useState(null)
  const [today, setToday] = useState(todayISO)

  // Si la app queda abierta pasada la medianoche, "hoy" se actualiza al volver
  useEffect(() => {
    const tick = () => setToday(todayISO())
    document.addEventListener('visibilitychange', tick)
    const t = setInterval(tick, 60_000)
    return () => {
      document.removeEventListener('visibilitychange', tick)
      clearInterval(t)
    }
  }, [])

  const load = useCallback(async () => {
    if (!user) return
    try {
      const [r, s, i, g, e, x, pl, pa, fx, exs] = await Promise.all([
        fetchAll(() => supabase.from('routines').select('*').order('created_at')),
        fetchAll(() => supabase.from('routine_schedules').select('*').order('valid_from')),
        fetchAll(() => supabase.from('routine_items').select('*').order('position')),
        fetchAll(() => supabase.from('goals').select('*').order('created_at')),
        fetchAll(() => supabase.from('goal_entries').select('*').order('measured_on')),
        // Si aún no se ejecutó 0002_extra_activities.sql, la app sigue funcionando sin extras
        fetchAll(() => supabase.from('extra_activities').select('*').order('done_on')).catch(() => []),
        // Planes y pausas (0004_plans_pauses.sql): opcionales hasta correr la migración
        fetchAll(() => supabase.from('plans').select('*').order('start_on')).catch(() => []),
        fetchAll(() => supabase.from('pauses').select('*').order('start_on')).catch(() => []),
        // Clases fijas (0007_fixed_extras.sql): opcionales hasta correr la migración
        fetchAll(() => supabase.from('fixed_extras').select('*').order('created_at')).catch(() => []),
        // Ejercicios con registro (0010_exercise_log.sql): opcionales hasta correr la migración
        fetchAll(() => supabase.from('exercises').select('*').order('name').order('id')).catch(() => null)
      ])
      const exById = new Map((exs ?? []).map((y) => [y.id, y]))
      const list = r.map((x) => ({
        ...x,
        schedules: s.filter((y) => y.routine_id === x.id),
        items: i.filter((y) => y.routine_id === x.id).map((y) => ({ ...y, exercise: exById.get(y.exercise_id) ?? null })),
        // Cada rutina conoce las pausas para saber qué días no cuentan
        pauses: pa
      }))
      const since = earliestStart(list)
      const c = since
        ? await fetchAll(() => supabase.from('completions').select('item_id, done_on').gte('done_on', since).order('done_on'))
        : []
      // Series sueltas (0009_set_progress.sql): sin la migración quedan solo en el teléfono
      const sp = since
        ? await fetchAll(() => supabase.from('set_progress').select('item_id, done_on, sets_done, sets_total').gte('done_on', since).order('done_on').order('item_id')).catch(() => [])
        : []
      const lg = since && exs
        ? await fetchAll(() => supabase.from('set_logs').select('item_id, done_on, set_no, weight_kg, reps, seconds, distance_m').gte('done_on', since).order('done_on').order('item_id').order('set_no'))
        : []
      const doneSet = new Set(c.map((x) => doneKey(x.item_id, x.done_on)))
      setRoutines(list)
      setGoals(g.map((x) => ({ ...x, entries: e.filter((y) => y.goal_id === x.id) })))
      setExtras(x)
      setPlans(pl)
      setPauses(pa)
      setFixedExtras(fx)
      setDone(doneSet)
      setSets(mergeSets(sp, i, doneSet))
      setExercises(exs)
      setLogs(exs ? mergeLogs(lg, i) : new Map())
      setError(null)
    } catch (err) {
      setError(friendlyError(err))
      setRoutines((v) => v ?? [])
      setGoals((v) => v ?? [])
      setExtras((v) => v ?? [])
    }
  }, [user])

  useEffect(() => { load() }, [load])

  /** Guarda las series hechas de un ejercicio sin terminar (0 = ninguna). */
  const setProgress = useCallback((itemId, iso, n, total) => {
    const key = doneKey(itemId, iso)
    setSets((prev) => {
      const next = new Map(prev)
      n > 0 ? next.set(key, { sets: n, total }) : next.delete(key)
      return next
    })
    saveSets(itemId, iso, n, total)
  }, [])

  /** Anota kilos, reps, tiempo o distancia de una serie (null = borra). */
  const setLog = useCallback((itemId, iso, no, value) => {
    setLogs((prev) => withLog(prev, itemId, iso, no, value))
    saveLog(itemId, iso, no, value)
  }, [])

  /** Marca o desmarca un ejercicio (actualiza en pantalla al instante y revierte si falla). */
  const toggle = useCallback(async (itemId, iso) => {
    const key = doneKey(itemId, iso)
    const wasDone = done.has(key)
    // Al terminarlo, sus series sueltas ya no hacen falta (vuelven si falla)
    const partial = wasDone ? null : sets.get(key)
    if (partial) setProgress(itemId, iso, 0, partial.total)
    setDone((prev) => {
      const next = new Set(prev)
      wasDone ? next.delete(key) : next.add(key)
      return next
    })
    const { error: err } = wasDone
      ? await supabase.from('completions').delete().eq('item_id', itemId).eq('done_on', iso)
      : await supabase.from('completions').upsert({ item_id: itemId, done_on: iso }, { onConflict: 'item_id,done_on', ignoreDuplicates: true })
    if (err) {
      setDone((prev) => {
        const next = new Set(prev)
        wasDone ? next.add(key) : next.delete(key)
        return next
      })
      if (partial) setProgress(itemId, iso, partial.sets, partial.total)
      notify(friendlyError(err), 'error')
      return false
    }
    return true
  }, [done, sets, setProgress, notify])

  const sessions = useMemo(() => buildSessions(routines, logs), [routines, logs])
  const marks = useMemo(() => buildMarks(done, sets), [done, sets])
  const progress = useMemo(() => (routines ? progressHistory(routines, marks, today, extras ?? []) : null), [routines, marks, today, extras])

  const value = useMemo(
    () => ({ routines, goals, extras, plans, pauses, fixedExtras, done, sets, marks, exercises, logs, sessions, error, today, progress, reload: load, toggle, setProgress, setLog }),
    [routines, goals, extras, plans, pauses, fixedExtras, done, sets, marks, exercises, logs, sessions, error, today, progress, load, toggle, setProgress, setLog]
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useTraining = () => useContext(Ctx)
