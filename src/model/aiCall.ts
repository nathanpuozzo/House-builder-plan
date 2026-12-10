import { AI_PROMPT, AI_SCHEMA, type AiResponse } from './aiModel'

export type AiErrorKind = 'reseau' | 'cle' | 'credit' | 'trop' | 'refus' | 'illisible' | 'arret'

export const AI_ERROR_MESSAGES: Record<AiErrorKind, string> = {
  reseau: 'Pas de connexion à l’IA. Vérifie ta connexion internet et réessaie.',
  cle: 'Clé refusée par Anthropic. Vérifie-la dans « Clé IA ».',
  credit: 'Demande refusée par Anthropic : le plus souvent ton crédit est épuisé (ou l’image n’est pas acceptée).',
  trop: 'L’IA est très sollicitée en ce moment. Réessaie dans quelques minutes.',
  refus: 'L’IA a refusé de traiter cette image.',
  illisible: 'La réponse de l’IA est illisible. Réessaie, ou trace à la main.',
  arret: 'Arrêté. Ta maquette n’a pas été modifiée.',
}

export class AiError extends Error {
  readonly kind: AiErrorKind
  constructor(kind: AiErrorKind) {
    super(AI_ERROR_MESSAGES[kind])
    this.kind = kind
  }
}

export function kindOfError(e: unknown): AiErrorKind {
  return e instanceof AiError ? e.kind : 'reseau'
}

/** Transforme le texte JSON de l'IA en réponse typée, ou lève `AiError('illisible')`. */
export function parseAiText(text: string): AiResponse {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new AiError('illisible')
  }
  if (typeof data !== 'object' || data === null) throw new AiError('illisible')
  const r = data as Record<string, unknown>
  if (!Array.isArray(r.walls) || !Array.isArray(r.rooms) || !Array.isArray(r.openings) || !Array.isArray(r.objects)) {
    throw new AiError('illisible')
  }
  return data as AiResponse
}

const MAX_SIDE = 1600

/** Réduit l'image (côté max 1600 px) en JPEG base64 : suffisant pour lire un plan, bien moins lourd. */
export async function imageToBase64(image: Blob, maxSide = MAX_SIDE): Promise<string> {
  const bitmap = await createImageBitmap(image)
  const k = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * k)
  canvas.height = Math.round(bitmap.height * k)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new AiError('illisible')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const url = canvas.toDataURL('image/jpeg', 0.85)
  return url.slice(url.indexOf(',') + 1)
}

/** Envoie l'image du plan à Claude avec la clé de l'utilisateur ; le SDK n'est chargé qu'à ce moment. */
export async function askAiForModel(image: Blob, key: string, signal: AbortSignal): Promise<AiResponse> {
  try {
    const [{ default: Anthropic }, data] = await Promise.all([import('@anthropic-ai/sdk'), imageToBase64(image)])
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 1 })
    const message = await client.messages
      .stream(
        {
          model: 'claude-opus-5-5',
          max_tokens: 16000,
          output_config: { effort: 'high', format: { type: 'json_schema', schema: AI_SCHEMA as unknown as Record<string, unknown> } },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
                { type: 'text', text: AI_PROMPT },
              ],
            },
          ],
        },
        { signal },
      )
      .finalMessage()
    if (message.stop_reason === 'refusal') throw new AiError('refus')
    const block = message.content.find((b) => b.type === 'text')
    return parseAiText(block && block.type === 'text' ? block.text : '')
  } catch (e) {
    throw e instanceof AiError ? e : await classify(e, signal)
  }
}

/** Classes typées du SDK → type d'erreur (jamais de comparaison de texte). */
export async function classify(e: unknown, signal: AbortSignal): Promise<AiError> {
  if (signal.aborted) return new AiError('arret')
  const sdk = await import('@anthropic-ai/sdk')
  if (e instanceof sdk.APIUserAbortError) return new AiError('arret')
  if (e instanceof sdk.AuthenticationError || e instanceof sdk.PermissionDeniedError) return new AiError('cle')
  if (e instanceof sdk.PaymentRequiredError || e instanceof sdk.BadRequestError) return new AiError('credit')
  if (e instanceof sdk.RateLimitError) return new AiError('trop')
  if (e instanceof sdk.APIError && (e.status === 529 || (e.status !== undefined && e.status >= 500))) return new AiError('trop')
  return new AiError('reseau')
}
