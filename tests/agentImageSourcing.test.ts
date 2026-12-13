import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import type { Canvas } from '../shared/types.ts'

/* The frame CSP only loads images from this instance. Agents must therefore copy any
   external image (stock photo, logo, icon) into an asset before embedding it, and proWIN
   backgrounds and scenes come from generate_image (DESIGN-prowin.md § 7), not stock. */

const assetMocks = vi.hoisted(() => ({ fetchRemote: vi.fn(), createAsset: vi.fn() }))
vi.mock('../server/assets.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../server/assets.ts')>()),
  fetchRemote: assetMocks.fetchRemote,
  createAsset: assetMocks.createAsset,
}))

const resident = await import('../server/resident.ts')
const { buildMcpServer } = await import('../server/mcp.ts')
const { store } = await import('../server/store.ts')
const actions = await import('../server/actions.ts')
const { env } = await import('../server/env.ts')
const { createRedactionSession } = await import('../server/prowin/redact.ts')
const { FRAME_IMAGE_RULE, MAX_UPLOADS_PER_RUN } = await import('../server/prowin/agentImages.ts')
const { PROWIN_DESIGN_QUALITY, PROWIN_LAYOUT_CRAFT } = await import('../server/prowin/layoutCraft.ts')

const CANVAS = 'img-sourcing-canvas'
const LOGO = 'https://prowin.net/files/prowin-data/img/logos/prowin/logo-prowin-international.svg'

beforeEach(() => {
  assetMocks.fetchRemote.mockReset()
  assetMocks.createAsset.mockReset()
  store.canvases.clear()
  store.init([{ id: CANVAS, name: 'C', ownerId: 'payer-id', frames: [] } as unknown as Canvas])
})
afterEach(() => vi.restoreAllMocks())

const runState = (): import('../server/resident.ts').RunState => ({
  mutatedFrames: new Set(),
  verifiedFrames: new Set(),
  rewriteDrafts: new Map(),
  redaction: createRedactionSession(),
  vision: true,
  payerId: 'payer-id',
  imagesGenerated: 0,
})
const upload = (rs: import('../server/resident.ts').RunState, input: Record<string, unknown>) =>
  resident.execTool(
    { type: 'tool_use', id: 'u1', name: 'upload_asset', input },
    CANVAS,
    actions.resolveActor({ name: 'Doop', kind: 'agent' }),
    rs,
  )

describe('Resident upload_asset', () => {
  it('copies an external image into an instance asset and returns its /a/ URL', async () => {
    const bytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')
    assetMocks.fetchRemote.mockResolvedValue(bytes)
    assetMocks.createAsset.mockResolvedValue({ id: 'abc123', ext: 'svg', mime: 'image/svg+xml', size: bytes.length })
    const res = await upload(runState(), { source_url: LOGO })
    expect(res.is_error).toBeFalsy()
    const body = JSON.parse(String(res.content))
    expect(body.url).toBe(`${env.BETTER_AUTH_URL}/a/abc123.svg`)
    expect(assetMocks.fetchRemote).toHaveBeenCalledWith(LOGO)
    expect(assetMocks.createAsset).toHaveBeenCalledWith(bytes, {
      canvasId: CANVAS,
      ownerId: 'payer-id',
      uploadedBy: 'Doop',
    })
  })

  it('reports a failed download as a tool error and stores nothing', async () => {
    assetMocks.fetchRemote.mockRejectedValue(new Error('HTTP 404'))
    const res = await upload(runState(), { source_url: LOGO })
    expect(res.is_error).toBe(true)
    expect(String(res.content)).toMatch(/HTTP 404/)
    expect(assetMocks.createAsset).not.toHaveBeenCalled()
  })

  it('rejects a missing source_url without fetching', async () => {
    const res = await upload(runState(), {})
    expect(res.is_error).toBe(true)
    expect(assetMocks.fetchRemote).not.toHaveBeenCalled()
  })

  it(`caps uploads at ${MAX_UPLOADS_PER_RUN} per run`, async () => {
    assetMocks.fetchRemote.mockResolvedValue(Buffer.from('x'))
    assetMocks.createAsset.mockResolvedValue({ id: 'a', ext: 'png', mime: 'image/png', size: 1 })
    const rs = runState()
    for (let i = 0; i < MAX_UPLOADS_PER_RUN; i++) expect((await upload(rs, { source_url: LOGO })).is_error).toBeFalsy()
    const res = await upload(rs, { source_url: LOGO })
    expect(res.is_error).toBe(true)
    expect(assetMocks.fetchRemote).toHaveBeenCalledTimes(MAX_UPLOADS_PER_RUN)
  })
})

