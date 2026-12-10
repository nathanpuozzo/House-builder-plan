import { AiError } from './aiCall'

export interface GuideMaterial {
  name: string
  quantity: string
  note: string
}

export interface Video {
  id: string
  title: string
  channel: string
  views: number
}

/** Guide de travaux créé par l'IA, gardé dans la tâche. */
export interface Guide {
  createdAt: number
  /** La phrase de contexte saisie par l'utilisateur */
  context: string
  summary: string
  /** Hypothèses et vérifications (absentes des premiers guides) */
  assumptions?: string[]
  checks?: string[]
  /** Vidéos YouTube trouvées, et date de la recherche */
  videos?: Video[]
  videosAt?: number
  materials: GuideMaterial[]
  tools: string[]
  steps: string[]
  warnings: string[]
  proAdvice: string
  /** Mots-clés à chercher sur YouTube (jamais des adresses) */
  videoSearches: string[]
  /** Les étapes du guide ont déjà été copiées dans la liste de la tâche */
  stepsAdded?: boolean
}

export interface GuideInput {
  title: string
  description: string
  room?: string
  context: string
}

const TEXT = { type: 'string' } as const
const LIST = { type: 'array', items: TEXT } as const

export const GUIDE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'assumptions', 'checks', 'materials', 'tools', 'steps', 'warnings', 'proAdvice', 'videoSearches'],
  properties: {
    summary: TEXT,
    assumptions: LIST,
    checks: LIST,
    materials: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'quantity', 'note'],
        properties: { name: TEXT, quantity: TEXT, note: TEXT },
      },
    },
    tools: LIST,
    steps: LIST,
    warnings: LIST,
    proAdvice: TEXT,
    videoSearches: LIST,
  },
} as const

export function buildGuidePrompt(input: GuideInput, photoCount: number): string {
  const lines = [
    'Tu aides un bricoleur débutant à réaliser un travail chez lui. Réponds en français simple, en le tutoyant.',
    '',
    `Travail : ${input.title}`,
    input.description && `Description : ${input.description}`,
    input.room && `Pièce : ${input.room}`,
    input.context && `Contexte donné par la personne : ${input.context}`,
    photoCount > 0
      ? `${photoCount} photo(s) du chantier sont jointes : sers-t'en pour reconnaître le support et la situation.`
      : 'Aucune photo n’est jointe : fie-toi au texte.',
    '',
    'Consignes :',
    '- Adapte tout au support et à la situation décrits ou visibles (par exemple briques creuses et non bloc béton).',
    '- Matériel : nomme précisément ce qu’il faut acheter (fixations adaptées au support, etc.), avec une quantité estimée et une courte remarque.',
    '- « summary » : 2 ou 3 phrases courtes qui disent ce que tu vois et ce qu’il reste à faire.',
    '- « assumptions » : les hypothèses que tu fais, une idée courte par élément.',
    '- « checks » : ce qu’il faut vérifier avant de commencer, une vérification courte par élément.',
    '- N’invente rien : si une information manque, dis-le.',
    '- Étapes courtes et dans l’ordre, une action par étape.',
    '- Signale quand faire appel à un professionnel (électricité, gaz, structure, mur porteur, étanchéité).',
    '- Vidéos : donne 3 à 5 recherches YouTube en français (des mots-clés, jamais d’adresse), tournées vers des petits bricoleurs qui montrent un cas proche.',
  ]
  return lines.filter((l) => l !== '' && l !== undefined).join('\n')
}

const isText = (v: unknown): v is string => typeof v === 'string'

function texts(v: unknown): string[] {
  if (!Array.isArray(v) || !v.every(isText)) throw new AiError('illisible')
  return v.map((s) => s.trim()).filter(Boolean)
}

function material(v: unknown): GuideMaterial {
  const m = (v ?? {}) as Record<string, unknown>
  if (!isText(m.name) || !isText(m.quantity) || !isText(m.note)) throw new AiError('illisible')
  return { name: m.name, quantity: m.quantity, note: m.note }
}

const LOOKS_LIKE_URL = /:\/\/|^www\./i

/** Transforme le texte JSON de l'IA en guide, ou lève `AiError('illisible')`. */
export function parseGuideText(text: string, context: string, now: number): Guide {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new AiError('illisible')
  }
  const r = (data ?? {}) as Record<string, unknown>
  if (!isText(r.summary) || !isText(r.proAdvice) || !Array.isArray(r.materials)) throw new AiError('illisible')
  return {
    createdAt: now,
    context,
    summary: r.summary,
    assumptions: texts(r.assumptions),
    checks: texts(r.checks),
    materials: r.materials.map(material),
    tools: texts(r.tools),
    steps: texts(r.steps),
    warnings: texts(r.warnings),
    proAdvice: r.proAdvice,
    videoSearches: texts(r.videoSearches).filter((q) => !LOOKS_LIKE_URL.test(q)).slice(0, 5),
  }
}

export function youtubeSearchUrl(query: string): string {
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query)
}

/** Étapes du guide pas encore présentes dans la tâche (sans tenir compte des majuscules). */
export function stepsToAdd(guideSteps: string[], existing: string[]): string[] {
  const norm = (s: string) => s.trim().toLowerCase()
  const seen = new Set(existing.map(norm))
  return guideSteps.filter((step) => {
    const key = norm(step)
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}
