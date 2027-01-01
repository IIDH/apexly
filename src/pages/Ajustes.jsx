import { useEffect, useState } from 'react'
import PageHead from '../components/PageHead'
import { DataCard, MfaCard } from '../components/SecuritySettings'
import VersionRow from '../components/VersionRow'
import { IconDownload, IconLogout } from '../components/Icons'
import { useApp } from '../context/AppContext'
import { friendlyError } from '../lib/format'
import { supabase } from '../lib/supabase'

let deferredPrompt = null
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e
  })
}

export default function Ajustes() {
  const { user, profile, reloadProfile, notify, theme, toggleTheme } = useApp()
  const [name, setName] = useState('')
  const [since, setSince] = useState('')
  const [canInstall, setCanInstall] = useState(Boolean(deferredPrompt))
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches

  useEffect(() => {
    setName(profile?.full_name ?? '')
    setSince(profile?.training_since ? String(profile.training_since) : '')
  }, [profile])

  useEffect(() => {
    const onPrompt = () => setCanInstall(true)
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  async function save(e) {
    e.preventDefault()
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Santiago'
    const base = { id: user.id, full_name: name.trim() || null, timezone }
    // "training_since" solo se envía si se usa (así funciona aunque falte la migración 0008)
    const sinceVal = since ? Number(since) : null
    const touched = sinceVal !== (profile?.training_since ?? null)
    let { error } = await supabase.from('profiles').upsert(touched ? { ...base, training_since: sinceVal } : base)
    if (error && touched && (error.code === 'PGRST204' || error.code === '42703')) {
      ;({ error } = await supabase.from('profiles').upsert(base))
      if (!error) notify('Falta correr la migración 0008 para guardar "Entreno desde"', 'error')
    }
    if (error) return notify(friendlyError(error), 'error')
    notify('Ajustes guardados')
    reloadProfile()
  }

  async function install() {
    if (!deferredPrompt) return
    deferredPrompt.prompt()
    await deferredPrompt.userChoice
    deferredPrompt = null
    setCanInstall(false)
  }

  return (
    <>
      <PageHead eyebrow="Ajustes" title="Tu" accent="cuenta" />
      <div className="grid grid-2 dc-rise" style={{ alignItems: 'start' }}>
        <form className="card" onSubmit={save}>
          <h3 className="card-title">Perfil</h3>
          <p className="card-sub" style={{ marginBottom: 18 }}>{user?.email}</p>
          <div className="stack" style={{ gap: 14 }}>
            <label className="field">
              <span className="label">Nombre</span>
              <input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" />
            </label>
            <label className="field">
              <span className="label">Entreno desde</span>
              <select className="input" value={since} onChange={(e) => setSince(e.target.value)}>
                <option value="">Sin indicar</option>
                {Array.from({ length: new Date().getFullYear() - 1959 }, (_, i) => new Date().getFullYear() - i).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <span className="muted" style={{ fontSize: 12 }}>Aparece en tu póster para compartir como tus años de entreno. No cambia tu nivel: las cumbres se ganan mes a mes en Apexly.</span>
            </label>
            <button className="btn dc-cta">Guardar</button>
          </div>
        </form>

        <div className="card">
          <h3 className="card-title">App</h3>
          <div className="list" style={{ marginTop: 10 }}>
            <div className="list-row" style={{ gridTemplateColumns: '1fr auto' }}>
              <span>Tema</span>
              <button className="btn btn-ghost btn-sm" onClick={toggleTheme}>{theme === 'dark' ? 'Oscuro' : 'Claro'}</button>
            </div>
            <div className="list-row" style={{ gridTemplateColumns: '1fr auto' }}>
              <div>
                <div>Instalar Apexly</div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {standalone ? 'Ya estás usando la app instalada.' : canInstall ? 'Agrégala a tu pantalla de inicio.' : 'En iPhone: Compartir → "Agregar a inicio".'}
                </div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={install} disabled={!canInstall}><IconDownload size={14} /> Instalar</button>
            </div>
            <VersionRow />
            <div className="list-row" style={{ gridTemplateColumns: '1fr auto' }}>
              <span>Sesión</span>
              <button className="btn btn-danger btn-sm" onClick={() => supabase.auth.signOut()}><IconLogout size={14} /> Cerrar sesión</button>
            </div>
          </div>
        </div>

        <MfaCard />
        <DataCard />
      </div>
    </>
  )
}
