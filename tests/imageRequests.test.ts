import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import express from 'express'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { eq } from 'drizzle-orm'
import { fileURLToPath } from 'node:url'
import * as schema from '../server/db/schema.ts'
import * as authSchema from '../server/db/auth-schema.ts'
import { MagnificError } from '../server/prowin/magnific.ts'
import { stubEnv, unstubAllEnvs } from './envStub.ts'
import type { Canvas } from '../shared/types.ts'

const state = vi.hoisted(() => ({
  db: undefined as unknown,
  generate: vi.fn(),
  createAsset: vi.fn(),
  workspaceMembers: [] as string[],
  enabled: true,
}))
vi.mock('../server/db/index.ts', () => ({
  get db() {
    return state.db
  },
}))
vi.mock('../server/imageGen.ts', () => ({
  generateImage: state.generate,
  serverImageGenEnabled: () => state.enabled,
}))
vi.mock('../server/assets.ts', () => ({ createAsset: state.createAsset, extractAssetIds: () => [] }))
vi.mock('../server/workspaces.ts', () => ({
  workspaceMemberIds: () => state.workspaceMembers,
  isWorkspaceMember: () => false,
  hasRole: () => false,
}))

const requests = await import('../server/prowin/imageRequests.ts')
const routes = await import('../server/prowin/imageRequestRoutes.ts')
const { store } = await import('../server/store.ts')
const { env } = await import('../server/env.ts')

let db: ReturnType<typeof drizzle<typeof schema>>
const CANVAS = 'canvas-1'
const sent: unknown[] = []

const frame = (html: string) =>
  ({
    id: 'f1',
    canvasId: CANVAS,
    name: 'F',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    html,
  }) as unknown as Canvas['frames'][number]

beforeAll(async () => {
  const client = new PGlite()
  db = drizzle(client, { schema })
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../server/db/migrations', import.meta.url)) })
  state.db = db
  const now = new Date()
  await db.insert(authSchema.user).values([
    { id: 'u-owner', name: 'Olga Ownerin', email: 'o@x.de', createdAt: now, updatedAt: now },
    { id: 'u-member', name: 'Mario Mitglied', email: 'm@x.de', createdAt: now, updatedAt: now },
    { id: 'u-ws', name: 'Walter Werkstatt', email: 'w@x.de', createdAt: now, updatedAt: now },
  ])
}, 60_000)

beforeEach(async () => {
  await db.delete(schema.imageRequests)
  await db.delete(schema.imageRequestConfirmations)
  state.generate.mockReset()
  state.createAsset.mockReset()
  state.createAsset.mockResolvedValue({ id: 'asset1', mime: 'image/webp', ext: 'webp', size: 3 })
  state.generate.mockResolvedValue({ buf: Buffer.from('x'), mime: 'image/webp', width: 1, height: 1 })
  state.workspaceMembers = []
  state.enabled = true
  sent.length = 0
  requests.wireImageRequests((_canvasId, msg) => void sent.push(msg))
  requests._internal.reset()
  store.canvases.clear()
  store.init([
    {
      id: CANVAS,
      name: 'C',
      ownerId: 'u-owner',
      memberIds: ['u-member'],
      frames: [frame('<p data-od-role="contact">Beratung Petra Pfeffer</p>')],
    } as unknown as Canvas,
  ])
})
afterEach(() => {
  unstubAllEnvs()
  vi.restoreAllMocks()
})

const create = (over: Partial<Parameters<typeof requests.createImageRequest>[0]> = {}) =>
  requests.createImageRequest({
    canvasId: CANVAS,
    ownerId: 'u-owner',
    requestedBy: 'Claude',
    prompt: 'Eine Wiese mit Blumen',
    aspect: 'square',
    ...over,
  })
const user = { id: 'u-owner', name: 'Olga Ownerin' }
const row = async (id: string) =>
  (await db.select().from(schema.imageRequests).where(eq(schema.imageRequests.id, id)))[0]!

