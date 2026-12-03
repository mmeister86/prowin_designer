# Referenzboards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reference boards in three scopes (proWIN, team, personal) that the Resident agent uses as a live style source, with a read-only gallery for everyone who may see them.

**Architecture:** A board is a normal canvas marked in a new `reference_boards` table. An in-memory index (like `server/workspaces.ts`) answers synchronously, so `canAccessCanvas` gets one thin hook: for a board, only `isBoardMaintainer` decides. Agent tools and the gallery read boards through visibility checks in `server/prowin/`.

**Tech Stack:** TypeScript, Express, drizzle (PGlite or Postgres), puppeteer renders via `renderFrame`, React and vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-referenzboards-design.md`

## Global Constraints

- New logic lives in `server/prowin/`, `shared/prowin/` and `src/prowin/`. Core files get only an import and a call.
- Migration number 0044, table `reference_boards`, scopes `prowin` | `team` | `personal`.
- One `personal` board per user and one `team` board per workspace; any number of `prowin` boards.
- Board images go only to Requesty runs whose requester may see the board. Never to Magnific.
- A run without `requesterId` sees only proWIN boards.
- `/a/` URLs are handed to the agent only for image-only frames on the requester's **own personal** board. Every other board frame is a style reference, and its `/a/` URLs are masked in the HTML text.
- Prompt priority: `DESIGN-prowin.md` comes first, then the canvas's pinned references, then boards (personal before team before proWIN).
- UI copy is German, in the existing "Du" voice.
- Sharing lock message (exact): `Referenzboards lassen sich nicht teilen.`

## Decisions taken while planning (deviations from the spec, by delegation)

- The team-board creation button and the admin mark/unmark toggle live in the new "Referenzen" tab, not in the workspace settings or the canvas menu. This keeps the UI in `src/prowin/`.
- Admins are cached in memory. They are refreshed at boot, on `promote()`, and every 60 s, which also catches better-auth `set-role`. A demoted admin can keep editing a proWIN board for up to 60 s.
- Publishing to the community gallery counts as sharing and is blocked for boards.

## Review Focus

1. A deleted board canvas leaves a stale in-memory mark. Lookups skip boards whose canvas is gone, and `ensurePersonalBoard` recreates the board. Test this in Task 1.
2. A team lead loses their role or leaves the workspace and immediately loses edit and the agent's team material. Test this in Task 1 (maintainer and visibility after `setRole` or `removeMember`).
3. A workspace is deleted while its team board exists. The board disappears from the gallery and from runs, and nobody can edit it. Test this in Task 1.
4. An admin marks a canvas that is shared by link, has members, sits in a workspace or is published. The server answers 409 and creates no mark. Test this in Task 2.
5. The requester's private image frame holds text or several images, so it is a designed frame and gets no reuse URL. Test this in Task 3.

---

### Task 1: Board data, in-memory index and access hook

**Files:**

- Create: `shared/prowin/referenceBoards.ts`, `server/prowin/referenceBoards.ts`, `server/db/migrations/0044_reference_boards.sql` (via drizzle-kit)
- Modify: `server/db/schema.ts` (table), `server/access.ts` (hooks in `canAccessCanvas` and `hasDurableCanvasAccess`), `server/auth.ts` (`promote()` calls `noteAdmin`; `user.create.after` calls `ensurePersonalBoard`), `server/index.ts` (`await hydrateReferenceBoards()` right after `hydrateWorkspaces()`)
- Test: `tests/referenceBoards.test.ts` (PGlite plus a mocked `db`, as in `tests/agentImageRequests.test.ts`)

**Interfaces (produces):**

```ts
// shared/prowin/referenceBoards.ts
export type ReferenceBoardScope = 'prowin' | 'team' | 'personal'
export interface ReferenceBoardFrameSummary { id: string; name: string; width: number; height: number }
export interface ReferenceBoardSummary {
  canvasId: string; name: string; scope: ReferenceBoardScope
  workspaceId?: string; workspaceName?: string; canEdit: boolean; frames: ReferenceBoardFrameSummary[]
}
export interface ReferenceBoardsResponse {
  boards: ReferenceBoardSummary[]
  /** workspaces where the viewer is owner/creator and no team board exists yet */
  teamBoardCreatable: { workspaceId: string; name: string }[]
  /** present when ?canvasId= was given and the viewer is an admin who owns that canvas */
  markable?: { canvasId: string; marked: boolean; eligible: boolean }
}
export const SHARE_BLOCKED = 'Referenzboards lassen sich nicht teilen.'

