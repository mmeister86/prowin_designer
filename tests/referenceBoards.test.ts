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

const boards = await import('../server/prowin/referenceBoards.ts')
const { store } = await import('../server/store.ts')
const workspaces = await import('../server/workspaces.ts')
const { canAccessCanvas, hasDurableCanvasAccess } = await import('../server/access.ts')
const { SHARE_BLOCKED } = await import('../shared/prowin/referenceBoards.ts')

let db: ReturnType<typeof drizzle<typeof schema>>

beforeAll(async () => {
  db = drizzle(new PGlite(), { schema })
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../server/db/migrations', import.meta.url)) })
  state.db = db
}, 60_000)

beforeEach(async () => {
  await db.delete(schema.referenceBoards)
  boards._internal.reset()
  store.canvases.clear()
})

const rejects = async (p: Promise<unknown>, status: number) => {
  await expect(p).rejects.toBeInstanceOf(boards.ReferenceBoardError)
  await expect(p).rejects.toMatchObject({ status })
}

describe('reference board scopes', () => {
  it('personal board: only its owner maintains and sees it', async () => {
    const board = await boards.ensurePersonalBoard('ana')
    const canvas = store.getCanvas(board.canvasId)!
    expect(canvas.name).toBe('Mein Referenzboard')
    expect(boards.boardAccess('ana', canvas)).toBe(true)
    expect(boards.boardAccess('bea', canvas)).toBe(false)
    expect(boards.canSeeBoard('ana', board)).toBe(true)
    expect(boards.canSeeBoard('bea', board)).toBe(false)
  })

  it('proWIN board: admins maintain, every signed-in user sees, nobody else edits', async () => {
    boards.noteAdmin('admin')
    const canvas = store.createCanvas('Kampagnen', 'admin')
    const board = await boards.markBoard(canvas.id, 'prowin', { createdBy: 'admin' })
    boards.noteAdmin('admin2')
    expect(boards.boardAccess('admin2', canvas)).toBe(true)
    expect(boards.boardAccess('consultant', canvas)).toBe(false)
    expect(boards.canSeeBoard('consultant', board)).toBe(true)
    expect(boards.canSeeBoard(undefined, board)).toBe(false)
  })

  it('team board follows the live role', async () => {
    const ws = workspaces.createWorkspace('Team Nord', 'lead')
    workspaces.addMember(ws.id, 'co-lead', 'creator', 'lead')
    workspaces.addMember(ws.id, 'member', 'member', 'lead')
    const board = await boards.createTeamBoard(ws.id, 'co-lead')
    const canvas = store.getCanvas(board.canvasId)!
    expect(canvas.name).toBe('Team-Referenzboard: Team Nord')
    expect(canvas.workspaceId).toBeUndefined()
    expect(boards.boardAccess('lead', canvas)).toBe(true)
    expect(boards.boardAccess('co-lead', canvas)).toBe(true)
    expect(boards.boardAccess('member', canvas)).toBe(false)
    expect(boards.canSeeBoard('member', board)).toBe(true)
    expect(boards.canSeeBoard('outsider', board)).toBe(false)
    await workspaces.setRole(ws.id, 'co-lead', 'member')
    expect(boards.boardAccess('co-lead', canvas)).toBe(false)
    await workspaces.removeMember(ws.id, 'member')
    expect(boards.canSeeBoard('member', board)).toBe(false)
  })

  it('only owner or creator of the workspace may create its team board', async () => {
    const ws = workspaces.createWorkspace('Team Süd', 'lead')
    workspaces.addMember(ws.id, 'member', 'member', 'lead')
    await rejects(boards.createTeamBoard(ws.id, 'member'), 403)
    await boards.createTeamBoard(ws.id, 'lead')
    await rejects(boards.createTeamBoard(ws.id, 'lead'), 409)
  })

  it('board access ignores link, member and workspace branches', async () => {
    const board = await boards.ensurePersonalBoard('ana')
    const canvas = store.getCanvas(board.canvasId)!
    canvas.linkAccess = 'edit'
    canvas.memberIds = ['stranger']
    expect(canAccessCanvas('stranger', canvas)).toBe(false)
    expect(hasDurableCanvasAccess('stranger', canvas)).toBe(false)
    expect(canAccessCanvas('ana', canvas)).toBe(true)
  })

  it('refuses to mark a shared canvas', async () => {
    boards.noteAdmin('admin')
    const ws = workspaces.createWorkspace('WS', 'admin')
    const shared = [
      (c: { linkAccess?: string }) => (c.linkAccess = 'edit'),
      (c: { memberIds?: string[] }) => (c.memberIds = ['x']),
      (c: { workspaceId?: string }) => (c.workspaceId = ws.id),
      (c: { publishedAt?: number }) => (c.publishedAt = Date.now()),
    ]
    for (const share of shared) {
      const canvas = store.createCanvas('Geteilt', 'admin')
      share(canvas as never)
      await rejects(boards.markBoard(canvas.id, 'prowin', { createdBy: 'admin' }), 409)
    }
    expect(await db.select().from(schema.referenceBoards)).toHaveLength(0)
    await rejects(boards.markBoard('missing', 'prowin', { createdBy: 'admin' }), 404)
  })

  it('refuses a second mark and a second personal board', async () => {
    const board = await boards.ensurePersonalBoard('ana')
    await rejects(boards.markBoard(board.canvasId, 'prowin', { createdBy: 'ana' }), 409)
    const other = store.createCanvas('Zweites', 'ana')
    await rejects(boards.markBoard(other.id, 'personal', { createdBy: 'ana' }), 409)
  })

  it('ensurePersonalBoard is idempotent and recreates a deleted board', async () => {
    const first = await boards.ensurePersonalBoard('ana')
    expect((await boards.ensurePersonalBoard('ana')).canvasId).toBe(first.canvasId)
    store.deleteCanvas(first.canvasId)
    expect(boards.boardOf(first.canvasId)).toBeUndefined()
    const again = await boards.ensurePersonalBoard('ana')
    expect(again.canvasId).not.toBe(first.canvasId)
    expect(await db.select().from(schema.referenceBoards)).toHaveLength(1)
  })

  it('deleted workspace hides its team board', async () => {
    const ws = workspaces.createWorkspace('Weg', 'lead')
    const board = await boards.createTeamBoard(ws.id, 'lead')
    await workspaces.deleteWorkspace(ws.id)
    expect(boards.visibleBoards('lead').map((b) => b.canvasId)).not.toContain(board.canvasId)
    expect(boards.isBoardMaintainer('lead', board)).toBe(false)
  })

  it('lists visible boards personal first, then team, then proWIN, and only proWIN without a user', async () => {
    boards.noteAdmin('admin')
    const prowin = await boards.markBoard(store.createCanvas('P', 'admin').id, 'prowin', { createdBy: 'admin' })
    const ws = workspaces.createWorkspace('T', 'lead')
    workspaces.addMember(ws.id, 'ana', 'member', 'lead')
    const team = await boards.createTeamBoard(ws.id, 'lead')
    const own = await boards.ensurePersonalBoard('ana')
    expect(boards.visibleBoards('ana').map((b) => b.canvasId)).toEqual([own.canvasId, team.canvasId, prowin.canvasId])
    expect(boards.visibleBoards(undefined).map((b) => b.canvasId)).toEqual([prowin.canvasId])
  })

  it('shareBlockedReason names boards only', async () => {
    const board = await boards.ensurePersonalBoard('ana')
    expect(boards.shareBlockedReason(board.canvasId)).toBe(SHARE_BLOCKED)
    expect(boards.shareBlockedReason(store.createCanvas('x', 'ana').id)).toBeNull()
  })

  it('unmarking makes the canvas an ordinary canvas again', async () => {
    boards.noteAdmin('admin')
    const canvas = store.createCanvas('P', 'admin')
    await boards.markBoard(canvas.id, 'prowin', { createdBy: 'admin' })
    await boards.unmarkBoard(canvas.id)
    expect(boards.boardOf(canvas.id)).toBeUndefined()
    expect(boards.boardAccess('admin', canvas)).toBeUndefined()
    expect(await db.select().from(schema.referenceBoards)).toHaveLength(0)
  })

  it('hydrates marks from the database and drops orphans', async () => {
    const board = await boards.ensurePersonalBoard('ana')
    await db.insert(schema.referenceBoards).values({ canvasId: 'gone', scope: 'prowin', createdBy: 'x', createdAt: 1 })
    boards._internal.reset()
    await boards.hydrateReferenceBoards()
    expect(boards.boardOf(board.canvasId)?.scope).toBe('personal')
    expect(await db.select().from(schema.referenceBoards)).toHaveLength(1)
  })
})

