/** Position et zoom du plan : (x, y) = coin haut-gauche du plan à l'écran, k = zoom (1 = plan entier visible). */
export interface View {
  x: number
  y: number
  k: number
}

export const MIN_ZOOM = 1
export const MAX_ZOOM = 8

export function clampZoom(k: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k))
}

/** Zoome d'un facteur autour d'un point de l'écran (cx, cy) : ce point reste sous le doigt. */
export function zoomAt(v: View, factor: number, cx: number, cy: number): View {
  const k = clampZoom(v.k * factor)
  const real = k / v.k
  return { k, x: cx - (cx - v.x) * real, y: cy - (cy - v.y) * real }
}

/**
 * Empêche de perdre le plan hors de l'écran : au moins `margin` pixels restent visibles.
 * (w, h) = taille du plan à zoom 1, (cw, ch) = taille de la zone d'affichage.
 */
export function clampPan(v: View, w: number, h: number, cw: number, ch: number, margin = 80): View {
  const pw = w * v.k
  const ph = h * v.k
  return {
    k: v.k,
    x: Math.min(cw - margin, Math.max(margin - pw, v.x)),
    y: Math.min(ch - margin, Math.max(margin - ph, v.y)),
  }
}

/** Vue de départ : plan entier, centré. */
export function centeredView(w: number, h: number, cw: number, ch: number): View {
  return { k: 1, x: (cw - w) / 2, y: (ch - h) / 2 }
}
