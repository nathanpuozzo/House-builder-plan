import { describe, expect, it } from 'vitest'
import { showObjectLabel } from './labels'

describe('showObjectLabel', () => {
  it('visible pour l’objet touché, même dézoomé', () => {
    expect(showObjectLabel({ selected: true, zoom: 1 })).toBe(true)
  })
  it('caché quand on n’a rien touché et qu’on est dézoomé', () => {
    expect(showObjectLabel({ selected: false, zoom: 1 })).toBe(false)
    expect(showObjectLabel({ selected: false, zoom: 1.99 })).toBe(false)
  })
  it('visible à partir d’un zoom de 2', () => {
    expect(showObjectLabel({ selected: false, zoom: 2 })).toBe(true)
  })
})
