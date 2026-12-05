import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { db, type Task } from './db'
import { statusOf, type Status } from './status'

export type TaskWithStatus = Task & { status: Status }

/** Tâches du plan, avec leur statut (étapes ou case « terminée »), mis à jour automatiquement. */
export function useTasks(planId: number): TaskWithStatus[] {
  const [tasks, setTasks] = useState<TaskWithStatus[]>([])
  useEffect(() => {
    const sub = liveQuery(async () => {
      const list = await db.tasks.where('planId').equals(planId).toArray()
      const steps = await db.steps.where('taskId').anyOf(list.map((t) => t.id)).toArray()
      return list.map((t) => ({
        ...t,
        status: statusOf(steps.filter((st) => st.taskId === t.id), t.doneManually),
      }))
    }).subscribe({
      next: setTasks,
      error: (e) => console.error(e),
    })
    return () => sub.unsubscribe()
  }, [planId])
  return tasks
}
