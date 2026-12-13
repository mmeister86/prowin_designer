# TECHSTACK - doop

## 1. Language and Runtime

- TypeScript 5.9 (strict mode) - primary language across `server/`, `src/`, and `shared/`.
  `bun run typecheck` uses `tsgo` (`@typescript/native-preview`, the TypeScript 7 Go compiler) for
  speed; the JS `typescript` package serves editors and the ESLint parser.
- Node.js - runtime; `tsx` 4.23.9 runs server TypeScript directly with no build step, both in dev
  (`tsx watch`) and prod (`NODE_ENV=production tsx server/index.ts`).
- Bun 1.3.10 - pinned via `packageManager` in `package.json`; used as the package manager and
  script runner, not as the server runtime.
- Rust (stable) - `desktop/src-tauri`, the Tauri desktop shell.

## 2. Core Frameworks and Libraries

- Express 4.19.2 - HTTP server framework in `server/`.
- React 18.3.1 - UI framework in `src/`.
- Zustand 4.5.4 - client-side state management.
- Element links use `/c/<canvasId>?frame=<frameId>&selector=<encoded CSS selector>`.
  `src/lib/elementLink.ts` owns copying from the element toolbar and Layers menu;
  `Stage.tsx` focuses its page and frame; `FrameView.tsx` resolves the selector in
  the ready iframe, including script-created elements, and falls back to frame
  details if it no longer resolves. Browser regressions in
  `tests/pageCanvasBrowser.test.ts` cover initial loading, cross-page links,
  clipboard round trips, history and script-created or script-removed elements.
- Radix UI primitives (`@radix-ui/react-*`, ^1.x-2.x) + shadcn 4.19.0 - accessible UI primitives
  generated into `src/components/ui`.
- `@anthropic-ai/sdk` 0.115.0 and `@modelcontextprotocol/sdk` 1.32.2 - power the built-in Doop
  Agent and the MCP server that lets external agents (e.g. Claude Code) design on a canvas.
- `ws` 8.18.0 - WebSocket server for realtime multiplayer (cursors, presence, frame edits,
  activity feed) over one room per canvas.

## 3. Data and Persistence

- PostgreSQL 16 (`postgres:16-alpine` in `docker-compose.yml`) - primary database.
- drizzle-orm 0.45.2 + drizzle-kit - schema in `server/db/schema.ts` and
  `server/db/auth-schema.ts`; migrations generated via `npx drizzle-kit generate` into
  `server/db/migrations`, applied at boot by `server/db/index.ts` (never by drizzle-kit itself).
- `@electric-sql/pglite` 0.5.4 - embedded Postgres so `bun run dev` works with zero external
  services.
- `pg` 8.22.0 - Postgres driver for the real-database path.
- TASK-32 adds optional `Frame.preset`, backed by nullable `frames.preset` and migration
  `0041_frame_presets`. The five IDs and exact CSS-pixel sizes live in
  `shared/prowin/formats.ts`; legacy frames keep no preset. New manual frames use
  `FramePresetDialog`; server actions enforce canvas-scoped Creator resize rights
  across REST, MCP, Resident, history restore and live drag. Copies preserve source
  provenance; explicit custom-size history restore needs current Creator authority
  without a live source. See `docs/superpowers/reports/2026-11-02-format-presets.md`.

## 4. Canvas Drawing

- Canvas zoom: the camera runs from 8% to 1600% (`MAX_ZOOM`, mirrored by `FOLLOW_MAX_ZOOM`).
  `Stage.tsx` lays the `.world` out at CSS zoom k, the settled camera zoom clamped
  to 1-16, and its transform carries only the camera's movement since (`scale(zoom / k)`).
  Chromium passes k into each frame iframe (and the drag preview) as pixel density, so frame
  documents keep design-px viewports and rasterize at k×, out of process too (a transform on
  the iframe only stretched a 1× raster there); k is the whole number at or above the zoom,
  since the iframe box snaps to whole pixels and only a whole k keeps every design size exact.
  Elsewhere (`FRAME_DOCUMENTS_TAKE_ZOOM_AS_DENSITY` false) each `FrameView` iframe undoes k (`zoom: 1/k`, `scale(k)`); `src/lib/layoutZoom.ts` snaps k to a
  float32 whose inverse multiplies back to exactly 1, since engines multiply zoom in float32.
  WebKit (the desktop app) rasterizes a composited layer at its CSS size, so a transform-only
  scale went soft past 100%. Both engines tile what is on screen, so backing memory follows the
  viewport, not k. From 300% a 1px pixel grid fades in over the frames (full at 500%). Frame
  names live in a screen-space layer (`FrameLabelLayer`), placed from `--vx`/`--vy`/`--zoom`, so
  they keep size, gap and crisp text at every zoom.
