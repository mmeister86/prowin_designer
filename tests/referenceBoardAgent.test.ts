import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { fileURLToPath } from 'node:url'
import * as schema from '../server/db/schema.ts'

const state = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('../server/db/index.ts', () => ({
  get db() {
    return state.db
  },
}))
const rendered = vi.hoisted(() => [] as string[])
vi.mock('../server/screenshot.ts', () => ({
  renderFrame: async (f: { html?: string }) => {
    rendered.push(f.html ?? '')
    return Buffer.from('thumb')
  },
}))

const boards = await import('../server/prowin/referenceBoards.ts')
const agent = await import('../server/prowin/referenceBoardAgent.ts')
const { store } = await import('../server/store.ts')
const workspaces = await import('../server/workspaces.ts')
const { createRedactionSession } = await import('../server/prowin/redact.ts')
const { env } = await import('../server/env.ts')

let db: ReturnType<typeof drizzle<typeof schema>>

beforeAll(async () => {
  db = drizzle(new PGlite(), { schema })
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../server/db/migrations', import.meta.url)) })
  state.db = db
}, 60_000)

const IMAGE_ONLY = '<img src="/a/abc123.jpg" alt="">'
const DESIGNED = '<h1>Frühlingsputz</h1><img src="/a/def456.jpg">'

const frame = (canvasId: string, name: string, html: string) =>
  store.createFrame(canvasId, { name, html, width: 1080, height: 1920 }, 'Test')!

let prowinCanvas: string, teamCanvas: string, anaBoard: string, beaBoard: string
beforeEach(async () => {
  await db.delete(schema.referenceBoards)
  boards._internal.reset()
  store.canvases.clear()
  boards.noteAdmin('admin')
  prowinCanvas = store.createCanvas('proWIN Kampagnen', 'admin').id
  await boards.markBoard(prowinCanvas, 'prowin', { createdBy: 'admin' })
  const ws = workspaces.createWorkspace('Team Nord', 'lead')
  workspaces.addMember(ws.id, 'ana', 'member', 'lead')
  teamCanvas = (await boards.createTeamBoard(ws.id, 'lead')).canvasId
  anaBoard = (await boards.ensurePersonalBoard('ana')).canvasId
  beaBoard = (await boards.ensurePersonalBoard('bea')).canvasId
})

describe('reference board kickoff', () => {
  it('lists personal, team and proWIN boards for a team member and only proWIN without requester', () => {
    frame(prowinCanvas, 'Weihnachten Cover', DESIGNED)
    frame(teamCanvas, 'Team Flyer', DESIGNED)
    frame(anaBoard, 'Mein Backdrop', IMAGE_ONLY)
    const forAna = agent.referenceBoardKickoff('ana')
    expect(forAna).toContain('Reference boards (style sources):')
    expect(forAna.indexOf('Mein Referenzboard')).toBeLessThan(forAna.indexOf('Team-Referenzboard: Team Nord'))
    expect(forAna.indexOf('Team-Referenzboard: Team Nord')).toBeLessThan(forAna.indexOf('proWIN Kampagnen'))
    expect(forAna).toMatch(/proWIN Kampagnen \(prowin, 1 frames?\)/)
    expect(forAna).toContain('browse_references')
    expect(forAna).toContain('DESIGN-prowin.md')
    const legacy = agent.referenceBoardKickoff(undefined)
    expect(legacy).toContain('proWIN Kampagnen')
    expect(legacy).not.toContain('Team Nord')
    expect(legacy).not.toContain('Mein Referenzboard')
  })

  it('is empty when no board has frames', () => {
    expect(agent.referenceBoardKickoff('ana')).toBe('')
  })

  it('sees frames added later (live, no copies)', () => {
    expect(agent.boardFramesFor('ana')).toHaveLength(0)
    frame(prowinCanvas, 'Neu', DESIGNED)
    expect(agent.boardFramesFor('ana').map((b) => b.frame.name)).toEqual(['Neu'])
  })

  it('skips demo and hidden frames', () => {
    const demo = frame(prowinCanvas, 'Demo', DESIGNED)
    demo.demo = true
    const hidden = frame(prowinCanvas, 'Versteckt', DESIGNED)
    hidden.hidden = true
    expect(agent.boardFramesFor('ana')).toHaveLength(0)
  })
})

describe('reusableAssetUrl', () => {
  it.each([
    [IMAGE_ONLY, '/a/abc123.jpg'],
    ['<div style="background-image:url(\'/a/bg9.png\');width:100%;height:100%"></div>', '/a/bg9.png'],
    [`<img src="${'https://x.test'}/a/abs1.webp">`, '/a/abs1.webp'],
    ['<img src="/a/one.jpg"><img src="/a/two.jpg">', null],
    [DESIGNED, null],
    ['<p>nur Text</p>', null],
  ])('%s → %s', (html, expected) => {
    const url = agent.reusableAssetUrl(html)
    expect(url === null ? null : new URL(url).pathname).toBe(expected)
  })
})

