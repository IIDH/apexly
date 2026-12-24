import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { toBlob } from 'html-to-image'
import { IconX } from './Icons'
import StoryPoster, { STORY_H, STORY_W } from './StoryPoster'

/** El póster mide 360×640: se agranda al ancho del teléfono y, si sobra alto, se estira el cielo. */
function useStoryFit() {
  const measure = () => {
    const { innerWidth: vw, innerHeight: vh } = window
    const phone = vw < 700
    const scale = Math.min(vw / STORY_W, (vh * (phone ? 1 : 0.92)) / STORY_H)
    return { scale, height: phone ? Math.max(STORY_H, vh / scale) : STORY_H, phone }
  }
  const [fit, setFit] = useState(measure)
  useEffect(() => {
    const update = () => setFit(measure())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return fit
}

/** Pantalla completa sin nada de la app: lista para el screenshot. Toca para mostrar u ocultar los controles. */
export function StoryMode({ data, onClose, onShare }) {
  const [chrome, setChrome] = useState(true)
  const { scale, height, phone } = useStoryFit()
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
      <div className={`story-frame ${phone ? '' : 'framed'}`} style={{ width: STORY_W * scale, height: height * scale }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}><StoryPoster data={data} height={height} /></div>
      </div>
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
  const opts = { pixelRatio: 3, width: STORY_W, height: STORY_H, cacheBust: true, backgroundColor: '#120806' }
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
      <div ref={ref}><StoryPoster data={data} /></div>
    </div>,
    document.body
  )
  return { share, ready: !!blob, busy, node }
}
