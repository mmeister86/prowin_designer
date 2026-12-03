import express from 'express'
import { isAdmin } from '../access.ts'
import { getImage } from '../previews.ts'
import { store } from '../store.ts'
import { getWorkspace, hasRole, listFor } from '../workspaces.ts'
import type { ReferenceBoardsResponse, ReferenceBoardSummary } from '../../shared/prowin/referenceBoards.ts'
import {
  ReferenceBoardError,
  boardOf,
  canSeeBoard,
  createTeamBoard,
  ensurePersonalBoard,
  isBoardMaintainer,
  markBoard,
  sharedReason,
  unmarkBoard,
  visibleBoards,
  type ReferenceBoardRecord,
} from './referenceBoards.ts'

/* Gallery routes for reference boards. Boards are read through here by everyone who may see them;
   the board canvas itself opens only for its maintainers (server/access.ts). Every route checks
   visibility per board and per frame, not only the list. */

function summary(board: ReferenceBoardRecord, userId: string): ReferenceBoardSummary | null {
  const canvas = store.getCanvas(board.canvasId)
  if (!canvas) return null
  const workspace = board.workspaceId ? getWorkspace(board.workspaceId) : undefined
  return {
    canvasId: canvas.id,
    name: canvas.name,
    scope: board.scope,
    ...(board.workspaceId ? { workspaceId: board.workspaceId } : {}),
    ...(workspace ? { workspaceName: workspace.name } : {}),
    canEdit: isBoardMaintainer(userId, board),
    frames: canvas.frames
      .filter((f) => !f.demo && !f.hidden)
      .map((f) => ({ id: f.id, name: f.name, width: f.width, height: f.height })),
  }
}

function fail(res: express.Response, e: unknown) {
  if (e instanceof ReferenceBoardError) return res.status(e.status).json({ error: e.message })
  console.error('[reference-boards]', e)
  return res.status(500).json({ error: 'Das Referenzboard konnte nicht geändert werden.' })
}

export function createReferenceBoardRouter(): express.Router {
  const router = express.Router()

  router.get('/api/reference-boards', async (req, res) => {
    const user = req.user!
    try {
      await ensurePersonalBoard(user.id)
    } catch (e) {
      console.error('[reference-boards] personal board failed:', e)
    }
    const boards = visibleBoards(user.id)
      .map((b) => summary(b, user.id))
      .filter((b): b is ReferenceBoardSummary => !!b)
    const teamBoardCreatable = listFor(user.id)
      .filter((ws) => hasRole(ws.id, user.id, 'creator'))
      .filter((ws) => !visibleBoards(user.id).some((b) => b.scope === 'team' && b.workspaceId === ws.id))
      .map((ws) => ({ workspaceId: ws.id, name: ws.name }))
    const body: ReferenceBoardsResponse = { boards, teamBoardCreatable }
    const canvasId = typeof req.query.canvasId === 'string' ? req.query.canvasId : ''
    const canvas = canvasId ? store.getCanvas(canvasId) : undefined
    if (canvas && isAdmin(user) && canvas.ownerId === user.id) {
      const marked = !!boardOf(canvas.id)
      body.markable = {
        canvasId: canvas.id,
        marked,
        eligible: marked ? boardOf(canvas.id)?.scope === 'prowin' : !sharedReason(canvas),
      }
    }
    res.json(body)
  })

  /* .jpg = the small persisted gallery thumbnail, .png = the full frame for the enlarged view */
  router.get('/api/reference-boards/frames/:frameId.:ext', async (req, res) => {
    const { frameId, ext } = req.params as { frameId: string; ext: string }
    if (ext !== 'png' && ext !== 'jpg') return res.status(404).end()
    const frame = store.getFrame(frameId)
    const board = frame ? boardOf(frame.canvasId) : undefined
    if (!frame || !board || !canSeeBoard(req.user!.id, board) || frame.demo) return res.status(404).end()
    try {
      const result = await getImage(frame, {
        ext,
        quality: 85,
        preview: ext === 'jpg',
        ip: req.ip ?? 'unknown',
        isAuthenticated: async () => true,
      })
      if (result.status === 'rate-limited') return res.status(429).end()
      res.set('Content-Type', ext === 'jpg' ? 'image/jpeg' : 'image/png')
      res.set('Cache-Control', 'private, max-age=60')
      res.send(result.buf)
    } catch {
      res.status(500).json({ error: 'Die Vorschau konnte nicht erstellt werden.' })
    }
  })

  router.put('/api/reference-boards/prowin/:canvasId', async (req, res) => {
    const canvas = store.getCanvas(req.params.canvasId)
    if (!canvas) return res.status(404).json({ error: 'Arbeitsfläche nicht gefunden.' })
    if (!isAdmin(req.user) || canvas.ownerId !== req.user!.id)
      return res.status(403).json({ error: 'Nur Admins können eigene Arbeitsflächen als proWIN-Board markieren.' })
    try {
      res.json(await markBoard(canvas.id, 'prowin', { createdBy: req.user!.id }))
    } catch (e) {
      fail(res, e)
    }
  })

  router.delete('/api/reference-boards/prowin/:canvasId', async (req, res) => {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Nur Admins können proWIN-Boards verwalten.' })
    if (boardOf(req.params.canvasId)?.scope !== 'prowin') return res.status(404).json({ error: 'Kein proWIN-Board.' })
    await unmarkBoard(req.params.canvasId)
    res.json({ ok: true })
  })

  router.post('/api/reference-boards/team', async (req, res) => {
    const workspaceId = typeof req.body?.workspaceId === 'string' ? req.body.workspaceId : ''
    try {
      const board = await createTeamBoard(workspaceId, req.user!.id)
      res.json({ canvasId: board.canvasId })
    } catch (e) {
      fail(res, e)
    }
  })

  return router
}
