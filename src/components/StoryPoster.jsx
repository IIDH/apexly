import { memo, useId } from 'react'
import { APEX_LEVEL, MONTHS, MONTHS_SHORT, todayISO, weekStart, addDays } from '../lib/training'
import { IconLogo } from './Icons'

/*
 * Póster vertical (9:16) para historias. Se entiende en 1 segundo: la racha como
 * cifra gigante detrás de la montaña y un escalador en la cima. Cada punto de la
 * ruta es una semana, y el cielo cambia con el nivel.
 *
 * Mide 360×640. Instagram tapa ~83 px arriba (perfil) y ~107 abajo (responder):
 * ahí solo van cielo y bosque.
 */
export const STORY_W = 360
export const STORY_H = 640

// sky: del centro al borde · rock: de la cima a la base · flag: ruta y bandera
const SKIES = {
  brasa: { sky: ['#ffb04a', '#f4611c', '#a92f0b', '#2a0d07'], rock: ['#b5623a', '#5e2f20', '#26130e', '#0d0706'], far: '#d9531c', mid: '#7c2a10', mist: '#ff8a3c', flag: '#f4611c', ink: '#ff9a52', base: '#120806' },
  ocaso: { sky: ['#ff9a6b', '#e0416a', '#6c1f6e', '#1a0b26'], rock: ['#a65468', '#542a4a', '#21122a', '#0c0712'], far: '#b03a72', mid: '#5a2260', mist: '#ff7a8c', flag: '#e0416a', ink: '#ff9aa0', base: '#0e0716', stars: true },
  apex: { sky: ['#ffdf8a', '#b87a1c', '#2a2030', '#0a0c18'], rock: ['#c09a56', '#5c4626', '#211a12', '#0a0908'], far: '#8a6428', mid: '#41301f', mist: '#ffd36b', flag: '#b87a1c', ink: '#ffce5c', base: '#090807', stars: true }
}
const skyFor = (level) => (level >= APEX_LEVEL ? SKIES.apex : level >= 5 ? SKIES.ocaso : SKIES.brasa)

// ------------------------------------------------------------ geometría (siempre la misma montaña)
const rnd = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}
/** Perfil irregular que pasa por los puntos dados. */
function ridge(pts, seed, amp) {
  const out = []
  pts.slice(0, -1).forEach(([x, y], i) => {
    const [a, b] = pts[i + 1]
    const n = Math.max(3, Math.round(Math.hypot(a - x, b - y) / 8))
    for (let k = 0; k < n; k++) out.push([x + ((a - x) * k) / n, y + ((b - y) * k) / n + (k ? (rnd(seed + i * 70 + k * 3) - 0.5) * amp : 0)])
  })
  return [...out, pts[pts.length - 1]]
}
const toPath = (pts) => `M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')}`
const FLOOR = ' L372,640 L-10,640 Z'

const TOP = [214, 234]
const FAR = toPath(ridge([[-10, 318], [36, 286], [70, 304], [112, 272], [150, 300], [230, 306], [276, 270], [306, 292], [340, 262], [372, 290]], 91, 7)) + FLOOR
const MID = toPath(ridge([[-10, 352], [30, 322], [64, 336], [104, 306], [150, 336], [270, 330], [304, 300], [334, 318], [372, 296]], 41, 8)) + FLOOR
const LEFT = ridge([[-10, 430], [34, 392], [74, 366], [108, 336], [138, 312], [160, 284], [184, 262], [200, 242], TOP], 7, 7)
const RIGHT = ridge([TOP, [226, 250], [246, 272], [262, 300], [290, 322], [318, 352], [346, 372], [372, 404]], 567, 7)
const MOUNTAIN = toPath([...LEFT, ...RIGHT.slice(1)]) + FLOOR
const SHADE = `${toPath(ridge([TOP, [218, 254], [210, 276], [228, 300], [216, 330], [236, 366], [226, 430]], 23, 8))} L380,430 L380,220 Z`
const PINES = Array.from({ length: 34 }, (_, i) => {
  const x = i * 11.4 - 6 + rnd(i) * 7
  const h = 26 + rnd(i + 9) * 34 + Math.abs(i - 17) * 1.7
  return [0, 1, 2, 3].map((k) => {
    const y = 650 - h + k * h * 0.2
    const w = h * (0.08 + 0.045 * k)
    return `M${x},${y} L${x + w},${y + h * 0.4} L${x - w},${y + h * 0.4} Z`
  }).join(' ')
}).join(' ')

