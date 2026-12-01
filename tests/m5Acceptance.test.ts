import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import express from 'express'
import sharp from 'sharp'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import * as schema from '../server/db/schema.ts'
import { installAiEgress } from './fixtures/ai-egress.mjs'
import { createEgressDirectory } from './egressJournal.ts'
import { stubEnv, unstubAllEnvs } from './envStub.ts'
import type { Canvas } from '../shared/types.ts'

/*
 * M5 acceptance (TASK-41): the real chain from the agent's request to the stored asset, with
 * global fetch wrapped by the AI-egress fixture around a SIMULATED Magnific transport.
 *
 * What is real:   MCP generate_image, PII filter, request/confirmation tables, limits, the confirm
 *                 route (session/origin checks), the job, generateImage, generateWithMagnific,
 *                 sharp recompression, createAsset (database rows), the /ir/ route.
 * What is faked:  the Magnific API (canned JSON), the byte storage (in memory), and the RESULT
 *                 DOWNLOAD (fetchRemote is stubbed; the result host is unverified, E-7, and outside
 *                 the AI-egress allowlist). Nothing here proves real Magnific behaviour or costs.
 */

const state = vi.hoisted(() => ({
  db: undefined as unknown,
  objects: new Map<string, Buffer>(),
  downloads: [] as string[],
  png: undefined as Buffer | undefined,
}))
vi.mock('../server/db/index.ts', () => ({
  get db() {
    return state.db
  },
}))
vi.mock('../server/storage.ts', () => ({
  storageMode: 'disk',
  putObject: async (key: string, body: Buffer) => void state.objects.set(key, body),
  getObject: async (key: string) => state.objects.get(key),
  deleteObject: async (key: string) => void state.objects.delete(key),
}))
// The result download is stubbed on purpose (E-7): the host is not verified and is not AI egress.
vi.mock('../server/assets.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../server/assets.ts')>()),
  fetchRemote: async (url: string) => {
    state.downloads.push(url)
    return state.png!
  },
}))

const { buildMcpServer } = await import('../server/mcp.ts')
const requests = await import('../server/prowin/imageRequests.ts')
const routes = await import('../server/prowin/imageRequestRoutes.ts')
const { store } = await import('../server/store.ts')
const { env } = await import('../server/env.ts')
const { getAsset } = await import('../server/assets.ts')

const CANVAS = 'm5-canvas'
const TASK_ID = '046b6c7f-0b8a-43b9-b35d-6489e6daee91'
const RESULT_URL = 'https://results.example.invalid/generated/result.png'
const POST_URL = 'https://api.magnific.com/v1/ai/magnific-one'
const POLL_URL = `${POST_URL}/${TASK_ID}`
const PII = ['Petra Pfeffer', 'Pfeffer', 'Rosenweg', '40210', 'petra.pfeffer@example.de', '0211 5551234', '12.03.2026']

let db: ReturnType<typeof drizzle<typeof schema>>
let directory: string
let journal: string
let magnific: ReturnType<typeof vi.fn<typeof fetch>>
let base: string
let server: http.Server

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
const task = (status: string, generated: string[] = []) => json({ data: { task_id: TASK_ID, status, generated } })

/** Simulated Magnific: POST creates the task, the first poll completes it. */
function happyMagnific() {
  magnific.mockImplementation(async (_input, init) => {
    if (init?.method === 'POST') return task('CREATED')
    return task('COMPLETED', [RESULT_URL])
  })
}

const journalEntries = () =>
  readFileSync(journal, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Record<string, unknown>)
const calls = () =>
  magnific.mock.calls.map(([input, init]) => ({ url: String(input), method: init?.method ?? 'GET', init }))
const posts = () => calls().filter((c) => c.method === 'POST')

async function agentFilesRequest(prompt: string, aspect = 'square') {
  const mcp = buildMcpServer('Test Owner', 'test-owner-id')
  const client = new Client({ name: 'm5-acceptance', version: '1.0.0' })
  const [a, b] = InMemoryTransport.createLinkedPair()
  await mcp.connect(b)
  await client.connect(a)
  try {
    const res = await client.callTool({
      name: 'generate_image',
      arguments: { prompt, aspect, canvas_id: CANVAS, agent_name: 'Claude' },
    })
    const text = ((res.content as { text: string }[])[0] as { text: string }).text
    return { isError: Boolean(res.isError), text, body: res.isError ? undefined : JSON.parse(text) }
  } finally {
    await client.close()
    await mcp.close()
  }
}

