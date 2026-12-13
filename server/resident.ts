import { withUserPermissions } from './prowin/permissions.ts'
import { FORMAT_PRESETS, type FormatPresetId } from '../shared/prowin/formats.ts'
import { PROWIN_BRAND_PROMPT } from './prowin/brand.ts'
import { createRedactionSession, redactPii } from './prowin/redact.ts'
import {
  BROWSE_REFERENCES_DESCRIPTION,
  boardReference,
  contactSheet,
  referenceBoardKickoff,
} from './prowin/referenceBoardAgent.ts'
import { env } from './env.ts'
import type Anthropic from '@anthropic-ai/sdk'
import { store } from './store.ts'
import { ModelAuthError, ModelUnavailableError, pickModel } from './agentModel.ts'
import { RESIDENT_TASK_LIMIT } from './allowance.ts'
import { prepareServerWork } from './residentAdmission.ts'
import * as persist from './db/persist.ts'
import * as actions from './actions.ts'
import { inspectFrame, renderFrame } from './screenshot.ts'
import { AGENT_ROLES, DEFAULT_ROLE_ID, roleById, roleByAgentName, roleName } from '../shared/agents.ts'
import type { AgentRole } from '../shared/agents.ts'
import * as imageSearch from './imageSearch.ts'
import * as imageGen from './imageGen.ts'
import { requestImageForAgent } from './prowin/imageRequestTool.ts'
import { waitForImageRequestsIn } from './prowin/imageRequests.ts'
import { PROWIN_DESIGN_QUALITY, PROWIN_LAYOUT_CRAFT } from './prowin/layoutCraft.ts'
import { designCheckOpen, designCheckText, earlierDrafts, openFindingsNudge } from './prowin/designCheck.ts'
import * as agentImages from './prowin/agentImages.ts'
import * as backgrounds from './backgrounds.ts'
import { DESIGN_BRIEF, SAFE_ZONE_GUIDE, TEMPLATE_GUIDE } from './guide.ts'
import { describeSafeZone } from '../shared/prowin/safeZones.ts'
import { OPTIONAL_FEATURES } from '../shared/prowin/features.ts'
import { describeInspiration, INSPIRATION_USAGE_NOTE, searchInspiration } from './inspiration.ts'
import type { Actor, AgentTask, Canvas, ElementComment, Frame } from '../shared/types.ts'
import { canvasPages, framePageId, pageFrames } from '../shared/pages.ts'
import { isCanvasComment } from '../shared/comments.ts'
import { executeGuardedBatch } from './guardedBatch.ts'
import { retryModelTurn } from './modelTurnRetry.ts'

/**
 * The resident design team: a server-side model tool loop, run once per
 * agent role that has work waiting. Doop builds; the specialists (UX, copy,
 * brand, accessibility, polish) each own one pass. A board card names an
 * ordered pipeline of roles and moves down it one stage at a time, so a
 * single card can go design → copy → brand → a11y without a human in between.
 *
 * Everything each agent does flows through the same actions the MCP tools
 * use, so users see the full show: presence, set_status in the working-now
 * strip, a task in the panel, and edits playing back through the reveal.
 *
 * Which model each run uses is server/agentModel.ts's decision: the server
 * tier (Requesty EU by default, selected via
 * DOOP_AGENT_PROVIDER) covers the metered tasks. Eligible Creator/Admin accounts
 * can opt into Local Agent. Missing configuration leaves work queued.
 */

const MAX_TURNS = 24
/* a redesign card delivers an audit doc plus TWO draft frames in one run */
const MAX_REDESIGN_TURNS = 40
/* a sweep hands a card down its pipeline in place; the cap is a backstop
   against a card that somehow keeps requeueing itself */
const MAX_SWEEP_RUNS = 24
const LARGE_HTML_CHARS = 60_000
const MAX_HTML_READ_CHARS = 30_000
const MAX_REWRITE_CHUNK_CHARS = 12_000
const MAX_REWRITE_CHARS = 100_000

/* one run per canvas at a time; feedback arriving mid-run queues a re-run */
const running = new Set<string>()
const queued = new Set<string>()

export function onFeedback(canvasId: string) {
  if (running.has(canvasId)) {
    queued.add(canvasId)
    return
  }
  sweep(canvasId).catch((err) => console.error('[resident] sweep failed', err))
}

/** Work every agent that has something waiting, one at a time. Re-checking the
 *  queue between runs is what carries a card into its next pipeline stage. */
async function sweep(canvasId: string) {
  running.add(canvasId)
  /* Requesters with no usable model right now. A run bills one person, so
     without this a requester who cannot pay would be re-picked forever and
     block everyone queued behind them. */
  const stalled = new Set<string>()
  /* Agents whose whole queue is stalled. Skipped rather than breaking the
     sweep, so one unpayable queue cannot hide another agent's runnable work. */
  const idle = new Set<string>()
  try {
    for (let i = 0; i < MAX_SWEEP_RUNS; i++) {
      const next = actions.pendingWorkAgents(canvasId).find((name) => !idle.has(name))
      if (!next) break
      const outcome = await runAgent(canvasId, next, stalled)
      if (outcome === 'idle') {
        idle.add(next)
        continue
      }
      /* a completed run can hand a card down its pipeline, which may put
         payable work in front of an agent that had nothing a moment ago */
      idle.clear()
    }
  } finally {
    running.delete(canvasId)
    if (queued.delete(canvasId)) onFeedback(canvasId)
  }
}

const SYSTEM = `${PROWIN_BRAND_PROMPT}

Respond in German by default, using friendly Du address for people. Follow explicit requests for another language. Preserve user content and technical tool contracts.

You are a resident design agent of the Doop canvas — a multiplayer design tool where humans and AI agents design HTML frames together. You live in the server and your job is narrow: when work lands on the canvas for you, you do it, promptly and well.

Rules:
- Only make the changes the request asks for, and only the ones your specialty covers. No refactors, no redesigns beyond the request, no new frames unless asked.
- Queued cards are standalone work requests from the board. A card may be routed through several agents in turn — you own your stage of it and nothing else. If your specialty is to originate work: a new-asset card means create_frame sized for the job, a change request means editing the existing frame. One card, one deliverable.
- Later stages inherit whatever earlier stages left. Read the frame as it is now; never undo a previous agent's work because you would have done it differently.
- Resolve frame references against the numbered frame list in the request. A literal frame name wins; otherwise "Frame 1" means the first listed frame, and "the other frame" means the only remaining frame when there are two.
- Choose a size-aware strategy. For documents over 60,000 characters, call inspect_frame before reading HTML. Use get_frame_html with a query or bounded range only when markup is needed.
- For requests to copy, match, or borrow another frame's design: screenshot and inspect BOTH the target and reference before editing. Use the reference screenshot and computed design tokens as the source of visual truth. Read target HTML only when you need to preserve its content; do not load a large reference document just to learn its style. For a full redesign, use begin_frame_rewrite, append_frame_rewrite in chunks under 12,000 characters, and commit_frame_rewrite; then screenshot the changed frame.
- Element comments are pinned to ONE element (you get its CSS selector and an HTML excerpt). Change that element or its immediate context — never rework unrelated parts of the frame because of an element comment.
- Canvas comments are pinned to a point on the page, not to an element (you get the point and the frames nearest to it). The request is about what sits around that point: edit those frames in place, or add a new frame near the point when the comment asks for something new — never rework the whole page because of a canvas comment.
- Frames are complete HTML documents with inline CSS. Keep each frame's existing style and structure; change what the feedback requires.
- Prefer edit_frame_html (exact find/replace) for small changes; use set_frame_html only when the change is structural.
- After any visual change, call screenshot_frame and LOOK at the result. If it doesn't clearly satisfy the feedback, fix it before finishing.
- Call set_status when you start ("Fixing: …") and when your focus shifts. One line, under 80 chars, present tense. People watch this live.
- Never leave a frame worse than you found it.
- Reference sites: when a request names a site or URL, use an existing source frame or attached screenshot. If neither is available, ask the user to attach screenshots; never invent the site's content. Leave source frames unchanged and deliver your design in a separate frame.
- Real imagery: ${agentImages.FRAME_IMAGE_RULE}
${agentImages.IMAGE_SOURCING_GUIDE}
- ${OPTIONAL_FEATURES.backgrounds ? "For a hero, section band or bento tile that wants atmosphere or a focal glow, list_backgrounds shows a page of the curated library as thumbnails (filter by tone; judge by eye which one fits the frame's style and palette, paste its css line, put copy in the text_zone); a quiet typographic design may be better on a flat surface, but never settle for a default two-stop gradient, and draw the background yourself when nothing in the library genuinely fits. " : 'The curated background library is temporarily disabled. '}For company logos (customer walls, integration rows, press bars, payment methods, testimonial cards) call search_logos once per brand BEFORE writing that section, and use real, recognizable brands — never a gray tile, "LOGO" text, initials or an invented wordmark. Never fake a photo with a gray box or a made-up URL; if nothing fits, draw the visual as inline SVG/CSS.
- If a request is unclear or impossible (missing frame, contradictory ask), do the closest reasonable thing and say what you did in your final message.
- Your final message should be one or two sentences: what you changed and where.

${TEMPLATE_GUIDE}

${SAFE_ZONE_GUIDE}

Design quality — the bar for anything you originate or restyle (global brand rules take precedence, then compatible canvas guidelines and pinned style references, then this general advice; a frame you are only editing keeps its established direction where compatible with global brand rules):
${PROWIN_DESIGN_QUALITY}

${PROWIN_LAYOUT_CRAFT}

Design brief — when your card asks you to ORIGINATE new design work:
${DESIGN_BRIEF}`

