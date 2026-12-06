import { useEffect, useRef, useState } from 'react'
import type { Plan, Task } from '../db'
import { STATUS_COLOR } from '../status'
import type { TaskWithStatus } from '../useTasks'
import { useBackButton } from '../backButton'
import { useBlobUrl } from '../useBlobUrl'
import { cameraOffset, clampZoom3d, floorColor, frontWallScale, hasWebGL, isDesktopScreen, metersPerPixel, nearestPoint, panTarget, pinPosition, pixelRatioFor, STYLE, toWorld } from './scene3d'
import { wallPieces } from './openings'
import { objectBoxes, OBJECT_SPECS } from './objects'
import { itemOpacity, roomOfPoint, wallTouchesRoom } from './rooms'
import { DEFAULT_LEGEND, loadLegend, saveLegend, type LegendSettings } from './legend'
import { emptyModel, type ModelObject, type Room, type Wall } from './types'

const START_YAW = Math.PI / 4
const TURN_STEP = Math.PI / 12 // 15°
const DRAG_TURN_SPEED = 0.01 // radians par pixel glissé

/** Commandes de la scène exposées aux boutons. */
interface Controls {
  turn: (delta: number) => void
  reset: () => void
  /** Met en valeur une pièce (les autres s'estompent) ; undefined = tout afficher. */
  select: (room: Room | undefined) => void
  /** Remplace les épingles de tâches affichées. */
  setPins: (tasks: TaskWithStatus[]) => void
  setLabelsVisible: (visible: boolean) => void
  setPinsVisible: (visible: boolean) => void
  setLowerFrontWalls: (lower: boolean) => void
  setSelectedPin: (taskId: number | undefined) => void
}

const ACCENT = '#fbbf24'
const FLOOR_OPACITY = 0.92
const TAP_SLOP_PX = 8
const PIN_TAP_RADIUS_PX = 32

/**
 * Vue 3D isométrique de la maquette : un doigt tourne, le pincement zoome un peu, deux doigts déplacent.
 * Rend sa barre du haut et occupe toute la hauteur restante ; à placer dans un `.viewer`.
 */
