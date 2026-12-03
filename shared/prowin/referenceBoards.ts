/* Reference boards (proWIN style sources): shared between the gallery routes and the client. */

export type ReferenceBoardScope = 'prowin' | 'team' | 'personal'

export interface ReferenceBoardFrameSummary {
  id: string
  name: string
  width: number
  height: number
}

export interface ReferenceBoardSummary {
  canvasId: string
  name: string
  scope: ReferenceBoardScope
  workspaceId?: string
  workspaceName?: string
  canEdit: boolean
  frames: ReferenceBoardFrameSummary[]
}

export interface ReferenceBoardsResponse {
  boards: ReferenceBoardSummary[]
  /** workspaces where the viewer is owner/creator and no team board exists yet */
  teamBoardCreatable: { workspaceId: string; name: string }[]
  /** present when ?canvasId= was given and the viewer is an admin who owns that canvas */
  markable?: { canvasId: string; marked: boolean; eligible: boolean }
}

export const SHARE_BLOCKED = 'Referenzboards lassen sich nicht teilen.'