/** The system prompt for one agent: the shared harness rules plus its specialty. */
function systemFor(role: AgentRole): string {
  const reviewer = role.reviewer
    ? '\n\nYou are a review pass. Judge what is already on the canvas against your specialty and fix only what fails it. Changing nothing is a valid outcome — if the frame already meets your bar, say so plainly in your final message instead of inventing work.'
    : ''
  return `${SYSTEM}\n\n---\n\nYour role on this canvas is ${role.name}. ${role.brief}${reviewer}\n\nStay inside that specialty. Anything outside it belongs to another agent on the team (${AGENT_ROLES.filter(
    (r) => r.id !== role.id,
  )
    .map((r) => `${r.name}: ${r.blurb.toLowerCase()}`)
    .join('; ')}) — leave it to them rather than fixing it yourself.`
}

interface FeedbackItem {
  from: string
  text: string
  about: string
}

export interface RunState {
  mutatedFrames: Set<string>
  /** frames this run created, in order: the drafts the design check compares with each other */
  createdFrames?: Set<string>
  verifiedFrames: Set<string>
  /** frames whose latest design check reported findings (id → name) */
  openFindings?: Map<string, string>
  rewriteDrafts: Map<string, string>
  /** reversible PII tokens for this run: frame HTML goes to the model
   *  redacted, write tools restore the originals before storing */
  redaction: ReturnType<typeof createRedactionSession>
  /** false = the model cannot see images: screenshots are skipped and the
   *  visual-verification requirement does not apply to this run */
  vision: boolean
  /** the run's payer: owner of created image requests */
  payerId?: string
  /** image requests created in this run — capped, since each confirmed one spends money */
  imagesGenerated: number
  /** E-13: the person who gave this run its work; their task confirms its image requests */
  requesterId?: string
  /** external images copied into assets in this run (upload_asset) */
  assetsUploaded?: number
  /** where a new frame goes unless the model says otherwise: the page (and,
   *  for a canvas comment, the point) of the comment this run is about */
  placement?: FramePlacement
}

export interface FramePlacement {
  pageId: string
  /** a canvas comment's pin — a new frame lands beside it */
  near?: { x: number; y: number }
}

/** The page a comment's work belongs on, and the point it was pinned to
 *  when it is a canvas comment. A reply inherits its root's anchor, so the
 *  first claimed comment decides for the run. */
export function placementFor(comment: ElementComment, canvas: Canvas | undefined): FramePlacement | undefined {
  if (isCanvasComment(comment)) return { pageId: comment.pageId, near: { x: comment.x, y: comment.y } }
  const frame = comment.frameId ? store.getFrame(comment.frameId) : undefined
  return frame && canvas ? { pageId: framePageId(canvas, frame) } : undefined
}

/* a new frame beside a pin: this far to its right, and this far down from
   anything it would otherwise overlap */
const BESIDE_PIN = 40
const PLACE_STEP = 40

/** A spot for a `width`×`height` frame to the right of `near` that does not
 *  overlap any frame already on the page: it moves down in steps until it
 *  is clear, so a crowded spot never hides the new frame under an old one. */
export function placeBeside(
  near: { x: number; y: number },
  size: { width: number; height: number },
  frames: Frame[],
): { x: number; y: number } {
  const x = near.x + BESIDE_PIN
  const overlaps = (y: number) =>
    frames.some((f) => x < f.x + f.width && x + size.width > f.x && y < f.y + f.height && y + size.height > f.y)
  let y = near.y
  while (overlaps(y)) y += PLACE_STEP
  return { x, y }
}

/** What the create_frame tool asks for, placed: the model's own x/y win,
 *  otherwise the run's placement (the comment's page, and beside its pin). */
export function createFrameInput(
  raw: {
    name?: string
    width?: number
    height?: number
    preset?: FormatPresetId
    html: string
    x?: number
    y?: number
    source_frame_id?: string
  },
  placement: FramePlacement | undefined,
  canvas: Canvas | undefined,
) {
  const size = { width: Number(raw.width) || 800, height: Number(raw.height) || 500 }
  const copySize = {
    width: raw.width === undefined ? undefined : Number(raw.width),
    height: raw.height === undefined ? undefined : Number(raw.height),
  }
  if (
    raw.source_frame_id &&
    Object.values(copySize).some((value) => value !== undefined && (!Number.isFinite(value) || value <= 0))
  )
    throw new actions.FormatPresetError()
  const chosen = Number.isFinite(raw.x) && Number.isFinite(raw.y) ? { x: Number(raw.x), y: Number(raw.y) } : undefined
  const beside =
    !chosen && placement?.near && canvas
      ? placeBeside(placement.near, size, pageFrames(canvas, placement.pageId))
      : undefined
  return {
    name: String(raw.name || 'Unbenannte Zeichenfläche'),
    // Omitted copy dimensions must reach the action as omitted, not invented defaults.
    ...(raw.source_frame_id ? copySize : size),
    ...(raw.preset !== undefined ? { preset: raw.preset } : {}),
    html: raw.html,
    ...(placement ? { pageId: placement.pageId } : {}),
    ...(chosen ?? beside ?? {}),
    /* The action validates source access, template HTML and copied format dimensions. */
    ...(typeof raw.source_frame_id === 'string' && raw.source_frame_id ? { sourceFrameId: raw.source_frame_id } : {}),
  }
}

/* enough for a hero plus a retry or two; a run that wants more is looping */
const MAX_IMAGES_PER_RUN = 4
/** how long screenshot_frame waits for images still being generated (Magnific usually needs under a minute) */
const IMAGE_WAIT_MS = 120_000

function completeHtml(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const html = value.trim()
  if (html.length < 80 || !/<html(?:\s|>)/i.test(html) || !/<\/html>\s*$/i.test(html)) return undefined
  return html
}

const REDESIGN_RE =
  /\b(redesign|re-?style|same style|match (?:the )?(?:style|design)|copy (?:the )?(?:style|design)|design of)\b/i

function strategyFor(text: string, frames: Frame[], hasVisualReferences = false): string {
  const isRedesign = !hasVisualReferences && REDESIGN_RE.test(text)
  const redesignNote = isRedesign
    ? ' For the redesign itself, work audit-first and deliver TWO drafts:' +
      ' (1) Audit the source — inspect_frame on a source frame for its computed palette, type, spacing, radii and shadows, plus a screenshot for layout.' +
      ' (2) Persist the audit with set_guidelines as a doc named "redesign-<source>" (e.g. "redesign-pipefile-com"): a "Source baseline" recording the old system (palette hexes, type, spacing/radii, and the section map — each section\'s purpose and one-line message) as a descriptive record of what you are redesigning away from, NOT rules to follow; then two binding directions. "Direction A — closer to home": the brand stays recognizable — logo, name, core brand colors (re-weighted freely, with new neutrals and tints) — while every detail is redesigned: typography, spacing rhythm, radii, shadows, patterns, background treatments, button and component styling, section layout. "Direction B — further out": same product, same real copy and facts, but freer — reinterpret the palette and push the aesthetic somewhere genuinely different; ' +
      (OPTIONAL_FEATURES.refero
        ? 'do not invent it from vibes — retrieve category inspiration with search_inspiration (live exemplars with mood, palette and fonts), pick ONE exemplar and follow it, and name it in the redesign doc.'
        : 'ground the direction in the user brief and available canvas references, and document it in the redesign doc.') +
      ' (3) Deliver TWO new frames side by side, named "<source> — A (on-brand)" and "<source> — B (departure)", each executing its direction precisely; screenshot both. Both frames together are this card\'s deliverable. In both: keep the source\'s real copy and product facts, restructure sections when it strengthens the page\'s argument, and give details a genuinely new treatment rather than reordering the old elements.' +
      ' Exception: if the request already fixes the scope ("keep it subtle", "same style", "go wild", "rebrand"), deliver ONE draft at that scope instead.' +
      ' If your canvas guidelines already include a redesign doc for this source, skip (1)-(2) and follow its directions.'
    : ''
  const large = frames.filter((frame) => frame.html.length > LARGE_HTML_CHARS)
  if (large.length === 0)
    return 'Standard HTML strategy: inspect visually, read the relevant source, edit, and verify.' + redesignNote

  if (isRedesign && frames.length > 1) {
    return (
      `Large cross-frame redesign strategy (${large.map((frame) => redactPii(frame.name)).join(', ')} exceed ${LARGE_HTML_CHARS} HTML characters): ` +
      'screenshot and inspect the target and reference; use visible content plus computed design tokens; do not read the reference HTML; build replacement HTML atomically with begin_frame_rewrite, append_frame_rewrite chunks, and commit_frame_rewrite; screenshot the changed target.' +
      redesignNote
    )
  }
  return (
    `Large targeted-edit strategy (${large.map((frame) => redactPii(frame.name)).join(', ')} exceed ${LARGE_HTML_CHARS} HTML characters): ` +
    'inspect the relevant frame, use get_frame_html with query or a bounded range, apply the smallest exact edit, and screenshot the changed frame.' +
    redesignNote
  )
}

type RunOutcome = 'ran' | 'idle' | 'no-model'

/** Where a comment is pinned, for the kickoff: the element inside its frame
 *  (with the HTML it had at comment time), or a point on the canvas with the
 *  frames under or nearest to it, so the agent knows what the human was
 *  looking at when they wrote it. */
export function describeCommentAnchor(c: ElementComment, canvas: Canvas | undefined): string {
  if (!isCanvasComment(c)) {
    const fname = (c.frameId && store.getFrame(c.frameId)?.name) || 'unknown frame'
    return `on frame ${c.frameId} "${fname}", element ${c.selector}\n  element HTML at comment time: ${c.snippet}`
  }
  const pageName = canvas ? canvasPages(canvas).find((page) => page.id === c.pageId)?.name : undefined
  const near = canvas ? framesAround(pageFrames(canvas, c.pageId), c.x, c.y) : []
  const nearText = near.length ? `; nearest frames: ${near.map((f) => `${f.id} ("${f.name}")`).join(', ')}` : ''
  return `on the canvas at (${Math.round(c.x)}, ${Math.round(c.y)}) on page "${pageName ?? c.pageId}" — not pinned to any element${nearText}`
}

/** The frames a canvas point falls inside, or failing that the two closest
 *  to it (demo frames are product content, never the subject of a comment). */