// server/prowin/referenceBoards.ts
export interface ReferenceBoardRecord { canvasId: string; scope: ReferenceBoardScope; workspaceId?: string; createdBy: string; createdAt: number }
export class ReferenceBoardError extends Error { constructor(public status: number, message: string) }
export async function hydrateReferenceBoards(): Promise<void>   // rows + admin ids, starts the 60 s unref'd admin refresh
export function noteAdmin(userId: string): void
export function boardOf(canvasId: string): ReferenceBoardRecord | undefined   // undefined when the canvas no longer exists
export function isBoardMaintainer(userId: string | undefined, board: ReferenceBoardRecord): boolean
export function boardAccess(userId: string | undefined, canvas: Canvas): boolean | undefined   // undefined = not a board
export function canSeeBoard(userId: string | undefined, board: ReferenceBoardRecord): boolean
export function visibleBoards(userId: string | undefined): ReferenceBoardRecord[]   // personal, team, prowin order
export async function markBoard(canvasId: string, scope: ReferenceBoardScope, opts: { createdBy: string; workspaceId?: string }): Promise<ReferenceBoardRecord>
export async function unmarkBoard(canvasId: string): Promise<void>
export async function ensurePersonalBoard(userId: string): Promise<ReferenceBoardRecord>
export async function createTeamBoard(workspaceId: string, userId: string): Promise<ReferenceBoardRecord>
export function shareBlockedReason(canvasId: string): string | null
```

Rules:

- Maintainer: `prowin` → the user is in the admin set; `team` → `hasRole(workspaceId, userId, 'creator')`; `personal` → `canvas.ownerId === userId`.
- Visibility: `prowin` → any signed-in `userId`; `team` → `isWorkspaceMember(workspaceId, userId)` and the workspace still exists; `personal` → the canvas owner.
- `markBoard` throws 409 when the canvas is already marked, has `linkAccess === 'edit'`, has `memberIds`, has a `workspaceId` or has `publishedAt`, or when a uniqueness constraint is violated. It throws 404 when the canvas is missing.
- `ensurePersonalBoard` creates the canvas `Mein Referenzboard` (owner = user). It is idempotent, and it recreates the board when the marked canvas was deleted.
- `createTeamBoard` requires `hasRole(workspaceId, userId, 'creator')` (403 otherwise) and creates the canvas `Team-Referenzboard: <workspace name>` owned by `userId`, outside the workspace.
- Schema: `canvas_id` text PK, FK to `canvases.id` on delete cascade; `scope` text not null; `workspace_id` text, FK to `workspaces.id` on delete cascade; `created_by` text not null; `created_at` bigint. Add a unique index on `created_by` where `scope = 'personal'` and a unique index on `workspace_id` where `scope = 'team'`.

- [ ] **Step 1: Write the failing tests** in `tests/referenceBoards.test.ts`:
  - `personal board: only its owner maintains and sees it`: `boardAccess(owner)` is true and `boardAccess(other)` is false; `canSeeBoard(other)` is false.
  - `proWIN board: admins maintain, every signed-in user sees, nobody else edits`: `noteAdmin('admin')`, mark an admin-owned canvas; `boardAccess('consultant')` is false, `canSeeBoard('consultant')` is true and `canSeeBoard(undefined)` is false.
  - `team board follows the live role`: a creator can edit and a member sees but cannot edit. After `setRole(creator → member)` that person cannot edit; after `removeMember` they cannot see.
  - `board access ignores link, member and workspace branches`: a board canvas with `linkAccess: 'edit'` forced in the store still gives `canAccessCanvas(stranger)` false.
  - `refuses to mark a shared canvas` (each of linkAccess edit, memberIds, workspaceId, publishedAt gives 409 and no row) and `refuses a second personal board`.
  - `ensurePersonalBoard is idempotent and recreates a deleted board`.
  - `deleted workspace hides its team board` (`visibleBoards` excludes it; `isBoardMaintainer` is false).
  - `shareBlockedReason` returns `SHARE_BLOCKED` for a board and `null` otherwise.
- [ ] **Step 2:** Run `bun run test -- tests/referenceBoards.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Add the schema table, then run `npx drizzle-kit generate --name reference_boards` and check that `0044_reference_boards.sql` contains both partial unique indexes and both FKs.
- [ ] **Step 4:** Implement both modules and the four thin hooks. In `access.ts`, the first line of both functions is `const board = boardAccess(userId, canvas); if (board !== undefined) return board`.
- [ ] **Step 5:** Run `bun run test -- tests/referenceBoards.test.ts tests/access.test.ts tests/workspaces.test.ts tests/admin.test.ts` and `bun run typecheck`. Expected: PASS.
- [ ] **Step 6:** Commit `feat(prowin): reference board marks, scopes and access hook`.

### Task 2: Gallery routes, sharing lock and onboarding

**Files:**

