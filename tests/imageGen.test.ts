import { afterEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import sharp from 'sharp'
import { stubEnv, unstubAllEnvs } from './envStub.ts'

/**
 * generate_image runs on Magnific One with the operator's server key. The
 * Magnific client is stubbed at its HTTP boundary (`fetch`); nothing here
 * reaches the real service.
 */

vi.mock('../server/imagePrefs.ts', () => ({
  getImagePref: vi.fn(() => Promise.resolve(undefined)),
}))
const putObject = vi.fn((_key: string, _body: Buffer, _mime: string) => Promise.resolve())
vi.mock('../server/storage.ts', () => ({
  putObject: (key: string, body: Buffer, mime: string) => putObject(key, body, mime),
  getObject: vi.fn(),
  deleteObject: vi.fn(),
  storageMode: 'disk',
}))
/* the result download goes through the SSRF-guarded fetchRemote; hand the client the bytes instead */
vi.mock('../server/prowin/magnific.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../server/prowin/magnific.ts')>()
  return {
    ...actual,
    generateWithMagnific: (prompt: string, aspect: 'square' | 'landscape' | 'portrait') =>
      actual.generateWithMagnific(prompt, aspect, { download: () => tinyPng(), sleep: () => Promise.resolve() }),
  }
})
const insertValues = vi.fn((_row: unknown) => Promise.resolve())
vi.mock('../server/db/index.ts', () => ({
  db: { insert: () => ({ values: (row: unknown) => insertValues(row) }) },
}))

import { getImagePref } from '../server/imagePrefs.ts'
import { _internal, generateImage, imageModelAvailability, serverImageGenEnabled } from '../server/imageGen.ts'
import { createAsset } from '../server/assets.ts'
import { MagnificError } from '../server/prowin/magnific.ts'
import { BRAND_IMAGERY, IMAGE_PROMPT_SUFFIX } from '../server/prowin/imagePrompt.ts'
import { IMAGE_MODELS } from '../shared/modelMenu.ts'

const mockedGetImagePref = vi.mocked(getImagePref)

const TASK_ID = '046b6c7f-0b8a-43b9-b35d-6489e6daee91'

async function tinyPng(): Promise<Buffer> {
  return sharp({ create: { width: 8, height: 6, channels: 4, background: '#e5533c' } })
    .png()
    .toBuffer()
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

/** Magnific stub: POST answers a task, GET answers it completed, the download is the png. */
async function stubMagnific(): Promise<MockInstance<typeof fetch>> {
  const png = await tinyPng()
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const method = init?.method ?? 'GET'
    if (method === 'POST')
      return Promise.resolve(json({ data: { task_id: TASK_ID, status: 'CREATED', generated: [] } }))
    if (String(input).startsWith('https://cdn.test/')) return Promise.resolve(new Response(new Uint8Array(png)))
    return Promise.resolve(
      json({ data: { task_id: TASK_ID, status: 'COMPLETED', generated: ['https://cdn.test/out.png'] } }),
    )
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  putObject.mockClear()
  insertValues.mockClear()
  mockedGetImagePref.mockReset()
  mockedGetImagePref.mockResolvedValue(undefined)
  unstubAllEnvs()
})

describe('the image-model registry', () => {
  it('holds Magnific One as the only entry', () => {
    expect(IMAGE_MODELS.map((m) => m.id)).toEqual(['magnific-one'])
    expect(IMAGE_MODELS[0]!.provider).toBe('magnific')
  })

  it('reads a retired stored preference as no preference', async () => {
    mockedGetImagePref.mockResolvedValue('gpt-image-2')
    expect((await _internal.chosenImageModel('u1')).id).toBe('magnific-one')
  })

  it('reports availability from the server key', async () => {
    stubEnv('MAGNIFIC_API_KEY', undefined)
    expect(serverImageGenEnabled()).toBe(false)
    expect(await imageModelAvailability('u1')).toEqual([{ id: 'magnific-one', available: false, selected: true }])
    stubEnv('MAGNIFIC_API_KEY', 'mk-test')
    expect(serverImageGenEnabled()).toBe(true)
    expect((await imageModelAvailability('u1'))[0]!.available).toBe(true)
  })
})