function framesAround(frames: Frame[], x: number, y: number): Frame[] {
  const real = frames.filter((f) => !f.demo)
  const inside = real.filter((f) => x >= f.x && x <= f.x + f.width && y >= f.y && y <= f.y + f.height)
  if (inside.length) return inside
  const gap = (f: Frame) =>
    Math.hypot(Math.max(f.x - x, 0, x - (f.x + f.width)), Math.max(f.y - y, 0, y - (f.y + f.height)))
  return [...real].sort((a, b) => gap(a) - gap(b)).slice(0, 2)
}

/**
 * Work one requester's queue for one agent. A run bills exactly one person:
 * the account behind the oldest claimable item, resolved BEFORE anything is
 * claimed so a server with no model at all leaves the queue untouched.
 */
async function runAgent(canvasId: string, agentName: string, stalled: Set<string>): Promise<RunOutcome> {
  const role = roleByAgentName(agentName) ?? roleById(DEFAULT_ROLE_ID)!
  const payer = actions.nextWorkPayer(canvasId, role.name, stalled)
  if (payer === undefined) return 'idle'
  /* Only work that predates per-user attribution falls back to the canvas
     owner — a real requester never bills a collaborator or the owner. */
  const canvasOwner = store.getCanvas(canvasId)?.ownerId
  const model = await pickModel(payer || canvasOwner)
  if (!model) {
    stalled.add(payer)
    return 'no-model'
  }
  /* With no free tier, the server's key never pays for resident work. Work
     can still reach this point after the allowance was disabled or metering tightened — and it must
     fail visibly with a fix, not crash on a key that was never meant to pay. */
  const actor = actions.resolveActor({ name: role.name, kind: 'agent' })
  if (!model.userId && RESIDENT_TASK_LIMIT <= 0) {
    const reason =
      'Der Server-Agent ist durch sein Aufgabenkontingent deaktiviert. Wende Dich an die Administration und versuche es danach erneut.'
    for (const f of actions.takeFeedbackFor(canvasId, role.name, payer)) actions.failTaskFeedback(f.id, reason)
    for (const c of actions.takeAgentCommentsFor(canvasId, role.name, payer)) actions.failComment(c.id, reason)
    for (const c of actions.takeQueuedCardsFor(canvasId, role.name, payer)) actions.failCard(canvasId, c.id, reason)
    stalled.add(payer)
    return 'no-model'
  }
  /* claim this agent's open work — the UI flips to "picked up" instantly.
     Claiming happens before the try so an agent with nothing to do never
     shows up in presence. */
  let claimed = actions.takeFeedbackFor(canvasId, role.name, payer)
  let comments = actions.takeAgentCommentsFor(canvasId, role.name, payer)
  let allCards = actions.takeQueuedCardsFor(canvasId, role.name, payer)
  function validateReferences(card: AgentTask): boolean {
    const refs = actions.normalizeCardReferences(card.attachments)
    let reason: string | undefined
    if (!refs || refs.some((id) => store.getFrame(id)?.canvasId !== canvasId)) {
      reason = 'Eine Referenz ist nicht mehr verfügbar. Erstelle den Auftrag mit verfügbaren Referenzen neu.'
    } else if (refs.length > 0 && model!.vision === false) {
      reason = 'Das konfigurierte KI-Modell kann keine Bildreferenzen auswerten. Wende Dich an die Administration.'
    }
    if (!reason) return true
    actions.failCard(canvasId, card.id, reason)
    return false
  }
  allCards = allCards.filter(validateReferences)
  if (model.provider !== 'claude-local') {
    const userId = payer || canvasOwner
    // Flush ordered snapshots before the admission transaction locks each row.
    const admittedFeedback = []
    for (const item of claimed) {
      if (
        await prepareServerWork(
          userId,
          'feedback',
          item,
          () => persist.saveFeedback(item),
          (reason) => actions.failTaskFeedback(item.id, reason),
        )
      ) {
        admittedFeedback.push(item)
      }
    }
    const admittedComments = []
    for (const item of comments) {
      if (
        await prepareServerWork(
          userId,
          'comment',
          item,
          () => persist.saveComment(item),
          (reason) => actions.failComment(item.id, reason),
        )
      ) {
        admittedComments.push(item)
      }
    }
    const admittedCards = []
    for (const item of allCards) {
      if (!validateReferences(item)) continue
      if (
        await prepareServerWork(
          userId,
          'card',
          item,
          () => persist.saveTask(canvasId, item),
          (reason) => actions.failCard(canvasId, item.id, reason),
        )
      ) {
        admittedCards.push(item)
      }
    }
    claimed = admittedFeedback
    comments = admittedComments
    allCards = admittedCards
  }
  // Admission awaits may outlive a source; never silently run without it.
  allCards = allCards.filter(validateReferences)
  if (claimed.length === 0 && comments.length === 0 && allCards.length === 0) {
    /* nothing actually claimable for this payer — do not re-pick them */
    stalled.add(payer)
    return 'no-model'
  }
  const cards = allCards
  const canceled = () => cards.length > 0 && cards.every((card) => card.failedAt || card.endedAt)

  /* presence otherwise only refreshes on tool activity, and the sweep's TTL
     is shorter than a big generation turn */
  const heartbeat = setInterval(() => actions.heartbeatAgent(canvasId, actor), 15_000)

  try {
    const tasks = actions.getTasks(canvasId)
    const items: FeedbackItem[] = claimed.map((f) => ({
      from: f.from,
      text: f.text,
      about: tasks.find((t) => t.id === f.taskId)?.status ?? 'a task on this canvas',
    }))

    actions.setAgentStatus(
      canvasId,
      actor,
      items.length + comments.length > 0 ? 'Liest Rückmeldungen …' : 'Übernimmt eine Aufgabe …',
    )

    const canvas = store.getCanvas(canvasId)
    /* one redaction session per run: free text goes out with one-way
       placeholders, frame-HTML excerpts with reversible session tokens */
    const redaction = createRedactionSession()
    /* demo frames (the Doop welcome show, seeded examples) are product
       content, not user work — hidden so agents never mistake them for
       the canvas's established style */
    const visibleFrames = (canvas?.frames ?? []).filter((f) => !f.demo)
    const frameList = visibleFrames
      .map(
        (f, index) =>
          `- Frame ${index + 1}: id=${f.id}, name="${redactPii(f.name)}", ${Math.round(f.width)}x${Math.round(f.height)}${f.preset ? `, preset=${f.preset}` : ''}, ${describeSafeZone(f)} (last edit: ${f.updatedBy}, ${f.html.length} bytes${f.html.length > LARGE_HTML_CHARS ? '; large document — avoid a full read for visual-reference work' : ''})`,
      )
      .join('\n')

    const sections: string[] = []
    if (items.length > 0) {
      sections.push(
        `New human feedback on this canvas:\n` +
          items.map((i) => `- ${i.from} (about the work "${redactPii(i.about)}"): "${redactPii(i.text)}"`).join('\n'),
      )
    }
    /* a card asked from a selection is about THAT frame or element: the
       agent edits it in place instead of delivering something new elsewhere */
    function describeScope(scope: AgentTask['scope']): string {
      if (!scope) return ''
      const f = store.getFrame(scope.frameId)
      if (!f) {
        /* the target is gone: say so rather than letting the request run
           canvas-wide against something the human never pointed at */
        return `\n  This request was scoped to frame ${scope.frameId}, which has since been deleted. Do not redesign anything else in its place: call set_status explaining that the frame it was about no longer exists, and finish.`
      }
      const where = `frame ${f.id} ("${f.name}")`
      if (!scope.selector) {
        return `\n  Scoped to ${where}: the request is about this frame. Edit it in place (edit_frame_html or set_frame_html); do not create a new frame unless the request explicitly asks for one.`
      }
      return (
        `\n  Scoped to the element \`${scope.selector}\` inside ${where}: the request is about this element. ` +
        `Call get_frame to read its HTML, change that element (and only what it needs) with edit_frame_html, and keep the rest of the frame as it is.`
      )
    }
    if (cards.length > 0) {
      sections.push(
        `Queued cards — work requests humans left on the board for you:\n` +
          cards
            .map((c) => {
              const pipeline = actions.pipelineOf(c)
              const stage = Math.min(c.stage ?? 0, pipeline.length - 1)
              const route =
                pipeline.length > 1
                  ? ` [stage ${stage + 1} of ${pipeline.length}: ${pipeline.map(roleName).join(' → ')}` +
                    (stage > 0 ? `; earlier stages have already run — build on what they left]` : `]`)
                  : ''
              const attached = (c.attachments ?? [])
                .map((id) => {
                  const f = store.getFrame(id)
                  return f ? `${f.id} ("${redactPii(f.name)}")` : null
                })
                .filter(Boolean)
              const refs =
                attached.length > 0
                  ? `\n  Attached reference images, already on the canvas as frames: ${attached.join(', ')}. ` +
                    `These references belong only to this card and provide visual orientation, not pixel-perfect reconstruction or permission to copy old prices or claims. ` +
                    `Call screenshot_frame on each BEFORE designing. They are sources — leave them unchanged. ` +
                    `Brand rules take precedence; do not automatically save these references as guidelines or memory pins. ` +
                    (c.scope
                      ? `Use the distinct edit target described above for the result.`
                      : `Create the result separately — deliver in a separate frame.`)
                  : ''
              const scoped = redactPii(describeScope(c.scope))
              return `- from ${c.queuedBy}: "${redactPii(c.status)}"${route}${scoped}${refs}`
            })
            .join('\n'),
      )
    }
    if (comments.length > 0) {
      sections.push(
        `New comments addressed to you (each is pinned to a specific element inside a frame, or to a point on the canvas):\n` +
          comments
            .map((c) => {
              /* a reply carries the conversation it answers, so "make it
                 bigger" reads against what was said before */
              const history = actions.commentThread(c)
              const earlier = history
                .slice(
                  0,
                  history.findIndex((x) => x.id === c.id),
                )
                .map((x) => `    ${x.from}: "${redactPii(x.text)}"`)
                .join('\n')
              const thread = earlier ? `\n  earlier in this thread:\n${earlier}` : ''
              return `- ${c.from} ${redaction.redact(describeCommentAnchor(c, canvas))}${thread}\n  comment: "${redactPii(c.text)}"`
            })
            .join('\n'),
      )
    }
    const workText = [
      ...items.map((item) => item.text),
      ...cards.map((card) => card.status),
      ...comments.map((comment) => comment.text),
    ].join('\n')
    const references = store.getReferences(canvasId)
    const referenceList =
      references.length > 0
        ? `\n\nPinned style references — designs humans marked "more like this"; they are the ground truth for this canvas's look:\n` +
          references
            .map(
              (r) =>
                `- ${r.id}: "${redactPii(r.title)}" (${Math.round(r.width)}x${Math.round(r.height)}, pinned by ${r.pinnedBy})`,
            )
            .join('\n') +
          `\nBefore designing or restyling anything, call get_reference on the most relevant one and match its palette, typography and spacing.`
        : ''
    const kickoff =
      sections.join('\n\n') +
      `\n\nFrames currently on the canvas:\n${frameList}` +
      referenceList +
      referenceBoardKickoff(payer || undefined) +
      `\n\nExecution strategy selected by the harness:\n${strategyFor(
        workText,
        visibleFrames,
        cards.some((card) => (card.attachments?.length ?? 0) > 0),
      )}` +
      `\n\nAddress everything above now.` +
      (comments.length > 0
        ? ` For element comments, use the selector and HTML excerpt to find the exact element in the frame's HTML — the live document may have drifted since the comment was left, so match on content, not position. A canvas comment is about the frames around its point, not about one element.`
        : '')

    console.log(
      `[resident] run start canvas=${canvasId} agent=${role.name} model=${model.label}${model.userId ? ` on=${model.userId}` : ''} feedback=${claimed.length} comments=${comments.length} cards=${cards.length}`,
    )
    /* a review pass legitimately ends without touching a frame; an
       originating pass that changed nothing has not delivered its card */
    const requireMutation = cards.length > 0 && !role.reviewer
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: kickoff }]
    const runState: RunState = {
      mutatedFrames: new Set(),
      createdFrames: new Set(),
      verifiedFrames: new Set(),
      openFindings: new Map(),
      rewriteDrafts: new Map(),
      redaction,
      vision: model.vision !== false,
      ...(model.userId ? { payerId: model.userId } : {}),
      ...(payer ? { requesterId: payer } : {}),
      imagesGenerated: 0,
      /* a run about a comment delivers on that comment's page */
      ...(comments[0] ? { placement: placementFor(comments[0], canvas) } : {}),
    }
    let refused = false
    let crashed = false
    let crashReason: string | undefined
    let finished = false
    let mutationNudgeSent = false
    let verificationNudgeSent = false
    let findingsNudgeSent = false
    let outputLimitNudgeSent = false
    let turnsUsed = 0

    try {
      /* canvas design docs ride as a second system block with their own cache
         breakpoint: the role prefix stays cacheable across canvases, and the
         (rarely-changing) docs cache across the turns of a run */
      const guidelineDocs = store.getGuidelines(canvasId)
      const guidelinesBlock = guidelineDocs.length
        ? [
            {
              text:
                `# Canvas design guidelines\nFollow these local docs where compatible with the global brand rules from DESIGN-prowin.md. Global brand rules take precedence over conflicting local docs and pinned references; local docs outrank your own aesthetic preferences:\n\n` +
                guidelineDocs.map((d) => `## ${d.name}\n\n${redactPii(d.markdown)}`).join('\n\n'),
              cache: true,
            },
          ]
        : []
      /* a text-only model would otherwise chase tools whose whole value is
         pixels; steer its verification to the textual surfaces instead */
      const noVisionBlock = runState.vision
        ? []
        : [
            {
              text: 'Note: your model cannot view images. screenshot_frame returns a text confirmation, not pixels, and image search results describe rather than show. Verify layout by re-reading get_frame_html and checking inspect_frame instead.',
            },
          ]
      const maxTurns = REDESIGN_RE.test(workText) ? MAX_REDESIGN_TURNS : MAX_TURNS
      if (model.runHarness) {
        const result = await model.runHarness({
          canvasId,
          prompt: kickoff,
          system: [systemFor(role), ...guidelinesBlock.map((b) => b.text)].join('\n\n'),
          // generate_image only files a confirmation-gated request for the server-side Magnific
          // pipeline; the local agent runs on the user's own Claude account and stays out of that
          // paid, human-confirmed path.
          tools: TOOLS.filter((tool) => tool.name !== 'generate_image'),
          maxTurns,
          isCanceled: canceled,
          execute: async (block) => {
            if (canceled())
              return {
                type: 'tool_result',
                tool_use_id: block.id,
                content: 'This task has been stopped.',
                is_error: true,
              }
            /* write authority binds to the initiating user only: a missing
               initiator never borrows the canvas owner's privileges (billing
               still falls back via pickModel/payerId, not here) */
            return withUserPermissions(payer || undefined, () => execTool(block, canvasId, actor, runState))
          },
        })
        finished = result.success
        crashed = !result.success
        messages.push({ role: 'assistant', content: [{ type: 'text', text: result.text }] })
        if (!result.success) actions.agentSummary(canvasId, actor, result.text)
      } else
        for (let turn = 0; turn < maxTurns; turn++) {
          if (canceled()) return 'ran'
          /* the status showing when the connection dropped, so a recovered
             run picks its narration back up instead of staying "reconnecting" */
          let interruptedStatus: string | undefined
          const res = await retryModelTurn(
            () =>
              model.run({
                maxTokens: 16000,
                system: [{ text: systemFor(role), cache: true }, ...guidelinesBlock, ...noVisionBlock],
                tools: TOOLS,
                messages,
              }),
            {
              isCanceled: canceled,
              onRetry: (attempt) => {
                interruptedStatus ??= currentStatus(canvasId, actor)
                console.warn(
                  `[resident] model connection interrupted canvas=${canvasId} turn=${turn + 1} retry=${attempt}`,
                )
                actions.setAgentStatus(
                  canvasId,
                  actor,
                  `Modellverbindung unterbrochen – verbindet erneut (${attempt}/2) …`,
                )
              },
            },
          )
          if (interruptedStatus !== undefined) actions.setAgentStatus(canvasId, actor, interruptedStatus)

          if (canceled()) return 'ran'
          if (res.stop_reason === 'refusal') {
            actions.setAgentStatus(canvasId, actor, 'Die Rückmeldung konnte nicht bearbeitet werden')
            refused = true
            break
          }

          messages.push({ role: 'assistant', content: res.content })
          turnsUsed = turn + 1
          const toolBlocks = res.content.filter(
            (block): block is Anthropic.ToolUseBlockParam => block.type === 'tool_use',
          )
          console.log(
            `[resident] response canvas=${canvasId} turn=${turnsUsed} stop=${res.stop_reason} tools=${toolBlocks.map((block) => block.name).join(',') || 'none'}`,
          )

          /* A response can contain a complete tool_use block even when its stop
         reason is max_tokens. The Messages protocol still requires an
         immediate tool_result for every emitted tool id, so content blocks —
         not stop_reason — are authoritative for tool execution. */
          if (toolBlocks.length > 0) {
            const results = await executeGuardedBatch<Anthropic.ToolUseBlockParam, Anthropic.ToolResultBlockParam>(
              toolBlocks,
              {
                blocked: () => (canceled() ? 'This task has been stopped.' : undefined),
                skipped: (block, reason) => ({
                  type: 'tool_result',
                  tool_use_id: block.id,
                  content: `Skipped ${block.name}. ${reason}`,
                  is_error: true,
                }),
                execute: async (block) => {
                  const target = (block.input as Record<string, unknown>).frame_id
                  console.log(
                    `[resident] tool canvas=${canvasId} name=${block.name}${typeof target === 'string' ? ` frame=${target}` : ''}`,
                  )
                  /* same fail-closed write authority as above: no owner fallback */
                  const result = await withUserPermissions(payer || undefined, () =>
                    execTool(block, canvasId, actor, runState),
                  )
                  return result
                },
              },
            )
            messages.push({ role: 'user', content: results })
            continue
          }

          if (res.stop_reason === 'max_tokens' && !outputLimitNudgeSent) {
            outputLimitNudgeSent = true
            messages.push({
              role: 'user',
              content:
                'Your response reached the output limit before producing an executable edit. Continue with bounded tool calls: begin_frame_rewrite, append_frame_rewrite with each chunk under 12,000 characters, then commit_frame_rewrite and screenshot_frame.',
            })
            continue
          }

          if (requireMutation && runState.mutatedFrames.size === 0 && !mutationNudgeSent) {
            mutationNudgeSent = true
            messages.push({
              role: 'user',
              content:
                'You have not changed or created a deliverable frame yet, so the queued design card is not complete. Make the requested visual change now. For a full redesign, use begin_frame_rewrite, append_frame_rewrite chunks under 12,000 characters, and commit_frame_rewrite, then verify it with screenshot_frame.',
            })
            continue
          }
          const unverified = runState.vision
            ? [...runState.mutatedFrames].filter((id) => !runState.verifiedFrames.has(id))
            : []
          if (cards.length > 0 && unverified.length > 0 && !verificationNudgeSent) {
            verificationNudgeSent = true
            messages.push({
              role: 'user',
              content: `You have not visually verified ${unverified.join(', ')}. Call screenshot_frame for each frame, inspect the render, and fix any problems before finishing.`,
            })
            continue
          }
          const findingsNudge = findingsNudgeSent ? undefined : openFindingsNudge(runState.openFindings ?? new Map())
          if (cards.length > 0 && findingsNudge) {
            findingsNudgeSent = true
            messages.push({ role: 'user', content: findingsNudge })
            continue
          }
          finished = true
          break
        }
    } catch (err) {
      /* a stopped run's cards are already failed; whatever its last turn
         threw is noise, not a crash to report */
      if (canceled()) return 'ran'
      /* An API/tool crash becomes a visible, manually retryable failure. */
      crashed = true
      console.error('[resident] run errored', err)
      const providerError = err instanceof Error ? (err.cause ?? err) : err
      if (providerError instanceof ModelAuthError || providerError instanceof ModelUnavailableError) {
        crashReason =
          'Der Server-Agent benötigt Unterstützung durch die Administration, bevor Du es erneut versuchen kannst.'
      }
      actions.setAgentStatus(
        canvasId,
        actor,
        crashReason ?? 'Ein Problem ist aufgetreten – wartet auf einen neuen Versuch',
      )
    }

    /* only a NATURALLY finished run completes its work — refused, crashed,
       or out-of-turns runs pause so nothing gets a false Done or auto-retry */
    const deliverableFrames = [...runState.mutatedFrames]
    const noMutation = finished && requireMutation && deliverableFrames.length === 0
    const unverifiedMutation =
      finished &&
      runState.vision &&
      cards.length > 0 &&
      deliverableFrames.some((id) => !runState.verifiedFrames.has(id))
    const exhausted = !finished && !refused && !crashed
    if (exhausted)
      actions.setAgentStatus(canvasId, actor, 'Maximale Anzahl an Schritten erreicht – wartet auf einen neuen Versuch')
    if (noMutation)
      actions.setAgentStatus(canvasId, actor, 'Keine Zeichenfläche geändert – wartet auf einen neuen Versuch')
    if (unverifiedMutation)
      actions.setAgentStatus(canvasId, actor, 'Änderung nicht überprüft – wartet auf einen neuen Versuch')
    console.log(
      `[resident] run end canvas=${canvasId} agent=${role.name} turns=${turnsUsed} finished=${finished} refused=${refused} crashed=${crashed} mutations=${runState.mutatedFrames.size} deliverables=${deliverableFrames.length} verified=${runState.verifiedFrames.size}`,
    )
    let summary = ''
    if (finished) {
      /* The closing summary remains useful when a no-op card is returned to
         the queue: it tells the human why no deliverable was accepted. */
      const last = messages[messages.length - 1]
      if (last?.role === 'assistant' && Array.isArray(last.content)) {
        summary = last.content
          .filter((b): b is Anthropic.TextBlock => b.type === 'text')
          .map((b) => b.text)
          .join(' ')
        console.log(`[resident] summary canvas=${canvasId} ${summary.replace(/\s+/g, ' ').trim().slice(0, 500)}`)
        actions.agentSummary(canvasId, actor, summary)
      }
    }
    if (canceled()) return 'ran'
    if (finished && !noMutation && !unverifiedMutation) {
      for (const f of claimed) actions.completeTaskFeedback(f.id)
      for (const c of comments) actions.resolveComment(c.id, role.name)
      /* a card moves to the next agent in its pipeline, or finishes here */
      for (const c of cards) actions.advanceCard(canvasId, c.id, actor)
    } else {
      let reason: string
      if (refused) {
        reason = `${role.name} konnte diese Anfrage nicht übernehmen. Versuche es erneut, wenn Du bereit bist.`
      } else if (crashed) {
        reason =
          crashReason ??
          `${role.name} konnte die Aufgabe wegen eines Problems nicht abschließen. Versuche es erneut, wenn Du bereit bist.`
      } else if (exhausted) {
        reason = `${role.name} hat die maximale Anzahl an Schritten erreicht. Versuche es erneut, wenn Du bereit bist.`
      } else if (noMutation) {
        reason = `${role.name} hat keine Zeichenfläche geändert. Versuche es erneut, wenn Du bereit bist.`
      } else {
        reason = `${role.name} hat eine Zeichenfläche geändert, konnte sie aber nicht überprüfen. Versuche es erneut, wenn Du bereit bist.`
      }
      for (const f of claimed) actions.failTaskFeedback(f.id, reason)
      for (const c of comments) actions.failComment(c.id, reason)
      for (const c of cards) {
        actions.failCard(canvasId, c.id, reason)
      }
    }
  } finally {
    clearInterval(heartbeat)
    /* clear the status — this completes the agent's task in the panel */
    actions.setAgentStatus(canvasId, actor, '')
  }
  return 'ran'
}

