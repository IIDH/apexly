// Kilos, repeticiones y tiempo de cada serie. Igual que las series sueltas (ver
// setProgress.js): primero en el teléfono, y se borra de ahí cuando Supabase
// confirma. Sin señal no se pierde nada y se reintenta al volver a cargar.
import { isEmptySet } from './exercises'
import { supabase } from './supabase'
import { canEditDate, doneKey } from './training'

const PREFIX = 'apexly:log:'
const queue = new Map() // clave → última escritura en curso

const toRow = (v) => ({ weight_kg: v.kg ?? null, reps: v.reps ?? null, seconds: v.sec ?? null, distance_m: v.km == null ? null : Math.round(v.km * 1000) })
const fromRow = (r) => ({
  kg: r.weight_kg == null ? null : Number(r.weight_kg),
  reps: r.reps ?? null,
  sec: r.seconds ?? null,
  km: r.distance_m == null ? null : r.distance_m / 1000
})

/** Filas de Supabase → Map `${item_id}|${fecha}` → Map serie → valores. */
function rowsToLogs(rows) {
  const out = new Map()
  for (const r of rows) {
    const key = doneKey(r.item_id, r.done_on)
    if (!out.has(key)) out.set(key, new Map())
    out.get(key).set(r.set_no, fromRow(r))
  }
  return out
}

/** Guarda una serie (vacía o null = borra lo anotado). */
export function saveLog(itemId, iso, no, value) {
  const key = `${doneKey(itemId, iso)}|${no}`
  const text = JSON.stringify(isEmptySet(value) ? null : value)
  try { localStorage.setItem(PREFIX + key, text) } catch { /* sin almacenamiento */ }
  const job = (queue.get(key) ?? Promise.resolve()).then(async () => {
    const { error } = isEmptySet(value)
      ? await supabase.from('set_logs').delete().eq('item_id', itemId).eq('done_on', iso).eq('set_no', no)
      : await supabase.from('set_logs').upsert({ item_id: itemId, done_on: iso, set_no: no, ...toRow(value) }, { onConflict: 'item_id,done_on,set_no' })
    if (error) return
    try { if (localStorage.getItem(PREFIX + key) === text) localStorage.removeItem(PREFIX + key) } catch { /* sin almacenamiento */ }
  }).catch(() => { /* queda en el teléfono para reintentar */ })
  queue.set(key, job)
  return job
}

/** Copia de `logs` con una serie cambiada. */
export function withLog(logs, itemId, iso, no, value) {
  const key = doneKey(itemId, iso)
  const next = new Map(logs)
  const day = new Map(next.get(key))
  isEmptySet(value) ? day.delete(no) : day.set(no, value)
  day.size ? next.set(key, day) : next.delete(key)
  return next
}

/** Agrega las series antiguas completas; ya no se editan, así que mandan sobre lo parcial. */
export function addOlderLogs(logs, rows) {
  const next = new Map(logs)
  for (const [key, day] of rowsToLogs(rows)) next.set(key, day)
  return next
}

/** Une lo de Supabase con lo pendiente del teléfono: Map `${item_id}|${fecha}` → Map serie → valores. */
export function mergeLogs(rows, items) {
  let out = rowsToLogs(rows)
  const own = new Set(items.map((i) => i.id))
  let keys = []
  try { keys = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)) } catch { /* sin almacenamiento */ }
  for (const k of keys) {
    const [itemId, iso, no] = k.slice(PREFIX.length).split('|')
    if (!own.has(itemId)) continue // de otra cuenta en el mismo teléfono
    try {
      if (!canEditDate(iso)) {
        localStorage.removeItem(k)
        continue
      }
      const value = JSON.parse(localStorage.getItem(k))
      out = withLog(out, itemId, iso, Number(no), value)
      saveLog(itemId, iso, Number(no), value)
    } catch { /* dato dañado: se ignora */ }
  }
  return out
}