- Create: `server/prowin/referenceBoardRoutes.ts` (`createReferenceBoardRouter(deps: { requireCanvas })`)
- Modify: `server/index.ts`: mount the router; guard `PATCH /api/canvases/:id` (only `linkAccess === 'edit'`), `POST /api/canvases/:id/members`, `PUT /api/canvases/:id/workspace` (non-null target) and `PUT /api/canvases/:id/publish`. Each guard is `const blocked = shareBlockedReason(c.id); if (blocked) return res.status(409).json({ error: blocked })`.
- Test: `tests/referenceBoardRoutes.test.ts` (real server via `tests/harness.ts`, `startServer({ ADMIN_EMAILS: 'boss@test.dev' })`)

**Interfaces:**

- Consumes: everything from Task 1.
- Produces these routes (signed-in only):
  - `GET /api/reference-boards?canvasId=` returns `ReferenceBoardsResponse`. It calls `ensurePersonalBoard` first. Frames exclude `demo` and `hidden`. `canEdit = isBoardMaintainer`.
  - `GET /api/reference-boards/frames/:frameId.png` returns 404 unless the frame's canvas is a board that the viewer `canSeeBoard`. It serves through `getImage(frame, { ext: 'png' })` from `server/previews.ts`.
  - `PUT /api/reference-boards/prowin/:canvasId` (admin and canvas owner, else 403) → `markBoard(..., 'prowin')`. `DELETE` on the same path is admin-only (403 otherwise) → `unmarkBoard`.
  - `POST /api/reference-boards/team` with `{ workspaceId }` → `createTeamBoard`, returns `{ canvasId }`.
  - `ReferenceBoardError` maps to its status, with `{ error: message }`.

- [ ] **Step 1: Write the failing tests:**
  - `new account gets Mein Referenzboard` (it is in `GET /api/canvases` and in the gallery with scope `personal`).
  - `visibility matrix`: admin, team lead, team member, member of another team and a person without a team. Each gets the expected `boards[].scope` set from the list, and status 200 or 404 for a preview of a frame on each board.
  - `consultant cannot open or edit a proWIN or team board` (`GET /api/canvases/:id` gives 403, WS join is closed).
  - `sharing lock`: a board answers 409 with `SHARE_BLOCKED` for link edit, invite, move into a workspace and publish; `linkAccess: 'none'` stays 200.
  - `marking a shared canvas answers 409` and `a non-admin cannot mark` (403).
  - `team board: creator creates once, second create is 409, member gets 403`.
- [ ] **Step 2:** Run `bun run test -- tests/referenceBoardRoutes.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the router and the guards.
- [ ] **Step 4:** Run `bun run test -- tests/referenceBoardRoutes.test.ts tests/access.test.ts tests/community.test.ts tests/workspaces.test.ts`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(prowin): reference board gallery routes and sharing lock`.

### Task 3: Resident agent: kickoff, browse_references, live get_reference

**Files:**

- Create: `server/prowin/referenceBoardAgent.ts`
- Modify: `server/resident.ts`: append `referenceBoardKickoff(runState.requesterId)` after `referenceList` in the kickoff; add the `browse_references` tool definition; give `get_reference` an optional `frame_id`; add the execTool cases, which render via the existing `frameImageBlocks`.
- Test: `tests/referenceBoardAgent.test.ts` (mock `../server/screenshot.ts` and `../server/thumbs.ts`; seed the store and Task 1 marks directly)

**Interfaces:**

- Consumes: `visibleBoards`, `boardOf`, `canSeeBoard` and `ReferenceBoardRecord` from Task 1.
- Produces:

```ts
export const REFERENCES_PER_SHEET = 12
export const BROWSE_REFERENCES_DESCRIPTION: string
export interface BoardFrame {
  frame: Frame
  board: ReferenceBoardRecord
  boardName: string
}
export function boardFramesFor(requesterId: string | undefined): BoardFrame[] // personal, team, prowin; no demo/hidden frames
export function referenceBoardKickoff(requesterId: string | undefined): string // '' when no frames
export function reusableAssetUrl(html: string): string | null // image-only frame → its single /a/ URL
export function maskAssetUrls(html: string): string // /a/<id>.<ext> → "[style reference image]"
export async function contactSheet(
  requesterId: string | undefined,
  page: number,
): Promise<{ frame: Frame; text: string } | { error: string }>
export function boardReference(
  requesterId: string | undefined,
  frameId: string,
  redact: (html: string) => string,
): { frame: Frame; text: string } | { error: string }
```