// Ruta a la cima: curvas y los puntos por donde pasa, para repartir las semanas
const ROUTE_CURVES = [
  [[112, 336], [150, 326], [186, 334], [192, 316]],
  [[192, 316], [196, 302], [166, 306], [174, 290]],
  [[174, 290], [182, 276], [212, 286], [212, 268]],
  [[212, 268], [212, 256], [202, 254], [214, 236]]
]
const ROUTE = `M112,336 ${ROUTE_CURVES.map(([, b, c, d]) => `C${b} ${c} ${d}`).join(' ')}`
const bezier = ([a, b, c, d], t) => [0, 1].map((i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i])
const ROUTE_POINTS = [...ROUTE_CURVES.flatMap((c) => Array.from({ length: 40 }, (_, i) => bezier(c, i / 40))), TOP]
const ROUTE_LENGTHS = ROUTE_POINTS.reduce((acc, p, i) => {
  const prev = ROUTE_POINTS[i - 1]
  return [...acc, i ? acc[i - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]) : 0]
}, [])
const routeAt = (f) => ROUTE_POINTS[ROUTE_LENGTHS.findIndex((l) => l >= f * ROUTE_LENGTHS[ROUTE_LENGTHS.length - 1] - 1e-6)]
/** Más puntos que estos se amontonan en la ruta. */
const MAX_DOTS = 12

