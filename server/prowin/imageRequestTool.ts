import { env } from '../env.ts'
import { IMAGE_ASPECTS, serverImageGenEnabled, type ImageAspect } from '../imageGen.ts'
import { imageRequestPath } from '../../shared/prowin/imageRequests.ts'
import { confirmImageRequestForRequester, createImageRequest, ImageRequestError } from './imageRequests.ts'

/* Shared by the MCP and Resident generate_image tools (spec M5 E-2/E-4, E-13). MCP agents only file a
   request that a human confirms in the browser. The built-in agent's request is confirmed right away
   in the name of the person who gave it the task (E-13), within the same access checks and limits. */

export const IMAGE_REQUEST_NOTE =
  'The image is only generated after a human clicks to confirm it in the browser. Embed this placeholder URL now — it shows the image automatically once confirmed. Do not request it again. Any text belongs in the HTML, not in the image.'

export const IMAGE_GENERATING_NOTE =
  'The image is being generated now (usually under a minute) for the person who gave you this task. Embed this URL right away: it shows the image as soon as it is ready, and screenshot_frame waits for it. Do not request it again. Any text belongs in the HTML, not in the image.'

const notGeneratedNote = (reason: string) =>
  `Not generated automatically: ${reason} A human can still confirm it in the image requests panel. Embed this placeholder URL now; it shows the image once confirmed. Do not request it again.`

export const IMAGE_UNAVAILABLE =
  'Image generation is not available on this server. Draw the visual as inline SVG/CSS, or copy a stock photo from search_images with upload_asset.'

export interface AgentImageRequestInput {
  canvasId: string
  ownerId?: string
  requestedBy: string
  prompt: string
  aspect?: unknown
  /** E-13: the user id of the person who gave the built-in agent its task; confirms right away */
  autoGenerateFor?: string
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
    let status = 'pending_confirmation'
    let note = IMAGE_REQUEST_NOTE
    if (input.autoGenerateFor) {
      try {
        await confirmImageRequestForRequester(input.canvasId, request.id, input.autoGenerateFor)
        status = 'generating'
        note = IMAGE_GENERATING_NOTE
      } catch (e) {
        if (!(e instanceof ImageRequestError)) throw e
        note = notGeneratedNote(e.message)
      }
    }
    return {
      ok: true,
      payload: {
        ok: true,
        status,
        request_id: request.id,
        url,
        usage: `<img src="${url}" alt="" style="object-fit: cover">`,
        note,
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
