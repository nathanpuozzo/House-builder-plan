import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent, WheelEvent } from 'react'
import { centeredView, clampPan, zoomAt, type View } from './zoom'

interface Tap {
  id: number
  x: number
  y: number
  t: number
  moved: boolean
  multi: boolean
}

/**
 * Zoom et déplacement au doigt d'un contenu (plan, photo) de taille naturelle natW × natH :
 * pincer pour zoomer, glisser pour déplacer, molette sur ordinateur, et un simple toucher
 * (sans glisser) appelle `onTap` avec la position dans la zone d'affichage.
 *
 * Utilisation : mettre `ref={box}` et `{...handlers}` sur la zone d'affichage, puis afficher le contenu
 * à la taille (w, h) avec `transform: translate(view.x px, view.y px) scale(view.k)`.
 */
export function useZoomPan(natW: number, natH: number, onTap?: (pos: { x: number; y: number }) => void) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ cw: 0, ch: 0 })
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const tap = useRef<Tap | undefined>(undefined)
  const tapCallback = useRef(onTap)
  useEffect(() => {
    tapCallback.current = onTap
  })

  // Taille du contenu "entier visible" (zoom 1) selon la taille de l'écran
  const ready = size.cw > 0 && size.ch > 0 && natW > 0 && natH > 0
  const fit = ready ? Math.min(size.cw / natW, size.ch / natH) : 0
  const w = natW * fit
  const h = natH * fit

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const update = () => setSize({ cw: el.clientWidth, ch: el.clientHeight })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Recentre quand la taille change (ex. rotation du GSM) ou quand le contenu est prêt
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronisation avec la taille de l'écran
    if (w && h) setView(centeredView(w, h, size.cw, size.ch))
  }, [w, h, size.cw, size.ch])

  function local(e: { clientX: number; clientY: number }) {
    const r = box.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  function apply(next: View) {
    setView(clampPan(next, w, h, size.cw, size.ch))
  }

  function onPointerDown(e: PointerEvent) {
    box.current!.setPointerCapture(e.pointerId)
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    if (pointers.current.size === 1) {
      tap.current = { id: e.pointerId, x: p.x, y: p.y, t: Date.now(), moved: false, multi: false }
    } else if (tap.current) {
      tap.current.multi = true
    }
  }

  function onPointerMove(e: PointerEvent) {
    const map = pointers.current
    const prev = map.get(e.pointerId)
    if (!prev) return
    const cur = local(e)

    const t = tap.current
    if (t && e.pointerId === t.id && Math.hypot(cur.x - t.x, cur.y - t.y) > 10) t.moved = true

    if (map.size === 1) {
      apply({ ...view, x: view.x + cur.x - prev.x, y: view.y + cur.y - prev.y })
    } else if (map.size === 2) {
      const other = [...map.entries()].find(([id]) => id !== e.pointerId)![1]
      const dPrev = Math.hypot(prev.x - other.x, prev.y - other.y)
      const dCur = Math.hypot(cur.x - other.x, cur.y - other.y)
      const midPrev = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 }
      const midCur = { x: (cur.x + other.x) / 2, y: (cur.y + other.y) / 2 }
      const zoomed = zoomAt(view, dPrev > 0 ? dCur / dPrev : 1, midPrev.x, midPrev.y)
      apply({ ...zoomed, x: zoomed.x + midCur.x - midPrev.x, y: zoomed.y + midCur.y - midPrev.y })
    }
    map.set(e.pointerId, cur)
  }

  function onPointerUp(e: PointerEvent) {
    const t = tap.current
    const isTap =
      e.type === 'pointerup' && t && t.id === e.pointerId && !t.moved && !t.multi && Date.now() - t.t < 500
    pointers.current.delete(e.pointerId)
    if (pointers.current.size === 0) tap.current = undefined
    if (isTap) tapCallback.current?.(local(e))
  }

  function onWheel(e: WheelEvent) {
    const p = local(e)
    apply(zoomAt(view, e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y))
  }

  return {
    box,
    view,
    size,
    w,
    h,
    apply,
    /** Zoome autour du centre de l'écran (boutons − et ＋). */
    zoomBy: (factor: number) => apply(zoomAt(view, factor, size.cw / 2, size.ch / 2)),
    recenter: () => setView(centeredView(w, h, size.cw, size.ch)),
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onWheel },
  }
}
