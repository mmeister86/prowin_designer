/**
 * proWIN shape kit: organic, printed-looking devices as tested inline SVG and CSS.
 *
 * Agents left alone drew every device as a coloured rectangle, which read as boxed and digital.
 * proWIN print uses painted brush swashes (new wellness cover, Christmas "Alle Jahre wieder"),
 * round stamps ("Neuheit!", "Mix it!", "Du sparst 50 %"), puzzle pieces (symbiotische Reinigung),
 * hand-drawn arrows beside marker notes and large faint brand silhouettes. The second set (wave
 * edge, arch, organic photo shape, quarter circle, hand-drawn ring, underline and ticks, sparks,
 * speech bubble, taped photo, swing tag, torn note, halo and podium, foam, citrus slice, portrait
 * ring) was chosen by the product owner from a preview sheet on 2026-12-13. Free-hand SVG from the
 * model is unreliable, so every path and snippet was drawn and render-checked once; the agent
 * only colours, sizes, rotates and places them.
 */

const r1 = (n: number) => Math.round(n * 10) / 10

/** Brush swash: 22 bristle strokes of varied length with round caps, so both ends fray (viewBox 1000×200). */
export const BRUSH_SWASH_PATH =
  'M133 20Q494 10 855 20M84 28Q485 18 885 28M66 33Q487 23 908 33M33 41Q493 31 953 41M60 50Q517 40 975 50M14 56Q469 46 925 56M31 65Q475 55 919 65M26 73Q473 63 920 73M68 80Q516 70 965 80M32 86Q488 76 944 86M34 97Q499 87 964 97M56 106Q519 96 982 106M15 111Q473 101 931 111M25 118Q472 108 919 118M70 127Q495 117 920 127M20 136Q477 126 934 136M16 141Q468 131 920 141M34 151Q477 141 921 151M34 161Q480 151 927 161M95 166Q511 156 927 166M119 174Q509 164 899 174M107 183Q484 173 860 183'

/** Puzzle piece with two knobs out (top, right) and two in (bottom, left), viewBox 400×400. */
export const PUZZLE_PATH =
  'M70 70H170c10 0 12-10 6-18c-11-14 2-38 24-38c22 0 35 24 24 38c-6 8-4 18 6 18H330V170c0 10 10 12 18 6c14-11 38 2 38 24c0 22-24 35-38 24c-8-6-18-4-18 6V330H230c-10 0-12-10-6-18c11-14-2-38-24-38c-22 0-35 24-24 38c6 8 4 18-6 18H70V230c0-10 10-12 18-6c14 11 38-2 38-24c0-22-24-35-38-24c-8 6-18 4-18-6Z'

/** Hand-drawn curved arrow, stroke only, viewBox 160×100 (points right; mirror with scaleX(-1)). */
export const ARROW_PATH = 'M8 70C40 20 100 10 140 40M118 28L142 42L122 60'

/** Leaf silhouette (new wellness), viewBox 400×400; the vein is a gap stroked in the ground colour. */
export const LEAF_PATH = 'M30 390C30 190 150 40 390 10C370 250 240 380 30 390ZM60 360C150 260 240 150 340 60'

/** Water drop silhouette (symbiotische Reinigung), viewBox 300×400. */
export const DROP_PATH =
  'M150 10C150 10 30 170 30 260C30 330 84 390 150 390C216 390 270 330 270 260C270 170 150 10 150 10Z'

/** Wave edge, horizontal: the field fills below the wave (viewBox 1000×100, stretched to the frame width). */
export const WAVE_PATH = 'M0 64C140 18 270 14 410 46S690 98 840 58S960 22 1000 30V100H0Z'

/** Wave edge, vertical: the field fills right of the wave (viewBox 100×1000, stretched to the frame height). */
export const WAVE_V_PATH = 'M64 0C18 140 14 270 46 410S98 690 58 840S22 960 30 1000H100V0Z'

