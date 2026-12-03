import { randomUUID } from 'node:crypto'
import { and, count, desc, eq, gt, inArray } from 'drizzle-orm'
import { db } from '../db/index.ts'
import { imageRequestConfirmations, imageRequests } from '../db/schema.ts'
import * as authSchema from '../db/auth-schema.ts'
import { env } from '../env.ts'
import { store } from '../store.ts'
import { createAsset } from '../assets.ts'
import { generateImage, serverImageGenEnabled, type ImageAspect } from '../imageGen.ts'
import { capture } from '../analytics.ts'
import { workspaceMemberIds } from '../workspaces.ts'
import { hasDurableCanvasAccess } from '../access.ts'
import { MagnificError, type MagnificErrorCode } from './magnific.ts'
import { buildMagnificPrompt, collectPiiContext, sanitizeImagePrompt, type PiiContext } from './imagePrompt.ts'
import type { ImageRequest, ImageRequestStatus } from '../../shared/prowin/imageRequests.ts'
import type { ServerMessage } from '../../shared/types.ts'

/* Image requests (spec M5 §§ 4-5): nothing paid is sent until a person confirms, by a click in the
   browser or (E-13) by giving the built-in agent the task that asked for the image. */

export const MAX_OPEN_IMAGE_REQUESTS = 20
const DAY_MS = 24 * 3600_000
const LIST_LIMIT = 50
export const RESTART_ERROR = 'Durch Neustart unterbrochen — nicht erneut gesendet.'
const GENERIC_ERROR = 'Das Bild konnte nicht erzeugt werden.'
const COST_NOTE = ' Möglicherweise wurden trotzdem Kosten verursacht.'

/** Fixed German texts, never provider text. */
const ERROR_TEXT: Record<MagnificErrorCode, string> = {
  auth: 'Der Bilddienst hat den Server-Schlüssel abgelehnt. Bitte die Administration informieren.',
  rejected: 'Der Bilddienst hat die Anfrage abgelehnt. Bitte den Prompt anpassen.',
  unavailable: 'Der Bilddienst ist gerade nicht erreichbar. Bitte später erneut versuchen.',
  failed: 'Der Bilddienst konnte das Bild nicht erzeugen.',
  timeout: 'Die Bildgenerierung hat zu lange gedauert.',
  'invalid-response': 'Der Bilddienst hat eine unerwartete Antwort geliefert.',
  'not-configured': 'Die Bildgenerierung ist auf diesem Server nicht eingerichtet.',
}

export class ImageRequestError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409 | 422 | 429 | 503,
    message: string,
  ) {
    super(message)
    this.name = 'ImageRequestError'
  }
}

type Row = typeof imageRequests.$inferSelect
type Broadcast = (canvasId: string, msg: ServerMessage) => void
let broadcast: Broadcast = () => {}

/** Hook the ws room in (one line in server/index.ts, next to actions.wire). */
export function wireImageRequests(b: Broadcast): void {
  broadcast = b
}