describe('createImageRequest', () => {
  it('stores a pending request with the filtered, built prompt and announces it', async () => {
    const r = await create({ prompt: 'Wiese, Kontakt Petra Pfeffer, mail a@b.de, Olga Ownerin lacht' })
    expect(r.status).toBe('pending')
    expect(r.prompt).not.toMatch(/Pfeffer|a@b\.de|Olga|Ownerin/)
    expect(r.prompt).toContain('Wiese')
    expect(r.prompt.endsWith('no text, no letters, no logos, no watermarks')).toBe(true)
    expect(sent).toEqual([{ type: 'image_request', request: expect.objectContaining({ id: r.id, status: 'pending' }) }])
    expect(JSON.stringify(sent)).not.toContain('u-owner')
    expect((await row(r.id)).ownerId).toBe('u-owner')
  })

  it('includes workspace members and the requesting person in the filter', async () => {
    state.workspaceMembers = ['u-ws']
    store.getCanvas(CANVAS)!.workspaceId = 'ws-1'
    const r = await create({ prompt: 'Wiese mit Walter Werkstatt und Rita Requester', requesterName: 'Rita Requester' })
    expect(r.prompt).not.toMatch(/Walter|Werkstatt|Rita|Requester/)
  })

  it('surfaces filter errors as 422 with the German message', async () => {
    await expect(create({ prompt: 'a@b.de' })).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining('kein Motiv'),
    })
    expect(await db.select().from(schema.imageRequests)).toHaveLength(0)
  })

  it('allows at most 20 open requests per canvas', async () => {
    for (let i = 0; i < 20; i++) await create()
    await expect(create()).rejects.toMatchObject({ status: 429 })
  })
})