/** Organic photo shape in object-bounding-box units (0…1), for clipPathUnits="objectBoundingBox". */
export const BLOB_PATH =
  'M.515 .045C.73 .035 .93 .195 .96 .425C.99 .655 .86 .88 .63 .945C.4 1 .155 .9 .075 .675C0 .45 .1 .24 .27 .13C.35 .078 .43 .05 .515 .045Z'

/** Loose marker ring around one word, open at the overlap, viewBox 300×120. */
export const RING_PATH =
  'M24 58C14 28 120 6 210 14C262 18 294 40 286 66C276 98 190 112 120 108C56 104 12 86 14 60C16 38 60 20 150 16'

/** Scribbled double underline, viewBox 200×34. */
export const UNDERLINE_PATH = 'M4 16C60 8 140 6 196 10M18 28C80 20 150 20 186 24'

/** Hand-drawn tick, viewBox 46×40. */
export const CHECK_PATH = 'M4 22C9 27 12 31 16 36C22 24 30 13 42 4'

/** Four-point spark, viewBox 60×60. */
export const SPARK_PATH = 'M30 0C32 20 40 28 60 30C40 32 32 40 30 60C28 40 20 32 0 30C20 28 28 20 30 0Z'

/** Hand-drawn speech bubble with its tail at the lower left, viewBox 310×170 (text area y 8–136). */
export const BUBBLE_PATH =
  'M40 20C120 6 230 8 270 30C300 50 296 100 260 118C220 136 150 138 110 132L66 160L80 126C40 118 12 96 14 66C16 40 26 28 40 20Z'

/** Loose round ring around a round portrait, viewBox 300×300. */
export const PORTRAIT_RING_PATH =
  'M150 12C232 8 292 70 290 150C288 232 226 292 146 290C66 288 8 226 12 146C16 76 70 18 160 16'

/** Torn top edge for the paper note (CSS clip-path). */
const TORN_EDGE =
  'polygon(0 16px,5% 4px,11% 14px,17% 2px,24% 12px,31% 0,39% 13px,46% 3px,54% 15px,61% 4px,69% 13px,76% 1px,84% 12px,91% 3px,100% 14px,100% 100%,0 100%)'

/** Frayed ends for a translucent tape strip (CSS clip-path). */
const TAPE_EDGE =
  'polygon(0 8%,4% 0,8% 10%,12% 0,100% 0,96% 12%,100% 25%,96% 40%,100% 55%,96% 70%,100% 85%,97% 100%,0 100%,4% 85%,0 70%,4% 55%,0 40%,4% 25%)'

/** Foam bubbles with highlights for symbiotische Reinigung, viewBox 500×500, white strokes. */
export const FOAM_SVG = (() => {
  const bubbles: [number, number, number][] = [
    [250, 190, 140],
    [420, 330, 80],
    [190, 400, 64],
    [440, 120, 46],
    [330, 450, 38],
    [70, 230, 30],
    [480, 460, 24],
  ]
  const body = bubbles
    .map(
      ([cx, cy, r]) =>
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.85)" stroke-width="5"/>` +
        `<path d="M${r1(cx - r * 0.62)} ${r1(cy - r * 0.18)}A${r1(r * 0.66)} ${r1(r * 0.66)} 0 0 1 ${r1(cx - r * 0.12)} ${r1(cy - r * 0.64)}" fill="none" stroke="#fff" stroke-width="${r1(Math.max(4, r / 9))}" stroke-linecap="round"/>`,
    )
    .join('')
  return `<svg viewBox="0 0 500 500" style="position:absolute;right:-60px;top:-40px;width:620px;height:620px">${body}</svg>`
})()

