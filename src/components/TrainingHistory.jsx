import { useMemo, useState } from 'react'
import { useTraining } from '../context/TrainingContext'
import { fmtSession, recordOn } from '../lib/exercises'
import { MONTHS_SHORT, WEEKDAYS, dayStats, doneKey, fromISO } from '../lib/training'
import { IconBolt, IconTrophy } from './Icons'

const STEP = 7 // días que se agregan cada vez

/** Días con algo hecho, del más nuevo al más antiguo: [{ iso, groups: [{ routine, items }], extras }]. */
function trainedDays(routines, marks, logs, extras) {
  const byItem = new Map()
  for (const routine of routines) for (const item of routine.items) byItem.set(item.id, { routine, item })
  const days = new Map()
  const day = (iso) => {
    if (!days.has(iso)) days.set(iso, { iso, groups: new Map(), extras: [] })
    return days.get(iso)
  }
  for (const key of new Set([...marks.keys(), ...logs.keys()])) {
    const [itemId, iso] = key.split('|')
    const found = byItem.get(itemId)
    if (!found) continue
    const { groups } = day(iso)
    if (!groups.has(found.routine.id)) groups.set(found.routine.id, { routine: found.routine, items: [] })
    groups.get(found.routine.id).items.push(found.item)
  }
  for (const e of extras) day(e.done_on).extras.push(e)
  return [...days.values()]
    .sort((a, b) => b.iso.localeCompare(a.iso))
    .map((d) => ({ ...d, groups: [...d.groups.values()].map((g) => ({ ...g, items: g.items.sort((a, b) => a.position - b.position) })) }))
}

/** Historial por entrenamiento: qué se hizo cada día, con sus kilos y repeticiones. */
export default function TrainingHistory() {
  const { routines, marks, sets, logs, sessions, extras, today, older, loadOlder } = useTraining()
  const [shown, setShown] = useState(STEP)
  const days = useMemo(() => trainedDays(routines ?? [], marks, logs, extras ?? []), [routines, marks, logs, extras])

  return (
    <div className="card dc-rise" style={{ marginTop: 18 }}>
      <h3 className="card-title">Historial de entrenamientos</h3>
      <p className="card-sub">{days.length ? 'Lo que hiciste cada día. Toca uno para ver el detalle.' : 'Aquí quedará cada entrenamiento, con sus kilos y repeticiones.'}</p>
      {days.length > 0 && (
        <div className="hist">
          {days.slice(0, shown).map((d, i) => (
            <Day key={d.iso} day={d} open={i === 0} today={today} routines={routines} marks={marks} sets={sets} logs={logs} sessions={sessions}
              waiting={!!older.from && d.iso < older.from && older.status !== 'full' ? older.status : null} onRetry={loadOlder} />
          ))}
          {days.length > shown && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShown(shown + STEP * 2)}>Ver más días</button>}
        </div>
      )}
    </div>
  )
}

function Day({ day, open: initial, today, routines, marks, sets, logs, sessions, waiting, onRetry }) {
  const [open, setOpen] = useState(initial)
  const { iso, groups, extras } = day
  const d = fromISO(iso)
  const stats = dayStats(routines, marks, iso)
  const pending = stats.plan.flatMap((p) => p.items).filter((i) => !marks.has(doneKey(i.id, iso)))
  const names = [...groups.map((g) => g.routine.name), ...extras.map((e) => e.name)].join(' · ')

  return (
    <div className="hist-day">
      <button type="button" className="hist-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="hist-date">{iso === today ? 'Hoy' : `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}${iso.slice(0, 4) === today.slice(0, 4) ? '' : ` ’${iso.slice(2, 4)}`}`}</span>
        <b>{names}</b>
        {groups.length > 0 && stats.total > 0 && <span className={`badge ${stats.done === stats.total ? 'badge-ok' : ''}`}>{stats.done}/{stats.total}</span>}
      </button>
      {open && (
        <div className="hist-body">
          {waiting && groups.length > 0 && (
            <p className="muted" role="status">
              {waiting === 'error' ? <>No se pudieron cargar los kilos de ese día. <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>Reintentar</button></> : 'Cargando los kilos de ese día…'}
            </p>
          )}
          {groups.map(({ routine, items }) => (
            <div key={routine.id}>
              {groups.length > 1 && <div className="hist-routine"><span className="swatch" style={{ background: routine.color }} />{routine.name}</div>}
              {items.map((item) => {
                const key = doneKey(item.id, iso)
                const part = marks.get(key) === 1 ? null : sets.get(key)
                const log = !waiting && item.exercise && logs.get(key)
                const text = log ? fmtSession([...log].sort((a, b) => a[0] - b[0]).map(([, v]) => v), item.exercise) : ''
                return (
                  <div key={item.id} className="hist-item">
                    <span>{item.name}{part && <small>{part.sets} de {part.total} series</small>}</span>
                    <span>
                      {text ? <b>{text}{item.exercise.per_hand && text.includes('kg') ? <small>por mano</small> : null}</b> : <span className="muted">{part ? '' : '✓'}</span>}
                      {text && recordOn(sessions, item, iso) && <span className="log-record"><IconTrophy size={12} /> Récord</span>}
                    </span>
                  </div>
                )
              })}
            </div>
          ))}
          {extras.map((e) => (
            <div key={e.id} className="hist-item">
              <span className="row" style={{ gap: 8 }}><span className="extra-icon"><IconBolt size={14} /></span>{e.name}</span>
              <span className="muted">{e.duration_min ? `${e.duration_min} min` : 'Extra'}</span>
            </div>
          ))}
          {groups.length > 0 && pending.length > 0 && <p className="muted">{iso === today ? 'Te queda' : 'Sin hacer'}: {pending.map((i) => i.name).join(', ')}.</p>}
        </div>
      )}
    </div>
  )
}
