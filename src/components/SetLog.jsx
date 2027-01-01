import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { KINDS, baseKg, fieldInfo, fmtSession, fmtSet, getField, isEmptySet, setField } from '../lib/exercises'
import { num, parseNumber } from '../lib/format'
import { IconTrophy } from './Icons'

/** Un valor con − y +; también se puede tocar el número y escribirlo. */
function Stepper({ field, exercise, value, start, onChange }) {
  const { unit, step, max, whole } = fieldInfo(field, exercise)
  const [text, setText] = useState(null) // lo que se está escribiendo (null = mostrar el valor)
  const clamp = (n) => Math.min(Math.max(whole ? Math.round(n) : Math.round(n * 100) / 100, 0), max)
  // Sin valor, el primer toque parte del objetivo o de lo último conocido
  const bump = (dir) => onChange(value == null ? clamp(start ?? (dir > 0 ? step : 0)) : clamp(value + dir * step))

  function type(raw) {
    setText(raw)
    if (!raw.trim()) return onChange(null)
    const n = parseNumber(raw)
    if (Number.isFinite(n) && n >= 0) onChange(clamp(n))
  }

  return (
    <div className="log-step">
      <button type="button" onClick={() => bump(-1)} disabled={value == null || value <= 0} aria-label={`Bajar ${unit}`}>−</button>
      <label>
        <input
          inputMode={whole ? 'numeric' : 'decimal'}
          value={text ?? (value == null ? '' : num(value).replace(/\./g, ''))}
          placeholder="—"
          onFocus={(e) => e.target.select()}
          onChange={(e) => type(e.target.value.replace(whole ? /\D/g : /[^\d.,]/g, '').slice(0, 7))}
          onBlur={() => setText(null)}
          aria-label={unit}
        />
        <span>{unit}</span>
      </label>
      <button type="button" onClick={() => bump(1)} aria-label={`Subir ${unit}`}>+</button>
    </div>
  )
}

/**
 * Bajo un ejercicio: lo de la última vez, las series de hoy y los botones para
 * ajustar la próxima. Tocar una serie ya hecha la corrige.
 *   record    serie con la que hoy superó su mejor marca (o null)
 *   next      valores propuestos para la próxima serie · onNext(v) los ajusta
 *   onSave(no, v) corrige una serie hecha · onUndo() quita la última
 */
export default function SetLog({ item, count, sets, today, last, record, next, editable, open, onToggle, onNext, onSave, onUndo }) {
  const { exercise } = item
  const [editing, setEditing] = useState(null) // serie hecha que se corrige
  useEffect(() => { if (!open || editing > count) setEditing(null) }, [open, editing, count])

  const complete = count >= sets
  const todayText = fmtSession([...(today ?? [])].sort((a, b) => a[0] - b[0]).map(([, v]) => v), exercise)
  const lastText = last ? fmtSession(last.sets, exercise) : ''

  const trophy = record && <span className="log-record"><IconTrophy size={12} /> ¡Récord!</span>

  if (!editable) return todayText ? <div className="log-panel readonly"><span className="log-line"><b>{todayText}</b>{trophy}</span></div> : null

  if (!open) {
    return (
      <button type="button" className="log-panel log-closed" onClick={onToggle} aria-expanded="false">
        <span className="log-line">{todayText ? <>Hoy: <b>{todayText}</b>{trophy}</> : lastText ? <>Última vez: <b>{lastText}</b></> : complete ? 'Sin anotar' : baseKg(item) !== null ? 'Listo con los kilos de tu rutina' : 'Anota con cuánto partes'}</span>
        <span className="log-more">{!todayText && (complete || (!lastText && baseKg(item) === null)) ? 'Anotar' : complete ? 'Corregir' : 'Ajustar'}</span>
      </button>
    )
  }

  const progressLink = (last || todayText) && <Link to={`/progreso?ejercicio=${exercise.id}`}>Ver progreso</Link>
  const no = editing ?? (complete ? null : count + 1)
  const value = editing ? today?.get(editing) : next
  const fields = KINDS[exercise.kind].fields
  const startOf = (f) => getField(next, f) ?? (f === KINDS[exercise.kind].goal ? item.goal_min : null)
  const change = (f, n) => {
    const v = setField(value ?? {}, f, n)
    editing ? onSave(editing, v) : onNext(v)
  }

  return (
    <div className="log-panel">
      <button type="button" className="log-head" onClick={onToggle} aria-expanded="true">
        <span className="log-line">{lastText ? <>Última vez: <b>{lastText}</b></> : baseKg(item) !== null ? 'Primera vez: parte con los kilos de tu rutina' : 'Primera vez: anota con cuánto partes'}</span>
        <span className="log-more">Cerrar</span>
      </button>
      {count > 0 && (
        <div className="log-sets" role="group" aria-label="Series de hoy">
          {Array.from({ length: count }, (_, i) => (
            <button key={i} type="button" className={`log-chip ${editing === i + 1 ? 'on' : ''}`} aria-pressed={editing === i + 1} onClick={() => setEditing(editing === i + 1 ? null : i + 1)} title={`Corregir la serie ${i + 1}`}>
              <small>{i + 1}</small>{fmtSet(today?.get(i + 1), exercise)}
            </button>
          ))}
          <button type="button" className="log-undo" onClick={() => { setEditing(null); onUndo() }}>Quitar última</button>
        </div>
      )}
      {no !== null && (
        <>
          <div className="log-title">{editing ? `Corrigiendo la serie ${no}` : sets > 1 ? `Serie ${no} de ${sets}` : 'Hoy'}{trophy}</div>
          <div className="log-steps">
            {fields.map((f) => <Stepper key={`${no}-${f}`} field={f} exercise={exercise} value={getField(value, f)} start={startOf(f)} onChange={(n) => change(f, n)} />)}
          </div>
          <div className="log-foot">
            <p className="log-hint">{editing ? 'Se guarda solo.' : isEmptySet(next) ? 'Es opcional: si lo dejas vacío, solo se suma la serie.' : 'Toca el ejercicio al terminar y queda anotado así.'}</p>
            {progressLink}
          </div>
        </>
      )}
      {no === null && <div className="log-foot"><p className="log-hint">Listo. Toca una serie si necesitas corregirla.{trophy}</p>{progressLink}</div>}
    </div>
  )
}
