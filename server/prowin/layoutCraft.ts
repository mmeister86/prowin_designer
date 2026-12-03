/* proWIN craft rules for social posts and stories. They sit on top of DESIGN-prowin.md (the brand
   guide wins on conflict) and target what made first drafts look amateurish: one skeleton
   recoloured three times, washed-out scenes, sticker logos and a placeholder as the hero. Shared by
   the resident system prompt and the MCP guide so both agents follow the same bar. */

export const PROWIN_LAYOUT_CRAFT = `## proWIN social and story craft

These rules refine DESIGN-prowin.md; where they conflict, the brand guide wins.

- Several drafts are several concepts. Give each draft its own composition, not the same
  skeleton in other colours. Pick different archetypes, for example: (a) a full-bleed scene
  with one text island, (b) a split layout, with the scene in one band and a calm colour field
  carrying the copy in the other, (c) a product stage: the product area as the hero on a
  generated stage with light, (d) typographic: the headline is the visual. Vary where the
  headline sits, how large the product is, and how the background is treated. Name each
  frame after its concept.
- The scene carries the mood. Put a scrim or gradient only behind the text it protects (for
  example the lower third under the copy), never a near-opaque wash over the whole picture.
  In the screenshot the scene must still read clearly.
- Few text islands with a clear hierarchy: one headline (at most two lines at display size),
  one benefit line, CTA and contact as one calm closing block. Use at most three type sizes
  besides the KI note. Set either the headline or the kicker in capitals, not both.
- One shared margin (for example 72 px on a 1080 px wide frame) and a steady vertical rhythm.
  Align the text islands on one axis.
- Logo: the original SVG with its protective space (DESIGN-prowin.md § 5). Compose so that it
  sits on a light, quiet area that belongs to the layout (a light band, a calm part of the
  scene). No floating white sticker box, no shadow, no recolouring.
- Badges such as "NEU!" only when the request carries that information. At most one, and never
  over the product.
- Without an approved packshot, size and place the product area as the real product would sit
  (it may be large), but keep it quiet: a soft light-toned area with a small label
  ("Packshot <product name>") at caption size, keeping data-od-role="image" and its
  data-od-label. No heavy dashed frame and no centred notice that dominates the design.
- Respect the story safe zone for text, logo and CTA, and let the background run to the edges.
- Before you finish, compare all drafts in their screenshots. If two read as the same layout,
  rework one of them.`
