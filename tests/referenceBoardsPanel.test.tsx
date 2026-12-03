// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ReferenceBoardsResponse } from '../shared/prowin/referenceBoards'

const mocks = vi.hoisted(() => ({ req: vi.fn() }))
vi.mock('../src/lib/api', async (importOriginal) => ({ ...(await importOriginal<object>()), req: mocks.req }))

const { ReferenceBoardsPanel } = await import('../src/prowin/ReferenceBoardsPanel')
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const frame = (id: string) => ({ id, name: `Frame ${id}`, width: 1080, height: 1920 })
const response = (o: Partial<ReferenceBoardsResponse> = {}): ReferenceBoardsResponse => ({
  boards: [
    { canvasId: 'mine', name: 'Mein Referenzboard', scope: 'personal', canEdit: true, frames: [frame('m1')] },
    {
      canvasId: 'team',
      name: 'Team-Referenzboard: Team Nord',
      scope: 'team',
      workspaceId: 'ws1',
      workspaceName: 'Team Nord',
      canEdit: false,
      frames: [frame('t1')],
    },
    { canvasId: 'pw', name: 'proWIN Kampagnen', scope: 'prowin', canEdit: false, frames: [frame('p1'), frame('p2')] },
  ],
  teamBoardCreatable: [],
  ...o,
})

let container: HTMLDivElement
let root: Root
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
const button = (label: string) => [...container.querySelectorAll('button')].find((b) => b.textContent?.includes(label))

async function mount(body: ReferenceBoardsResponse) {
  mocks.req.mockImplementation((url: string) =>
    url.startsWith('/api/reference-boards?') ? Promise.resolve(body) : Promise.resolve({ ok: true }),
  )
  await act(async () => root.render(<ReferenceBoardsPanel canvasId="c1" />))
  await flush()
}

beforeEach(() => {
  mocks.req.mockReset()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

it('renders the three sections in order with previews', async () => {
  await mount(response())
  const headings = [...container.querySelectorAll('h3')].map((h) => h.textContent)
  expect(headings).toEqual(['Meins', 'Team Nord', 'proWIN'])
  const srcs = [...container.querySelectorAll('img')].map((i) => i.getAttribute('src'))
  expect(srcs).toEqual([
    '/api/reference-boards/frames/m1.jpg',
    '/api/reference-boards/frames/t1.jpg',
    '/api/reference-boards/frames/p1.jpg',
    '/api/reference-boards/frames/p2.jpg',
  ])
  expect(mocks.req).toHaveBeenCalledWith('/api/reference-boards?canvasId=c1')
})

it('shows the open-board link only where canEdit', async () => {
  await mount(response())
  const links = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))
  expect(links).toEqual(['/c/mine'])
})

it('explains how to fill an empty personal board', async () => {
  await mount(
    response({
      boards: [{ canvasId: 'mine', name: 'Mein Referenzboard', scope: 'personal', canEdit: true, frames: [] }],
    }),
  )
  expect(container.textContent).toContain(
    'Zieh Bilder oder Entwürfe auf Dein Referenzboard, um den Stil des Agenten zu lenken.',
  )
})

it('creates a team board and reloads', async () => {
  await mount(response({ teamBoardCreatable: [{ workspaceId: 'ws2', name: 'Team Süd' }] }))
  await act(async () => button('Team-Referenzboard für Team Süd anlegen')!.click())
  await flush()
  expect(mocks.req).toHaveBeenCalledWith('/api/reference-boards/team', {
    method: 'POST',
    body: JSON.stringify({ workspaceId: 'ws2' }),
  })
  expect(mocks.req.mock.calls.filter(([u]) => String(u).startsWith('/api/reference-boards?'))).toHaveLength(2)
})

it('admin toggle marks the current canvas', async () => {
  await mount(response({ markable: { canvasId: 'c1', marked: false, eligible: true } }))
  const toggle = container.querySelector('[role="switch"]') as HTMLButtonElement
  expect(toggle.closest('label')?.textContent ?? container.textContent).toContain('Als proWIN-Referenzboard markieren')
  await act(async () => toggle.click())
  await flush()
  expect(mocks.req).toHaveBeenCalledWith('/api/reference-boards/prowin/c1', { method: 'PUT' })
})

it('enlarges a preview on click', async () => {
  await mount(response())
  await act(async () => (container.querySelector('img')!.closest('button') as HTMLButtonElement).click())
  await flush()
  expect(document.body.querySelector('img[src="/api/reference-boards/frames/m1.png"]')).not.toBeNull()
})