- `src/lib/tools.ts` defines bottom-toolbar tools and shortcuts. `Stage.tsx` delegates drawing
  gestures and world-space previews to `CanvasDrawing.tsx`; Space/middle-button panning takes
  precedence over drawing.
- `src/lib/drawing.ts` creates rectangles, circles, straight and cubic Bézier SVG paths, text and empty
  frames through the existing frame API. Drawing inside a frame appends a positioned HTML/SVG
  layer. Standalone elements use frame persistence with a `data-doop-canvas-element` body marker
  for transparent canvas chrome; no separate shape schema or protocol is required.
- The pen snaps to the nearest anchor on its unfinished path within eight screen pixels,
  highlights the target, and previews a closed curve when approaching the first anchor.
  Alt bypasses snapping. Double-clicking a native path opens `PathEditor.tsx`: anchors and
  Bézier handles can be dragged, and points can switch between corners and curves or be deleted.
  Drawing and editing use 0.75px guide strokes, 5px anchor markers and 4px handle markers at every
  zoom. Invisible 18px editing targets keep the smaller markers easy to grab.
  Each completed edit is one undo step. Alt moves a handle independently; Shift constrains
  its angle. `pathEditing.ts` reads existing line/cubic SVGs, preserves their affine transforms,
  resizes standalone bounds, and refuses to overwrite a concurrently changed path. The editor
  overlays the world canvas while the iframe hides the original through a transient marker.
  It refreshes geometry from the latest store state after saves, undo/redo, and remote changes,
  so an undo issued while a save finishes cannot leave stale anchors in the editor.
  Selecting an anchor or handle does not edit it until the pointer moves two screen pixels.
  Path saves send `expectedUpdatedAt` to the frame PATCH route. The server checks it synchronously
  before writing and returns HTTP 409 with the current frame on a conflict; the editor reloads
  that version without recording an undo step. Frame timestamps advance monotonically, even
  for multiple writes in the same millisecond, so concurrent saves cannot share a version.
  Delayed HTTP save responses cannot replace a newer frame received through the room.
- Saves are serialized, tracked by undo/redo, and scoped to the originating canvas/page. Each
  completed gesture has its own undo entry. The Layers panel shows the drawing's `data-name`.
  Completed saves survive navigation; unfinished drafts are cancelled. Drawing shortcuts leave
  native fields and rich-text editors alone, except for the drawing textarea's save/cancel keys.
- `DrawingMove.tsx` renders an unclipped drag preview and highlights the destination frame.
  The iframe runtime hit-tests the pointer in browser paint order and measures CSS layout
  size separately from transformed bounds. Pending pointer events are buffered until its
  reply, so fast drags and cancellation remain reliable. `src/lib/drawingMove.ts` preserves markup and translates coordinates when
  moving drawings into, between, and out of frames. Transfers save the destination before
  removing the source and use one undo entry; a failed prerequisite leaves the original intact.
  Rollback keeps a detached copy if its content, name, geometry, page, or flags changed after creation.
- A selected element inside a frame is dressed the way Paper draws a selection: a one-pixel
  outline, a square grip in each corner, grabbable unmarked edges, and a `W × H` badge underneath
  (`ElementResizeHandles.tsx`; geometry in `src/lib/elementResize.ts`). A drag opens the runtime's
  style gesture (`styleGesture` begin / commit / cancel in `frameBridge.ts`), previews inline
  `width` / `height` in the live document on every move and commits once on release as a discrete
  undo step, the same properties the Design panel's Size fields write. Pulling a west or north
  side outward still grows the box (flow layout places the element; the drag changes its size,
  never its place). Deltas are measured from the computed size, so a content-box element keeps
  its padding, divided by the element's render scale, and re-anchored while a pinch owns the
  finger. Shift keeps the aspect ratio (letting go puts the other axis back); Esc, or the grips
  leaving mid-drag, cancels. The runtime's hit info carries `sizable` and `locked`, so inline
  text runs, rotated or skewed elements, locked layers, locked frames and the Comment tool get no
  grips. `tests/elementResize.test.ts` covers the geometry and `tests/elementResizeBrowser.test.ts`
  drags the grips in Chromium.
