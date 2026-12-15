import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Plan, Task } from '../db'
import { STATUS_COLOR } from '../status'
import type { TaskWithStatus } from '../useTasks'
import { useBlobUrl } from '../useBlobUrl'
import { cameraOffset, clampZoom3d, floorColor, frontWallScale, hasWebGL, isDesktopScreen, metersPerPixel, nearestPoint, panTarget, pinPosition, pixelRatioFor, STYLE, toWorld } from './scene3d'
import { wallPieces } from './openings'
import { floorHoles, objectBoxes, OBJECT_SPECS } from './objects'
import { itemOpacity, roomColor, roomOfPoint, wallTouchesRoom } from './rooms'
import { DEFAULT_LEGEND, loadLegend, saveLegend, type LegendSettings } from './legend'
import { emptyModel, type ModelObject, type PlanModel, type PlanSize, type Room, type Wall } from './types'
import type { StackLevel } from './floors'
import { saveThumb } from './thumb'
import { Icon } from '../icons'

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
  setPlanImageVisible: (visible: boolean) => void
  setSelectedPin: (taskId: number | undefined) => void
  /** Niveau affiché en couleurs (ceux du dessous en gris), ou toute la maison. */
  setLevel: (shown: number | 'tout') => void
}

const GHOST_COLOR = 0xd6d3d1
const GHOST_OPACITY = 0.35
const SLAB_THICKNESS = 0.2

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
  switcher,
  levels,
}: {
  plan: Plan
  /** Pile d'étages contenant ce plan (absent : le plan seul). */
  levels?: StackLevel<Plan>[]
  tasks: TaskWithStatus[]
  onOpenTask: (task: Task) => void
  /** Une fiche de tâche est ouverte sous la 3D : on libère de la place. */
  sheetOpen?: boolean
  /** Tâche dont la fiche est ouverte : son épingle est mise en évidence. */
  selectedTaskId?: number
  onClose: () => void
  onEditModel: () => void
  /** Boutons 3D / Plan / Modifier, sous la barre du haut. */
  switcher: ReactNode
}) {
  const tasksRef = useRef(tasks)
  const openTaskRef = useRef(onOpenTask)
  useEffect(() => {
    openTaskRef.current = onOpenTask
  })
  useEffect(() => {
    tasksRef.current = tasks
    controls.current?.setPins(tasks)
  }, [tasks])
  const stack: StackLevel<Plan>[] =
    levels && levels.length > 0
      ? levels
      : [{ plan, size: { width: plan.width, height: plan.height }, model: plan.model ?? emptyModel(), offsetY: 0, shift: { x: 0, z: 0 } }]
  const openIndex = Math.max(0, stack.findIndex((l) => l.plan.id === plan.id))
  const model = stack[openIndex].model
  const hasWalls = stack.some((l) => l.model.walls.length > 0)
  // le sol montre l'image du rez (même cadrage pour tous les étages)
  const url = useBlobUrl(stack[0].plan.image)
  const [shown, setShown] = useState<number | 'tout'>(openIndex)
  const shownRef = useRef<number | 'tout'>(openIndex)
  const stackRef = useRef(stack)
  useEffect(() => {
    // lu par la construction de la scène ci-dessous (les effets s'exécutent dans l'ordre)
    stackRef.current = stack
  })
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

      const levelsList = stackRef.current
      const base = levelsList[0]
      // Dimensions du plan en mètres, et centre (ceux du rez : les étages ont le même cadrage)
      const mpp = metersPerPixel(base.size, base.model.widthMeters)
      const widthM = base.size.width * mpp
      const heightM = base.size.height * mpp
      const center = toWorld({ x: 50, y: 50 }, base.size, base.model.widthMeters)
      const lookY = levelsList[levelsList.length - 1].offsetY / 2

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
      floor.visible = legendRef.current.planImage
      scene.add(floor)
      const texture = new THREE.TextureLoader().load(url, () => {
        requestRender()
        captureThumb()
      })
      texture.colorSpace = THREE.SRGBColorSpace
      floorMaterial.map = texture
      floorMaterial.needsUpdate = true

      // Chaque niveau dans son groupe, posé à sa hauteur ; on garde de quoi le griser
      const levelParts = levelsList.map((level) => {
        const group = new THREE.Group()
        group.position.set(level.shift.x, level.offsetY, level.shift.z)
        scene.add(group)
        return {
          group,
          solids: [] as import('three').MeshLambertMaterial[],
          floors: [] as import('three').MeshLambertMaterial[],
          meshes: [] as import('three').Mesh[],
          sprites: [] as import('three').Sprite[],
          roomSprites: [] as import('three').Sprite[],
        }
      })

      // Murs
      const wallGeometries: import('three').BoxGeometry[] = []
      const wallMaterials: import('three').MeshLambertMaterial[] = []
      const wallItems: {
        material: import('three').MeshLambertMaterial
        wall: Wall
        level: number
        plan: PlanSize
        model: PlanModel
        parts: { mesh: import('three').Mesh; baseY: number }[]
      }[] = []
      const roomGeometries: import('three').BufferGeometry[] = []
      const roomItems: { material: import('three').MeshLambertMaterial; room: Room; color: string; level: number }[] = []
      const objectGeometries: import('three').BoxGeometry[] = []
      const objectMaterials: import('three').MeshLambertMaterial[] = []
      const objectItems: { materials: import('three').MeshLambertMaterial[]; sprite: import('three').Sprite; obj: ModelObject; level: number }[] = []
      const labels: { sprite: import('three').Sprite; aspect: number }[] = []
      const labelResources: { texture: import('three').CanvasTexture; material: import('three').SpriteMaterial }[] = []
      for (const [li, level] of levelsList.entries()) {
      const plan = level.size
      const model = level.model
      const parts3d = levelParts[li]
      for (const wall of model.walls) {
        // un mur = plusieurs pièces quand il a des portes ou fenêtres ; elles partagent un matériau
        const pieces = wallPieces(wall, model.openings ?? [], plan, model)
        const material = new THREE.MeshLambertMaterial({ color: pieces[0].color })
        wallMaterials.push(material)
        parts3d.solids.push(material)
        const parts = pieces.map((box) => {
          const geometry = new THREE.BoxGeometry(box.sx, box.sy, box.sz)
          const mesh = new THREE.Mesh(geometry, material)
          mesh.position.set(box.cx, box.cy, box.cz)
          mesh.rotation.y = box.rotY
          mesh.castShadow = true
          mesh.receiveShadow = true
          parts3d.group.add(mesh)
          parts3d.meshes.push(mesh)
          wallGeometries.push(geometry)
          return { mesh, baseY: box.cy }
        })
        wallItems.push({ material, wall, level: li, plan, model, parts })
      }

      // Sols colorés des pièces, juste au-dessus du sol du plan ; à l'étage, une dalle épaisse
      for (const room of model.rooms) {
        const shape = new THREE.Shape(
          room.points.map((pt) => {
            const w = toWorld(pt, plan, model.widthMeters)
            return new THREE.Vector2(w.x, -w.z) // une fois couché sur le sol, y devient -z
          }),
        )
        // trémies : trous dans le sol (le shape est dans le repère x, -z)
        for (const hole of floorHoles(room, model, plan)) {
          shape.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(p.x, -p.z))))
        }
        const geometry = li === 0 ? new THREE.ShapeGeometry(shape) : new THREE.ExtrudeGeometry(shape, { depth: SLAB_THICKNESS, bevelEnabled: false })
        // pièce personnalisée : même couleur que sur le plan ; sinon parquet ou carrelage
        const color = room.color ?? (room.type === 'autre' ? roomColor(room) : floorColor(room.type))
        const material = new THREE.MeshLambertMaterial({ color, transparent: true, opacity: FLOOR_OPACITY, depthWrite: false, side: THREE.DoubleSide })
        const mesh = new THREE.Mesh(geometry, material)
        mesh.receiveShadow = true
        mesh.rotation.x = -Math.PI / 2
        // la dalle d'étage s'arrête juste sous le niveau (une fois couchée, son épaisseur monte)
        mesh.position.y = li === 0 ? 0.02 : 0.02 - SLAB_THICKNESS
        parts3d.group.add(mesh)
        parts3d.meshes.push(mesh)
        parts3d.floors.push(material)
        roomGeometries.push(geometry)
        roomItems.push({ material, room, color, level: li })

        // Nom de la pièce au centre : pastille sombre, toujours lisible sur le sol
        const rc = toWorld(
          { x: room.points.reduce((s, pt) => s + pt.x, 0) / room.points.length, y: room.points.reduce((s, pt) => s + pt.y, 0) / room.points.length },
          plan,
          model.widthMeters,
        )
        const roomCanvas = document.createElement('canvas')
        roomCanvas.width = 384
        roomCanvas.height = 72
        const rg = roomCanvas.getContext('2d')!
        rg.font = 'bold 36px sans-serif'
        rg.textAlign = 'center'
        rg.textBaseline = 'middle'
        const textWidth = Math.min(360, rg.measureText(room.name).width + 36)
        rg.fillStyle = 'rgba(28, 25, 23, 0.78)'
        rg.beginPath()
        rg.roundRect((384 - textWidth) / 2, 8, textWidth, 56, 28)
        rg.fill()
        rg.fillStyle = '#fff'
        rg.fillText(room.name, 192, 37, 340)
        const roomTexture = new THREE.CanvasTexture(roomCanvas)
        const roomSpriteMaterial = new THREE.SpriteMaterial({ map: roomTexture, transparent: true, depthTest: false })
        const roomSprite = new THREE.Sprite(roomSpriteMaterial)
        roomSprite.position.set(rc.x, 0.25, rc.z)
        roomSprite.renderOrder = 9
        parts3d.group.add(roomSprite)
        parts3d.roomSprites.push(roomSprite)
        labels.push({ sprite: roomSprite, aspect: 384 / 72 })
        labelResources.push({ texture: roomTexture, material: roomSpriteMaterial })
      }

      // Objets repères : une boîte par morceau, et une étiquette de taille constante à l'écran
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
          parts3d.group.add(mesh)
          parts3d.meshes.push(mesh)
          parts3d.solids.push(material)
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
        parts3d.group.add(sprite)
        parts3d.sprites.push(sprite)
        labels.push({ sprite, aspect: 4 })
        labelResources.push({ texture, material: spriteMaterial })
        objectItems.push({ materials, sprite, obj, level: li })
      }
      }
      for (const parts3d of levelParts) {
        for (const m of [...parts3d.solids, ...parts3d.floors]) m.userData.base = m.color.getHex()
      }

      // Épingles de tâches : une bille colorée au-dessus des murs + un trait jusqu'au sol
      const pinSphere = new THREE.SphereGeometry(1, 16, 12)
      let pinsVisible = legendRef.current.taskPins
      let shownLevel = shownRef.current
      let labelsVisible = legendRef.current.objectNames
      let roomNamesVisible = true
      /** Une épingle ne s'affiche que si son niveau est en couleurs (le niveau choisi, ou « Tout »). */
      const pinsShown = (level: number) => pinsVisible && (shownLevel === 'tout' || shownLevel === level)
      let selectedPin: number | undefined = selectedTaskRef.current
      let pinItems: {
        task: Task
        level: number
        sphere: import('three').Mesh
        halo: import('three').Mesh
        rim: import('three').Mesh
        line: import('three').Line
        lineGeometry: import('three').BufferGeometry
        materials: import('three').Material[]
      }[] = []
      function clearPins() {
        for (const item of pinItems) {
          scene.remove(item.sphere)
          scene.remove(item.halo)
          scene.remove(item.rim)
          scene.remove(item.line)
          item.lineGeometry.dispose()
          item.materials.forEach((m) => m.dispose())
        }
        pinItems = []
      }
      function setPins(list: TaskWithStatus[]) {
        clearPins()
        for (const task of list) {
          const level = levelsList.findIndex((l) => l.plan.id === task.planId)
          if (level < 0) continue
          const at = levelsList[level]
          const pos = pinPosition(task, at.size, at.model, at.offsetY, at.shift)
          // « à faire » : gris plus foncé qu'ailleurs, pour ne pas se fondre dans les murs
          const color = task.status === 'todo' ? '#44403c' : STATUS_COLOR[task.status]
          const sphereMaterial = new THREE.MeshBasicMaterial({ color })
          const sphere = new THREE.Mesh(pinSphere, sphereMaterial)
          sphere.position.set(pos.x, pos.y, pos.z)
          sphere.renderOrder = 5
          sphere.visible = pinsShown(level)
          const lineGeometry = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(pos.x, at.offsetY, pos.z),
            new THREE.Vector3(pos.x, pos.y, pos.z),
          ])
          const haloMaterial = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.75, depthTest: false })
          const halo = new THREE.Mesh(pinSphere, haloMaterial)
          halo.position.copy(sphere.position)
          halo.renderOrder = 4
          // liseré blanc : la bille reste visible sur les murs gris
          const rimMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false })
          const rim = new THREE.Mesh(pinSphere, rimMaterial)
          rim.position.copy(sphere.position)
          rim.renderOrder = 4
          rim.visible = pinsShown(level)
          const lineMaterial = new THREE.LineBasicMaterial({ color })
          const line = new THREE.Line(lineGeometry, lineMaterial)
          line.visible = pinsShown(level)
          scene.add(sphere)
          scene.add(halo)
          scene.add(rim)
          scene.add(line)
          pinItems.push({ task, level, sphere, halo, rim, line, lineGeometry, materials: [sphereMaterial, haloMaterial, rimMaterial, lineMaterial] })
        }
        updateProjection()
        requestRender()
      }

      function applySelection(selected: Room | undefined) {
        // seuls les éléments du plan ouvert, quand son niveau est en couleurs
        if (shownLevel !== 'tout' && shownLevel !== openIndex) return
        for (const item of wallItems) {
          if (item.level !== openIndex) continue
          const opacity = itemOpacity(selected, selected ? wallTouchesRoom(item.wall, selected, item.plan) : false)
          item.material.opacity = opacity
          item.material.transparent = opacity < 1
          item.material.depthWrite = opacity >= 1
          item.material.needsUpdate = true
        }
        for (const item of objectItems) {
          if (item.level !== openIndex) continue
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
          if (item.level !== openIndex) continue
          const isSelected = item.room.id === selected?.id
          item.material.color.set(isSelected ? ACCENT : item.color)
          item.material.opacity = (isSelected ? 1 : FLOOR_OPACITY) * itemOpacity(selected, isSelected)
        }
        requestRender()
      }

      /** Niveau choisi en couleurs, ceux du dessous en gris translucide, ceux du dessus cachés. */
      function applyLevels() {
        for (const [li, parts3d] of levelParts.entries()) {
          parts3d.group.visible = shownLevel === 'tout' || li <= shownLevel
          const ghost = shownLevel !== 'tout' && li < shownLevel
          for (const m of parts3d.solids) {
            m.color.set(ghost ? GHOST_COLOR : (m.userData.base as number))
            m.opacity = ghost ? GHOST_OPACITY : 1
            m.transparent = ghost
            m.depthWrite = !ghost
            m.needsUpdate = true
          }
          for (const m of parts3d.floors) {
            m.color.set(ghost ? GHOST_COLOR : (m.userData.base as number))
            m.opacity = ghost ? GHOST_OPACITY : FLOOR_OPACITY
          }
          for (const mesh of parts3d.meshes) mesh.castShadow = !ghost
          for (const sprite of parts3d.sprites) sprite.visible = labelsVisible && !ghost
          for (const sprite of parts3d.roomSprites) sprite.visible = roomNamesVisible && !ghost
        }
        for (const item of pinItems) {
          item.sphere.visible = pinsShown(item.level)
          item.rim.visible = pinsShown(item.level)
          item.line.visible = pinsShown(item.level)
          item.halo.visible = pinsShown(item.level) && item.task.id === selectedPin
        }
        applySelection(selectedRef.current)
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
          const radius = halfHeight * (chosen ? 0.06 : 0.042)
          item.sphere.scale.setScalar(radius)
          item.rim.scale.setScalar(radius * 1.3)
          item.halo.scale.setScalar(halfHeight * 0.09)
          item.halo.visible = chosen && pinsShown(item.level)
        }
      }

      let lowerFront = legendRef.current.lowerFrontWalls
      function renderNow() {
        pending = false
        if (disposed) return
        for (const item of wallItems) {
          const scale = lowerFront ? frontWallScale(item.wall, item.plan, item.model, yaw) : 1
          for (const part of item.parts) {
            part.mesh.scale.y = scale
            part.mesh.position.y = part.baseY * scale
          }
        }
        const offset = cameraOffset(yaw, 100)
        camera.position.set(target.x + offset.x, lookY + offset.y, target.z + offset.z)
        camera.lookAt(target.x, lookY, target.z)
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

      /** Photo de la vue de départ (sans épingles, noms ni sélection) pour la vignette de l'accueil. */
      function captureThumb() {
        // on attend la pile d'étages ; un plan sans mur à lui garde son image
        if (disposed || !levels || levelsList[openIndex].model.walls.length === 0) return
        if (mount!.clientWidth === 0 || mount!.clientHeight === 0) return
        const saved = { yaw, zoom, target, shownLevel, pinsVisible, labelsVisible, selected: selectedRef.current }
        yaw = START_YAW
        zoom = 1
        target = { x: center.x, z: center.z }
        shownLevel = openIndex
        pinsVisible = false
        labelsVisible = false
        roomNamesVisible = false
        selectedRef.current = undefined
        applyLevels()
        updateProjection()
        renderNow()
        saveThumb(plan.id, renderer.domElement)
        roomNamesVisible = true
        ;({ yaw, zoom, target, shownLevel, pinsVisible, labelsVisible } = saved)
        selectedRef.current = saved.selected
        applyLevels()
        updateProjection()
        renderNow()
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
          labelsVisible = visible
          applyLevels()
        },
        setLowerFrontWalls: (lower) => {
          lowerFront = lower
          requestRender()
        },
        setPlanImageVisible: (visible) => {
          floor.visible = visible
          requestRender()
        },
        setSelectedPin: (taskId) => {
          selectedPin = taskId
          updateProjection()
          requestRender()
        },
        setPinsVisible: (visible) => {
          pinsVisible = visible
          applyLevels()
        },
        setLevel: (next) => {
          shownLevel = next
          applyLevels()
        },
      }
      applyLevels()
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
  }, [plan.id, plan.model, levels, url, webgl, hasWalls])

  useEffect(() => {
    shownRef.current = shown
    controls.current?.setLevel(shown)
  }, [shown])

  useEffect(() => {
    selectedTaskRef.current = selectedTaskId
    controls.current?.setSelectedPin(selectedTaskId)
  }, [selectedTaskId])

  useEffect(() => {
    legendRef.current = legend
    controls.current?.setLabelsVisible(legend.objectNames)
    controls.current?.setPinsVisible(legend.taskPins)
    controls.current?.setLowerFrontWalls(legend.lowerFrontWalls)
    controls.current?.setPlanImageVisible(legend.planImage)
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
        <button className="quiet-btn" onClick={onClose}>
          <Icon name="back" /> Retour
        </button>
        <strong className="viewer-title">{plan.name}</strong>
        {webgl && hasWalls && (
          <button className={'quiet-btn' + (legendOpen ? ' on' : '')} aria-pressed={legendOpen} onClick={() => setLegendOpen(!legendOpen)}>
            <Icon name="layers" /> Légende
          </button>
        )}
      </div>
      {!sheetOpen && switcher}
      {legendOpen && webgl && hasWalls && (
        <div className="legend-panel">
          {(
            [
              ['objectNames', 'Noms des objets'],
              ['taskPins', 'Épingles de tâches'],
              ['lowerFrontWalls', 'Murs de devant abaissés'],
              ['planImage', 'Image du plan'],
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
          {stack.length > 1 && (
            <div className="editor-tools">
              <div className="chips widths">
                <span className="chips-label">Étage</span>
                {stack.map((l, i) => (
                  <button key={l.plan.id} className={'chip' + (shown === i ? ' active' : '')} onClick={() => setShown(i)}>
                    {l.plan.name}
                  </button>
                ))}
                <button className={'chip' + (shown === 'tout' ? ' active' : '')} onClick={() => setShown('tout')}>Tout</button>
              </div>
            </div>
          )}
          {model.rooms.length > 0 && (shown === 'tout' || shown === openIndex) && (
            <div className="editor-tools">
              <div className="chips widths">
                <span className="chips-label">Pièce</span>
                <button className={'chip' + (!selectedRoom ? ' active' : '')} onClick={() => setSelectedId(undefined)}>Toutes</button>
                {model.rooms.map((r) => (
                  <button key={r.id} className={'chip' + (r.id === selectedId ? ' active' : '')} onClick={() => setSelectedId(r.id)}>
                    {r.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="view3d-stage">
            <div ref={area} className="view3d-area" />
            {!sheetOpen && (
              <>
                <p className="stage-hint">
                  <span className="hint-touch">1 doigt : tourner · 2 doigts : déplacer · pincer : zoom</span>
                  <span className="hint-mouse">Glisser : tourner · molette : zoom</span>
                </p>
                <div className="stage-controls">
                  <button className="round-btn" onClick={() => controls.current?.turn(-TURN_STEP)} aria-label="Tourner à gauche" title="Tourner à gauche">
                    <Icon name="turnLeft" />
                  </button>
                  <button className="round-btn" onClick={() => controls.current?.reset()} aria-label="Recentrer la vue" title="Recentrer la vue">
                    <Icon name="target" />
                  </button>
                  <button className="round-btn" onClick={() => controls.current?.turn(TURN_STEP)} aria-label="Tourner à droite" title="Tourner à droite">
                    <Icon name="turnRight" />
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </>
  )
}