describe('review fixes', () => {
  it('a former team lead can no longer delete the team board', async () => {
    const { canManageCanvas } = await import('../server/access.ts')
    const ws = workspaces.createWorkspace('Team Ost', 'boss')
    workspaces.addMember(ws.id, 'lead', 'creator', 'boss')
    const board = await boards.createTeamBoard(ws.id, 'lead')
    const canvas = store.getCanvas(board.canvasId)!
    expect(canManageCanvas('lead', canvas)).toBe(true)
    await workspaces.setRole(ws.id, 'lead', 'member')
    expect(canManageCanvas('lead', canvas)).toBe(false)
    expect(canManageCanvas('boss', canvas)).toBe(true)
  })

  it('account deletion keeps team and proWIN boards but removes the personal one', async () => {
    const { purgeUserData } = await import('../server/accountDeletion.ts')
    boards.noteAdmin('leaver')
    const prowin = await boards.markBoard(store.createCanvas('P', 'leaver').id, 'prowin', { createdBy: 'leaver' })
    const ws = workspaces.createWorkspace('Team West', 'leaver')
    const team = await boards.createTeamBoard(ws.id, 'leaver')
    const own = await boards.ensurePersonalBoard('leaver')
    await purgeUserData('leaver')
    expect(store.getCanvas(prowin.canvasId)).toBeDefined()
    expect(store.getCanvas(team.canvasId)).toBeDefined()
    expect(store.getCanvas(own.canvasId)).toBeUndefined()
  })

  it('canvas lists hide boards the person no longer maintains', async () => {
    const ws = workspaces.createWorkspace('Team Mitte', 'boss')
    workspaces.addMember(ws.id, 'lead', 'creator', 'boss')
    const board = await boards.createTeamBoard(ws.id, 'lead')
    expect(workspaces.canvasesFor('lead').map((c) => c.id)).toContain(board.canvasId)
    await workspaces.removeMember(ws.id, 'lead')
    expect(workspaces.canvasesFor('lead').map((c) => c.id)).not.toContain(board.canvasId)
  })

  it('onboarding never throws when the board cannot be created', async () => {
    const real = state.db
    const realDb = real as typeof db
    /* only the board insert fails: the canvas itself still saves, as it would with a broken index */
    state.db = new Proxy(realDb, {
      get: (target, key) =>
        key === 'insert'
          ? (table: unknown) =>
              table === schema.referenceBoards
                ? { values: () => Promise.reject(new Error('db down')) }
                : target.insert(table as typeof schema.canvases)
          : Reflect.get(target, key),
    })
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await expect(boards.onboardPersonalBoard('newbie')).resolves.toBeUndefined()
      expect(error).toHaveBeenCalled()
    } finally {
      state.db = real
      error.mockRestore()
    }
  })
})