describe('Resident image guidance', () => {
  const tool = (name: string) => resident.RESIDENT_TOOLS.find((t) => t.name === name)

  it('offers upload_asset and tells the agent never to hotlink external images', () => {
    expect(tool('upload_asset')).toBeDefined()
    expect(resident.RESIDENT_SYSTEM).toContain(FRAME_IMAGE_RULE)
    expect(resident.RESIDENT_SYSTEM).not.toMatch(/hotlink the SVG URL/i)
    for (const name of ['search_images', 'search_icons', 'search_logos']) {
      expect(tool(name)?.description).toMatch(/upload_asset/)
      expect(tool(name)?.description).not.toMatch(/hotlinkable|directly in frame HTML/i)
    }
  })

  it('sends backgrounds and scenes to generate_image instead of stock', () => {
    expect(tool('generate_image')?.description).not.toMatch(/prefer search_images/i)
    expect(tool('generate_image')?.description).toMatch(/background/i)
    expect(resident.RESIDENT_SYSTEM).toMatch(/backgrounds? and scenes?[^.]*generate_image/i)
  })

  it('generates right away and asks for one scene per draft (E-13)', () => {
    const desc = tool('generate_image')?.description ?? ''
    expect(desc).not.toMatch(/human must confirm|does NOT generate/i)
    expect(desc).toMatch(/each draft/i)
    expect(resident.RESIDENT_SYSTEM).toMatch(/every draft that needs a scene gets its OWN scene/i)
  })

  it('carries the proWIN layout craft rules', () => {
    expect(resident.RESIDENT_SYSTEM).toContain(PROWIN_LAYOUT_CRAFT)
  })

  it('replaces the upstream web-design advice with the proWIN design system', () => {
    expect(resident.RESIDENT_SYSTEM).toContain(PROWIN_DESIGN_QUALITY)
    /* upstream landing-page taste contradicted the brand: Roboto ban, invented mood palettes */
    expect(resident.RESIDENT_SYSTEM).not.toMatch(/Avoid the default\s+faces everyone reaches for/)
    expect(resident.RESIDENT_SYSTEM).not.toMatch(/commit to a MOOD/)
    expect(tool('generate_image')?.description).toMatch(/photographic/i)
    expect(tool('generate_image')?.description).not.toMatch(/abstract hero art/i)
  })
})

describe('MCP image guidance', () => {
  it('describes the same rules to external agents', async () => {
    const server = buildMcpServer('Test', 'payer-id')
    const client = new Client({ name: 'img-sourcing-test', version: '1' })
    const [a, b] = InMemoryTransport.createLinkedPair()
    await server.connect(b)
    await client.connect(a)
    try {
      const { tools } = await client.listTools()
      const desc = (name: string) => tools.find((t) => t.name === name)?.description ?? ''
      for (const name of ['search_images', 'search_icons', 'search_logos']) {
        expect(desc(name)).toMatch(/upload_asset/)
        expect(desc(name)).not.toMatch(/hotlinkable|hotlinking is fine|directly in frame HTML/i)
      }
      expect(desc('generate_image')).not.toMatch(/prefer search_images/i)
      /* external agents keep the human click (E-3); only the built-in agent's task confirms (E-13) */
      expect(desc('generate_image')).toMatch(/human must confirm/i)
      expect(client.getInstructions()).toContain(FRAME_IMAGE_RULE)
      const guide = await client.callTool({ name: 'get_guide', arguments: { topic: 'doop-instructions' } })
      const guideText = JSON.stringify(guide.content)
      expect(guideText).toContain(FRAME_IMAGE_RULE)
      expect(guideText).toContain(JSON.stringify(PROWIN_LAYOUT_CRAFT).slice(1, 200))
      expect(guideText).not.toMatch(/Hotlink the svg_url|hotlinking is\s+license-safe|can load\s+any public image URL/)
    } finally {
      await client.close()
      await server.close()
    }
  })
})

describe('Resident reference board tools', () => {
  const tool = (name: string) => resident.RESIDENT_TOOLS.find((t) => t.name === name)
  const exec = (name: string, input: Record<string, unknown>) =>
    resident.execTool(
      { type: 'tool_use', id: 't-ref', name, input },
      CANVAS,
      actions.resolveActor({ name: 'Doop', kind: 'agent' }),
      { ...runState(), requesterId: 'nobody-with-boards' },
    )

  it('offers browse_references and a frame_id on get_reference', () => {
    expect(tool('browse_references')?.description).toMatch(/contact sheet/)
    const schema = tool('get_reference')!.input_schema as { properties: object }
    expect(Object.keys(schema.properties)).toEqual(['reference_id', 'frame_id'])
  })

  it('routes both tools to the board module and reports empty boards honestly', async () => {
    const sheet = await exec('browse_references', {})
    expect(sheet.is_error).toBe(true)
    expect(String(sheet.content)).toMatch(/No reference boards/)
    const ref = await exec('get_reference', { frame_id: 'missing-frame' })
    expect(ref.is_error).toBe(true)
    expect(String(ref.content)).toMatch(/browse_references/)
  })
})
