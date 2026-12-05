import { useRef, useState } from 'react'
import type { Plan } from '../db'
import { useBlobUrl } from '../useBlobUrl'
import { useBackButton } from '../backButton'
import { useZoomPan } from '../useZoomPan'
import { ZoomBar } from '../ZoomBar'
import { screenToPercent } from '../zoom'
import { addWall, removeWall, snapPoint, wallAt } from './geometry'
import { saveModel } from './store'
import { emptyModel, type Point, type PlanModel, type WallKind } from './types'

/** Onglets de l'éditeur (étendu aux pièces et aux objets dans les tâches suivantes). */
export type EditorTab = 'murs'

const WIDTH_CHOICES = [8, 10, 12, 15, 20]
const HISTORY_LIMIT = 50
/** Rayon d'aimantation et de sélection, en pixels de l'écran. */
const SNAP_SCREEN_PX = 24

/** Éditeur de la maquette : on trace les murs et cloisons au doigt par-dessus le plan. */
export function ModelEditor({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  useBackButton(onClose)
  const url = useBlobUrl(plan.image)
  const [model, setModel] = useState<PlanModel>(() => plan.model ?? emptyModel())
  const history = useRef<PlanModel[]>([])
  const [kind, setKind] = useState<WallKind>('mur')
  const [anchor, setAnchor] = useState<Point | undefined>(undefined)
  const [erasing, setErasing] = useState(false)
  const [canUndo, setCanUndo] = useState(false)
  const { box, view, w, h, zoomBy, recenter, handlers } = useZoomPan(plan.width, plan.height, handleTap)

  /** Applique un changement : garde l'état précédent pour « Annuler » et enregistre sur le téléphone. */
  function commit(next: PlanModel) {
    if (next === model) return
    history.current = [...history.current, model].slice(-HISTORY_LIMIT)
    setCanUndo(true)
    setModel(next)
    void saveModel(plan.id, next)
  }

  function undo() {
    const previous = history.current[history.current.length - 1]
    if (!previous) return
    history.current = history.current.slice(0, -1)
    setCanUndo(history.current.length > 0)
    setModel(previous)
    setAnchor(undefined)
    void saveModel(plan.id, previous)
  }

  function handleTap(pos: { x: number; y: number }) {
    const pct = screenToPercent(view, w, h, pos.x, pos.y)
    if (!pct) return // hors du plan
    // Rayon voulu en pixels d'écran → en pixels de l'image
    const radius = SNAP_SCREEN_PX / ((w * view.k) / plan.width)

    if (erasing) {
      const wall = wallAt(pct, model.walls, plan, radius)
      if (wall) commit(removeWall(model, wall.id))
      return
    }

    const p = snapPoint(pct, model.walls, plan, radius, anchor, true)
    if (!anchor) {
      setAnchor(p)
      return
    }
    commit(addWall(model, anchor, p, kind, plan))
    setAnchor(p) // la chaîne continue depuis ce point
  }

  function setWidth(meters: number) {
    const next = { ...model, widthMeters: meters }
    setModel(next)
    void saveModel(plan.id, next)
  }

  const endpoints = model.walls.flatMap((wall) => [
    { key: `${wall.id}a`, x: wall.x1, y: wall.y1 },
    { key: `${wall.id}b`, x: wall.x2, y: wall.y2 },
  ])

  return (
    <div className="viewer">
      <div className="viewer-bar">
        <button className="btn" onClick={onClose}>← Fermer</button>
        <strong className="viewer-title">Murs et pièces</strong>
      </div>

      <div className="editor-tools">
        <div className="chips">
          <button className={'chip' + (kind === 'mur' && !erasing ? ' active' : '')} onClick={() => { setKind('mur'); setErasing(false) }}>
            Mur
          </button>
          <button className={'chip' + (kind === 'cloison' && !erasing ? ' active' : '')} onClick={() => { setKind('cloison'); setErasing(false) }}>
            Cloison
          </button>
          <button className={'chip' + (erasing ? ' active' : '')} onClick={() => { setErasing(!erasing); setAnchor(undefined) }}>
            🗑 Effacer
          </button>
        </div>
        <div className="chips">
          <button className="chip" onClick={undo} disabled={!canUndo}>↩ Annuler</button>
          <button className="chip" onClick={() => setAnchor(undefined)} disabled={!anchor}>Terminer</button>
        </div>
        <div className="chips widths">
          <span className="editor-label">Maison large de :</span>
          {WIDTH_CHOICES.map((m) => (
            <button key={m} className={'chip' + (model.widthMeters === m ? ' active' : '')} onClick={() => setWidth(m)}>
              {m} m
            </button>
          ))}
        </div>
      </div>

      <div ref={box} className="viewer-area" {...handlers}>
        {url && w > 0 && (
          <div
            className="viewer-plan"
            style={{ width: w, height: h, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
          >
            <img src={url} alt={plan.name} draggable={false} />
            <svg className="wall-layer" viewBox="0 0 100 100" preserveAspectRatio="none">
              {model.walls.map((wall) => (
                <line
                  key={wall.id}
                  className={'wall ' + wall.kind}
                  x1={wall.x1}
                  y1={wall.y1}
                  x2={wall.x2}
                  y2={wall.y2}
                />
              ))}
            </svg>
            {endpoints.map((e) => (
              <div
                key={e.key}
                className="endpoint"
                style={{ left: `${e.x}%`, top: `${e.y}%`, transform: `translate(-50%, -50%) scale(${1 / view.k})` }}
              />
            ))}
            {anchor && (
              <div
                className="endpoint anchor"
                style={{ left: `${anchor.x}%`, top: `${anchor.y}%`, transform: `translate(-50%, -50%) scale(${1 / view.k})` }}
              />
            )}
          </div>
        )}
      </div>

      <p className="viewer-hint">
        {erasing
          ? 'Touchez un mur pour le supprimer'
          : anchor
            ? 'Touchez le point suivant du mur'
            : 'Touchez le point de départ d’un mur'}
      </p>
      <ZoomBar zoomBy={zoomBy} recenter={recenter} />
    </div>
  )
}
