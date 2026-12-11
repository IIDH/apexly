import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { toBlob } from 'html-to-image'
import { MONTH_THRESHOLD, PEAK_LEVELS, climbState, levelAltitude } from '../lib/training'
import { pct } from '../lib/format'
import { IconFlame, IconLogo, IconX } from './Icons'
import { MountainArt } from './StreakMountain'

/*
 * Póster vertical (9:16) para historias. Pensado para leerse en 1 segundo:
 * título de nivel enorme, la misma montaña en relieve de la pantalla principal,
 * la racha como cifra protagonista y solo tres datos más. Siempre en modo noche.
 */
export function StoryPoster({ data, exporting = false }) {
  const { level, title, stars, weekly: w, current, totalDone, best, expedition, extras = [], since } = data
  const years = since ? new Date().getFullYear() - since : 0
  const cs = climbState(level, current?.ratio ?? null, Math.max(best, level))
  const apex = cs.atApex
  const now = new Date()
  const starTxt = stars ? ` ${'★'.repeat(Math.min(stars, 5))}` : ''

  const headline = level === 0 ? 'Campamento base' : title
  const weeks = w.lit ? (w.weeks || 1) : 0
  // La cifra protagonista: semanas seguidas; si aún no hay racha, días entrenados
  const hero = weeks ? { n: weeks, l: weeks === 1 ? 'semana seguida' : 'semanas seguidas' } : { n: w.totals.all, l: w.totals.all === 1 ? 'día entrenado' : 'días entrenados' }

  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const monthExtras = extras.filter((e) => e.done_on?.startsWith(ym)).length
  const progress = apex ? 1 : cs.frac
  const goal = apex
    ? cs.monthsAtTop ? `${cs.monthsAtTop + 1} meses en la cima` : 'Conquisté la montaña'
    : `Rumbo a ${cs.nextTitle}`

  const stats = [
    weeks ? { v: w.totals.all, l: 'días entrenados' } : { v: totalDone, l: 'ejercicios' },
    { v: current?.ratio != null ? pct(current.ratio) : '—', l: 'de mi mes' },
    monthExtras ? { v: monthExtras, l: monthExtras === 1 ? 'extra este mes' : 'extras este mes' } : { v: w.totals.month, l: 'días este mes' }
  ]

  return (
    <div className={`story ${apex ? 'is-apex' : ''} ${exporting ? 'story-export' : ''}`}>
      <div className="story-top">
        <span className="story-brand"><IconLogo size={22} /> apexly</span>
        <span className="story-chip">Expedición {expedition}{starTxt}</span>
      </div>

      <div className="story-hero">
        <span className="story-eyebrow">{level ? `Cumbre ${Math.min(level, PEAK_LEVELS.length)} · ${levelAltitude(level)}` : 'Rumbo a la primera cumbre'}</span>
        <h2 className="story-title" style={headline.length > 11 ? { fontSize: '12.5cqw' } : undefined}>{headline}</h2>
      </div>

      <div className="story-scene">
        <div className="story-badge">
          <span className="story-badge-icon"><IconFlame size={26} /></span>
          <b>{hero.n}</b>
          <span>{hero.l}</span>
        </div>
        <div className="story-range">
        <MountainArt
          className="story-svg"
          pos={cs.leg + cs.frac}
          conquered={cs.conquered}
          recordPeaks={cs.recordPeaks}
          atApex={apex}
          lit
          viewW={480}
          follow={0.5}
          preserve="xMidYMin slice"
          label={`Nivel ${level}, ${goal}`}
        />
        </div>
      </div>

      <div className="story-goal">
        <div className="story-goal-row"><b>{goal}</b><span>{apex ? '★' : `${Math.round(progress * 100)}%`}</span></div>
        <div className="story-goal-bar"><i style={{ width: `${Math.max(progress * 100, 4)}%` }} /></div>
        <div className="story-goal-sub">{cs.conquered} de {PEAK_LEVELS.length} cumbres conquistadas</div>
      </div>

      <div className="story-stats">
        {stats.map((s) => <div key={s.l}><b>{s.v}</b><span>{s.l}</span></div>)}
      </div>

      <div className="story-foot">{since ? <><b>Entrenando desde {since}</b>{years > 0 && ` · ${years} ${years === 1 ? 'año' : 'años'}`}</> : `Cada mes sobre el ${pct(MONTH_THRESHOLD)} es una cumbre más`}</div>
    </div>
  )
}