/** Citrus slice, viewBox 200×200: rind in the world orange, ten segments. */
export const CITRUS_SVG = (() => {
  const c = 100
  let body = `<circle cx="${c}" cy="${c}" r="100" fill="#f7a412"/><circle cx="${c}" cy="${c}" r="90" fill="#fff4dc"/>`
  for (let i = 0; i < 10; i++) {
    const a0 = (2 * Math.PI * i) / 10 + 0.05
    const a1 = (2 * Math.PI * (i + 1)) / 10 - 0.05
    const mid = (a0 + a1) / 2
    const [x0, y0] = [c + 10 * Math.cos(mid), c + 10 * Math.sin(mid)]
    const [x1, y1] = [c + 82 * Math.cos(a0), c + 82 * Math.sin(a0)]
    const [x2, y2] = [c + 82 * Math.cos(a1), c + 82 * Math.sin(a1)]
    body += `<path fill="#fbb72e" stroke="#fbb72e" stroke-width="2" stroke-linejoin="round" d="M${r1(x0)} ${r1(y0)}L${r1(x1)} ${r1(y1)}A82 82 0 0 1 ${r1(x2)} ${r1(y2)}Z"/>`
  }
  return `<svg viewBox="0 0 200 200" style="position:absolute;right:-180px;top:-160px;width:640px;height:640px">${body}</svg>`
})()

const NS = 'vector-effect="non-scaling-stroke"'

