import { useEffect, useRef, useState } from 'react'
import { REST_MAX, REST_MIN, REST_OPTIONS, fmtRest, rememberRest, restTimer, useRestTimer } from '../lib/restTimer'
import { IconInfo, IconX } from './Icons'
import Sheet from './Sheet'

// ---------------------------------------------------------------- sonido (se habilita con el primer toque)
let audio = null
export function primeAudio() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)()
    if (audio.state === 'suspended') audio.resume()
  } catch {
    /* sin audio: queda la vibración */
  }
}
function beep(times = 3) {
  if (!audio) return
  try {
    for (let i = 0; i < times; i++) {
      const t = audio.currentTime + i * 0.22
      const o = audio.createOscillator()
      const g = audio.createGain()
      o.frequency.value = i === times - 1 ? 1320 : 880
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
      o.connect(g).connect(audio.destination)
      o.start(t)
      o.stop(t + 0.2)
    }
  } catch {
    /* nada */
  }
}

// Mantiene la pantalla encendida mientras corre el descanso
function useWakeLock(active) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return
    let lock = null
    let alive = true
    const get = () => navigator.wakeLock.request('screen').then((l) => { if (alive) lock = l; else l.release() }).catch(() => {})
    const onVis = () => document.visibilityState === 'visible' && get()
    get()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVis)
      lock?.release().catch(() => {})
    }
  }, [active])
}

// ---------------------------------------------------------------- temporizador flotante
export default function RestTimer() {
  const t = useRestTimer()
  const [now, setNow] = useState(Date.now())
  const [picking, setPicking] = useState(false)
  const [help, setHelp] = useState(false)
  const warned = useRef(null)
  const press = useRef({ timer: null, long: false })
  const running = !!t && !t.done

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [running])

  const left = t ? (t.endsAt - now) / 1000 : 0
  useEffect(() => {
    if (!running) return
    if (left <= 3.2 && left > 0 && warned.current !== t.endsAt) {
      warned.current = t.endsAt
      navigator.vibrate?.(60)
    }
    if (left <= 0) {
      navigator.vibrate?.([220, 90, 220, 90, 320])
      beep()
      restTimer.finish()
    }
  }, [left, running, t])

  // Terminado: muestra "¡A la serie N!" unos segundos y se va solo
  useEffect(() => {
    if (!t?.done) return
    const id = setTimeout(() => restTimer.stop(), 4000)
    return () => clearTimeout(id)
  }, [t?.done, t?.endsAt])

  useWakeLock(running)

  if (!t) return null
  const frac = t.done ? 0 : Math.min(Math.max(left / t.total, 0), 1)
  const R = 21
  const C = 2 * Math.PI * R

  // Mantener presionado el anillo: cambiar el descanso de este ejercicio
  const startPress = () => {
    press.current.timer = setTimeout(() => {
      press.current.long = true
      navigator.vibrate?.(40)
      setPicking(true)
    }, 550)
  }
  const endPress = () => clearTimeout(press.current.timer)

  return (
    <>
      <div className={`rest-timer ${t.done ? 'done' : ''} ${left <= 3.2 && running ? 'ending' : ''}`} role="timer" aria-live="polite">
        <button
          type="button"
          className="rest-ring"
          onPointerDown={startPress}
          onPointerUp={endPress}
          onPointerLeave={endPress}
          onPointerCancel={endPress}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => {
            if (press.current.long) return (press.current.long = false)
            if (!t.done) setPicking(true)
          }}
          aria-label="Cambiar el tiempo de descanso de este ejercicio"
          title="Toca para cambiar el tiempo"
        >
          <svg viewBox="0 0 50 50" aria-hidden="true">
            <circle cx="25" cy="25" r={R} className="rest-ring-track" />
            <circle cx="25" cy="25" r={R} className="rest-ring-bar" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
          </svg>
          <b className="num">{t.done ? '✓' : fmtRest(left)}</b>
        </button>
        <div className="rest-info">
          {t.done ? (
            <><b>¡A la serie {Math.min(t.setNo + 1, t.sets)}!</b><span>{t.itemName}</span></>
          ) : (
            <><b className="row" style={{ gap: 8 }}>Descanso <button type="button" className="rest-change" onClick={() => setPicking(true)}>Cambiar tiempo</button></b><span>{t.itemName} · serie {t.setNo + 1} de {t.sets} a continuación</span></>
          )}
        </div>
        {!t.done && (
          <div className="rest-actions">
            <button type="button" className="rest-btn" onClick={() => restTimer.add(-15)} aria-label="Quitar 15 segundos">−15</button>
            <button type="button" className="rest-btn" onClick={() => restTimer.add(15)} aria-label="Sumar 15 segundos">+15</button>
            <button type="button" className="rest-btn primary" onClick={() => restTimer.stop()}>Saltar</button>
          </div>
        )}
        <button type="button" className="rest-mini" onClick={() => setHelp(true)} aria-label="Cómo funciona el descanso"><IconInfo size={15} /></button>
        {t.done && <button type="button" className="rest-mini" onClick={() => restTimer.stop()} aria-label="Cerrar"><IconX size={15} /></button>}
      </div>
      {picking && (
        <RestPicker
          itemName={t.itemName}
          current={t.seconds}
          onClose={() => setPicking(false)}
          onPick={(s) => {
            rememberRest(t.itemId, s)
            restTimer.start({ ...t, seconds: s })
            setPicking(false)
          }}
        />
      )}
      {help && <RestHelp onClose={() => setHelp(false)} />}
    </>
  )
}

