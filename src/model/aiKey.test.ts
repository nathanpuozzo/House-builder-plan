import { describe, expect, it } from 'vitest'
import { clearAiKey, loadAiKey, maskKey, saveAiKey } from './aiKey'

function fakeStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  }
}

describe('clé IA', () => {
  it('enregistre puis relit la clé', () => {
    const s = fakeStorage()
    saveAiKey('sk-ant-abcd1234', s)
    expect(loadAiKey(s)).toBe('sk-ant-abcd1234')
  })
  it('retire les espaces autour de la clé', () => {
    const s = fakeStorage()
    saveAiKey('  sk-ant-abcd1234 \n', s)
    expect(loadAiKey(s)).toBe('sk-ant-abcd1234')
  })
  it('une chaîne vide efface la clé', () => {
    const s = fakeStorage()
    saveAiKey('sk-ant-abcd1234', s)
    saveAiKey('   ', s)
    expect(loadAiKey(s)).toBeUndefined()
  })
  it('clearAiKey efface la clé', () => {
    const s = fakeStorage()
    saveAiKey('sk-ant-abcd1234', s)
    clearAiKey(s)
    expect(loadAiKey(s)).toBeUndefined()
  })
  it('maskKey garde les 4 derniers caractères', () => {
    expect(maskKey('sk-ant-abcd1234')).toBe('••••1234')
  })
  it('sans stockage, rien ne plante', () => {
    expect(loadAiKey(undefined)).toBeUndefined()
    expect(() => saveAiKey('x', undefined)).not.toThrow()
    expect(() => clearAiKey(undefined)).not.toThrow()
  })
})