- `tests/drawing.test.ts` covers geometry, serialization and persistence; `drawingBrowser.test.ts`
  exercises the toolbar and gestures in Chromium, including Bézier paths, frame transfers,
  cancellation, mobile input, and coexistence with canvas comment pins and reply fields.
  `tests/drawingMove.test.ts` covers transfer persistence, locks, failed saves and rollbacks,
  creation queued with transfers, and undo/redo. Browser regressions cover transformed shapes,
  stacking contexts, covered shapes, and delayed hit-test replies.

## 5. Security and Secrets

- better-auth 1.6.35 - authentication: email/password and Google / Apple
  sign-in (social providers, `GOOGLE_*` / `APPLE_*` client pairs; the iOS app
  signs in with Apple natively against `APPLE_APP_BUNDLE_IDENTIFIER`). Configuration and secrets
  (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, provider client IDs/secrets) come from the
  environment (`.env`, documented in `.env.example`); never committed.
- When Google or Apple verifies the address of an unverified password account and
  `REQUIRE_EMAIL_VERIFICATION` is in force, `linkVerifiedProviderEmail` (`server/auth.ts`) deletes
  the account's password first, so a stranger who signed up with that address cannot log in once
  the owner links it (upstream #391, `tests/appleSignIn.test.ts`).
- Auth rate limits are per client IP. Behind a proxy that adds `X-Forwarded-For` hops, set
  `AUTH_IP_HEADERS` to the one header the edge overwrites (e.g. `x-real-ip`) or
  `AUTH_TRUSTED_PROXIES` to the proxies' exact addresses (`loadIpAddressConfig` in `server/auth.ts`,
  upstream #449, `tests/authIpResolution.test.ts`); unset leaves better-auth's default.

## 6. Build and Dependency Management

- Bun 1.3.10 - package manager; lockfile at `bun.lock`, installed with `bun install
--frozen-lockfile` in CI.
- Vite 8 (Rolldown-based) - frontend build tool (`vite build`), with `@vitejs/plugin-react` 6.

## 7. Testing Stack

- [M4 acceptance matrix](../docs/prowin/m4-abnahme.md): role/template protection, persistence, export evidence and open manual platform checks.
- Vitest 5 - unit/integration tests across `server/` and `src/`; run via `bun run test`
  (`vitest run`). Tests live in `tests/`.
- For the local full-suite acceptance, run `bun run test --maxWorkers=4 --exclude tests/claudeExtension.test.ts`,
  then `bun run test tests/claudeExtension.test.ts --maxWorkers=1`. The extension test writes
  into `public/claude-extension`, which can reload Vite browser fixtures when run concurrently.
  Both groups are required. Every suite that drives Chromium starts its Vite server through
  `tests/browserVite.ts` (`createBrowserVite`), which turns the file watcher and HMR off, so edits
  in the checkout during a run no longer reload open fixture pages (TASK-73).
  The [M1 acceptance matrix](../docs/prowin/m1-abnahme.md) records
  integration removal, retained core functions, Pexels key gating, Memory decisions and native test limits.

## 8. CI/CD and Delivery

- GitHub Actions:
  - `.github/workflows/ci.yml` - gates `typecheck`, `lint` + `format:check` + `doc-lint`, `build`
    and `test` (four vitest shards) as parallel jobs on push to `main` and on PRs, cancelling
    superseded PR runs; a separate job lints the PR title with commitlint (PRs land on
    `main` as a squash, so the PR title becomes the commit subject).
  - `.github/workflows/desktop.yml` / `desktop-release.yml` - Tauri desktop app CI and DMG
    release (tag `desktop-v*`, universal macOS build, optional Apple signing/notarization).

## 9. Infrastructure and Deployment

- Docker - `Dockerfile` + `docker-compose.yml`; `docker compose up` runs the app container
  (port 4400) and a `postgres:16-alpine` db container for self-hosting.

## 10. Frontend Stack

- React 18.3.1 + Vite 8 - SPA, entry at `index.html`.
- Tailwind CSS 4.3.3 (`@tailwindcss/vite` 4.3.3) - styling; `tw-animate-css` 1.4.0 for animation
  utilities. Design tokens in `src/styles.css` (see `.context/DESIGN.md`).
- Tauri 2.9.0 (`@tauri-apps/cli`, `desktop/src-tauri`) - desktop app wrapper around the web build.
- Home (`src/pages/Home.tsx`, `src/components/HomeHero.tsx`): a 12.5px rail (canvases, workspaces,
  explore, resources, agents, an Ask Doop pill bound to ⌘/), New canvas in the top bar, and
  a hero over the brand's gradient wave: the hopping Disc-D, a greeting, a strip of suggestion chips
  (the "on" chip wears the drifting colour beam from `src/styles.css`) and a composer. A prompt makes
  a canvas named after it (`src/lib/homePrompt.ts`), queues it as the first board card asking for N
  drafts, and opens the canvas; a card that cannot queue rides along as the canvas composer's draft.
  `GET /api/canvases` adds `people` (owner, then members) for the tiles' avatar stacks.
  The rail is `src/components/AppRail.tsx`, mounted by Home, Automations, Integrations, Community,
  Workspace and Admin alike (a page's own group, such as a workspace's panes, goes in as children;
  Settings draws its own rail from the same `ui/dash.tsx` parts); it owns
  the ⌘K search palette (`CanvasSearchModal.tsx`), the connect-an-agent modal, the collapsed
  narrow state (remembered in `localStorage` under `doop-rail`) and the account face at the bottom.
  From another page the rail sends scope picks home as `/?scope=` and new workspaces as
  `/?workspace=new`.

## 11. Developer Experience Tooling

- oxlint 1.x + oxlint-tsgolint (type-aware rules) - lint, config in `.oxlintrc.json`; ESLint 10 with
  the typescript-eslint parser runs only the `process.env` ban in `eslint.config.js`.
- Prettier 3.9.6 - formatting (no semicolons, single quotes, printWidth 120), config in
  `.prettierrc.json`.
- Husky 9.1.7 + lint-staged 17.3.0 - pre-commit hook runs `lint-staged` (`.husky/pre-commit`).
- commitlint 21.2.2 (`@commitlint/config-conventional`) - conventional commit / PR title linting,
  config in `commitlint.config.js`.

## OSS integration scope

The integration registries are empty in the proWIN fork. External design imports are removed;
frame exports offer PNG/JPG with progress feedback and desktop saving.
Figma, Canva and PSD are deferred. Migration 0019 is reserved for the deferred Figma integration;
the OSS journal skips it while retaining the shared migration tags and timestamps for 0020–0022.
Private model accounts are removed; the authenticated legacy API returns 410 and migration 0039
drops their credentials. The default server provider is Requesty EU. Creator/Admin Local Agent
execution remains a separate opt-in with current role and canvas checks. Explicit legacy server
providers remain pending the later boot-guard/egress work; server image models were replaced by
Magnific One in M5; M1 acceptance does not certify exclusive EU egress or native client distribution.
Image path (M5): Magnific One is the only image model (`IMAGE_MODELS`, `server/prowin/magnific.ts`,
fixed `quality`/`medium`/`1k`, one POST per confirmation, 3 s polling). `generate_image` (MCP and
Resident) files an image request (`server/prowin/imageRequests.ts`, table `image_requests`,
append-only `image_request_confirmations`, migration 0043); for MCP agents a signed-in person confirms it through
the browser-session-only route, while the Resident's request is confirmed right away in the name of the person who gave the task (E-13, `confirmImageRequestForRequester`, same access and limits; `screenshot_frame` waits for running images), after the PII filter (`imagePrompt.ts`) and the count-based limits
`IMAGE_GENERATIONS_PER_DAY` / `IMAGE_GENERATIONS_PER_USER_PER_DAY` / `MCP_GENERATIONS_PER_MIN`.
The stable `/ir/<id>` URL shows a placeholder until the asset exists. The frame CSP blocks external image URLs, and server renders (`screenshot_frame`, exports) apply the same policy, so agents copy stock photos, icons and logos with `upload_asset` (Resident and MCP) and request proWIN backgrounds and scenes through `generate_image` (`server/prowin/agentImages.ts`); proWIN social/story craft rules live in `server/prowin/layoutCraft.ts`: `PROWIN_LAYOUT_CRAFT` (construction, type table, colour worlds, devices, compositions, checklist) and `PROWIN_DESIGN_QUALITY`, which replaces upstream `DESIGN_QUALITY` in the Resident prompt and `get_guide`. Its § 4a embeds the shape kit from `server/prowin/shapeKit.ts` (`SHAPE_SNIPPETS`): render-checked SVG/CSS snippets in four families (ground shapes: wave edge, arch, organic photo shape, quarter circle, halo and podium, puzzle; marks: brush swash, ring, underline, hand-drawn ticks, sparks, arrow; paper: speech bubble, taped photo, swing tag, torn note, stamp; world motifs: leaf/drop silhouettes, foam, citrus, soft circle), plus a ringed portrait only from the advertiser's own board photo. The agent only colours, sizes and places them, and drafts of one request use different device sets. Every `screenshot_frame` (Resident, with vision) and MCP `get_frame_screenshot` appends a measured design check (`server/prowin/designCheck.ts`): it renders the frame again with glyphs magenta, glyphs transparent and logos hidden, and reports low contrast, busy backgrounds behind small text, overflow, safe-zone and margin violations, collisions, text hanging over a photo edge, hyphenated headlines, unhosted fonts, more than six sizes, type below the format's floors, a story photo under 35 % of the height, a packshot (`data-packshot`) below hero size, a colour from another product world (yourday yellow on Reinigung, Reinigung blue on wellness), the KI note above the bottom quarter, a logo (alt or class `logo`/`prowin`) on a busy, saturated or dark ground, a KI note above its size ceiling, more than one ground shape, a fact standing in two text groups, the retired marker face, widows and empty stretches. Rotated ribbons are judged by their slanted line. In a Resident run the check also compares each draft with the same-sized drafts the run created before it (`earlierDrafts`, `devicesOf` in `shapeKit.ts`): a second wave edge, or an identical device set that includes a ground shape, is a finding. `tests/prowinDesignCheckBrowser.test.ts` runs the whole check in Chromium (round fields, the logo's field, packshots, slanted ribbons). § 4a ties the devices to the occasion (recruiting, invitation, offer, the two product worlds, introduction). A Resident run whose frames still carry findings is reminded once before it finishes. Failures are logged as `[design-check] skipped` and never block the screenshot. The PII redaction (`server/prowin/redact.ts`) leaves SVG geometry alone (a four-number `viewBox`, `points`, path data starting with a move), because the Resident renders and checks the redacted markup and the phone pattern used to rewrite those number runs. Reference boards (spec `docs/superpowers/specs/2026-12-03-referenzboards-design.md`): canvases marked in `reference_boards` (migration 0044) as `prowin` / `team` / `personal` style sources; `server/prowin/referenceBoards.ts` keeps the marks and admin set in memory, and `canAccessCanvas` asks `boardAccess` first, so only maintainers (admins, workspace owner/creator, the owner) open a board and boards cannot be shared. Everyone else sees them read-only in the editor's "Referenzen" tab (`src/prowin/ReferenceBoardsPanel.tsx`, routes in `referenceBoardRoutes.ts`). The Resident gets a board list in its kickoff, `browse_references` (one numbered contact sheet) and `get_reference` with `frame_id`, all re-checked against the requester (`referenceBoardAgent.ts`); only image-only frames on the requester's own board carry a reusable `/a/` URL. Requesty responses log the served model per policy and warn on known non-EU deployments (`server/prowin/servedModel.ts`). The AI-egress test fixture
allows exactly the Magnific One POST and task-GET URLs; the result download host is unverified and
outside it. Single-instance assumptions and open evidence: `docs/prowin/m5-abnahme.md`.
Resident credential and unavailable-policy failures pause work with a fixed administrator hint;
upstream diagnostics stay out of the visible task failure. `tests/requestyResident.test.ts`
exercises both HTTP error classes through the real resident loop with a simulated upstream.
