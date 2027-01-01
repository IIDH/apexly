// Qué se anota en cada ejercicio (kilos, repeticiones, tiempo o distancia), qué
// proponer en la próxima serie y cómo mostrarlo.
// Una serie anotada es { kg, reps, sec, km }: solo los campos que usa su tipo.
import { num } from './format'

export const KINDS = {
  peso: { label: 'Kilos y repeticiones', fields: ['kg', 'reps'], goal: 'reps' },
  corporal: { label: 'Peso corporal', fields: ['reps', 'kg'], goal: 'reps' },
  tiempo: { label: 'Tiempo', fields: ['sec'], goal: 'sec' },
  cardio: { label: 'Distancia y tiempo', fields: ['km', 'min'], goal: null }
}

/** Botones − y + de cada campo. En pantalla el tiempo de cardio va en minutos. */
export function fieldInfo(field, exercise) {
  if (field === 'kg') return exercise.kind === 'corporal' ? { unit: 'kg lastre', step: 2.5, max: 999 } : { unit: exercise.per_hand ? 'kg por mano' : 'kg', step: exercise.per_hand ? 1 : 2.5, max: 2000 }
  if (field === 'reps') return { unit: 'reps', step: 1, max: 1000, whole: true }
  if (field === 'sec') return { unit: 'segundos', step: 5, max: 3600, whole: true }
  if (field === 'km') return { unit: 'km', step: 0.5, max: 1000 }
  return { unit: 'min', step: 1, max: 1440 }
}
export const getField = (v, field) => (field === 'min' ? (v?.sec == null ? null : Math.round((v.sec / 60) * 100) / 100) : v?.[field] ?? null)
export const setField = (v, field, value) => (field === 'min' ? { ...v, sec: value == null ? null : Math.round(value * 60) } : { ...v, [field]: value })
export const isEmptySet = (v) => !v || ['kg', 'reps', 'sec', 'km'].every((k) => v[k] == null)

/** Solo lo que usa el tipo actual: si un ejercicio cambia de tipo, lo antiguo no se mezcla. */
const onlyKind = (v, exercise) => {
  const out = {}
  for (const f of KINDS[exercise.kind].fields) {
    const k = f === 'min' ? 'sec' : f
    if (v?.[k] != null) out[k] = v[k]
  }
  return out
}

