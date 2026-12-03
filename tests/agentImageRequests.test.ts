import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import * as schema from '../server/db/schema.ts'
import { stubEnv, unstubAllEnvs } from './envStub.ts'
import type { Canvas } from '../shared/types.ts'

const state = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('../server/db/index.ts', () => ({
  get db() {
    return state.db
  },
}))

const { buildMcpServer } = await import('../server/mcp.ts')
const resident = await import('../server/resident.ts')
const requests = await import('../server/prowin/imageRequests.ts')
const { store } = await import('../server/store.ts')
const actions = await import('../server/actions.ts')
const { createRedactionSession } = await import('../server/prowin/redact.ts')

let db: ReturnType<typeof drizzle<typeof schema>>
const CANVAS = 'agent-img-canvas'
const fetchSpy = vi.fn()

beforeAll(async () => {
  const client = new PGlite()
  db = drizzle(client, { schema })
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../server/db/migrations', import.meta.url)) })
  state.db = db
}, 60_000)

beforeEach(async () => {
  await db.delete(schema.imageRequests)
  await db.delete(schema.imageRequestConfirmations)
  fetchSpy.mockReset()
  fetchSpy.mockRejectedValue(new Error('no network in tests'))
  vi.stubGlobal('fetch', fetchSpy)
  requests.wireImageRequests(() => {})
  requests._internal.reset()
  store.canvases.clear()
  store.init([{ id: CANVAS, name: 'C', ownerId: 'test-owner-id', frames: [] } as unknown as Canvas])
  stubEnv('MAGNIFIC_API_KEY', 'test-key-not-real')
})
afterEach(() => {
  unstubAllEnvs()
  vi.unstubAllGlobals()
})

const noMagnificFetch = () =>
  expect(fetchSpy.mock.calls.filter(([u]) => String(u instanceof Request ? u.url : u).includes('magnific'))).toEqual([])

async function connected() {
  const server = buildMcpServer('Test Owner', 'test-owner-id')
  const client = new Client({ name: 'agent-image-test', version: '1.0.0' })
  const [a, b] = InMemoryTransport.createLinkedPair()
  await server.connect(b)
  await client.connect(a)
  return {
    client,
    close: async () => {
      await client.close()
      await server.close()
    },
  }
}

const text = (r: unknown) => ((r as { content: { text: string }[] }).content[0] as { text: string }).text

describe('MCP generate_image files a request', () => {
  it('creates one pending request, returns the /ir/ URL and calls no provider', async () => {
    const { client, close } = await connected()
    try {
      const res = await client.callTool({
        name: 'generate_image',
        arguments: { prompt: 'Eine Wiese mit Blumen', aspect: 'landscape', canvas_id: CANVAS, agent_name: 'Claude' },
      })
      expect(res.isError).toBeFalsy()
      const body = JSON.parse(text(res))
      expect(body.status).toBe('pending_confirmation')
      expect(body.url).toMatch(/\/ir\/[^/]+$/)
      expect(body.url.endsWith(`/ir/${body.request_id}`)).toBe(true)
      expect(body.usage).toContain(body.url)
      expect(body.note).toMatch(/human/)
      const rows = await db.select().from(schema.imageRequests)
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ status: 'pending', aspect: 'landscape', requestedBy: 'Claude' })
      noMagnificFetch()
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      await close()
    }
  })

  it('refuses honestly when image generation is not configured, creating nothing', async () => {
    stubEnv('MAGNIFIC_API_KEY', undefined)
    const { client, close } = await connected()
    try {
      const res = await client.callTool({
        name: 'generate_image',
        arguments: { prompt: 'x y z', canvas_id: CANVAS, agent_name: 'Claude' },
      })
      expect(res.isError).toBe(true)
      expect(text(res)).toMatch(/not available.*SVG/s)
      expect(await db.select().from(schema.imageRequests)).toHaveLength(0)
    } finally {
      await close()
    }
  })

  it('registers no tool that confirms or approves an image', async () => {
    const { client, close } = await connected()
    try {
      const names = (await client.listTools()).tools.map((t) => t.name)
      expect(names.filter((n) => /confirm|approve/i.test(n))).toEqual([])
    } finally {
      await close()
    }
  })
})

