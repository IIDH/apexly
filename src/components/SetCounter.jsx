import { useEffect, useRef, useState } from 'react'
import { fmtRest, rememberRest, restFor, restTimer } from '../lib/restTimer'
import { IconCheck } from './Icons'
import { RestPicker, primeAudio } from './RestTimer'

// El avance de series vive en el teléfono (localStorage): es del momento del
// entrenamiento. Lo que queda guardado en la base es el ejercicio completado.
const key = (itemId, iso) => `apexly:sets:${itemId}|${iso}`
const read = (itemId, iso) => {
  try {
    return Number(localStorage.getItem(key(itemId, iso))) || 0
  } catch {
    return 0
  }
}
const write = (itemId, iso, n) => {
  try {
    n > 0 ? localStorage.setItem(key(itemId, iso), String(n)) : localStorage.removeItem(key(itemId, iso))
  } catch {
    /* sin almacenamiento: el contador funciona igual mientras la pantalla esté abierta */
  }
}

/**
 * Ejercicio con series: cada toque suma una serie y el cuadro muestra cuántas
 * llevas (como una burbuja de notificación). En la última se marca ✓.
 * Mantener presionado resta una serie; tocar un ejercicio terminado lo desmarca.
 */
export default function SetCheckRow({ item, iso, checked, editable, missed, onToggle, restOn = false }) {
  const sets = item.sets
  const [count, setCount] = useState(() => (checked ? sets : Math.min(read(item.id, iso), sets)))
  const press = useRef({ timer: null, long: false })
  const [picking, setPicking] = useState(null) // serie recién terminada, esperando que elija el descanso

  // Si el ejercicio se marca o desmarca desde otro lado, el contador lo sigue
  useEffect(() => {
    if (checked) setCount(sets)
    else setCount((c) => (c >= sets ? 0 : c))
  }, [checked, sets])
  useEffect(() => { write(item.id, iso, checked ? 0 : count) }, [item.id, iso, count, checked])

  const buzz = (p) => navigator.vibrate?.(p)

  function tap() {
    if (press.current.long) {
      press.current.long = false
      return
    }
    if (!editable) return
    primeAudio()
    if (checked) {
      setCount(0)
      restTimer.cancelFor(item.id)
      return onToggle()
    }
    const next = count + 1
    setCount(next)
    if (next >= sets) {
      buzz([30, 60, 30])
      restTimer.cancelFor(item.id) // después de la última serie no hay descanso
      onToggle()
    } else {
      buzz(20)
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
      if (checked) onToggle()
      restTimer.cancelFor(item.id)
      setCount((c) => Math.max(c - 1, 0))
    }, 550)
  }
  const endPress = () => clearTimeout(press.current.timer)

  const counting = count > 0 && !checked
  const rest = restOn ? restFor(item) : 0
  return (
    <>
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
      aria-label={`${item.name}: ${checked ? 'completo' : `serie ${count} de ${sets}`}. Toca para sumar una serie.`}
    >
      <span className={`check-box ${counting ? 'counting' : ''}`} aria-hidden="true">
        {checked ? <IconCheck size={14} /> : counting ? <b key={count} className="set-badge num">{count}</b> : null}
      </span>
      <span style={{ minWidth: 0 }}>
        <span className="check-name">{item.name}</span>
        <span className="check-detail">
          {counting ? <b className="set-progress">{count} de {sets} series</b> : `${sets} series`}
          {restOn && (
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
          {item.detail ? ` · ${item.detail}` : ''}
        </span>
      </span>
    </button>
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