// ------------------------------------------------------------ nombres
export const normName = (s) => String(s ?? '').trim().toLowerCase()
const plain = (s) => normName(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const GUESS = [
  ['tiempo', /plancha|front lever|back lever|planche|l-?sit|hollow|isometric|parada de manos|handstand|\bhold\b|dead hang/],
  ['cardio', /correr|trot[ea]|running|\bbici|cicl|eliptica|nataci|nadar|\bcinta\b|spinning|caminar|caminata|ergometro/],
  ['corporal', /dominada|fondos|flexion|lagartija|muscle.?up|burpee|abdominal|crunch|pull.?up|push.?up|chin.?up|\bdips?\b|elevacion(es)? de piernas|anillas/],
  ['peso', /press|sentadilla|squat|peso muerto|deadlift|\bremo\b|curl|elevacion|zancada|estocada|prensa|hip thrust|extension|jalon|polea|mancuerna|\bbarra\b|kettlebell|pesa rusa|face pull|encogimiento|gemelo|pantorrilla|militar|apertura|patada|aductor|abductor|biceps|triceps|laterales/]
]
/** Tipo probable según el nombre; '' si no se reconoce. */
export const guessKind = (name) => GUESS.find(([, re]) => re.test(plain(name)))?.[0] ?? ''
export const guessPerHand = (name) => /mancuerna/.test(plain(name))

export const EXERCISE_PRESETS = [
  'Sentadilla', 'Sentadilla búlgara', 'Prensa', 'Peso muerto', 'Peso muerto rumano', 'Hip thrust', 'Zancadas con mancuernas', 'Extensión de cuádriceps', 'Curl femoral', 'Elevación de pantorrillas',
  'Press de banca', 'Press inclinado con mancuernas', 'Press militar', 'Elevaciones laterales con mancuernas', 'Aperturas con mancuernas', 'Extensión de tríceps en polea', 'Remo con barra', 'Remo unilateral con mancuerna', 'Jalón al pecho', 'Face pull', 'Curl de bíceps con mancuernas',
  'Dominadas', 'Fondos', 'Flexiones', 'Abdominales', 'Elevaciones de piernas', 'Plancha', 'Front lever', 'Correr', 'Bicicleta'
]

// ------------------------------------------------------------ objetivo
/** "8-12", "10", "8 a 15 seg" → { min, max }. null si no es un objetivo. */
export function parseGoal(text) {
  const m = String(text ?? '').trim().match(/^(\d{1,4})(?:\s*(?:[-–]|a)\s*(\d{1,4}))?\s*(?:reps?|repeticiones|s|segs?|segundos)?\.?$/i)
  if (!m) return null
  const a = Number(m[1])
  const b = m[2] ? Number(m[2]) : a
  const [min, max] = a <= b ? [a, b] : [b, a]
  return min >= 1 && max <= 3600 ? { min, max } : null
}
export const goalRange = (item) => (item.goal_min ? (item.goal_max && item.goal_max !== item.goal_min ? `${item.goal_min}-${item.goal_max}` : String(item.goal_min)) : '')
/** Lo planificado, como texto: "8-12 reps". */
export function goalText(item) {
  const range = goalRange(item)
  const goal = KINDS[item.exercise?.kind]?.goal
  return range && goal ? `${range} ${goal === 'sec' ? 'seg' : 'reps'}` : ''
}

/** Kilos con que parte cada sesión según la rutina; null si no hay o no usa kilos. */
export function baseKg(item) {
  const uses = KINDS[item?.exercise?.kind]?.fields.includes('kg')
  return uses && item.base_kg != null ? Number(item.base_kg) : null
}
/** "20 kg", "20 kg por mano" o "+5 kg" (lastre). */
export function baseText(item) {
  const kg = baseKg(item)
  if (kg === null) return ''
  return item.exercise.kind === 'corporal' ? `+${num(kg)} kg` : `${num(kg)} kg${item.exercise.per_hand ? ' por mano' : ''}`
}

// ------------------------------------------------------------ mostrar
const minutes = (sec) => `${num(sec / 60)} min`

/** Una serie: "20 kg × 12", "12 reps", "+5 kg × 8", "15 s", "5 km · 25 min". */
export function fmtSet(value, exercise) {
  const v = onlyKind(value, exercise)
  if (isEmptySet(v)) return '✓'
  if (exercise.kind === 'tiempo') return `${v.sec} s`
  if (exercise.kind === 'cardio') return [v.km != null && `${num(v.km)} km`, v.sec != null && minutes(v.sec)].filter(Boolean).join(' · ')
  const plus = exercise.kind === 'corporal' ? '+' : ''
  const kg = v.kg != null && !(plus && v.kg === 0) ? `${plus}${num(v.kg)} kg` : ''
  if (v.reps == null) return kg || '✓'
  return kg ? `${kg} × ${v.reps}` : `${v.reps} reps`
}

/** Todas las series juntas; si no cambia el peso se dice una vez: "20 kg × 12, 12, 10". */
export function fmtSession(sets, exercise) {
  const list = sets.map((s) => onlyKind(s, exercise)).filter((s) => !isEmptySet(s))
  if (!list.length) return ''
  if (exercise.kind === 'tiempo') return `${list.map((s) => s.sec).join(', ')} s`
  const reps = exercise.kind === 'peso' || exercise.kind === 'corporal'
  if (reps && list.every((s) => s.reps != null && (s.kg || 0) === (list[0].kg || 0))) {
    const first = fmtSet(list[0], exercise)
    const tail = list.map((s) => s.reps).join(', ')
    return first.includes('×') ? `${first.split(' × ')[0]} × ${tail}` : `${tail} reps`
  }
  return list.map((s) => fmtSet(s, exercise)).join(' · ')
}

// ------------------------------------------------------------ historial y propuesta
/** Map de ejercicio → sesiones [{ iso, itemId, sets }] de la más nueva a la más antigua. */
export function buildSessions(routines, logs) {
  const exerciseOf = new Map()
  for (const r of routines ?? []) for (const i of r.items) if (i.exercise) exerciseOf.set(i.id, i.exercise)
  const out = new Map()
  for (const [key, byNo] of logs) {
    const [itemId, iso] = key.split('|')
    const ex = exerciseOf.get(itemId)
    if (!ex) continue
    const sets = [...byNo].sort((a, b) => a[0] - b[0]).map(([no, v]) => ({ no, ...onlyKind(v, ex) })).filter((s) => !isEmptySet(s))
    if (!sets.length) continue
    if (!out.has(ex.id)) out.set(ex.id, [])
    out.get(ex.id).push({ iso, itemId, sets })
  }
  for (const list of out.values()) list.sort((a, b) => b.iso.localeCompare(a.iso))
  return out
}

/** Última sesión de ese ejercicio antes de la fecha (si hay dos ese día, la del mismo ítem). */
export function lastSession(sessions, item, iso) {
  const before = (sessions.get(item.exercise?.id) ?? []).filter((s) => s.iso < iso)
  return before.find((s) => s.iso === before[0].iso && s.itemId === item.id) ?? before[0] ?? null
}

/**
 * Qué proponer en la serie `no`: lo mismo de la última vez, con los kilos base de
 * la rutina si los tiene. Si hoy ya se cambió el peso, se sigue con el de hoy.
 */
export function suggestSet(no, today, last, item) {
  const prev = today?.get(no - 1)
  const find = (n) => last?.sets.find((s) => s.no === n)
  const then = find(no) ?? last?.sets[last.sets.length - 1]
  const base = baseKg(item)
  if (base !== null) {
    const { no: _no, ...rest } = then ?? prev ?? { reps: item.goal_min ?? null }
    return { ...rest, kg: prev?.kg != null ? prev.kg : base }
  }
  if (!then) return prev ? { ...prev } : {}
  const { no: _no, ...rest } = then
  if (prev && prev.kg != null && prev.kg !== (find(no - 1)?.kg ?? null)) return { ...rest, kg: prev.kg }
  return rest
}

// ------------------------------------------------------------ marcas y récords
const maxOf = (sets, f) => sets.reduce((m, s) => (s[f] != null && (m === null || s[f] > m) ? s[f] : m), null)
const sumOf = (sets, f) => (sets.some((s) => s[f] != null) ? sets.reduce((t, s) => t + (s[f] ?? 0), 0) : null)

/** Lo que se puede graficar de cada tipo; `of` resume las series de una sesión (null = sin dato). */
const METRICS = {
  peso: [
    { key: 'kg', label: 'Peso máximo', unit: 'kg', hint: 'El peso más alto que levantaste en cada sesión.', of: (s) => maxOf(s, 'kg') },
    { key: 'vol', label: 'Volumen', unit: 'kg', hint: 'Kilos × repeticiones de todas las series: también sube si haces más repeticiones con el mismo peso.', of: (s) => sumOf(s.filter((x) => x.kg != null && x.reps != null).map((x) => ({ v: x.kg * x.reps })), 'v') },
    { key: 'reps', label: 'Repeticiones', unit: 'reps', hint: 'Repeticiones de todas las series.', of: (s) => sumOf(s, 'reps') }
  ],
  corporal: [
    { key: 'reps', label: 'Mejor serie', unit: 'reps', hint: 'La serie con más repeticiones de cada sesión.', of: (s) => maxOf(s, 'reps') },
    { key: 'total', label: 'Total', unit: 'reps', hint: 'Repeticiones de todas las series.', of: (s) => sumOf(s, 'reps') },
    { key: 'kg', label: 'Lastre', unit: 'kg', hint: 'El lastre más alto de cada sesión.', of: (s) => maxOf(s, 'kg') || null }
  ],
  tiempo: [
    { key: 'sec', label: 'Mejor serie', unit: 's', hint: 'La serie más larga de cada sesión.', of: (s) => maxOf(s, 'sec') },
    { key: 'total', label: 'Total', unit: 's', hint: 'Segundos de todas las series.', of: (s) => sumOf(s, 'sec') }
  ],
  cardio: [
    { key: 'km', label: 'Distancia', unit: 'km', hint: 'Kilómetros de cada sesión.', of: (s) => sumOf(s, 'km') },
    { key: 'min', label: 'Tiempo', unit: 'min', hint: 'Minutos de cada sesión.', of: (s) => (sumOf(s, 'sec') == null ? null : Math.round(sumOf(s, 'sec') / 6) / 10) }
  ]
}
/** Medidas con datos en ese historial. */
export const metricsFor = (exercise, history) => METRICS[exercise.kind].filter((m) => history.some((h) => m.of(h.sets) != null))

// Orden de una marca: primero más peso (o distancia); a igual peso, más repeticiones.
// En cardio, a igual distancia gana el menor tiempo.
function score(s, kind) {
  if (kind === 'tiempo') return [s.sec ?? 0, 0]
  if (kind === 'cardio') return s.km ? [s.km, s.sec ? -s.sec : -Infinity] : [0, s.sec ?? 0]
  return [s.kg ?? 0, s.reps ?? 0]
}
const beats = (a, b, kind) => {
  const [x, y] = [score(a, kind), score(b, kind)]
  return x[0] !== y[0] ? x[0] > y[0] : x[1] > y[1]
}
const bestSet = (sets, kind) => sets.reduce((best, s) => (!best || beats(s, best, kind) ? s : best), null)

/**
 * Historial de un ejercicio, del día más antiguo al más nuevo: [{ iso, sets, best, record }].
 * record: ese día superó todo lo anterior (el primer día no cuenta: aún no hay qué superar).
 */
export function exerciseHistory(list, kind) {
  const byDay = new Map()
  for (const s of [...(list ?? [])].reverse()) byDay.set(s.iso, [...(byDay.get(s.iso) ?? []), ...s.sets])
  let top = null
  return [...byDay].map(([iso, sets]) => {
    const best = bestSet(sets, kind)
    const record = !!top && beats(best, top, kind)
    if (!top || record) top = best
    return { iso, sets, best, record }
  })
}

/** Serie con la que este ítem superó ese día su mejor marca anterior; null si no hubo récord. */
export function recordOn(sessions, item, iso) {
  if (!item.exercise) return null
  const { id, kind } = item.exercise
  const list = sessions.get(id) ?? []
  const now = list.find((s) => s.iso === iso && s.itemId === item.id)
  const before = bestSet(list.filter((s) => s.iso < iso).flatMap((s) => s.sets), kind)
  if (!now || !before) return null
  const best = bestSet(now.sets, kind)
  return beats(best, before, kind) ? best : null
}
