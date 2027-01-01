import { useSyncExternalStore } from 'react'

/*
 * Temporizador de descanso entre series. Vive fuera de React para que siga
 * corriendo al cambiar de pantalla, y se guarda en el teléfono para que un
 * recargo no lo pierda. Se calcula con la hora de término, así que no se
 * atrasa aunque la app quede en segundo plano.
 */
const KEY = 'apexly:rest:timer'
export const REST_OPTIONS = [30, 45, 60, 90, 120, 150, 180, 300]
// Límites de un descanso elegido a mano, en segundos (los mismos de la base)
export const REST_MIN = 10
export const REST_MAX = 900

const safe = (fn, fallback) => {
  try {
    return fn()
  } catch {
    return fallback
  }
}

let state = safe(() => JSON.parse(localStorage.getItem(KEY)), null)
if (state && state.endsAt < Date.now() - 60_000) state = null
const listeners = new Set()

function emit(next) {
  state = next
  safe(() => (next ? localStorage.setItem(KEY, JSON.stringify(next)) : localStorage.removeItem(KEY)))
  listeners.forEach((l) => l())
}

export const restTimer = {
  get: () => state,
  subscribe(l) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  /** Empieza (o reinicia) el descanso tras terminar la serie `setNo` de `sets`. */
  start({ itemId, itemName, setNo, sets, seconds }) {
    emit({ itemId, itemName, setNo, sets, seconds, total: seconds, endsAt: Date.now() + seconds * 1000, done: false })
  },
  add(sec) {
    if (!state || state.done) return
    const endsAt = Math.max(state.endsAt + sec * 1000, Date.now() + 1000)
    emit({ ...state, endsAt, total: Math.max(state.total + sec, 1) })
  },
  finish() {
    if (state) emit({ ...state, done: true, endsAt: Date.now() })
  },
  stop() {
    emit(null)
  },
  /** Si el descanso es de este ejercicio, lo cancela (al restar una serie o terminar el ejercicio). */
  cancelFor(itemId) {
    if (state?.itemId === itemId) emit(null)
  }
}

export const useRestTimer = () => useSyncExternalStore(restTimer.subscribe, restTimer.get, restTimer.get)

// ---------------------------------------------------------------- preferencias en el teléfono
const onKey = (routineId) => `apexly:rest:on:${routineId}`
const secKey = (itemId) => `apexly:rest:item:${itemId}`

export const restEnabled = (routineId) => safe(() => localStorage.getItem(onKey(routineId)) === '1', false)
export const setRestEnabled = (routineId, on) => safe(() => (on ? localStorage.setItem(onKey(routineId), '1') : localStorage.removeItem(onKey(routineId))))

/** Descanso elegido para el ejercicio en este teléfono; si no, el de la rutina. */
export const restFor = (item) => safe(() => Number(localStorage.getItem(secKey(item.id))), 0) || Number(item.rest_sec) || 0
export const rememberRest = (itemId, seconds) => safe(() => localStorage.setItem(secKey(itemId), String(seconds)))
export const forgetRest = (itemId) => safe(() => localStorage.removeItem(secKey(itemId)))

export const fmtRest = (s) => {
  const sec = Math.max(Math.ceil(s), 0)
  return sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

// ---------------------------------------------------------------- ayudas vistas
export const seen = (k) => safe(() => localStorage.getItem(`apexly:help:${k}`) === '1', true)
export const markSeen = (k) => safe(() => localStorage.setItem(`apexly:help:${k}`, '1'))
