import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import sharp from 'sharp'
import { findBrowserPath, inspectFrame, renderFrame } from '../server/screenshot.ts'
import { reloadEnv } from '../server/env.ts'
import type { Frame } from '../shared/types.ts'

/* The agent verifies its work through these server renders. They must see what the
   person sees in the browser: the same frame CSP (external images blocked) and the
   instance's own image paths, including /ir/ image requests that redirect to /a/. */

const SIZE = 40

function frame(html: string): Frame {
  return {
    id: 'policy-frame',
    canvasId: 'policy-canvas',
    name: 'Policy',
    x: 0,
    y: 0,
    width: SIZE,
    height: SIZE,
    html,
    createdAt: 0,
    updatedAt: 0,
    updatedBy: 'test',
  }
}

describe.skipIf(!findBrowserPath())('server frame renders follow the browser frame policy', () => {
  let server: http.Server
  let origin: string
  let red: Buffer

  beforeAll(async () => {
    red = await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: '#ff0000' } })
      .png()
      .toBuffer()
    server = http.createServer((req, res) => {
      if (req.url === '/ir/00000000-0000-4000-8000-000000000000') {
        res.writeHead(302, { Location: '/a/red.png' })
        return void res.end()
      }
      if (req.url === '/a/red.png') {
        res.writeHead(200, { 'Content-Type': 'image/png' })
        return void res.end(red)
      }
      res.writeHead(404)
      res.end()
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    vi.stubEnv('BETTER_AUTH_URL', origin)
    reloadEnv()
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    reloadEnv()
    await new Promise((resolve) => server?.close(resolve))
  })

  it('blocks external images through the frame CSP, as the browser does', async () => {
    const html =
      '<!doctype html><html><head><title>loaded</title><script>' +
      "document.addEventListener('securitypolicyviolation', (e) => { if (e.effectiveDirective === 'img-src') document.title = 'csp-blocked' })" +
      '</script></head><body><img src="https://images.pexels.com/photos/1/pexels-photo-1.jpeg" alt=""></body></html>'
    const inspection = await inspectFrame(frame(html))
    expect(inspection.document.title).toBe('csp-blocked')
  }, 30_000)

  it('shows an image request URL that resolves to an instance asset', async () => {
    const html =
      '<!doctype html><html><body style="margin:0;background:#0000ff">' +
      `<img src="${origin}/ir/00000000-0000-4000-8000-000000000000" style="display:block;width:${SIZE}px;height:${SIZE}px" alt="">` +
      '</body></html>'
    const png = await renderFrame(frame(html))
    const { data } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
    expect([data[0], data[1], data[2]]).toEqual([255, 0, 0])
  }, 30_000)
})
