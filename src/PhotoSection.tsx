import { useEffect, useRef, useState } from 'react'
import { zoomAt } from './zoom'
import { useBlobUrl } from './useBlobUrl'
import { useBackButton } from './backButton'
import { confirmDialog } from './confirmDialog'
import { useZoomPan } from './useZoomPan'
import { ZoomBar } from './ZoomBar'
import { Icon } from './icons'

/** Une photo telle qu'affichée : `key` est son identifiant (base de données ou temporaire). */
export interface PhotoRow {
  key: number
  image: Blob
  thumb: Blob
  /** Date de la prise (absente tant que la photo n'est pas enregistrée) */
  createdAt?: number
}

function Thumb({ photo, onOpen }: { photo: PhotoRow; onOpen: () => void }) {
  const url = useBlobUrl(photo.thumb)
  return (
    <button className="thumb" onClick={onOpen} aria-label="Voir la photo">
      <img src={url} alt="" />
    </button>
  )
}

/** Distance minimale (px) d'un glissement horizontal pour passer à la photo voisine. */
const SWIPE_PX = 70
const DOUBLE_TAP_MS = 320

function FullPhoto({
  photos, index, onIndex, onClose, onDelete,
}: {
  photos: PhotoRow[]
  index: number
  onIndex: (i: number) => void
  onClose: () => void
  onDelete: () => void
}) {
  useBackButton(onClose)
  const photo = photos[index]
  const url = useBlobUrl(photo.image)

  // Dimensions de la photo, pour que le zoom connaisse sa forme
  const [dims, setDims] = useState<{ w: number; h: number }>()
  useEffect(() => {
    let alive = true
    void createImageBitmap(photo.image).then((bmp) => {
      if (alive) setDims({ w: bmp.width, h: bmp.height })
      bmp.close()
    })
    return () => {
      alive = false
    }
  }, [photo.image])

  const lastTap = useRef({ t: 0, x: 0, y: 0 })
  const swipe = useRef<{ id: number; x: number; y: number } | undefined>(undefined)
  const onTapRef = useRef<(pos: { x: number; y: number }) => void>(() => {})
  const { box, view, w, h, apply, zoomBy, recenter, handlers } = useZoomPan(dims?.w ?? 0, dims?.h ?? 0, (pos) =>
    onTapRef.current(pos),
  )
  useEffect(() => {
    // double toucher : zoom x2,5 à l'endroit touché, ou retour à la photo entière
    onTapRef.current = (pos) => {
      const now = Date.now()
      const prev = lastTap.current
      if (now - prev.t < DOUBLE_TAP_MS && Math.hypot(pos.x - prev.x, pos.y - prev.y) < 30) {
        lastTap.current = { t: 0, x: 0, y: 0 }
        if (view.k > 1.05) recenter()
        else apply(zoomAt(view, 2.5, pos.x, pos.y))
      } else {
        lastTap.current = { t: now, x: pos.x, y: pos.y }
      }
    }
  })

  const total = photos.length
  const go = (step: number) => {
    const next = index + step
    if (next >= 0 && next < total) onIndex(next)
  }
  // la photo suivante s'affiche entière
  useEffect(() => {
    recenter()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seulement quand on change de photo
  }, [photo.key])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // glisser d'un côté (photo entière) : passer à la photo voisine
  const zoomHandlers = {
    ...handlers,
    onPointerDown: (e: React.PointerEvent) => {
      swipe.current = view.k <= 1.05 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : undefined
      handlers.onPointerDown(e)
    },
    onPointerUp: (e: React.PointerEvent) => {
      const s = swipe.current
      swipe.current = undefined
      if (s && s.id === e.pointerId && e.type === 'pointerup' && view.k <= 1.05) {
        const dx = e.clientX - s.x
        if (Math.abs(dx) > SWIPE_PX && Math.abs(e.clientY - s.y) < Math.abs(dx) / 2) go(dx < 0 ? 1 : -1)
      }
      handlers.onPointerUp(e)
    },
  }
  zoomHandlers.onPointerCancel = zoomHandlers.onPointerUp

  const date = photo.createdAt
    ? new Date(photo.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
    : undefined

  return (
    <div className="fullscreen photo-full">
      <div className="viewer-bar photo-bar">
        <button className="quiet-btn" onClick={onClose}>
          <Icon name="back" /> Retour
        </button>
        <strong className="photo-count">{index + 1} sur {total}</strong>
        <button
          className="quiet-btn danger"
          aria-label="Supprimer cette photo"
          onClick={async () => (await confirmDialog('Supprimer cette photo ?')) && onDelete()}
        >
          <Icon name="trash" />
        </button>
      </div>
      <div className="photo-stage">
        <div ref={box} className="viewer-area" {...zoomHandlers}>
          {url && w > 0 && (
            <div
              className="viewer-plan"
              style={{ width: w, height: h, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
            >
              <img src={url} alt="Photo du chantier" draggable={false} />
            </div>
          )}
        </div>
        <ZoomBar floating zoomBy={zoomBy} recenter={recenter} />
        {index > 0 && (
          <button className="round-btn photo-nav prev" onClick={() => go(-1)} aria-label="Photo précédente">
            <Icon name="chevronLeft" />
          </button>
        )}
        {index < total - 1 && (
          <button className="round-btn photo-nav next" onClick={() => go(1)} aria-label="Photo suivante">
            <Icon name="chevronRight" />
          </button>
        )}
      </div>
      <p className="photo-info">
        {date ? `Prise le ${date}` : 'Nouvelle photo'} ·{' '}
        <span className="hint-touch">pincez ou touchez deux fois pour zoomer{total > 1 ? ', glissez pour changer' : ''}</span>
        <span className="hint-mouse">molette ou double clic pour zoomer{total > 1 ? ', flèches pour changer' : ''}</span>
      </p>
    </div>
  )
}

/** Photos d'une tâche : prendre une photo, en choisir dans la galerie, voir en grand, supprimer. */
export function PhotoSection({
  photos, onAdd, onRemove,
}: {
  photos: PhotoRow[]
  onAdd: (files: File[]) => Promise<void>
  onRemove: (key: number) => void
}) {
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const [openKey, setOpenKey] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const openIndex = photos.findIndex((p) => p.key === openKey)
  const open = photos[openIndex]

  async function handle(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])]
    e.target.value = '' // permet de rechoisir la même photo
    if (!files.length) return
    setBusy(true)
    setError('')
    try {
      await onAdd(files)
    } catch {
      setError("Cette photo n'a pas pu être enregistrée.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="photos">
      <div className="photos-head">
        <h3>Photos {photos.length > 0 && <span className="muted">({photos.length})</span>}</h3>
        <button className="quiet-btn" disabled={busy} onClick={() => camera.current?.click()}>
          <Icon name="camera" /> Photo
        </button>
        <button className="quiet-btn" disabled={busy} onClick={() => gallery.current?.click()}>
          <Icon name="image" /> Galerie
        </button>
      </div>
      {busy && <p className="muted small">Enregistrement de la photo…</p>}
      {error && <p className="error small">{error}</p>}
      {photos.length > 0 && (
        <div className="thumbs">
          {photos.map((p) => (
            <Thumb key={p.key} photo={p} onOpen={() => setOpenKey(p.key)} />
          ))}
        </div>
      )}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={handle} />
      <input ref={gallery} type="file" accept="image/*" multiple hidden onChange={handle} />
      {open && (
        <FullPhoto
          photos={photos}
          index={openIndex}
          onIndex={(i) => setOpenKey(photos[i].key)}
          onClose={() => setOpenKey(undefined)}
          onDelete={() => {
            onRemove(open.key)
            setOpenKey(undefined)
          }}
        />
      )}
    </section>
  )
}
