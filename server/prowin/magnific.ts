/**
 * Server client for Magnific One (the only image model of the proWIN fork).
 *
 * Exactly one POST per call, polling only the created task, no retries, no
 * redirects. Errors carry fixed German texts: never the key, the raw body or
 * the result URL. `submitted` tells the caller whether the POST went out, so
 * costs may have been incurred.
 *
 * aspect_ratio enum of Magnific One, read from the official OpenAPI
 * (https://storage.googleapis.com/fc-freepik-pro-rev1-eu-api-specs/magnific-api-v1-openapi.yaml?v=51,
 * fetched 2026-12-01): 1:1, 2:1, 3:1, 2:3, 3:2, 3:4, 4:3, 16:9, 9:16, 21:9.
 * square -> 1:1, landscape -> 3:2, portrait -> 2:3 (the ratios of the former
 * 1024x1024 / 1536x1024 / 1024x1536 sizes); story -> 9:16 for full-bleed story and
 * reel backgrounds (1080x1920 frames).
 */

import { performance } from 'node:perf_hooks'
import { env } from '../env.ts'
import type { ImageAspect } from '../imageGen.ts'

const GENERATE_URL = 'https://api.magnific.com/v1/ai/magnific-one'
const POLL_INTERVAL_MS = 3_000
const REQUEST_TIMEOUT_MS = 30_000
const MAX_RESPONSE_BYTES = 64 * 1024
const KNOWN_STATUSES = new Set(['CREATED', 'IN_PROGRESS', 'COMPLETED', 'FAILED'])
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const ASPECT_RATIOS: Record<ImageAspect, string> = { square: '1:1', landscape: '3:2', portrait: '2:3', story: '9:16' }

export type MagnificErrorCode =
  'auth' | 'rejected' | 'unavailable' | 'failed' | 'timeout' | 'invalid-response' | 'not-configured'

const MESSAGES: Record<MagnificErrorCode, string> = {
  auth: 'Die Bildgenerierung wurde vom Anbieter nicht autorisiert. Bitte den Administrator informieren.',
  rejected: 'Die Bildanfrage wurde vom Anbieter abgelehnt.',
  unavailable: 'Die Bildgenerierung ist derzeit nicht erreichbar. Bitte später erneut versuchen.',
  failed: 'Die Bildgenerierung ist fehlgeschlagen.',
  timeout: 'Die Bildgenerierung hat zu lange gedauert.',
  'invalid-response': 'Der Anbieter hat eine unerwartete Antwort geliefert.',
  'not-configured': 'Die Bildgenerierung ist nicht konfiguriert.',
}

export class MagnificError extends Error {
  readonly code: MagnificErrorCode
  /** True once the generation POST was sent: costs may have been incurred. */
  readonly submitted: boolean

  constructor(code: MagnificErrorCode, submitted = false) {
    super(MESSAGES[code])
    this.name = 'MagnificError'
    this.code = code
    this.submitted = submitted
  }
}

export interface MagnificDeps {
  fetch?: typeof fetch
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  download?: (url: string) => Promise<Buffer>
  apiKey?: string
  timeoutMs?: number
}

interface Task {
  taskId: string
  status: string
  generated: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

function parseTask(text: string, key: string, submitted: boolean): Task {
  const invalid = () => new MagnificError('invalid-response', submitted)
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw invalid()
  }
  if (!isRecord(value) || !isRecord(value.data)) throw invalid()
  const { task_id: taskId, status, generated } = value.data
  if (
    typeof taskId !== 'string' ||
    typeof status !== 'string' ||
    !Array.isArray(generated) ||
    !generated.every((item): item is string => typeof item === 'string')
  ) {
    throw invalid()
  }
  if (!UUID.test(taskId) || taskId.toLowerCase().includes(key.toLowerCase())) throw invalid()
  if (!KNOWN_STATUSES.has(status) || !generated.every(isHttpsUrl)) throw invalid()
  if (status === 'COMPLETED' && generated.length === 0) throw invalid()
  return { taskId, status, generated }
}

