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
import { STATUS_LABEL, type Status } from './status'
import { PIN_SCALE, hitPin, percentToScreen, screenToPercent } from './zoom'

/** Bandeau pendant le choix d'un emplacement : déplacer une épingle, ou poser une nouvelle tâche. */
function MoveBar({ title, onCancel }: { title?: string; onCancel: () => void }) {
  useBackButton(onCancel)
  const touch = title ? `Touchez le nouvel emplacement de « ${title} »` : 'Touchez l’endroit de la nouvelle tâche'
  const mouse = title ? `Cliquez le nouvel emplacement de « ${title} »` : 'Cliquez l’endroit de la nouvelle tâche'
  return (
    <div className="movebar">
      <Icon name="pin" />
      <span>
        <span className="hint-touch">{touch}</span>
        <span className="hint-mouse">{mouse}</span>
      </span>
      <button className="btn" onClick={onCancel}>Annuler</button>
    </div>
  )
}

const STATUSES: Status[] = ['todo', 'doing', 'done']
const STATUS_COUNT_LABEL: Record<Status, (n: number) => string> = {
  todo: (n) => `${n} à faire`,
  doing: (n) => `${n} en cours`,
  done: (n) => `${n} ${n > 1 ? 'terminées' : 'terminée'}`,
}

/** Plan en plein écran : pincer pour zoomer, glisser pour déplacer, « Ajouter une tâche » puis toucher le plan. */
export function PlanViewer({ plan, onBack }: { plan: Plan; onBack: () => void }) {
  useBackButton(onBack)
  const url = useBlobUrl(plan.image)
  const tasks = useTasks(plan.id)
  const [draft, setDraft] = useState<Draft | undefined>(undefined)
  const [moving, setMoving] = useState<Task | undefined>(undefined)
  const [adding, setAdding] = useState(false)
  const [filter, setFilter] = useState<Status | undefined>(undefined)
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
  const shownTasks = filter ? tasks.filter((t) => t.status === filter) : tasks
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

    const screenPins = shownTasks.map((t) => percentToScreen(view, w, h, t.x, t.y))
    const hit = hitPin(screenPins, pos.x, pos.y)
    if (hit >= 0) {
      setAdding(false)
      setDraft({ kind: 'edit', task: shownTasks[hit] })
      revealPin(shownTasks[hit].x, shownTasks[hit].y)
      return
    }
    if (!adding) return // un toucher dans le vide ne crée plus rien : il faut d'abord « Ajouter une tâche »
    const pct = screenToPercent(view, w, h, pos.x, pos.y)
    if (pct) {
      setAdding(false)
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

  // Un nom s'affiche seulement s'il ne recouvre pas un nom déjà placé : en zoomant, il en apparaît plus
  const labelSide = new Map<number, boolean>() // id → nom à gauche de l'épingle
  {
    const boxes: { x0: number; x1: number; y0: number; y1: number }[] = []
    for (const t of shownTasks) {
      const tip = percentToScreen(view, w, h, t.x, t.y)
      const width = Math.min(150, 14 + t.title.length * 8)
      const sides = t.x > 60 ? [-1, 1] : [1, -1]
      for (const side of sides) {
        const x0 = side > 0 ? tip.x + 46 : tip.x - 46 - width
        const r = { x0, x1: x0 + width, y0: tip.y - 40, y1: tip.y - 12 }
        if (boxes.some((b) => r.x0 < b.x1 && r.x1 > b.x0 && r.y0 < b.y1 && r.y1 > b.y0)) continue
        boxes.push(r)
        labelSide.set(t.id, side < 0)
        break
      }
    }
  }
  const pin = (x: number, y: number, cls: string, key?: number, label?: string) => (
    <div
      key={key}
      className={'pin ' + cls}
      style={{ left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -100%) scale(${PIN_SCALE / view.k})` }}
    >
      {label && key !== undefined && labelSide.has(key) && <span className={'pin-label' + (labelSide.get(key) ? ' left' : '')}>{label}</span>}
    </div>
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

      {!draft && !moving && !adding && tasks.length > 0 && (
        <div className="status-row" role="group" aria-label="Filtrer les tâches par statut">
          {STATUSES.map((s) => {
            const n = tasks.filter((t) => t.status === s).length
            return (
              <button
                key={s}
                className={'status-chip ' + s}
                aria-pressed={filter === s}
                disabled={n === 0 && filter !== s}
                onClick={() => setFilter(filter === s ? undefined : s)}
              >
                <span className="dot" />
                {STATUS_COUNT_LABEL[s](n)}
              </button>
            )
          })}
        </div>
      )}

      <div className="plan-stage">
        <div ref={box} className="viewer-area" {...handlers}>
          {url && w > 0 && (
            <div
              className="viewer-plan"
              style={{ width: w, height: h, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
            >
              <img src={url} alt={plan.name} draggable={false} />
              {shownTasks.map((t) =>
                pin(t.x, t.y, t.status + (t.id === openTaskId || t.id === moving?.id ? ' active' : '') + (t.id === moving?.id ? ' ghost' : ''), t.id, t.title),
              )}
              {draft?.kind === 'new' && pin(draft.x, draft.y, 'todo active')}
            </div>
          )}
        </div>
        {!draft && <ZoomBar floating zoomBy={zoomBy} recenter={recenter} />}
      </div>

      {moving && <MoveBar title={moving.title} onCancel={() => setMoving(undefined)} />}
      {adding && <MoveBar onCancel={() => setAdding(false)} />}
      {!draft && !moving && !adding && (
        <div className="plan-actions">
          {tasks.length > 0 && (
            <p className="viewer-hint">
              <span className="hint-touch">Touchez une épingle pour l’ouvrir</span>
              <span className="hint-mouse">Cliquez une épingle pour l’ouvrir</span>
            </p>
          )}
          <button className="btn primary add-task" onClick={() => setAdding(true)}>
            <Icon name="plus" /> Ajouter une tâche
          </button>
        </div>
      )}
      {!draft && !moving && !adding && shownTasks.length > 0 && (
        <ul className="task-list" aria-label="Tâches de ce plan">
          {shownTasks.map((t) => (
            <li key={t.id}>
              <button
                className="task-row"
                onClick={() => {
                  setDraft({ kind: 'edit', task: t })
                  revealPin(t.x, t.y)
                }}
              >
                <span className={'dot ' + t.status} aria-hidden="true" />
                <span className="task-row-title">{t.title}</span>
                <span className="task-row-status">{STATUS_LABEL[t.status]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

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
