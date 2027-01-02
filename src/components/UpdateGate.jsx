import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { checkVersion, reinstallApp, updateApp } from '../lib/version'
import { restTimer } from '../lib/restTimer'
import { IconInfo } from './Icons'

const CHECK_EVERY = 15 * 60_000 // con la app abierta
const QUIET = 30_000 // sin tocar la pantalla
const TRIED = 'apexly:update' // ya se intentó actualizar en esta sesión

const tried = {
  get: () => { try { return sessionStorage.getItem(TRIED) === '1' } catch { return false } },
  set: (on) => { try { on ? sessionStorage.setItem(TRIED, '1') : sessionStorage.removeItem(TRIED) } catch { /* sin almacenamiento */ } }
}

/** Algo que se perdería o molestaría al recargar: descanso, ventana o formulario abierto, o alguien tocando la pantalla. */
function isBusy(lastTouch) {
  const rest = restTimer.get()
  if (rest && !rest.done && rest.endsAt > Date.now()) return true
  if (document.querySelector('[aria-modal="true"], form.side-form, form.extra-form')) return true
  if (document.activeElement?.matches('input, textarea, select')) return true
  return Date.now() - lastTouch < QUIET
}

/**
 * Actualización obligatoria: si hay una versión más nueva, tapa la app hasta
 * actualizar. Sin conexión no aparece. Solo si la actualización falla deja
 * seguir usando la app, para que nadie quede encerrado.
 */
export default function UpdateGate() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(tried.get)
  const button = useRef(null)

  useEffect(() => {
    let alive = true
    let old = false
    let lastTouch = 0
    const show = () => {
      if (alive && old && document.visibilityState === 'visible' && !isBusy(lastTouch)) setOpen(true)
    }
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      const status = await checkVersion()
      if (status === 'unknown') return
      old = status === 'old'
      if (!old) tried.set(false)
      show()
    }
    const touch = () => { lastTouch = Date.now() }
    check()
    const checking = setInterval(check, CHECK_EVERY)
    const waiting = setInterval(show, 3000) // espera a que se desocupe
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    window.addEventListener('pointerdown', touch, true)
    window.addEventListener('keydown', touch, true)
    return () => {
      alive = false
      clearInterval(checking)
      clearInterval(waiting)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', check)
      window.removeEventListener('pointerdown', touch, true)
      window.removeEventListener('keydown', touch, true)
    }
  }, [])

  const [skipped, setSkipped] = useState(false) // hasta volver a abrir la app
  const visible = open && !skipped

  // Lo de atrás queda fuera del alcance del teclado y del lector de pantalla
  useEffect(() => {
    if (!visible) return
    const root = document.getElementById('root')
    root.inert = true
    button.current?.focus()
    return () => { root.inert = false }
  }, [visible])

  async function update() {
    setBusy(true)
    try {
      // Si ya se intentó y sigue la anterior, se descarga todo de nuevo
      const again = tried.get()
      tried.set(true)
      await (again ? reinstallApp() : updateApp())
    } catch {
      setBusy(false)
      setFailed(true)
    }
  }

  if (!visible) return null
  return createPortal(
    <div className="modal-backdrop update-backdrop">
      <div className="modal card confirm-card dc-rise" role="alertdialog" aria-modal="true" aria-labelledby="update-title" aria-describedby="update-msg">
        <div className="confirm-icon"><IconInfo size={22} /></div>
        <h2 id="update-title" style={{ fontSize: 20, marginTop: 16 }}>Actualiza Apexly para seguir</h2>
        <div id="update-msg" className="confirm-msg" role="status">
          {failed && !busy
            ? 'No se pudo completar la actualización. Revisa tu conexión e intenta de nuevo.'
            : 'Hay una versión nueva. Toma unos segundos y no pierdes tu sesión ni lo que ya anotaste.'}
        </div>
        <div className="row" style={{ marginTop: 22, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {failed && !busy && <button type="button" className="btn btn-ghost" onClick={() => setSkipped(true)}>Seguir por ahora</button>}
          <button ref={button} type="button" className="btn dc-cta" onClick={update} disabled={busy}>
            {busy ? 'Actualizando…' : failed ? 'Intentar de nuevo' : 'Actualizar ahora'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