describe('generateImage', () => {
  it('returns a webp with the size of the generated image and a jpeg preview', async () => {
    stubEnv('MAGNIFIC_API_KEY', 'mk-test')
    const fetcher = await stubMagnific()
    const image = await generateImage('u1', { prompt: 'a red circle', aspect: 'landscape' })
    expect(image).toMatchObject({ billedTo: 'server', mime: 'image/webp', width: 8, height: 6 })
    expect(image.buf.subarray(8, 12).toString()).toBe('WEBP')
    expect(image.preview.mime).toBe('image/jpeg')
    const post = fetcher.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(String(post[0])).toContain('magnific')
    const sent = (JSON.parse(String(post[1]!.body)) as { prompt: string }).prompt
    expect(sent).toContain('a red circle')
    expect(sent).toContain(BRAND_IMAGERY)
    expect(sent.endsWith(IMAGE_PROMPT_SUFFIX)).toBe(true)
  })

  it('never lets a phone number or e-mail reach the transport', async () => {
    stubEnv('MAGNIFIC_API_KEY', 'mk-test')
    const fetcher = await stubMagnific()
    await generateImage('u1', { prompt: 'Küche, Tel +49 170 1234567, a@b.de' })
    const post = fetcher.mock.calls.find(([, init]) => init?.method === 'POST')!
    const body = String(post[1]!.body)
    expect(body).toContain('Küche')
    expect(body).not.toMatch(/1234567|a@b\.de/)
  })

  it('rejects a prompt with no motif left before spending anything', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(generateImage('u1', { prompt: '+49 170 1234567' })).rejects.toThrow(/kein Motiv/)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('reports an unconfigured server without calling out', async () => {
    stubEnv('MAGNIFIC_API_KEY', undefined)
    const fetcher = vi.spyOn(globalThis, 'fetch')
    const err = await generateImage('u1', { prompt: 'x' }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(MagnificError)
    expect((err as MagnificError).code).toBe('not-configured')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('names the server key when Magnific rejects it', async () => {
    stubEnv('MAGNIFIC_API_KEY', 'mk-bad')
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ message: 'nope' }, 401))
    const err = await generateImage('u1', { prompt: 'x' }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(MagnificError)
    expect((err as MagnificError).code).toBe('auth')
    expect((err as Error).message).toBe('Der Bilddienst hat den Server-Schlüssel MAGNIFIC_API_KEY abgelehnt.')
  })

  it('propagates a provider failure with its fixed German message and submitted flag', async () => {
    stubEnv('MAGNIFIC_API_KEY', 'mk-test')
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({}, 503))
    const err = (await generateImage('u1', { prompt: 'x' }).catch((e: unknown) => e)) as MagnificError
    expect(err).toBeInstanceOf(MagnificError)
    expect(err.code).toBe('unavailable')
    expect(err.message).toMatch(/nicht erreichbar/)
  })

  it('times out when the task never completes', async () => {
    stubEnv('MAGNIFIC_API_KEY', 'mk-test')
    stubEnv('MAGNIFIC_TIMEOUT_MS', '1')
    vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
      if (init?.method === 'POST')
        return Promise.resolve(json({ data: { task_id: TASK_ID, status: 'CREATED', generated: [] } }))
      return Promise.resolve(json({ data: { task_id: TASK_ID, status: 'IN_PROGRESS', generated: [] } }))
    })
    const err = (await generateImage('u1', { prompt: 'x' }).catch((e: unknown) => e)) as MagnificError
    expect(err).toBeInstanceOf(MagnificError)
    expect(err.code).toBe('timeout')
    expect(err.submitted).toBe(true)
  })

  it('rejects an empty prompt before spending anything', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(generateImage('u1', { prompt: '   ' })).rejects.toThrow(/non-empty/)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('asset persistence', () => {
  it('stores the generated webp through createAsset and storage', async () => {
    stubEnv('MAGNIFIC_API_KEY', 'mk-test')
    await stubMagnific()
    const image = await generateImage('u1', { prompt: 'a red circle' })
    const asset = await createAsset(image.buf, { canvasId: 'c1', uploadedBy: 'u1' })
    expect(asset).toMatchObject({ mime: 'image/webp', ext: 'webp', size: image.buf.length })
    expect(putObject).toHaveBeenCalledWith(`${asset.id}.webp`, image.buf, 'image/webp')
    expect(insertValues).toHaveBeenCalledWith(expect.objectContaining({ id: asset.id, mime: 'image/webp' }))
  })
})
