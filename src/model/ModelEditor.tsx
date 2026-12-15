import { useEffect, useRef, useState } from 'react'
import type { Plan } from '../db'
import { useBlobUrl } from '../useBlobUrl'
import { useBackButton } from '../backButton'
import { useZoomPan } from '../useZoomPan'
import { ZoomBar } from '../ZoomBar'
import { screenToPercent } from '../zoom'
import { confirmDialog } from '../confirmDialog'
import { addWall, removeWall, snapPoint, wallAt } from './geometry'
import { addObject, effectiveSize, isStackable, isSupport, moveObject, objectAt, OBJECT_SPECS, removeObject, rotateObject, updateObject } from './objects'
import { addOpening, openingAt, openingHit, openingSegment, OPENING_SPECS, removeOpening, setOpeningWidth } from './openings'
import { MeterField } from './MeterField'
import { Icon } from '../icons'
import { showObjectLabel } from './labels'
import { AiPanel } from './AiPanel'
import { loadAiKey } from './aiKey'
import { AI_ERROR_MESSAGES, askAiForModel, kindOfError } from './aiCall'
import { modelFromAi } from './aiModel'
import { addRoom, moveRoomCorner, removeRoom, roomColor, roomCornerAt, ROOM_COLORS, ROOM_PRESETS, setRoomColor } from './rooms'
import { snapPlacement } from './snap'
import { saveFloorOf, saveFloorOffset, saveModel } from './store'
import { canStackOn, offsetToPercent, stackOf, type FloorPlan } from './floors'
import { db } from '../db'
import { emptyModel, type ObjectType, type OpeningKind, type PlanModel, type Point, type RoomType, type Rotation, type WallKind } from './types'

/** Catalogue d'objets rangé par pièce (les 23 types, chacun une seule fois). */
const OBJECT_GROUPS: { title: string; types: ObjectType[] }[] = [
  { title: 'Structure', types: ['escalier', 'tremie', 'rambarde'] },
  { title: 'Cuisine', types: ['cuisine', 'plan-travail', 'evier', 'taque', 'colonne', 'frigo'] },
  { title: 'Salon et séjour', types: ['canape', 'tv', 'meuble-tv', 'table', 'table-basse', 'etagere', 'plante', 'lampe'] },
  { title: 'Chambre et bureau', types: ['lit', 'commode', 'bureau'] },
  { title: 'Salle de bain', types: ['baignoire', 'douche', 'wc'] },
]

/** Texte d'aide « au doigt » → version « à la souris » (PC). */
function mouseText(touch: string): string {
  return touch
    .replace('Appui prolongé puis glisse : le rez bleu suit ton doigt', 'Glisse : le rez bleu suit la souris')
    .replace(/Touchez/g, 'Cliquez')
    .replace(/Touche /g, 'Clique ')
    .replace(/touchez/g, 'cliquez')
    .replace(/touche /g, 'clique ')
}

/** Tuile du catalogue : un petit rectangle à l'échelle de l'objet, dans sa couleur du plan. */
function ObjectTile({ type, active, onPick }: { type: ObjectType; active: boolean; onPick: () => void }) {
  const spec = OBJECT_SPECS[type]
  const longest = Math.max(spec.w, spec.d)
  return (
    <button className="tile" aria-pressed={active} onClick={onPick}>
      <span className="tile-slot">
        <span
          className="tile-shape"
          style={{ width: Math.max(6, (spec.w / longest) * 30), height: Math.max(6, (spec.d / longest) * 30), background: spec.color }}
        />
      </span>
      {spec.label}
    </button>
  )
}

/** Onglets de l'éditeur (étendu aux pièces et aux objets dans les tâches suivantes). */
export type EditorTab = 'murs' | 'pieces' | 'objets' | 'ouvertures' | 'calage'

