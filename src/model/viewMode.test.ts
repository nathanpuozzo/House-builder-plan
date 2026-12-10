import { describe, expect, it } from 'vitest'
import { emptyModel } from './types'
import { startMode } from './viewMode'

describe('vue à l’ouverture d’un plan', () => {
  it('sans maquette ou sans mur : le plan', () => {
    expect(startMode(undefined)).toBe('plan')
    expect(startMode(emptyModel())).toBe('plan')
  })
  it('avec des murs : la 3D', () => {
    expect(startMode({ ...emptyModel(), walls: [{ id: 1, x1: 0, y1: 0, x2: 50, y2: 0, kind: 'mur' }] })).toBe('view3d')
  })
})
