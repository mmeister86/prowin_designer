import { describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ fetchRemote: vi.fn(async () => Buffer.from('img')) }))
vi.mock('../server/assets.ts', () => ({ fetchRemote: state.fetchRemote }))

const { generateWithMagnific, MAGNIFIC_RESULT_MAX_BYTES } = await import('../server/prowin/magnific.ts')

const TASK = '046b6c7f-0b8a-43b9-b35d-6489e6daee91'
const json = (generated: string[], status: string) =>
  new Response(JSON.stringify({ data: { task_id: TASK, status, generated } }), {
    headers: { 'content-type': 'application/json' },
  })

describe('Magnific result download', () => {
  it('lifts the download cap to 25 MB so a billed image is not lost', async () => {
    let n = 0
    await generateWithMagnific('Küche', 'square', {
      fetch: (async () =>
        n++ === 0 ? json([], 'CREATED') : json(['https://cdn.example.invalid/r.png'], 'COMPLETED')) as typeof fetch,
      sleep: async () => {},
      apiKey: 'k',
      timeoutMs: 180_000,
    })
    expect(MAGNIFIC_RESULT_MAX_BYTES).toBe(25 * 1024 * 1024)
    expect(state.fetchRemote).toHaveBeenCalledWith('https://cdn.example.invalid/r.png', 25 * 1024 * 1024)
  })
})
