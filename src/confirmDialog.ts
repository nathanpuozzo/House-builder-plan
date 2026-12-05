export interface ConfirmRequest {
  message: string
  okLabel: string
  resolve: (ok: boolean) => void
}

/** Branché par <ConfirmHost /> au démarrage de l'app. */
export const host: { show?: (r: ConfirmRequest) => void } = {}

/** Demande une confirmation avec de gros boutons (remplace la petite boîte du navigateur). */
export function confirmDialog(message: string, okLabel = 'Supprimer'): Promise<boolean> {
  return new Promise((resolve) => {
    if (host.show) host.show({ message, okLabel, resolve })
    else resolve(window.confirm(message))
  })
}
