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

/** Point touché à l'écran → position en % du plan (null si en dehors du plan). */
export function screenToPercent(v: View, w: number, h: number, sx: number, sy: number): { x: number; y: number } | null {
  const x = ((sx - v.x) / (w * v.k)) * 100
  const y = ((sy - v.y) / (h * v.k)) * 100
  return x < 0 || x > 100 || y < 0 || y > 100 ? null : { x, y }
}

/** Position en % du plan → point à l'écran. */
export function percentToScreen(v: View, w: number, h: number, px: number, py: number): { x: number; y: number } {
  return { x: v.x + (px / 100) * w * v.k, y: v.y + (py / 100) * h * v.k }
}

/** Taille des épingles à l'écran, en pixels (constante quel que soit le zoom). */
export const PIN_SIZE = 38
/** Taille du dessin de l'épingle dans la feuille de style (voir .pin dans index.css). */
export const PIN_BASE = 44
/** Réduction appliquée au dessin pour obtenir PIN_SIZE. */
export const PIN_SCALE = PIN_SIZE / PIN_BASE
/** Rayon de toucher autour d'une épingle : plus large que le dessin pour viser facilement avec un gros doigt. */
export const HIT_RADIUS = 32

/**
 * Épingle touchée ? La pointe est sur le point (sx, sy), le rond est au-dessus.
 * Retourne l'index de l'épingle la plus proche, ou -1.
 */
export function hitPin(points: { x: number; y: number }[], tx: number, ty: number): number {
  let best = -1
  let bestDist = HIT_RADIUS ** 2
  points.forEach((p, i) => {
    const d = (tx - p.x) ** 2 + (ty - (p.y - PIN_SIZE / 2)) ** 2
    if (d <= bestDist) {
      best = i
      bestDist = d
    }
  })
  return best
}
