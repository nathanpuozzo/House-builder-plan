import { useEffect, useRef, useState } from 'react'
import type { Plan } from '../db'
import { useBackButton } from '../backButton'
import { useBlobUrl } from '../useBlobUrl'
import { cameraOffset, clampZoom3d, hasWebGL, metersPerPixel, panTarget, toWorld, wallBoxes } from './scene3d'
import { itemOpacity, ROOM_PRESETS, wallTouchesRoom } from './rooms'
import { emptyModel, type Room, type Wall } from './types'

const START_YAW = Math.PI / 4
const TURN_STEP = Math.PI / 12 // 15°
const DRAG_TURN_SPEED = 0.01 // radians par pixel glissé

/** Commandes de la scène exposées aux boutons. */
interface Controls {
  turn: (delta: number) => void
  reset: () => void
  /** Met en valeur une pièce (les autres s'estompent) ; undefined = tout afficher. */
  select: (room: Room | undefined) => void
}

const ACCENT = '#fbbf24'

/**
 * Vue 3D isométrique de la maquette : un doigt tourne, le pincement zoome un peu, deux doigts déplacent.
 * Rend sa barre du haut et occupe toute la hauteur restante ; à placer dans un `.viewer`.
 */
export function View3D({ plan, onClose, onEditModel }: { plan: Plan; onClose: () => void; onEditModel: () => void }) {
  useBackButton(onClose)
  const url = useBlobUrl(plan.image)
  const model = plan.model ?? emptyModel()
  const hasWalls = model.walls.length > 0
  const [webgl] = useState(() => hasWebGL())
  const area = useRef<HTMLDivElement>(null)
  const controls = useRef<Controls | undefined>(undefined)
  const [selectedId, setSelectedId] = useState<number | undefined>(undefined)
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
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setClearColor(0x292524)
      mount.appendChild(renderer.domElement)
      renderer.domElement.style.cssText = 'width:100%;height:100%;display:block'

      const scene = new THREE.Scene()
      scene.add(new THREE.AmbientLight(0xffffff, 1.1))
      const sun = new THREE.DirectionalLight(0xffffff, 1.6)
      sun.position.set(6, 12, 8)
      scene.add(sun)

      // Dimensions du plan en mètres, et centre
      const mpp = metersPerPixel(plan, model.widthMeters)
      const widthM = plan.width * mpp
      const heightM = plan.height * mpp
      const center = toWorld({ x: 50, y: 50 }, plan, model.widthMeters)

      // Sol : l'image du plan, à 60 % d'opacité pour vérifier l'alignement des murs
      const floorGeometry = new THREE.PlaneGeometry(widthM, heightM)
      const floorMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, color: 0xffffff })
      const floor = new THREE.Mesh(floorGeometry, floorMaterial)
      floor.rotation.x = -Math.PI / 2
      floor.position.set(center.x, 0, center.z)
      scene.add(floor)
      const texture = new THREE.TextureLoader().load(url, () => requestRender())
      texture.colorSpace = THREE.SRGBColorSpace
      floorMaterial.map = texture
      floorMaterial.needsUpdate = true

      // Murs
      const wallGeometries: import('three').BoxGeometry[] = []
      const wallMaterials: import('three').MeshLambertMaterial[] = []
      const wallItems: { material: import('three').MeshLambertMaterial; wall: Wall }[] = []
      const boxes = wallBoxes(plan, model)
      for (const [index, box] of boxes.entries()) {
        const geometry = new THREE.BoxGeometry(box.sx, box.sy, box.sz)
        const material = new THREE.MeshLambertMaterial({ color: box.color })
        const mesh = new THREE.Mesh(geometry, material)
        mesh.position.set(box.cx, box.cy, box.cz)
        mesh.rotation.y = box.rotY
        scene.add(mesh)
        wallGeometries.push(geometry)
        wallMaterials.push(material)
        wallItems.push({ material, wall: model.walls[index] })
      }

      // Sols colorés des pièces, juste au-dessus du sol du plan
      const roomGeometries: import('three').ShapeGeometry[] = []
      const roomItems: { material: import('three').MeshBasicMaterial; room: Room; color: string }[] = []
      for (const room of model.rooms) {
        const shape = new THREE.Shape(
          room.points.map((pt) => {
            const w = toWorld(pt, plan, model.widthMeters)
            return new THREE.Vector2(w.x, -w.z) // une fois couché sur le sol, y devient -z
          }),
        )
        const geometry = new THREE.ShapeGeometry(shape)
        const color = ROOM_PRESETS.find((r) => r.type === room.type)?.color ?? '#a8a29e'
        const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })
        const mesh = new THREE.Mesh(geometry, material)
        mesh.rotation.x = -Math.PI / 2
        mesh.position.y = 0.02
        scene.add(mesh)
        roomGeometries.push(geometry)
        roomItems.push({ material, room, color })
      }

      function applySelection(selected: Room | undefined) {
        for (const item of wallItems) {
          const opacity = itemOpacity(selected, selected ? wallTouchesRoom(item.wall, selected, plan) : false)
          item.material.opacity = opacity
          item.material.transparent = opacity < 1
          item.material.depthWrite = opacity >= 1
          item.material.needsUpdate = true
        }
        for (const item of roomItems) {
          const isSelected = item.room.id === selected?.id
          item.material.color.set(isSelected ? ACCENT : item.color)
          item.material.opacity = (isSelected ? 0.85 : 0.55) * itemOpacity(selected, isSelected)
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
      }

      function renderNow() {
        pending = false
        if (disposed) return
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
      }
      applySelection(selectedRef.current)

      // Gestes
      const pointers = new Map<number, { x: number; y: number }>()
      const local = (e: PointerEvent) => {
        const r = mount.getBoundingClientRect()
        return { x: e.clientX - r.left, y: e.clientY - r.top }
      }
      const onDown = (e: PointerEvent) => {
        mount.setPointerCapture(e.pointerId)
        pointers.set(e.pointerId, local(e))
      }
      const onMove = (e: PointerEvent) => {
        const prev = pointers.get(e.pointerId)
        if (!prev) return
        const cur = local(e)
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
    selectedRef.current = selectedRoom
    controls.current?.select(selectedRoom)
  }, [selectedRoom])

  return (
    <>
      <div className="viewer-bar">
        <button className="btn" onClick={onClose}>← Retour</button>
        <strong className="viewer-title">Vue 3D</strong>
      </div>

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
          <p className="viewer-hint">1 doigt : tourner · 2 doigts : déplacer · pincer : zoom</p>
          <div className="viewer-bar view3d-bar">
            <button className="btn" onClick={() => controls.current?.turn(-TURN_STEP)}>◀ Tourner</button>
            <button className="btn" onClick={() => controls.current?.reset()}>Recentrer</button>
            <button className="btn" onClick={() => controls.current?.turn(TURN_STEP)}>Tourner ▶</button>
          </div>
        </>
      )}
    </>
  )
}
