import { describe, expect, it, vi } from 'vitest'
import { guideRun, startGuideRun, stopGuideRun, subscribeGuideRuns } from './guideRuns'

function deferred() {
  let resolve!: () => void
  let reject!: (e: unknown) => void
  const promise = new Promise<void>((ok, ko) => {
    resolve = ok
    reject = ko
  })
  return { promise, resolve, reject }
}

const message = () => 'raté'

describe('suivi des guides en cours', () => {
  it('reste « en cours » tant que le travail dure, même si la fiche se ferme, puis revient au repos', async () => {
    const d = deferred()
    const listener = vi.fn()
    const unsubscribe = subscribeGuideRuns(listener)
    const run = startGuideRun(1, () => d.promise, message)
    expect(guideRun(1).busy).toBe(true)
    expect(guideRun(2).busy).toBe(false)
    unsubscribe() // fiche fermée
    d.resolve()
    await run
    expect(guideRun(1)).toEqual({ busy: false, error: '' })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('ne lance pas un second appel pour la même tâche', async () => {
    const d = deferred()
    const second = vi.fn(async () => {})
    const run = startGuideRun(3, () => d.promise, message)
    await startGuideRun(3, second, message)
    expect(second).not.toHaveBeenCalled()
    d.resolve()
    await run
  })

  it('garde le message d’erreur pour la prochaine ouverture de la fiche', async () => {
    await startGuideRun(4, async () => { throw new Error('x') }, message)
    expect(guideRun(4)).toEqual({ busy: false, error: 'raté' })
  })

  it('« Arrêter » annule le signal de la bonne tâche', async () => {
    const d = deferred()
    let signal!: AbortSignal
    const run = startGuideRun(5, (s) => {
      signal = s
      return d.promise
    }, message)
    stopGuideRun(5)
    expect(signal.aborted).toBe(true)
    d.reject(new Error('annulé'))
    await run
  })

  it('rend le même objet tant que rien ne change', () => {
    expect(guideRun(99)).toBe(guideRun(99))
  })
})