export function toImageRequest(row: Row): ImageRequest {
  return {
    id: row.id,
    canvasId: row.canvasId,
    requestedBy: row.requestedBy,
    prompt: row.prompt,
    aspect: row.aspect as ImageAspect,
    status: row.status as ImageRequestStatus,
    error: row.error,
    assetId: row.assetId,
    assetExt: row.assetExt,
    confirmedAt: row.confirmedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function announce(row: Row): ImageRequest {
  const request = toImageRequest(row)
  broadcast(row.canvasId, { type: 'image_request', request })
  return request
}

/** Everyone with durable access (owner, members, workspace) plus the named extras; for the prompt filter. */
async function peopleNames(canvasId: string, extra: (string | undefined)[]): Promise<string[]> {
  const canvas = store.getCanvas(canvasId)
  const ids = new Set<string>()
  if (canvas?.ownerId) ids.add(canvas.ownerId)
  for (const id of canvas?.memberIds ?? []) ids.add(id)
  if (canvas?.workspaceId) for (const id of workspaceMemberIds(canvas.workspaceId)) ids.add(id)
  const rows = ids.size
    ? await db
        .select({ name: authSchema.user.name })
        .from(authSchema.user)
        .where(inArray(authSchema.user.id, [...ids]))
    : []
  return [...rows.map((r) => r.name), ...extra].filter((n): n is string => !!n?.trim())
}

async function piiContextFor(canvasId: string, extraNames: (string | undefined)[]): Promise<PiiContext> {
  const canvas = store.getCanvas(canvasId)
  return collectPiiContext(canvas ?? { frames: [] }, await peopleNames(canvasId, extraNames))
}

/* ---------------------------------------------------------------- */
/* create                                                           */
/* ---------------------------------------------------------------- */

export interface CreateImageRequestInput {
  canvasId: string
  ownerId?: string
  requestedBy: string
  prompt: string
  aspect: ImageAspect
  /** display name of the human asking, when it is one (filtered like the other people) */
  requesterName?: string
}

export async function createImageRequest(input: CreateImageRequestInput): Promise<ImageRequest> {
  const ctx = await piiContextFor(input.canvasId, [input.requesterName])
  let prompt: string
  try {
    prompt = buildMagnificPrompt(sanitizeImagePrompt(input.prompt.trim(), ctx))
  } catch (err) {
    throw new ImageRequestError(422, err instanceof Error ? err.message : 'Der Bildprompt ist ungültig.')
  }
  return serial(async () => {
    const [open] = await db
      .select({ n: count() })
      .from(imageRequests)
      .where(and(eq(imageRequests.canvasId, input.canvasId), inArray(imageRequests.status, ['pending', 'running'])))
    if ((open?.n ?? 0) >= MAX_OPEN_IMAGE_REQUESTS)
      throw new ImageRequestError(
        429,
        `Es warten bereits ${MAX_OPEN_IMAGE_REQUESTS} Bildanfragen auf Freigabe. Bitte erst einige freigeben oder verwerfen.`,
      )
    const now = Date.now()
    const [row] = await db
      .insert(imageRequests)
      .values({
        id: randomUUID(),
        canvasId: input.canvasId,
        ownerId: input.ownerId ?? null,
        requestedBy: input.requestedBy,
        prompt,
        aspect: input.aspect,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      })
      .returning()
    return announce(row!)
  })
}

/* ---------------------------------------------------------------- */
/* confirm / cancel                                                 */
/* ---------------------------------------------------------------- */

/* confirm checks limits and then writes; one at a time per process so parallel
   clicks cannot slip past the same count */
let chain: Promise<unknown> = Promise.resolve()
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn)
  chain = run.catch(() => {})
  return run
}

const minuteHits = new Map<string, number[]>()
const pending = new Set<Promise<void>>()
/** running jobs by request id, so a screenshot can wait for the image it shows */
const jobs = new Map<string, Promise<void>>()

async function findRequest(canvasId: string, requestId: string): Promise<Row> {
  const [row] = await db.select().from(imageRequests).where(eq(imageRequests.id, requestId))
  if (!row || row.canvasId !== canvasId) throw new ImageRequestError(404, 'Bildanfrage nicht gefunden.')
  return row
}

