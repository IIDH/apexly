import { useEffect, useState } from 'react'
import { useApp } from '../context/AppContext'
import { BUILD, checkVersion, updateApp } from '../lib/version'

const date = new Date(BUILD.builtAt).toLocaleString('es-CL', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const NOTE = { checking: 'Comprobando…', ok: 'Tienes la última versión.', old: 'Hay una versión más nueva.', unknown: 'No se pudo comprobar si hay una más nueva.' }

/** Fila de Ajustes: qué versión usa este teléfono y si es la última. */
export default function VersionRow() {
  const { notify } = useApp()
  const [status, setStatus] = useState('checking')
  const [busy, setBusy] = useState(false)

  // También al volver a la app, que puede llevar días abierta
  useEffect(() => {
    let alive = true
    const check = () => {
      if (document.visibilityState === 'visible') checkVersion().then((s) => alive && setStatus(s))
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  async function update() {
    setBusy(true)
    try {
      await updateApp()
    } catch {
      setBusy(false)
      notify('No se pudo actualizar. Revisa tu conexión e intenta de nuevo.', 'error')
    }
  }

  return (
    <div className="list-row" style={{ gridTemplateColumns: '1fr auto' }}>
      <div>
        <div>Versión</div>
        <div className="muted" style={{ fontSize: 12 }}>{date}{BUILD.commit ? ` · ${BUILD.commit}` : ''}</div>
        <div className="muted" style={{ fontSize: 12 }} role="status">{NOTE[status]}</div>
      </div>
      {status === 'ok' && <span className="badge badge-ok">Al día</span>}
      {status === 'old' && <button type="button" className="btn dc-cta btn-sm" onClick={update} disabled={busy}>{busy ? 'Actualizando…' : 'Actualizar'}</button>}
    </div>
  )
}