const Scene = memo(function Scene({ sky: c, dots }) {
  const id = useId().replace(/:/g, '')
  const url = (n) => `url(#${n}${id})`
  return (
    <svg className="story-layer" viewBox="0 0 360 640" aria-hidden="true">
      <defs>
        <linearGradient id={`rock${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="234" x2="0" y2="440">
          {c.rock.map((color, i) => <stop key={color} offset={[0, 0.3, 0.68, 1][i]} stopColor={color} />)}
        </linearGradient>
        <linearGradient id={`veil${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.base} stopOpacity="0" />
          <stop offset="0.3" stopColor={c.base} stopOpacity="0.8" />
          <stop offset="0.55" stopColor={c.base} />
        </linearGradient>
        <linearGradient id={`dusk${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.sky[2]} stopOpacity="0" />
          <stop offset="1" stopColor={c.sky[2]} stopOpacity="0.6" />
        </linearGradient>
        <clipPath id={`clip${id}`}><path d={MOUNTAIN} /></clipPath>
        {/* Relieve de roca: ruido fractal iluminado desde la izquierda */}
        <filter id={`relief${id}`} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.02 0.03" numOctaves="7" seed="4" result="n" />
          <feDiffuseLighting in="n" lightingColor="#ffe2c6" surfaceScale="10" result="light"><feDistantLight azimuth="215" elevation="38" /></feDiffuseLighting>
          <feComposite in="SourceGraphic" in2="light" operator="arithmetic" k1="1.65" k2="0.08" result="lit" />
          <feComposite in="lit" in2="SourceAlpha" operator="in" />
        </filter>
        <filter id={`mist${id}`} x="-30%" y="-150%" width="160%" height="400%"><feGaussianBlur stdDeviation="13" /></filter>
        <filter id={`neon${id}`} x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.2" /></filter>
      </defs>

      <path d={FAR} fill={c.far} />
      <ellipse cx="180" cy="322" rx="230" ry="18" fill={c.mist} opacity="0.5" filter={url('mist')} />
      <path d={MID} fill={c.mid} opacity="0.85" />
      <ellipse cx="180" cy="352" rx="230" ry="15" fill={c.mist} opacity="0.34" filter={url('mist')} />
      <path d={MOUNTAIN} fill={url('rock')} filter={url('relief')} />
      <path d={SHADE} fill="#050203" opacity="0.5" clipPath={url('clip')} />
      <rect y="318" width="360" height="322" fill={url('veil')} />
      <rect y="540" width="360" height="100" fill={url('dusk')} />
      <path d={PINES} fill="#050303" />
      <rect y="632" width="360" height="8" fill="#050303" />

      {/* Ruta: un punto por semana de racha */}
      <path d={ROUTE} fill="none" stroke={c.flag} strokeWidth="6" filter={url('neon')} />
      <path d={ROUTE} fill="none" stroke="#fff0da" strokeWidth="1.8" strokeLinecap="round" />
      {Array.from({ length: dots }, (_, i) => {
        const [cx, cy] = routeAt(i / dots)
        return <circle key={i} cx={cx} cy={cy} r="4" fill="#fff6ea" stroke={c.flag} strokeWidth="1.8" />
      })}

      {/* Escalador con la bandera */}
      <g transform="translate(214 235)" fill="#160806" stroke="#160806" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-1,-13 L-5,-6 L-6,1 M0,-13 L4,-7 L4,1" fill="none" strokeWidth="3.6" />
        <path d="M-3.6,-25 L3.4,-25 L2.8,-12 L-3,-12 Z" strokeWidth="1.6" />
        <rect x="-8" y="-25" width="5" height="10" rx="2" strokeWidth="0.6" />
        <circle cx="0.6" cy="-30.6" r="3.7" stroke="none" />
        <path d="M2,-23.5 L9,-29 M-2,-23 L-8,-17" fill="none" strokeWidth="2.8" />
        <path d="M9.4,-18 L9.4,-50" strokeWidth="1.5" />
        <path d="M10,-50 Q17,-53 22,-49 T33,-49 L32,-37 Q26,-34 21,-37 T10,-38 Z" fill={c.flag} stroke="none" />
      </g>
    </svg>
  )
})

const STARS = Array.from({ length: 60 }, (_, i) => ({ cx: rnd(i + 5) * 360, cy: rnd(i + 50) * 200, r: rnd(i + 90) * 1.1 + 0.3, o: (0.2 + rnd(i) * 0.7) * (1 - rnd(i + 50) * 0.7) }))

// ------------------------------------------------------------ textos
const plural = (n, one, many) => (n === 1 ? one : many)

/** "2 de noviembre", o "22 de dic de 2025" si fue otro año. */
function sinceLabel(iso, today) {
  const [y, m, d] = iso.split('-').map(Number)
  return iso.slice(0, 4) === today.slice(0, 4) ? `${d} de ${MONTHS[m - 1]}` : `${d} de ${MONTHS_SHORT[m - 1]} de ${y}`
}

/** Entrenamientos por semana de la racha; la semana en curso pesa lo que lleva. */
export function perWeek(w, today = todayISO()) {
  const { done, rescued, planned } = w.thisWeek
  const closed = planned > 0 && done + rescued >= planned // ya está contada en w.weeks
  let elapsed = 0
  if (!closed) for (let d = weekStart(today); d <= today; d = addDays(d, 1)) elapsed += 1 / 7
  return Math.max(1, Math.round(w.days / Math.max(1, w.weeks + elapsed)))
}

/** Qué dice el póster según el momento: con racha, sin racha o recién empezando. */
export function storyCopy({ weekly: w, totalDone, since }, today = todayISO()) {
  const years = since ? +today.slice(0, 4) - since : 0
  const third = years > 0
    ? { v: years, l: plural(years, 'año de entreno', 'años de entreno') }
    : { v: w.totals.month, l: 'este mes' }

  if (w.lit) {
    const n = w.weeks || 1
    const first = n === 1
    return {
      hero: n,
      dots: Math.min(n, MAX_DOTS),
      line: first ? 'semana' : 'semanas seguidas',
      accent: 'entrenando',
      note: first ? 'Mi racha recién empieza' : `Sin soltar la racha desde el ${sinceLabel(w.startedOn, today)}`,
      stats: [
        { v: w.days, l: plural(w.days, 'entrenamiento', 'entrenamientos') },
        first ? { v: totalDone, l: plural(totalDone, 'ejercicio', 'ejercicios') } : { v: perWeek(w, today), l: 'por semana' },
        third
      ],
      cta: '¿Cuánto dura la tuya?'
    }
  }
  if (w.totals.all) {
    return {
      hero: w.totals.all,
      dots: 0,
      line: plural(w.totals.all, 'día entrenado', 'días entrenados'),
      accent: 'y contando',
      note: 'Voy por mi próxima racha',
      stats: [
        { v: totalDone, l: plural(totalDone, 'ejercicio', 'ejercicios') },
        { v: `${w.best} sem`, l: 'mejor racha' },
        third
      ],
      cta: '¿Subes conmigo?'
    }
  }
  return { hero: null, dots: 0, line: 'mi ascenso', accent: 'empieza hoy', note: '12 cumbres por delante', stats: [], cta: '¿Subes conmigo?' }
}

/** `height`: alto en unidades del póster (más de 640 en teléfonos largos; se extiende el cielo y el suelo). */
export default function StoryPoster({ data, height = STORY_H }) {
  const { level, title, stars } = data
  const c = skyFor(level)
  const t = storyCopy(data)
  const pad = (height - STORY_H) / 2
  const digits = t.hero === null ? 0 : String(t.hero).length

  return (
    <div
      className="story"
      style={{
        height,
        paddingTop: pad,
        '--story-ink': c.ink,
        background: `radial-gradient(468px 397px at 58% ${pad + 211}px, ${c.sky[0]} 0%, ${c.sky[1]} 34%, ${c.sky[2]} 68%, ${c.sky[3]} 100%)`
      }}
    >
      <div className="story-art">
        {c.stars && <svg className="story-layer" viewBox="0 0 360 640" aria-hidden="true">{STARS.map((s, i) => <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill="#fff" opacity={s.o} />)}</svg>}
        {t.hero !== null && <div className={`story-num d${Math.min(digits, 4)}`}>{t.hero}</div>}
        <Scene sky={c} dots={t.dots} />
        {/* Suelo: sigue hasta abajo en teléfonos largos (se monta 4 px para que no se note la unión) */}
        <div className="story-ground" style={{ height: pad + 4 }} />

        <div className="story-top">
          <span className="story-brand"><IconLogo size={20} /> apexly</span>
          <span className="story-chip">{level ? `Nivel ${title}` : 'Campamento base'}{stars ? ` ${'★'.repeat(Math.min(stars, 5))}` : ''}</span>
        </div>

        <div className="story-body">
          <h2>{t.line}<br /><em>{t.accent}</em></h2>
          <p>{t.note}</p>
          {t.stats.length > 0 && <div className="story-stats">{t.stats.map((s) => <div key={s.l}><b>{s.v}</b><span>{s.l}</span></div>)}</div>}
          <div className="story-cta">{t.cta}</div>
        </div>
      </div>
    </div>
  )
}
