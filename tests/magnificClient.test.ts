import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateWithMagnific, MagnificError } from '../server/prowin/magnific.ts'

const TASK_ID = '046b6c7f-0b8a-43b9-b35d-6489e6daee91'
const OTHER_ID = '11111111-1111-4111-8111-111111111111'
const KEY = 'synthetic-magnific-key-must-not-leak'
const RESULT_URL = 'https://cdn.example.invalid/secret-result-path.png'
const SERVER_BODY = 'raw-server-body-must-not-leak'
const POST_URL = 'https://api.magnific.com/v1/ai/magnific-one'
const POLL_URL = `${POST_URL}/${TASK_ID}`
const IMAGE = Buffer.from('image-bytes')

interface Call {
  url: string
  init: RequestInit
}

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
}

function task(status: string, generated: string[] = [], id = TASK_ID, httpStatus = 200) {
  return json({ data: { task_id: id, status, generated } }, httpStatus)
}

function harness(handler: (call: Call, index: number) => Response | Promise<Response>) {
  const calls: Call[] = []
  let clock = 1_000
  const deps = {
    fetch: (async (url: string | URL | Request, init?: RequestInit) => {
      const call = { url: String(url), init: init ?? {} }
      calls.push(call)
      return handler(call, calls.length - 1)
    }) as typeof fetch,
    now: () => clock,
    sleep: vi.fn(async (ms: number) => {
      clock += ms
    }),
    download: vi.fn(async () => IMAGE),
    apiKey: KEY,
    timeoutMs: 180_000,
  }
  return { calls, deps }
}

async function fail(promise: Promise<unknown>): Promise<MagnificError> {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(MagnificError)
    return error as MagnificError
  }
  throw new Error('expected rejection')
}

function expectClean(error: MagnificError) {
  for (const secret of [KEY, RESULT_URL, SERVER_BODY, 'secret-result-path']) {
    expect(error.message).not.toContain(secret)
  }
  expect(error.message).toMatch(/\S/)
}

afterEach(() => {
  vi.useRealTimers()
})

