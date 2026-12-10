import { describe, expect, it } from 'vitest'
import { squareCrop } from './thumb'

describe('vignette 3D', () => {
  it('carré centré dans une image large ou haute', () => {
    expect(squareCrop(800, 600)).toEqual({ x: 100, y: 0, side: 600 })
    expect(squareCrop(400, 900)).toEqual({ x: 0, y: 250, side: 400 })
  })
})
