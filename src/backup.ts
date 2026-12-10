import { db } from './db'

const FORMAT = 'petits-travaux-sauvegarde'
const VERSION = 1

type Row = Record<string, unknown>

interface BackupFile {
  format: string
  version: number
  exportedAt: string
  plans: Row[]
  tasks: Row[]
  steps: Row[]
  photos: Row[]
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

async function dataUrlToBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob()
}

/** Remplace chaque image (Blob) par du texte pour pouvoir l'écrire dans un fichier. */
async function encode(rows: Row[]): Promise<Row[]> {
  return Promise.all(
    rows.map(async (row) => {
      const out: Row = {}
      for (const [k, v] of Object.entries(row)) out[k] = v instanceof Blob ? await blobToDataUrl(v) : v
      return out
    }),
  )
}

const BLOB_FIELDS = ['image', 'thumb']

async function decode(rows: Row[]): Promise<Row[]> {
  return Promise.all(
    rows.map(async (row) => {
      const out: Row = { ...row }
      for (const f of BLOB_FIELDS) if (typeof out[f] === 'string') out[f] = await dataUrlToBlob(out[f])
      return out
    }),
  )
}

/** Crée le fichier de sauvegarde (plans, tâches, étapes, photos). */
export async function exportBackup(): Promise<Blob> {
  const [plans, tasks, steps, photos] = await Promise.all([
    db.plans.toArray(),
    db.tasks.toArray(),
    db.steps.toArray(),
    db.photos.toArray(),
  ])
  const data: BackupFile = {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    plans: await encode(plans as unknown as Row[]),
    tasks: tasks as unknown as Row[],
    steps: steps as unknown as Row[],
    photos: await encode(photos as unknown as Row[]),
  }
  return new Blob([JSON.stringify(data)], { type: 'application/json' })
}

export interface ImportSummary {
  plans: number
  tasks: number
  photos: number
}

/** Relit un fichier de sauvegarde et REMPLACE toutes les données de l'app. */
export async function importBackup(file: Blob): Promise<ImportSummary> {
  let data: BackupFile
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error("Ce fichier n'est pas une sauvegarde valide.")
  }
  const ok =
    data?.format === FORMAT &&
    data.version === VERSION &&
    ['plans', 'tasks', 'steps', 'photos'].every((k) => Array.isArray((data as unknown as Record<string, unknown>)[k]))
  if (!ok) throw new Error("Ce fichier n'est pas une sauvegarde de cette application.")

  // Tout est préparé AVANT d'effacer : en cas d'erreur, les données actuelles restent intactes
  const plans = await decode(data.plans)
  const photos = await decode(data.photos)

  await db.transaction('rw', [db.plans, db.tasks, db.steps, db.photos, db.thumbs], async () => {
    // les vignettes 3D se recréent à l'ouverture de chaque plan
    await Promise.all([db.plans.clear(), db.tasks.clear(), db.steps.clear(), db.photos.clear(), db.thumbs.clear()])
    await db.plans.bulkAdd(plans as never[])
    await db.tasks.bulkAdd(data.tasks as never[])
    await db.steps.bulkAdd(data.steps as never[])
    await db.photos.bulkAdd(photos as never[])
  })
  return { plans: plans.length, tasks: data.tasks.length, photos: photos.length }
}

/** Nom du fichier : petits-travaux-2026-12-05.json */
export function backupFileName(date = new Date()): string {
  return `petits-travaux-${date.toISOString().slice(0, 10)}.json`
}
