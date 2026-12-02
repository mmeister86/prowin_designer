import { env } from '../env.ts'
import { IMAGE_ASPECTS, serverImageGenEnabled, type ImageAspect } from '../imageGen.ts'
import { imageRequestPath } from '../../shared/prowin/imageRequests.ts'
import { createImageRequest, ImageRequestError } from './imageRequests.ts'

/* Shared by the MCP and Resident generate_image tools (spec M5 E-2/E-4): the agent only ever files a
   request; a human confirms it in the browser. No paid call is made from here. */

export const IMAGE_REQUEST_NOTE =
  'The image is only generated after a human clicks to confirm it in the browser. Embed this placeholder URL now — it shows the image automatically once confirmed. Do not request it again. Any text belongs in the HTML, not in the image.'

export const IMAGE_UNAVAILABLE =
  'Image generation is not available on this server. Draw the visual as inline SVG/CSS, or use search_images for a stock photo.'

export interface AgentImageRequestInput {
  canvasId: string
  ownerId?: string
  requestedBy: string
  prompt: string
  aspect?: unknown
}

export type AgentImageRequestResult = { ok: true; payload: Record<string, unknown> } | { ok: false; message: string }

export async function requestImageForAgent(input: AgentImageRequestInput): Promise<AgentImageRequestResult> {
  if (!serverImageGenEnabled()) return { ok: false, message: IMAGE_UNAVAILABLE }
  const prompt = input.prompt.trim()
  if (!prompt) return { ok: false, message: 'prompt must be a non-empty string' }
  const aspect: ImageAspect = (IMAGE_ASPECTS as readonly string[]).includes(String(input.aspect))
    ? (input.aspect as ImageAspect)
    : 'square'
  try {
    const request = await createImageRequest({
      canvasId: input.canvasId,
      ...(input.ownerId ? { ownerId: input.ownerId } : {}),
      requestedBy: input.requestedBy,
      prompt,
      aspect,
    })
    const url = `${env.BETTER_AUTH_URL}${imageRequestPath(request.id)}`
    return {
      ok: true,
      payload: {
        ok: true,
        status: 'pending_confirmation',
        request_id: request.id,
        url,
        usage: `<img src="${url}" alt="" style="object-fit: cover">`,
        note: IMAGE_REQUEST_NOTE,
      },
    }
  } catch (e) {
    if (e instanceof ImageRequestError) {
      const hint = e.status === 429 ? ' (Ask the human to confirm or discard pending image requests.)' : ''
      return { ok: false, message: `${e.message}${hint}` }
    }
    throw e
  }
}
