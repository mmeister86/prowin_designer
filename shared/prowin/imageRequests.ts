/* Image requests (spec M5 § 4): an agent asks for an image, a human confirms it
   in the browser, and only then does the server send the paid request. */

export const IMAGE_REQUEST_STATUSES = ['pending', 'running', 'completed', 'failed', 'cancelled'] as const
export type ImageRequestStatus = (typeof IMAGE_REQUEST_STATUSES)[number]

/** What clients see; no owner or confirming user ids, no provider text. */
export interface ImageRequest {
  id: string
  canvasId: string
  /** display name of the agent or person who asked */
  requestedBy: string
  /** the filtered prompt exactly as it will be sent */
  prompt: string
  aspect: 'square' | 'landscape' | 'portrait' | 'story'
  status: ImageRequestStatus
  /** fixed German text, set when status is failed */
  error: string | null
  assetId: string | null
  assetExt: string | null
  confirmedAt: number | null
  createdAt: number
  updatedAt: number
}

/** Stable, embeddable path of a request's image: placeholder until completed. */
export function imageRequestPath(id: string): string {
  return `/ir/${id}`
}