describe('confirmImageRequest', () => {
  it('rolls back to the previous status when the confirmation insert fails', async () => {
    const r = await create()
    const real = db.transaction.bind(db) as (cb: (tx: unknown) => Promise<unknown>) => Promise<unknown>
    vi.spyOn(db, 'transaction').mockImplementationOnce(((cb: (tx: unknown) => Promise<unknown>) =>
      real((tx) =>
        cb(
          new Proxy(tx as object, {
            get: (t, p, rcv) =>
              p === 'insert'
                ? () => {
                    throw new Error('boom')
                  }
                : Reflect.get(t, p, rcv),
          }),
        ),
      )) as never)
    await expect(requests.confirmImageRequest(CANVAS, r.id, user)).rejects.toMatchObject({ status: 503 })
    await requests._internal.settled()
    expect((await row(r.id)).status).toBe('pending')
    expect(await db.select().from(schema.imageRequestConfirmations)).toHaveLength(0)
    expect(state.generate).not.toHaveBeenCalled()
    /* still confirmable afterwards */
    await requests.confirmImageRequest(CANVAS, r.id, user)
    await requests._internal.settled()
    expect((await row(r.id)).status).toBe('completed')
  })

  it('rejects with 409 when the server has no image key: no status change, no quota, no confirmation', async () => {
    state.enabled = false
    const r = await create()
    await expect(requests.confirmImageRequest(CANVAS, r.id, user)).rejects.toMatchObject({
      status: 409,
      message: 'Die Bildgenerierung ist auf diesem Server nicht eingerichtet. Bitte die Administration informieren.',
    })
    expect((await row(r.id)).status).toBe('pending')
    expect(await db.select().from(schema.imageRequestConfirmations)).toHaveLength(0)
    expect(state.generate).not.toHaveBeenCalled()
  })

  it('starts exactly one run for parallel confirms', async () => {
    const r = await create()
    const results = await Promise.allSettled([
      requests.confirmImageRequest(CANVAS, r.id, user),
      requests.confirmImageRequest(CANVAS, r.id, user),
      requests.confirmImageRequest(CANVAS, r.id, user),
    ])
    await requests._internal.settled()
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    expect(state.generate).toHaveBeenCalledTimes(1)
    expect((await row(r.id)).status).toBe('completed')
  })

  it('completes with the asset, tells the room at every status change and serves it via /ir/', async () => {
    const r = await create()
    sent.length = 0
    const started = await requests.confirmImageRequest(CANVAS, r.id, user)
    expect(started.status).toBe('running')
    await requests._internal.settled()
    const done = await row(r.id)
    expect(done).toMatchObject({ status: 'completed', assetId: 'asset1', assetExt: 'webp', confirmedBy: 'u-owner' })
    expect(sent.map((m) => (m as { request: { status: string } }).request.status)).toEqual(['running', 'completed'])
    expect(state.generate.mock.calls[0]![1]).toMatchObject({ prompt: r.prompt, aspect: 'square' })
    expect(state.createAsset).toHaveBeenCalledWith(expect.any(Buffer), expect.objectContaining({ canvasId: CANVAS }))
  })

  it('filters again at send time with the live canvas context', async () => {
    const r = await create()
    store.getCanvas(CANVAS)!.frames.push(frame('<p data-od-role="contact">Wiese</p>'))
    await requests.confirmImageRequest(CANVAS, r.id, user)
    await requests._internal.settled()
    const ctx = state.generate.mock.calls[0]![1].piiContext
    expect(ctx.texts).toContain('Wiese')
    expect(ctx.names).toEqual(expect.arrayContaining(['Olga Ownerin', 'Mario Mitglied']))
  })

  it('fails with a fixed German text per Magnific error, never provider text', async () => {
    const r = await create()
    state.generate.mockRejectedValue(new MagnificError('timeout', true))
    await requests.confirmImageRequest(CANVAS, r.id, user)
    await requests._internal.settled()
    const failed = await row(r.id)
    expect(failed.status).toBe('failed')
    expect(failed.error).toContain('zu lange gedauert')
    expect(failed.error).toContain('Kosten')
    expect(failed.assetId).toBeNull()
  })

  it('does not leak unknown error text', async () => {
    const r = await create()
    state.generate.mockRejectedValue(new Error('secret sk-123 stack'))
    await requests.confirmImageRequest(CANVAS, r.id, user)
    await requests._internal.settled()
    expect((await row(r.id)).error).not.toContain('sk-123')
  })

  it('lets a failed request be confirmed again as a new counted run', async () => {
    const r = await create()
    state.generate.mockRejectedValueOnce(new MagnificError('failed'))
    await requests.confirmImageRequest(CANVAS, r.id, user)
    await requests._internal.settled()
    await requests.confirmImageRequest(CANVAS, r.id, user)
    await requests._internal.settled()
    expect(state.generate).toHaveBeenCalledTimes(2)
    expect((await row(r.id)).status).toBe('completed')
  })

  it('rejects completed, cancelled and foreign-canvas requests with 409/404', async () => {
    const r = await create()
    await requests.cancelImageRequest(CANVAS, r.id)
    await expect(requests.confirmImageRequest(CANVAS, r.id, user)).rejects.toMatchObject({ status: 409 })
    await expect(requests.confirmImageRequest('other', r.id, user)).rejects.toMatchObject({ status: 404 })
    expect(state.generate).not.toHaveBeenCalled()
  })

  it('enforces the instance-wide daily limit and treats 0 as blocked', async () => {
    stubEnv('IMAGE_GENERATIONS_PER_DAY', '2')
    stubEnv('IMAGE_GENERATIONS_PER_USER_PER_DAY', '100')
    stubEnv('MCP_GENERATIONS_PER_MIN', '100')
    for (let i = 0; i < 2; i++) await requests.confirmImageRequest(CANVAS, (await create()).id, user)
    await requests._internal.settled()
    await expect(requests.confirmImageRequest(CANVAS, (await create()).id, user)).rejects.toMatchObject({ status: 429 })
    stubEnv('IMAGE_GENERATIONS_PER_DAY', '0')
    await expect(requests.confirmImageRequest(CANVAS, (await create()).id, user)).rejects.toMatchObject({ status: 429 })
    expect(state.generate).toHaveBeenCalledTimes(2)
  })

  it('counts a re-confirm of a failed request again, for every person who confirmed', async () => {
    stubEnv('IMAGE_GENERATIONS_PER_DAY', '3')
    stubEnv('IMAGE_GENERATIONS_PER_USER_PER_DAY', '100')
    stubEnv('MCP_GENERATIONS_PER_MIN', '100')
    const a = { id: 'u-owner', name: 'Olga Ownerin' }
    const b = { id: 'u-member', name: 'Mario Mitglied' }
    const r = await create()
    state.generate.mockRejectedValue(new MagnificError('timeout', true))
    await requests.confirmImageRequest(CANVAS, r.id, a)
    await requests._internal.settled()
    await requests.confirmImageRequest(CANVAS, r.id, b)
    await requests._internal.settled()
    const rows = await db.select().from(schema.imageRequestConfirmations)
    expect(rows.map((x) => x.userId).sort()).toEqual(['u-member', 'u-owner'])
    expect((await row(r.id)).confirmedBy).toBe('u-member')
    await requests.confirmImageRequest(CANVAS, r.id, b)
    await requests._internal.settled()
    await expect(requests.confirmImageRequest(CANVAS, r.id, a)).rejects.toMatchObject({ status: 429 })
    expect(state.generate).toHaveBeenCalledTimes(3)
  })

  it('keeps the first person count after another person re-confirms (per-person limit)', async () => {
    stubEnv('IMAGE_GENERATIONS_PER_USER_PER_DAY', '1')
    stubEnv('MCP_GENERATIONS_PER_MIN', '100')
    const a = { id: 'u-owner', name: 'Olga Ownerin' }
    const b = { id: 'u-member', name: 'Mario Mitglied' }
    const r = await create()
    state.generate.mockRejectedValueOnce(new MagnificError('failed', true))
    await requests.confirmImageRequest(CANVAS, r.id, a)
    await requests._internal.settled()
    await requests.confirmImageRequest(CANVAS, r.id, b)
    await requests._internal.settled()
    await expect(requests.confirmImageRequest(CANVAS, (await create()).id, a)).rejects.toMatchObject({ status: 429 })
  })

  it('fails with the German filter message and no send when the live context leaves no motif', async () => {
    const r = await create()
    store.getCanvas(CANVAS)!.frames.push(frame('<p data-od-role="contact">Wiese Blumen</p>'))
    await db
      .update(schema.imageRequests)
      .set({ prompt: 'Wiese Blumen. no text, no letters, no logos, no watermarks' })
      .where(eq(schema.imageRequests.id, r.id))
    await requests.confirmImageRequest(CANVAS, r.id, user)
    await requests._internal.settled()
    const failed = await row(r.id)
    expect(failed.status).toBe('failed')
    expect(failed.error).toContain('kein Motiv')
    expect(state.generate).not.toHaveBeenCalled()
  })

  it('lets only one of a racing confirm and cancel win', async () => {
    const r = await create()
    const results = await Promise.allSettled([
      requests.confirmImageRequest(CANVAS, r.id, user),
      requests.cancelImageRequest(CANVAS, r.id),
    ])
    await requests._internal.settled()
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    const status = (await row(r.id)).status
    expect(status === 'completed' || status === 'cancelled').toBe(true)
    expect(state.generate).toHaveBeenCalledTimes(status === 'completed' ? 1 : 0)
  })

  it('enforces the per-person daily limit but not for other people; old confirmations roll off', async () => {
    stubEnv('IMAGE_GENERATIONS_PER_USER_PER_DAY', '1')
    stubEnv('MCP_GENERATIONS_PER_MIN', '100')
    const first = await create()
    await requests.confirmImageRequest(CANVAS, first.id, user)
    await requests._internal.settled()
    await expect(requests.confirmImageRequest(CANVAS, (await create()).id, user)).rejects.toMatchObject({ status: 429 })
    await requests.confirmImageRequest(CANVAS, (await create()).id, { id: 'u-member', name: 'Mario Mitglied' })
    await requests._internal.settled()
    await db
      .update(schema.imageRequestConfirmations)
      .set({ confirmedAt: Date.now() - 25 * 3600_000 })
      .where(eq(schema.imageRequestConfirmations.userId, 'u-owner'))
    await requests.confirmImageRequest(CANVAS, (await create()).id, user)
    await requests._internal.settled()
    expect(state.generate).toHaveBeenCalledTimes(3)
  })

  it('enforces MCP_GENERATIONS_PER_MIN per person', async () => {
    stubEnv('MCP_GENERATIONS_PER_MIN', '1')
    await requests.confirmImageRequest(CANVAS, (await create()).id, user)
    await requests._internal.settled()
    await expect(requests.confirmImageRequest(CANVAS, (await create()).id, user)).rejects.toMatchObject({ status: 429 })
    expect(state.generate).toHaveBeenCalledTimes(1)
  })
})

