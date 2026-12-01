import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { toBlob } from 'html-to-image'
import { createPortal } from 'react-dom'
import { MONTH_THRESHOLD, PEAK_LEVELS, climbState, levelTitle } from '../lib/training'
import { pct } from '../lib/format'
import { IconLogo, IconX } from './Icons'

/*
 * Póster vertical (9:16) para compartir en historias: nivel, montaña con las
 * cumbres conquistadas y las cifras que más lucen. Siempre en modo noche, que
 * se ve mejor en una historia sin importar el tema de la app.
 */

// Cumbres del póster: suben de izquierda a derecha hasta Apex
const W = 360
const H = 300
const PEAKS = [
  { x: 34, y: 236 }, { x: 82, y: 218 }, { x: 128, y: 196 }, { x: 174, y: 172 },
  { x: 224, y: 144 }, { x: 274, y: 110 }, { x: 326, y: 58 }
]
const CAMP = { x: 8, y: 262 }

// Línea del filo: cumbres y, entre ellas, un valle `drop` más abajo
function crest(points, drop) {
  let d = `0,${points[0].y + drop + 18}`
  points.forEach((p, i) => {
    d += ` L${p.x},${p.y}`
    const n = points[i + 1]
    if (n) d += ` L${(p.x + n.x) / 2},${Math.max(p.y, n.y) + drop}`
  })
  return `${d} L${W},${points[points.length - 1].y + drop + 30}`
}
const ridge = (points, drop) => `M0,${H} L${crest(points, drop)} L${W},${H} Z`

function routeTo(cs) {
  const pts = [CAMP, ...PEAKS]
  if (cs.atApex) return { done: pts, pos: PEAKS[PEAKS.length - 1] }
  const a = pts[cs.leg]
  const b = pts[cs.leg + 1]
  const pos = { x: a.x + (b.x - a.x) * cs.frac, y: a.y + (b.y - a.y) * cs.frac }
  return { done: [...pts.slice(0, cs.leg + 1), pos], pos }
}

const line = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