const browser = { Cookie: 'session=1', Origin: env.BETTER_AUTH_URL }
const confirm = (rid: string) =>
  // the test server's own fetch is the unwrapped one captured before the egress wrapper is installed
  realFetch(`${base}/api/canvases/${CANVAS}/image-requests/${rid}/confirm`, { method: 'POST', headers: browser })
const realFetch = globalThis.fetch

beforeAll(async () => {
  const client = new PGlite()
  db = drizzle(client, { schema })
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../server/db/migrations', import.meta.url)) })
  state.db = db
  state.png = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#005ca9' } })
    .png()
    .toBuffer()
  const app = express()
  app.use((req, _res, next) => {
    req.user = { id: 'test-owner-id', name: 'Olga Ownerin', email: 'o@example.test' }
    next()
  })
  app.use(
    routes.createImageRequestRouter({
      requireCanvas: (_req, res, id) => {
        const canvas = store.getCanvas(id)
        if (!canvas) res.status(404).json({ error: 'Nicht gefunden' })
        return canvas ?? null
      },
    }),
  )
  server = http.createServer(app)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
}, 60_000)

afterAll(() => new Promise((resolve) => server.close(resolve)))

beforeEach(async () => {
  await db.delete(schema.imageRequests)
  await db.delete(schema.imageRequestConfirmations)
  state.objects.clear()
  state.downloads.length = 0
  directory = createEgressDirectory()
  journal = join(directory, 'requests.jsonl')
  magnific = vi.fn<typeof fetch>().mockRejectedValue(new Error('no simulated response configured'))
  // global fetch = egress journal around the simulated Magnific transport
  vi.stubGlobal('fetch', installAiEgress(magnific, journal))
  stubEnv('MAGNIFIC_API_KEY', 'synthetic-key-not-real')
  requests.wireImageRequests(() => {})
  requests._internal.reset()
  store.canvases.clear()
  store.init([
    {
      id: CANVAS,
      name: 'M5',
      ownerId: 'test-owner-id',
      frames: [
        {
          id: 'f1',
          canvasId: CANVAS,
          name: 'Flyer',
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          html:
            '<div data-od-role="contact"><p>Petra Pfeffer</p><p>Rosenweg 7, 40210 Düsseldorf</p>' +
            '<p>petra.pfeffer@example.de</p><p>0211 5551234</p></div><p data-od-role="date">12.03.2026</p>',
        },
      ],
    } as unknown as Canvas,
  ])
})

afterEach(() => {
  unstubAllEnvs()
  vi.unstubAllGlobals()
  rmSync(directory, { recursive: true, force: true })
})

