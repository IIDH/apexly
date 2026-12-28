import SetCheckRow from '../components/SetCounter'
import { useEffect, useMemo, useRef, useState } from 'react'
import ExtraSection from '../components/ExtraSection'
import PauseCard from '../components/PauseCard'
import StreakMountain from '../components/StreakMountain'
import { Link } from 'react-router-dom'
import { useCelebrate } from '../components/Celebration'
import { IconCheck, IconChevL, IconChevR, IconDumbbell, IconFlame, IconHistory, IconInfo, IconLock, IconPlus, IconTimer, IconX } from '../components/Icons'
import { RestHelp } from '../components/RestTimer'
import { markSeen, restEnabled, restTimer, seen, setRestEnabled } from '../lib/restTimer'
import PageHead from '../components/PageHead'
import { fmtSet, guessKind, lastSession, recordOn } from '../lib/exercises'
import { useApp } from '../context/AppContext'
import { useTraining } from '../context/TrainingContext'
import { pct } from '../lib/format'
import {
  WEEK_ORDER, WEEKDAYS, addDays, canEditDate, dayStats, dayStatus, daysInMonth, doneKey, streakNotice,
  PAUSE_REASONS, WEEKDAYS_LONG, extrasOn, fixedExtrasOn, fromISO, longDate, monthLabel, monthStart, shiftMonth
} from '../lib/training'

const STATUS_LABEL = { complete: 'Completo', partial: 'Incompleto', missed: 'No realizado', pending: 'Pendiente', planned: 'Programado', rest: 'Descanso', paused: 'En pausa', rescued: 'Salvado con actividad extra' }

