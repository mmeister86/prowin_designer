import { eq } from 'drizzle-orm'
import { db } from '../db/index.ts'
import * as t from '../db/schema.ts'
import * as authSchema from '../db/auth-schema.ts'
import { store } from '../store.ts'
import { getWorkspace, hasRole, isWorkspaceMember } from '../workspaces.ts'
import { SHARE_BLOCKED, type ReferenceBoardScope } from '../../shared/prowin/referenceBoards.ts'
import type { Canvas } from '../../shared/types.ts'

/* Reference boards: ordinary canvases marked as a style source in one of three scopes
   (docs/superpowers/specs/2026-12-03-referenzboards-design.md).

   - prowin: maintained by every instance admin, seen by every signed-in person
   - team: maintained by the workspace's owner/creator, seen by its direct members
   - personal: maintained and seen by its owner only

   doop has no read-only canvas access, so a board is opened only by its maintainers; everyone
   else sees it through the gallery routes. canAccessCanvas asks boardAccess first: for a board,
   the live role decides and the owner/member/workspace/link branches do not apply. The index
   lives in memory because canAccessCanvas is synchronous and runs on every request. */

export interface ReferenceBoardRecord {
  canvasId: string
  scope: ReferenceBoardScope
  workspaceId?: string
  createdBy: string
  createdAt: number
}

export class ReferenceBoardError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

const SCOPE_ORDER: Record<ReferenceBoardScope, number> = { personal: 0, team: 1, prowin: 2 }
const ADMIN_REFRESH_MS = 60_000

const marks = new Map<string, ReferenceBoardRecord>()
/* instance admins (user.role = 'admin'); refreshed at boot, on promotion and every minute, which
   also picks up role changes made through the better-auth admin plugin */
let admins = new Set<string>()
let refreshTimer: ReturnType<typeof setInterval> | undefined
const personalInFlight = new Map<string, Promise<ReferenceBoardRecord>>()

async function loadAdmins(): Promise<void> {
  const rows = await db
    .select({ id: authSchema.user.id })
    .from(authSchema.user)
    .where(eq(authSchema.user.role, 'admin'))
  admins = new Set(rows.map((r) => r.id))
}

/** Load the marks and the admin set; drops marks whose canvas or workspace no longer exists. */
export async function hydrateReferenceBoards(): Promise<void> {
  const rows = await db.select().from(t.referenceBoards)
  marks.clear()
  for (const row of rows) {
    const orphan = !store.getCanvas(row.canvasId) || (row.scope === 'team' && !getWorkspace(row.workspaceId ?? ''))
    if (orphan) {
      await db.delete(t.referenceBoards).where(eq(t.referenceBoards.canvasId, row.canvasId))
      continue
    }
    marks.set(row.canvasId, {
      canvasId: row.canvasId,
      scope: row.scope as ReferenceBoardScope,
      ...(row.workspaceId ? { workspaceId: row.workspaceId } : {}),
      createdBy: row.createdBy,
      createdAt: row.createdAt,
    })
  }
  await loadAdmins()
  if (!refreshTimer) {
    refreshTimer = setInterval(() => {
      loadAdmins().catch((e) => console.error('[reference-boards] admin refresh failed:', e))
    }, ADMIN_REFRESH_MS)
    refreshTimer.unref()
  }
}

export function noteAdmin(userId: string): void {
  admins.add(userId)
}

/** The mark of a canvas that still exists. */
export function boardOf(canvasId: string): ReferenceBoardRecord | undefined {
  const mark = marks.get(canvasId)
  if (!mark) return undefined
  if (!store.getCanvas(canvasId)) {
    /* the canvas was deleted: drop the mark so the unique indexes free its slot */
    marks.delete(canvasId)
    db.delete(t.referenceBoards)
      .where(eq(t.referenceBoards.canvasId, canvasId))
      .catch((e: unknown) => console.error('[reference-boards] orphan cleanup failed:', e))
    return undefined
  }
  return mark
}

export function isBoardMaintainer(userId: string | undefined, board: ReferenceBoardRecord): boolean {
  if (!userId) return false
  switch (board.scope) {
    case 'prowin':
      return admins.has(userId)
    case 'team':
      return !!board.workspaceId && !!getWorkspace(board.workspaceId) && hasRole(board.workspaceId, userId, 'creator')
    case 'personal':
      return store.getCanvas(board.canvasId)?.ownerId === userId
  }
}

/** For canAccessCanvas: undefined when the canvas is no board, else whether the user maintains it. */
export function boardAccess(userId: string | undefined, canvas: Canvas): boolean | undefined {
  const board = boardOf(canvas.id)
  return board ? isBoardMaintainer(userId, board) : undefined
}

export function canSeeBoard(userId: string | undefined, board: ReferenceBoardRecord): boolean {
  if (!userId) return false
  switch (board.scope) {
    case 'prowin':
      return true
    case 'team':
      return !!board.workspaceId && !!getWorkspace(board.workspaceId) && isWorkspaceMember(board.workspaceId, userId)
    case 'personal':
      return store.getCanvas(board.canvasId)?.ownerId === userId
  }
}

/** Boards this person may see, personal first, then team, then proWIN (oldest first within a
 *  scope). Without a user (legacy runs) only proWIN boards. */
export function visibleBoards(userId: string | undefined): ReferenceBoardRecord[] {
  return [...marks.keys()]
    .map((id) => boardOf(id))
    .filter((b): b is ReferenceBoardRecord => !!b)
    .filter((b) => (userId ? canSeeBoard(userId, b) : b.scope === 'prowin'))
    .sort((a, b) => SCOPE_ORDER[a.scope] - SCOPE_ORDER[b.scope] || a.createdAt - b.createdAt)
}