describe('confirmImageRequestForRequester (E-13: the task is the confirmation)', () => {
  it('confirms in the name of a requester with durable access', async () => {
    const r = await create()
    const started = await requests.confirmImageRequestForRequester(CANVAS, r.id, 'u-member')
    expect(started.status).toBe('running')
    await requests._internal.settled()
    expect(await row(r.id)).toMatchObject({ status: 'completed', confirmedBy: 'u-member' })
    expect(await db.select().from(schema.imageRequestConfirmations)).toMatchObject([{ userId: 'u-member' }])
    expect(state.generate).toHaveBeenCalledTimes(1)
  })

  it('refuses a requester without durable access and leaves the request pending', async () => {
    const r = await create()
    await expect(requests.confirmImageRequestForRequester(CANVAS, r.id, 'u-stranger')).rejects.toMatchObject({
      status: 403,
    })
    expect((await row(r.id)).status).toBe('pending')
    expect(state.generate).not.toHaveBeenCalled()
  })

  it('applies the same daily limits as a click', async () => {
    stubEnv('IMAGE_GENERATIONS_PER_USER_PER_DAY', '0')
    const r = await create()
    await expect(requests.confirmImageRequestForRequester(CANVAS, r.id, 'u-owner')).rejects.toMatchObject({
      status: 429,
    })
    expect((await row(r.id)).status).toBe('pending')
  })
})

