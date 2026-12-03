import type { ReferenceBoardsResponse } from '../../shared/prowin/referenceBoards'
import { ApiError, req } from '../lib/api'

/* Client calls for the reference board gallery (server/prowin/referenceBoardRoutes.ts). */

export const loadReferenceBoards = (canvasId: string) =>
  req<ReferenceBoardsResponse>(`/api/reference-boards?canvasId=${encodeURIComponent(canvasId)}`)

export const createTeamBoard = (workspaceId: string) =>
  req<{ canvasId: string }>('/api/reference-boards/team', { method: 'POST', body: JSON.stringify({ workspaceId }) })

export const setProwinMark = (canvasId: string, marked: boolean) =>
  req<unknown>(`/api/reference-boards/prowin/${encodeURIComponent(canvasId)}`, { method: marked ? 'PUT' : 'DELETE' })

export const thumbUrl = (frameId: string) => `/api/reference-boards/frames/${encodeURIComponent(frameId)}.jpg`
export const fullUrl = (frameId: string) => `/api/reference-boards/frames/${encodeURIComponent(frameId)}.png`

export function referenceBoardErrorText(e: unknown): string {
  const message = e instanceof ApiError ? e.body?.error : undefined
  return typeof message === 'string' ? message : 'Das hat nicht geklappt. Bitte versuche es erneut.'
}
