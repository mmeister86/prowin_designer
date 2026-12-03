import { env } from './env.ts'
import sharp from 'sharp'
import { getImagePref } from './imagePrefs.ts'
import { IMAGE_MODELS } from '../shared/modelMenu.ts'
import type { ImageModelOption } from '../shared/modelMenu.ts'
import { generateWithMagnific, MagnificError } from './prowin/magnific.ts'
import { buildMagnificPrompt, sanitizeImagePrompt, type PiiContext } from './prowin/imagePrompt.ts'

/** Image generation uses only operator-configured server credentials.
 * Per-user image preferences select an available model, never a private key.
 * Magnific One is the only image model; the call itself lives in prowin/magnific.ts. */

/* the registry entry used when a user never picked one */
const DEFAULT_IMAGE_MODEL = env.DOOP_IMAGE_MODEL
const PREVIEW_PX = 512

export const IMAGE_ASPECTS = ['square', 'landscape', 'portrait', 'story'] as const
export type ImageAspect = (typeof IMAGE_ASPECTS)[number]
export const IMAGE_QUALITIES = ['low', 'medium', 'high'] as const
export type ImageQuality = (typeof IMAGE_QUALITIES)[number]

export interface ImageRequest {
  prompt: string
  aspect?: ImageAspect
  /** kept for compatibility; ignored — the Magnific configuration is fixed */
  quality?: ImageQuality
  /** canvas texts and people names to filter out, on top of the always-on regex filter */
  piiContext?: PiiContext
}

export interface GeneratedImage {
  /** the finished image, recompressed to webp for the frame */
  buf: Buffer
  mime: 'image/webp'
  width: number
  height: number
  /** a small preview the agent can look at without paying for the full image */
  preview: { data: string; mime: 'image/jpeg' }
  /** who paid: "server" */
  billedTo: string
}

export function serverImageGenEnabled(): boolean {
  return Boolean(env.MAGNIFIC_API_KEY?.trim())
}

/** The registry entries the server could run, for the Settings UI. */
export async function imageModelAvailability(
  payerId?: string,
): Promise<{ id: string; available: boolean; selected: boolean }[]> {
  const chosen = await chosenImageModel(payerId)
  const available = serverImageGenEnabled()
  return IMAGE_MODELS.map((option) => ({ id: option.id, available, selected: chosen.id === option.id }))
}

let warnedDefault = false

/** The model a run will draw with: the user's pick, else the server default,
 *  else the only registry entry. An old stored pick reads as no preference. */
async function chosenImageModel(payerId: string | undefined): Promise<ImageModelOption> {
  const pref = payerId ? await getImagePref(payerId) : undefined
  const picked = pref ? IMAGE_MODELS.find((entry) => entry.id === pref) : undefined
  if (picked) return picked
  const fallback = IMAGE_MODELS.find((entry) => entry.id === DEFAULT_IMAGE_MODEL)
  if (!fallback && !warnedDefault) {
    warnedDefault = true
    console.warn(
      `[image-gen] DOOP_IMAGE_MODEL="${DEFAULT_IMAGE_MODEL}" is not on the image-model registry — ignoring it`,
    )
  }
  return fallback ?? IMAGE_MODELS[0]!
}

/* ---------------------------------------------------------------- */
/* the finished image                                               */
/* ---------------------------------------------------------------- */

/** Recompress the model's png (large) into what a frame should load, and
 *  cut a preview the agent can judge it by. */
async function finish(png: Buffer, billedTo: string): Promise<GeneratedImage> {
  const image = sharp(png)
  const meta = await image.metadata()
  const preview = await sharp(png)
    .resize({ width: PREVIEW_PX, height: PREVIEW_PX, fit: 'inside' })
    .jpeg({ quality: 70 })
    .toBuffer()
  return {
    buf: await image.webp({ quality: 88 }).toBuffer(),
    mime: 'image/webp',
    width: meta.width ?? 0,
    height: meta.height ?? 0,
    preview: { data: preview.toString('base64'), mime: 'image/jpeg' },
    billedTo,
  }
}

/* sanity bound on the raw input; the Magnific limit (2000) is enforced by buildMagnificPrompt */
const MAX_PROMPT_CHARS = 4000

/** Generate one image for a payer. Throws with a message the agent can act on. */
export async function generateImage(payerId: string | undefined, req: ImageRequest): Promise<GeneratedImage> {
  const prompt = req.prompt.trim()
  if (!prompt) throw new Error('prompt must be a non-empty string')
  if (prompt.length > MAX_PROMPT_CHARS) throw new Error(`prompt is too long (max ${MAX_PROMPT_CHARS} characters)`)
  /* regex-level PII removal, brand line and suffix always apply, with or without canvas context */
  const sent = buildMagnificPrompt(sanitizeImagePrompt(prompt, req.piiContext))
  /* the registry has one entry; the pick only matters once there are more */
  await chosenImageModel(payerId)
  try {
    const png = await generateWithMagnific(sent, req.aspect ?? 'square')
    return await finish(png, 'server')
  } catch (err) {
    if (err instanceof MagnificError && err.code === 'auth') {
      /* these are the SERVER's credentials — say which one, keep the instance for .code/.submitted */
      err.message = 'Der Bilddienst hat den Server-Schlüssel MAGNIFIC_API_KEY abgelehnt.'
    }
    throw err
  }
}

/* exported for tests */
export const _internal = { chosenImageModel }
