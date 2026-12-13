import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client, startServer, type Server } from './harness.ts'
import type { ReferenceBoardsResponse } from '../shared/prowin/referenceBoards.ts'

/* Reference boards against the real server: visibility matrix, sharing lock, onboarding. */

let server: Server
let boss: Client, lead: Client, member: Client, otherTeam: Client, solo: Client
let prowinBoard: string, teamBoard: string, workspaceId: string
const frameOf: Record<string, string> = {}

const gallery = async (c: Client, query = ''): Promise<ReferenceBoardsResponse> =>
  (await c.get(`/api/reference-boards${query}`)).json()
const personalOf = async (c: Client) => (await gallery(c)).boards.find((b) => b.scope === 'personal')!.canvasId
const addFrame = async (c: Client, canvasId: string) =>
  (
    await (
      await c.post(`/api/canvases/${canvasId}/frames`, { name: 'Ref', width: 200, height: 200, html: '<p>x</p>' })
    ).json()
  ).id as string

beforeAll(async () => {
  server = await startServer({ ADMIN_EMAILS: 'boss@test.dev' })
  boss = await new Client(server).signUp('boss@test.dev', 'Boss')
  lead = await new Client(server).signUp('lead@test.dev', 'Lead')
  member = await new Client(server).signUp('member@test.dev', 'Member')
  otherTeam = await new Client(server).signUp('other@test.dev', 'Other')
  solo = await new Client(server).signUp('solo@test.dev', 'Solo')
  /* proWIN: creating workspaces and publishing needs the Creator registration */
  for (const c of [boss, lead, otherTeam, solo]) await c.post('/api/prowin/creator')

  const canvas = await (await boss.post('/api/canvases', { name: 'proWIN Referenzen' })).json()
  expect((await boss.req(`/api/reference-boards/prowin/${canvas.id}`, { method: 'PUT' })).status).toBe(200)
  prowinBoard = canvas.id

  const wsRes = await lead.post('/api/workspaces', { name: 'Team Nord' })
  const wsBody = await wsRes.json()
  expect(wsRes.status, JSON.stringify(wsBody)).toBe(200)
  workspaceId = wsBody.id
  await lead.post(`/api/workspaces/${workspaceId}/members`, { email: 'member@test.dev' })
  const otherWs = (await (await otherTeam.post('/api/workspaces', { name: 'Team Süd' })).json()).id
  await otherTeam.post(`/api/reference-boards/team`, { workspaceId: otherWs })
  const created = await lead.post('/api/reference-boards/team', { workspaceId })
  expect(created.status, JSON.stringify(await created.clone().json())).toBe(200)
  teamBoard = (await created.json()).canvasId

  frameOf.prowin = await addFrame(boss, prowinBoard)
  frameOf.team = await addFrame(lead, teamBoard)
  frameOf.memberPersonal = await addFrame(member, await personalOf(member))
}, 90_000)

afterAll(() => server?.stop())