/** Copy-ready snippets at post scale (1080 px wide); the render check builds frames from exactly these. */
export const SHAPE_SNIPPETS = {
  swash: `<p style="position:absolute;left:40px;top:620px;margin:0;padding:44px 120px 52px;white-space:nowrap;transform:rotate(-4deg);font-family:var(--prowin-font-brush);font-size:84px;line-height:1;color:#231f20"><svg viewBox="0 0 1000 200" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%"><path fill="none" stroke="#f39200" stroke-width="12" stroke-linecap="round" d="${BRUSH_SWASH_PATH}"/></svg><span style="position:relative">Orange &amp; Ingwer</span></p>`,
  puzzle: `<svg viewBox="0 0 400 400" style="position:absolute;right:-60px;top:330px;width:640px;height:640px"><path fill="#a9c6e2" d="${PUZZLE_PATH}"/></svg>`,
  arrow: `<svg viewBox="0 0 160 100" fill="none" stroke="#f39200" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" style="position:absolute;width:160px;height:100px"><path d="${ARROW_PATH}"/></svg>`,
  silhouette: `<svg viewBox="0 0 400 400" style="position:absolute;right:-120px;bottom:-120px;width:700px;height:700px;opacity:.14"><path fill="#f39200" stroke="#f4efe9" stroke-width="6" d="${LEAF_PATH}"/></svg>`,
  wave: `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" style="position:absolute;left:0;top:571px;width:1080px;height:110px"><path fill="#f7d03f" d="${WAVE_PATH}"/></svg>`,
  waveVertical: `<svg viewBox="0 0 100 1000" preserveAspectRatio="none" style="position:absolute;left:521px;top:0;width:80px;height:630px"><path fill="#ffffff" d="${WAVE_V_PATH}"/></svg>`,
  arch: `<img src="PHOTO" alt="" style="position:absolute;left:72px;top:96px;width:460px;height:880px;object-fit:cover;border-radius:999px 999px 0 0">`,
  blob: `<svg width="0" height="0" style="position:absolute"><clipPath id="blob-a" clipPathUnits="objectBoundingBox"><path d="${BLOB_PATH}"/></clipPath></svg><svg viewBox="0 0 1 1" style="position:absolute;left:366px;top:108px;width:720px;height:720px"><path fill="#f7d03f" d="${BLOB_PATH}"/></svg><img src="PHOTO" alt="" style="position:absolute;left:330px;top:76px;width:720px;height:720px;object-fit:cover;clip-path:url(#blob-a)">`,
  quarter: `<div style="position:absolute;left:-520px;bottom:-520px;width:1040px;height:1040px;border-radius:50%;background:#f7a412"></div><p style="position:absolute;left:80px;bottom:88px;margin:0;font-family:var(--prowin-font-text);font-weight:900;font-size:120px;line-height:.95;color:#231f20"><span style="font-size:56px">FR</span><br>20.3.<br><span style="font-size:56px">19 UHR</span></p>`,
  ring: `<span style="position:relative;display:inline-block">TEAM!<svg viewBox="0 0 300 120" preserveAspectRatio="none" style="position:absolute;left:-18%;top:-30%;width:136%;height:160%;overflow:visible"><path fill="none" stroke="#f7a412" stroke-width="10" stroke-linecap="round" ${NS} d="${RING_PATH}"/></svg></span>`,
  underline: `<span style="position:relative;display:inline-block">kostenlos!<svg viewBox="0 0 200 34" preserveAspectRatio="none" style="position:absolute;left:-2%;bottom:-.5em;width:104%;height:.58em;overflow:visible"><path fill="none" stroke="#f7a412" stroke-width="12" stroke-linecap="round" ${NS} d="${UNDERLINE_PATH}"/></svg></span>`,
  ticks: `<ul style="position:absolute;left:72px;top:420px;margin:0;padding:0;list-style:none;font-family:var(--prowin-font-text);font-weight:600;font-size:46px;line-height:1.2;color:#231f20"><li style="display:flex;gap:24px;align-items:center;margin:0 0 28px"><svg viewBox="0 0 46 40" style="width:64px;height:56px;flex:none"><path fill="none" stroke="#15679d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" d="${CHECK_PATH}"/></svg>Zeit frei einteilen</li></ul>`,
  sparks: `<svg viewBox="0 0 60 60" style="position:absolute;left:600px;top:640px;width:84px;height:84px"><path fill="#fff" d="${SPARK_PATH}"/></svg><svg viewBox="0 0 60 60" style="position:absolute;left:686px;top:600px;width:46px;height:46px"><path fill="#a9c6e2" d="${SPARK_PATH}"/></svg><svg viewBox="0 0 60 60" style="position:absolute;left:668px;top:720px;width:34px;height:34px"><path fill="#fff" d="${SPARK_PATH}"/></svg>`,
  bubble: `<p style="position:absolute;left:64px;top:80px;margin:0;padding:52px 64px 100px;transform:rotate(-4deg);font-family:var(--prowin-font-hand);font-size:58px;line-height:1.05;text-align:center;color:#231f20"><svg viewBox="0 0 310 170" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible"><path fill="#fff" stroke="#231f20" stroke-width="7" stroke-linejoin="round" ${NS} d="${BUBBLE_PATH}"/></svg><span style="position:relative">Frag mich<br>einfach!</span></p>`,
  taped: `<div style="position:absolute;left:220px;top:96px;width:660px;height:580px;padding:26px 26px 90px;background:#fff;transform:rotate(-4deg);box-shadow:0 14px 36px rgba(0,0,0,.16)"><img src="PHOTO" alt="" style="width:100%;height:100%;object-fit:cover;display:block"></div><i style="position:absolute;left:170px;top:96px;width:240px;height:70px;background:rgba(247,208,63,.8);transform:rotate(-36deg);clip-path:${TAPE_EDGE}"></i><i style="position:absolute;left:760px;top:86px;width:240px;height:70px;background:rgba(247,208,63,.8);transform:rotate(32deg);clip-path:${TAPE_EDGE}"></i>`,
  tag: `<p style="position:absolute;left:560px;top:640px;margin:0;padding:30px 48px 34px 30px;background:#f7a412;border-radius:0 12px 12px 0;transform:rotate(-9deg);transform-origin:0 50%;font-family:var(--prowin-font-text);font-weight:900;font-size:60px;line-height:1.05;color:#231f20"><svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;right:calc(100% - 1px);top:0;width:96px;height:100%"><path fill="#f7a412" d="M100 0V100H40L0 50L40 0Z"/></svg><span style="position:absolute;left:-44px;top:50%;width:26px;height:26px;margin-top:-13px;border-radius:50%;background:#fff"></span><svg viewBox="0 0 240 180" style="position:absolute;left:-270px;top:calc(50% - 170px);width:240px;height:180px;overflow:visible"><path fill="none" stroke="#231f20" stroke-width="4" stroke-linecap="round" d="M0 0C80 40 170 100 236 170"/></svg><span style="position:relative">Aktion<br>bis 31.10.</span></p>`,
  note: `<div style="position:absolute;left:600px;top:560px;width:400px;transform:rotate(4deg);filter:drop-shadow(0 12px 16px rgba(0,0,0,.2))"><div style="padding:64px 40px 40px;background:#fffbea;clip-path:${TORN_EDGE};font-family:var(--prowin-font-hand);font-size:52px;line-height:1.05;color:#231f20">Neugierig?<br>Schreib mir!<span style="display:block;margin-top:22px;font-family:var(--prowin-font-text);font-size:30px;line-height:1.3">Sandra Keller · WhatsApp</span></div></div>`,
  halo: `<div style="position:absolute;left:520px;top:160px;width:660px;height:660px;border-radius:50%;background:rgba(255,255,255,.16)"></div><div style="position:absolute;left:560px;top:880px;width:460px;height:96px;border-radius:50%;background:rgba(255,255,255,.28)"></div>`,
  foam: FOAM_SVG,
  citrus: CITRUS_SVG,
  portrait: `<div style="position:absolute;left:520px;top:80px;width:500px;height:500px;border-radius:50%;overflow:hidden"><img src="OWN_PORTRAIT" alt="" style="width:100%;height:100%;object-fit:cover"></div><svg viewBox="0 0 300 300" style="position:absolute;left:490px;top:50px;width:560px;height:560px;transform:rotate(-8deg)"><path fill="none" stroke="#4faf4d" stroke-width="5" stroke-linecap="round" d="${PORTRAIT_RING_PATH}"/></svg>`,
} as const

