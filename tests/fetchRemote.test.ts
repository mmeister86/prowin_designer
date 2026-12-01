import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ body: Buffer.alloc(0) }))
vi.mock('../server/publicUrl.ts', () => ({
  parsePublicHttpUrl: (raw: string) => new URL(raw),
  fetchPinnedPublicUrl: async () => new Response(state.body),
}))
vi.mock('../server/db/index.ts', () => ({ db: {} }))

const { fetchRemote, MAX_ASSET_BYTES } = await import('../server/assets.ts')
const MB = 1024 * 1024

describe('fetchRemote size cap', () => {
  beforeEach(() => {
    state.body = Buffer.alloc(6 * MB, 1)
  })

  it('keeps the 5 MB asset cap by default', async () => {
    expect(MAX_ASSET_BYTES).toBe(5 * MB)
    await expect(fetchRemote('https://example.com/a.png')).rejects.toThrow('Grenze von 5 MB')
  })

  it('accepts a larger body when the caller raises the cap, and still enforces it', async () => {
    expect((await fetchRemote('https://example.com/a.png', 25 * MB)).length).toBe(6 * MB)
    state.body = Buffer.alloc(26 * MB, 1)
    await expect(fetchRemote('https://example.com/a.png', 25 * MB)).rejects.toThrow('Grenze von 25 MB')
  })
})
