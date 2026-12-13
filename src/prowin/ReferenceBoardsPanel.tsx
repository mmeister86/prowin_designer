import { useCallback, useEffect, useState } from 'react'
import type {
  ReferenceBoardFrameSummary,
  ReferenceBoardSummary,
  ReferenceBoardsResponse,
} from '../../shared/prowin/referenceBoards'
import { Button } from '../components/ui/button'
import { Callout } from '../components/ui/callout'
import { Modal, ModalTitle } from '../components/ui/modal'
import { Pressable } from '../components/ui/pressable'
import { Switch } from '../components/ui/switch'
import {
  createTeamBoard,
  fullUrl,
  loadReferenceBoards,
  referenceBoardErrorText,
  setProwinMark,
  thumbUrl,
} from './referenceBoards'

/* The "Referenzen" tab: a read-only gallery of the reference boards the agent uses as style source
   for this person (own board, team boards, proWIN). Boards open only for those who maintain them. */

const title = (board: ReferenceBoardSummary) =>
  board.scope === 'personal' ? 'Meins' : board.scope === 'team' ? (board.workspaceName ?? 'Team') : 'proWIN'

function BoardSection({
  board,
  onOpen,
}: {
  board: ReferenceBoardSummary
  onOpen: (frame: ReferenceBoardFrameSummary) => void
}) {
  return (
    <section className="px-4 pb-4">
      <div className="flex h-8 items-center gap-2">
        <h3 className="flex-1 truncate text-label font-medium text-ink">{title(board)}</h3>
        {board.canEdit && (
          <a href={`/c/${board.canvasId}`} className="text-caption text-ink-soft underline-offset-4 hover:underline">
            Board öffnen
          </a>
        )}
      </div>
      {board.frames.length === 0 ? (
        <p className="text-caption text-ink-faint">
          {board.scope === 'personal'
            ? 'Zieh Bilder oder Entwürfe auf Dein Referenzboard, um den Stil des Agenten zu lenken.'
            : 'Noch keine Referenzen.'}
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {board.frames.map((f) => (
            <li key={f.id}>
              <Pressable
                className="block w-full overflow-hidden rounded-row bg-paper-deep shadow-ring"
                title={f.name}
                aria-label={`${f.name} vergrößern`}
                onClick={() => onOpen(f)}
              >
                <img src={thumbUrl(f.id)} alt="" loading="lazy" className="aspect-[3/4] w-full object-cover" />
              </Pressable>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function ReferenceBoardsPanel({ canvasId }: { canvasId: string }) {
  const [data, setData] = useState<ReferenceBoardsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<ReferenceBoardFrameSummary | null>(null)

  const reload = useCallback(async () => {
    try {
      setData(await loadReferenceBoards(canvasId))
      setError(null)
    } catch (e) {
      setError(referenceBoardErrorText(e))
    }
  }, [canvasId])

  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect -- loads the gallery from the server (external system)
    void reload()
  }, [reload])

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await action()
      await reload()
    } catch (e) {
      setError(referenceBoardErrorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      <h2 className="px-4 pt-3 text-label font-medium text-ink">Referenzen</h2>
      <p className="px-4 pb-2 pt-1 text-caption text-ink-faint">
        Der Agent nimmt diese Boards als Stilvorlage für Deine Aufträge. Dein eigenes Material hat Vorrang vor Team und
        proWIN. Niemand sonst sieht Dein Board.
      </p>
      {error && (
        <Callout tone="error" className="mx-4 mb-2">
          {error}
        </Callout>
      )}
      {data?.markable?.eligible && (
        <label className="mx-4 mb-3 flex items-center gap-2 text-label text-ink">
          <Switch
            size="sm"
            checked={data.markable.marked}
            disabled={busy}
            onCheckedChange={(on) => void run(() => setProwinMark(canvasId, on))}
          />
          Als proWIN-Referenzboard markieren
        </label>
      )}
      {data?.boards.map((board) => (
        <BoardSection key={board.canvasId} board={board} onOpen={setOpen} />
      ))}
      {data?.teamBoardCreatable.map((ws) => (
        <div key={ws.workspaceId} className="px-4 pb-3">
          <Button size="sm" disabled={busy} onClick={() => void run(() => createTeamBoard(ws.workspaceId))}>
            Team-Referenzboard für {ws.name} anlegen
          </Button>
        </div>
      ))}
      {open && (
        <Modal size="lg" onClose={() => setOpen(null)}>
          <ModalTitle>{open.name}</ModalTitle>
          <img src={fullUrl(open.id)} alt={open.name} className="mt-3 max-h-[70vh] w-full object-contain" />
        </Modal>
      )}
    </div>
  )
}