export function StoryPoster({ data, exporting = false }) {
  const uid = useId().replace(/:/g, '')
  const { level, title, stars, weekly: w, current, totalDone, best, expedition, name, extras = [] } = data
  const cs = climbState(level, current?.ratio ?? null, best)
  const { done, pos } = routeTo(cs)
  const apex = cs.atApex
  const now = new Date()
  const when = now.toLocaleDateString('es', { month: 'long', year: 'numeric' })
  const headline = level === 0 ? 'Campamento base' : title
  const eyebrow = level === 0 ? 'Empezando la subida' : apex ? `Nivel ${level} · la cima` : `Nivel ${level}`
  const nextTxt = apex
    ? cs.monthsAtTop ? `${cs.monthsAtTop} ${cs.monthsAtTop === 1 ? 'mes' : 'meses'} en la cima` : 'Conquisté la montaña'
    : `Rumbo a ${cs.nextTitle} · ${cs.next - level} ${cs.next - level === 1 ? 'mes' : 'meses'}`

  // Extras del mes: cuántas, minutos y la favorita (lo que más presume)
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const monthExtras = extras.filter((e) => e.done_on?.startsWith(ym))
  const minutes = monthExtras.reduce((sum, e) => sum + (e.duration_min ?? 0), 0)
  const counts = (monthExtras.length ? monthExtras : extras).reduce((acc, e) => ({ ...acc, [e.name]: (acc[e.name] ?? 0) + 1 }), {})
  const fav = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0]
  const weeks = w.lit ? (w.weeks || 1) : 0

  const stats = [
    { v: weeks, l: weeks === 1 ? 'semana de racha' : 'semanas de racha', sub: w.rescued ? `${w.rescued} ${w.rescued === 1 ? 'día salvado' : 'días salvados'} con extras` : null },
    { v: w.totals.all, l: 'días entrenados', sub: `${w.totals.month} este mes` },
    { v: current?.ratio != null ? pct(current.ratio) : '—', l: 'cumplido este mes', sub: current?.bonus ? `incluye +${pct(current.bonus)} por extras` : null },
    {
      v: monthExtras.length,
      l: monthExtras.length === 1 ? 'actividad extra' : 'actividades extra',
      sub: monthExtras.length ? [minutes ? `${minutes} min` : null, fav].filter(Boolean).join(' · ') : fav ? `favorita: ${fav}` : 'este mes',
      extra: true
    }
  ]

  return (
    <div className={`story ${apex ? 'is-apex' : ''} ${exporting ? 'story-export' : ''}`}>
      <div className="story-glow" aria-hidden="true" />
      <div className="story-top">
        <span className="story-brand"><IconLogo size={22} /> apexly</span>
        <span className="story-date">{when}</span>
      </div>

      <div className="story-hero">
        <span className="story-eyebrow">{eyebrow}{stars ? ` · ${'★'.repeat(Math.min(stars, 5))}` : ''}</span>
        {/* "Campamento base" va un poco más chico para que no se corte la palabra */}
        <h2 className="story-title" style={level === 0 ? { fontSize: '12.5cqw' } : undefined}>{headline}</h2>
        <span className="story-next">{nextTxt}</span>
      </div>

      <div className="story-mountain-wrap">
      <svg className="story-mountain" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <defs>
          <linearGradient id={`rock${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--st-rock1)" />
            <stop offset="1" stopColor="var(--st-rock2)" />
          </linearGradient>
          <linearGradient id={`rim${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="var(--st-accent)" stopOpacity="0.15" />
            <stop offset="1" stopColor="var(--st-accent-2)" stopOpacity="0.95" />
          </linearGradient>
          <radialGradient id={`dot${uid}`}>
            <stop offset="0" stopColor="var(--st-accent-2)" />
            <stop offset="1" stopColor="var(--st-accent)" stopOpacity="0" />
          </radialGradient>
          <filter id={`blur${uid}`}><feGaussianBlur stdDeviation="3" /></filter>
        </defs>

        {/* estrellas */}
        {STARS.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} className="story-star" style={{ animationDelay: `${(i % 7) * 0.4}s` }} />)}

        {/* cordillera de fondo y principal */}
        <path d={ridge(PEAKS.map((p) => ({ x: p.x + 22, y: p.y + 34 })), 26)} fill="var(--st-back)" />
        <path d={ridge(PEAKS, 34)} fill={`url(#rock${uid})`} />
        <path d={`M${crest(PEAKS, 34)}`} fill="none" stroke={`url(#rim${uid})`} strokeWidth="1.6" strokeLinejoin="round" />
        {/* nieve en las cumbres */}
        {PEAKS.map((p, i) => <path key={i} d={`M${p.x - 7 - i},${p.y + 9 + i} L${p.x},${p.y} L${p.x + 7 + i},${p.y + 9 + i} L${p.x + 2},${p.y + 6} Z`} className="story-snow" />)}

        {/* ruta: lo que falta (punteado) y lo recorrido (brillante) */}
        <path d={line([CAMP, ...PEAKS])} className="story-route-todo" />
        <path d={line(done)} className="story-route-glow" filter={`url(#blur${uid})`} />
        <path d={line(done)} className="story-route" />

        {/* banderas */}
        {PEAKS.map((p, i) => {
          const on = level >= PEAK_LEVELS[i]
          return (
            <g key={i} className={`story-flag ${on ? 'on' : ''} ${i === PEAKS.length - 1 ? 'apex' : ''}`}>
              <line x1={p.x} y1={p.y} x2={p.x} y2={p.y - 16} />
              <path d={`M${p.x},${p.y - 16} L${p.x + 11},${p.y - 12.5} L${p.x},${p.y - 9} Z`} />
              <text x={p.x} y={p.y - 21} textAnchor="middle">{i === PEAKS.length - 1 ? 'APEX' : PEAK_LEVELS[i]}</text>
            </g>
          )
        })}

        {/* tú estás aquí */}
        <circle cx={pos.x} cy={pos.y} r="16" fill={`url(#dot${uid})`} className="story-pulse" />
        <circle cx={pos.x} cy={pos.y} r="4.5" className="story-me" />
      </svg>
      </div>

      <div className="story-peaks">
        {PEAK_LEVELS.map((l) => (
          <span key={l} className={level >= l ? 'on' : cs.next === l ? 'next' : ''}>{levelTitle(l)}</span>
        ))}
      </div>

      <div className="story-stats">
        {stats.map((s) => (
          <div key={s.l} className={s.extra ? 'is-extra' : ''}><b>{s.v}</b><span>{s.l}</span>{s.sub && <small>{s.sub}</small>}</div>
        ))}
      </div>

      <div className="story-foot">
        <span>{name ? `${name} · ` : ''}Expedición {expedition} · {totalDone} ejercicios</span>
        <span>Cada mes sobre el {pct(MONTH_THRESHOLD)} es una cumbre más</span>
      </div>
    </div>
  )
}

const STARS = [
  [22, 18, 0.9], [60, 40, 0.6], [96, 12, 1.1], [140, 34, 0.7], [178, 16, 0.8], [210, 52, 0.6], [250, 22, 1],
  [292, 44, 0.7], [338, 14, 0.9], [120, 70, 0.5], [40, 88, 0.6], [196, 92, 0.5], [312, 86, 0.5], [76, 120, 0.4]
]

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
