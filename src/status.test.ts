import { describe, expect, it } from 'vitest'
import { statusOf } from './status'
import { clampZoom, screenToPercent, percentToScreen, zoomAt } from './zoom'

describe('statusOf', () => {
  it('sans étape → à faire', () => expect(statusOf([])).toBe('todo'))
  it('aucune cochée → à faire', () => expect(statusOf([{ done: false }, { done: false }])).toBe('todo'))
  it('certaines cochées → en cours', () => expect(statusOf([{ done: true }, { done: false }])).toBe('doing'))
  it('toutes cochées → terminé', () => expect(statusOf([{ done: true }, { done: true }])).toBe('done'))
})

describe('zoom et position en %', () => {
  it('le zoom reste entre 1 et 8', () => {
    expect(clampZoom(0.2)).toBe(1)
    expect(clampZoom(50)).toBe(8)
  })

  it("zoomer autour d'un point garde ce point sous le doigt", () => {
    const v = { x: 10, y: 20, k: 1 }
    const z = zoomAt(v, 2, 100, 100)
    // le point du plan sous (100,100) avant le zoom est toujours sous (100,100)
    expect((100 - z.x) / z.k).toBeCloseTo((100 - v.x) / v.k)
    expect((100 - z.y) / z.k).toBeCloseTo((100 - v.y) / v.k)
  })

  it('une épingle reste au même endroit du plan quel que soit le zoom', () => {
    const w = 400
    const h = 300
    for (const v of [{ x: 0, y: 0, k: 1 }, { x: -120, y: -40, k: 3.5 }]) {
      const p = percentToScreen(v, w, h, 25, 60)
      const back = screenToPercent(v, w, h, p.x, p.y)!
      expect(back.x).toBeCloseTo(25)
      expect(back.y).toBeCloseTo(60)
    }
  })

  it('un toucher en dehors du plan ne crée rien', () => {
    expect(screenToPercent({ x: 50, y: 50, k: 1 }, 200, 100, 10, 10)).toBeNull()
  })
})