describe('M5 chain: agent request -> human confirmation -> Magnific -> asset', () => {
  it('sends nothing before confirmation, then exactly one POST and only allowed GETs, and stores the asset', async () => {
    happyMagnific()
    const filed = await agentFilesRequest('Eine Frühlingswiese mit Blumen')
    expect(filed.isError).toBe(false)
    expect(filed.body.status).toBe('pending_confirmation')
    // no request of any kind before a human confirms
    expect(magnific).not.toHaveBeenCalled()
    // the journal is written on the first attempt, so it does not exist yet
    expect(existsSync(journal)).toBe(false)
    const rid = filed.body.request_id as string
    expect(filed.body.url).toMatch(new RegExp(`/ir/${rid}$`))

    // the stable URL shows the neutral placeholder while pending
    const waiting = await realFetch(`${base}/ir/${rid}`)
    expect(waiting.headers.get('content-type')).toContain('image/svg+xml')
    expect(await waiting.text()).toContain('Bild wartet auf Freigabe')
    expect(magnific).not.toHaveBeenCalled()

    const res = await confirm(rid)
    expect(res.status).toBe(202)
    await requests._internal.settled()

    expect(posts()).toHaveLength(1)
    expect(posts()[0]!.url).toBe(POST_URL)
    expect(posts()[0]!.init?.redirect).toBe('error')
    expect(
      calls()
        .filter((c) => c.method === 'GET')
        .map((c) => c.url),
    ).toEqual([POLL_URL])
    // every attempt is journaled and allowed; nothing was blocked
    const entries = journalEntries()
    expect(entries).toEqual([
      { origin: 'https://api.magnific.com', pathname: '/v1/ai/magnific-one', allowed: true },
      { origin: 'https://api.magnific.com', pathname: `/v1/ai/magnific-one/${TASK_ID}`, allowed: true },
    ])
    // the result download is NOT part of the AI egress (E-7); it was stubbed, so only the URL is observed here
    expect(state.downloads).toEqual([RESULT_URL])

    const [row] = await db.select().from(schema.imageRequests)
    expect(row).toMatchObject({ status: 'completed', error: null })
    expect(row!.assetId).toBeTruthy()
    const asset = await getAsset(row!.assetId!)
    expect(asset?.meta.mime).toBe('image/webp')
    expect((await sharp(asset!.buf).metadata()).format).toBe('webp')

    const shown = await realFetch(`${base}/ir/${rid}`, { redirect: 'manual' })
    expect(shown.status).toBe(302)
    expect(shown.headers.get('location')).toBe(`/a/${row!.assetId}.${row!.assetExt}`)
    expect(shown.headers.get('cache-control')).toBe('no-store')
  }, 30_000)

  it('keeps contact, date and person data out of the POST body', async () => {
    happyMagnific()
    const filed = await agentFilesRequest(
      'Beratung bei Petra Pfeffer, Rosenweg 7, 40210 Düsseldorf, petra.pfeffer@example.de, 0211 5551234, am 12.03.2026, mit Olga Ownerin: eine Wiese',
    )
    expect(filed.isError).toBe(false)
    const rid = filed.body.request_id as string
    expect((await confirm(rid)).status).toBe(202)
    await requests._internal.settled()

    expect(posts()).toHaveLength(1)
    const body = JSON.parse(posts()[0]!.init!.body as string) as Record<string, unknown>
    const prompt = String(body.prompt)
    for (const pii of [...PII, 'Olga', 'Ownerin']) expect(prompt).not.toContain(pii)
    expect(prompt).toContain('Wiese')
    expect(prompt.endsWith('no text, no letters, no logos, no watermarks')).toBe(true)
    expect(body).toMatchObject({ mode: 'quality', quality: 'medium', resolution: '1k', aspect_ratio: '1:1' })
    // the key travels in a header, never in the journal
    expect(readFileSync(journal, 'utf8')).not.toContain('synthetic-key-not-real')
  }, 30_000)

  it('ends in failed on timeout and never sends a second POST', async () => {
    stubEnv('MAGNIFIC_TIMEOUT_MS', '150')
    magnific.mockImplementation(async (_input, init) =>
      init?.method === 'POST' ? task('CREATED') : task('IN_PROGRESS'),
    )
    const filed = await agentFilesRequest('Eine Wiese')
    const rid = filed.body.request_id as string
    expect((await confirm(rid)).status).toBe(202)
    await requests._internal.settled()

    const [row] = await db.select().from(schema.imageRequests)
    expect(row!.status).toBe('failed')
    expect(row!.error).toContain('zu lange')
    expect(row!.error).toContain('Kosten') // the POST went out: honest cost note
    expect(row!.assetId).toBeNull()
    expect(posts()).toHaveLength(1)
    expect(state.downloads).toEqual([])
  }, 30_000)

  it('does not send any request when the daily limit is reached', async () => {
    stubEnv('IMAGE_GENERATIONS_PER_DAY', '0')
    const filed = await agentFilesRequest('Eine Wiese')
    const rid = filed.body.request_id as string
    const res = await confirm(rid)
    expect(res.status).toBe(429)
    expect(magnific).not.toHaveBeenCalled()
    const [row] = await db.select().from(schema.imageRequests)
    expect(row!.status).toBe('pending')
    expect(await db.select().from(schema.imageRequestConfirmations)).toHaveLength(0)
  })

  it('does not send any request for an agent or token confirmation attempt', async () => {
    const filed = await agentFilesRequest('Eine Wiese')
    const rid = filed.body.request_id as string
    const url = `${base}/api/canvases/${CANVAS}/image-requests/${rid}/confirm`
    expect(
      (await realFetch(url, { method: 'POST', headers: { ...browser, Authorization: 'Bearer agent' } })).status,
    ).toBe(403)
    expect((await realFetch(url, { method: 'POST' })).status).toBe(403)
    expect(magnific).not.toHaveBeenCalled()
  })

  it('journals and blocks a non-allowlisted target before any transport call', async () => {
    const guarded = globalThis.fetch
    await expect(
      guarded('https://api.freepik.com/v1/ai/text-to-image', { method: 'POST', redirect: 'error' }),
    ).rejects.toThrow('AI egress rejected')
    expect(magnific).not.toHaveBeenCalled()
    expect(journalEntries()).toEqual([{ origin: 'https://api.freepik.com', pathname: '[blocked]', allowed: false }])
  })
})