describe('generateWithMagnific', () => {
  it('posts once, polls only the created task and downloads the result', async () => {
    const h = harness((call, i) => {
      if (i === 0) return task('CREATED')
      if (i === 1) return task('IN_PROGRESS')
      return task('COMPLETED', [RESULT_URL])
    })
    const bytes = await generateWithMagnific('Küche', 'landscape', h.deps)
    expect(bytes).toBe(IMAGE)
    expect(h.calls.map((c) => c.init.method)).toEqual(['POST', 'GET', 'GET'])
    const post = h.calls[0]!
    expect(post.url).toBe(POST_URL)
    expect(JSON.parse(post.init.body as string)).toEqual({
      prompt: 'Küche',
      mode: 'quality',
      quality: 'medium',
      resolution: '1k',
      aspect_ratio: '3:2',
    })
    expect(post.init.redirect).toBe('error')
    expect(post.init.headers).toMatchObject({ 'x-magnific-api-key': KEY, 'content-type': 'application/json' })
    expect(h.calls[1]!.url).toBe(POLL_URL)
    expect(h.calls[2]!.url).toBe(POLL_URL)
    expect(h.calls[1]!.init.redirect).toBe('error')
    expect(h.deps.download).toHaveBeenCalledWith(RESULT_URL)
    expect(h.deps.sleep).toHaveBeenCalledTimes(2)
    expect(h.deps.sleep).toHaveBeenCalledWith(3000)
  })

  it('maps aspects to documented ratios', async () => {
    const ratios: string[] = []
    for (const aspect of ['square', 'landscape', 'portrait', 'story'] as const) {
      const h = harness((call) => {
        ratios.push(JSON.parse(call.init.body as string).aspect_ratio)
        return task('COMPLETED', [RESULT_URL])
      })
      await generateWithMagnific('x', aspect, h.deps)
    }
    expect(ratios).toEqual(['1:1', '3:2', '2:3', '9:16'])
  })

  it('does not poll when the POST already completed', async () => {
    const h = harness(() => task('COMPLETED', [RESULT_URL]))
    await generateWithMagnific('x', 'square', h.deps)
    expect(h.calls).toHaveLength(1)
  })

  it('fails without a key and without network', async () => {
    const h = harness(() => task('CREATED'))
    const err = await fail(generateWithMagnific('x', 'square', { ...h.deps, apiKey: undefined }))
    expect(err.code).toBe('not-configured')
    expect(err.submitted).toBe(false)
    expect(h.calls).toHaveLength(0)
    const blank = await fail(generateWithMagnific('x', 'square', { ...h.deps, apiKey: '  ' }))
    expect(blank.code).toBe('not-configured')
  })

  it('maps FAILED to failed and marks the job submitted', async () => {
    const h = harness((_c, i) => (i === 0 ? task('CREATED') : task('FAILED')))
    const err = await fail(generateWithMagnific('x', 'square', h.deps))
    expect(err.code).toBe('failed')
    expect(err.submitted).toBe(true)
    expectClean(err)
  })

  it.each([
    [400, 'rejected'],
    [401, 'auth'],
    [500, 'unavailable'],
    [503, 'unavailable'],
  ] as const)('maps HTTP %i on the POST to %s, not submitted', async (status, code) => {
    const h = harness(() => new Response(SERVER_BODY, { status }))
    const err = await fail(generateWithMagnific('x', 'square', h.deps))
    expect(err.code).toBe(code)
    expect(err.submitted).toBe(false)
    expectClean(err)
  })

  it('maps a network error on the POST to unavailable, submitted (a job may exist)', async () => {
    const h = harness(() => {
      throw new TypeError(`fetch failed ${KEY}`)
    })
    const err = await fail(generateWithMagnific('x', 'square', h.deps))
    expect(err.code).toBe('unavailable')
    expect(err.submitted).toBe(true)
    expectClean(err)
  })

  it('maps a poll HTTP error to unavailable and keeps submitted', async () => {
    const h = harness((_c, i) => (i === 0 ? task('CREATED') : new Response(SERVER_BODY, { status: 503 })))
    const err = await fail(generateWithMagnific('x', 'square', h.deps))
    expect(err.code).toBe('unavailable')
    expect(err.submitted).toBe(true)
  })

  it('times out on the overall deadline with a fake clock', async () => {
    const h = harness((_c, i) => (i === 0 ? task('CREATED') : task('IN_PROGRESS')))
    const err = await fail(generateWithMagnific('x', 'square', { ...h.deps, timeoutMs: 12_000 }))
    expect(err.code).toBe('timeout')
    expect(err.submitted).toBe(true)
    expect(h.calls).toHaveLength(4)
    expect(h.deps.sleep.mock.calls).toEqual([[3000], [3000], [3000], [3000]])
    expectClean(err)
  })

  it('aborts a hanging response body after 30 seconds', async () => {
    vi.useFakeTimers()
    const h = harness(
      () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode('{'))
            },
          }),
        ),
    )
    const promise = fail(generateWithMagnific('x', 'square', h.deps))
    await vi.advanceTimersByTimeAsync(30_001)
    const err = await promise
    expect(err.code).toBe('timeout')
    expect(err.submitted).toBe(true)
  })

  it('rejects an oversized response', async () => {
    const h = harness(() => new Response('x'.repeat(70 * 1024)))
    const err = await fail(generateWithMagnific('x', 'square', h.deps))
    expect(err.code).toBe('invalid-response')
    expectClean(err)
  })

  it('rejects invalid JSON', async () => {
    const h = harness(() => new Response(SERVER_BODY))
    const err = await fail(generateWithMagnific('x', 'square', h.deps))
    expect(err.code).toBe('invalid-response')
    expectClean(err)
  })

  it('rejects a non-UUID task id and one containing the key', async () => {
    for (const id of ['not-a-uuid', KEY]) {
      const h = harness(() => task('CREATED', [], id))
      const err = await fail(generateWithMagnific('x', 'square', h.deps))
      expect(err.code).toBe('invalid-response')
      expectClean(err)
    }
  })

  it('rejects a foreign task id on a poll', async () => {
    const h = harness((_c, i) => (i === 0 ? task('CREATED') : task('IN_PROGRESS', [], OTHER_ID)))
    const err = await fail(generateWithMagnific('x', 'square', h.deps))
    expect(err.code).toBe('invalid-response')
    expect(err.submitted).toBe(true)
  })

  it('rejects an unknown status', async () => {
    const h = harness(() => task('WEIRD'))
    expect((await fail(generateWithMagnific('x', 'square', h.deps))).code).toBe('invalid-response')
  })

  it('rejects COMPLETED without a result', async () => {
    const h = harness(() => task('COMPLETED', []))
    const err = await fail(generateWithMagnific('x', 'square', h.deps))
    expect(err.code).toBe('invalid-response')
    expect(err.submitted).toBe(true)
  })

  it('rejects a non-HTTPS result URL without downloading', async () => {
    const insecure = 'http://cdn.example.invalid/secret-result-path.png'
    const h = harness(() => task('COMPLETED', [insecure]))
    const err = await fail(generateWithMagnific('x', 'square', h.deps))
    expect(err.code).toBe('invalid-response')
    expect(h.deps.download).not.toHaveBeenCalled()
    expectClean(err)
  })

  it('maps a failing download to failed without leaking the URL', async () => {
    const h = harness(() => task('COMPLETED', [RESULT_URL]))
    h.deps.download.mockRejectedValueOnce(new Error(`boom ${RESULT_URL}`))
    const err = await fail(generateWithMagnific('x', 'square', h.deps))
    expect(err.code).toBe('failed')
    expect(err.submitted).toBe(true)
    expectClean(err)
  })
})
