/**
 * Clé Anthropic de l'utilisateur, gardée uniquement dans le localStorage du téléphone.
 * Jamais dans la base des plans, jamais dans une sauvegarde, jamais dans une adresse.
 */
const KEY = 'petits-travaux:cle-ia'

type Reader = Pick<Storage, 'getItem'>
type Writer = Pick<Storage, 'setItem' | 'removeItem'>

function defaultStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

export function loadAiKey(storage: Reader | undefined = defaultStorage()): string | undefined {
  try {
    return storage?.getItem(KEY)?.trim() || undefined
  } catch {
    return undefined
  }
}

/** Enregistre la clé (espaces retirés) ; une clé vide l'efface. */
export function saveAiKey(key: string, storage: Writer | undefined = defaultStorage()): void {
  try {
    const clean = key.trim()
    if (clean) storage?.setItem(KEY, clean)
    else storage?.removeItem(KEY)
  } catch {
    // stockage indisponible : la clé n'est simplement pas gardée
  }
}

export function clearAiKey(storage: Writer | undefined = defaultStorage()): void {
  try {
    storage?.removeItem(KEY)
  } catch {
    // rien à faire
  }
}

/** « ••••1234 » : on n'affiche jamais la clé entière. */
export function maskKey(key: string): string {
  return '••••' + key.slice(-4)
}