describe('waitForImageRequestsIn', () => {
  it('waits for the running images a frame embeds', async () => {
    let finish: (v: unknown) => void = () => {}
    state.generate.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
    const r = await create()
    await requests.confirmImageRequestForRequester(CANVAS, r.id, 'u-owner')
    const html = `<img src="http://x/ir/${r.id}">`
    let done = false
    const waiting = requests.waitForImageRequestsIn(html, 5_000).then(() => (done = true))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(done).toBe(false)
    finish({ buf: Buffer.from('x'), mime: 'image/webp', width: 1, height: 1 })
    await waiting
    expect((await row(r.id)).status).toBe('completed')
  })

  it('gives up after the timeout and ignores frames without running images', async () => {
    state.generate.mockReturnValueOnce(new Promise(() => {}))
    const r = await create()
    await requests.confirmImageRequestForRequester(CANVAS, r.id, 'u-owner')
    const started = Date.now()
    await requests.waitForImageRequestsIn(`<img src="/ir/${r.id}">`, 50)
    expect(Date.now() - started).toBeLessThan(2_000)
    await requests.waitForImageRequestsIn('<p>no images</p>', 50)
    requests._internal.forget(r.id)
  })
})

describe('cancelImageRequest and recovery', () => {
  it('cancels pending and failed, not running or completed', async () => {
    const r = await create()
    expect((await requests.cancelImageRequest(CANVAS, r.id)).status).toBe('cancelled')
    await expect(requests.cancelImageRequest(CANVAS, r.id)).rejects.toMatchObject({ status: 409 })
    const q = await create()
    await db.update(schema.imageRequests).set({ status: 'running' }).where(eq(schema.imageRequests.id, q.id))
    await expect(requests.cancelImageRequest(CANVAS, q.id)).rejects.toMatchObject({ status: 409 })
  })

  it('turns running requests into failed at boot and never resends', async () => {
    const r = await create()
    await db.update(schema.imageRequests).set({ status: 'running' }).where(eq(schema.imageRequests.id, r.id))
    expect(await requests.recoverInterruptedImageRequests()).toBe(1)
    const after = await row(r.id)
    expect(after.status).toBe('failed')
    expect(after.error).toBe('Durch Neustart unterbrochen — nicht erneut gesendet.')
    expect(state.generate).not.toHaveBeenCalled()
  })
})

