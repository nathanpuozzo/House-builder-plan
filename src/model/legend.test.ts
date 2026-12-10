import { describe, expect, it } from 'vitest'
import { DEFAULT_LEGEND, loadLegend, saveLegend } from './legend'

const fakeStorage = (initial?: string) => {
  let value = initial
  return {
    getItem: () => value ?? null,
    setItem: (_key: string, v: string) => {
      value = v
    },
  }
}

describe('légende', () => {
  it('valeurs par défaut : noms cachés, épingles et murs abaissés visibles', () => {
    expect(DEFAULT_LEGEND).toEqual({ objectNames: false, taskPins: true, lowerFrontWalls: true, planImage: true })
  })

  it('rien de sauvegardé → valeurs par défaut', () => {
    expect(loadLegend(fakeStorage())).toEqual(DEFAULT_LEGEND)
  })

  it('JSON invalide → valeurs par défaut', () => {
    expect(loadLegend(fakeStorage('pas du json {'))).toEqual(DEFAULT_LEGEND)
  })

  it('complète les clés manquantes et ignore les valeurs de mauvais type', () => {
    expect(loadLegend(fakeStorage('{"objectNames":true,"taskPins":"oui"}'))).toEqual({
      objectNames: true,
      taskPins: true,
      lowerFrontWalls: true,
      planImage: true,
    })
  })

  it('sauvegarder puis recharger redonne les mêmes réglages', () => {
    const storage = fakeStorage()
    const settings = { objectNames: true, taskPins: false, lowerFrontWalls: false, planImage: false }
    saveLegend(settings, storage)
    expect(loadLegend(storage)).toEqual(settings)
  })

  it('un stockage qui plante ne casse rien', () => {
    const broken = {
      getItem: () => {
        throw new Error('bloqué')
      },
      setItem: () => {
        throw new Error('bloqué')
      },
    }
    expect(loadLegend(broken)).toEqual(DEFAULT_LEGEND)
    expect(() => saveLegend(DEFAULT_LEGEND, broken)).not.toThrow()
  })
})
