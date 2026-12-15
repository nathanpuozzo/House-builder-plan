import { useEffect, useRef, useState } from 'react'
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
}

function Thumb({ photo, onOpen }: { photo: PhotoRow; onOpen: () => void }) {
  const url = useBlobUrl(photo.thumb)
  return (
    <button className="thumb" onClick={onOpen} aria-label="Voir la photo">
      <img src={url} alt="" />
    </button>
  )
}

function FullPhoto({ photo, onClose, onDelete }: { photo: PhotoRow; onClose: () => void; onDelete: () => void }) {
  useBackButton(onClose)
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

  const { box, view, w, h, zoomBy, recenter, handlers } = useZoomPan(dims?.w ?? 0, dims?.h ?? 0)

  return (
    <div className="fullscreen">
      <div className="viewer-bar">
        <button className="quiet-btn" onClick={onClose}>
          <Icon name="back" /> Retour
        </button>
        <button
          className="quiet-btn danger"
          onClick={async () => (await confirmDialog('Supprimer cette photo ?')) && onDelete()}
        >
          <Icon name="trash" /> Supprimer
        </button>
      </div>
      <div ref={box} className="viewer-area" {...handlers}>
        {url && w > 0 && (
          <div
            className="viewer-plan"
            style={{ width: w, height: h, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
          >
            <img src={url} alt="Photo du chantier" draggable={false} />
          </div>
        )}
      </div>
      <ZoomBar zoomBy={zoomBy} recenter={recenter} />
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

  const open = photos.find((p) => p.key === openKey)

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
          photo={open}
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