export async function confirmImageRequest(
  canvasId: string,
  requestId: string,
  user: { id: string; name: string },
): Promise<ImageRequest> {
  /* nothing is spent on a server without a key: reject before any quota is counted */
  if (!serverImageGenEnabled())
    throw new ImageRequestError(
      409,
      'Die Bildgenerierung ist auf diesem Server nicht eingerichtet. Bitte die Administration informieren.',
    )
  const started = await serial(async () => {
    const found = await findRequest(canvasId, requestId)
    if (found.status !== 'pending' && found.status !== 'failed')
      throw new ImageRequestError(409, 'Diese Bildanfrage kann nicht mehr freigegeben werden.')
    const now = Date.now()
    const hits = (minuteHits.get(user.id) ?? []).filter((t) => now - t < 60_000)
    if (hits.length >= env.MCP_GENERATIONS_PER_MIN)
      throw new ImageRequestError(429, 'Zu viele Freigaben in kurzer Zeit. Bitte eine Minute warten.')
    const since = now - DAY_MS
    /* count the append-only confirmations, not the request rows: a retry is a new, counted send */
    const [instance] = await db
      .select({ n: count() })
      .from(imageRequestConfirmations)
      .where(gt(imageRequestConfirmations.confirmedAt, since))
    if ((instance?.n ?? 0) >= env.IMAGE_GENERATIONS_PER_DAY)
      throw new ImageRequestError(429, 'Das Tageslimit für Bildgenerierungen dieser Instanz ist erreicht.')
    const [mine] = await db
      .select({ n: count() })
      .from(imageRequestConfirmations)
      .where(and(gt(imageRequestConfirmations.confirmedAt, since), eq(imageRequestConfirmations.userId, user.id)))
    if ((mine?.n ?? 0) >= env.IMAGE_GENERATIONS_PER_USER_PER_DAY)
      throw new ImageRequestError(429, 'Dein Tageslimit für Bildgenerierungen ist erreicht.')
    /* one transaction: a failed confirmation insert must not leave the request stuck in running */
    let row: Row | undefined
    try {
      row = await db.transaction(async (tx) => {
        /* conditional: only one caller can move pending/failed to running */
        const [updated] = await tx
          .update(imageRequests)
          .set({ status: 'running', error: null, confirmedBy: user.id, confirmedAt: now, updatedAt: now })
          .where(and(eq(imageRequests.id, requestId), inArray(imageRequests.status, ['pending', 'failed'])))
          .returning()
        if (updated)
          await tx
            .insert(imageRequestConfirmations)
            .values({ id: randomUUID(), requestId, userId: user.id, confirmedAt: now })
        return updated
      })
    } catch (err) {
      console.error('[image-requests] confirm failed', err instanceof Error ? err.name : 'error')
      throw new ImageRequestError(503, 'Die Freigabe konnte nicht gespeichert werden. Bitte erneut versuchen.')
    }
    if (!row) throw new ImageRequestError(409, 'Diese Bildanfrage kann nicht mehr freigegeben werden.')
    hits.push(now)
    minuteHits.set(user.id, hits)
    return row
  })
  const job: Promise<void> = runJob(started, user).finally(() => {
    pending.delete(job)
    if (jobs.get(started.id) === job) jobs.delete(started.id)
  })
  pending.add(job)
  jobs.set(started.id, job)
  return announce(started)
}

/** E-13: a task given to the built-in agent is the confirmation. The person who gave it confirms
 *  through the same path as a click (durable access, the same limits, one counted confirmation). */
export async function confirmImageRequestForRequester(
  canvasId: string,
  requestId: string,
  userId: string,
): Promise<ImageRequest> {
  const canvas = store.getCanvas(canvasId)
  if (!canvas || !hasDurableCanvasAccess(userId, canvas))
    throw new ImageRequestError(403, 'Nur Mitglieder dieser Arbeitsfläche können kostenpflichtige Bilder freigeben.')
  const [person] = await db
    .select({ name: authSchema.user.name })
    .from(authSchema.user)
    .where(eq(authSchema.user.id, userId))
  return confirmImageRequest(canvasId, requestId, { id: userId, name: person?.name ?? '' })
}

const IMAGE_REQUEST_REF = /\/ir\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi

/** Wait (at most `timeoutMs`) until the images this HTML embeds are no longer being generated. */
export async function waitForImageRequestsIn(html: string, timeoutMs: number): Promise<void> {
  const running = [...new Set([...html.matchAll(IMAGE_REQUEST_REF)].map((m) => m[1]!.toLowerCase()))]
    .map((id) => jobs.get(id))
    .filter((job): job is Promise<void> => !!job)
  if (!running.length) return
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    Promise.all(running),
    new Promise<void>((resolve) => (timer = setTimeout(resolve, timeoutMs))),
  ]).finally(() => clearTimeout(timer))
}

