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

export const STATUS_COLOR: Record<Status, string> = {
  todo: '#78716c',
  doing: '#d97706',
  done: '#15803d',
}

/**
 * Statut d'une tâche, calculé à partir de ses étapes :
 * aucune étape cochée → À faire ; certaines cochées → En cours ; toutes cochées → Terminé.
 *
 * Une tâche SANS étape n'a rien à calculer : c'est la case « terminée » (manualDone) qui décide.
 * Dès qu'il y a des étapes, ce sont elles qui comptent (la case est alors ignorée).
 */
export function statusOf(steps: { done: boolean }[], manualDone = false): Status {
  if (steps.length === 0) return manualDone ? 'done' : 'todo'
  const doneCount = steps.filter((s) => s.done).length
  if (doneCount === 0) return 'todo'
  return doneCount === steps.length ? 'done' : 'doing'
}

/** Prochaine étape à faire : la première qui n'est pas cochée. */
export function nextStep<T extends { done: boolean }>(steps: T[]): T | undefined {
  return steps.find((s) => !s.done)
}
