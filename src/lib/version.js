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
    setTimeout(() => fail(new Error('La descarga tardó demasiado')), 45_000)
    const check = () => {
      if (next.state === 'activated') done()
      if (next.state === 'redundant') fail(new Error('No se pudo instalar la versión nueva'))
    }
    next.addEventListener('statechange', check)
    check()
  })
  reload()
}

/** Borra la copia guardada de la app (no los datos ni la sesión) y la descarga de nuevo. */
export async function reinstallApp() {
  // Sin conexión no se borra: esa copia es lo único que hay para abrir la app
  if ((await checkVersion()) === 'unknown') throw new Error('Sin conexión')
  const regs = (await navigator.serviceWorker?.getRegistrations()) ?? []
  await Promise.all(regs.map((r) => r.unregister()))
  if (window.caches) await Promise.all((await caches.keys()).map((k) => caches.delete(k)))
  window.location.reload()
}
