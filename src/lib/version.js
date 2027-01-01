// Versión de la app: cada compilación lleva su fecha y su commit (ver
// vite.config.js) y publica los mismos datos en /version.json. Si no
// coinciden, este teléfono todavía está usando una versión anterior.
/* global __APP_BUILD__ */
export const BUILD = __APP_BUILD__ // { builtAt, commit }

/** 'ok' (al día) | 'old' (hay una más nueva) | 'unknown' (sin conexión). */
export async function checkVersion() {
  try {
    const res = await fetch('/version.json', { cache: 'no-store' })
    if (!res.ok) return 'unknown'
    const latest = await res.json()
    return latest.builtAt === BUILD.builtAt ? 'ok' : 'old'
  } catch {
    return 'unknown'
  }
}

/** Descarga la versión nueva y recarga cuando quedó instalada. */
export async function updateApp() {
  const reload = () => window.location.reload()
  const reg = await navigator.serviceWorker?.getRegistration()
  if (!reg) return reload()
  await reg.update()
  const next = reg.installing ?? reg.waiting
  if (!next) return reload() // ya estaba descargada: solo faltaba recargar
  await new Promise((done, fail) => {
    const check = () => {
      if (next.state === 'activated') done()
      if (next.state === 'redundant') fail(new Error('No se pudo instalar la versión nueva'))
    }
    next.addEventListener('statechange', check)
    check()
  })
  reload()
}
