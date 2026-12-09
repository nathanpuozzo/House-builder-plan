import { describe, expect, it } from 'vitest'
import {
  cameraOffset,
  clampZoom3d,
  floorColor,
  frontWallScale,
  LOWERED_WALL_HEIGHT,
  pixelRatioFor,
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

  it('sur un étage, l’épingle monte de la hauteur du niveau', () => {
    const model = { ...emptyModel(), widthMeters: 10 }
    const p = pinPosition({ x: 50, y: 50 }, { width: 1000, height: 500 }, model, 2.5)
    expect(p.y).toBeCloseTo(5.3)
  })

  it('sur un étage décalé, l’épingle suit le décalage', () => {
    const model = { ...emptyModel(), widthMeters: 10 }
    const p = pinPosition({ x: 50, y: 50 }, { width: 1000, height: 500 }, model, 2.5, { x: 1, z: -0.5 })
    expect(p.x).toBeCloseTo(6)
    expect(p.z).toBeCloseTo(2)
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

describe('frontWallScale', () => {
  // maison rectangulaire de 6 m × 3 m (plan 1000×500 px pour 10 m)
  const house = {
    ...model,
    walls: [
      { id: 1, x1: 20, y1: 20, x2: 80, y2: 20, kind: 'mur' as const }, // haut (z = 1 m)
      { id: 2, x1: 20, y1: 80, x2: 80, y2: 80, kind: 'mur' as const }, // bas (z = 4 m)
      { id: 3, x1: 20, y1: 20, x2: 20, y2: 80, kind: 'mur' as const }, // gauche
      { id: 4, x1: 80, y1: 20, x2: 80, y2: 80, kind: 'mur' as const }, // droite
    ],
  }
  const lowered = LOWERED_WALL_HEIGHT / house.wallHeightMeters

  it('caméra côté bas du plan (yaw 0) : le mur du bas est abaissé, celui du haut reste entier', () => {
    expect(frontWallScale(house.walls[1], plan, house, 0)).toBeCloseTo(lowered)
    expect(frontWallScale(house.walls[0], plan, house, 0)).toBe(1)
  })

  it('caméra de l’autre côté (yaw π) : c’est le mur du haut qui est abaissé', () => {
    expect(frontWallScale(house.walls[0], plan, house, Math.PI)).toBeCloseTo(lowered)
    expect(frontWallScale(house.walls[1], plan, house, Math.PI)).toBe(1)
  })

  it('un mur vu de profil reste entier', () => {
    expect(frontWallScale(house.walls[2], plan, house, 0)).toBe(1)
    expect(frontWallScale(house.walls[3], plan, house, 0)).toBe(1)
  })

  it('une cloison au milieu de la maison reste entière', () => {
    const middle = { id: 5, x1: 20, y1: 50, x2: 80, y2: 50, kind: 'cloison' as const }
    expect(frontWallScale(middle, plan, house, 0)).toBe(1)
  })
})

describe('floorColor', () => {
  it('carrelage clair pour les pièces d’eau et la cuisine, parquet pour le reste', () => {
    const wet = [floorColor('cuisine'), floorColor('salle-de-bain'), floorColor('wc')]
    const dry = [floorColor('salon'), floorColor('chambre'), floorColor('couloir'), floorColor('salle-a-manger'), floorColor('autre')]
    wet.forEach((c) => expect(c).toMatch(/^#[0-9a-f]{6}$/))
    dry.forEach((c) => expect(c).toMatch(/^#[0-9a-f]{6}$/))
    expect(new Set(wet).size).toBe(1)
    expect(new Set(dry).size).toBe(1)
    expect(wet[0]).not.toBe(dry[0])
  })
})

describe('pixelRatioFor', () => {
  it('GSM : jamais plus de 2', () => expect(pixelRatioFor(3, false)).toBe(2))
  it('PC : jusqu’à 3', () => expect(pixelRatioFor(3, true)).toBe(3))
  it('PC : écran normal = 1', () => expect(pixelRatioFor(1, true)).toBe(1))
  it('jamais moins de 1 (valeur absente ou nulle)', () => {
    expect(pixelRatioFor(0, true)).toBe(1)
    expect(pixelRatioFor(Number.NaN, false)).toBe(1)
  })
})
