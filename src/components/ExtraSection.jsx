import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { useTraining } from '../context/TrainingContext'
import { friendlyError } from '../lib/format'
import { supabase } from '../lib/supabase'
import { EXTRA_BONUS_MAX, EXTRA_PRESETS, extraBonus, extrasOn, fixedExtrasOn, loggedFixed } from '../lib/training'
import { useCelebrate } from './Celebration'
import { useConfirm } from './ConfirmDialog'
import { IconBolt, IconCheck, IconPlus, IconTrash } from './Icons'

/**
 * Actividades extra del día (fútbol, pádel…). Van aparte de las rutinas:
 * suman +5 % al cumplimiento del mes (tope +10 %) y salvan la racha de días
 * si ese día tocaba rutina y no se llegó al 50 %.
 */
export default function ExtraSection({ iso, today, extras }) {
  const { notify } = useApp()
  const { reload, fixedExtras } = useTraining()
  const celebrate = useCelebrate()
  const confirm = useConfirm()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [minutes, setMinutes] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const list = extrasOn(extras, iso)
  const canAdd = iso <= today
  // Clases fijas que tocan este día y aún no se anotan
  const scheduled = fixedExtrasOn(fixedExtras, iso).filter((f) => !loggedFixed(list, f))
  const fromFixed = new Set(fixedExtrasOn(fixedExtras, iso).map((f) => loggedFixed(list, f)?.id).filter(Boolean))
  const [going, setGoing] = useState(null)

  // "Fui": anota la clase como extra con un toque
  async function attended(f) {
    setGoing(f.id)
    const row = { done_on: iso, name: f.name, duration_min: f.duration_min ?? null }
    let { error } = await supabase.from('extra_activities').insert({ ...row, fixed_extra_id: f.id })
    // Sin la columna fixed_extra_id (migración pendiente): se anota igual, se reconoce por nombre
    if (error && (error.code === '42703' || error.code === 'PGRST204')) ({ error } = await supabase.from('extra_activities').insert(row))
    setGoing(null)
    if (error) return notify(friendlyError(error), 'error')
    const [y, mo] = iso.split('-').map(Number)
    celebrate({ kind: 'extra', activity: f.name, bonusFull: extraBonus(extras, y, mo, '9999-12-31').bonus >= EXTRA_BONUS_MAX })
    reload()
  }

  function reset() {
    setOpen(false)
    setName('')
    setMinutes('')
    setNote('')
  }

  async function save(e) {
    e.preventDefault()
    const n = name.trim()
    const m = minutes.trim() ? Number.parseInt(minutes, 10) : null
    if (!n) return notify('¿Qué deporte hiciste?', 'error')
    if (m !== null && (!Number.isInteger(m) || m < 1 || m > 1440)) return notify('La duración va de 1 a 1440 minutos', 'error')
    setBusy(true)
    const { error } = await supabase.from('extra_activities').insert({ done_on: iso, name: n, duration_min: m, note: note.trim() || null })
    setBusy(false)
    if (error) return notify(friendlyError(error), 'error')
    const [y, mo] = iso.split('-').map(Number)
    celebrate({ kind: 'extra', activity: n, bonusFull: extraBonus(extras, y, mo, '9999-12-31').bonus >= EXTRA_BONUS_MAX })
    reset()
    reload()
  }

  async function remove(x) {
    if (!(await confirm({ tone: 'warn', title: `¿Borrar "${x.name}"?`, message: 'Se quita de tus actividades extra. Deja de sumar a tu mes y, si salvaba tu racha ese día, ya no la salva.', confirmText: 'Borrar' }))) return
    const { error } = await supabase.from('extra_activities').delete().eq('id', x.id)
    if (error) return notify(friendlyError(error), 'error')
    reload()
  }

  if (!canAdd && !list.length && !scheduled.length) return null

  return (
    <div className="extra-section">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <div className="row" style={{ gap: 8 }}>
          <span className="extra-icon"><IconBolt size={14} /></span>
          <b>Extras</b>
          <span className="muted" style={{ fontSize: 12 }}>+5 % a tu mes · salvan tu racha</span>
        </div>
        {canAdd && !open && <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}><IconPlus size={14} /> Anotar</button>}
      </div>

      {scheduled.length > 0 && (
        <div className="checklist" style={{ marginBottom: list.length ? 8 : 0 }}>
          {scheduled.map((f) => (
            <div key={f.id} className="extra-row fixed-due">
              <span className="extra-icon"><IconBolt size={14} /></span>
              <span style={{ minWidth: 0 }}>
                <span className="check-name">{f.name}{f.duration_min ? <span className="muted" style={{ fontWeight: 500 }}> · {f.duration_min} min</span> : null}</span>
                <span className="check-detail">{canAdd ? 'Clase fija · si no vas, no resta' : 'Clase fija programada · opcional'}</span>
              </span>
              {canAdd && <button className="btn btn-sm fixed-go" onClick={() => attended(f)} disabled={going === f.id}><IconCheck size={14} /> {going === f.id ? '…' : 'Fui'}</button>}
            </div>
          ))}
        </div>
      )}

      {list.length > 0 && (
        <div className="checklist">
          {list.map((x) => (
            <div key={x.id} className="extra-row">
              <span className="extra-icon"><IconBolt size={14} /></span>
              <span style={{ minWidth: 0 }}>
                <span className="check-name">{x.name}{x.duration_min ? <span className="muted" style={{ fontWeight: 500 }}> · {x.duration_min} min</span> : null}</span>
                {(x.note || fromFixed.has(x.id)) && <span className="check-detail">{[fromFixed.has(x.id) && '✓ Clase fija', x.note].filter(Boolean).join(' · ')}</span>}
              </span>
              <button className="icon-mini danger" onClick={() => remove(x)} aria-label={`Borrar ${x.name}`}><IconTrash size={14} /></button>
            </div>
          ))}
        </div>
      )}

      {!list.length && !scheduled.length && !open && <p className="muted" style={{ fontSize: 13 }}>¿Jugaste fútbol, saliste en bici o hiciste otro deporte? Anótalo como extra.</p>}

      {open && (
        <form onSubmit={save} className="stack extra-form" style={{ gap: 12 }} noValidate>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {EXTRA_PRESETS.map((p) => (
              <button type="button" key={p} className={`chip ${name === p ? 'on' : ''}`} onClick={() => setName(p)}>{p}</button>
            ))}
          </div>
          <div className="extra-form-grid">
            <label className="field">
              <span className="label">Actividad</span>
              <input className="input input-sm" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Ej: Fútbol" />
            </label>
            <label className="field">
              <span className="label">Minutos</span>
              <input className="input input-sm" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))} placeholder="Opcional" />
            </label>
          </div>
          <label className="field">
            <span className="label">Nota</span>
            <input className="input input-sm" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Opcional (ej: partido con amigos, 2 goles)" />
          </label>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Cancelar</button>
            <button className="btn btn-sm dc-cta" disabled={busy}>{busy ? 'Guardando…' : 'Guardar extra'}</button>
          </div>
        </form>
      )}
    </div>
  )
}
