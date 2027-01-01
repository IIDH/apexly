import { useRef, useState } from 'react'
import { fmtRest, rememberRest, restFor, restTimer } from '../lib/restTimer'
import { IconCheck } from './Icons'
import { RestPicker, primeAudio } from './RestTimer'
import SetLog from './SetLog'
import { baseText, goalText, isEmptySet, suggestSet } from '../lib/exercises'

/**
 * Ejercicio con series: cada toque suma una serie y el cuadro muestra cuántas
 * llevas (como una burbuja de notificación). En la última se marca ✓.
 * Mantener presionado resta una serie; tocar un ejercicio terminado lo desmarca.
 * setsDone: series hechas si está a medias; onSets(n) las guarda.
 *
 * log (solo si el ejercicio anota kilos, reps, tiempo o distancia):
 *   { today: Map serie → valores, last: última sesión, record: serie récord de hoy, save(no, v), open, onOpen(abierto, siguiente) }
 * Ahí tocar un ejercicio terminado abre sus series en vez de desmarcarlo, para
 * no perder lo anotado por un toque de más.
 */
export default function SetCheckRow({ item, checked, setsDone = 0, editable, missed, onToggle, onSets, log = null, restOn = false }) {
  const sets = item.sets || 1
  const [draft, setDraft] = useState(null) // ajuste de la próxima serie: { no, value }
  const count = checked ? sets : Math.min(setsDone, sets)
  const press = useRef({ timer: null, long: false })
  const [picking, setPicking] = useState(null) // serie recién terminada, esperando que elija el descanso

  const proposal = (no) => (draft?.no === no ? draft.value : suggestSet(no, log.today, log.last, item))

  const buzz = (p) => navigator.vibrate?.(p)

  function tap() {
    if (press.current.long) {
      press.current.long = false
      return
    }
    if (!editable) return
    primeAudio()
    if (checked && log) return log.onOpen(!log.open)
    if (checked) {
      restTimer.cancelFor(item.id)
      return onToggle()
    }
    const next = count + 1
    if (log) {
      const value = proposal(next)
      if (!isEmptySet(value)) log.save(next, value)
      setDraft(null)
      log.onOpen(next < sets, true)
    }
    if (next >= sets) {
      buzz([30, 60, 30])
      restTimer.cancelFor(item.id) // después de la última serie no hay descanso
      onToggle()
    } else {
      buzz(20)
      onSets(next)
      if (restOn) {
        const seconds = restFor(item)
        if (seconds) restTimer.start({ itemId: item.id, itemName: item.name, setNo: next, sets, seconds })
        else setPicking(next)
      }
    }
  }

  // Mantener presionado: resta una serie (para corregir un toque de más)
  function startPress() {
    if (!editable || count === 0) return
    press.current.timer = setTimeout(() => {
      press.current.long = true
      buzz(40)
      undo()
    }, 550)
  }
  function undo() {
    if (checked) onToggle()
    restTimer.cancelFor(item.id)
    onSets(count - 1)
    if (log) {
      if (log.today?.has(count)) log.save(count, null)
      setDraft(null)
      log.onOpen(true)
    }
  }
  const endPress = () => clearTimeout(press.current.timer)

  const counting = count > 0 && !checked
  const rest = restOn ? restFor(item) : 0
  const base = baseText(item)
  const goal = [goalText(item), base].filter(Boolean).join(' · ')
  const row = (
    <button
      type="button"
      className={`check-row set-row ${checked ? 'checked' : ''} ${!editable ? 'readonly' : ''} ${missed ? 'missed' : ''}`}
      onClick={tap}
      onPointerDown={startPress}
      onPointerUp={endPress}
      onPointerLeave={endPress}
      onPointerCancel={endPress}
      onContextMenu={(e) => e.preventDefault()}
      disabled={!editable}
      aria-label={`${item.name}: ${checked ? 'completo' : `serie ${count} de ${sets}`}. ${checked && log ? 'Toca para ver sus series.' : 'Toca para sumar una serie.'}`}
    >
      <span className={`check-box ${counting ? 'counting' : ''}`} aria-hidden="true">
        {checked ? <IconCheck size={14} /> : counting ? <b key={count} className="set-badge num">{count}</b> : null}
      </span>
      <span style={{ minWidth: 0 }}>
        <span className="check-name">{item.name}</span>
        <span className="check-detail">
          {counting ? <b className="set-progress">{count} de {sets} series</b> : item.sets ? `${sets} series` : ''}{goal ? `${!item.sets ? '' : goalText(item) ? ' × ' : ' · '}${goal}` : ''}
          {restOn && item.sets > 0 && (
            <>
              {' · '}
              <span
                className="set-rest"
                role="button"
                tabIndex={editable ? 0 : -1}
                title="Cambiar el descanso de este ejercicio"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  if (editable) setPicking('edit')
                }}
                onKeyDown={(e) => {
                  if (editable && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault()
                    e.stopPropagation()
                    setPicking('edit')
                  }
                }}
              >
                ⏱ {rest ? fmtRest(rest) : 'elige descanso'}
              </span>
            </>
          )}
          {item.detail ? `${item.sets || goal ? ' · ' : ''}${item.detail}` : ''}
        </span>
      </span>
    </button>
  )
  return (
    <>
    {log ? (
      <div className={`log-item ${log.open && editable ? 'open' : ''}`}>
        {row}
        <SetLog
          item={item}
          count={count}
          sets={sets}
          today={log.today}
          last={log.last}
          record={log.record}
          next={checked ? null : proposal(count + 1)}
          editable={editable}
          open={log.open}
          onToggle={() => log.onOpen(!log.open)}
          onNext={(value) => setDraft({ no: count + 1, value })}
          onSave={log.save}
          onUndo={undo}
        />
      </div>
    ) : row}
    {picking != null && (
      <RestPicker
        itemName={item.name}
        current={restFor(item)}
        onClose={() => setPicking(null)}
        onPick={(seconds) => {
          rememberRest(item.id, seconds)
          const running = restTimer.get()
          if (picking !== 'edit') restTimer.start({ itemId: item.id, itemName: item.name, setNo: picking, sets, seconds })
          // Si ya corría el descanso de este ejercicio, se reinicia con el tiempo nuevo
          else if (running && !running.done && running.itemId === item.id) restTimer.start({ ...running, seconds })
          setPicking(null)
        }}
      />
    )}
    </>
  )
}
