// Series sueltas de ejercicios sin terminar. Cada toque se guarda primero en el
// teléfono y se borra de ahí cuando Supabase confirma: si no hay señal, el
// avance no se pierde y se reintenta al volver a cargar.
import { supabase } from './supabase'
import { canEditDate, doneKey } from './training'

const PREFIX = 'apexly:sets:'
const queue = new Map() // clave → última escritura en curso (los toques rápidos van en orden)

function remember(key, n) {
  try { localStorage.setItem(PREFIX + key, String(n)) } catch { /* sin almacenamiento */ }
}
function forget(key, n) {
  try {
    if (n === undefined || localStorage.getItem(PREFIX + key) === String(n)) localStorage.removeItem(PREFIX + key)
  } catch { /* sin almacenamiento */ }
}

/** Guarda cuántas series van (0 = borra el avance). */
export function saveSets(itemId, iso, sets, total) {
  const key = doneKey(itemId, iso)
  remember(key, sets)
  const job = (queue.get(key) ?? Promise.resolve()).then(async () => {
    const { error } = sets > 0
      ? await supabase.from('set_progress').upsert({ item_id: itemId, done_on: iso, sets_done: sets, sets_total: total }, { onConflict: 'item_id,done_on' })
      : await supabase.from('set_progress').delete().eq('item_id', itemId).eq('done_on', iso)
    if (!error) forget(key, sets)
  }).catch(() => { /* queda en el teléfono para reintentar */ })
  queue.set(key, job)
  return job
}

/**
 * Une lo guardado en Supabase con lo pendiente de este teléfono (que es más
 * nuevo) y reintenta subirlo. Devuelve Map `${item_id}|${fecha}` → { sets, total }.
 */
export function mergeSets(rows, items, doneSet) {
  const out = new Map(rows.map((r) => [doneKey(r.item_id, r.done_on), { sets: r.sets_done, total: r.sets_total }]))
  let keys = []
  try { keys = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)) } catch { /* sin almacenamiento */ }
  const byId = new Map(items.map((i) => [i.id, i]))
  for (const k of keys) {
    const key = k.slice(PREFIX.length)
    const [itemId, iso] = key.split('|')
    const item = byId.get(itemId)
    if (!item) continue // de otra cuenta en el mismo teléfono
    const sets = Number(localStorage.getItem(k)) || 0
    const total = item.sets ?? 0
    // Fuera de plazo o ya no corresponde a una serie suelta: se descarta
    if (!canEditDate(iso) || sets >= total) {
      forget(key)
      continue
    }
    const value = doneSet.has(key) ? 0 : sets
    value > 0 ? out.set(key, { sets: value, total }) : out.delete(key)
    saveSets(itemId, iso, value, total)
  }
  return out
}
