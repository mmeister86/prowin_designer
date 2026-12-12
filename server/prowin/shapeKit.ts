/**
 * proWIN shape kit: organic, printed-looking devices as tested inline SVG.
 *
 * Agents left alone drew every device as a coloured rectangle, which read as boxed and digital.
 * proWIN print uses painted brush swashes (new wellness cover, Christmas "Alle Jahre wieder"),
 * round stamps ("Neuheit!", "Mix it!", "Du sparst 50 %"), puzzle pieces (symbiotische Reinigung),
 * hand-drawn arrows beside marker notes and large faint brand silhouettes. Free-hand SVG from the
 * model is unreliable, so these paths were drawn and render-checked once; the agent only colours,
 * sizes, rotates and places them.
 */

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

export const PROWIN_SHAPES = `### 4a. Shape kit: organic devices instead of boxes
proWIN print is painted and printed, not boxed: brush swashes carry claims, round stamps carry
news, puzzle pieces carry cleaning benefits, a hand-drawn arrow links a marker note to the
product or CTA, and large faint brand silhouettes give a ground depth. Use at least one of these
in most designs, so that not every device is a rectangle; still at most three device types per
design. Copy the markup exactly and change only the colour, size, rotation and position (never
redraw or edit the paths). Colours come from the product world (§ 3).

- Brush swash (claim, brush second voice or CTA in white or near-black on it; the most
  natural device, use it in place of a flat ribbon or band whenever a claim needs a ground):
  <p style="position:absolute;left:40px;top:620px;margin:0;padding:44px 120px 52px;white-space:nowrap;transform:rotate(-4deg);font-family:var(--prowin-font-brush);font-size:84px;line-height:1;color:#fff"><svg viewBox="0 0 1000 200" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%"><path fill="none" stroke="#f39200" stroke-width="12" stroke-linecap="round" d="${BRUSH_SWASH_PATH}"/></svg><span style="position:relative">Orange &amp; Ingwer</span></p>
  The swash sizes itself to its text: keep the padding (120 px at the ragged ends), white-space:
  nowrap and no width or height, so the words always stay on the solid middle. One line of one
  to five words; change font-size (brush 64–96 px, marker 44–60 px), colour, left/top or
  right/bottom and rotation (-6° to 0°). It may bleed off the left or right edge: then shift it
  by up to 100 px past that edge, never more. One per design.
- Round stamp (one short fact from the request: "Neu!", the date, "kostenlos", "Jetzt
  anmelden"): a solid circle, 200–280 px on a post, 240–320 px on a story, rotated -12° to -6°,
  text centred in brush or marker 40–60 px (or text 900 for a date); touches or overlaps the
  photo edge or the headline group, never floats alone. CSS: width = height, border-radius: 50%;
  display:grid; place-items:center; text-align:center. It is the one allowed round shape: no
  other rounded boxes.
- Puzzle piece (symbiotische Reinigung only; holds a benefit group, or sits behind the
  product area): 500–800 px, in reinigung-hellblau or white at 80 % on a blue ground, rotated
  -8° to 8°, may bleed off an edge; text on it near-black and inside its square body.
  <svg viewBox="0 0 400 400" style="position:absolute;right:-60px;top:330px;width:640px;height:640px"><path fill="#a9c6e2" d="${PUZZLE_PATH}"/></svg>
- Hand-drawn arrow (beside a marker note, pointing to the product area, the photo or the
  CTA; 120–200 px wide; mirror with transform: scaleX(-1), turn with rotate):
  <svg viewBox="0 0 160 100" fill="none" stroke="#f39200" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" style="position:absolute;width:160px;height:100px"><path d="${ARROW_PATH}"/></svg>
- Brand silhouette (ground depth, never a carrier for text): new wellness the leaf, symbiotische
  Reinigung the drop; 500–900 px, opacity 0.10–0.16 in the world colour (white at 0.25–0.35 on
  a colour ground), cut by a frame edge so only part shows, behind everything:
  <svg viewBox="0 0 400 400" style="position:absolute;right:-120px;bottom:-120px;width:700px;height:700px;opacity:.14"><path fill="#f39200" stroke="#f4efe9" stroke-width="6" d="${LEAF_PATH}"/></svg>
  (set the leaf's stroke to the ground colour; the drop uses viewBox 0 0 300 400 and
  d="${DROP_PATH}" without a stroke)
- Soft circle (a calm photo-free accent, recruiting and all worlds): a very large circle
  (700–1100 px), white at 0.3–0.45 on a colour ground or the world colour at 0.12 on white,
  mostly outside the frame at one corner, behind everything.`