- Kickoff text: the heading `Reference boards (style sources):`, one line per board (`- <name> (<scope>, <n> frames)`), then the instruction to call `browse_references` before designing. Add the priority sentence from the Global Constraints, plus: only frames marked `reuse:` may be embedded; everything else is a style reference only.
- The contact sheet is a synthetic `Frame` 1600 px wide: a 4-column grid of thumbnails (`thumbs.getStored(f) ?? thumbs.create(f)`, as `data:image/jpeg;base64` URIs, which the frame CSP allows), each with its number. The text lists `#<n> <frame_id> "<name>" — <board> (<scope>)`, plus ` reuse: <absolute /a/ URL>` only when the board is the requester's personal board and `reusableAssetUrl` matched. Pages are 1-based; a page out of range returns an error that names the page count.
- `reusableAssetUrl` matches when the visible text (tags stripped, whitespace trimmed) is empty and the HTML holds exactly one distinct `/a/` URL in an `<img src>` or a CSS `url(...)`.
- `boardReference` returns an error unless `boardOf(frame.canvasId)` exists and `canSeeBoard(requesterId, board)` holds, checked on every call. The frame for rendering uses the redacted HTML. The text holds `maskAssetUrls(redacted)`, unless the frame is reusable on the requester's personal board.
- `get_reference`: with `frame_id` it goes to `boardReference`; with `reference_id` it behaves as before.

- [ ] **Step 1: Write the failing tests:**
  - `kickoff lists personal, team and proWIN boards for a team member and only proWIN without requester`.
  - `kickoff is empty when no boards are visible`.
  - `contact sheet numbers frames, pages by 12 and offers reuse only for own image-only frames`: an own image-only frame has `reuse:`; an own designed frame (text plus image) and a proWIN image-only frame have none.
  - `boardReference refuses frames of boards the requester cannot see` (another person's personal board, a foreign team board, a frame on a non-board canvas).
  - `boardReference masks asset URLs except for own reusable frames, and redacts PII` (an e-mail address in the HTML is gone from the text).
  - `reusableAssetUrl` table: `<img src="/a/x.jpg">` gives the URL; a background `url(/a/x.jpg)` gives the URL; two images give null; an image with text gives null.
  - `live`: a frame added to the proWIN board after a first `boardFramesFor` call appears in the next one.
- [ ] **Step 2:** Run `bun run test -- tests/referenceBoardAgent.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the module and the resident wiring.
- [ ] **Step 4:** Run `bun run test -- tests/referenceBoardAgent.test.ts tests/prowinRedactWiring.test.ts tests/agentImageSourcing.test.ts tests/requestyResident.test.ts` and `bun run typecheck`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(prowin): resident agent reads reference boards`.

### Task 4: "Referenzen" gallery tab

**Files:**

- Create: `src/prowin/referenceBoards.ts` (fetch helpers), `src/prowin/ReferenceBoardsPanel.tsx`
- Modify: `src/components/ActivityPanel.tsx`: a new tab `references` labelled `Referenzen` before `Designwissen`, with an icon from `ui/icons.tsx`.
- Test: `tests/referenceBoardsPanel.test.tsx` (same style as `tests/imageRequestsPanel.test.tsx`)

**Interfaces:** Consumes `ReferenceBoardsResponse` and the routes from Task 2.

The panel shows sections in the order `Meins`, `Team <workspaceName>`, `proWIN`. Each is a grid of preview images from `/api/reference-boards/frames/<id>.png`; a click opens a `Modal` with the large image. `canEdit` adds a "Board öffnen" link (`/c/<canvasId>`). An empty personal board shows: `Zieh Bilder oder Entwürfe auf Dein Referenzboard, um den Stil des Agenten zu lenken.` For every `teamBoardCreatable` entry there is a button `Team-Referenzboard für <name> anlegen`. When `markable.eligible` holds, a `Switch` labelled `Als proWIN-Referenzboard markieren` is shown. Use `src/components/ui` primitives only.

- [ ] **Step 1: Write the failing tests:**
  - `renders the three sections in order with previews`.
  - `shows the open-board link only where canEdit`.
  - `creates a team board and reloads`.
  - `admin toggle marks the current canvas`.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `bun run test -- tests/referenceBoardsPanel.test.tsx` and `bun run lint`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(prowin): references tab with board gallery`.

### Task 5: Docs and full verification

**Files:** `.context/TECHSTACK.md` (one paragraph on reference boards), `docs/superpowers/specs/2026-12-03-referenzboards-design.md` (record the three planning decisions above), `docs/prowin/doop-fork-umsetzung.md` (short note under § 11 next to the image pipeline).

- [ ] **Step 1:** Update the docs.
- [ ] **Step 2:** Run `bun run typecheck`, `bun run lint`, `bun run format:check`, `bun run test --maxWorkers=4 --exclude tests/claudeExtension.test.ts`, then `bun run test tests/claudeExtension.test.ts --maxWorkers=1`. Expected: all green.
- [ ] **Step 3:** Commit `docs(prowin): reference boards`.
