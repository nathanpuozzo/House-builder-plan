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

/** Rangement d'une clé dans le localStorage, sous le nom donné. */
export function keyStore(name: string) {
  return {
    load(storage: Reader | undefined = defaultStorage()): string | undefined {
      try {
        return storage?.getItem(name)?.trim() || undefined
      } catch {
        return undefined
      }
    },
    /** Enregistre la clé (espaces retirés) ; une clé vide l'efface. */
    save(key: string, storage: Writer | undefined = defaultStorage()): void {
      try {
        const clean = key.trim()
        if (clean) storage?.setItem(name, clean)
        else storage?.removeItem(name)
      } catch {
        // stockage indisponible : la clé n'est simplement pas gardée
      }
    },
    clear(storage: Writer | undefined = defaultStorage()): void {
      try {
        storage?.removeItem(name)
      } catch {
        // rien à faire
      }
    },
  }
}

export const { load: loadAiKey, save: saveAiKey, clear: clearAiKey } = keyStore(KEY)

/** « ••••1234 » : on n'affiche jamais la clé entière. */
export function maskKey(key: string): string {
  return '••••' + key.slice(-4)
}