/** How findings name a device. The order is the kit's: ground shapes, marks, paper, world motifs. */
export const DEVICE_LABELS = {
  wave: 'wave edge',
  arch: 'arch',
  blob: 'organic photo shape',
  puzzle: 'puzzle piece',
  swash: 'brush swash',
  ring: 'ring',
  underline: 'underline',
  ticks: 'hand-drawn ticks',
  sparks: 'sparks',
  arrow: 'arrow',
  bubble: 'speech bubble',
  taped: 'taped photo',
  tag: 'swing tag',
  note: 'torn note',
  silhouette: 'brand silhouette',
  foam: 'foam bubbles',
  citrus: 'citrus slice',
  portrait: 'portrait with ring',
} as const

export type Device = keyof typeof DEVICE_LABELS

/** Ground shapes a frame's markup shows; round fields are plain CSS circles and are measured in the render. */
export const GROUND_DEVICES: readonly Device[] = ['wave', 'arch', 'blob', 'puzzle']

/** What marks each device in a frame's markup: the start of its path, which survives recolouring and resizing. */
const head = (d: string) => d.slice(0, 18)
const SIGNATURES: Record<Device, (string | RegExp)[]> = {
  wave: [head(WAVE_PATH), head(WAVE_V_PATH)],
  arch: [/border-radius:\s*999px 999px 0 0/],
  blob: [head(BLOB_PATH)],
  puzzle: [head(PUZZLE_PATH)],
  swash: [head(BRUSH_SWASH_PATH)],
  ring: [head(RING_PATH)],
  underline: [head(UNDERLINE_PATH)],
  ticks: [head(CHECK_PATH)],
  sparks: [head(SPARK_PATH)],
  arrow: [head(ARROW_PATH)],
  bubble: [head(BUBBLE_PATH)],
  taped: [TAPE_EDGE.slice(0, 22)],
  tag: ['M100 0V100H40L0 50L40 0Z'],
  note: [TORN_EDGE.slice(0, 24)],
  silhouette: [head(LEAF_PATH), head(DROP_PATH)],
  foam: ['stroke="rgba(255,255,255,.85)"'],
  citrus: ['A82 82 0 0 1'],
  portrait: [head(PORTRAIT_RING_PATH)],
}

/**
 * The kit devices a frame uses, in kit order. Agents reached for the wave edge in every second
 * draft and never for half of the kit, so the design check compares the drafts of one request.
 */
export function devicesOf(html: string): Device[] {
  return (Object.keys(SIGNATURES) as Device[]).filter((device) =>
    SIGNATURES[device].some((mark) => (typeof mark === 'string' ? html.includes(mark) : mark.test(html))),
  )
}