/** Pantalla completa sin nada de la app: lista para el screenshot. Toca para mostrar u ocultar los controles. */
export function StoryMode({ data, onClose, onShare }) {
  const [chrome, setChrome] = useState(true)
  const close = useRef(onClose)
  close.current = onClose

  // El aviso se va solo a los pocos segundos (y cada vez que se vuelve a mostrar)
  useEffect(() => {
    if (!chrome) return
    const t = setTimeout(() => setChrome(false), 2200)
    return () => clearTimeout(t)
  }, [chrome])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [])

  return createPortal(
    <div className="story-stage" role="dialog" aria-modal="true" aria-label="Tu progreso para compartir" onClick={() => setChrome((c) => !c)}>
      <StoryPoster data={data} />
      <div className={`story-chrome ${chrome ? '' : 'hidden'}`}>
        <span className="story-tip">📸 Toma un screenshot y súbelo a tu historia</span>
        <button className="story-close" onClick={(e) => { e.stopPropagation(); onClose() }} aria-label="Cerrar"><IconX size={18} /></button>
        {onShare && <button className="story-share ig-btn" onClick={(e) => { e.stopPropagation(); onShare() }}>Compartir en Instagram</button>}
      </div>
    </div>,
    document.body
  )
}


// ------------------------------------------------------------ compartir como imagen
/*
 * Una PWA no puede abrir el editor de historias de Instagram con una imagen (eso
 * solo lo hacen apps nativas). Lo más directo que permite la web: generar el
 * póster como PNG y abrir el menú de compartir del teléfono, donde se elige
 * Instagram → Historia. Sin soporte para compartir archivos (computador), se descarga.
 *
 * La imagen se prepara en segundo plano apenas cambian los datos: así, al tocar
 * el botón el menú se abre al instante (iOS lo bloquea si pasa mucho tiempo
 * entre el toque y el share).
 */
const FILE_NAME = 'apexly-progreso.png'

async function renderPng(node) {
  await document.fonts?.ready
  const opts = { pixelRatio: 3, width: 360, height: 640, cacheBust: true, backgroundColor: '#0d0a09' }
  await toBlob(node, opts) // Safari a veces omite fuentes en la primera pasada
  return toBlob(node, opts)
}

function download(blob) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: FILE_NAME })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/** Devuelve { share, ready, busy, node }: `node` es el póster oculto que se convierte en imagen. */
export function useStoryShare(data, notify) {
  const ref = useRef(null)
  const [blob, setBlob] = useState(null)
  const [busy, setBusy] = useState(false)
  const key = JSON.stringify(data)

  useEffect(() => {
    let alive = true
    setBlob(null)
    const run = () => ref.current && renderPng(ref.current).then((b) => alive && setBlob(b)).catch(() => {})
    const id = window.requestIdleCallback ? requestIdleCallback(run, { timeout: 2500 }) : setTimeout(run, 800)
    return () => {
      alive = false
      if (window.cancelIdleCallback) cancelIdleCallback(id)
      else clearTimeout(id)
    }
  }, [key])

  const share = useCallback(async () => {
    setBusy(true)
    try {
      const b = blob ?? (await renderPng(ref.current))
      if (!b) throw new Error('No se pudo generar la imagen')
      const file = new File([b], FILE_NAME, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] })
        } catch (err) {
          if (err?.name === 'AbortError') return // cerró el menú
          if (err?.name === 'NotAllowedError') return notify?.('La imagen ya está lista: toca de nuevo para compartir', 'error')
          throw err
        }
      } else {
        download(b)
        notify?.('Imagen descargada: súbela como historia desde Instagram')
      }
    } catch (err) {
      notify?.(err?.message || 'No se pudo compartir', 'error')
    } finally {
      setBusy(false)
    }
  }, [blob, notify])

  const node = createPortal(
    <div className="story-offscreen" aria-hidden="true">
      <div ref={ref}><StoryPoster data={data} exporting /></div>
    </div>,
    document.body
  )
  return { share, ready: !!blob, busy, node }
}