const WIDTH_CHOICES = [8, 10, 12, 15, 20]
const HISTORY_LIMIT = 50
/** Rayon d'aimantation et de sélection, en pixels de l'écran. */
const SNAP_SCREEN_PX = 24
/** En dessous, un appui sur un coin de pièce reste un toucher (la main tremble un peu). */
const DRAG_START_PX = 6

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
  const [tab, setTab] = useState<EditorTab>('murs')
  const [corners, setCorners] = useState<Point[]>([])
  const [naming, setNaming] = useState(false)
  const [selectedRoom, setSelectedRoom] = useState<number | undefined>(undefined)
  const [customName, setCustomName] = useState('')
  const [objType, setObjType] = useState<ObjectType>('canape')
  const [selectedObj, setSelectedObj] = useState<number | undefined>(undefined)
  const [openKind, setOpenKind] = useState<OpeningKind>('porte')
  const [selectedOpening, setSelectedOpening] = useState<number | undefined>(undefined)
  const [plans, setPlans] = useState<FloorPlan[]>([])
  const [floorOf, setFloorOf] = useState<number | undefined>(plan.floorOf)
  const [aiPanel, setAiPanel] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiMessage, setAiMessage] = useState<string | undefined>(undefined)
  const aiAbort = useRef<AbortController | undefined>(undefined)
  const [offset, setOffset] = useState<{ x: number; z: number }>(plan.floorOffset ?? { x: 0, z: 0 })
  const offsetRef = useRef(offset)
  const calageDrag = useRef<{ pct: Point; offset: { x: number; z: number } } | undefined>(undefined)
  const dragging = useRef<{ id: number; before: PlanModel; latest: PlanModel } | undefined>(undefined)
  const cornerDrag = useRef<{ from: Point; start: { x: number; y: number }; mouse: boolean; before: PlanModel; latest: PlanModel } | undefined>(undefined)
  const { box, view, w, h, zoomBy, recenter, handlers } = useZoomPan(
    plan.width,
    plan.height,
    handleTap,
    tab === 'objets'
      ? { at: grabObject, drag: dragObject, drop: dropObject }
      : tab === 'calage'
        ? { at: grabCalage, drag: dragCalage, drop: dropCalage }
        : tab === 'pieces' && !naming && corners.length === 0
          ? { at: grabCorner, drag: dragCorner, drop: dropCorner }
          : undefined,
  )

  function changeOffset(next: { x: number; z: number }) {
    offsetRef.current = next
    setOffset(next)
  }

  /** Calage : appui prolongé puis glisser, le rez (en bleu) suit le doigt. */
  function grabCalage(pos: { x: number; y: number }): boolean {
    const pct = screenToPercent(view, w, h, pos.x, pos.y)
    if (!pct) return false
    calageDrag.current = { pct, offset: offsetRef.current }
    return true
  }

  function dragCalage(pos: { x: number; y: number }) {
    const d = calageDrag.current
    const pct = screenToPercent(view, w, h, pos.x, pos.y)
    if (!d || !pct) return
    const heightMeters = (model.widthMeters * plan.height) / plan.width
    // le rez suit le doigt : l'étage, lui, se décale dans l'autre sens
    changeOffset({
      x: d.offset.x - ((pct.x - d.pct.x) / 100) * model.widthMeters,
      z: d.offset.z - ((pct.y - d.pct.y) / 100) * heightMeters,
    })
  }

  function dropCalage() {
    calageDrag.current = undefined
    void saveFloorOffset(plan.id, offsetRef.current)
  }

  /** Boutons du calage : le rez bleu se déplace de `meters` dans la direction choisie. */
  function nudge(dx: number, dz: number) {
    const next = { x: offsetRef.current.x - dx, z: offsetRef.current.z - dz }
    changeOffset(next)
    void saveFloorOffset(plan.id, next)
  }


  /** Coin de pièce : on l'attrape pour le déplacer. */
  function grabCorner(pos: { x: number; y: number }, pointerType: string): boolean {
    const pct = screenToPercent(view, w, h, pos.x, pos.y)
    if (!pct) return false
    const from = roomCornerAt(pct, model.rooms, plan, SNAP_SCREEN_PX / ((w * view.k) / plan.width))
    if (!from) return false
    cornerDrag.current = { from, start: pos, mouse: pointerType === 'mouse', before: model, latest: model }
    return true
  }

  function dragCorner(pos: { x: number; y: number }) {
    const d = cornerDrag.current
    const pct = screenToPercent(view, w, h, pos.x, pos.y)
    if (!d || !pct) return
    if (d.latest === d.before && Math.hypot(pos.x - d.start.x, pos.y - d.start.y) < DRAG_START_PX) return
    const radius = SNAP_SCREEN_PX / ((w * view.k) / plan.width)
    const next = moveRoomCorner(d.before, d.from, snapPoint(pct, d.before.walls, plan, radius, undefined, false), plan)
    d.latest = next
    setModel(next)
  }

  /** Relâche : un seul pas d'historique ; un clic de souris sans déplacement commence une nouvelle pièce. */
  function dropCorner() {
    const d = cornerDrag.current
    cornerDrag.current = undefined
    if (!d) return
    if (d.latest === d.before) {
      // au doigt, un simple toucher passe par handleTap : un appui long relâché ne fait rien
      if (d.mouse) setCorners([d.from])
      return
    }
    history.current = [...history.current, d.before].slice(-HISTORY_LIMIT)
    setCanUndo(true)
    void saveModel(plan.id, d.latest)
  }

  /** Appui prolongé (ou clic souris) sur un objet : on l'attrape pour le déplacer. */
  function grabObject(pos: { x: number; y: number }): boolean {
    const pct = screenToPercent(view, w, h, pos.x, pos.y)
    if (!pct) return false
    const radius = SNAP_SCREEN_PX / ((w * view.k) / plan.width)
    const hit = objectAt(pct, model.objects, plan, radius)
    if (!hit) return false
    setSelectedObj(hit.id)
    dragging.current = { id: hit.id, before: model, latest: model }
    return true
  }

  function dragObject(pos: { x: number; y: number }) {
    const d = dragging.current
    const pct = screenToPercent(view, w, h, pos.x, pos.y)
    if (!d || !pct) return
    const moving = d.before.objects.find((o) => o.id === d.id)
    if (!moving) return
    const radius = SNAP_SCREEN_PX / ((w * view.k) / plan.width)
    const snapped = snapPlacement({
      type: moving.type,
      rotation: moving.rotation,
      size: moving.size,
      p: pct,
      walls: d.before.walls,
      objects: d.before.objects,
      ignoreId: d.id,
      plan,
      model: d.before,
      radiusPx: radius,
    })
    const next = moveObject(d.before, d.id, snapped.p, snapped.rotation as Rotation)
    d.latest = next
    setModel(next)
  }

  /** Relâche : un seul pas d'historique pour tout le déplacement. */
  function dropObject() {
    const d = dragging.current
    dragging.current = undefined
    if (!d || d.latest === d.before) return
    history.current = [...history.current, d.before].slice(-HISTORY_LIMIT)
    setCanUndo(true)
    void saveModel(plan.id, d.latest)
  }

  /** Applique un changement : garde l'état précédent pour « Annuler » et enregistre sur le téléphone. */
  function commit(next: PlanModel) {
    if (next === model) return
    history.current = [...history.current, model].slice(-HISTORY_LIMIT)
    setCanUndo(true)
    setModel(next)
    void saveModel(plan.id, next)
  }

  /** Demande à l'IA de créer la maquette depuis l'image ; un seul pas d'historique, « Annuler » revient en arrière. */
  async function createWithAi() {
    const key = loadAiKey()
    if (!key) {
      setAiPanel(true)
      return
    }
    const hasContent = model.walls.length + model.rooms.length + model.objects.length > 0
    if (hasContent && !(await confirmDialog('Remplacer la maquette actuelle par celle de l’IA ? (Tu pourras annuler.)', 'Remplacer'))) return
    const controller = new AbortController()
    aiAbort.current = controller
    setAiBusy(true)
    setAiMessage(undefined)
    try {
      const response = await askAiForModel(plan.image, key, controller.signal)
      const next = modelFromAi(response, { widthMeters: base?.model?.widthMeters })
      commit(next)
      setAiMessage(`L’IA a placé ${next.walls.length} murs, ${next.rooms.length} pièces et ${next.objects.length} objets. Vérifie et corrige à la main si besoin.`)
    } catch (e) {
      setAiMessage(AI_ERROR_MESSAGES[kindOfError(e)])
    } finally {
      aiAbort.current = undefined
      setAiBusy(false)
    }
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
    if (tab === 'calage') return
    const pct = screenToPercent(view, w, h, pos.x, pos.y)
    if (!pct) return // hors du plan
    // Rayon voulu en pixels d'écran → en pixels de l'image
    const radius = SNAP_SCREEN_PX / ((w * view.k) / plan.width)

    if (erasing) {
      const wall = wallAt(pct, model.walls, plan, radius)
      if (wall) commit(removeWall(model, wall.id))
      return
    }

    if (tab === 'ouvertures') {
      const existing = openingHit(pct, model, plan, radius)
      if (existing) {
        setSelectedOpening(existing.id)
        return
      }
      const onWall = openingAt(pct, model, plan, radius)
      if (!onWall) return
      setSelectedOpening(model.nextId) // la nouvelle ouverture prend le prochain identifiant
      commit(addOpening(model, onWall.wallId, onWall.t, openKind))
      return
    }

    if (tab === 'objets') {
      // En plaçant un petit objet (TV, lampe…), un toucher sur un meuble y pose l'objet au lieu de choisir le meuble
      const touchable = isStackable(objType) ? model.objects.filter((o) => !isSupport(o.type)) : model.objects
      const existing = objectAt(pct, touchable, plan, radius)
      if (existing) {
        setSelectedObj(existing.id)
        return
      }
      setSelectedObj(model.nextId) // le nouvel objet prend le prochain identifiant
      const placed = snapPlacement({
        type: objType,
        rotation: 0,
        p: pct,
        walls: model.walls,
        objects: model.objects,
        plan,
        model,
        radiusPx: radius,
      })
      commit(addObject(model, objType, placed.p, placed.rotation as Rotation))
      return
    }

    if (tab === 'pieces') {
      if (naming) return // on choisit le nom : les touchers sur le plan sont ignorés
      // d'abord un coin de pièce existant, pour que les voisines le partagent
      setCorners([...corners, roomCornerAt(pct, model.rooms, plan, radius) ?? snapPoint(pct, model.walls, plan, radius, undefined, false)])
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

  // Autres plans : pour choisir de quel plan celui-ci est l'étage
  useEffect(() => {
    let alive = true
    void db.plans.toArray().then((list) => {
      if (alive) setPlans(list)
    })
    return () => {
      alive = false
    }
  }, [])
  const others = plans.map((p) => (p.id === plan.id ? { ...p, floorOf } : p))
  const stack = stackOf(others, plan.id)
  const base = stack[0] && stack[0].id !== plan.id ? stack[0] : undefined
  // le plan du dessous, tel qu'il se placerait sur ce plan-ci (en %), pour caler et tracer par-dessus
  const belowShift = base ? offsetToPercent(offset, { width: base.width, height: base.height }, base.model?.widthMeters ?? model.widthMeters) : undefined

  /** Déclare ce plan comme étage d'un autre : il reprend la largeur en mètres de ce plan, pour se poser pile dessus. */
  async function setFloor(belowId: number | undefined) {
    setFloorOf(belowId)
    await saveFloorOf(plan.id, belowId)
    const below = plans.find((p) => p.id === belowId)
    if (below) {
      const baseModel = stackOf(plans.map((p) => (p.id === plan.id ? { ...p, floorOf: belowId } : p)), plan.id)[0]?.model
      if (baseModel && baseModel.widthMeters !== model.widthMeters) commit({ ...model, widthMeters: baseModel.widthMeters })
    }
  }

  function setWidth(meters: number) {
    const next = { ...model, widthMeters: meters }
    setModel(next)
    void saveModel(plan.id, next)
  }

  function switchTab(next: EditorTab) {
    setTab(next)
    setAnchor(undefined)
    setErasing(false)
    setCorners([])
    setNaming(false)
    setCustomName('')
    setSelectedRoom(undefined)
    setSelectedObj(undefined)
    setSelectedOpening(undefined)
  }

  function finishRoom(type: RoomType, label: string) {
    commit(addRoom(model, corners, label, type))
    setCorners([])
    setNaming(false)
    setCustomName('')
  }

  async function deleteObject() {
    if (selectedObj === undefined) return
    if (await confirmDialog('Supprimer cet objet ?')) {
      commit(removeObject(model, selectedObj))
      setSelectedObj(undefined)
    }
  }

  async function deleteRoom(id: number, name: string) {
    if (await confirmDialog(`Supprimer la pièce « ${name} » ?`)) commit(removeRoom(model, id))
  }

  const selectedObject = model.objects.find((o) => o.id === selectedObj)
  const roomPicked = model.rooms.find((r) => r.id === selectedRoom)

  /** Raccourcis clavier (PC) : Ctrl+Z, et pour l'objet choisi Suppr, R et les flèches. */
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        undo()
        return
      }
      if (tab !== 'objets' || !selectedObject) return
      const step = e.shiftKey ? 0.25 : 0.05
      const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
      const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0
      if (e.key === 'Delete') {
        e.preventDefault()
        void deleteObject()
      } else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
        commit(updateObject(model, selectedObject.id, { rotation: selectedObject.rotation + 15 }))
      } else if (dx !== 0 || dy !== 0) {
        e.preventDefault()
        const heightMeters = (model.widthMeters * plan.height) / plan.width
        commit(
          updateObject(model, selectedObject.id, {
            x: Math.min(100, Math.max(0, selectedObject.x + (dx / model.widthMeters) * 100)),
            y: Math.min(100, Math.max(0, selectedObject.y + (dy / heightMeters) * 100)),
          }),
        )
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const selectedOpeningObj = (model.openings ?? []).find((o) => o.id === selectedOpening)

  const endpoints = model.walls.flatMap((wall) => [
    { key: `${wall.id}a`, x: wall.x1, y: wall.y1 },
    { key: `${wall.id}b`, x: wall.x2, y: wall.y2 },
  ])

  const hintText: string =
    tab === 'calage'
              ? 'Appui prolongé puis glisse : le rez bleu suit ton doigt'
              : tab === 'ouvertures'
              ? 'Touchez un mur pour y poser la porte, la fenêtre ou la baie'
              : tab === 'objets'
              ? 'Choisissez un objet, puis touchez le plan pour le placer'
              : tab === 'pieces'
              ? naming
                ? 'Choisissez le type de pièce'
                : corners.length === 0 && model.rooms.length > 0
                  ? 'Glisse un coin bleu pour le déplacer, ou touche le plan pour une nouvelle pièce'
                  : corners.length < 3
                  ? 'Touchez les coins de la pièce, un par un'
                  : 'Continuez, ou touchez « Terminer la pièce »'
              : erasing
              ? 'Touchez un mur pour le supprimer'
              : anchor
                ? 'Touchez le point suivant du mur'
                : 'Touchez le point de départ d’un mur'

  const undoChip = (
    <button className="chip" onClick={undo} disabled={!canUndo} title="Annuler (Ctrl+Z)">
      <Icon name="undo" /> Annuler
    </button>
  )

  return (
    <div className="viewer editor">
      <div className="viewer-bar editor-top">
        <button className="quiet-btn" onClick={onClose}>
          <Icon name="back" /> Fermer
        </button>
        <strong className="viewer-title">Maquette</strong>
        <button className="quiet-btn ai-btn" disabled={aiBusy} onClick={() => void createWithAi()}>
          <Icon name="sparkle" /> IA
        </button>
        <button className={'quiet-btn settings-btn' + (settingsOpen ? ' on' : '')} aria-label="Réglages" aria-pressed={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>
          <Icon name="sliders" />
          <span className="settings-label">Réglages</span>
        </button>
      </div>

      <div className="editor-ai">
        {aiBusy && (
          <div className="ai-banner">
            <span>L’IA regarde ton plan… (jusqu’à 1 à 2 minutes)</span>
            <button className="chip" onClick={() => aiAbort.current?.abort()}>Arrêter</button>
          </div>
        )}
        {aiMessage && !aiBusy && <p className="editor-hint ai-result">{aiMessage}</p>}
        {aiPanel && <AiPanel onClose={() => setAiPanel(false)} />}
      </div>

      {settingsOpen && <div className="sheet-backdrop" onClick={() => setSettingsOpen(false)} />}
      <div className={'settings-sheet' + (settingsOpen ? ' open' : '')}>
        <p className="editor-label settings-title">Réglages</p>
        {base ? (
          <p className="editor-hint">Largeur reprise de « {base.name} » ({model.widthMeters} m).</p>
        ) : (
          <div className="chips widths">
            <span className="editor-label">Maison large de :</span>
            {WIDTH_CHOICES.map((m) => (
              <button key={m} className={'chip' + (model.widthMeters === m ? ' active' : '')} onClick={() => setWidth(m)}>
                {m} m
              </button>
            ))}
          </div>
        )}
        {plans.length > 1 && (
          <div className="chips widths">
            <span className="editor-label">Étage au-dessus de :</span>
            <button className={'chip' + (floorOf === undefined ? ' active' : '')} onClick={() => void setFloor(undefined)}>
              Aucun
            </button>
            {plans
              .filter((p) => p.id !== plan.id && canStackOn(others, plan.id, p.id))
              .map((p) => (
                <button key={p.id} className={'chip' + (floorOf === p.id ? ' active' : '')} onClick={() => void setFloor(p.id)}>
                  {p.name}
                </button>
              ))}
          </div>
        )}
        <div className="chips">
          <span className="editor-label">Intelligence artificielle :</span>
          <button className="chip" onClick={() => setAiPanel(true)}>
            <Icon name="sparkle" /> Clé IA
          </button>
        </div>
      </div>

      <div className="editor-tools">
        {tab === 'murs' ? (
          <div className="chips">
            {undoChip}
            <button className={'chip' + (kind === 'mur' && !erasing ? ' active' : '')} onClick={() => { setKind('mur'); setErasing(false) }}>
              Mur
            </button>
            <button className={'chip' + (kind === 'cloison' && !erasing ? ' active' : '')} onClick={() => { setKind('cloison'); setErasing(false) }}>
              Cloison
            </button>
            <button className={'chip' + (erasing ? ' active' : '')} onClick={() => { setErasing(!erasing); setAnchor(undefined) }}>
              <Icon name="trash" /> Effacer
            </button>
            <button className="chip" onClick={() => setAnchor(undefined)} disabled={!anchor}>
              <Icon name="check" /> Terminer
            </button>
          </div>
        ) : tab === 'calage' && base ? (
          <div className="chips">
            <span className="editor-label">10 cm</span>
            <button className="chip" aria-label="10 cm à gauche" onClick={() => nudge(-0.1, 0)}>◀</button>
            <button className="chip" aria-label="10 cm à droite" onClick={() => nudge(0.1, 0)}>▶</button>
            <button className="chip" aria-label="10 cm vers le haut" onClick={() => nudge(0, -0.1)}>▲</button>
            <button className="chip" aria-label="10 cm vers le bas" onClick={() => nudge(0, 0.1)}>▼</button>
            <span className="editor-label">1 m</span>
            <button className="chip" aria-label="1 m à gauche" onClick={() => nudge(-1, 0)}>◀</button>
            <button className="chip" aria-label="1 m à droite" onClick={() => nudge(1, 0)}>▶</button>
            <button className="chip" aria-label="1 m vers le haut" onClick={() => nudge(0, -1)}>▲</button>
            <button className="chip" aria-label="1 m vers le bas" onClick={() => nudge(0, 1)}>▼</button>
            <button
              className="chip"
              disabled={offset.x === 0 && offset.z === 0}
              onClick={() => {
                changeOffset({ x: 0, z: 0 })
                void saveFloorOffset(plan.id, { x: 0, z: 0 })
              }}
            >
              Remettre à zéro
            </button>
          </div>
        ) : tab === 'ouvertures' ? (
          <>
            <div className="chips">
              {undoChip}
              {(Object.keys(OPENING_SPECS) as OpeningKind[]).map((k) => (
                <button key={k} className={'chip' + (openKind === k ? ' active' : '')} onClick={() => setOpenKind(k)}>
                  {OPENING_SPECS[k].label}
                </button>
              ))}
              <button
                className="chip"
                disabled={selectedOpening === undefined}
                onClick={() => {
                  if (selectedOpening !== undefined) commit(removeOpening(model, selectedOpening))
                  setSelectedOpening(undefined)
                }}
              >
                <Icon name="trash" /> Supprimer
              </button>
            </div>
            {selectedOpeningObj && (
              <div className="size-row">
                <MeterField label="Largeur (m)" value={selectedOpeningObj.width} min={0.4} max={6} onCommit={(v) => commit(setOpeningWidth(model, selectedOpeningObj.id, v))} />
              </div>
            )}
          </>
        ) : tab === 'objets' ? (
          <>
            <div className="object-catalog">
              {OBJECT_GROUPS.map((g) => (
                <div key={g.title} className="catalog-group">
                  <p className="catalog-title">{g.title}</p>
                  <div className="catalog-grid">
                    {g.types.map((t) => (
                      <ObjectTile key={t} type={t} active={objType === t} onPick={() => setObjType(t)} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="chips">
              {undoChip}
              <button className="chip" disabled={selectedObj === undefined} title="Tourner (R)" onClick={() => selectedObj !== undefined && commit(rotateObject(model, selectedObj))}>
                <Icon name="turnRight" /> Tourner
              </button>
              <button className="chip" disabled={selectedObj === undefined} title="Supprimer (Suppr)" onClick={() => void deleteObject()}>
                <Icon name="trash" /> Supprimer
              </button>
            </div>
            {selectedObject && (
              <>
              <div className="size-row">
                <MeterField label="Longueur (m)" value={effectiveSize(selectedObject).w} min={0.2} max={8} onCommit={(v) => commit(updateObject(model, selectedObject.id, { size: { w: v } }))} />
                <MeterField label="Profondeur (m)" value={effectiveSize(selectedObject).d} min={0.2} max={8} onCommit={(v) => commit(updateObject(model, selectedObject.id, { size: { d: v } }))} />
                <span className="pc-only">
                  <MeterField label="Hauteur (m)" value={effectiveSize(selectedObject).h} min={0.2} max={8} onCommit={(v) => commit(updateObject(model, selectedObject.id, { size: { h: v } }))} />
                </span>
                <span className="pc-only">
                  <MeterField label="Rotation (°)" value={selectedObject.rotation} min={0} max={360} onCommit={(v) => commit(updateObject(model, selectedObject.id, { rotation: v }))} />
                </span>
              </div>
              </>
            )}
            <p className="editor-hint shortcuts pc-only">Clavier : Suppr supprime · R tourne de 15° · flèches déplacent de 5 cm (Maj : 25 cm) · Ctrl+Z annule.</p>
            {isStackable(objType) && (
              <p className="editor-hint">
                <span className="hint-touch">Touchez un meuble pour y poser l’objet.</span>
                <span className="hint-mouse">Cliquez un meuble pour y poser l’objet.</span>
              </p>
            )}
          </>
        ) : naming ? (
          <>
            <p className="editor-label">Quelle pièce est-ce ?</p>
            <div className="chips wrap">
              {ROOM_PRESETS.map((r) => (
                <button key={r.type} className="chip" onClick={() => finishRoom(r.type, r.label)}>{r.label}</button>
              ))}
            </div>
            <div className="custom-name">
              <input
                type="text"
                value={customName}
                placeholder="Autre nom (buanderie, chaufferie…)"
                maxLength={30}
                onChange={(e) => setCustomName(e.target.value)}
              />
              <button className="btn primary" disabled={!customName.trim()} onClick={() => finishRoom('autre', customName.trim())}>
                OK
              </button>
            </div>
          </>
        ) : (
          <>
          <div className="chips">
            {undoChip}
            <button className="chip" onClick={() => setCorners(corners.slice(0, -1))} disabled={corners.length === 0}>
              <Icon name="undo" /> Dernier point
            </button>
            <button className="chip" onClick={() => setNaming(true)} disabled={corners.length < 3}>
              <Icon name="check" /> Terminer la pièce
            </button>
          </div>
          <div className="chips">
            {model.rooms.map((r) => (
              <button
                key={r.id}
                className={'chip' + (r.id === selectedRoom ? ' active' : '')}
                onClick={() => setSelectedRoom(r.id === selectedRoom ? undefined : r.id)}
              >
                <span className="swatch-dot" style={{ background: roomColor(r) }} />
                {r.name}
              </button>
            ))}
          </div>
          {roomPicked && (
            <div className="chips wrap swatches" role="group" aria-label={`Couleur de ${roomPicked.name}`}>
              {ROOM_COLORS.map((c) => (
                <button
                  key={c}
                  className={'swatch' + (roomPicked.color === c ? ' active' : '')}
                  style={{ background: c }}
                  aria-label={`Couleur ${c}`}
                  onClick={() => commit(setRoomColor(model, roomPicked.id, c))}
                />
              ))}
              <button className="chip" disabled={!roomPicked.color} onClick={() => commit(setRoomColor(model, roomPicked.id, undefined))}>
                Couleur d’origine
              </button>
              <button className="chip" onClick={() => void deleteRoom(roomPicked.id, roomPicked.name)}>
                <Icon name="trash" /> Supprimer
              </button>
            </div>
          )}
          </>
        )}
      </div>

      <div className="editor-plan">
      <div ref={box} className="viewer-area" {...handlers}>
        {url && w > 0 && (
          <div
            className="viewer-plan"
            style={{ width: w, height: h, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
          >
            <img src={url} alt={plan.name} draggable={false} />
            <svg className="wall-layer" viewBox="0 0 100 100" preserveAspectRatio="none">
              {base && belowShift && (base.model?.walls ?? []).map((wl) => (
                <line
                  key={'dessous' + wl.id}
                  className="below-wall"
                  x1={wl.x1 - belowShift.x}
                  y1={wl.y1 - belowShift.y}
                  x2={wl.x2 - belowShift.x}
                  y2={wl.y2 - belowShift.y}
                />
              ))}
              {model.rooms.map((r) => (
                <polygon
                  key={r.id}
                  className="room-shape"
                  points={r.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill={roomColor(r)}
                />
              ))}
              {corners.length > 1 && (
                <polyline className="room-draft" points={corners.map((p) => `${p.x},${p.y}`).join(' ')} />
              )}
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
              {(model.openings ?? []).map((o) => {
                const wall = model.walls.find((wl) => wl.id === o.wallId)
                if (!wall) return null
                const seg = openingSegment(o, wall, plan, model)
                return (
                  <line
                    key={o.id}
                    className={'opening ' + o.kind + (o.id === selectedOpening ? ' selected' : '')}
                    x1={seg.x1}
                    y1={seg.y1}
                    x2={seg.x2}
                    y2={seg.y2}
                  />
                )
              })}
            </svg>
            {model.objects.map((o) => {
              const spec = { ...OBJECT_SPECS[o.type], ...effectiveSize(o) }
              const heightMeters = (model.widthMeters * plan.height) / plan.width
              return (
                <div
                  key={o.id}
                  className={'object-shape' + (o.id === selectedObj ? ' selected' : '')}
                  style={{
                    left: `${o.x}%`,
                    top: `${o.y}%`,
                    width: `${(spec.w / model.widthMeters) * 100}%`,
                    height: `${(spec.d / heightMeters) * 100}%`,
                    background: spec.color,
                    transform: `translate(-50%, -50%) rotate(${o.rotation}deg)`,
                  }}
                >
                  {showObjectLabel({ selected: o.id === selectedObj, zoom: view.k }) && (
                    <span style={{ transform: `rotate(${-o.rotation}deg)` }}>{spec.label}</span>
                  )}
                </div>
              )
            })}
            {endpoints.map((e) => (
              <div
                key={e.key}
                className="endpoint"
                style={{ left: `${e.x}%`, top: `${e.y}%`, transform: `translate(-50%, -50%) scale(${1 / view.k})` }}
              />
            ))}
            {tab === 'pieces' &&
              model.rooms.flatMap((r) =>
                r.points.map((c, i) => (
                  <div
                    key={`${r.id}-${i}`}
                    className="endpoint room-corner"
                    style={{ left: `${c.x}%`, top: `${c.y}%`, transform: `translate(-50%, -50%) scale(${1 / view.k})` }}
                  />
                )),
              )}
            {corners.map((c, i) => (
              <div
                key={i}
                className="endpoint anchor"
                style={{ left: `${c.x}%`, top: `${c.y}%`, transform: `translate(-50%, -50%) scale(${1 / view.k})` }}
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
      <ZoomBar floating zoomBy={zoomBy} recenter={recenter} />
      </div>

      <p className="viewer-hint">
        <span className="hint-touch">{hintText}</span>
        <span className="hint-mouse">{mouseText(hintText)}</span>
      </p>
      <div className="chips tabs editor-tabs">
        <button className={'chip' + (tab === 'murs' ? ' active' : '')} onClick={() => switchTab('murs')}>Murs</button>
        <button className={'chip' + (tab === 'pieces' ? ' active' : '')} onClick={() => switchTab('pieces')}>Pièces</button>
        <button className={'chip' + (tab === 'objets' ? ' active' : '')} onClick={() => switchTab('objets')}>Objets</button>
        <button className={'chip' + (tab === 'ouvertures' ? ' active' : '')} onClick={() => switchTab('ouvertures')}>Ouvertures</button>
        {base && <button className={'chip' + (tab === 'calage' ? ' active' : '')} onClick={() => switchTab('calage')}>Calage</button>}
      </div>
    </div>
  )
}