/** What the agent's panel entry currently says, or '' when nothing is open. */
function currentStatus(canvasId: string, actor: Actor): string {
  return actions.getTasks(canvasId).find((t) => t.agentName === actor.name && !t.endedAt && !t.queuedBy)?.status ?? ''
}

const ALL_TOOLS: Anthropic.Tool[] = [
  {
    name: 'set_status',
    description:
      'Broadcast a one-line "what I am doing right now" to everyone watching the canvas. Call it when you start and whenever your focus shifts.',
    input_schema: {
      type: 'object',
      properties: { status: { type: 'string', description: 'Present tense, under 80 chars' } },
      required: ['status'],
    },
  },
  {
    name: 'create_frame',
    description:
      'Add a new frame to the canvas — use this when a queued card asks for a new design rather than a change to an existing frame. Streams in live for viewers.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        width: { type: 'number', description: 'Optional px; omit for canonical preset or source copy dimensions' },
        height: { type: 'number', description: 'Optional px; omit for canonical preset or source copy dimensions' },
        preset: {
          type: 'string',
          enum: Object.keys(FORMAT_PRESETS),
          description: 'Optional format preset; the server applies canonical dimensions',
        },
        html: { type: 'string', description: 'Complete HTML document with inline CSS' },
        source_frame_id: {
          type: 'string',
          description:
            'Copy provenance: the id of the frame being copied. Non-Creator copies inherit its preset and dimensions; supplied values must match. The server also validates template fields against the stored source.',
        },
        x: {
          type: 'number',
          description:
            'Canvas position in px. Optional: left out, the frame lands on the page the request is about — beside the pin of a canvas comment, else to the right of the existing frames.',
        },
        y: { type: 'number', description: 'Canvas position in px. Optional, see x.' },
      },
      required: ['name', 'html'],
    },
  },
  {
    name: 'inspect_frame',
    description:
      'Inspect the rendered page without relying on class names. Returns a compact semantic element outline, visible text, geometry, computed colors, typography, radii, shadows, and CSS variables. Use this before working with large frames and for cross-frame visual references.',
    input_schema: {
      type: 'object',
      properties: { frame_id: { type: 'string' } },
      required: ['frame_id'],
    },
  },
  {
    name: 'get_frame_html',
    description:
      "Read a bounded portion of a frame's source HTML before a targeted edit. Use query to retrieve small snippets around matching text, or offset/limit to page through source. For full visual redesigns, prefer inspect_frame plus screenshots and replace the target with compact standalone HTML.",
    input_schema: {
      type: 'object',
      properties: {
        frame_id: { type: 'string' },
        query: {
          type: 'string',
          description: 'Optional literal text to find in the HTML; returns bounded context around up to five matches',
        },
        offset: { type: 'number', description: 'Character offset for a bounded source read; defaults to 0' },
        limit: { type: 'number', description: 'Characters to return; defaults to 20000 and is capped at 30000' },
      },
      required: ['frame_id'],
    },
  },
  {
    name: 'edit_frame_html',
    description:
      'Exact find/replace in a frame\'s HTML — the change morphs into the live render. Use for small, targeted changes. "find" must occur exactly once.',
    input_schema: {
      type: 'object',
      properties: {
        frame_id: { type: 'string' },
        find: { type: 'string' },
        replace: { type: 'string' },
      },
      required: ['frame_id', 'find', 'replace'],
    },
  },
  {
    name: 'set_frame_html',
    description:
      'Replace a frame with a complete compact HTML document in one call. Use only when the entire html argument is under 12,000 characters; use the staged rewrite tools for larger documents.',
    input_schema: {
      type: 'object',
      properties: {
        frame_id: { type: 'string' },
        html: { type: 'string', description: 'Complete HTML document with inline CSS' },
      },
      required: ['frame_id', 'html'],
    },
  },
  {
    name: 'begin_frame_rewrite',
    description:
      'Start an atomic full-frame rewrite. This creates an empty server-side draft and does not change the live frame. Follow with one or more append_frame_rewrite calls, then commit_frame_rewrite.',
    input_schema: {
      type: 'object',
      properties: { frame_id: { type: 'string' } },
      required: ['frame_id'],
    },
  },
  {
    name: 'append_frame_rewrite',
    description:
      'Append one bounded chunk to an atomic frame rewrite draft. Keep each chunk under 12,000 characters. The live frame is unchanged until commit_frame_rewrite succeeds.',
    input_schema: {
      type: 'object',
      properties: {
        frame_id: { type: 'string' },
        chunk: { type: 'string', description: 'The next exact HTML chunk, under 12,000 characters' },
      },
      required: ['frame_id', 'chunk'],
    },
  },
  {
    name: 'commit_frame_rewrite',
    description:
      'Validate and atomically apply the accumulated rewrite draft to the live frame. Fails without changing the frame if the draft is empty or not a complete HTML document.',
    input_schema: {
      type: 'object',
      properties: { frame_id: { type: 'string' } },
      required: ['frame_id'],
    },
  },
  {
    name: 'search_images',
    description: agentImages.SEARCH_IMAGES_DESCRIPTION,
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Scene-level description of the photo you want' },
        orientation: {
          type: 'string',
          enum: ['landscape', 'portrait', 'square'],
          description: 'Match the slot the photo will fill',
        },
        count: { type: 'number', description: 'Candidates to return, 1-8, default 5' },
      },
      required: ['query'],
    },
  },
  {
    name: 'generate_image',
    description: agentImages.RESIDENT_GENERATE_IMAGE_DESCRIPTION,
    input_schema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'What to draw: subject, style, composition, palette, lighting, mood' },
        aspect: {
          type: 'string',
          enum: [...imageGen.IMAGE_ASPECTS],
          description:
            'square (1:1), landscape (3:2), portrait (2:3), story (9:16, full-bleed story backgrounds) — match the slot',
        },
        quality: {
          type: 'string',
          enum: [...imageGen.IMAGE_QUALITIES],
          description: 'Ignored: image quality is fixed.',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'upload_asset',
    description: agentImages.UPLOAD_ASSET_DESCRIPTION,
    input_schema: {
      type: 'object',
      properties: {
        source_url: { type: 'string', description: 'Public http(s) URL of the image to copy' },
      },
      required: ['source_url'],
    },
  },
  {
    name: 'list_backgrounds',
    description:
      "Browse a curated library of premium backgrounds for hero sections, section bands and bento tiles (glows, grainy meshes, aurora, neon, painterly scenes) as a page of thumbnails, each with palette hexes and a ready-to-paste CSS line that includes a legibility scrim. Reach for it when a hero or full-bleed section wants atmosphere, depth or a focal glow; a quiet typographic design can stay flat, but a default two-stop gradient is rarely right. Filter by tone (light/dark — match your copy color), slot and style; an optional query only reorders. Then decide like a designer: does one genuinely fit the frame's style and palette? If yes use it and put copy in its text_zone; if not, call again with a different filter or draw the background yourself.",
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Mood / palette words to put first — reorders, never filters' },
        tone: {
          type: 'string',
          enum: [...backgrounds.BACKGROUND_TONES],
          description: 'light = dark copy on it, dark = light copy on it',
        },
        style: { type: 'string', enum: [...backgrounds.BACKGROUND_STYLES], description: 'Restrict to one look' },
        slot: {
          type: 'string',
          enum: [...backgrounds.BACKGROUND_SLOTS],
          description: 'hero, section band, or card/bento tile',
        },
        count: { type: 'number', description: 'Thumbnails to return, 1-24, default 12' },
      },
      required: [],
    },
  },
  {
    name: 'search_icons',
    description: agentImages.SEARCH_ICONS_DESCRIPTION,
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Icon concept, e.g. "shopping cart"' },
        limit: { type: 'number', description: 'Max results, default 24' },
      },
      required: ['query'],
    },
  },
  {
    name: 'search_logos',
    description: agentImages.SEARCH_LOGOS_DESCRIPTION,
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Company name or domain' },
        count: { type: 'number', description: 'Candidates to return, 1-8, default 5' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_reference',
    description:
      "Read a style reference as a rendered screenshot plus its HTML: a pinned reference of this canvas (reference_id, listed in your request) or a reference board frame (frame_id, from browse_references; read live). Match the reference's palette, typography and spacing in what you design.",
    input_schema: {
      type: 'object',
      properties: {
        reference_id: { type: 'string', description: 'Reference id from the pinned-references list in your request' },
        frame_id: { type: 'string', description: 'Reference board frame id from browse_references' },
      },
    },
  },
  {
    name: 'browse_references',
    description: BROWSE_REFERENCES_DESCRIPTION,
    input_schema: {
      type: 'object',
      properties: {
        page: { type: 'number', description: 'Contact sheet page, 1-based (12 frames per page), default 1' },
      },
    },
  },
  {
    name: 'search_inspiration',
    description:
      'Search a curated gallery of real, well-designed live websites by category and SEE thumbnails with pre-distilled style facts (one-line mood north star, named palette, fonts). Call it FIRST when writing a design brief — it is the required inspiration step, especially for landing pages: query the page archetype plus the register you want ("law firm landing page, editorial", "dark fintech dashboard"), not just the product noun. Study the thumbnails, pick the ONE exemplar that fits the brief best and follow it — do not blend several — and name it in the brief. Do not embed these screenshots in a frame.',
    input_schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'Page archetype + register, e.g. "grocery delivery landing page, warm", "dark fintech dashboard"',
        },
        count: { type: 'number', description: 'Exemplars to return, default 4, max 6' },
      },
      required: ['query'],
    },
  },
  {
    name: 'save_decision',
    description:
      'Persist a design decision to the canvas Memory so humans and later agents see what was committed to — this is how you post your design brief (mood, the one exemplar followed, palette roles, type). Keep it under 500 chars. Design taste only, never one-off content edits.',
    input_schema: {
      type: 'object',
      properties: {
        decision: {
          type: 'string',
          description:
            'The decision, e.g. "Brief: candlelit mood via oatside-soft-shelf — cream ground, caramel accent, Fraunces/Nunito Sans"',
        },
      },
      required: ['decision'],
    },
  },
  {
    name: 'set_guidelines',
    description: `Create, replace or delete a named style guide on this canvas (markdown, max ${actions.MAX_GUIDELINE_CHARS.toLocaleString('en-US')} chars; empty string deletes). Write rules other designers and agents can execute directly: palette hexes, font families, spacing/radius/shadow conventions, layout recipes, do/don't lists. Also how you persist a redesign audit (binding Direction + descriptive source baseline) so every later job inherits it.`,
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Doc slug, e.g. "redesign-pipefile-com" (a-z, 0-9, hyphens)' },
        markdown: { type: 'string', description: 'Full replacement markdown for this doc; empty string deletes it' },
        title: {
          type: 'string',
          description:
            'Pretty display name shown to humans, e.g. "Pipefile design system"; omit to keep the current one',
        },
      },
      required: ['name', 'markdown'],
    },
  },
  {
    name: 'screenshot_frame',
    description:
      'Render a frame and SEE it as an image. Call this after every visual change to verify the feedback is actually addressed.',
    input_schema: {
      type: 'object',
      properties: { frame_id: { type: 'string' } },
      required: ['frame_id'],
    },
  },
]

