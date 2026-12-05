export interface StorageInfo {
  /** Octets utilisés par l'app (plans, photos…) */
  usage: number
  /** Octets que le navigateur nous autorise à utiliser */
  quota: number
  /** true = Chrome ne supprimera pas les données tout seul */
  persisted: boolean
}

/** Demande à Chrome de ne jamais effacer les données de l'app en cas de manque de place. */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}

export async function getStorageInfo(): Promise<StorageInfo | undefined> {
  if (!navigator.storage?.estimate) return undefined
  const { usage = 0, quota = 0 } = await navigator.storage.estimate()
  const persisted = (await navigator.storage.persisted?.()) ?? false
  return { usage, quota, persisted }
}

export function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return (n / 1024 ** 3).toFixed(1) + ' Go'
  return Math.max(1, Math.round(n / 1024 ** 2)) + ' Mo'
}

/** Vrai quand l'espace utilisé dépasse 80 % de ce que le navigateur autorise. */
export function isSpaceLow(info: StorageInfo): boolean {
  return info.quota > 0 && info.usage / info.quota > 0.8
}
