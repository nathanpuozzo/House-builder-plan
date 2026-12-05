import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { liveQuery } from 'dexie'
import { deletePlan, db, type Plan, type Task } from './db'
import { statusOf, type Status } from './status'
import { useBlobUrl } from './useBlobUrl'
import { useBackButton } from './backButton'
import { confirmDialog } from './confirmDialog'
import { TaskSheet, type Draft } from './TaskSheet'
import {
  centeredView, clampPan, hitPin, percentToScreen, screenToPercent, zoomAt, type View,
} from './zoom'

type TaskWithStatus = Task & { status: Status }

/** Tâches du plan, avec leur statut calculé à partir des étapes (mis à jour automatiquement). */
function useTasks(planId: number): TaskWithStatus[] {
  const [tasks, setTasks] = useState<TaskWithStatus[]>([])
  useEffect(() => {
    const sub = liveQuery(async () => {
      const list = await db.tasks.where('planId').equals(planId).toArray()
      const steps = await db.steps.where('taskId').anyOf(list.map((t) => t.id)).toArray()
      return list.map((t) => ({ ...t, status: statusOf(steps.filter((st) => st.taskId === t.id)) }))
    }).subscribe({
      next: setTasks,
      error: (e) => console.error(e),
    })
    return () => sub.unsubscribe()
  }, [planId])
  return tasks
}

interface Tap {
  id: number
  x: number
  y: number
  t: number
  moved: boolean
  multi: boolean
}

/** Plan en plein écran : pincer pour zoomer, glisser pour déplacer, toucher pour créer une tâche. */
export function PlanViewer({ plan, onBack }: { plan: Plan; onBack: () => void }) {
  useBackButton(onBack)
  const url = useBlobUrl(plan.image)
  const tasks = useTasks(plan.id)
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ cw: 0, ch: 0 })
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const [draft, setDraft] = useState<Draft | undefined>(undefined)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const tap = useRef<Tap | undefined>(undefined)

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

  /** Remonte le plan pour que l'épingle reste visible au-dessus de la fiche (qui cache le bas de l'écran). */
  function revealPin(px: number, py: number) {
    const p = percentToScreen(view, w, h, px, py)
    const target = size.ch * 0.3
    if (p.y > size.ch * 0.4) apply({ ...view, y: view.y - (p.y - target) })
  }

  function handleTap(pos: { x: number; y: number }) {
    if (draft) return // une fiche est ouverte : on ignore les touchers sur le plan
    const screenPins = tasks.map((t) => percentToScreen(view, w, h, t.x, t.y))
    const hit = hitPin(screenPins, pos.x, pos.y)
    if (hit >= 0) {
      setDraft({ kind: 'edit', task: tasks[hit] })
      revealPin(tasks[hit].x, tasks[hit].y)
      return
    }
    const pct = screenToPercent(view, w, h, pos.x, pos.y)
    if (pct) {
      setDraft({ kind: 'new', planId: plan.id, x: pct.x, y: pct.y })
      revealPin(pct.x, pct.y)
    }
  }

  function onPointerDown(e: React.PointerEvent) {
    box.current!.setPointerCapture(e.pointerId)
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    if (pointers.current.size === 1) {
      tap.current = { id: e.pointerId, x: p.x, y: p.y, t: Date.now(), moved: false, multi: false }
    } else if (tap.current) {
      tap.current.multi = true
    }
  }

  function onPointerMove(e: React.PointerEvent) {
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

  function onPointerUp(e: React.PointerEvent) {
    const t = tap.current
    const isTap =
      e.type === 'pointerup' && t && t.id === e.pointerId && !t.moved && !t.multi && Date.now() - t.t < 500
    pointers.current.delete(e.pointerId)
    if (pointers.current.size === 0) tap.current = undefined
    if (isTap) handleTap(local(e))
  }

  function onWheel(e: React.WheelEvent) {
    const p = local(e)
    apply(zoomAt(view, e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y))
  }

  function zoomButton(factor: number) {
    apply(zoomAt(view, factor, size.cw / 2, size.ch / 2))
  }

  async function remove() {
    if (await confirmDialog(`Supprimer le plan « ${plan.name} » avec toutes ses tâches et photos ?\n\nCette action est définitive.`)) {
      await deletePlan(plan.id)
      onBack()
    }
  }

  const pin = (x: number, y: number, cls: string, key?: number) => (
    <div
      key={key}
      className={'pin ' + cls}
      style={{ left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -100%) scale(${1 / view.k})` }}
    />
  )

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
            {tasks.map((t) => pin(t.x, t.y, t.status + (draft?.kind === 'edit' && draft.task.id === t.id ? ' active' : ''), t.id))}
            {draft?.kind === 'new' && pin(draft.x, draft.y, 'todo active')}
          </div>
        )}
      </div>

      {!draft && (
        <>
          <p className="viewer-hint">Touchez le plan pour ajouter une tâche</p>
          <div className="viewer-bar">
            <button className="btn icon" onClick={() => zoomButton(1 / 1.5)} aria-label="Dézoomer">−</button>
            <button className="btn" onClick={() => setView(centeredView(w, h, size.cw, size.ch))}>Recentrer</button>
            <button className="btn icon" onClick={() => zoomButton(1.5)} aria-label="Zoomer">＋</button>
          </div>
        </>
      )}

      {draft && (
        <TaskSheet
          key={draft.kind === 'edit' ? draft.task.id : 'new'}
          draft={draft}
          onClose={() => setDraft(undefined)}
        />
      )}
    </div>
  )
}