/** Why a canvas cannot become a board (it is shared), or null. */
export function sharedReason(canvas: Canvas): string | null {
  if (canvas.linkAccess === 'edit') return 'Die Arbeitsfläche ist per Link geteilt.'
  if (canvas.memberIds?.length) return 'Die Arbeitsfläche hat eingeladene Personen.'
  if (canvas.workspaceId) return 'Die Arbeitsfläche liegt in einem Arbeitsbereich.'
  if (canvas.publishedAt !== undefined) return 'Die Arbeitsfläche ist in der Community veröffentlicht.'
  return null
}

export async function markBoard(
  canvasId: string,
  scope: ReferenceBoardScope,
  opts: { createdBy: string; workspaceId?: string },
): Promise<ReferenceBoardRecord> {
  const canvas = store.getCanvas(canvasId)
  if (!canvas) throw new ReferenceBoardError(404, 'Arbeitsfläche nicht gefunden.')
  if (boardOf(canvasId)) throw new ReferenceBoardError(409, 'Diese Arbeitsfläche ist bereits ein Referenzboard.')
  const shared = sharedReason(canvas)
  if (shared) throw new ReferenceBoardError(409, `${shared} Geteilte Arbeitsflächen können kein Referenzboard werden.`)
  if (scope === 'team' && !opts.workspaceId)
    throw new ReferenceBoardError(400, 'Ein Team-Board braucht einen Arbeitsbereich.')
  if (scope === 'personal' && canvas.ownerId !== opts.createdBy)
    throw new ReferenceBoardError(403, 'Ein persönliches Referenzboard gehört seiner Eigentümerin.')
  const clash = [...marks.values()].some((b) =>
    scope === 'personal'
      ? b.scope === 'personal' && b.createdBy === opts.createdBy
      : scope === 'team' && b.scope === 'team' && b.workspaceId === opts.workspaceId,
  )
  if (clash)
    throw new ReferenceBoardError(
      409,
      scope === 'team'
        ? 'Dieser Arbeitsbereich hat schon ein Team-Board.'
        : 'Es gibt schon ein persönliches Referenzboard.',
    )
  const record: ReferenceBoardRecord = {
    canvasId,
    scope,
    ...(scope === 'team' && opts.workspaceId ? { workspaceId: opts.workspaceId } : {}),
    createdBy: opts.createdBy,
    createdAt: Date.now(),
  }
  try {
    await db.insert(t.referenceBoards).values({ ...record, workspaceId: record.workspaceId ?? null })
  } catch {
    /* the unique indexes caught a concurrent mark */
    throw new ReferenceBoardError(409, 'Das Referenzboard existiert bereits.')
  }
  marks.set(canvasId, record)
  return record
}

export async function unmarkBoard(canvasId: string): Promise<void> {
  marks.delete(canvasId)
  await db.delete(t.referenceBoards).where(eq(t.referenceBoards.canvasId, canvasId))
}

/** The person's own board, created on first need ("Mein Referenzboard"). Idempotent; a deleted
 *  board canvas is replaced. */
export function ensurePersonalBoard(userId: string): Promise<ReferenceBoardRecord> {
  const existing = [...marks.values()].find((b) => b.scope === 'personal' && b.createdBy === userId)
  if (existing && boardOf(existing.canvasId)) return Promise.resolve(existing)
  const running = personalInFlight.get(userId)
  if (running) return running
  const job = (async () => {
    if (existing) await unmarkBoard(existing.canvasId)
    const canvas = store.createCanvas('Mein Referenzboard', userId)
    return markBoard(canvas.id, 'personal', { createdBy: userId })
  })().finally(() => personalInFlight.delete(userId))
  personalInFlight.set(userId, job)
  return job
}

/** A new board canvas for the workspace's team, kept outside the workspace (members would
 *  otherwise get write access) and owned by the lead who creates it. */
export async function createTeamBoard(workspaceId: string, userId: string): Promise<ReferenceBoardRecord> {
  const ws = getWorkspace(workspaceId)
  if (!ws || !isWorkspaceMember(workspaceId, userId))
    throw new ReferenceBoardError(404, 'Arbeitsbereich nicht gefunden.')
  if (!hasRole(workspaceId, userId, 'creator'))
    throw new ReferenceBoardError(403, 'Nur die Teamleitung kann das Team-Referenzboard anlegen.')
  if ([...marks.values()].some((b) => b.scope === 'team' && b.workspaceId === workspaceId && boardOf(b.canvasId)))
    throw new ReferenceBoardError(409, 'Dieser Arbeitsbereich hat schon ein Team-Board.')
  const canvas = store.createCanvas(`Team-Referenzboard: ${ws.name}`, userId)
  try {
    return await markBoard(canvas.id, 'team', { createdBy: userId, workspaceId })
  } catch (e) {
    store.deleteCanvas(canvas.id)
    throw e
  }
}

/** proWIN and team boards survive the deletion of the account that stores them. */
export function outlivesOwner(canvasId: string): boolean {
  const board = boardOf(canvasId)
  return !!board && board.scope !== 'personal'
}

/** Signup hook: the personal board is created lazily by the gallery too, so a failure here must
 *  never break account creation (or the admin promotion and invites that follow it). */
export async function onboardPersonalBoard(userId: string): Promise<void> {
  try {
    await ensurePersonalBoard(userId)
  } catch (e) {
    console.error('[reference-boards] personal board at signup failed:', e)
  }
}

/** Guard for the sharing routes (link edit, invites, moving into a workspace, publishing). */
export function shareBlockedReason(canvasId: string): string | null {
  return boardOf(canvasId) ? SHARE_BLOCKED : null
}

export const _internal = {
  reset() {
    marks.clear()
    admins = new Set()
    personalInFlight.clear()
  },
}
