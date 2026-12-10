/**
 * Guides en cours de préparation, par tâche. Gardé en dehors de la fiche :
 * l'appel (payant) continue si on la ferme ou si on déplace l'épingle.
 */
export interface GuideRun {
  busy: boolean
  /** Message du dernier échec, à montrer à la prochaine ouverture */
  error: string
}

const IDLE: GuideRun = { busy: false, error: '' }
const runs = new Map<number, GuideRun>()
const controllers = new Map<number, AbortController>()
const listeners = new Set<() => void>()

function set(taskId: number, run: GuideRun) {
  runs.set(taskId, run)
  listeners.forEach((listener) => listener())
}

export function guideRun(taskId: number): GuideRun {
  return runs.get(taskId) ?? IDLE
}

export function subscribeGuideRuns(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export async function startGuideRun(
  taskId: number,
  work: (signal: AbortSignal) => Promise<void>,
  describe: (e: unknown) => string,
): Promise<void> {
  if (guideRun(taskId).busy) return
  const controller = new AbortController()
  controllers.set(taskId, controller)
  set(taskId, { busy: true, error: '' })
  try {
    await work(controller.signal)
    set(taskId, IDLE)
  } catch (e) {
    set(taskId, { busy: false, error: describe(e) })
  } finally {
    controllers.delete(taskId)
  }
}

export function stopGuideRun(taskId: number): void {
  controllers.get(taskId)?.abort()
}