describe('Resident generate_image files a request', () => {
  const runState = (): import('../server/resident.ts').RunState => ({
    mutatedFrames: new Set(),
    verifiedFrames: new Set(),
    rewriteDrafts: new Map(),
    redaction: createRedactionSession(),
    vision: true,
    payerId: 'test-owner-id',
    imagesGenerated: 0,
  })
  const call = (rs: import('../server/resident.ts').RunState, input: Record<string, unknown>) =>
    resident.execTool(
      { type: 'tool_use', id: 't1', name: 'generate_image', input },
      CANVAS,
      actions.resolveActor({ name: 'Doop', kind: 'agent' }),
      rs,
    )

  it('creates one pending request owned by the payer and counts it', async () => {
    const rs = runState()
    const res = await call(rs, { prompt: 'Eine Wiese mit Blumen' })
    expect(res.is_error).toBeFalsy()
    const body = JSON.parse(String(res.content))
    expect(body.status).toBe('pending_confirmation')
    expect(body.url).toMatch(/\/ir\/[^/]+$/)
    const rows = await db.select().from(schema.imageRequests)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ status: 'pending', ownerId: 'test-owner-id', requestedBy: 'Doop' })
    expect(rs.imagesGenerated).toBe(1)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('generates right away when the person who gave the task has durable access (E-13)', async () => {
    const rs = { ...runState(), requesterId: 'test-owner-id' }
    const res = await call(rs, { prompt: 'Eine Wiese mit Blumen', aspect: 'portrait' })
    expect(res.is_error).toBeFalsy()
    const body = JSON.parse(String(res.content))
    expect(body.status).toBe('generating')
    expect(body.note).not.toMatch(/human/i)
    const [row] = await db.select().from(schema.imageRequests)
    expect(row).toMatchObject({ confirmedBy: 'test-owner-id', ownerId: 'test-owner-id' })
    const confirmations = await db.select().from(schema.imageRequestConfirmations)
    expect(confirmations).toMatchObject([{ requestId: row!.id, userId: 'test-owner-id' }])
    await requests._internal.settled()
    /* the (stubbed) provider was actually called: no human click was needed */
    expect(fetchSpy.mock.calls.some(([u]) => String(u instanceof Request ? u.url : u).includes('magnific'))).toBe(true)
  })

  it('leaves the request for a human when the requester has no durable access', async () => {
    const rs = { ...runState(), requesterId: 'link-visitor' }
    const body = JSON.parse(String((await call(rs, { prompt: 'Eine Wiese mit Blumen' })).content))
    expect(body.status).toBe('pending_confirmation')
    expect(body.note).toMatch(/human/i)
    const [row] = await db.select().from(schema.imageRequests)
    expect(row).toMatchObject({ status: 'pending', confirmedBy: null })
    expect(await db.select().from(schema.imageRequestConfirmations)).toHaveLength(0)
    noMagnificFetch()
  })

  it('leaves the request pending and says why when the daily limit is reached', async () => {
    stubEnv('IMAGE_GENERATIONS_PER_USER_PER_DAY', '0')
    const rs = { ...runState(), requesterId: 'test-owner-id' }
    const res = await call(rs, { prompt: 'Eine Wiese mit Blumen' })
    expect(res.is_error).toBeFalsy()
    const body = JSON.parse(String(res.content))
    expect(body.status).toBe('pending_confirmation')
    expect(body.note).toMatch(/Tageslimit/)
    expect((await db.select().from(schema.imageRequests))[0]).toMatchObject({ status: 'pending' })
    noMagnificFetch()
  })

  it('caps requests per run and does not count refusals', async () => {
    const rs = runState()
    stubEnv('MAGNIFIC_API_KEY', undefined)
    expect((await call(rs, { prompt: 'a b c' })).is_error).toBe(true)
    expect(rs.imagesGenerated).toBe(0)
    stubEnv('MAGNIFIC_API_KEY', 'test-key-not-real')
    rs.imagesGenerated = 4
    const res = await call(rs, { prompt: 'a b c' })
    expect(res.is_error).toBe(true)
    expect(await db.select().from(schema.imageRequests)).toHaveLength(0)
  })
})