export function View3D({
  plan,
  tasks,
  onOpenTask,
  sheetOpen = false,
  selectedTaskId,
  onClose,
  onEditModel,
}: {
  plan: Plan
  tasks: TaskWithStatus[]
  onOpenTask: (task: Task) => void
  /** Une fiche de tâche est ouverte sous la 3D : on libère de la place. */
  sheetOpen?: boolean
  /** Tâche dont la fiche est ouverte : son épingle est mise en évidence. */
  selectedTaskId?: number
  onClose: () => void
  onEditModel: () => void
}) {
  useBackButton(onClose)
  const tasksRef = useRef(tasks)
  const openTaskRef = useRef(onOpenTask)
  useEffect(() => {
    openTaskRef.current = onOpenTask
  })
  useEffect(() => {
    tasksRef.current = tasks
    controls.current?.setPins(tasks)
  }, [tasks])
  const url = useBlobUrl(plan.image)
  const model = plan.model ?? emptyModel()
  const hasWalls = model.walls.length > 0
  const [webgl] = useState(() => hasWebGL())
  const area = useRef<HTMLDivElement>(null)
  const controls = useRef<Controls | undefined>(undefined)
  const [selectedId, setSelectedId] = useState<number | undefined>(undefined)
  const [legend, setLegend] = useState<LegendSettings>(() => loadLegend())
  const [legendOpen, setLegendOpen] = useState(false)
  const legendRef = useRef<LegendSettings>(DEFAULT_LEGEND)
  const selectedTaskRef = useRef<number | undefined>(undefined)
  const selectedRoom = model.rooms.find((r) => r.id === selectedId)
  const selectedRef = useRef<Room | undefined>(undefined)

  useEffect(() => {
    const mount = area.current
    if (!mount || !webgl || !hasWalls || !url) return
    let disposed = false
    let cleanup = () => {}

    void (async () => {
      const THREE = await import('three')
      if (disposed) return

      const renderer = new THREE.WebGLRenderer({ antialias: true })
      const desktop = isDesktopScreen()
      renderer.setPixelRatio(pixelRatioFor(window.devicePixelRatio, desktop))
      renderer.setClearColor(STYLE.background)
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      mount.appendChild(renderer.domElement)
      renderer.domElement.style.cssText = 'width:100%;height:100%;display:block'

      const scene = new THREE.Scene()
      scene.add(new THREE.AmbientLight(0xfff4e0, 0.95))
      const sun = new THREE.DirectionalLight(0xffffff, 1.1)
      sun.castShadow = true
      scene.add(sun)
      scene.add(sun.target)

      // Dimensions du plan en mètres, et centre
      const mpp = metersPerPixel(plan, model.widthMeters)
      const widthM = plan.width * mpp
      const heightM = plan.height * mpp
      const center = toWorld({ x: 50, y: 50 }, plan, model.widthMeters)

      // Lumière du soleil : ombres douces sur toute la maquette
      const reach = Math.max(widthM, heightM) * 0.75
      sun.position.set(center.x + reach * 0.6, reach * 1.1, center.z + reach * 0.5)
      sun.target.position.set(center.x, 0, center.z)
      const shadowSize = desktop ? 4096 : 2048
      sun.shadow.mapSize.set(shadowSize, shadowSize)
      sun.shadow.camera.left = -reach
      sun.shadow.camera.right = reach
      sun.shadow.camera.top = reach
      sun.shadow.camera.bottom = -reach
      sun.shadow.camera.near = 0.5
      sun.shadow.camera.far = reach * 4
      sun.shadow.bias = -0.0005
      sun.shadow.normalBias = 0.03
      sun.shadow.radius = 4

      // Sol : l'image du plan, à 60 % d'opacité pour vérifier l'alignement des murs
      const floorGeometry = new THREE.PlaneGeometry(widthM, heightM)
      const floorMaterial = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.45, color: 0xffffff })
      const floor = new THREE.Mesh(floorGeometry, floorMaterial)
      floor.rotation.x = -Math.PI / 2
      floor.position.set(center.x, 0, center.z)
      floor.receiveShadow = true
      scene.add(floor)
      const texture = new THREE.TextureLoader().load(url, () => requestRender())
      texture.colorSpace = THREE.SRGBColorSpace
      floorMaterial.map = texture
      floorMaterial.needsUpdate = true

      // Murs
      const wallGeometries: import('three').BoxGeometry[] = []
      const wallMaterials: import('three').MeshLambertMaterial[] = []
      const wallItems: {
        material: import('three').MeshLambertMaterial
        wall: Wall
        parts: { mesh: import('three').Mesh; baseY: number }[]
      }[] = []
      for (const wall of model.walls) {
        // un mur = plusieurs pièces quand il a des portes ou fenêtres ; elles partagent un matériau
        const pieces = wallPieces(wall, model.openings ?? [], plan, model)
        const material = new THREE.MeshLambertMaterial({ color: pieces[0].color })
        wallMaterials.push(material)
        const parts = pieces.map((box) => {
          const geometry = new THREE.BoxGeometry(box.sx, box.sy, box.sz)
          const mesh = new THREE.Mesh(geometry, material)
          mesh.position.set(box.cx, box.cy, box.cz)
          mesh.rotation.y = box.rotY
          mesh.castShadow = true
          mesh.receiveShadow = true
          scene.add(mesh)
          wallGeometries.push(geometry)
          return { mesh, baseY: box.cy }
        })
        wallItems.push({ material, wall, parts })
      }

      // Sols colorés des pièces, juste au-dessus du sol du plan
      const roomGeometries: import('three').ShapeGeometry[] = []
      const roomItems: { material: import('three').MeshLambertMaterial; room: Room; color: string }[] = []
      for (const room of model.rooms) {
        const shape = new THREE.Shape(
          room.points.map((pt) => {
            const w = toWorld(pt, plan, model.widthMeters)
            return new THREE.Vector2(w.x, -w.z) // une fois couché sur le sol, y devient -z
          }),
        )
        const geometry = new THREE.ShapeGeometry(shape)
        const color = floorColor(room.type)
        const material = new THREE.MeshLambertMaterial({ color, transparent: true, opacity: FLOOR_OPACITY, depthWrite: false, side: THREE.DoubleSide })
        const mesh = new THREE.Mesh(geometry, material)
        mesh.receiveShadow = true
        mesh.rotation.x = -Math.PI / 2
        mesh.position.y = 0.02
        scene.add(mesh)
        roomGeometries.push(geometry)
        roomItems.push({ material, room, color })
      }

      // Objets repères : une boîte par morceau, et une étiquette de taille constante à l'écran
      const objectGeometries: import('three').BoxGeometry[] = []
      const objectMaterials: import('three').MeshLambertMaterial[] = []
      const objectItems: { materials: import('three').MeshLambertMaterial[]; sprite: import('three').Sprite; obj: ModelObject }[] = []
      const labels: { sprite: import('three').Sprite; aspect: number }[] = []
      const labelResources: { texture: import('three').CanvasTexture; material: import('three').SpriteMaterial }[] = []
      for (const obj of model.objects) {
        const materials: import('three').MeshLambertMaterial[] = []
        let top = 0
        for (const box of objectBoxes(obj, plan, model)) {
          const geometry = new THREE.BoxGeometry(box.sx, box.sy, box.sz)
          const material = new THREE.MeshLambertMaterial({ color: box.color })
          const mesh = new THREE.Mesh(geometry, material)
          mesh.position.set(box.cx, box.cy, box.cz)
          mesh.rotation.y = box.rotY
          mesh.castShadow = true
          mesh.receiveShadow = true
          scene.add(mesh)
          objectGeometries.push(geometry)
          objectMaterials.push(material)
          materials.push(material)
          top = Math.max(top, box.cy + box.sy / 2)
        }
        const canvas = document.createElement('canvas')
        canvas.width = 256
        canvas.height = 64
        const g = canvas.getContext('2d')!
        g.font = 'bold 36px sans-serif'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.lineWidth = 8
        g.strokeStyle = '#000'
        g.fillStyle = '#fff'
        g.strokeText(OBJECT_SPECS[obj.type].label, 128, 32)
        g.fillText(OBJECT_SPECS[obj.type].label, 128, 32)
        const texture = new THREE.CanvasTexture(canvas)
        const spriteMaterial = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })
        const sprite = new THREE.Sprite(spriteMaterial)
        const w = toWorld(obj, plan, model.widthMeters)
        sprite.position.set(w.x, top + 0.5, w.z)
        sprite.renderOrder = 10
        scene.add(sprite)
        labels.push({ sprite, aspect: 4 })
        labelResources.push({ texture, material: spriteMaterial })
        objectItems.push({ materials, sprite, obj })
      }

      // Épingles de tâches : une bille colorée au-dessus des murs + un trait jusqu'au sol
      const pinSphere = new THREE.SphereGeometry(1, 16, 12)
      let pinsVisible = legendRef.current.taskPins
      let selectedPin: number | undefined = selectedTaskRef.current
      let pinItems: {
        task: Task
        sphere: import('three').Mesh
        halo: import('three').Mesh
        line: import('three').Line
        lineGeometry: import('three').BufferGeometry
        materials: import('three').Material[]
      }[] = []
      function clearPins() {
        for (const item of pinItems) {
          scene.remove(item.sphere)
          scene.remove(item.halo)
          scene.remove(item.line)
          item.lineGeometry.dispose()
          item.materials.forEach((m) => m.dispose())
        }
        pinItems = []
      }
      function setPins(list: TaskWithStatus[]) {
        clearPins()
        for (const task of list) {
          const pos = pinPosition(task, plan, model)
          const color = STATUS_COLOR[task.status]
          const sphereMaterial = new THREE.MeshBasicMaterial({ color })
          const sphere = new THREE.Mesh(pinSphere, sphereMaterial)
          sphere.position.set(pos.x, pos.y, pos.z)
          sphere.renderOrder = 5
          sphere.visible = pinsVisible
          const lineGeometry = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(pos.x, 0, pos.z),
            new THREE.Vector3(pos.x, pos.y, pos.z),
          ])
          const haloMaterial = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.75, depthTest: false })
          const halo = new THREE.Mesh(pinSphere, haloMaterial)
          halo.position.copy(sphere.position)
          halo.renderOrder = 4
          const lineMaterial = new THREE.LineBasicMaterial({ color })
          const line = new THREE.Line(lineGeometry, lineMaterial)
          line.visible = pinsVisible
          scene.add(sphere)
          scene.add(halo)
          scene.add(line)
          pinItems.push({ task, sphere, halo, line, lineGeometry, materials: [sphereMaterial, haloMaterial, lineMaterial] })
        }
        updateProjection()
        requestRender()
      }

      function applySelection(selected: Room | undefined) {
        for (const item of wallItems) {
          const opacity = itemOpacity(selected, selected ? wallTouchesRoom(item.wall, selected, plan) : false)
          item.material.opacity = opacity
          item.material.transparent = opacity < 1
          item.material.depthWrite = opacity >= 1
          item.material.needsUpdate = true
        }
        for (const item of objectItems) {
          const inside = selected ? roomOfPoint(item.obj, [selected]) !== undefined : false
          const opacity = itemOpacity(selected, inside)
          for (const m of item.materials) {
            m.opacity = opacity
            m.transparent = opacity < 1
            m.depthWrite = opacity >= 1
            m.needsUpdate = true
          }
          item.sprite.material.opacity = opacity
        }
        for (const item of roomItems) {
          const isSelected = item.room.id === selected?.id
          item.material.color.set(isSelected ? ACCENT : item.color)
          item.material.opacity = (isSelected ? 1 : FLOOR_OPACITY) * itemOpacity(selected, isSelected)
        }
        requestRender()
      }

      // Caméra orthographique : la maquette entière tient à l'écran au zoom 1
      const frame = Math.hypot(widthM, heightM) * 0.9
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 500)
      let yaw = START_YAW
      let zoom = 1
      let target = { x: center.x, z: center.z }
      let halfHeight = frame / 2
      let pending = false

      function updateProjection() {
        const cw = mount!.clientWidth
        const ch = mount!.clientHeight
        if (cw === 0 || ch === 0) return
        renderer.setSize(cw, ch, false)
        // La maquette entière doit tenir au zoom 1 : en portrait, c'est la largeur qui décide
        const aspect = cw / ch
        halfHeight = (aspect < 1 ? frame / 2 / aspect : frame / 2) / zoom
        const halfWidth = halfHeight * aspect
        camera.left = -halfWidth
        camera.right = halfWidth
        camera.top = halfHeight
        camera.bottom = -halfHeight
        camera.updateProjectionMatrix()
        // Étiquettes : taille constante à l'écran quel que soit le zoom
        const labelHeight = halfHeight * 0.09
        for (const l of labels) l.sprite.scale.set(labelHeight * l.aspect, labelHeight, 1)
        for (const item of pinItems) {
          // bille de taille constante à l'écran ; l'épingle choisie est plus grosse, avec un halo doré
          const chosen = item.task.id === selectedPin
          item.sphere.scale.setScalar(halfHeight * (chosen ? 0.045 : 0.03))
          item.halo.scale.setScalar(halfHeight * 0.068)
          item.halo.visible = chosen && pinsVisible
        }
      }

      let lowerFront = legendRef.current.lowerFrontWalls
      function renderNow() {
        pending = false
        if (disposed) return
        for (const item of wallItems) {
          const scale = lowerFront ? frontWallScale(item.wall, plan, model, yaw) : 1
          for (const part of item.parts) {
            part.mesh.scale.y = scale
            part.mesh.position.y = part.baseY * scale
          }
        }
        const offset = cameraOffset(yaw, 100)
        camera.position.set(target.x + offset.x, offset.y, target.z + offset.z)
        camera.lookAt(target.x, 0, target.z)
        renderer.render(scene, camera)
      }

      function requestRender() {
        if (pending || disposed) return
        pending = true
        requestAnimationFrame(renderNow)
      }

      function refresh() {
        updateProjection()
        requestRender()
      }

      controls.current = {
        turn: (delta) => {
          yaw += delta
          requestRender()
        },
        reset: () => {
          yaw = START_YAW
          zoom = 1
          target = { x: center.x, z: center.z }
          refresh()
        },
        select: applySelection,
        setPins,
        setLabelsVisible: (visible) => {
          for (const l of labels) l.sprite.visible = visible
          requestRender()
        },
        setLowerFrontWalls: (lower) => {
          lowerFront = lower
          requestRender()
        },
        setSelectedPin: (taskId) => {
          selectedPin = taskId
          updateProjection()
          requestRender()
        },
        setPinsVisible: (visible) => {
          pinsVisible = visible
          for (const item of pinItems) {
            item.sphere.visible = visible
            item.line.visible = visible
            item.halo.visible = visible && item.task.id === selectedPin
          }
          requestRender()
        },
      }
      for (const l of labels) l.sprite.visible = legendRef.current.objectNames
      applySelection(selectedRef.current)
      setPins(tasksRef.current)

      // Gestes
      const pointers = new Map<number, { x: number; y: number }>()
      const local = (e: PointerEvent) => {
        const r = mount.getBoundingClientRect()
        return { x: e.clientX - r.left, y: e.clientY - r.top }
      }
      // Un toucher sans glissement, d'un seul doigt, peut viser une épingle
      let tap: { id: number; x: number; y: number; moved: boolean } | undefined
      const onDown = (e: PointerEvent) => {
        mount.setPointerCapture(e.pointerId)
        const p = local(e)
        tap = pointers.size === 0 ? { id: e.pointerId, x: p.x, y: p.y, moved: false } : undefined
        pointers.set(e.pointerId, p)
      }
      const onMove = (e: PointerEvent) => {
        const prev = pointers.get(e.pointerId)
        if (!prev) return
        const cur = local(e)
        if (tap && Math.hypot(cur.x - tap.x, cur.y - tap.y) > TAP_SLOP_PX) tap.moved = true
        if (pointers.size === 1) {
          yaw -= (cur.x - prev.x) * DRAG_TURN_SPEED // le contenu suit le doigt
          requestRender()
        } else if (pointers.size === 2) {
          const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1]
          const dPrev = Math.hypot(prev.x - other.x, prev.y - other.y)
          const dCur = Math.hypot(cur.x - other.x, cur.y - other.y)
          if (dPrev > 0) zoom = clampZoom3d(zoom * (dCur / dPrev))
          updateProjection()
          const mid = { x: (cur.x - prev.x) / 2, y: (cur.y - prev.y) / 2 } // le milieu bouge de la moitié du doigt déplacé
          target = panTarget(target, mid.x, mid.y, yaw, (2 * halfHeight) / mount.clientHeight)
          requestRender()
        }
        pointers.set(e.pointerId, cur)
      }
      const onUp = (e: PointerEvent) => {
        pointers.delete(e.pointerId)
        const t = tap
        tap = undefined
        if (!t || t.moved || t.id !== e.pointerId || e.type === 'pointercancel') return
        camera.updateMatrixWorld()
        const cw = mount.clientWidth
        const ch = mount.clientHeight
        const screen = pinItems.map((item) => {
          const v = item.sphere.position.clone().project(camera)
          return { x: ((v.x + 1) / 2) * cw, y: ((1 - v.y) / 2) * ch }
        })
        const hit = nearestPoint(screen, t.x, t.y, PIN_TAP_RADIUS_PX)
        if (hit >= 0) openTaskRef.current(pinItems[hit].task)
      }
      const onWheel = (e: WheelEvent) => {
        e.preventDefault()
        zoom = clampZoom3d(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1))
        refresh()
      }
      mount.addEventListener('pointerdown', onDown)
      mount.addEventListener('pointermove', onMove)
      mount.addEventListener('pointerup', onUp)
      mount.addEventListener('pointercancel', onUp)
      mount.addEventListener('wheel', onWheel, { passive: false })

      const observer = new ResizeObserver(refresh)
      observer.observe(mount)
      refresh()

      cleanup = () => {
        observer.disconnect()
        mount.removeEventListener('pointerdown', onDown)
        mount.removeEventListener('pointermove', onMove)
        mount.removeEventListener('pointerup', onUp)
        mount.removeEventListener('pointercancel', onUp)
        mount.removeEventListener('wheel', onWheel)
        controls.current = undefined
        wallGeometries.forEach((g) => g.dispose())
        wallMaterials.forEach((m) => m.dispose())
        roomGeometries.forEach((g) => g.dispose())
        objectGeometries.forEach((g) => g.dispose())
        objectMaterials.forEach((m) => m.dispose())
        clearPins()
        pinSphere.dispose()
        labelResources.forEach((r) => {
          r.texture.dispose()
          r.material.dispose()
        })
        roomItems.forEach((i) => i.material.dispose())
        floorGeometry.dispose()
        floorMaterial.dispose()
        texture.dispose()
        renderer.dispose()
        renderer.forceContextLoss()
        renderer.domElement.remove()
      }
    })()

    return () => {
      disposed = true
      cleanup()
    }
    // La scène est reconstruite quand le plan, son image ou sa maquette changent
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.id, plan.model, url, webgl, hasWalls])

  useEffect(() => {
    selectedTaskRef.current = selectedTaskId
    controls.current?.setSelectedPin(selectedTaskId)
  }, [selectedTaskId])

  useEffect(() => {
    legendRef.current = legend
    controls.current?.setLabelsVisible(legend.objectNames)
    controls.current?.setPinsVisible(legend.taskPins)
    controls.current?.setLowerFrontWalls(legend.lowerFrontWalls)
  }, [legend])

  function toggleLegend(key: keyof LegendSettings) {
    const next = { ...legend, [key]: !legend[key] }
    setLegend(next)
    saveLegend(next)
  }

  useEffect(() => {
    selectedRef.current = selectedRoom
    controls.current?.select(selectedRoom)
  }, [selectedRoom])

  return (
    <>
      <div className="viewer-bar">
        <button className="btn" onClick={onClose}>← Retour</button>
        <strong className="viewer-title">Vue 3D</strong>
        {webgl && hasWalls && (
          <button className={'btn' + (legendOpen ? ' primary' : '')} onClick={() => setLegendOpen(!legendOpen)}>
            Légende
          </button>
        )}
      </div>
      {legendOpen && webgl && hasWalls && (
        <div className="legend-panel">
          {(
            [
              ['objectNames', 'Noms des objets'],
              ['taskPins', 'Épingles de tâches'],
              ['lowerFrontWalls', 'Murs de devant abaissés'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="legend-row">
              <input type="checkbox" checked={legend[key]} onChange={() => toggleLegend(key)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      )}

      {!webgl ? (
        <div className="view3d-message">
          <p>Votre téléphone ne permet pas d’afficher la 3D.</p>
          <button className="btn" onClick={onClose}>Retour</button>
        </div>
      ) : !hasWalls ? (
        <div className="view3d-message">
          <p>Aucun mur tracé.</p>
          <button className="btn primary" onClick={onEditModel}>Tracer les murs</button>
        </div>
      ) : (
        <>
          {model.rooms.length > 0 && (
            <div className="editor-tools">
              <div className="chips widths">
                <button className={'chip' + (!selectedRoom ? ' active' : '')} onClick={() => setSelectedId(undefined)}>Toutes</button>
                {model.rooms.map((r) => (
                  <button key={r.id} className={'chip' + (r.id === selectedId ? ' active' : '')} onClick={() => setSelectedId(r.id)}>
                    {r.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div ref={area} className="view3d-area" />
          {!sheetOpen && <p className="viewer-hint">1 doigt : tourner · 2 doigts : déplacer · pincer : zoom</p>}
          {!sheetOpen && (
          <div className="viewer-bar view3d-bar">
            <button className="btn" onClick={() => controls.current?.turn(-TURN_STEP)}>◀ Tourner</button>
            <button className="btn" onClick={() => controls.current?.reset()}>Recentrer</button>
            <button className="btn" onClick={() => controls.current?.turn(TURN_STEP)}>Tourner ▶</button>
          </div>
          )}
        </>
      )}
    </>
  )
}