describe('HTTP routes', () => {
  let server: http.Server
  let base: string
  beforeAll(async () => {
    const app = express()
    app.use((req, _res, next) => {
      const who = (req.get('x-test-user') ?? 'u-owner') as string
      req.user = { id: who, name: who, email: `${who}@x.de` }
      next()
    })
    app.use(
      routes.createImageRequestRouter({
        requireCanvas: (_req, res, id) => {
          const c = store.getCanvas(id)
          if (!c) res.status(404).json({ error: 'Nicht gefunden' })
          return c ?? null
        },
      }),
    )
    server = http.createServer(app)
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  })
  afterAll(() => new Promise((r) => server.close(r)))

  const browser = { Cookie: 'session=1', Origin: env.BETTER_AUTH_URL }
  const post = (path: string, headers: Record<string, string>) => fetch(base + path, { method: 'POST', headers })

  it('lists the newest requests as DTOs', async () => {
    await create()
    const body = (await (await fetch(`${base}/api/canvases/${CANVAS}/image-requests`)).json()) as Record<
      string,
      unknown
    >[]
    expect(body).toHaveLength(1)
    expect(body[0]).not.toHaveProperty('ownerId')
    expect(body[0]).not.toHaveProperty('confirmedBy')
  })

  it('confirms with a browser session (202) and runs once', async () => {
    const r = await create()
    const res = await post(`/api/canvases/${CANVAS}/image-requests/${r.id}/confirm`, browser)
    expect(res.status).toBe(202)
    expect((await res.json()).status).toBe('running')
    await requests._internal.settled()
    expect(state.generate).toHaveBeenCalledTimes(1)
  })

  it('lets a member confirm (202) but not a link-edit visitor (403, no run)', async () => {
    store.getCanvas(CANVAS)!.linkAccess = 'edit'
    const r = await create()
    const visitor = await post(`/api/canvases/${CANVAS}/image-requests/${r.id}/confirm`, {
      ...browser,
      'x-test-user': 'u-visitor',
    })
    expect(visitor.status).toBe(403)
    expect((await visitor.json()).error).toBe(
      'Nur Mitglieder dieser Arbeitsfläche können kostenpflichtige Bilder freigeben.',
    )
    expect(state.generate).not.toHaveBeenCalled()
    expect((await row(r.id)).status).toBe('pending')
    const member = await post(`/api/canvases/${CANVAS}/image-requests/${r.id}/confirm`, {
      ...browser,
      'x-test-user': 'u-member',
    })
    expect(member.status).toBe(202)
    await requests._internal.settled()
    expect(state.generate).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['bearer token', { ...browser, Authorization: 'Bearer abc' }],
    ['no cookie', { Origin: env.BETTER_AUTH_URL }],
    ['missing Origin', { Cookie: 'session=1' }],
    ['foreign Origin', { Cookie: 'session=1', Origin: 'https://evil.example' }],
  ])('rejects confirm and cancel with 403 and no run: %s', async (_name, headers) => {
    const r = await create()
    for (const action of ['confirm', 'cancel']) {
      const res = await post(`/api/canvases/${CANVAS}/image-requests/${r.id}/${action}`, headers)
      expect(res.status).toBe(403)
    }
    expect(state.generate).not.toHaveBeenCalled()
    expect((await row(r.id)).status).toBe('pending')
  })

  it('accepts the dev setup: Origin equal to the Host the proxy forwards, but not a third origin', async () => {
    const r = await create()
    const host = new URL(base).host
    const path = `/api/canvases/${CANVAS}/image-requests/${r.id}/confirm`
    expect((await post(path, { Cookie: 'session=1', Origin: 'http://elsewhere.example:4300' })).status).toBe(403)
    expect((await post(path, { Cookie: 'session=1', Origin: `http://${host}` })).status).toBe(202)
    await requests._internal.settled()
  })

  it('maps limit and state errors to 429/409, not 500', async () => {
    stubEnv('IMAGE_GENERATIONS_PER_DAY', '0')
    const r = await create()
    expect((await post(`/api/canvases/${CANVAS}/image-requests/${r.id}/confirm`, browser)).status).toBe(429)
    expect((await post(`/api/canvases/${CANVAS}/image-requests/${r.id}/cancel`, browser)).status).toBe(200)
    expect((await post(`/api/canvases/${CANVAS}/image-requests/${r.id}/cancel`, browser)).status).toBe(409)
  })

  it('serves /ir/:rid: placeholder SVG until completed, then a no-store redirect, 404 otherwise', async () => {
    const r = await create()
    const wait = await fetch(`${base}/ir/${r.id}`)
    expect(wait.status).toBe(200)
    expect(wait.headers.get('content-type')).toContain('image/svg+xml')
    expect(wait.headers.get('cache-control')).toBe('no-store')
    expect(await wait.text()).toContain('Bild wartet auf Freigabe')
    await requests.confirmImageRequest(CANVAS, r.id, user)
    await requests._internal.settled()
    const done = await fetch(`${base}/ir/${r.id}`, { redirect: 'manual' })
    expect(done.status).toBe(302)
    expect(done.headers.get('location')).toBe('/a/asset1.webp')
    expect(done.headers.get('cache-control')).toBe('no-store')
    expect((await fetch(`${base}/ir/${crypto.randomUUID()}`)).status).toBe(404)
    expect((await fetch(`${base}/ir/not-a-uuid`)).status).toBe(404)
  })
})