const s = SHAPE_SNIPPETS

export const PROWIN_SHAPES = `### 4a. Shape kit: organic devices instead of boxes
proWIN print is painted and printed, not boxed. The kit below gives every design a natural
device; copy the markup exactly and change only the colour (from the product world, § 3), size,
rotation, position and the words (never redraw or edit a path, never invent other shapes).
PHOTO stands for an image URL you were given. Ids such as blob-a must be unique in the frame.

Four families. Per design: at most one ground shape (A), one or two marks (B), at most one
paper piece (C), at most one world motif (D); still at most three device types in all (§ 4).
Most designs carry at least one device from A or B. Several drafts of one request use different
ground shapes or none, so no two drafts share the same device set.

By occasion: the request decides the devices. Take them from the line that fits, and give each
draft of the request a different pick:
- Recruiting, team: organic photo shape; benefit bars or hand-drawn ticks; ring or underline on
  the punch word; torn note with arrow; a big numeral for a real number.
- Invitation, party, Vorführung: taped photo; arch; quarter circle or round stamp carrying the
  date; speech bubble.
- Offer, deadline, Aktion: swing tag for the deadline; round stamp; brush swash under the claim;
  a big numeral for a real number.
- Product, symbiontische Reinigung: puzzle piece; halo and podium; sparks; foam bubbles; drop
  silhouette.
- Product, new wellness: arch; halo and podium; leaf silhouette; citrus slice (citrus scents
  only); brush swash.
- Introduction ("about me"): portrait with ring (her own photo only); speech bubble; torn note
  with arrow; underline.
The wave edge fits everything and is therefore the lazy choice:
the wave edge builds at most one draft of a request. The other drafts let photo and field meet at
a straight hard edge, or take a ground shape from their occasion line. The design check reports a
second wave, a second ground shape in one design and two drafts with the same device set.

A · Ground shapes (they build the layout, instead of a straight photo/field edge or a box)
- Wave edge: the boundary between a photo and a colour field, any world. Place the svg so it
  overlaps the field by 1 px (top = field top − 109 px); mirror with transform:scaleX(-1).
  ${s.wave}
  For a field right of a photo (Facebook split) use the vertical wave, left = field left − 79 px:
  ${s.waveVertical}
- Arch: a photo standing as a tall arch (wellness, invitations, A4), on the ground or a field;
  width 360–520 px, at least 1.6 × as tall as wide; text beside it, never on it.
  ${s.arch}
- Organic photo shape: a photo in a soft blob with the same shape offset behind in the accent
  (recruiting, personal topics); 560–760 px; may bleed off one edge by up to 80 px.
  ${s.blob}
- Quarter circle: a corner field for the date, the CTA or the logo (invitations, offers);
  radius 420–560 px, from any corner; its text stays inside the inner 60 % of the radius,
  at least 80 px from both edges. Orange or yellow carries near-black text.
  ${s.quarter}
- Halo and podium (behind a packshot or the packshot area): a large circle and a flat ellipse
  under the product's base; white at 0.16/0.28 on a colour ground, the world colour at
  0.10/0.18 on white.
  ${s.halo}
- Puzzle piece (symbiotische Reinigung only; holds a benefit group or sits behind the product
  area): 500–800 px, reinigung-hellblau or white at 80 % on blue, rotated -8° to 8°, may bleed
  off an edge; text on it near-black and inside its square body.
  ${s.puzzle}

B · Marks (they point at words, in the accent colour, never more than two per design)
- Brush swash (claim, brush second voice or CTA in white or near-black on it; use it in place
  of a flat ribbon whenever a claim needs a ground):
  ${s.swash}
  The swash sizes itself to its text: keep the padding (120 px at the ragged ends), white-space:
  nowrap and no width or height, so the words stay on the solid middle. One line of one to five
  words; brush 64–96 px or marker 44–60 px; rotation -6° to 0°. It may bleed off the left or
  right edge by up to 100 px, never more. One per design.
- Ring: one key word of the headline loosely circled ("TEAM!", "kostenlos", "NEU"); wrap only
  that word, inside the headline element, and only a word that starts its line (put a <br>
  before it), so the ring never cuts through the word before it:
  ${s.ring}
- Underline: a scribbled double line under one word or a short phrase on the last line of its
  block (it needs 0.4 em free space below):
  ${s.underline}
- Hand-drawn ticks: the one way to list benefits (two to four lines, at most five words each,
  text 600 at subline size); ticks in the accent colour:
  ${s.ticks}
- Sparks: two or three sparks of 30–90 px at the upper right of a word or the packshot cap,
  for "sauber", "Glanz", "Neu" (Reinigung, products); white or hellblau on blue, the accent on
  white.
  ${s.sparks}
- Arrow (beside a marker note, pointing to the product area, the photo or the CTA; 120–200 px
  wide; mirror with transform:scaleX(-1), turn with rotate):
  ${s.arrow}

C · Paper pieces (a physical, personal touch; one per design; their soft shadow is the only
shadow allowed)
- Speech bubble: the advertiser's own short question or invitation in marker ("Frag mich
  einfach!", "Lust auf mehr?"); it sizes itself to its text like the swash. It speaks for the
  advertiser and never comes out of a generated person's mouth: place it beside the headline,
  the CTA or the advertiser's own portrait. Mirror the tail by giving the svg transform:scaleX(-1).
  ${s.bubble}
- Taped photo: a photo printed with a white border and two translucent tape strips over its top
  corners (team, invitations, personal topics); rotated -5° to 5°, 520–720 px wide; text below
  or beside it.
  ${s.taped}
- Swing tag: for an offer or a deadline from the request ("Aktion bis 31.10."); text 900 in
  near-black on orange or yellow (white on blue), rotated -12° to -6°; its string runs off
  towards a frame edge or the photo, never across text.
  ${s.tag}
- Torn note: an off-white note with a torn top edge for a marker question and the contact,
  rotated 2–5°, 340–440 px wide, on a calm photo area or a field.
  ${s.note}
- Round stamp (one short fact from the request: "Neu!", the date, "kostenlos", "Jetzt
  anmelden"): a solid circle, 200–280 px on a post, 240–320 px on a story, rotated -12° to -6°,
  text centred in brush or marker 40–60 px (or text 900 for a date); touches or overlaps the
  photo edge or the headline group, never floats alone. CSS: width = height, border-radius: 50%;
  display:grid; place-items:center; text-align:center.

D · World motifs (ground depth, never carriers for text, behind everything)
- Brand silhouette: new wellness the leaf, symbiotische Reinigung the drop; 500–900 px, opacity
  0.10–0.16 in the world colour (white at 0.25–0.35 on a colour ground), cut by a frame edge:
  ${s.silhouette}
  (set the leaf's stroke to the ground colour; the drop uses viewBox 0 0 300 400 and
  d="${DROP_PATH}" without a stroke)
- Foam bubbles (symbiotische Reinigung only, on blue): a cluster at one corner, 480–700 px,
  partly cut by the edge:
  ${s.foam}
- Citrus slice (new wellness with citrus scents only): one large slice cut by a corner,
  480–700 px, plus at most one small slice of 120–180 px; on white or warm neutrals:
  ${s.citrus}
- Soft circle (a calm photo-free accent, recruiting and all worlds): a very large circle
  (700–1100 px), white at 0.3–0.45 on a colour ground or the world colour at 0.12 on white,
  mostly outside the frame at one corner.

Portrait with ring: only when the requester's own board holds a photo of the advertiser herself
(get_reference says "Your own image: you may embed it" and the frame is named as her portrait);
never a generated or stock person as the advertiser (DESIGN-prowin.md § 7). Use it for an
introduction of the advertiser, and at most in one draft of a recruiting post or a personal
invitation; never on product posts or offers. Round, 380–520 px, with a loose ring in the
accent, the face whole and centred (object-position); never crop her photo into a wide band
that cuts her head. A marker line such as "Das bin ich!" and the arrow may point at it.
Counts as the ground shape.
  ${s.portrait}`
