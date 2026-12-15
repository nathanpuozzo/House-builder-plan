import { useEffect, useState, useSyncExternalStore } from 'react'
import { liveQuery } from 'dexie'
import { db } from './db'
import { Icon } from './icons'
import { GuidePage } from './GuidePage'
import { guideRun, subscribeGuideRuns } from './model/guideRuns'

/** Dans la fiche d'une tâche enregistrée : le bouton qui ouvre la page du guide IA. */
export function GuideSection({ taskId, title, description }: { taskId: number; title: string; description: string }) {
  const { busy, error } = useSyncExternalStore(subscribeGuideRuns, () => guideRun(taskId))
  const [open, setOpen] = useState(false)
  const [hasGuide, setHasGuide] = useState(false)

  useEffect(() => {
    const sub = liveQuery(() => db.tasks.get(taskId)).subscribe((t) => setHasGuide(Boolean(t?.guide)))
    return () => sub.unsubscribe()
  }, [taskId])

  return (
    <>
      <button className="quiet-btn guide-btn" onClick={() => setOpen(true)}>
        <Icon name="sparkle" /> Guide IA{busy ? ' · en cours…' : error ? ' · erreur' : hasGuide ? ' · prêt' : ''}
      </button>
      {open && <GuidePage taskId={taskId} title={title} description={description} onClose={() => setOpen(false)} />}
    </>
  )
}
