import express from 'express'
import { env } from '../env.ts'
import { hasDurableCanvasAccess } from '../access.ts'
import type { Canvas } from '../../shared/types.ts'
import {
  ImageRequestError,
  cancelImageRequest,
  confirmImageRequest,
  getImageRequest,
  listImageRequests,
} from './imageRequests.ts'

/* Image request routes. Confirm and cancel are browser-session only (spec E-3). */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/* Same trust as better-auth (server/auth.ts trustedOrigins): in production BETTER_AUTH_URL plus
   TRUSTED_ORIGINS. In development the Vite dev server (another port, or a LAN host) proxies /api without
   changeOrigin, so the browser's Origin matches the Host the server sees; accept exactly that. */
function originAllowed(req: express.Request): boolean {
  const origin = req.get('origin')
  if (!origin) return false
  if (env.isProduction) return [env.BETTER_AUTH_URL, ...env.TRUSTED_ORIGINS].some((o) => new URL(o).origin === origin)
  if (new URL(env.BETTER_AUTH_URL).origin === origin) return true
  try {
    return new URL(origin).host === req.get('host')
  } catch {
    return false
  }
}

export interface ImageRequestRouterDeps {
  /** writes the error response itself and returns null, like server/index.ts requireCanvas */
  requireCanvas: (req: express.Request, res: express.Response, canvasId: string) => Canvas | null
}

/** Which statuses show which placeholder text. */
const PLACEHOLDER: Record<string, string> = {
  pending: 'Bild wartet auf Freigabe',
  running: 'Bild wird erzeugt',
  failed: 'Bild konnte nicht erzeugt werden',
  cancelled: 'Bildanfrage verworfen',
}
const SIZE: Record<string, [number, number]> = {
  square: [1024, 1024],
  landscape: [1536, 1024],
  portrait: [1024, 1536],
  story: [864, 1536],
}

function placeholderSvg(status: string, aspect: string): string {
  const [w, h] = SIZE[aspect] ?? SIZE.square!
  const text = PLACEHOLDER[status] ?? PLACEHOLDER.pending!
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">` +
    `<rect width="${w}" height="${h}" fill="#eceff1"/>` +
    `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" dominant-baseline="middle" ` +
    `font-family="sans-serif" font-size="${Math.round(Math.min(w, h) / 20)}" fill="#5f6b73">${text}</text></svg>`
  )
}

/** Only a browser session may spend money: no Authorization header (bearer, agent key, MCP OAuth),
 *  a session cookie, and an Origin equal to this instance. /api itself authenticates by cookie only. */
function browserSessionOnly(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ok = !req.headers.authorization && !!req.headers.cookie && originAllowed(req)
  if (!ok) return void res.status(403).json({ error: 'Bildanfragen können nur im Browser freigegeben werden.' })
  next()
}

export function createImageRequestRouter({ requireCanvas }: ImageRequestRouterDeps): express.Router {
  const router = express.Router()
  const handle =
    (fn: (req: express.Request, res: express.Response) => Promise<void>): express.RequestHandler =>
    (req, res, next) => {
      fn(req, res).catch((err: unknown) => {
        if (err instanceof ImageRequestError) return void res.status(err.status).json({ error: err.message })
        next(err)
      })
    }

  router.get(
    '/api/canvases/:id/image-requests',
    handle(async (req, res) => {
      if (!requireCanvas(req, res, req.params.id!)) return
      res.json(await listImageRequests(req.params.id!))
    }),
  )

  router.post(
    '/api/canvases/:id/image-requests/:rid/confirm',
    browserSessionOnly,
    handle(async (req, res) => {
      const canvas = requireCanvas(req, res, req.params.id!)
      if (!canvas) return
      const { id, name } = req.user!
      /* paid generation needs durable access (owner, members, workspace), not just a share link */
      if (!hasDurableCanvasAccess(id, canvas))
        return void res
          .status(403)
          .json({ error: 'Nur Mitglieder dieser Arbeitsfläche können kostenpflichtige Bilder freigeben.' })
      res.status(202).json(await confirmImageRequest(req.params.id!, req.params.rid!, { id, name }))
    }),
  )

  router.post(
    '/api/canvases/:id/image-requests/:rid/cancel',
    browserSessionOnly,
    handle(async (req, res) => {
      if (!requireCanvas(req, res, req.params.id!)) return
      res.json(await cancelImageRequest(req.params.id!, req.params.rid!))
    }),
  )

  /* public and unguessable, like /a/: the stable URL agents embed in frames */
  router.get(
    '/ir/:rid',
    handle(async (req, res) => {
      const rid = req.params.rid!
      const row = UUID.test(rid) ? await getImageRequest(rid) : undefined
      if (!row) return void res.status(404).end()
      res.set('Cache-Control', 'no-store')
      res.set('X-Content-Type-Options', 'nosniff')
      if (row.status === 'completed' && row.assetId && row.assetExt) {
        return void res.redirect(302, `/a/${row.assetId}.${row.assetExt}`)
      }
      res.set('Content-Type', 'image/svg+xml')
      res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'")
      res.send(placeholderSvg(row.status, row.aspect))
    }),
  )

  return router
}
