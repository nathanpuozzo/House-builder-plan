export type Status = 'todo' | 'doing' | 'done'

export const STATUS_LABEL: Record<Status, string> = {
  todo: 'À faire',
  doing: 'En cours',
  done: 'Terminé',
}

export const STATUS_ICON: Record<Status, string> = {
  todo: '○',
  doing: '◐',
  done: '✓',
}

/**
 * Statut d'une tâche, calculé à partir de ses étapes :
 * aucune étape cochée (ou aucune étape) → À faire ; certaines cochées → En cours ; toutes cochées → Terminé.
 */
export function statusOf(steps: { done: boolean }[]): Status {
  const doneCount = steps.filter((s) => s.done).length
  if (doneCount === 0) return 'todo'
  return doneCount === steps.length ? 'done' : 'doing'
}
