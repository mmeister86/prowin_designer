import { useEffect } from 'react'
import { create } from 'zustand'
import { imageRequestPath, type ImageRequest } from '../../shared/prowin/imageRequests'
import { ApiError, req } from '../lib/api'
import { useStore } from '../lib/store'

/* Client state of the image-request confirmation flow (spec M5 § 5, E-2). Kept out of the core
   store: the room dispatches `image_request` events here, and Stage reads `reloads` to remount
   frames whose image just finished. */

interface ImageRequestState {
  canvasId: string | null
  items: ImageRequest[]
  /** frameId -> bump counter; part of the FrameView key so a finished image remounts the frame */
  reloads: Record<string, number>
}

export const useImageRequests = create<ImageRequestState>(() => ({ canvasId: null, items: [], reloads: {} }))

const sorted = (items: ImageRequest[]) => [...items].sort((a, b) => b.createdAt - a.createdAt)

export function applyImageRequestEvent(request: ImageRequest): void {
  const { canvasId, items, reloads } = useImageRequests.getState()
  if (canvasId && request.canvasId !== canvasId) return
  const previous = items.find((r) => r.id === request.id)
  const next = sorted([request, ...items.filter((r) => r.id !== request.id)])
  let nextReloads = reloads
  if (request.status === 'completed' && previous?.status !== 'completed') {
    const path = imageRequestPath(request.id)
    nextReloads = { ...reloads }
    for (const f of useStore.getState().canvas?.frames ?? []) {
      if (f.html.includes(path)) nextReloads[f.id] = (nextReloads[f.id] ?? 0) + 1
    }
  }
  useImageRequests.setState({ items: next, reloads: nextReloads })
}

const base = (canvasId: string) => `/api/canvases/${encodeURIComponent(canvasId)}/image-requests`

export async function loadImageRequests(canvasId: string): Promise<void> {
  const list = await req<ImageRequest[]>(base(canvasId))
  if (useImageRequests.getState().canvasId !== canvasId) return
  /* events that arrived while loading are newer than the list */
  const seen = new Set(useImageRequests.getState().items.map((r) => r.id))
  useImageRequests.setState((s) => ({ items: sorted([...s.items, ...list.filter((r) => !seen.has(r.id))]) }))
}

/** Load the canvas's requests once per canvas; mounted wherever the count or the panel shows. */
export function useImageRequestSync(canvasId: string | undefined): void {
  useEffect(() => {
    if (!canvasId) return
    if (useImageRequests.getState().canvasId !== canvasId) useImageRequests.setState({ canvasId, items: [] })
    loadImageRequests(canvasId).catch((err) => console.error(err))
  }, [canvasId])
}

/** Requests waiting for a human or in flight: what the badge counts. */
export function useOpenImageRequestCount(): number {
  return useImageRequests((s) => s.items.filter((r) => r.status === 'pending' || r.status === 'running').length)
}

export const confirmImageRequest = (canvasId: string, id: string) =>
  req<ImageRequest>(`${base(canvasId)}/${id}/confirm`, { method: 'POST' })
export const cancelImageRequest = (canvasId: string, id: string) =>
  req<ImageRequest>(`${base(canvasId)}/${id}/cancel`, { method: 'POST' })

/** The server's fixed German text when it sent one. */
export function imageRequestErrorText(err: unknown): string {
  if (err instanceof ApiError && typeof err.body.error === 'string') return err.body.error
  return 'Die Anfrage ist fehlgeschlagen. Bitte versuche es erneut.'
}