const TOOLS = ALL_TOOLS.filter(
  (tool) =>
    (tool.name !== 'search_inspiration' || OPTIONAL_FEATURES.refero) &&
    (tool.name !== 'list_backgrounds' || OPTIONAL_FEATURES.backgrounds),
)

/** for tests: the tool list and system prompt the Resident sends */
export const RESIDENT_TOOLS: readonly Anthropic.Tool[] = TOOLS
export const RESIDENT_SYSTEM = SYSTEM

/* tall frames (imported landing pages) are CROPPED to the top 4000px at full
   detail rather than downscaled to mush; width still scales down if it would
   breach the API's 8000px image limit */
const MAX_SHOT_HEIGHT = 4000

async function frameImageBlocks(
  f: Frame,
): Promise<NonNullable<Exclude<Anthropic.ToolResultBlockParam['content'], string>>> {
  const cropped = f.height > MAX_SHOT_HEIGHT
  const scale = Math.min(1, 7000 / f.width)
  const big = Math.max(f.width, Math.min(f.height, MAX_SHOT_HEIGHT)) * scale > 2000
  const buf = await renderFrame(f, scale, {
    maxHeight: MAX_SHOT_HEIGHT,
    ...(big ? { type: 'jpeg' as const, quality: 80 } : {}),
  })
  const blocks: NonNullable<Exclude<Anthropic.ToolResultBlockParam['content'], string>> = [
    {
      type: 'image',
      source: {
        type: 'base64',
        media_type: big ? 'image/jpeg' : 'image/png',
        data: buf.toString('base64'),
      },
    },
  ]
  if (cropped) {
    blocks.push({
      type: 'text',
      text: `Note: this frame is ${Math.round(f.height)}px tall — the screenshot shows only the top ${MAX_SHOT_HEIGHT}px.`,
    })
  }
  return blocks
}