async function requestText(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  timeoutCode: 'timeout' | 'unavailable',
  submitted: boolean,
): Promise<{ status: number; text: string }> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new MagnificError(timeoutCode, submitted))
      controller.abort()
    }, timeoutMs)
  })
  const work = (async () => {
    const response = await fetchImpl(url, { ...init, signal: controller.signal })
    const chunks: Uint8Array[] = []
    let bytes = 0
    const reader = response.body?.getReader()
    if (reader) {
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          bytes += value.byteLength
          if (bytes > MAX_RESPONSE_BYTES) {
            controller.abort()
            void reader.cancel().catch(() => {})
            throw new MagnificError('invalid-response', submitted)
          }
          chunks.push(value)
        }
      } finally {
        reader.releaseLock()
      }
    }
    return { status: response.status, text: Buffer.concat(chunks).toString('utf8') }
  })()
  // the race loser must not become an unhandled rejection
  work.catch(() => {})
  try {
    return await Promise.race([work, expired])
  } catch (error) {
    if (error instanceof MagnificError) throw error
    throw new MagnificError(controller.signal.aborted ? timeoutCode : 'unavailable', submitted)
  } finally {
    clearTimeout(timer)
  }
}

function httpError(status: number, submitted: boolean): MagnificError {
  if (status === 401 || status === 403) return new MagnificError('auth', submitted)
  if (status === 400 || status === 422) return new MagnificError('rejected', submitted)
  if (status === 429 || status >= 500) return new MagnificError('unavailable', submitted)
  return new MagnificError('failed', submitted)
}

export const MAGNIFIC_RESULT_MAX_BYTES = 25 * 1024 * 1024

async function defaultDownload(url: string): Promise<Buffer> {
  const { fetchRemote } = await import('../assets.ts')
  /* a billed image must not be lost to the 5 MB asset cap: it is re-encoded to WebP before createAsset */
  return fetchRemote(url, MAGNIFIC_RESULT_MAX_BYTES)
}

export async function generateWithMagnific(
  prompt: string,
  aspect: ImageAspect,
  deps: MagnificDeps = {},
): Promise<Buffer> {
  const key = ('apiKey' in deps ? deps.apiKey : env.MAGNIFIC_API_KEY)?.trim()
  if (!key) throw new MagnificError('not-configured')

  const fetchImpl = deps.fetch ?? fetch
  const now = deps.now ?? (() => performance.timeOrigin + performance.now())
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const download = deps.download ?? defaultDownload
  const deadline = now() + (deps.timeoutMs ?? env.MAGNIFIC_TIMEOUT_MS)

  /** Per-request budget; a request cut short by the overall deadline reports `timeout`. */
  const budget = (submitted: boolean) => {
    const remaining = deadline - now()
    if (remaining <= 0) throw new MagnificError('timeout', submitted)
    return Math.min(REQUEST_TIMEOUT_MS, remaining)
  }
  const headers = { accept: 'application/json', 'x-magnific-api-key': key }

  const post = await requestText(
    fetchImpl,
    GENERATE_URL,
    {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt,
        mode: 'quality',
        quality: 'medium',
        resolution: '1k',
        aspect_ratio: ASPECT_RATIOS[aspect],
      }),
      redirect: 'error',
    },
    budget(false),
    'timeout',
    false,
  ).catch((error: unknown) => {
    // a transport failure (network, timeout, unreadable body) may still have reached the provider: treat as sent
    if (error instanceof MagnificError) throw new MagnificError(error.code, true)
    throw error
  })
  if (post.status < 200 || post.status >= 300) throw httpError(post.status, false)

  // Past this point the generation exists on the provider side.
  let snapshot = parseTask(post.text, key, true)
  const taskId = snapshot.taskId
  const pollUrl = `${GENERATE_URL}/${taskId}`

  for (;;) {
    if (snapshot.status === 'FAILED') throw new MagnificError('failed', true)
    if (snapshot.status === 'COMPLETED') break

    const remaining = deadline - now()
    if (remaining <= 0) throw new MagnificError('timeout', true)
    await sleep(Math.min(POLL_INTERVAL_MS, remaining))
    const ms = budget(true)

    const poll = await requestText(
      fetchImpl,
      pollUrl,
      { method: 'GET', headers, redirect: 'error' },
      ms,
      'timeout',
      true,
    )
    if (poll.status < 200 || poll.status >= 300) throw httpError(poll.status, true)
    snapshot = parseTask(poll.text, key, true)
    if (snapshot.taskId !== taskId) throw new MagnificError('invalid-response', true)
  }

  // The download (fetchRemote, with its own timeout) runs after the polling deadline and is not bound by it.
  const resultUrl = snapshot.generated[0]
  if (!resultUrl) throw new MagnificError('invalid-response', true)
  try {
    return await download(resultUrl)
  } catch {
    throw new MagnificError('failed', true)
  }
}
