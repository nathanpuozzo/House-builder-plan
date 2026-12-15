import { useEffect, useMemo, useState } from 'react'
import { deletePlan, db, type Plan, type Task } from './db'
import { useTasks, useTasksOf } from './useTasks'
import { useBlobUrl } from './useBlobUrl'
import { useBackButton } from './backButton'
import { confirmDialog } from './confirmDialog'
import { TaskSheet, type Draft } from './TaskSheet'
import { useZoomPan } from './useZoomPan'
import { ZoomBar } from './ZoomBar'
import { Icon } from './icons'
import { View3D } from './model/View3D'
import { ModelEditor } from './model/ModelEditor'
import { startMode } from './model/viewMode'
import { stackLevels, stackOf } from './model/floors'
import { PIN_SCALE, hitPin, percentToScreen, screenToPercent } from './zoom'

/** Bandeau « Touchez le nouvel emplacement » pendant le déplacement d'une épingle. */
function MoveBar({ title, onCancel }: { title: string; onCancel: () => void }) {
  useBackButton(onCancel)
  return (
    <div className="movebar">
      <span>📍 Touchez le nouvel emplacement de « {title} »</span>
      <button className="btn" onClick={onCancel}>Annuler</button>
    </div>
  )
}

/** Plan en plein écran : pincer pour zoomer, glisser pour déplacer, toucher pour créer une tâche. */
export function PlanViewer({ plan, onBack }: { plan: Plan; onBack: () => void }) {
  useBackButton(onBack)
  const url = useBlobUrl(plan.image)
  const tasks = useTasks(plan.id)
  const [draft, setDraft] = useState<Draft | undefined>(undefined)
  const [moving, setMoving] = useState<Task | undefined>(undefined)
  const [mode, setMode] = useState<'plan' | 'editor' | 'view3d'>(() => startMode(plan.model))
  const [allPlans, setAllPlans] = useState<Plan[] | undefined>(undefined)
  // Plus de mur : la vignette 3D n'a plus de sens
  useEffect(() => {
    if (startMode(plan.model) === 'plan') void db.thumbs.delete(plan.id)
  }, [plan.id, plan.model])
  // Tous les plans, relus à l'ouverture de la 3D : pour empiler les étages
  useEffect(() => {
    if (mode !== 'view3d') return
    let alive = true
    void db.plans.toArray().then((list) => {
      if (alive) setAllPlans(list)
    })
    return () => {
      alive = false
    }
  }, [mode])
  const levels = useMemo(
    () => (allPlans ? stackLevels(stackOf(allPlans.map((p) => (p.id === plan.id ? plan : p)), plan.id)) : undefined),
    [allPlans, plan],
  )
  // 3D : les tâches de tous les étages de la pile (chaque épingle reste sur son niveau)
  const stackTasks = useTasksOf(levels ? levels.map((l) => l.plan.id) : [plan.id])
  const { box, view, size, w, h, apply, zoomBy, recenter, handlers } = useZoomPan(plan.width, plan.height, handleTap)

  /** Remonte le plan pour que l'épingle reste visible au-dessus de la fiche (qui cache le bas de l'écran). */
  function revealPin(px: number, py: number) {
    const p = percentToScreen(view, w, h, px, py)
    const target = size.ch * 0.3
    if (p.y > size.ch * 0.4) apply({ ...view, y: view.y - (p.y - target) })
  }

  function handleTap(pos: { x: number; y: number }) {
    if (draft) return // une fiche est ouverte : on ignore les touchers sur le plan

    if (moving) {
      const pct = screenToPercent(view, w, h, pos.x, pos.y)
      if (!pct) return
      const moved = { ...moving, x: pct.x, y: pct.y }
      void db.tasks.update(moving.id, { x: pct.x, y: pct.y })
      setMoving(undefined)
      setDraft({ kind: 'edit', task: moved }) // on rouvre la fiche pour voir le résultat
      revealPin(pct.x, pct.y)
      return
    }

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
      style={{ left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -100%) scale(${PIN_SCALE / view.k})` }}
    />
  )

  const switcher = (
    <div className="view-switch">
      <div className="segmented">
        <button aria-pressed={mode === 'view3d'} onClick={() => setMode('view3d')}>
          <Icon name="cube" /> 3D
        </button>
        <button aria-pressed={mode === 'plan'} onClick={() => setMode('plan')}>
          <Icon name="map" /> Plan
        </button>
      </div>
      <button className="quiet-btn" onClick={() => setMode('editor')}>
        <Icon name="edit" /> Modifier
      </button>
    </div>
  )

  if (mode === 'view3d')
    return (
      <div className="viewer">
        <View3D
          // repart du niveau du plan ouvert une fois la pile d'étages connue
          key={levels ? 'pile' : 'seul'}
          plan={plan}
          levels={levels}
          tasks={stackTasks}
          onOpenTask={(task) => setDraft({ kind: 'edit', task })}
          sheetOpen={draft !== undefined}
          selectedTaskId={draft?.kind === 'edit' ? draft.task.id : undefined}
          onClose={onBack}
          switcher={switcher}
          onEditModel={() => setMode('editor')}
        />
        {draft?.kind === 'edit' && (
          <TaskSheet
            key={draft.task.id}
            draft={draft}
            onClose={() => setDraft(undefined)}
            onMove={(task) => {
              setDraft(undefined)
              setMoving(task)
              setMode('plan') // le déplacement se fait sur le plan
            }}
          />
        )}
      </div>
    )
  if (mode === 'editor') return <ModelEditor plan={plan} onClose={() => setMode(startMode(plan.model))} />

  const openTaskId = draft?.kind === 'edit' ? draft.task.id : undefined

  return (
    <div className="viewer">
      <div className="viewer-bar">
        <button className="quiet-btn" onClick={onBack}>
          <Icon name="back" /> Retour
        </button>
        <strong className="viewer-title">{plan.name}</strong>
        <button className="quiet-btn danger" onClick={remove} aria-label="Supprimer ce plan">
          <Icon name="trash" />
        </button>
      </div>
      {!draft && !moving && switcher}

      <div ref={box} className="viewer-area" {...handlers}>
        {url && w > 0 && (
          <div
            className="viewer-plan"
            style={{ width: w, height: h, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
          >
            <img src={url} alt={plan.name} draggable={false} />
            {tasks.map((t) =>
              pin(t.x, t.y, t.status + (t.id === openTaskId || t.id === moving?.id ? ' active' : '') + (t.id === moving?.id ? ' ghost' : ''), t.id),
            )}
            {draft?.kind === 'new' && pin(draft.x, draft.y, 'todo active')}
          </div>
        )}
      </div>

      {moving && <MoveBar title={moving.title} onCancel={() => setMoving(undefined)} />}
      {!draft && !moving && <p className="viewer-hint">Touchez le plan pour ajouter une tâche</p>}
      {!draft && <ZoomBar zoomBy={zoomBy} recenter={recenter} />}

      {draft && (
        <TaskSheet
          key={draft.kind === 'edit' ? draft.task.id : 'new'}
          draft={draft}
          onClose={() => setDraft(undefined)}
          onMove={(task) => {
            setDraft(undefined)
            setMoving(task)
          }}
        />
      )}
    </div>
  )
}