export default function Calendario() {
  const { routines, extras, done, sets, marks, today, toggle, setProgress, progress, error } = useTraining()
  const [view, setView] = useState(() => ({ year: +today.slice(0, 4), month: +today.slice(5, 7) }))
  const [selected, setSelected] = useState(today)

  // En celular el panel del día queda arriba del calendario: llevarlo a la vista
  function selectDay(iso) {
    setSelected(iso)
    if (window.innerWidth <= 1000) document.getElementById('day-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  if (!routines) return <Loading />

  return (
    <>
      <PageHead eyebrow="Calendario" title="Tu camino a la" accent="cima" lead="Marca lo que entrenas cada día. Toca un día anterior para ver tu historial." />
      {error && <div className="alert alert-danger" style={{ marginBottom: 18 }}>{error}</div>}
      <div className="grid grid-main dc-rise" style={{ alignItems: 'start' }}>
        <div className="stack">
          <StreakCard progress={progress} routines={routines} />
          <PauseCard />
          <MonthCalendar view={view} setView={setView} selected={selected} setSelected={selectDay} routines={routines} extras={extras} marks={marks} today={today} />
        </div>
        <DayPanel iso={selected} routines={routines} extras={extras} done={done} sets={sets} marks={marks} today={today} toggle={toggle} setProgress={setProgress} onToday={() => { setSelected(today); setView({ year: +today.slice(0, 4), month: +today.slice(5, 7) }) }} />
      </div>
    </>
  )
}

function Loading() {
  return (
    <div className="grid grid-main">
      <div className="skeleton" style={{ height: 420 }} />
      <div className="skeleton" style={{ height: 320 }} />
    </div>
  )
}

// ------------------------------------------------------------ racha y nivel
// La racha se muestra como un ascenso a la montaña (ver StreakMountain)
function StreakCard({ progress, routines }) {
  return <StreakMountain progress={progress} routines={routines} />
}

// ------------------------------------------------------------ calendario mensual
function MonthCalendar({ view, setView, selected, setSelected, routines, extras, marks, today }) {
  const { fixedExtras } = useTraining()
  const cells = useMemo(() => {
    const first = monthStart(view.year, view.month)
    const lead = WEEK_ORDER.indexOf(fromISO(first).getDay())
    const out = Array.from({ length: lead }, () => null)
    const extraDays = new Map()
    for (const e of extras ?? []) extraDays.set(e.done_on, (extraDays.get(e.done_on) ?? 0) + 1)
    for (let d = 0; d < daysInMonth(view.year, view.month); d++) {
      const iso = addDays(first, d)
      const stats = dayStats(routines, marks, iso)
      out.push({ iso, day: d + 1, stats, status: dayStatus(stats, iso, today, extraDays.has(iso)), extras: extraDays.get(iso) ?? 0, fixed: fixedExtrasOn(fixedExtras, iso).length })
    }
    return out
  }, [view, routines, extras, marks, today, fixedExtras])

  return (
    <div className="card">
      <div className="card-head" style={{ marginBottom: 14 }}>
        <h3 className="card-title cal-title">{monthLabel(view)}</h3>
        <div className="month-picker">
          <button onClick={() => setView((v) => shiftMonth(v, -1))} aria-label="Mes anterior"><IconChevL size={18} /></button>
          <button onClick={() => setView((v) => shiftMonth(v, 1))} aria-label="Mes siguiente"><IconChevR size={18} /></button>
        </div>
      </div>
      <div className="cal-grid cal-head" aria-hidden="true">
        {WEEK_ORDER.map((d) => <span key={d}>{WEEKDAYS[d]}</span>)}
      </div>
      <div className="cal-grid" role="grid" aria-label={`Calendario de ${monthLabel(view)}`}>
        {cells.map((c, i) =>
          c ? (
            <button
              key={c.iso}
              className={`cal-day st-${c.status} ${c.iso === today ? 'is-today' : ''} ${c.iso === selected ? 'is-selected' : ''}`}
              onClick={() => setSelected(c.iso)}
              aria-label={`${longDate(c.iso)}: ${STATUS_LABEL[c.status]}${c.stats.total ? `, ${c.stats.done} de ${c.stats.total}` : ''}${c.extras ? `, ${c.extras} actividad${c.extras === 1 ? '' : 'es'} extra` : ''}`}
              aria-pressed={c.iso === selected}
            >
              {c.extras > 0 ? <span className="cal-extra" aria-hidden="true" /> : c.fixed > 0 && <span className="cal-extra planned" aria-hidden="true" />}
              {c.status === 'paused' && <span className="cal-pause" aria-hidden="true">{PAUSE_REASONS[c.stats.paused[0].pause.reason]?.emoji}</span>}
              <span className="cal-num">{c.day}</span>
              <span className="cal-dots">
                {c.stats.plan.slice(0, 3).map(({ routine }) => <i key={routine.id} style={{ background: routine.color }} />)}
              </span>
            </button>
          ) : <span key={`e${i}`} />
        )}
      </div>
      <div className="legend" style={{ marginTop: 16 }}>
        <span className="legend-item"><span className="cal-key st-complete" />Completo</span>
        <span className="legend-item"><span className="cal-key st-partial" />Incompleto</span>
        <span className="legend-item"><span className="cal-key st-missed" />No realizado</span>
        <span className="legend-item"><span className="cal-key is-today" />Hoy</span>
        <span className="legend-item"><span className="cal-key key-extra" />Actividad extra</span>
        {cells.some((c) => c?.fixed && !c.extras) && <span className="legend-item"><span className="cal-key key-extra planned" />Clase fija (opcional)</span>}
        {cells.some((c) => c?.status === 'paused') && <span className="legend-item"><span className="cal-key st-paused" />En pausa</span>}
        {cells.some((c) => c?.status === 'rescued') && <span className="legend-item"><span className="cal-key st-rescued" />Salvado con extra</span>}
      </div>
    </div>
  )
}

// ------------------------------------------------------------ panel del día
/** Aviso de un día incompleto: si ya cumple para la racha o qué falta y hasta cuándo. */
function StreakNotice({ notice }) {
  if (!notice) return null
  if (notice.kind !== 'risk') {
    return (
      <div className="alert alert-ok" style={{ fontSize: 13 }}>
        <IconFlame size={16} />
        <div>{notice.kind === 'kept' ? <><b>Racha asegurada este día.</b> Completa el resto para sumar más a tu mes.</> : <><b>Tu actividad extra salvó este día.</b> Lo que completes de la rutina igual suma a tu mes.</>}</div>
      </div>
    )
  }
  const { missing, deadline, lastDay } = notice
  const n = `${missing} ejercicio${missing === 1 ? '' : 's'}`
  const d = fromISO(deadline)
  return (
    <div className={`alert ${lastDay ? 'alert-warn' : 'alert-info'}`} style={{ fontSize: 13 }}>
      <IconFlame size={16} />
      {lastDay
        ? <div><b>Último día para salvar tu racha.</b> Marca {n} más hoy o anota un extra en este día.</div>
        : <div><b>Te falta{missing === 1 ? '' : 'n'} {n} para asegurar tu racha.</b> Puedes marcarlo{missing === 1 ? '' : 's'} hasta el {WEEKDAYS_LONG[d.getDay()]} {d.getDate()} o anotar un extra.</div>}
    </div>
  )
}

function DayPanel({ iso, routines, extras, done, sets, marks, today, toggle, setProgress, onToday }) {
  const celebrate = useCelebrate()
  const { exercises, logs, sessions, setLog, older, loadOlder } = useTraining()
  const { notify } = useApp()
  // La última serie se anota justo antes del ✓: el récord se mira con lo ya actualizado
  const latest = useRef(sessions)
  latest.current = sessions
  const stats = dayStats(routines, marks, iso)
  const notice = streakNotice(stats, iso, today, extrasOn(extras ?? [], iso).length > 0)
  const editable = canEditDate(iso, today)
  const isPast = iso < today
  const isFuture = iso > today
  const tag = iso === today ? 'Hoy' : isFuture ? 'Programado' : 'Historial'
  // Descanso entre series: interruptor por rutina (guardado en el teléfono)
  const [restOn, setRestOn] = useState({})
  const [help, setHelp] = useState(null) // null | 'intro' | 'info'
  const [tipSeen, setTipSeen] = useState(() => seen('sets'))
  const [logTip, setLogTip] = useState(() => !seen('log'))
  // Ejercicio con sus series abiertas: el que se toca o, si no, el primero sin terminar
  const [opened, setOpened] = useState({ iso: null, id: undefined })
  const loggable = stats.plan.flatMap((p) => p.items).filter((i) => i.exercise)
  const openId = opened.iso === iso && opened.id !== undefined ? opened.id : loggable.find((i) => !done.has(doneKey(i.id, iso)))?.id
  // Un día más antiguo que lo cargado al abrir: sus series se piden ahora
  const needsOlder = loggable.length > 0 && !!older.from && iso < older.from && older.status !== 'full'
  useEffect(() => {
    if (needsOlder && older.status === 'partial') loadOlder()
  }, [needsOlder, older.status, loadOlder])
  const canLogMore = exercises !== null && !loggable.length && stats.plan.some((p) => p.items.some((i) => guessKind(i.name)))
  const isRestOn = (id) => restOn[id] ?? restEnabled(id)
  function toggleRest(id) {
    const on = !isRestOn(id)
    setRestEnabled(id, on)
    setRestOn((m) => ({ ...m, [id]: on }))
    if (!on) restTimer.stop()
    // La primera vez que se activa, se explican los pasos
    if (on && !seen('rest')) {
      markSeen('rest')
      setHelp('intro')
    }
  }
  const hasSets = stats.plan.some(({ items }) => items.some((i) => i.sets > 0))

  async function onToggle(itemId) {
    const wasDone = done.has(doneKey(itemId, iso))
    const ok = await toggle(itemId, iso)
    const items = stats.plan.flatMap((p) => p.items)
    const item = items.find((i) => i.id === itemId)
    const record = ok && !wasDone && recordOn(latest.current, item, iso)
    if (ok && !wasDone && stats.done + 1 === stats.total) {
      celebrate({ kind: 'day', routineNames: stats.plan.map((p) => p.routine.name), records: items.filter((i) => recordOn(latest.current, i, iso)).map((i) => i.name) })
    } else if (record) notify(`🏆 ¡Nuevo récord en ${item.name}! ${fmtSet(record, item.exercise)}`)
  }

  return (
    <div id="day-panel" className="card side-form">
      <div className="card-head">
        <div style={{ minWidth: 0 }}>
          <span className={`badge ${iso === today ? 'badge-level' : ''}`}>{isPast && <IconHistory size={11} />}{tag}</span>
          <h3 className="card-title" style={{ marginTop: 8 }}>{longDate(iso)}</h3>
          {stats.total > 0 && <p className="card-sub">{stats.done} de {stats.total} ejercicios · {pct(stats.ratio)}</p>}
        </div>
        {iso !== today && <button className="btn btn-ghost btn-sm" onClick={onToday}>Ir a hoy</button>}
      </div>

      {stats.total > 0 && (
        <div className="progress" style={{ marginBottom: 16 }}>
          <span className={stats.done === stats.total ? 'ok' : ''} style={{ width: `${stats.ratio * 100}%`, ...(stats.done === stats.total ? { background: 'var(--ok)' } : {}) }} />
        </div>
      )}

      {!routines.length ? (
        <div className="empty" style={{ padding: '28px 8px' }}>
          <div className="empty-icon"><IconDumbbell size={24} /></div>
          <h3 style={{ fontSize: 18 }}>Crea tu primera rutina</h3>
          <p className="muted" style={{ fontSize: 14, margin: '8px 0 18px' }}>Asígnale los días de la semana y aparecerá aquí cada vez que toque.</p>
          <Link to="/rutinas?nueva=1" className="btn dc-cta"><IconPlus size={16} /> Nueva rutina</Link>
        </div>
      ) : !stats.plan.length && stats.paused.length ? (
        <div className="empty" style={{ padding: '28px 8px' }}>
          <div className="empty-icon" style={{ fontSize: 24 }}>{PAUSE_REASONS[stats.paused[0].pause.reason]?.emoji}</div>
          <h3 style={{ fontSize: 18 }}>Día en pausa</h3>
          <p className="muted" style={{ fontSize: 14, marginTop: 8 }}>{PAUSE_REASONS[stats.paused[0].pause.reason]?.label}: lo que tocaba hoy no cuenta para tu cumplimiento ni tu racha. Recupérate.</p>
        </div>
      ) : !stats.plan.length ? (
        <div className="empty" style={{ padding: '28px 8px' }}>
          <div className="empty-icon"><IconCheck size={24} /></div>
          <h3 style={{ fontSize: 18 }}>Día de descanso</h3>
          <p className="muted" style={{ fontSize: 14, marginTop: 8 }}>No hay rutinas programadas para este día. ¿Hiciste algo de deporte igual? Anótalo abajo como extra.</p>
        </div>
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          {!editable && (
            <div className="alert alert-info" style={{ fontSize: 13 }}>
              <IconLock size={16} />
              <div>{isFuture ? 'Aún no llega este día: así se verá tu checklist.' : 'Historial de solo lectura. Puedes marcar ejercicios de hoy y de los últimos 3 días.'}</div>
            </div>
          )}
          {needsOlder && (
            <div className="row muted" role="status" style={{ gap: 10, fontSize: 13 }}>
              {older.status === 'error'
                ? <>No se pudo cargar lo que anotaste ese día. <button type="button" className="btn btn-ghost btn-sm" onClick={loadOlder}>Reintentar</button></>
                : 'Cargando lo que anotaste ese día…'}
            </div>
          )}
          <StreakNotice notice={notice} />
          {editable && hasSets && !tipSeen && (
            <div className="sets-tip">
              <span aria-hidden="true">👆</span>
              <div><b>Toca el ejercicio al terminar cada serie</b> · mantén presionado para restar una. Activa <b>⏱ Descanso</b> para que el temporizador parta solo.</div>
              <button type="button" className="icon-mini" onClick={() => { markSeen('sets'); setTipSeen(true) }} aria-label="Entendido"><IconX size={13} /></button>
            </div>
          )}
          {editable && logTip && canLogMore && (
            <div className="sets-tip">
              <span aria-hidden="true">🏋️</span>
              <div><b>Ahora puedes anotar kilos y repeticiones.</b> <Link to="/rutinas">Edita tu rutina</Link> y toca “Anotar kilos y repeticiones”.</div>
              <button type="button" className="icon-mini" onClick={() => { markSeen('log'); setLogTip(false) }} aria-label="Entendido"><IconX size={13} /></button>
            </div>
          )}
          {stats.plan.map(({ routine, items }) => {
            const rDone = items.filter((i) => done.has(doneKey(i.id, iso))).length
            const withSets = items.some((i) => i.sets > 0)
            const rest = editable && withSets && isRestOn(routine.id)
            return (
              <div key={routine.id}>
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8, gap: 8 }}>
                  <div className="row" style={{ gap: 8, minWidth: 0 }}>
                    <span className="swatch" style={{ background: routine.color }} />
                    <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{routine.name}</b>
                  </div>
                  <div className="row" style={{ gap: 6, flex: 'none' }}>
                    {editable && withSets && (
                      <>
                        <button type="button" className={`rest-toggle ${rest ? 'on' : ''}`} onClick={() => toggleRest(routine.id)} aria-pressed={rest} title="Temporizador de descanso entre series">
                          <IconTimer size={14} /> Descanso
                        </button>
                        <button type="button" className="icon-mini" onClick={() => setHelp('info')} aria-label="Cómo funcionan las series y el descanso" title="Instrucciones"><IconInfo size={14} /></button>
                      </>
                    )}
                    <span className={`badge ${rDone === items.length ? 'badge-ok' : ''}`}>{rDone}/{items.length}</span>
                  </div>
                </div>
                <div className="checklist">
                  {items.map((item) => {
                    const checked = done.has(doneKey(item.id, iso))
                    return (
                      item.sets > 0 || item.exercise ? (
                        <SetCheckRow key={`${item.id}|${iso}`} item={item} checked={checked} setsDone={sets.get(doneKey(item.id, iso))?.sets} onSets={(n) => setProgress(item.id, iso, n, item.sets || 1)} log={item.exercise ? {
                          today: needsOlder ? undefined : logs.get(doneKey(item.id, iso)),
                          last: needsOlder ? null : lastSession(sessions, item, iso),
                          record: needsOlder ? null : recordOn(sessions, item, iso),
                          save: (no, value) => setLog(item.id, iso, no, value),
                          open: openId === item.id,
                          // Al terminar uno (undefined) se abre solo el siguiente
                          onOpen: (open, next) => setOpened({ iso, id: open ? item.id : next ? undefined : null })
                        } : null} editable={editable} missed={isPast && !editable && !checked} onToggle={() => onToggle(item.id)} restOn={editable && isRestOn(routine.id)} />
                      ) : (
                        <label key={item.id} className={`check-row ${checked ? 'checked' : ''} ${!editable ? 'readonly' : ''} ${isPast && !editable && !checked ? 'missed' : ''}`}>
                          <input type="checkbox" checked={checked} disabled={!editable} onChange={() => onToggle(item.id)} />
                          <span className="check-box" aria-hidden="true">{checked && <IconCheck size={14} />}</span>
                          <span style={{ minWidth: 0 }}>
                            <span className="check-name">{item.name}</span>
                            {item.detail && <span className="check-detail">{item.detail}</span>}
                          </span>
                        </label>
                      )
                    )
                  })}
                </div>
              </div>
            )
          })}
          {stats.paused.length > 0 && (
            <div className="alert alert-warn" style={{ fontSize: 13 }}>
              <span aria-hidden="true">{PAUSE_REASONS[stats.paused[0].pause.reason]?.emoji}</span>
              <div>En pausa hoy (no cuenta): {stats.paused.map((x) => x.item.name).join(', ')}.</div>
            </div>
          )}
          {stats.done === stats.total && (
            <div className="alert alert-ok"><IconCheck size={18} /><div><b>¡Éxito, lo lograste!</b> Completaste todo lo de este día.</div></div>
          )}
        </div>
      )}
      <ExtraSection iso={iso} today={today} extras={extras ?? []} />
      {help && <RestHelp intro={help === 'intro'} onClose={() => setHelp(null)} />}
    </div>
  )
}
