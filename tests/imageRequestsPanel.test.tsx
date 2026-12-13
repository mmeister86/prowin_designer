// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Canvas } from '../shared/types'
import type { ImageRequest } from '../shared/prowin/imageRequests'

const mocks = vi.hoisted(() => ({ req: vi.fn() }))
vi.mock('../src/lib/api', async (importOriginal) => ({ ...(await importOriginal<object>()), req: mocks.req }))

const { ImageRequestsPanel } = await import('../src/prowin/ImageRequestsPanel')
const { useImageRequests, applyImageRequestEvent } = await import('../src/prowin/imageRequests')
const { useStore } = await import('../src/lib/store')
const { ApiError } = await import('../src/lib/api')
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const base: ImageRequest = {
  id: 'r1',
  canvasId: 'c1',
  requestedBy: 'Claude',
  prompt: 'Eine Tasse Tee auf Holz',
  aspect: 'landscape',
  status: 'pending',
  error: null,
  assetId: null,
  assetExt: null,
  confirmedAt: null,
  createdAt: Date.now(),
  updatedAt: Date.now(),
}
const make = (o: Partial<ImageRequest>): ImageRequest => ({ ...base, ...o })

let container: HTMLDivElement
let root: Root
const flush = () => act(async () => void (await Promise.resolve()))
const button = (label: string) => [...container.querySelectorAll('button')].find((b) => b.textContent?.includes(label))

async function mount(items: ImageRequest[]) {
  mocks.req.mockImplementation((url: string) =>
    url.endsWith('/image-requests') ? Promise.resolve(items) : new Promise(() => {}),
  )
  await act(async () => root.render(<ImageRequestsPanel canvasId="c1" />))
  await flush()
}

beforeEach(() => {
  mocks.req.mockReset()
  useImageRequests.setState({ canvasId: null, items: [], reloads: {} })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

it('shows the empty state and the cost hint', async () => {
  await mount([])
  expect(container.textContent).toContain('Keine offenen Bildanfragen.')
  expect(container.textContent).toContain(
    'Jede Generierung verursacht Kosten bei Magnific. Bilder für Deine Agent-Aufträge entstehen direkt, Anfragen externer KI-Agenten gibst Du hier frei. Persönliche Daten werden vor dem Senden entfernt.',
  )
  expect(container.textContent).toContain('Bilder erzeugt mit Magnific')
})

it('renders each status', async () => {
  await mount([
    make({ id: 'a', status: 'pending' }),
    make({ id: 'b', status: 'running', prompt: 'läuft' }),
    make({ id: 'c', status: 'completed', prompt: 'fertig', assetId: 'as1', assetExt: 'png' }),
    make({ id: 'd', status: 'failed', prompt: 'kaputt', error: 'Das Bild konnte nicht erzeugt werden.' }),
  ])
  const t = container.textContent ?? ''
  expect(t).toContain('Eine Tasse Tee auf Holz')
  expect(t).toContain('Querformat')
  expect(t).toContain('Claude')
  expect(button('Generieren')).toBeTruthy()
  expect(button('Verwerfen')).toBeTruthy()
  expect(t).toContain('Wird generiert')
  expect(container.querySelector('img')?.getAttribute('src')).toBe('/a/as1.png')
  expect(button('Bild-URL kopieren')).toBeTruthy()
  expect(t).toContain('Das Bild konnte nicht erzeugt werden.')
  expect(button('Erneut generieren')).toBeTruthy()
  expect(t).toContain('Erneutes Generieren verursacht erneut Kosten.')
})

it('confirms exactly once and disables the button while the request runs', async () => {
  await mount([make({})])
  mocks.req.mockClear()
  mocks.req.mockImplementation(() => new Promise(() => {}))
  const b = button('Generieren')!
  await act(async () => b.click())
  await act(async () => b.click())
  expect(mocks.req).toHaveBeenCalledTimes(1)
  expect(mocks.req.mock.calls[0]![0]).toBe('/api/canvases/c1/image-requests/r1/confirm')
  expect(mocks.req.mock.calls[0]![1]).toMatchObject({ method: 'POST' })
  expect(button('Generieren')!.disabled).toBe(true)
})

it('cancels a request', async () => {
  await mount([make({})])
  mocks.req.mockClear()
  mocks.req.mockResolvedValue(make({ status: 'cancelled' }))
  await act(async () => button('Verwerfen')!.click())
  expect(mocks.req).toHaveBeenCalledWith(
    '/api/canvases/c1/image-requests/r1/cancel',
    expect.objectContaining({ method: 'POST' }),
  )
})

it('shows the server error text on a limit response', async () => {
  await mount([make({})])
  mocks.req.mockRejectedValue(new ApiError(429, JSON.stringify({ error: 'Das Tageslimit ist erreicht.' })))
  await act(async () => button('Generieren')!.click())
  await flush()
  expect(container.textContent).toContain('Das Tageslimit ist erreicht.')
  expect(button('Generieren')!.disabled).toBe(false)
})

it('a room event updates the list', async () => {
  await mount([])
  await act(async () => applyImageRequestEvent(make({ id: 'new', prompt: 'Neu per Event' })))
  expect(container.textContent).toContain('Neu per Event')
  await act(async () => applyImageRequestEvent(make({ id: 'new', prompt: 'Neu per Event', status: 'running' })))
  expect(container.textContent).toContain('Wird generiert')
})

it('copies the absolute image URL', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  await mount([make({ status: 'completed', assetId: 'as1', assetExt: 'png' })])
  await act(async () => button('Bild-URL kopieren')!.click())
  expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/ir/r1`)
})

it('completion bumps the reload token of frames embedding the request', async () => {
  useStore.setState({
    canvas: {
      id: 'c1',
      pages: [],
      frames: [
        { id: 'f1', html: '<img src="/ir/r1">' },
        { id: 'f2', html: '<p>x</p>' },
      ],
    } as unknown as Canvas,
  })
  applyImageRequestEvent(make({ status: 'running' }))
  expect(useImageRequests.getState().reloads).toEqual({})
  applyImageRequestEvent(make({ status: 'completed', assetId: 'a', assetExt: 'png' }))
  expect(useImageRequests.getState().reloads).toEqual({ f1: 1 })
})
