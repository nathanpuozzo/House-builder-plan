import { describe, expect, it } from 'vitest'
import {
  cameraOffset,
  clampZoom3d,
  hasWebGL,
  ISO_ELEVATION,
  metersPerPixel,
  nearestPoint,
  panTarget,
  pinPosition,
  toWorld,
  wallBox,
  wallBoxes,
} from './scene3d'
import { emptyModel, type Wall } from './types'

const plan = { width: 1000, height: 500 }
const model = { ...emptyModel(), widthMeters: 10 }

describe('conversion plan → mètres', () => {
  it('donne 0,01 m par pixel pour 10 m sur 1000 px', () => {
    expect(metersPerPixel(plan, 10)).toBeCloseTo(0.01)
  })

  it('convertit le centre du plan', () => {
    const p = toWorld({ x: 50, y: 50 }, plan, 10)
    expect(p.x).toBeCloseTo(5)
    expect(p.z).toBeCloseTo(2.5)
  })
})

describe('wallBox', () => {
  const horizontal: Wall = { id: 1, x1: 0, y1: 0, x2: 50, y2: 0, kind: 'mur' }

  it('mur horizontal : longueur + épaisseur, hauteur 2,5 m posé au sol', () => {
    const b = wallBox(horizontal, plan, model)
    expect(b.sx).toBeCloseTo(5.2)
    expect(b.sz).toBeCloseTo(0.2)
    expect(b.sy).toBeCloseTo(2.5)
    expect(b.cy).toBeCloseTo(1.25)
    expect(b.cx).toBeCloseTo(2.5)
    expect(b.cz).toBeCloseTo(0)
    expect(b.rotY).toBeCloseTo(0)
  })

  it('mur vertical : tourné de -90°', () => {
    const b = wallBox({ ...horizontal, x2: 0, y2: 100 }, plan, model)
    expect(b.rotY).toBeCloseTo(-Math.PI / 2)
  })

  it('une cloison est plus fine', () => {
    expect(wallBox({ ...horizontal, kind: 'cloison' }, plan, model).sz).toBeCloseTo(0.1)
  })
})

describe('wallBoxes', () => {
  it('ne donne aucune boîte pour une maquette vide', () => {
    expect(wallBoxes(plan, emptyModel())).toEqual([])
  })
})

describe('caméra', () => {
  it('cameraOffset à yaw 0', () => {
    const o = cameraOffset(0, 10)
    expect(o.x).toBeCloseTo(0)
    expect(o.y).toBeCloseTo(5.7735, 3)
    expect(o.z).toBeCloseTo(8.165, 3)
  })

  it('cameraOffset à yaw 90°', () => {
    const o = cameraOffset(Math.PI / 2, 10)
    expect(o.x).toBeCloseTo(8.165, 3)
    expect(o.z).toBeCloseTo(0)
  })
})

describe('panTarget', () => {
  it('glisser vers la droite fait reculer la cible en x', () => {
    expect(panTarget({ x: 0, z: 0 }, 10, 0, 0, 0.01).x).toBeCloseTo(-0.1)
  })

  it('glisser vers le bas déplace z, divisé par sin(élévation)', () => {
    expect(panTarget({ x: 0, z: 0 }, 0, 10, 0, 0.01).z).toBeCloseTo(-0.1 / Math.sin(ISO_ELEVATION))
  })

  it('à yaw 90°, un glissé horizontal déplace z et pas x', () => {
    const t = panTarget({ x: 0, z: 0 }, 10, 0, Math.PI / 2, 0.01)
    expect(Math.abs(t.z)).toBeGreaterThan(0.05)
    expect(t.x).toBeCloseTo(0)
  })
})

describe('clampZoom3d', () => {
  it('borne le zoom entre 0,7 et 2', () => {
    expect(clampZoom3d(0.2)).toBe(0.7)
    expect(clampZoom3d(5)).toBe(2)
    expect(clampZoom3d(1.2)).toBe(1.2)
  })
})

describe('hasWebGL', () => {
  it('false quand le contexte est refusé', () => {
    expect(hasWebGL(() => ({ getContext: () => null }))).toBe(false)
  })

  it('true quand un contexte existe', () => {
    expect(hasWebGL(() => ({ getContext: () => ({}) }))).toBe(true)
  })

  it('false quand la création du canvas échoue', () => {
    expect(
      hasWebGL(() => {
        throw new Error('pas de canvas')
      }),
    ).toBe(false)
  })
})

describe('pinPosition', () => {
  it('place l’épingle au-dessus des murs, au même endroit que sur le plan', () => {
    const model = { ...emptyModel(), widthMeters: 10 }
    const p = pinPosition({ x: 50, y: 50 }, { width: 1000, height: 500 }, model)
    expect(p.x).toBeCloseTo(5)
    expect(p.y).toBeCloseTo(2.8)
    expect(p.z).toBeCloseTo(2.5)
  })
})

describe('nearestPoint', () => {
  const pts = [
    { x: 100, y: 100 },
    { x: 300, y: 100 },
  ]
  it('trouve le point le plus proche dans le rayon', () => {
    expect(nearestPoint(pts, 110, 105, 32)).toBe(0)
  })
  it('renvoie -1 quand rien n’est dans le rayon', () => {
    expect(nearestPoint(pts, 200, 300, 32)).toBe(-1)
  })
})
