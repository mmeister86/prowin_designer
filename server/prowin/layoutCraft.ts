import { PROWIN_SHAPES } from './shapeKit.ts'

/* proWIN social design system. It sits on top of DESIGN-prowin.md (the brand guide wins on
   conflict) and replaces the upstream web-design advice for proWIN graphics: that advice is
   written for landing pages and produced UI-looking posts (floating cards, pill buttons,
   chips), synthesized bold type, guessed absolute positions and six type sizes per frame.
   The devices below were measured in proWIN's own print and social material (corporate
   guideline v2.8, SR magazine 6/2026, Business-Magazin 06/2026, the public Instagram feed).
   Shared by the resident system prompt and the MCP guide so both agents follow the same bar.
   The fonts and the --prowin-font-* variables it names are injected by frameBrand.ts. */

/** Replaces the upstream DESIGN_QUALITY block for proWIN agents. */
export const PROWIN_DESIGN_QUALITY = `- A proWIN graphic is an advertisement, not a web page. It is judged as a small tile in a
  feed or on a printed sheet: one idea, one big headline, one strong photo or colour field,
  calm small print. Follow the proWIN social design system below; it replaces general
  web-design taste, mood palettes and font pairing advice.
- Realistic content everywhere. No lorem ipsum, no "Your text here", no invented facts.
- White space is a feature: tight inside groups, generous between them.`