export async function cancelImageRequest(canvasId: string, requestId: string): Promise<ImageRequest> {
  await findRequest(canvasId, requestId)
  const [row] = await db
    .update(imageRequests)
    .set({ status: 'cancelled', updatedAt: Date.now() })
    .where(and(eq(imageRequests.id, requestId), inArray(imageRequests.status, ['pending', 'failed'])))
    .returning()
  if (!row) throw new ImageRequestError(409, 'Diese Bildanfrage kann nicht mehr verworfen werden.')
  return announce(row)
}

export async function listImageRequests(canvasId: string): Promise<ImageRequest[]> {
  const rows = await db
    .select()
    .from(imageRequests)
    .where(eq(imageRequests.canvasId, canvasId))
    .orderBy(desc(imageRequests.createdAt))
    .limit(LIST_LIMIT)
  return rows.map(toImageRequest)
}

export async function getImageRequest(id: string): Promise<Row | undefined> {
  const [row] = await db.select().from(imageRequests).where(eq(imageRequests.id, id))
  return row
}

/* ---------------------------------------------------------------- */
/* the background job                                               */
/* ---------------------------------------------------------------- */

function failureText(err: unknown): string {
  if (err instanceof MagnificError) return ERROR_TEXT[err.code] + (err.submitted ? COST_NOTE : '')
  return GENERIC_ERROR
}

async function finishWith(id: string, patch: Partial<Row>): Promise<void> {
  const [row] = await db
    .update(imageRequests)
    .set({ ...patch, updatedAt: Date.now() })
    .where(and(eq(imageRequests.id, id), eq(imageRequests.status, 'running')))
    .returning()
  if (row) announce(row)
}

/** Never rejects: every error ends as a `failed` row. */
async function runJob(row: Row, user: { id: string; name: string }): Promise<void> {
  try {
    /* defense in depth: filter again with the canvas as it is now */
    const ctx = await piiContextFor(row.canvasId, [user.name])
    let prompt: string
    try {
      prompt = buildMagnificPrompt(sanitizeImagePrompt(row.prompt, ctx))
    } catch (err) {
      await finishWith(row.id, { status: 'failed', error: err instanceof Error ? err.message : GENERIC_ERROR })
      return
    }
    const image = await generateImage(row.ownerId ?? undefined, {
      prompt,
      aspect: row.aspect as ImageAspect,
      piiContext: ctx,
    })
    const asset = await createAsset(image.buf, {
      canvasId: row.canvasId,
      ownerId: row.ownerId ?? undefined,
      uploadedBy: row.requestedBy,
    })
    await finishWith(row.id, { status: 'completed', assetId: asset.id, assetExt: asset.ext, error: null })
    capture(row.ownerId ?? row.requestedBy, 'image_generated', { canvas_id: row.canvasId, aspect: row.aspect })
  } catch (err) {
    console.error(
      '[image-requests] job failed',
      err instanceof MagnificError ? err.code : err instanceof Error ? err.name : 'error',
    )
    await finishWith(row.id, { status: 'failed', error: failureText(err) }).catch(() => {})
  }
}

/** Boot: nothing is running any more (assumes a single instance: with rolling deploys the
 *  old process's live job would be marked failed while it still runs); never resend what may already have been billed. */
export async function recoverInterruptedImageRequests(): Promise<number> {
  const rows = await db
    .update(imageRequests)
    .set({ status: 'failed', error: RESTART_ERROR, updatedAt: Date.now() })
    .where(eq(imageRequests.status, 'running'))
    .returning({ id: imageRequests.id })
  return rows.length
}

/* exported for tests */
export const _internal = {
  settled: async () => {
    while (pending.size) await Promise.all([...pending])
  },
  reset: () => {
    minuteHits.clear()
  },
  /** drop a job that never settles (tests with a hanging provider) */
  forget: (id: string) => {
    const job = jobs.get(id)
    if (job) pending.delete(job)
    jobs.delete(id)
  },
}
