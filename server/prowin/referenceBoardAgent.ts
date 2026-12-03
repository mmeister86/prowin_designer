import { env } from '../env.ts'
import { store } from '../store.ts'
import { renderFrame } from '../screenshot.ts'
import type { Frame } from '../../shared/types.ts'
import { redactPii } from './redact.ts'
import { boardOf, canSeeBoard, visibleBoards, type ReferenceBoardRecord } from './referenceBoards.ts'

/* What the Resident agent gets from reference boards (spec: "Was der Resident-Agent bekommt").
   Boards are read live on every call, and visibility is checked on every call, for the person who
   gave the task (requesterId). Board material is a style source; only image-only frames on the
   requester's own personal board may be embedded, so only those carry an asset URL. */

export const REFERENCES_PER_SHEET = 12
const SHEET_WIDTH = 1600
const SHEET_COLUMNS = 4
const SHEET_PAD = 32
const SHEET_GAP = 24
const CELL_IMAGE_HEIGHT = 420
const CELL_HEIGHT = CELL_IMAGE_HEIGHT + 56
const MAX_HTML_CHARS = 30_000
const MASK = '[style reference image]'

/* /a/<id>.<ext>, relative or absolute (the instance origin) */
const ASSET_URL = /(?:https?:\/\/[^\s"'()<>]+)?\/a\/[A-Za-z0-9_-]+\.[A-Za-z0-9]+/g

export const BROWSE_REFERENCES_DESCRIPTION =
  'See the reference boards that apply to this task as ONE contact sheet image with numbered thumbnails (your own board first, then your team, then proWIN), plus a numbered list of frame ids. Call it before designing, pick the 1-3 references that fit the brief best, and open them with get_reference (frame_id). Board material is a style source: match palette, typography, composition and spacing. Only frames listed with "reuse:" may be embedded, with exactly that URL. 12 frames per page; pass page for more.'

export interface BoardFrame {
  frame: Frame
  board: ReferenceBoardRecord
  boardName: string
}

/** Frames of every board the requester may see, in board priority order (personal, team, proWIN). */
export function boardFramesFor(requesterId: string | undefined): BoardFrame[] {
  return visibleBoards(requesterId).flatMap((board) => {
    const canvas = store.getCanvas(board.canvasId)
    if (!canvas) return []
    const boardName = redactPii(canvas.name)
    return canvas.frames.filter((f) => !f.demo && !f.hidden).map((frame) => ({ frame, board, boardName }))
  })
}

export function referenceBoardKickoff(requesterId: string | undefined): string {
  const frames = boardFramesFor(requesterId)
  if (frames.length === 0) return ''
  const counts = new Map<string, { name: string; scope: string; n: number }>()
  for (const { board, boardName } of frames) {
    const entry = counts.get(board.canvasId) ?? { name: boardName, scope: board.scope, n: 0 }
    entry.n++
    counts.set(board.canvasId, entry)
  }
  const lines = [...counts.values()].map((b) => `- ${b.name} (${b.scope}, ${b.n} frame${b.n === 1 ? '' : 's'})`)
  return (
    `\n\nReference boards (style sources):\n${lines.join('\n')}\n` +
    `Before designing, call browse_references, pick the references that fit the brief and open them with get_reference (frame_id). ` +
    `Priority: DESIGN-prowin.md comes first, then this canvas's pinned references, then the boards (personal before team before proWIN). ` +
    `Board frames are style references only: match their palette, typography, composition and spacing, but do not copy their images, logos or text. ` +
    `Only frames that browse_references lists with "reuse:" may be embedded, with exactly that URL.`
  )
}

function assetPaths(html: string): string[] {
  return [...new Set([...html.matchAll(ASSET_URL)].map((m) => m[0].slice(m[0].indexOf('/a/'))))]
}

/** An image-only frame (one image, no visible text) → the absolute URL of its single asset. */
export function reusableAssetUrl(html: string): string | null {
  const text = html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim()
  if (text) return null
  if ((html.match(/<img\b/gi) ?? []).length > 1) return null
  const paths = assetPaths(html)
  return paths.length === 1 ? `${env.BETTER_AUTH_URL}${paths[0]}` : null
}

export function maskAssetUrls(html: string): string {
  return html.replace(ASSET_URL, MASK)
}

function reuseUrl(entry: BoardFrame, requesterId: string | undefined): string | null {
  if (entry.board.scope !== 'personal' || !requesterId) return null
  if (store.getCanvas(entry.board.canvasId)?.ownerId !== requesterId) return null
  return reusableAssetUrl(entry.frame.html ?? '')
}

const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/* Contact-sheet thumbnails are rendered from REDACTED frame HTML (the stored dashboard thumbnails
   show the original text), cached per frame version; a cached render only ever holds redaction tokens. */
const THUMB_WIDTH = 360
const THUMB_CACHE_MAX = 200
const thumbCache = new Map<string, Promise<string>>()

function thumbDataUri(frame: Frame, redact: (html: string) => string): Promise<string> {
  const key = `${frame.id}:${frame.updatedAt}`
  const cached = thumbCache.get(key)
  if (cached) return cached
  const job = renderFrame({ ...frame, html: redact(frame.html ?? '') }, Math.min(1, THUMB_WIDTH / frame.width), {
    type: 'jpeg',
    quality: 70,
    maxHeight: Math.min(frame.height, 2400),
  })
    .then((buf) => `data:image/jpeg;base64,${buf.toString('base64')}`)
    .catch(() => {
      thumbCache.delete(key)
      return ''
    })
  if (thumbCache.size >= THUMB_CACHE_MAX) thumbCache.delete(thumbCache.keys().next().value!)
  thumbCache.set(key, job)
  return job
}

/** One page of the contact sheet: a synthetic frame to render plus the numbered list. */
export async function contactSheet(
  requesterId: string | undefined,
  page: number,
  redact: (html: string) => string,
): Promise<{ frame: Frame; text: string } | { error: string }> {
  const all = boardFramesFor(requesterId)
  if (all.length === 0) return { error: 'No reference boards with frames apply to this task.' }
  const pages = Math.ceil(all.length / REFERENCES_PER_SHEET)
  const p = Number.isInteger(page) && page >= 1 ? page : 1
  if (p > pages)
    return { error: `page ${p} does not exist: the reference boards fill ${pages} page${pages === 1 ? '' : 's'}.` }
  const start = (p - 1) * REFERENCES_PER_SHEET
  const slice = all.slice(start, start + REFERENCES_PER_SHEET)
  const images = await Promise.all(slice.map((e) => thumbDataUri(e.frame, redact)))
  const cells = slice
    .map((e, i) => {
      const n = start + i + 1
      const img = images[i] ? `<img src="${images[i]}" alt="">` : '<div class="none">no preview</div>'
      return `<figure><div class="shot">${img}<b>${n}</b></div><figcaption>${escape(redactPii(e.frame.name))} · ${escape(e.boardName)}</figcaption></figure>`
    })
    .join('')
  const rows = Math.ceil(slice.length / SHEET_COLUMNS)
  const height = SHEET_PAD * 2 + rows * CELL_HEIGHT + (rows - 1) * SHEET_GAP
  const html =
    `<style>body{margin:0;background:#f4f4f4;font:500 18px/1.3 system-ui,sans-serif;color:#111}` +
    `.grid{display:grid;grid-template-columns:repeat(${SHEET_COLUMNS},1fr);gap:${SHEET_GAP}px;padding:${SHEET_PAD}px}` +
    `figure{margin:0;height:${CELL_HEIGHT}px}.shot{position:relative;height:${CELL_IMAGE_HEIGHT}px;background:#fff;display:flex;align-items:center;justify-content:center}` +
    `.shot img{max-width:100%;max-height:100%;object-fit:contain}.shot b{position:absolute;left:8px;top:8px;background:#111;color:#fff;border-radius:16px;padding:2px 10px;font-size:22px}` +
    `figcaption{margin-top:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.none{color:#999}</style>` +
    `<div class="grid">${cells}</div>`
  const now = Date.now()
  const frame: Frame = {
    id: `reference-sheet-${p}`,
    canvasId: slice[0]!.board.canvasId,
    name: `Reference boards, page ${p}`,
    x: 0,
    y: 0,
    width: SHEET_WIDTH,
    height,
    html,
    createdAt: now,
    updatedAt: now,
    updatedBy: 'system',
  }
  const list = slice.map((e, i) => {
    const reuse = reuseUrl(e, requesterId)
    return `#${start + i + 1} ${e.frame.id} "${redactPii(e.frame.name)}" — ${e.boardName} (${e.board.scope})${reuse ? ` reuse: ${reuse}` : ''}`
  })
  const text =
    `Reference contact sheet, page ${p} of ${pages} (${all.length} frames). The numbers match the image.\n` +
    `${list.join('\n')}\n` +
    `Open a reference with get_reference (frame_id). Everything without "reuse:" is a style reference only.`
  return { frame, text }
}

/** A live board frame for get_reference, re-checked against the requester on every call. */
export function boardReference(
  requesterId: string | undefined,
  frameId: string,
  redact: (html: string) => string,
): { frame: Frame; text: string } | { error: string } {
  const frame = store.getFrame(frameId)
  const board = frame ? boardOf(frame.canvasId) : undefined
  const visible = board && (requesterId ? canSeeBoard(requesterId, board) : board.scope === 'prowin')
  if (!frame || !board || !visible || frame.demo)
    return { error: `no reference board frame ${frameId} for this task — call browse_references for the list` }
  const boardName = redactPii(store.getCanvas(board.canvasId)?.name ?? '')
  const redacted = redact(frame.html ?? '')
  const reuse = reuseUrl({ frame, board, boardName }, requesterId)
  const shown = reuse ? redacted : maskAssetUrls(redacted)
  const truncated = shown.length > MAX_HTML_CHARS
  const usage = reuse
    ? `Your own image: you may embed it with exactly this URL: ${reuse}`
    : 'Style reference only: match its palette, typography, composition and spacing; do not copy its images, logos or text.'
  const text =
    `"${redactPii(frame.name)}" from ${boardName} (${board.scope}, ${Math.round(frame.width)}x${Math.round(frame.height)}). ${usage}\n\n` +
    `HTML${truncated ? ` (first ${MAX_HTML_CHARS} of ${shown.length} characters)` : ''}:\n${shown.slice(0, MAX_HTML_CHARS)}`
  return { frame: { ...frame, html: redacted }, text }
}