export const PROWIN_LAYOUT_CRAFT = `## proWIN social design system (binding for every frame you originate or restyle)

These rules refine DESIGN-prowin.md; where they conflict, the brand guide wins. They hold for
Instagram/Facebook posts, stories, WhatsApp status, invitations and A4 flyers alike.

The proWIN look, as it appears in proWIN's own magazines and feed: a bright, warm everyday
photo; a huge, very heavy Sofia Sans headline in near-black or white, sentence case with one
word in capitals for punch ("Mehr als nur ein JOB!"); a handwritten second voice (brush or
marker) in a brand colour; solid yellow, orange or blue panels, bars and slanted ribbons that
carry the information; the logo calm in a corner. Warm, upbeat, du-Ansprache. It is never a
cool corporate web layout.

### 0. Template fields are not yours to add
DESIGN-prowin.md § 10 lists roles (headline, body, image, cta, logo, contact, date, decor).
They are CONTENT the design must contain, not attributes. Do not write any data-od-*
attribute in a new draft: only a Creator who explicitly asks you to author a template may
receive template fields, and everyone else's save is refused (403) when they appear.

### 1. Construction: grid first, then content
Build on a layout skeleton, never as a heap of absolutely positioned text boxes with guessed
\`top\` values. Background layers (photo, colour fields) and the few decorative devices
(ribbon, note) are absolutely positioned; all text, the logo and the closing block live in
ONE flex column that spans the frame minus its margins:

\`\`\`html
<body style="margin:0;width:1080px;height:1080px;position:relative;overflow:hidden">
  <img class="scene" ...>              <!-- position:absolute; inset:0 (or a band) -->
  <main class="layout">                <!-- position:absolute; inset:80px; display:flex; flex-direction:column -->
    <h1>headline</h1>                  <!-- gap from the spacing scale -->
    <p class="voice">brush line</p>
    <footer>closing block + logo</footer> <!-- margin-top:auto pins it to the bottom margin -->
  </main>
</body>
\`\`\`

- Margins (frame edge to any text or logo): post 1080×1080 → 80 px; Facebook 1200×630 →
  64 px; story/status 1080×1920 → 80 px left and right, top/bottom = safe zone + 40 px
  (ig-story 240/290, wa-status 190/240); A4 → 56 px. Ribbons, bands and photos may bleed off
  the edges; text inside them still keeps the margin.
- Spacing only from this scale: 8, 16, 24, 32, 48, 64, 96, 128 px. Tight inside a group,
  64–128 between groups; the closing block takes the remaining space via margin-top:auto.
  Leftover space never pools in the middle by accident: the photo owns it, or a colour field
  does. On stories (the most common failure) the photo takes 40–60 % of the height and text
  groups fill the rest; no empty stretch taller than 15 % that is neither photo nor field.
- One alignment axis per design: flush left on the margin (default) or centred as a whole.
- Text lines stay at most ~75 % of the frame width, except the headline.

### 2. Typography: these voices, these faces, nothing else
Every frame carries these variables: \`--prowin-font-text\` (Sofia Sans, weights
300/400/500/600/700/800/900), \`--prowin-font-display\` (Sofia Sans Condensed 700/800),
\`--prowin-font-brush\` ('LT Kai', proWIN's own brush script) and \`--prowin-font-hand\`
('Kalam', a bold felt-marker hand that writes mixed case, one cut). No other face or weight
exists; never use Roboto (web UI only), Arial, Inter, system fonts, 'Kaushan Script' or 'Permanent Marker' in graphics.

| Voice | Face, weight | Post | Story | Line height |
| --- | --- | --- | --- | --- |
| Headline (cover voice, default) | text 900 | 110–160 px | 150–210 px | 0.92–1.0 |
| Headline (dense / long words / series titles in caps) | display 800 | 120–170 px | 170–220 px | 0.9–0.95 |
| Brush second voice | brush 400 | 0.55–0.75 × headline | same | 1.0 |
| Marker note / ribbon / question | hand (its one bold cut) | 44–60 px | 56–72 px | 1.1 |
| Subline / benefits | text 600 (emphasis 800) | 40–48 px | 52–60 px | 1.2 |
| Details, contact, small print | text 400, name 800 | 30–34 px | 38–42 px | 1.3 |
| KI note | text 400 | 20–22 px | 24–26 px | 1.2 |

Facebook 1200×630: headline 84–110 px, subline 34–40 px, details 26–30 px, KI note 18–20 px.
A4: headline 64–96 px, subline 26–32 px, details 15–18 px, KI note 12–14 px. A story is seen
full screen on a phone: its type is larger than a post's, never the post's sizes on a taller
canvas.

- Headline: one or two short lines (three at most), broken by meaning with <br>, with
  \`text-wrap: balance\`. Never hyphenate a headline word across lines ("Frühjahrs-/putz"):
  shorten, rephrase or reduce the size instead. Sentence case, and set the one punch word in capitals ("ein JOB!",
  "JETZT!", "dein TEAM!"). Letter-spacing -0.01em on the text face. Its size is at least
  three times the subline's: it is the poster.
- Brush second voice (proWIN signature, use it in most designs): one short emotional phrase
  of one to five words in a brand colour, directly under or tucked into the headline
  ("Party, die verbindet.", "dein Team!", "ganz entspannt"). Never for facts, dates,
  prices or contact. At most two script phrases per design (brush and marker together).
- Marker hand: questions, notes, ribbons and the CTA ("Starte JETZT!", "Was kann ich
  verdienen?"). Short, never a paragraph. Written as a person writes, in mixed case; capitals
  only for the one punch word, never a whole line in capitals.
- Text colour on light grounds: near-black #231f20 (or var(--prowin-ci-dunkelgrau)); white
  on photos and dark fields. At most six sizes per frame including the KI note.
- Body text: \`text-wrap: pretty\`; never leave one word alone on the last line.

### 3. Colour
- Grounds are mostly the photo or white; colour arrives as panels, bars, bands, ribbons and
  accent words, not as a tinted wash. One accent family per design, from var(--prowin-ci-*):
  - Recruiting, team, career: yellow var(--prowin-ci-yourday-gelb) with near-black text and
    white; orange var(--prowin-ci-orange) for emotional words and arrows.
  - Symbiontische Reinigung: var(--prowin-ci-reinigung-blau), var(--prowin-ci-hellblau),
    brush words in var(--prowin-ci-reinigung-gruen).
  - new wellness: var(--prowin-ci-wellness-orange) with warm neutrals.
  - Party, invitation, general: orange or yellow accents, blue for calm information.
- Contrast: white text on blue or hellblau only from 60 px upward; smaller white text needs
  var(--prowin-ci-reinigung-blau) or a dark field. Yellow and orange fields always carry
  near-black text, never white.
- No gradients between brand colours, no rainbow use of the palette, no semi-transparent
  white boxes over photos.

### 4. Devices: proWIN print devices, never app UI
Allowed, at most three device types per design (the shape kit in § 4a counts):
- Slanted ribbon: a solid yellow or orange band rotated -3° to -6° that bleeds off one frame
  edge, carrying a marker CTA or claim ("Starte dein eigenes Business JETZT!").
- Benefit bars: up to four stacked solid bars (yellow or the accent), square corners, equal
  height, 12–16 px apart, flush with the margin, one benefit of at most five words each in
  text 700 near-black.
- Big numeral: a real number from the request in text 900 at 300–500 px on a square yellow
  panel, with a short line beside it ("7 Gründe, warum …"). Never invent a number.
- Colour panel or band: solid, square corners, touching at least one frame edge, holding the
  text group.
- Paper note: the torn note from § 4a, holding a marker question or the contact.
- Arrow: the hand-drawn arrow from § 4a, pointing from a marker note to the CTA, the
  product area or the photo.
Forbidden: pill buttons, chips, floating rounded cards, drop shadows (only the § 4a paper
pieces keep their soft shadow), checkmark icons (benefits get the hand-drawn ticks of § 4a),
hairline dividers, input or app UI imitations, and labelled info grids or columns
("Wann / Wo / Anmeldung" with values under each label, tables): that is a web page. Facts read
as a sentence or as stacked lines, the date carried by a stamp, a numeral or a band. A graphic
cannot be clicked.
- CTA: marker hand on a ribbon or the ground, or text 800 at subline size with "→".
- Contact: name (800) and one line (place · channel), part of the closing group.

${PROWIN_SHAPES}

### 5. Photo
- Bright, warm, natural daylight homes: kitchen, living room, dining table, bathroom, a desk
  at home; coffee cups, a laptop, plants, books. Photographic and real, never illustrations,
  watercolours, abstract art or 3D unless asked.
- People are part of the proWIN look: candid, laughing women of 30–50 with friends at a
  table, a mother with her child, a group at a party. Show them as a scene, never as a
  single portrait placed as the advertiser (DESIGN-prowin.md § 7): no person directly beside
  or above the contact name, no quotes or speech bubbles put in their mouth. Only the
  advertiser's own photo from her board may stand as her portrait (§ 4a). The KI note covers the image.
- Full-bleed is the default (cover look): ask Magnific for a calm, softly blurred area where
  the headline goes (usually the top 35–40 %, e.g. "bright window wall in the upper third")
  and place the headline there; a local gradient scrim under white text is allowed, a wash
  over the whole picture is not. Small text, lists and contact never sit on a busy photo
  area: put them on a band, panel, bar or note.
- Alternative: the photo as a hard-edged band or half next to a solid colour field.

### 6. Logo
- The original SVG, sized by width: 220–260 px on posts, 260–300 px on stories, 200–220 px on
  Facebook, 160–180 px on A4 (set \`width\` on the <img>, height auto). Use the product-world
  logo (symbiontische Reinigung, new wellness) for product posts and proWIN international
  otherwise. Default position bottom right (proWIN's practice), top right is fine too.
- The coloured logo stands only on white or a very light, neutral ground: a white closing
  band, a white corner field that touches the frame edges, or a calm, bright, colourless part
  of the photo. Never on a yellow, orange or blue field (its leaves and claim line vanish
  there), never on a dark or busy area. On a colour poster the closing block with contact and
  logo therefore stands on a white band or corner field. Clear space at least the wordmark
  height; no free-floating box, no shadow, no recolouring.

### 7. Compositions (several drafts = several of these, never one skeleton recoloured)
- (a) Cover: full-bleed lifestyle photo; huge headline and brush line in the calm top third;
  a slanted ribbon or bottom band carries CTA and contact; logo bottom right.
- (b) Split: photo as a hard-edged band (top 50–60 % on posts and stories, left half on
  Facebook); a white or colour field carries headline, brush line and closing block.
- (c) Yellow poster: yellow or white ground, the headline as the visual (text 900, largest
  size), brush accent, benefit bars or a big numeral, optional photo panel bleeding off one
  edge; on yellow, a white bottom band or corner field carries the logo.
- (d) Panel: full-bleed photo; one solid colour panel touching the left or bottom edge
  (55–65 % wide) holds all text; optional paper note or ribbon.
The occasion picks the devices (§ 4a "By occasion"): an offer does not look like a recruiting
post, an invitation not like a product post. Never fall back on photo on top, wave edge and
white closing block for every request. Name each frame after its concept.

### 8. Content rules for advertisers
- Only facts from the request. No invented numbers, prices, dates, earnings or claims.
- Every fact stands once: date, time, place, deadline, product name and contact channel each
  appear in exactly one place. A stamp, tag or numeral that carries the date replaces the date
  in the text lines. The brush line and the marker note add a feeling or a call; they never
  repeat words of the headline, the subline or the details.
- Proofread the German: article and gender follow the noun ("der ALLESKÖNNER" gives "Einer
  für ALLES!", not "Eine"), compounds stay whole, du-Ansprache throughout.
- Packshot first: when the request advertises a named product and the requester's own board
  holds an image of exactly that product (get_reference shows "Your own image: you may embed
  it"), embed that
  original image, unchanged, at its real proportions, standing on a surface of the photo or
  on a stamp/puzzle/swash device. On a product post the packshot is the hero: 40–60 % of the
  frame height, beside or overlapping the headline group; elsewhere 25–40 %. Mark that <img>
  with the attribute data-packshot, so the design check can measure it. Invitations,
  recruiting and offers without a named product get no packshot, even when the board has one.
  Only without one:
- Without an approved packshot, the product area is quiet: a light tint field (#eef2f5 or
  white at 70 % on a colour ground) at the product's real proportions with one caption-size
  label "Packshot <product name>" in near-black at 75 % opacity. It stands where the product
  will stand (on a table or shelf of the photo, or on a solid field), aligned with the grid,
  not floating over the middle of the photo. Never a dark box, a dashed frame, an icon or a
  centred notice.
- Badges such as "NEU!" only when the request carries that information. At most one.
- The KI note "Mit Unterstützung von KI erstellt" stands as plain small text near the bottom
  edge (no box, no chip), readable in the export: at least 48 px from every edge and outside
  the safe zone, so on a post it sits between the safe zone and the margin line. It keeps the
  size of the type table and is never larger (it is a note, not a message), on one line, at
  least 16 px below the contact.

### 9. Before you finish: look at every screenshot and check
1. Read the measured design check under each screenshot and fix every finding (contrast,
   busy background, margin, safe zone, collision, fonts, empty stretch, logo ground, ground
   shapes, variety between drafts, repetition) unless it is clearly wrong. Then the thumbnail
   test: at a fifth of its size, headline and photo read at once.
2. It looks like proWIN print, not a web page: heavy headline with one capital punch word,
   a handwritten second voice, solid brand-colour devices, warm photo.
3. Every text block starts on the margin; spacing comes from the scale; nothing collides,
   nothing sits in a safe zone, no leftover hole.
4. Only the listed faces and weights, at most six sizes, no widows, headline balanced.
5. No UI shapes: no pills, chips, rounded cards or icon lists; shadows only on § 4a paper.
   Not every device is a rectangle: most designs carry a ground shape or a mark from § 4a,
   and the drafts of one request use different ones.
6. Text reads cleanly: nothing small on a busy photo area; the logo sits on a calm area.
7. Drafts differ in composition, not just colour. If two read alike, rework one.
8. Every frame you create is a draft for the requester and stays on the canvas: never create
   test, scratch or helper frames (look at a board image with get_reference instead).
Fix what fails and take a new screenshot before you finish.`
