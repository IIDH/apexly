import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTraining } from '../context/TrainingContext'
import { exerciseHistory, fmtSession, fmtSet, metricsFor } from '../lib/exercises'
import { num } from '../lib/format'
import { MONTHS_SHORT, fromISO } from '../lib/training'
import { ChartTip, axisProps, gridProps } from './Charts'
import { IconTrophy } from './Icons'

const CHART_MAX = 24 // sesiones en el gráfico
const LIST_MAX = 5 // sesiones a la vista en la lista

/** Marcas del eje en números redondos que abarcan los valores (unas 4 líneas). */
function niceTicks(values) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const raw = (max - min || Math.max(max * 0.2, 2)) / 3
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max([1, 2, 5, 10].find((n) => n * pow >= raw) * pow, 0.5)
  const start = Math.max(0, min === max ? Math.floor(min / step) - 1 : Math.floor(min / step)) * step
  const out = []
  for (let v = start; ; v += step) {
    out.push(Math.round(v * 100) / 100)
    if (v >= max && out.length > 1) return out
  }
}

/** Progreso de cada ejercicio con registro: gráfico, mejor marca y sesiones. */
export default function ExerciseProgress() {
  const { exercises, sessions, today, older, loadOlder } = useTraining()
  const [params] = useSearchParams()
  const wanted = params.get('ejercicio') // enlace desde el panel del día
  const [picked, setPicked] = useState(null)
  const [metricKey, setMetricKey] = useState(null)
  const card = useRef(null)

  // Con registros, el entrenado más recientemente primero
  const options = useMemo(() => (exercises ?? [])
    .filter((e) => sessions.has(e.id))
    .sort((a, b) => sessions.get(b.id)[0].iso.localeCompare(sessions.get(a.id)[0].iso) || a.name.localeCompare(b.name)), [exercises, sessions])
  const exercise = options.find((e) => e.id === (picked ?? wanted)) ?? options[0]
  const history = useMemo(() => (exercise ? exerciseHistory(sessions.get(exercise.id), exercise.kind) : []), [exercise, sessions])

  // El gráfico y la mejor marca necesitan el historial completo
  useEffect(() => {
    if (older.status === 'partial') loadOlder()
  }, [older.status, loadOlder])

  useEffect(() => {
    if (wanted) card.current?.scrollIntoView({ block: 'start' })
  }, [wanted])

  if (exercises === null) return null // falta la migración: la app funciona solo con checks
  if (exercise && older.status !== 'full') {
    return (
      <div ref={card} className="card dc-rise ex-card" style={{ marginTop: 18 }}>
        <h3 className="card-title">Progreso por ejercicio</h3>
        {older.status === 'error' ? (
          <>
            <p className="card-sub">No se pudo cargar tu historial completo. Revisa tu conexión.</p>
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} onClick={loadOlder}>Reintentar</button>
          </>
        ) : (
          <>
            <p className="card-sub" role="status">Cargando tu historial…</p>
            <div className="skeleton" style={{ height: 300, marginTop: 14 }} />
          </>
        )}
      </div>
    )
  }
  if (!exercise) {
    return (
      <div className="card dc-rise" style={{ marginTop: 18 }}>
        <h3 className="card-title">Progreso por ejercicio</h3>
        <p className="card-sub">Anota kilos, repeticiones o tiempo en tus series y aquí verás cómo mejoras en cada ejercicio. Se activa al editar tu rutina en <Link to="/rutinas">Rutinas</Link>.</p>
      </div>
    )
  }

  const day = (iso) => {
    const d = fromISO(iso)
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}${iso.slice(0, 4) === today.slice(0, 4) ? '' : ` ${iso.slice(0, 4)}`}`
  }
  const metrics = metricsFor(exercise, history)
  const metric = metrics.find((m) => m.key === metricKey) ?? metrics[0]
  const unit = metric.unit === 'kg' && exercise.per_hand ? 'kg por mano' : metric.unit
  const data = history
    .map((h) => ({ ...h, label: day(h.iso), value: metric.of(h.sets) }))
    .filter((h) => h.value != null)
  const shown = data.slice(-CHART_MAX)
  const ticks = niceTicks(shown.map((h) => h.value))
  const change = data.length > 1 ? Math.round((data[data.length - 1].value - data[0].value) * 100) / 100 : null
  // La última marca que nadie superó: el récord vigente (o el primer día, si aún no hay)
  const top = [...history].reverse().find((h) => h.record) ?? history[0]
  const recent = [...history].reverse()

  return (
    <div ref={card} className="card dc-rise ex-card" style={{ marginTop: 18 }}>
      <div className="card-head">
        <div style={{ minWidth: 0 }}>
          <h3 className="card-title">Progreso por ejercicio</h3>
          <p className="card-sub">{metric.hint}</p>
        </div>
        <select className="input input-sm ex-select" value={exercise.id} onChange={(e) => { setPicked(e.target.value); setMetricKey(null) }} aria-label="Ejercicio">
          {options.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
      </div>

      <div className="ex-facts">
        <div><span>Mejor marca</span><b>{fmtSet(top.best, exercise)}</b><small>{day(top.iso)}{exercise.per_hand ? ' · por mano' : ''}</small></div>
        <div><span>Avance</span><b>{change === null ? '—' : `${change > 0 ? '+' : ''}${num(change)} ${metric.unit}`}</b><small>{change === null ? 'Falta otra sesión' : `desde el ${data[0].label}`}</small></div>
        <div><span>Sesiones</span><b>{history.length}</b><small>última: {day(history[history.length - 1].iso)}</small></div>
      </div>

      {metrics.length > 1 && (
        <div className="row ex-metrics" role="group" aria-label="Qué ver en el gráfico">
          {metrics.map((m) => <button key={m.key} type="button" className={`chip ${m === metric ? 'on' : ''}`} aria-pressed={m === metric} onClick={() => setMetricKey(m.key)}>{m.label}</button>)}
        </div>
      )}

      {shown.length > 1 ? (
        <div style={{ height: 220 }}>
          <ResponsiveContainer>
            <LineChart data={shown} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="iso" tickFormatter={day} {...axisProps} interval="preserveStartEnd" minTickGap={24} />
              <YAxis domain={[ticks[0], ticks[ticks.length - 1]]} ticks={ticks} tickFormatter={num} {...axisProps} axisLine={false} />
              <Tooltip cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 3' }} content={<ChartTip title={(p) => p.label} rows={(p) => [
                { label: metric.label, value: `${num(p.value)} ${unit}` },
                { label: 'Series', value: fmtSession(p.sets, exercise) },
                ...(p.record ? [{ label: 'Récord', value: `🏆 ${fmtSet(p.best, exercise)}` }] : [])
              ]} />} />
              <Line type="linear" dataKey="value" stroke="var(--primary)" strokeWidth={2} isAnimationActive={false} dot={{ r: 4, fill: 'var(--primary)', stroke: 'var(--bg)', strokeWidth: 2 }} activeDot={{ r: 6, stroke: 'var(--bg)', strokeWidth: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : <p className="muted ex-wait">Ya tienes tu punto de partida. Con la próxima sesión aparece el gráfico.</p>}

      <SessionList key={exercise.id} list={recent} exercise={exercise} day={day} />
    </div>
  )
}

function SessionList({ list, exercise, day }) {
  const [all, setAll] = useState(false)
  return (
    <div className="ex-sessions">
      {(all ? list : list.slice(0, LIST_MAX)).map((h) => (
        <div key={h.iso}>
          <span className="muted">{day(h.iso)}</span>
          <b>{fmtSession(h.sets, exercise)}</b>
          {h.record && <span className="badge badge-ok"><IconTrophy size={11} /> Récord</span>}
        </div>
      ))}
      {list.length > LIST_MAX && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver las ${list.length} sesiones`}</button>}
    </div>
  )
}
