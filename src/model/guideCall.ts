import { AI_ERROR_MESSAGES, AiError, classify, imageToBase64, type AiErrorKind } from './aiCall'
import { GUIDE_SCHEMA, buildGuidePrompt, parseGuideText, type Guide, type GuideInput } from './guide'

const MAX_PHOTOS = 2
const PHOTO_MAX_SIDE = 1280

/** Messages propres au guide ; les autres sont ceux de la maquette, valables partout. */
const GUIDE_MESSAGES: Partial<Record<AiErrorKind, string>> = {
  credit: 'Demande refusée par Anthropic : le plus souvent ton crédit est épuisé (ou une photo n’est pas acceptée).',
  refus: 'L’IA a refusé de préparer ce guide.',
  illisible: 'La réponse de l’IA est illisible. Réessaie.',
  arret: 'Arrêté. Aucun guide n’a été enregistré.',
}

export function guideErrorMessage(kind: AiErrorKind): string {
  return GUIDE_MESSAGES[kind] ?? AI_ERROR_MESSAGES[kind]
}

/** Paramètres de la demande ; `photos` sont des JPEG en base64. */
export function buildGuideRequest(input: GuideInput, photos: string[]) {
  const images = photos.slice(0, MAX_PHOTOS)
  return {
    // Sonnet : deux fois moins cher qu'Opus pour un guide (la maquette reste sur Opus)
    model: 'claude-sonnet-5-5',
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default' as const,
    max_tokens: 16000,
    output_config: {
      effort: 'medium' as const,
      format: { type: 'json_schema' as const, schema: GUIDE_SCHEMA as unknown as Record<string, unknown> },
    },
    messages: [
      {
        role: 'user' as const,
        content: [
          ...images.map((data) => ({
            type: 'image' as const,
            source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data },
          })),
          { type: 'text' as const, text: buildGuidePrompt(input, images.length) },
        ],
      },
    ],
  }
}

/** Demande un guide à Claude avec la clé de l'utilisateur ; le SDK n'est chargé qu'à ce moment. */
export async function askAiForGuide(input: GuideInput, photos: Blob[], key: string, signal: AbortSignal): Promise<Guide> {
  try {
    const [{ default: Anthropic }, data] = await Promise.all([
      import('@anthropic-ai/sdk'),
      Promise.all(photos.slice(0, MAX_PHOTOS).map((p) => imageToBase64(p, PHOTO_MAX_SIDE))),
    ])
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 1 })
    const message = await client.beta.messages.stream(buildGuideRequest(input, data), { signal }).finalMessage()
    if (message.stop_reason === 'refusal') throw new AiError('refus')
    if (message.stop_reason === 'max_tokens') throw new AiError('illisible')
    // après un relais, la réponse complète est le dernier bloc de texte
    const block = message.content.filter((b) => b.type === 'text').at(-1)
    return parseGuideText(block && block.type === 'text' ? block.text : '', input.context, Date.now())
  } catch (e) {
    throw e instanceof AiError ? e : await classify(e, signal)
  }
}