// ---------------------------------------------------------------- elegir el descanso de un ejercicio
/** Minutos o segundos con − y +; también se puede tocar el número y escribirlo. */
function TimeStep({ unit, value, text, max, step, canDown, canUp, onBump, onType }) {
  const [typing, setTyping] = useState(null) // lo que se está escribiendo (null = mostrar el valor)
  return (
    <div className="log-step">
      <button type="button" onClick={() => onBump(-step)} disabled={!canDown} aria-label={`Bajar ${unit}`}>−</button>
      <label>
        <input
          inputMode="numeric"
          value={typing ?? text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const raw = e.target.value.replace(/\D/g, '').slice(0, 2)
            setTyping(raw)
            onType(Math.min(Number(raw) || 0, max) - value)
          }}
          onBlur={() => setTyping(null)}
          aria-label={unit}
        />
        <span>{unit}</span>
      </label>
      <button type="button" onClick={() => onBump(step)} disabled={!canUp} aria-label={`Subir ${unit}`}>+</button>
    </div>
  )
}

export function RestPicker({ itemName, current, onPick, onClose }) {
  const [total, setTotal] = useState(current || 120)
  const min = Math.floor(total / 60)
  const sec = total % 60
  // Los botones saltan al múltiplo siguiente y pasan solos de 2:45 a 3:00
  const bump = (delta) => {
    const size = Math.abs(delta)
    const next = size === 60 ? total + delta : (delta > 0 ? Math.floor(total / size) + 1 : Math.ceil(total / size) - 1) * size
    setTotal(Math.min(Math.max(next, REST_MIN), REST_MAX))
  }
  const limits = { canDown: total > REST_MIN, canUp: total < REST_MAX, onBump: bump }
  const valid = total >= REST_MIN && total <= REST_MAX
  return (
    <Sheet
      title={`Descanso para ${itemName}`}
      subtitle="Se usará en cada serie de este ejercicio. Si te equivocas, toca el reloj o el tiempo bajo el ejercicio para cambiarlo."
      onClose={onClose}
    >
      <div className="rest-options">
        {REST_OPTIONS.map((s) => (
          <button key={s} type="button" className={`rest-option ${current === s ? 'on' : ''}`} onClick={() => onPick(s)}>{fmtRest(s)}</button>
        ))}
      </div>
      <div className="rest-custom">
        <span className="label">Otro tiempo</span>
        <div className="log-steps">
          <TimeStep unit="minutos" value={min} text={String(min)} max={15} step={60} {...limits} onType={(d) => setTotal(total + d * 60)} />
          <TimeStep unit="segundos" value={sec} text={String(sec).padStart(2, '0')} max={59} step={15} {...limits} onType={(d) => setTotal(total + d)} />
        </div>
        <button type="button" className="btn dc-cta" disabled={!valid} onClick={() => onPick(total)}>Usar {fmtRest(total)}</button>
        <p className="muted">{valid ? 'Toca un número para escribirlo.' : 'Elige entre 10 segundos y 15 minutos.'}</p>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------- instrucciones
export function RestHelp({ onClose, intro = false }) {
  return (
    <Sheet
      title={intro ? 'Descanso entre series activado' : 'Cómo usar las series y el descanso'}
      subtitle={intro ? 'Así funciona, en 20 segundos.' : null}
      onClose={onClose}
      footer={<button className="btn dc-cta" onClick={onClose}>{intro ? '¡Entendido, a entrenar!' : 'Listo'}</button>}
    >
      <ol className="help-steps">
        <li><span className="help-num">1</span><div><b>Toca el ejercicio al terminar cada serie.</b><p>La burbuja cuenta las series que llevas. En la última, el ejercicio se marca ✓ solo.</p></div></li>
        <li><span className="help-num">2</span><div><b>El descanso parte solo.</b><p>Con ⏱ Descanso encendido en la rutina, cada serie inicia la cuenta regresiva. Después de la última serie no hay descanso.</p></div></li>
        <li><span className="help-num">3</span><div><b>Elige el tiempo una sola vez.</b><p>La primera vez te pregunta cuánto descansar en ese ejercicio y lo recuerda. También puedes dejarlo fijo en la rutina, junto a las series.</p></div></li>
        <li><span className="help-num">4</span><div><b>Ajusta sobre la marcha.</b><p><b>−15 / +15</b> cambian solo el descanso de ahora y <b>Saltar</b> lo termina. ¿Elegiste mal el tiempo? <b>Toca el reloj</b> (o “Cambiar tiempo”) y el descanso se reinicia con el nuevo, que queda guardado para ese ejercicio. Fuera del descanso, toca el <b>⏱</b> bajo el ejercicio.</p></div></li>
        <li><span className="help-num">5</span><div><b>Te avisa al terminar.</b><p>Vibra suave a los 3 segundos y fuerte con un pitido al final. La pantalla se mantiene encendida mientras corre.</p></div></li>
      </ol>
      <div className="help-tips">
        <p><b>¿Te equivocaste de serie?</b> Mantén presionado el ejercicio para restar una.</p>
        <p><b>¿Anotas kilos o repeticiones?</b> Se propone lo de la última vez: ajústalo con − y + antes de tocar. Toca una serie hecha para corregirla.</p>
        <p><b>Ojo:</b> si bloqueas el teléfono o cambias de app, el aviso puede no sonar, pero el tiempo sigue bien al volver.</p>
      </div>
    </Sheet>
  )
}
