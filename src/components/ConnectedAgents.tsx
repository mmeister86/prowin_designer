import { useEffect, useState } from 'react'
import { api, errorMessage, type McpConnectionInfo } from '../lib/api'
import { timeAgo } from '../lib/time'
import { ConfirmDialog } from './ui/alert-dialog'
import { Button } from './ui/button'
import { Note } from './ui/note'
import { CardDescription, CardHeader, CardRow, CardTitle, SettingsCard } from './ui/card'
import { UnplugIcon } from './ui/icons'

/** The "Verbundene Agenten" card of /settings?pane=keys: the MCP clients this
 *  person approved over OAuth that still hold a live token, each with a
 *  Disconnect that deletes its tokens and consent for this account. */
export function ConnectedAgents() {
  const [connections, setConnections] = useState<McpConnectionInfo[] | null>(null)
  const [error, setError] = useState('')
  /* an in-app dialog: window.confirm is a silent "cancel" in the desktop shell */
  const [confirming, setConfirming] = useState<McpConnectionInfo | null>(null)

  useEffect(() => {
    api.listMcpConnections().then(setConnections, (e: unknown) => {
      console.error(e)
      setConnections([])
      setError(errorMessage(e, 'Deine verbundenen Agenten konnten nicht geladen werden'))
    })
  }, [])

  async function disconnect(connection: McpConnectionInfo) {
    setError('')
    try {
      await api.disconnectMcpClient(connection.clientId)
      setConnections((current) => current?.filter((c) => c.clientId !== connection.clientId) ?? null)
    } catch (e) {
      setError(errorMessage(e, 'Der Agent konnte nicht getrennt werden'))
    }
  }

  return (
    <SettingsCard>
      <CardHeader>
        <CardTitle>Verbundene Agenten</CardTitle>
        <CardDescription>
          Agenten, die Du im Browser angemeldet hast, etwa Claude Code, Codex oder Cursor. Jeder handelt in Deinem
          Namen, bis Du ihn trennst. Das Trennen meldet ihn sofort ab; danach kann er sich nur mit Deiner erneuten
          Zustimmung wieder verbinden.
        </CardDescription>
      </CardHeader>

      {error && (
        <CardRow>
          <Note tone="error">{error}</Note>
        </CardRow>
      )}

      {connections?.map((connection) => (
        <CardRow
          key={connection.clientId}
          label={connection.name}
          action={
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Trennen: ${connection.name}`}
              onClick={() => setConfirming(connection)}
            >
              <UnplugIcon /> Trennen
            </Button>
          }
        >
          <Note>
            verbunden {timeAgo(connection.connectedAt)} · zuletzt verwendet {timeAgo(connection.lastUsedAt)}
          </Note>
        </CardRow>
      ))}
      {connections && connections.length === 0 && (
        <CardRow label="Keine verbunden">
          <Note>Ein Agent erscheint hier, sobald Du ihn im Browser zugelassen hast.</Note>
        </CardRow>
      )}
      <ConfirmDialog
        open={!!confirming}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={`„${confirming?.name ?? ''}“ trennen?`}
        description="Seine Zugriffs- und Aktualisierungstokens werden sofort ungültig. Um ihn wieder zu nutzen, verbinde ihn neu und stimme erneut zu."
        confirmLabel="Agent trennen"
        destructive
        onConfirm={() => {
          const target = confirming
          setConfirming(null)
          if (target) void disconnect(target)
        }}
      />
    </SettingsCard>
  )
}
