import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { db } from '../db'

/** Côté de la vignette enregistrée, en pixels. */
const SIDE = 300

/** Plus grand carré au centre d'une image. */
export function squareCrop(width: number, height: number): { x: number; y: number; side: number } {
  const side = Math.min(width, height)
  return { x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), side }
}

/**
 * Enregistre la vignette d'un plan à partir du dessin 3D. La copie du dessin est faite tout de suite :
 * à appeler juste après le rendu, avant que le navigateur ne vide le tampon WebGL.
 */
export function saveThumb(planId: number, source: HTMLCanvasElement): void {
  const { x, y, side } = squareCrop(source.width, source.height)
  if (!side) return
  const out = document.createElement('canvas')
  out.width = out.height = SIDE
  const g = out.getContext('2d')
  if (!g) return
  g.drawImage(source, x, y, side, side, 0, 0, SIDE, SIDE)
  out.toBlob((image) => {
    if (image) void db.thumbs.put({ planId, image })
  }, 'image/jpeg', 0.85)
}

/** Vignette 3D d'un plan, si elle existe. */
export function useThumb(planId: number): Blob | undefined {
  const [image, setImage] = useState<Blob>()
  useEffect(() => {
    const sub = liveQuery(() => db.thumbs.get(planId)).subscribe({
      next: (t) => setImage(t?.image),
      error: (e) => console.error(e),
    })
    return () => sub.unsubscribe()
  }, [planId])
  return image
}
