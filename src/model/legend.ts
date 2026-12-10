/** Réglages de la légende de la vue 3D (cases à cocher), gardés sur le téléphone. */
export interface LegendSettings {
  objectNames: boolean
  taskPins: boolean
  lowerFrontWalls: boolean
  planImage: boolean
}

export const DEFAULT_LEGEND: LegendSettings = { objectNames: false, taskPins: true, lowerFrontWalls: true, planImage: true }

const KEY = 'petits-travaux-legende'

function defaultStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

export function loadLegend(storage: Pick<Storage, 'getItem'> | undefined = defaultStorage()): LegendSettings {
  try {
    const raw = storage?.getItem(KEY)
    if (!raw) return DEFAULT_LEGEND
    const data: unknown = JSON.parse(raw)
    if (typeof data !== 'object' || data === null) return DEFAULT_LEGEND
    const read = (name: keyof LegendSettings) => {
      const v = (data as Record<string, unknown>)[name]
      return typeof v === 'boolean' ? v : DEFAULT_LEGEND[name]
    }
    return { objectNames: read('objectNames'), taskPins: read('taskPins'), lowerFrontWalls: read('lowerFrontWalls'), planImage: read('planImage') }
  } catch {
    return DEFAULT_LEGEND
  }
}

export function saveLegend(settings: LegendSettings, storage: Pick<Storage, 'setItem'> | undefined = defaultStorage()): void {
  try {
    storage?.setItem(KEY, JSON.stringify(settings))
  } catch {
    // stockage indisponible : on garde juste les réglages en mémoire
  }
}
