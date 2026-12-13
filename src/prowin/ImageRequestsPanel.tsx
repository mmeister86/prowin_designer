import { useState } from 'react'
import type { ImageRequest } from '../../shared/prowin/imageRequests'
import { imageRequestPath } from '../../shared/prowin/imageRequests'
import { timeAgo } from '../lib/time'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Callout } from '../components/ui/callout'
import { Progress } from '../components/ui/progress'
import {
  applyImageRequestEvent,
  cancelImageRequest,
  confirmImageRequest,
  imageRequestErrorText,
  useImageRequestSync,
  useImageRequests,
} from './imageRequests'

const ASPECT = { square: 'Quadrat', landscape: 'Querformat', portrait: 'Hochformat', story: 'Story 9:16' } as const

function RequestCard({ canvasId, request }: { canvasId: string; request: ImageRequest }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: typeof confirmImageRequest) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      applyImageRequestEvent(await action(canvasId, request.id))
    } catch (err) {
      setError(imageRequestErrorText(err))
    } finally {
      setBusy(false)
    }
  }

  const { status } = request
  return (
    <li className="flex flex-col gap-2 border-b border-line-soft px-4 py-3">
      <div className="flex items-center justify-between gap-2 text-caption text-ink-faint">
        <span className="truncate">
          {request.requestedBy} · {timeAgo(request.createdAt)}
        </span>
        <Badge tone="outline">{ASPECT[request.aspect]}</Badge>
      </div>
      <p className="text-body whitespace-pre-wrap text-ink">{request.prompt}</p>
      {status === 'running' && (
        <div className="flex flex-col gap-1">
          <Progress aria-label="Fortschritt" value={null} className="animate-pulse" />
          <span className="text-caption text-ink-soft">Wird generiert …</span>
        </div>
      )}
      {status === 'completed' && request.assetId && (
        <img
          src={`/a/${request.assetId}.${request.assetExt}`}
          alt={request.prompt}
          className="h-20 w-auto max-w-full self-start rounded-row object-cover shadow-ring"
        />
      )}
      {status === 'failed' && request.error && <Callout tone="error">{request.error}</Callout>}
      {status === 'failed' && (
        <span className="text-caption text-ink-faint">Erneutes Generieren verursacht erneut Kosten.</span>
      )}
      {status === 'cancelled' && <span className="text-caption text-ink-faint">Verworfen</span>}
      {error && <Callout tone="error">{error}</Callout>}
      <div className="flex items-center gap-2">
        {(status === 'pending' || status === 'failed') && (
          <Button variant="primary" size="sm" disabled={busy} onClick={() => void run(confirmImageRequest)}>
            {status === 'failed' ? 'Erneut generieren' : 'Generieren'}
          </Button>
        )}
        {(status === 'pending' || status === 'failed') && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run(cancelImageRequest)}>
            Verwerfen
          </Button>
        )}
        {status === 'completed' && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              void navigator.clipboard
                .writeText(`${window.location.origin}${imageRequestPath(request.id)}`)
                .catch((err: unknown) => console.error(err))
            }
          >
            Bild-URL kopieren
          </Button>
        )}
      </div>
    </li>
  )
}

export function ImageRequestsPanel({ canvasId }: { canvasId: string }) {
  useImageRequestSync(canvasId)
  const items = useImageRequests((s) => s.items)
  const visible = items.filter((r) => r.status !== 'cancelled')
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      <h2 className="px-4 pt-3 text-label font-medium text-ink">Bildanfragen</h2>
      <p className="px-4 pb-2 pt-1 text-caption text-ink-faint">
        Jede Generierung verursacht Kosten bei Magnific. Bilder für Deine Agent-Aufträge entstehen direkt, Anfragen
        externer KI-Agenten gibst Du hier frei. Persönliche Daten werden vor dem Senden entfernt.
      </p>
      {visible.length === 0 ? (
        <div className="px-4 py-6 text-center text-label text-ink-faint">Keine offenen Bildanfragen.</div>
      ) : (
        <ul>
          {visible.map((r) => (
            <RequestCard key={r.id} canvasId={canvasId} request={r} />
          ))}
        </ul>
      )}
      <p className="mt-auto px-4 py-3 text-caption text-ink-faint">Bilder erzeugt mit Magnific</p>
    </div>
  )
}