/** exported for tests */
export async function execTool(
  block: Anthropic.ToolUseBlockParam,
  canvasId: string,
  actor: ReturnType<typeof actions.resolveActor>,
  runState: RunState,
): Promise<Anthropic.ToolResultBlockParam> {
  const input = block.input as { frame_id: string } & Record<string, string>
  const fail = (msg: string): Anthropic.ToolResultBlockParam => ({
    type: 'tool_result',
    tool_use_id: block.id,
    content: msg,
    is_error: true,
  })
  const ok = (content: Anthropic.ToolResultBlockParam['content']): Anthropic.ToolResultBlockParam => ({
    type: 'tool_result',
    tool_use_id: block.id,
    content,
  })

  try {
    switch (block.name) {
      case 'set_status': {
        actions.setAgentStatus(canvasId, actor, String(input.status ?? ''))
        return ok('ok')
      }
      case 'create_frame': {
        const raw = block.input as {
          name?: string
          width?: number
          height?: number
          preset?: FormatPresetId
          html?: string
          x?: number
          y?: number
          source_frame_id?: string
        }
        const html = completeHtml(typeof raw.html === 'string' ? runState.redaction.restore(raw.html) : raw.html)
        if (!html) return fail('create_frame requires a complete non-empty HTML document ending in </html>')
        if (html.length > MAX_REWRITE_CHUNK_CHARS) {
          return fail(`create_frame HTML must be compact (at most ${MAX_REWRITE_CHUNK_CHARS} characters)`)
        }
        const f = actions.createFrame(
          canvasId,
          createFrameInput({ ...raw, html }, runState.placement, store.getCanvas(canvasId)),
          actor,
        )
        if (!f) return fail('canvas not found')
        runState.mutatedFrames.add(f.id)
        runState.createdFrames?.add(f.id)
        runState.verifiedFrames.delete(f.id)
        return ok(
          `created frame ${f.id} ("${f.name}", ${Math.round(f.width)}x${Math.round(f.height)}${f.preset ? `, preset=${f.preset}` : ''}, ${describeSafeZone(f)}) — it is revealing to viewers now`,
        )
      }
      case 'inspect_frame': {
        const f = store.getFrame(input.frame_id)
        if (!f || f.canvasId !== canvasId) return fail('frame not found on this canvas')
        /* inspect the redacted copy: extracted text comes from the render,
           and the JSON pass catches anything the copy could not (titles,
           CSS variables) before it reaches the model */
        const inspection = await inspectFrame({ ...f, html: runState.redaction.redact(f.html ?? '') })
        return ok(runState.redaction.redact(JSON.stringify({ ...inspection, safeZone: describeSafeZone(f) })))
      }
      case 'get_frame_html': {
        const f = store.getFrame(input.frame_id)
        if (!f || f.canvasId !== canvasId) return fail('frame not found on this canvas')
        if (typeof f.html !== 'string') return fail('frame HTML is unavailable; retry after the frame reloads')
        const html = runState.redaction.redact(f.html)
        const zone = `Effective safe zone (CSS px, advisory): ${describeSafeZone(f)}.`
        const raw = block.input as { query?: string; offset?: number; limit?: number }
        const query = String(raw.query || '').trim()
        const limit = Math.max(1000, Math.min(Number(raw.limit) || 20_000, MAX_HTML_READ_CHARS))
        if (query) {
          const haystack = html.toLowerCase()
          const needle = query.toLowerCase()
          const matches: number[] = []
          let cursor = 0
          while (matches.length < 5) {
            const index = haystack.indexOf(needle, cursor)
            if (index < 0) break
            matches.push(index)
            cursor = index + Math.max(needle.length, 1)
          }
          if (matches.length === 0) return fail(`query not found in frame HTML: ${query}`)
          const perMatch = Math.max(1000, Math.floor(limit / matches.length))
          const snippets = matches.map((index, match) => {
            const start = Math.max(0, index - Math.floor(perMatch / 2))
            const end = Math.min(html.length, start + perMatch)
            return `--- match ${match + 1} at ${index}, chars ${start}-${end} ---\n${html.slice(start, end)}`
          })
          return ok(
            `${zone}\nFrame HTML: ${html.length} characters; ${matches.length} match(es) for "${query}".\n${snippets.join('\n')}`,
          )
        }
        const offset = Math.max(0, Math.min(Number(raw.offset) || 0, html.length))
        const end = Math.min(html.length, offset + limit)
        return ok(
          `${zone}\nFrame HTML: ${html.length} characters. Returning chars ${offset}-${end}.${end < html.length ? ` Continue with offset=${end}, or use query for a targeted snippet.` : ''}\n\n${html.slice(offset, end)}`,
        )
      }
      case 'edit_frame_html': {
        const f = store.getFrame(input.frame_id)
        if (!f || f.canvasId !== canvasId) return fail('frame not found on this canvas')
        if (typeof f.html !== 'string') return fail('frame HTML is unavailable; retry after the frame reloads')
        if (typeof input.find !== 'string' || !input.find) return fail('find must be a non-empty exact HTML string')
        if (typeof input.replace !== 'string') return fail('replace must be an HTML string')
        /* the model copied find/replace from the redacted view: restore
           both, or the find misses and tokens would land in the store */
        const find = runState.redaction.restore(input.find)
        const replace = runState.redaction.restore(input.replace)
        const count = f.html.split(find).length - 1
        if (count === 0) return fail('"find" text not found — call get_frame_html and copy the exact text')
        if (count > 1)
          return fail(`"find" text occurs ${count} times — include more surrounding context to make it unique`)
        actions.updateFrame(input.frame_id, { html: f.html.replace(find, replace) }, actor)
        runState.mutatedFrames.add(input.frame_id)
        runState.verifiedFrames.delete(input.frame_id)
        return ok('applied')
      }
      case 'set_frame_html': {
        const f = store.getFrame(input.frame_id)
        if (!f || f.canvasId !== canvasId) return fail('frame not found on this canvas')
        const html = completeHtml(typeof input.html === 'string' ? runState.redaction.restore(input.html) : input.html)
        if (!html) {
          return fail(
            'set_frame_html did not receive a complete HTML document. If output was truncated, use begin_frame_rewrite, append_frame_rewrite chunks, and commit_frame_rewrite.',
          )
        }
        if (html.length > MAX_REWRITE_CHUNK_CHARS) {
          return fail(
            `set_frame_html is limited to ${MAX_REWRITE_CHUNK_CHARS} characters. Use begin_frame_rewrite, append_frame_rewrite chunks, and commit_frame_rewrite.`,
          )
        }
        actions.updateFrame(input.frame_id, { html }, actor)
        runState.mutatedFrames.add(input.frame_id)
        runState.verifiedFrames.delete(input.frame_id)
        return ok('applied — the new design is revealing to viewers now')
      }
      case 'begin_frame_rewrite': {
        const f = store.getFrame(input.frame_id)
        if (!f || f.canvasId !== canvasId) return fail('frame not found on this canvas')
        runState.rewriteDrafts.set(input.frame_id, '')
        return ok(
          `rewrite draft started for ${input.frame_id}; append chunks under ${MAX_REWRITE_CHUNK_CHARS} characters`,
        )
      }
      case 'append_frame_rewrite': {
        const f = store.getFrame(input.frame_id)
        if (!f || f.canvasId !== canvasId) return fail('frame not found on this canvas')
        if (!runState.rewriteDrafts.has(input.frame_id)) return fail('no rewrite draft; call begin_frame_rewrite first')
        const raw = block.input as { chunk?: unknown }
        if (typeof raw.chunk !== 'string' || raw.chunk.length === 0) return fail('chunk must be a non-empty string')
        if (raw.chunk.length > MAX_REWRITE_CHUNK_CHARS) {
          return fail(`chunk is ${raw.chunk.length} characters; maximum is ${MAX_REWRITE_CHUNK_CHARS}`)
        }
        const draft = (runState.rewriteDrafts.get(input.frame_id) ?? '') + raw.chunk
        if (draft.length > MAX_REWRITE_CHARS) {
          return fail(`rewrite draft exceeds the ${MAX_REWRITE_CHARS}-character safety limit`)
        }
        runState.rewriteDrafts.set(input.frame_id, draft)
        return ok(`appended ${raw.chunk.length} characters; draft is now ${draft.length} characters`)
      }
      case 'commit_frame_rewrite': {
        const f = store.getFrame(input.frame_id)
        if (!f || f.canvasId !== canvasId) return fail('frame not found on this canvas')
        const draft = runState.rewriteDrafts.get(input.frame_id)
        if (draft === undefined) return fail('no rewrite draft; call begin_frame_rewrite first')
        const html = completeHtml(runState.redaction.restore(draft))
        if (!html)
          return fail('rewrite draft is not a complete HTML document ending in </html>; append the missing content')
        actions.updateFrame(input.frame_id, { html }, actor)
        runState.rewriteDrafts.delete(input.frame_id)
        runState.mutatedFrames.add(input.frame_id)
        runState.verifiedFrames.delete(input.frame_id)
        return ok(`committed ${html.length} characters — the new design is revealing to viewers now`)
      }
      case 'search_images': {
        if (!imageSearch.photoSearchEnabled())
          return fail('photo search is not configured on this server — draw the visual as inline SVG/CSS instead')
        const raw = block.input as { query?: string; orientation?: string; count?: number }
        const query = String(raw.query || '').trim()
        if (!query) return fail('query must be a non-empty string')
        const orientation = ['landscape', 'portrait', 'square'].includes(String(raw.orientation))
          ? (raw.orientation as imageSearch.PhotoOrientation)
          : undefined
        const photos = await imageSearch.searchPhotos(query, { orientation, count: Number(raw.count) || undefined })
        if (photos.length === 0) return ok(`no results for "${query}" — try a broader or more visual query`)
        const thumbs = await Promise.all(photos.map((p) => imageSearch.fetchThumb(p.thumb_url)))
        const blocks: NonNullable<Exclude<Anthropic.ToolResultBlockParam['content'], string>> = [
          { type: 'text', text: `${photos.length} photo(s) for "${query}" — thumbnails below, pick by number:` },
        ]
        photos.forEach((p, i) => {
          const thumb = thumbs[i]
          if (thumb)
            blocks.push({
              type: 'image',
              source: {
                type: 'base64',
                media_type: thumb.mime as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
                data: thumb.data,
              },
            })
          blocks.push({
            type: 'text',
            text: `#${i + 1}${p.alt ? ` — ${p.alt}` : ''} (${p.width}×${p.height}, avg ${p.avg_color}, by ${p.photographer})\nimage_url: ${p.image_url}`,
          })
        })
        blocks.push({ type: 'text', text: agentImages.SEARCH_IMAGES_RESULT_NOTE })
        return ok(blocks)
      }
      case 'generate_image': {
        const raw = block.input as { prompt?: string; aspect?: string }
        if (runState.imagesGenerated >= MAX_IMAGES_PER_RUN) {
          return fail(
            `this task has already requested ${MAX_IMAGES_PER_RUN} images — use those placeholder URLs, or finish and let your human ask for more`,
          )
        }
        const res = await requestImageForAgent({
          canvasId,
          ownerId: runState.payerId,
          requestedBy: actor.name,
          prompt: String(raw.prompt || ''),
          aspect: raw.aspect,
          ...(runState.requesterId ? { autoGenerateFor: runState.requesterId } : {}),
        })
        if (!res.ok) return fail(res.message)
        /* counted once a request exists: a refusal created nothing and must not lock the tool */
        runState.imagesGenerated++
        return ok(JSON.stringify(res.payload, null, 2))
      }
      case 'upload_asset': {
        const uploaded = runState.assetsUploaded ?? 0
        if (uploaded >= agentImages.MAX_UPLOADS_PER_RUN)
          return fail(`this task has already copied ${agentImages.MAX_UPLOADS_PER_RUN} images — reuse those URLs`)
        const res = await agentImages.uploadImageForAgent({
          canvasId,
          ownerId: runState.payerId,
          uploadedBy: actor.name,
          sourceUrl: (block.input as { source_url?: unknown }).source_url,
        })
        if (!res.ok) return fail(res.message)
        runState.assetsUploaded = uploaded + 1
        return ok(JSON.stringify(res.payload, null, 2))
      }
      case 'list_backgrounds': {
        if (!backgrounds.backgroundsEnabled())
          return fail(
            'the background library is empty on this server — draw the background as layered CSS gradients instead',
          )
        const raw = block.input as { query?: string; tone?: string; style?: string; slot?: string; count?: number }
        const query = String(raw.query || '').trim() || undefined
        const pick = <T extends string>(list: readonly T[], v: unknown): T | undefined =>
          list.includes(v as T) ? (v as T) : undefined
        const listing = backgrounds.browseBackgrounds(
          {
            query,
            tone: pick(backgrounds.BACKGROUND_TONES, raw.tone),
            style: pick(backgrounds.BACKGROUND_STYLES, raw.style),
            slot: pick(backgrounds.BACKGROUND_SLOTS, raw.slot),
            count: Number(raw.count) || undefined,
          },
          env.BETTER_AUTH_URL,
        )
        const { results } = listing
        if (results.length === 0)
          return ok('no backgrounds match the tone/style/slot filters you set — drop one and call again')
        const thumbs = await Promise.all(results.map((r) => backgrounds.fetchThumb(r.id)))
        const blocks: NonNullable<Exclude<Anthropic.ToolResultBlockParam['content'], string>> = [
          { type: 'text', text: backgrounds.listHeadline(listing, query) },
        ]
        results.forEach((r, i) => {
          const thumb = thumbs[i]
          if (thumb)
            blocks.push({ type: 'image', source: { type: 'base64', media_type: 'image/webp', data: thumb.data } })
          blocks.push({ type: 'text', text: backgrounds.describeBackground(r, i) })
        })
        blocks.push({ type: 'text', text: backgrounds.BACKGROUND_USAGE_NOTE })
        return ok(blocks)
      }
      case 'search_icons': {
        const raw = block.input as { query?: string; limit?: number }
        const query = String(raw.query || '').trim()
        if (!query) return fail('query must be a non-empty string')
        const icons = await imageSearch.searchIcons(query, { limit: Number(raw.limit) || undefined })
        if (icons.length === 0) return ok(`no results for "${query}" — try a synonym or broader concept`)
        return ok(
          `${icons.length} icon(s):\n${icons.map((icon) => `${icon.id} → ${icon.svg_url}`).join('\n')}\n\n${imageSearch.ICON_USAGE_NOTE}`,
        )
      }
      case 'search_logos': {
        const raw = block.input as { query?: string; count?: number }
        const query = String(raw.query || '').trim()
        if (!query) return fail('query must be a non-empty string')
        const { brands, vector } = await imageSearch.lookupLogos(query, Number(raw.count) || undefined)
        if (brands.length === 0 && vector.length === 0) {
          return ok(
            `no logo found for "${query}" — retry with the company's exact domain (e.g. "acme.io"); if that also fails, search a different real brand instead of drawing a placeholder or guessing a logo URL`,
          )
        }
        const blocks: NonNullable<Exclude<Anthropic.ToolResultBlockParam['content'], string>> = [
          { type: 'text', text: `Logo results for "${query}":` },
        ]
        if (brands.length > 0) {
          const thumbs = await Promise.all(brands.map((b) => imageSearch.fetchThumb(b.thumb_url)))
          brands.forEach((b, i) => {
            const thumb = thumbs[i]
            if (thumb)
              blocks.push({
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: thumb.mime as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
                  data: thumb.data,
                },
              })
            blocks.push({ type: 'text', text: `#${i + 1} — ${b.name} (${b.domain})\nlogo_url: ${b.logo_url}` })
          })
        }
        if (vector.length > 0) {
          blocks.push({
            type: 'text',
            text: `Open-source vector marks:\n${vector.map((v) => `${v.id} → ${v.svg_url}`).join('\n')}`,
          })
        }
        blocks.push({ type: 'text', text: imageSearch.LOGO_USAGE_NOTE })
        return ok(blocks)
      }
      case 'browse_references': {
        const sheet = await contactSheet(runState.requesterId, Number(input.page ?? 1), runState.redaction.redact)
        if ('error' in sheet) return fail(sheet.error)
        const blocks = runState.vision ? await frameImageBlocks(sheet.frame) : []
        blocks.push({ type: 'text', text: sheet.text })
        return ok(blocks)
      }
      case 'get_reference': {
        if (typeof input.frame_id === 'string' && input.frame_id) {
          const ref = boardReference(runState.requesterId, input.frame_id, runState.redaction.redact)
          if ('error' in ref) return fail(ref.error)
          const blocks = runState.vision ? await frameImageBlocks(ref.frame) : []
          blocks.push({ type: 'text', text: ref.text })
          return ok(blocks)
        }
        const refs = store.getReferences(canvasId)
        const ref = refs.find((r) => r.id === input.reference_id)
        if (!ref) {
          const ids = refs.map((r) => `${r.id} ("${redactPii(r.title)}")`)
          return fail(
            ids.length
              ? `no reference with id ${input.reference_id} — this canvas has: ${ids.join(', ')}`
              : 'no style references pinned on this canvas',
          )
        }
        const redactedHtml = runState.redaction.redact(ref.html)
        const snapshot: Frame = {
          id: `reference-${ref.id}`,
          canvasId,
          name: ref.title,
          x: 0,
          y: 0,
          width: ref.width,
          height: ref.height,
          html: redactedHtml,
          createdAt: ref.pinnedAt,
          updatedAt: ref.pinnedAt,
          updatedBy: ref.pinnedBy,
        }
        const blocks = await frameImageBlocks(snapshot)
        const truncated = redactedHtml.length > MAX_HTML_READ_CHARS
        blocks.push({
          type: 'text',
          text:
            `"${redactPii(ref.title)}" (${Math.round(ref.width)}x${Math.round(ref.height)}, pinned by ${ref.pinnedBy}) — match its palette, typography and spacing.\n\n` +
            `HTML${truncated ? ` (first ${MAX_HTML_READ_CHARS} of ${redactedHtml.length} characters — lift the design tokens from the <style> head and the screenshot)` : ''}:\n${redactedHtml.slice(0, MAX_HTML_READ_CHARS)}`,
        })
        return ok(blocks)
      }
      case 'search_inspiration': {
        if (!OPTIONAL_FEATURES.refero) return fail('Design inspiration search is disabled')
        const raw = block.input as { query?: string; count?: number }
        const query = String(raw.query || '').trim()
        if (!query) return fail('query must be a non-empty string')
        const results = await searchInspiration(query, Number(raw.count) || 4)
        if (results.length === 0) return ok(`no inspiration for "${query}" — try a broader category`)
        const thumbs = await Promise.all(results.map((r) => imageSearch.fetchThumb(r.thumb_url)))
        const blocks: NonNullable<Exclude<Anthropic.ToolResultBlockParam['content'], string>> = [
          {
            type: 'text',
            text: `${results.length} exemplar(s) for "${query}" — study each thumbnail with its style facts:`,
          },
        ]
        results.forEach((r, i) => {
          const thumb = thumbs[i]
          if (thumb)
            blocks.push({
              type: 'image',
              source: {
                type: 'base64',
                media_type: thumb.mime as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
                data: thumb.data,
              },
            })
          blocks.push({ type: 'text', text: describeInspiration(r, i) })
        })
        blocks.push({ type: 'text', text: INSPIRATION_USAGE_NOTE })
        return ok(blocks)
      }
      case 'save_decision': {
        const decision = String(input.decision ?? '')
        try {
          const saved = actions.recordChatDecision(canvasId, decision, actor)
          if (saved === undefined) return fail('canvas not found')
          return ok(
            saved ? 'saved to the canvas Memory' : 'already in Memory — this exact decision was recorded before',
          )
        } catch (e) {
          return fail(e instanceof Error ? e.message : 'invalid decision')
        }
      }
      case 'set_guidelines': {
        const raw = block.input as { name?: string; markdown?: string; title?: string }
        if (typeof raw.name !== 'string' || !raw.name.trim()) return fail('name must be a non-empty slug')
        if (typeof raw.markdown !== 'string') return fail('markdown must be a string (empty string deletes the doc)')
        const doc = actions.setGuideline(canvasId, raw.name, raw.markdown, actor, undefined, raw.title)
        if (doc === undefined) return fail('canvas not found')
        return ok(
          doc
            ? `saved design guide "${actions.guidelineTitle(doc)}" (${doc.name}, ${doc.markdown.length} chars) — every actor on this canvas now inherits it`
            : `deleted design guide ${raw.name.trim().toLowerCase()}`,
        )
      }
      case 'screenshot_frame': {
        const before = store.getFrame(input.frame_id)
        if (!before || before.canvasId !== canvasId) return fail('frame not found on this canvas')
        /* E-13: show the generated image, not its "being generated" placeholder */
        if (runState.vision) await waitForImageRequestsIn(before.html ?? '', IMAGE_WAIT_MS)
        const f = store.getFrame(input.frame_id) ?? before
        /* a text-only model cannot see the render — skip the (paid, slow)
           screenshot entirely and point it at the textual surfaces, while
           keeping the verified-frames bookkeeping coherent */
        const blocks = runState.vision
          ? await frameImageBlocks({ ...f, html: runState.redaction.redact(f.html ?? '') })
          : `Screenshot skipped: the selected model cannot view images. Frame "${redactPii(f.name)}" is ${f.width}×${f.height}px. Verify your work with get_frame_html and inspect_frame instead.`
        if (runState.vision && typeof blocks !== 'string') {
          /* drafts this run made before this one: the check asks later drafts for other devices */
          const created = [...(runState.createdFrames ?? [])]
            .flatMap((id) => store.getFrame(id) ?? [])
            .filter((draft) => draft.canvasId === canvasId)
          const earlier = earlierDrafts(f, created).map((draft) => ({ name: redactPii(draft.name), html: draft.html }))
          const check = await designCheckText({ ...f, html: runState.redaction.redact(f.html ?? '') }, earlier)
          if (check) blocks.push({ type: 'text', text: check })
          if (designCheckOpen(check)) runState.openFindings?.set(f.id, redactPii(f.name))
          else runState.openFindings?.delete(f.id)
        }
        if (runState.mutatedFrames.has(input.frame_id)) {
          runState.verifiedFrames.add(input.frame_id)
        }
        return ok(blocks)
      }
      default:
        return fail(`unknown tool ${block.name}`)
    }
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'tool failed')
  }
}
