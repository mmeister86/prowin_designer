import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { freePort, startServer, type Server } from './harness.ts'

/* Everything Vite writes to dist/assets carries a content hash, so the
   production server may let browsers keep it for good (upstream #871). The
   rest of dist keeps express.static's revalidated default. The server serves
   dist from its working directory, which the harness sets to the data dir. */

let server: Server

beforeAll(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'doop-test-'))
  mkdirSync(path.join(dir, 'dist', 'assets'), { recursive: true })
  writeFileSync(path.join(dir, 'dist', 'index.html'), '<!doctype html><title>app</title>')
  writeFileSync(path.join(dir, 'dist', 'assets', 'index-Abc123.js'), 'console.log(1)')
  writeFileSync(path.join(dir, 'dist', 'favicon.png'), 'png')
  server = await startServer(
    {
      PORT: String(await freePort()),
      NODE_ENV: 'production',
      BETTER_AUTH_SECRET: 'test-secret-at-least-32-chars-long-1234',
    },
    dir,
  )
}, 70_000)

afterAll(() => server?.stop())

describe('static files in production', () => {
  it('lets browsers keep hashed assets for a year without revalidating', async () => {
    const res = await fetch(`${server.base}/assets/index-Abc123.js`)
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
  })

  it('keeps revalidating the app shell and unhashed public files', async () => {
    for (const file of ['/', '/favicon.png']) {
      const res = await fetch(`${server.base}${file}`)
      expect(res.status, file).toBe(200)
      expect(res.headers.get('cache-control') ?? '', file).not.toContain('immutable')
    }
  })
})
