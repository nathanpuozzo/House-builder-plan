import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { db, type Plan } from './db'
import { useBlobUrl } from './useBlobUrl'
import { centeredView, clampPan, zoomAt, type View } from './zoom'

/** Plan en plein écran : pincer pour zoomer, glisser pour déplacer. */
export function PlanViewer({ plan, onBack }: { plan: Plan; onBack: () => void }) {
  const url = useBlobUrl(plan.image)
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ cw: 0, ch: 0 })
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())

  // Taille du plan "entier visible" (zoom 1) selon la taille de l'écran
  const fit = size.cw && size.ch ? Math.min(size.cw / plan.width, size.ch / plan.height) : 0
  const w = plan.width * fit
  const h = plan.height * fit

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const update = () => setSize({ cw: el.clientWidth, ch: el.clientHeight })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Recentre quand la taille de la zone change (ex. rotation du GSM)
  useEffect(() => {
    if (w && h) setView(centeredView(w, h, size.cw, size.ch))
  }, [w, h, size.cw, size.ch])

  function local(e: { clientX: number; clientY: number }) {
    const r = box.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  function apply(next: View) {
    setView(clampPan(next, w, h, size.cw, size.ch))
  }

  function onPointerDown(e: React.PointerEvent) {
    box.current!.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, local(e))
  }

  function onPointerMove(e: React.PointerEvent) {
    const map = pointers.current
    const prev = map.get(e.pointerId)
    if (!prev) return
    const cur = local(e)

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

  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId)
  }

  function onWheel(e: React.WheelEvent) {
    const p = local(e)
    apply(zoomAt(view, e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y))
  }

  function zoomButton(factor: number) {
    apply(zoomAt(view, factor, size.cw / 2, size.ch / 2))
  }

  async function remove() {
    if (window.confirm(`Supprimer le plan « ${plan.name} » ?`)) {
      await db.plans.delete(plan.id)
      onBack()
    }
  }

  return (
    <div className="viewer">
      <div className="viewer-bar">
        <button className="btn" onClick={onBack}>← Retour</button>
        <strong className="viewer-title">{plan.name}</strong>
        <button className="btn danger icon" onClick={remove} aria-label="Supprimer ce plan">🗑</button>
      </div>

      <div
        ref={box}
        className="viewer-area"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        {url && w > 0 && (
          <div
            className="viewer-plan"
            style={{ width: w, height: h, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
          >
            <img src={url} alt={plan.name} draggable={false} />
          </div>
        )}
      </div>

      <div className="viewer-bar">
        <button className="btn icon" onClick={() => zoomButton(1 / 1.5)} aria-label="Dézoomer">−</button>
        <button className="btn" onClick={() => setView(centeredView(w, h, size.cw, size.ch))}>Recentrer</button>
        <button className="btn icon" onClick={() => zoomButton(1.5)} aria-label="Zoomer">＋</button>
      </div>
    </div>
  )
}