describe('contact sheet', () => {
  it('numbers frames, pages by 12 and offers reuse only for own image-only frames', async () => {
    const ownImage = frame(anaBoard, 'Backdrop Küche', IMAGE_ONLY)
    const ownDesigned = frame(anaBoard, 'Eigener Flyer', DESIGNED)
    const prowinImage = frame(prowinCanvas, 'proWIN Szene', IMAGE_ONLY)
    for (let i = 0; i < 11; i++) frame(prowinCanvas, `Kampagne ${i}`, DESIGNED)
    const first = await agent.contactSheet('ana', 1, (h) => h)
    if ('error' in first) throw new Error(first.error)
    expect(first.text).toContain(
      `#1 ${ownImage.id} "Backdrop Küche" — Mein Referenzboard (personal) reuse: ${env.BETTER_AUTH_URL}/a/abc123.jpg`,
    )
    expect(first.text).toMatch(
      new RegExp(`#2 ${ownDesigned.id} "Eigener Flyer" — Mein Referenzboard \\(personal\\)$`, 'm'),
    )
    expect(first.text).toMatch(new RegExp(`#3 ${prowinImage.id} "proWIN Szene" — proWIN Kampagnen \\(prowin\\)$`, 'm'))
    expect(first.text).toContain('page 1 of 2')
    expect(first.frame.html.match(/data:image\/jpeg;base64,/g)).toHaveLength(12)
    expect(first.frame.width).toBe(1600)
    const second = await agent.contactSheet('ana', 2, (h) => h)
    if ('error' in second) throw new Error(second.error)
    expect(second.text).toContain('#13 ')
    const outOfRange = await agent.contactSheet('ana', 3, (h) => h)
    expect(outOfRange).toEqual({ error: expect.stringContaining('2 pages') })
  })

  it('says so when no board has frames', async () => {
    expect(await agent.contactSheet('ana', 1, (h) => h)).toEqual({ error: expect.stringContaining('No reference') })
  })

  it('renders the thumbnails from redacted HTML', async () => {
    rendered.length = 0
    frame(prowinCanvas, 'Kontakt', `${DESIGNED}<p>info@example.com</p>`)
    const r = createRedactionSession()
    const sheet = await agent.contactSheet('ana', 1, r.redact)
    expect('error' in sheet).toBe(false)
    expect(rendered.length).toBeGreaterThan(0)
    expect(rendered.join('\n')).not.toContain('info@example.com')
    expect(rendered.join('\n')).toContain('[[PII-1]]')
  })
})

describe('boardReference', () => {
  const redaction = () => createRedactionSession()

  it('refuses frames of boards the requester cannot see, and non-board frames', () => {
    const beas = frame(beaBoard, 'Privat', IMAGE_ONLY)
    const team = frame(teamCanvas, 'Team', DESIGNED)
    const plain = frame(store.createCanvas('Normal', 'ana').id, 'Normal', DESIGNED)
    const r = redaction()
    expect(agent.boardReference('ana', beas.id, r.redact)).toHaveProperty('error')
    expect(agent.boardReference('bea', team.id, r.redact)).toHaveProperty('error')
    expect(agent.boardReference('ana', plain.id, r.redact)).toHaveProperty('error')
    expect(agent.boardReference(undefined, team.id, r.redact)).toHaveProperty('error')
    expect(agent.boardReference('ana', team.id, r.redact)).not.toHaveProperty('error')
  })

  it('masks asset URLs except for own reusable frames, and redacts PII', () => {
    const prowin = frame(prowinCanvas, 'Kontakt', `${DESIGNED}<p>info@example.com</p>`)
    const own = frame(anaBoard, 'Backdrop', IMAGE_ONLY)
    const r = redaction()
    const style = agent.boardReference('ana', prowin.id, r.redact)
    if ('error' in style) throw new Error(style.error)
    expect(style.text).not.toContain('/a/def456.jpg')
    expect(style.text).toContain('[style reference image]')
    expect(style.text).not.toContain('info@example.com')
    expect(style.text).toMatch(/style reference only/i)
    expect(style.frame.html).toContain('/a/def456.jpg')
    expect(style.frame.html).not.toContain('info@example.com')
    const reuse = agent.boardReference('ana', own.id, r.redact)
    if ('error' in reuse) throw new Error(reuse.error)
    expect(reuse.text).toContain(`${env.BETTER_AUTH_URL}/a/abc123.jpg`)
  })
})
