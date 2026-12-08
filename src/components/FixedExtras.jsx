import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { useTraining } from '../context/TrainingContext'
import { friendlyError } from '../lib/format'
import { supabase } from '../lib/supabase'
import { EXTRA_PRESETS, WEEK_ORDER, WEEKDAYS, fixedActiveOn } from '../lib/training'
import { useConfirm } from './ConfirmDialog'
import { IconBolt, IconEdit, IconInfo, IconPlus, IconTrash } from './Icons'
import Sheet from './Sheet'

const DAY_NAMES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const daysText = (days) => (days.length === 7 ? 'Todos los días' : WEEK_ORDER.filter((d) => days.includes(d)).map((d) => DAY_NAMES[d]).join(' · '))

/**
 * Clases y deportes fijos (box los martes, taller de fútbol los sábados…).
 * Son extras programados: se anotan con un toque en el día, y si no vas no
 * pasa nada (no son rutinas, no cuentan para el cumplimiento).
 */
export default function FixedExtrasCard() {
  const { notify } = useApp()
  const { fixedExtras, today, reload } = useTraining()
  const confirm = useConfirm()
  const [editing, setEditing] = useState(null)
  const [info, setInfo] = useState(false)

  const list = (fixedExtras ?? []).filter((f) => fixedActiveOn(f, today) || f.start_on > today)

  async function remove(f) {
    const fresh = f.start_on >= today
    if (!(await confirm({
      tone: 'warn',
      title: `¿Quitar "${f.name}"?`,
      message: 'Deja de aparecer en tu calendario desde hoy. Las veces que fuiste siguen anotadas como extras.',
      confirmText: 'Quitar'
    }))) return
    const { error } = fresh
      ? await supabase.from('fixed_extras').delete().eq('id', f.id)
      : await supabase.from('fixed_extras').update({ archived_on: today }).eq('id', f.id)
    if (error) return notify(friendlyError(error), 'error')
    notify(`${f.name} quitada`)
    reload()
  }

  return (
    <div className="card fixed-card">
      <div className="card-head" style={{ marginBottom: list.length ? 12 : 6 }}>
        <div style={{ minWidth: 0 }}>
          <h3 className="card-title row" style={{ gap: 8 }}>
            <span className="extra-icon"><IconBolt size={14} /></span>Clases y deportes fijos
            <button type="button" className="icon-mini" onClick={() => setInfo(true)} aria-label="Cómo funcionan las clases fijas" title="Cómo funciona"><IconInfo size={13} /></button>
          </h3>
          <p className="card-sub">Box, taller de fútbol, yoga… Aparecen en tu calendario para anotarlas con un toque. <b>Si no vas, no resta.</b></p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => setEditing({ id: null, name: '', weekdays: [], minutes: '' })}><IconPlus size={14} /> Agregar</button>
      </div>

      {list.length > 0 && (
        <div className="list">
          {list.map((f) => (
            <div key={f.id} className="list-row fixed-row">
              <span className="extra-icon"><IconBolt size={14} /></span>
              <div style={{ minWidth: 0 }}>
                <b>{f.name}</b>
                <div className="muted" style={{ fontSize: 12 }}>{daysText(f.weekdays)}{f.duration_min ? ` · ${f.duration_min} min` : ''}{f.start_on > today ? ' · empieza pronto' : ''}</div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button className="dc-icon-btn" onClick={() => setEditing({ id: f.id, name: f.name, weekdays: f.weekdays, minutes: f.duration_min ? String(f.duration_min) : '' })} aria-label={`Editar ${f.name}`}><IconEdit size={15} /></button>
                <button className="dc-icon-btn" onClick={() => remove(f)} aria-label={`Quitar ${f.name}`}><IconTrash size={15} /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && <FixedExtraEditor initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />}
      {info && <FixedExtrasHelp onClose={() => setInfo(false)} />}
    </div>
  )
}

function FixedExtraEditor({ initial, onClose, onSaved }) {
  const { notify } = useApp()
  const [form, setForm] = useState(initial)
  const [busy, setBusy] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const toggleDay = (d) => set({ weekdays: form.weekdays.includes(d) ? form.weekdays.filter((x) => x !== d) : [...form.weekdays, d] })

  async function save() {
    const name = form.name.trim()
    const minutes = form.minutes ? Number.parseInt(form.minutes, 10) : null
    if (!name) return notify('¿Qué clase o deporte es?', 'error')
    if (!form.weekdays.length) return notify('Elige al menos un día', 'error')
    if (minutes !== null && (minutes < 1 || minutes > 1440)) return notify('La duración va de 1 a 1440 minutos', 'error')
    setBusy(true)
    const row = { name, weekdays: [...form.weekdays].sort(), duration_min: minutes }
    const { error } = form.id
      ? await supabase.from('fixed_extras').update(row).eq('id', form.id)
      : await supabase.from('fixed_extras').insert(row)
    setBusy(false)
    if (error) {
      // La tabla aún no existe: falta correr la migración
      if (error.code === '42P01' || /fixed_extras/.test(error.message ?? '')) return notify('Falta activar las clases fijas en la base (migración 0007).', 'error')
      return notify(friendlyError(error), 'error')
    }
    notify(form.id ? 'Clase actualizada' : `${name} agregada: aparecerá en tu calendario`)
    onSaved()
  }

  return (
    <Sheet
      title={form.id ? 'Editar clase fija' : 'Nueva clase fija'}
      subtitle="Se anota como actividad extra los días que vayas. Si un día no vas, no pasa nada."
      onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn dc-cta" onClick={save} disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button></>}
    >
      <div className="stack" style={{ gap: 16 }}>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {['Box', 'Taller de fútbol', 'Yoga', 'Crossfit', ...EXTRA_PRESETS.filter((p) => p !== 'Fútbol')].slice(0, 10).map((p) => (
            <button type="button" key={p} className={`chip ${form.name === p ? 'on' : ''}`} onClick={() => set({ name: p })}>{p}</button>
          ))}
        </div>
        <label className="field">
          <span className="label">Clase o deporte</span>
          <input className="input" value={form.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} placeholder="Ej: Box" />
        </label>
        <div className="field">
          <span className="label">Días</span>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {WEEK_ORDER.map((d) => (
              <button type="button" key={d} className={`chip day-chip ${form.weekdays.includes(d) ? 'on' : ''}`} onClick={() => toggleDay(d)}>{WEEKDAYS[d]}</button>
            ))}
          </div>
        </div>
        <label className="field">
          <span className="label">Duración (minutos)</span>
          <input className="input" inputMode="numeric" value={form.minutes} onChange={(e) => set({ minutes: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="Opcional (ej: 60)" />
        </label>
      </div>
    </Sheet>
  )
}

export function FixedExtrasHelp({ onClose }) {
  return (
    <Sheet title="Clases y deportes fijos" subtitle="Para lo que haces fuera de tus rutinas, con días fijos." onClose={onClose} footer={<button className="btn dc-cta" onClick={onClose}>Listo</button>}>
      <ol className="help-steps">
        <li><span className="help-num">1</span><div><b>Agrégala una vez.</b><p>Ponle nombre (Box, Taller de fútbol…), los días y, si quieres, cuánto dura.</p></div></li>
        <li><span className="help-num">2</span><div><b>Aparece en tu calendario.</b><p>Los días que toca la verás en el panel del día, en Extras, con un botón <b>Fui</b>.</p></div></li>
        <li><span className="help-num">3</span><div><b>Un toque y queda anotada.</b><p>Se guarda como actividad extra: suma +5 % a tu mes (hasta +10 %) y salva tu racha si ese día no alcanzaste la rutina.</p></div></li>
        <li><span className="help-num">4</span><div><b>Si no vas, no resta.</b><p>No es una rutina: no baja tu cumplimiento ni corta tu racha. Es un bonus.</p></div></li>
      </ol>
      <div className="help-tips">
        <p><b>¿Fuiste otro día?</b> Anótala igual con "Anotar" en Extras: cuenta lo mismo.</p>
      </div>
    </Sheet>
  )
}