describe('reference boards', () => {
  it('new account gets Mein Referenzboard', async () => {
    const list = await (await solo.get('/api/canvases')).json()
    expect(list.some((c: { name: string }) => c.name === 'Mein Referenzboard')).toBe(true)
    expect((await gallery(solo)).boards.map((b) => b.scope)).toEqual(['personal', 'prowin'])
  })

  it('visibility matrix for the gallery list', async () => {
    const scopes = async (c: Client) => (await gallery(c)).boards.map((b) => `${b.scope}${b.canEdit ? '+edit' : ''}`)
    expect(await scopes(boss)).toEqual(['personal+edit', 'prowin+edit'])
    expect(await scopes(lead)).toEqual(['personal+edit', 'team+edit', 'prowin'])
    expect(await scopes(member)).toEqual(['personal+edit', 'team', 'prowin'])
    expect(await scopes(otherTeam)).toEqual(['personal+edit', 'team+edit', 'prowin'])
    expect(await scopes(solo)).toEqual(['personal+edit', 'prowin'])
    const team = (await gallery(member)).boards.find((b) => b.scope === 'team')!
    expect(team).toMatchObject({ canvasId: teamBoard, workspaceName: 'Team Nord' })
    expect(team.frames.map((f) => f.id)).toEqual([frameOf.team])
  })

  it('visibility matrix for previews', async () => {
    const status = async (c: Client, frameId: string) =>
      (await c.get(`/api/reference-boards/frames/${frameId}.png`)).status
    expect(await status(otherTeam, frameOf.team!)).toBe(404)
    expect(await status(solo, frameOf.team!)).toBe(404)
    expect(await status(lead, frameOf.memberPersonal!)).toBe(404)
    expect(await status(boss, frameOf.memberPersonal!)).toBe(404)
    const own = await boss.get('/api/reference-boards/frames/nope.png')
    expect(own.status).toBe(404)
    const seen = await member.get(`/api/reference-boards/frames/${frameOf.prowin}.png`)
    expect(seen.status).toBe(200)
    expect(seen.headers.get('content-type')).toBe('image/png')
  }, 60_000)

  it('consultants cannot open or edit proWIN or team boards', async () => {
    expect((await member.get(`/api/canvases/${prowinBoard}`)).status).toBe(403)
    expect((await member.get(`/api/canvases/${teamBoard}`)).status).toBe(403)
    expect((await member.post(`/api/canvases/${teamBoard}/frames`, { name: 'x' })).status).toBe(403)
    expect(await member.joinWs(prowinBoard)).toMatchObject({ kind: 'closed' })
    expect((await lead.get(`/api/canvases/${teamBoard}`)).status).toBe(200)
  })

  it('locks boards against sharing', async () => {
    const board = await personalOf(solo)
    const blocked = { error: 'Referenzboards lassen sich nicht teilen.' }
    const link = await solo.patch(`/api/canvases/${board}`, { linkAccess: 'edit' })
    expect(link.status).toBe(409)
    expect(await link.json()).toEqual(blocked)
    expect((await solo.patch(`/api/canvases/${board}`, { linkAccess: 'none' })).status).toBe(200)
    expect((await solo.post(`/api/canvases/${board}/members`, { email: 'member@test.dev' })).status).toBe(409)
    const ws = (await (await solo.post('/api/workspaces', { name: 'Solo WS' })).json()).id
    expect(
      (await solo.req(`/api/canvases/${board}/workspace`, { method: 'PUT', body: JSON.stringify({ workspaceId: ws }) }))
        .status,
    ).toBe(409)
    const publish = await boss.req(`/api/canvases/${prowinBoard}/publish`, {
      method: 'PUT',
      body: JSON.stringify({ description: 'x', category: 'other' }),
    })
    expect(publish.status).toBe(409)
  })

  it('refuses to mark shared canvases and non-admin marking', async () => {
    const shared = await (await boss.post('/api/canvases', { name: 'Geteilt' })).json()
    await boss.patch(`/api/canvases/${shared.id}`, { linkAccess: 'edit' })
    expect((await boss.req(`/api/reference-boards/prowin/${shared.id}`, { method: 'PUT' })).status).toBe(409)
    const own = await (await lead.post('/api/canvases', { name: 'Meins' })).json()
    expect((await lead.req(`/api/reference-boards/prowin/${own.id}`, { method: 'PUT' })).status).toBe(403)
    expect((await lead.delete(`/api/reference-boards/prowin/${prowinBoard}`)).status).toBe(403)
  })

  it('reports the markable state of the current canvas to admins only', async () => {
    const plain = await (await boss.post('/api/canvases', { name: 'Kandidat' })).json()
    expect((await gallery(boss, `?canvasId=${plain.id}`)).markable).toEqual({
      canvasId: plain.id,
      marked: false,
      eligible: true,
    })
    expect((await gallery(boss, `?canvasId=${prowinBoard}`)).markable).toMatchObject({ marked: true })
    expect((await gallery(lead, `?canvasId=${teamBoard}`)).markable).toBeUndefined()
  })

  it('team board: second create is 409, a member gets 403, creatable list empties', async () => {
    expect((await lead.post('/api/reference-boards/team', { workspaceId })).status).toBe(409)
    expect((await member.post('/api/reference-boards/team', { workspaceId })).status).toBe(403)
    expect((await gallery(lead)).teamBoardCreatable).toEqual([])
    const fresh = (await (await solo.post('/api/workspaces', { name: 'Solo Team' })).json()).id
    expect((await gallery(solo)).teamBoardCreatable).toContainEqual({ workspaceId: fresh, name: 'Solo Team' })
  })
})
