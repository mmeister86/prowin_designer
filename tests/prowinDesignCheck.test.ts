import { describe, expect, it } from 'vitest'
import {
  analyzeDesign,
  designCheckOpen,
  earlierDrafts,
  formatFindings,
  openFindingsNudge,
  type Box,
  type DraftContext,
  type Pixels,
  type Round,
  type TextLine,
} from '../server/prowin/designCheck.ts'

type RGB = [number, number, number]

function canvas(width: number, height: number, fill: RGB): Pixels {
  const data = Buffer.alloc(width * height * 3)
  for (let i = 0; i < width * height; i++) data.set(fill, i * 3)
  return { data, width, height }
}

/** A calm photo stand-in: a soft left-to-right gradient, never one flat colour. */
function scene(width: number, height: number): Pixels {
  const px = canvas(width, height, WHITE)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = 225 + Math.round((30 * x) / width)
      px.data.set([v, v, v], (y * width + x) * 3)
    }
  return px
}

function copy(px: Pixels): Pixels {
  return { ...px, data: Buffer.from(px.data) }
}

function paint(px: Pixels, box: Box, color: RGB): void {
  for (let y = box.t; y < box.b; y++) for (let x = box.l; x < box.r; x++) px.data.set(color, (y * px.width + x) * 3)
}

/** A text run: its glyphs are a solid magenta block in the mask render, absent in `bare`. */
function text(
  full: Pixels,
  box: Box,
  color: RGB,
  over: Partial<TextLine> = {},
  block = Math.floor(Math.random() * 1e6),
): TextLine {
  paint(full, box, MAGENTA)
  const size = over.size ?? box.b - box.t
  return {
    text: 'Komm in mein Team',
    family: 'Sofia Sans',
    weight: 900,
    size,
    rgba: [...color, 1],
    block,
    related: [block],
    rects: [box],
    rotated: false,
    ...over,
  }
}

/** A rotated run: its glyphs fill a slanted band; `rects` is the band's axis-aligned hull, as the browser reports it. */
function slanted(
  full: Pixels,
  band: { cx: number; cy: number; w: number; h: number; angle: number },
  over: Partial<TextLine> = {},
): TextLine {
  const rad = (band.angle * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const hull: Box = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity }
  for (const [u, v] of [
    [-band.w / 2, -band.h / 2],
    [band.w / 2, -band.h / 2],
    [band.w / 2, band.h / 2],
    [-band.w / 2, band.h / 2],
  ] as const) {
    const x = band.cx + u * cos - v * sin
    const y = band.cy + u * sin + v * cos
    hull.l = Math.min(hull.l, x)
    hull.r = Math.max(hull.r, x)
    hull.t = Math.min(hull.t, y)
    hull.b = Math.max(hull.b, y)
  }
  for (let y = Math.floor(hull.t); y < Math.ceil(hull.b); y++)
    for (let x = Math.floor(hull.l); x < Math.ceil(hull.r); x++) {
      const u = (x - band.cx) * cos + (y - band.cy) * sin
      const v = -(x - band.cx) * sin + (y - band.cy) * cos
      if (Math.abs(u) <= band.w / 2 && Math.abs(v) <= band.h / 2) full.data.set(MAGENTA, (y * full.width + x) * 3)
    }
  const block = Math.floor(Math.random() * 1e6)
  return {
    text: 'Schreib mir eine DM!',
    family: 'Kalam',
    weight: 700,
    size: band.h,
    rgba: [...INK, 1],
    block,
    related: [block],
    rects: [hull],
    rotated: true,
    angle: band.angle,
    ...over,
  }
}

const POST = { preset: 'ig-post' as const, width: 1080, height: 1080 }
const WHITE: RGB = [255, 255, 255]
const INK: RGB = [35, 31, 32]
const YELLOW: RGB = [247, 208, 63]
const MAGENTA: RGB = [255, 0, 255]

/** Runs the check; type-size findings only when a test asks for them (most fixtures use small boxes). */
function check(
  frame: typeof POST | Record<string, unknown>,
  lines: TextLine[],
  full: Pixels,
  bare: Pixels,
  {
    sizes = false,
    images = [] as Box[],
    logos = [] as Box[],
    packshots = [] as Box[],
    logoNames = [] as string[],
    plate = undefined as Pixels | undefined,
    rounds = [] as Round[],
    context = undefined as DraftContext | undefined,
  } = {},
) {
  return analyzeDesign(
    frame as typeof POST,
    { lines, images, logos, packshots, logoNames, rounds },
    full,
    bare,
    plate,
    context,
  ).filter((f) => sizes || !f.startsWith('Type size'))
}

describe('proWIN design check', () => {
  it('passes dark text on white inside the margins', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lines = [text(full, { l: 80, t: 100, r: 700, b: 220 }, INK)]
    expect(check(POST, lines, full, bare)).toEqual([])
    expect(formatFindings([])).toMatch(/no measurable issues/)
  })

  it('reports yellow text on white as low contrast, measured behind its glyphs', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lines = [text(full, { l: 80, t: 100, r: 700, b: 190 }, YELLOW, { family: 'LT Kai', weight: 400 })]
    const findings = check(POST, lines, full, bare)
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatch(/^Low contrast: "Komm in mein Team" \(LT Kai 90px, #f7d03f\) reaches only 1\.\d:1/)
  })

  it('reports small text on a busy photo area', () => {
    const bare = canvas(1080, 1080, WHITE)
    for (let x = 0; x < 1080; x += 6) paint(bare, { l: x, t: 600, r: x + 3, b: 700 }, [20, 20, 20])
    const full = canvas(1080, 1080, WHITE)
    full.data.set(bare.data)
    const lines = [text(full, { l: 100, t: 630, r: 500, b: 662 }, WHITE, { weight: 400 })]
    expect(check(POST, lines, full, bare).join('\n')).toMatch(/Low contrast|Busy background/)
  })

  it('keeps story text out of the platform safe zones', () => {
    const story = { preset: 'ig-story' as const, width: 1080, height: 1920 }
    const bare = scene(1080, 1920)
    const full = copy(bare)
    const lines = [text(full, { l: 80, t: 120, r: 600, b: 180 }, INK, { size: 60 })]
    const findings = check(story, lines, full, bare)
    expect(findings).toEqual([expect.stringMatching(/^Safe zone: .* top safe zone \(200 px\)/)])
  })

  it('holds the margin for text but lets the KI note stand in the margin zone', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lines = [
      text(full, { l: 40, t: 300, r: 600, b: 340 }, INK, { weight: 400 }),
      text(full, { l: 56, t: 990, r: 400, b: 1012 }, INK, { text: 'Mit Unterstützung von KI erstellt', weight: 400 }),
    ]
    const findings = check(POST, lines, full, bare)
    expect(findings).toEqual([expect.stringMatching(/^Margin: "Komm in mein Team" comes within 40 px/)])
  })

  it('flags fonts the frame does not host and too many sizes', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lines = [100, 90, 80, 70, 60, 50, 40].map((size, i) =>
      text(full, { l: 100, t: 100 + i * 120, r: 400, b: 100 + i * 120 + size }, INK, {
        size,
        ...(i === 0 ? { family: 'Roboto', weight: 700 } : {}),
      }),
    )
    const findings = check(POST, lines, full, bare).join('\n')
    expect(findings).toMatch(/Font: Roboto 700 is not hosted/)
    expect(findings).toMatch(/Type scale: 7 sizes/)
  })

  it('reports colliding text blocks but not rotated ribbons or nested blocks', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const a = text(full, { l: 100, t: 100, r: 600, b: 200 }, INK, { text: 'Headline' }, 1)
    const b = text(full, { l: 300, t: 150, r: 800, b: 230 }, INK, { text: 'Brush line' }, 2)
    expect(check(POST, [a, b], full, bare)).toEqual([expect.stringMatching(/^Collision: "Headline" runs into/)])
    expect(check(POST, [a, { ...b, rotated: true }], full, bare)).toEqual([])
    expect(check(POST, [{ ...a, related: [1, 2] }, b], full, bare)).toEqual([])
  })

  it('holds each format to the minimum sizes of the type table', () => {
    const story = { preset: 'ig-story' as const, width: 1080, height: 1920 }
    const bare = scene(1080, 1920)
    const full = copy(bare)
    const lines = [
      text(full, { l: 80, t: 300, r: 800, b: 420 }, INK, { size: 120 }),
      text(full, { l: 80, t: 600, r: 500, b: 630 }, INK, { text: 'Ideal als Nebenjob', size: 28, weight: 600 }),
      text(full, { l: 80, t: 1500, r: 400, b: 1520 }, INK, {
        text: 'Mit Unterstützung von KI erstellt',
        size: 18,
        weight: 400,
      }),
    ]
    const findings = check(story, lines, full, bare, { sizes: true })
    expect(findings).toEqual([
      expect.stringMatching(/^Type size: the largest text is 120 px; a story headline is at least 150 px/),
      expect.stringMatching(/^Type size: "Ideal als Nebenjob" is 28 px; text on a story is at least 38 px/),
      expect.stringMatching(/^Type size: the KI note is 18 px; on a story it is at least 24 px/),
    ])
    /* the same headline is large enough on a post */
    const postBare = scene(1080, 1080)
    const postFull = copy(postBare)
    const headline = text(postFull, { l: 80, t: 300, r: 800, b: 420 }, INK, { size: 120 })
    expect(check(POST, [headline], postFull, postBare, { sizes: true })).toEqual([])
  })

  it('asks a story photo to take 40-60 % of the height', () => {
    const story = { preset: 'ig-story' as const, width: 1080, height: 1920 }
    const bare = scene(1080, 1920)
    const full = copy(bare)
    const lines = [text(full, { l: 80, t: 300, r: 800, b: 460 }, INK, { size: 160 })]
    const small = check(story, lines, full, bare, { images: [{ l: 0, t: 700, r: 1080, b: 1180 }] })
    expect(small).toEqual([expect.stringMatching(/^Photo: the photo covers 25 % of the story height/)])
    /* a logo-sized image is not the photo; a full-bleed photo covers enough */
    expect(check(story, lines, full, bare, { images: [{ l: 760, t: 1500, r: 1000, b: 1580 }] })).toEqual([])
    expect(check(story, lines, full, bare, { images: [{ l: 0, t: 0, r: 1080, b: 1920 }] })).toEqual([])
  })

  it('finds a widow even when the last word is its own inline run', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lead = text(
      full,
      { l: 80, t: 600, r: 620, b: 640 },
      INK,
      {
        text: 'Persönliche Einarbeitung durch',
        size: 36,
        weight: 400,
      },
      7,
    )
    const last = text(full, { l: 80, t: 650, r: 165, b: 690 }, INK, { text: 'mich', size: 36, weight: 800 }, 7)
    expect(check(POST, [lead, last], full, bare)).toEqual([
      expect.stringMatching(/^Widow: "Persönliche Einarbeitung durch mich" leaves a single short word/),
    ])
    /* one line, or a last line of real length, is fine */
    expect(check(POST, [lead], full, bare)).toEqual([])
    expect(check(POST, [lead, { ...last, rects: [{ l: 80, t: 650, r: 400, b: 690 }] }], full, bare)).toEqual([])
  })

  it('asks for a calm ground behind the logo', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lines = [text(full, { l: 80, t: 100, r: 700, b: 220 }, INK)]
    const logo = { l: 780, t: 940, r: 1000, b: 1000 }
    const busy = copy(bare)
    for (let x = 780; x < 1000; x += 8) paint(busy, { l: x, t: 940, r: x + 4, b: 1000 }, [30, 60, 40])
    expect(check(POST, lines, full, bare, { logos: [logo], plate: busy })).toEqual([
      expect.stringMatching(/^Logo: the logo sits on a busy part of the photo/),
    ])
    expect(check(POST, lines, full, bare, { logos: [logo], plate: copy(bare) })).toEqual([])
  })

  it('reports text that hangs over a photo edge, not text inside or beside the photo', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const brush = text(full, { l: 80, t: 380, r: 720, b: 460 }, INK, {
      text: 'Beraterinnen gesucht',
      family: 'LT Kai',
      weight: 400,
    })
    const photo = { l: 660, t: 400, r: 1080, b: 840 }
    expect(check(POST, [brush], full, bare, { images: [photo] })).toEqual([
      expect.stringMatching(/^Photo edge: "Beraterinnen gesucht" hangs over the edge of a photo/),
    ])
    expect(check(POST, [brush], full, bare, { images: [{ l: 0, t: 0, r: 1080, b: 1080 }] })).toEqual([])
    expect(check(POST, [brush], full, bare, { images: [{ l: 760, t: 400, r: 1080, b: 840 }] })).toEqual([])
    expect(check(POST, [{ ...brush, rotated: true }], full, bare, { images: [photo] })).toEqual([])
  })

  it('reports a headline word split by an inserted hyphen, not a compound broken at its own hyphen', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const first = text(full, { l: 80, t: 100, r: 600, b: 220 }, INK, { text: 'Frühjahrs-' }, 3)
    const second = text(full, { l: 80, t: 230, r: 400, b: 350 }, INK, { text: 'putz,' }, 3)
    expect(check(POST, [first, second], full, bare)).toEqual([
      expect.stringMatching(/^Hyphenated headline: "Frühjahrs-" splits a word across lines/),
    ])
    const soft = { ...first, text: 'Frühjahrs\u00adputz' }
    expect(check(POST, [soft, second], full, bare)).toEqual([expect.stringMatching(/^Hyphenated headline/)])
    const compound = { ...first, text: 'Herbst-Angebot' }
    expect(check(POST, [compound, second], full, bare)).toEqual([])
    const small = { ...first, size: 40 }
    expect(check(POST, [small, second], full, bare)).toEqual([])
  })

  it('keeps the KI note at the bottom', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const note = (t: number) =>
      text(full, { l: 80, t, r: 400, b: t + 22 }, INK, {
        text: 'Mit Unterstützung von KI erstellt',
        size: 22,
        weight: 400,
      })
    expect(check(POST, [note(120)], full, bare)).toEqual([expect.stringMatching(/^KI note: .* near the bottom edge/)])
    expect(check(POST, [note(990)], full, bare)).toEqual([])
  })

  it('wants the marked packshot to be the hero', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lines = [text(full, { l: 80, t: 100, r: 700, b: 220 }, INK)]
    expect(check(POST, lines, full, bare, { packshots: [{ l: 760, t: 600, r: 880, b: 840 }] })).toEqual([
      expect.stringMatching(/^Packshot: the product image is 22 % of the frame height/),
    ])
    expect(check(POST, lines, full, bare, { packshots: [{ l: 760, t: 420, r: 1000, b: 960 }] })).toEqual([])
  })

  it('keeps a product world in its own colours', () => {
    const bare = scene(1080, 1080)
    paint(bare, { l: 0, t: 600, r: 1080, b: 1080 }, YELLOW)
    const full = copy(bare)
    const lines = [text(full, { l: 80, t: 100, r: 700, b: 220 }, INK)]
    const colour = (findings: string[]) => findings.filter((f) => f.startsWith('Colour'))
    const reinigung = ['proWIN Symbiontische Reinigung Logo']
    expect(colour(check(POST, lines, full, bare, { logoNames: reinigung }))).toEqual([
      expect.stringMatching(/^Colour: yourday yellow covers 44 % of a symbiotische Reinigung design/),
    ])
    expect(colour(check(POST, lines, full, bare, { logoNames: ['proWIN international'] }))).toEqual([])
    const blue = scene(1080, 1080)
    paint(blue, { l: 0, t: 600, r: 1080, b: 1080 }, [21, 103, 157])
    const blueFull = copy(blue)
    const blueLines = [text(blueFull, { l: 80, t: 100, r: 700, b: 220 }, INK)]
    expect(colour(check(POST, blueLines, blueFull, blue, { logoNames: ['new wellness Logo'] }))).toEqual([
      expect.stringMatching(/^Colour: reinigung blue covers 44 % of a new wellness design/),
    ])
    expect(colour(check(POST, blueLines, blueFull, blue, { logoNames: reinigung }))).toEqual([])
  })

  it('reports a tall empty stretch of flat colour', () => {
    const bare = canvas(1080, 1920, WHITE)
    paint(bare, { l: 0, t: 0, r: 1080, b: 900 }, [40, 120, 200])
    for (let x = 0; x < 1080; x += 10) paint(bare, { l: x, t: 0, r: x + 5, b: 900 }, [200, 120, 40])
    const full = canvas(1080, 1920, WHITE)
    full.data.set(bare.data)
    const lines = [text(full, { l: 80, t: 940, r: 700, b: 1040 }, INK)]
    const findings = check({ preset: 'ig-story', width: 1080, height: 1920 }, lines, full, bare)
    expect(findings).toEqual([expect.stringMatching(/^Empty stretch: y 1040–1920 px \(46 % of the height\)/)])
  })

  it('accepts any weight of a one-weight family and names the retired marker', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lines = [
      text(full, { l: 80, t: 100, r: 700, b: 160 }, INK, { family: 'Kalam', weight: 400 }),
      text(full, { l: 80, t: 300, r: 700, b: 360 }, INK, { family: 'LT Kai', weight: 700 }),
    ]
    expect(check(POST, lines, full, bare)).toEqual([])
    const retired = [text(full, { l: 80, t: 500, r: 700, b: 560 }, INK, { family: 'Permanent Marker', weight: 400 })]
    expect(check(POST, retired, full, bare)).toEqual([
      expect.stringMatching(/^Font: Permanent Marker is retired.*var\(--prowin-font-hand\)/),
    ])
  })

  it('judges a rotated ribbon by its slanted band, not by its hull', () => {
    const bare = scene(1080, 1080)
    const headline = (px: Pixels) => text(px, { l: 100, t: 300, r: 500, b: 420 }, INK, { text: 'Headline' })
    /* the hull reaches up to y 392 beside the headline, the band itself stays below it */
    const clear = copy(bare)
    expect(
      check(POST, [headline(clear), slanted(clear, { cx: 540, cy: 450, w: 800, h: 60, angle: -4 })], clear, bare),
    ).toEqual([])
    const into = copy(bare)
    expect(
      check(POST, [headline(into), slanted(into, { cx: 540, cy: 420, w: 800, h: 60, angle: -4 })], into, bare),
    ).toEqual([expect.stringMatching(/^Collision: "Headline" runs into "Schreib mir eine DM!"/)])
  })

  it('wants the logo on white or a very light neutral ground', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lines = [text(full, { l: 80, t: 100, r: 700, b: 220 }, INK)]
    const logo = { l: 780, t: 940, r: 1000, b: 1000 }
    const on = (fill: RGB) => {
      const plate = copy(bare)
      paint(plate, { l: 700, t: 900, r: 1080, b: 1080 }, fill)
      return check(POST, lines, full, bare, { logos: [logo], plate })
    }
    expect(on(YELLOW)).toEqual([
      expect.stringMatching(/^Logo ground: the logo stands on a saturated colour \(#f7d03f\)/),
    ])
    expect(on([21, 103, 157])).toEqual([expect.stringMatching(/^Logo ground: the logo stands on a saturated colour/)])
    expect(on([96, 84, 72])).toEqual([
      expect.stringMatching(/^Logo ground: the logo stands on a dark area \(#605448\)/),
    ])
    expect(on(WHITE)).toEqual([])
    expect(on([238, 242, 245])).toEqual([])
    expect(on([240, 228, 205])).toEqual([])
  })

  it('caps the KI note at the size of the type table', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lines = [
      text(full, { l: 80, t: 300, r: 800, b: 420 }, INK, { size: 120 }),
      text(full, { l: 80, t: 960, r: 500, b: 990 }, INK, { text: 'Mit Unterstützung von KI erstellt', weight: 400 }),
    ]
    expect(check(POST, lines, full, bare, { sizes: true })).toEqual([
      expect.stringMatching(/^Type size: the KI note is 30 px; on a post it is at most 22 px/),
    ])
  })

  it('allows one ground shape per design', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lines = [text(full, { l: 80, t: 100, r: 700, b: 220 }, INK)]
    const circle = (l: number, t: number, size: number, logo = false): Round => ({
      box: { l, t, r: l + size, b: t + size },
      kind: 'circle',
      logo,
    })
    const wave: DraftContext = { devices: ['wave', 'swash'], earlier: [] }
    expect(check(POST, lines, full, bare, { context: wave })).toEqual([])
    expect(check(POST, lines, full, bare, { context: wave, rounds: [circle(620, 180, 460)] })).toEqual([
      expect.stringMatching(/^Ground shapes: wave edge \+ 1 round field\. One ground shape builds a design/),
    ])
    /* the logo's white corner field and a photo with its offset accent circle are no second shape */
    expect(check(POST, lines, full, bare, { context: wave, rounds: [circle(700, 700, 760, true)] })).toEqual([])
    expect(check(POST, lines, full, bare, { rounds: [circle(500, 300, 500), circle(530, 330, 500)] })).toEqual([])
    expect(check(POST, lines, full, bare, { rounds: [circle(500, 80, 440), circle(-400, 600, 900)] })).toEqual([
      expect.stringMatching(/^Ground shapes: 2 round fields/),
    ])
    expect(
      check(POST, lines, full, bare, {
        context: { devices: ['puzzle'], earlier: [] },
        rounds: [{ box: { l: 72, t: 96, r: 532, b: 976 }, kind: 'arch', logo: false }],
      }),
    ).toEqual([expect.stringMatching(/^Ground shapes: puzzle piece \+ arch/)])
  })

  it('asks the drafts of one request for different devices', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const lines = [text(full, { l: 80, t: 100, r: 700, b: 220 }, INK)]
    const variety = (devices: string[], earlier: DraftContext['earlier']) =>
      check(POST, lines, full, bare, { context: { devices, earlier } })
    expect(variety(['wave', 'ticks'], [{ name: 'Entwurf A', devices: ['wave', 'swash'] }])).toEqual([
      expect.stringMatching(/^Variety: the wave edge already builds "Entwurf A"; it belongs to at most one draft/),
    ])
    expect(variety(['swash', 'blob'], [{ name: 'Entwurf A', devices: ['blob', 'swash'] }])).toEqual([
      expect.stringMatching(
        /^Variety: this draft uses the same devices as "Entwurf A" \(organic photo shape, brush swash\)/,
      ),
    ])
    expect(variety(['blob', 'ring'], [{ name: 'Entwurf A', devices: ['wave', 'swash'] }])).toEqual([])
    /* marks alone say nothing: a quarter circle or a halo is plain CSS and has no signature */
    expect(variety(['swash'], [{ name: 'Entwurf A', devices: ['swash'] }])).toEqual([])
    expect(variety([], [{ name: 'Entwurf A', devices: [] }])).toEqual([])
  })

  it('reports a fact that stands in two text groups', () => {
    const bare = scene(1080, 1080)
    const full = copy(bare)
    const brush = text(full, { l: 80, t: 300, r: 700, b: 380 }, INK, { text: 'kleine Überraschung!' })
    const body = text(full, { l: 80, t: 600, r: 900, b: 640 }, INK, {
      text: 'Bei jeder Bestellung gibt es eine kleine Überraschung dazu.',
      weight: 400,
    })
    expect(check(POST, [brush, body], full, bare)).toEqual([
      expect.stringMatching(/^Repetition: "kleine Überraschung" stands in two text groups/),
    ])
    const stamp = text(full, { l: 80, t: 700, r: 300, b: 740 }, INK, { text: '19 UHR' })
    const line = text(full, { l: 400, t: 700, r: 900, b: 740 }, INK, { text: 'Fr, 20. März · 19 Uhr' })
    expect(check(POST, [stamp, line], full, bare)).toEqual([expect.stringMatching(/^Repetition: "19 UHR"/)])
    /* parallel benefit lines, the brand name and words on either side of a separator are no repetition */
    const lineAt = (t: number, words: string) => text(full, { l: 80, t, r: 900, b: t + 40 }, INK, { text: words })
    expect(
      check(POST, [lineAt(100, 'Mehr Zeit für deine Familie'), lineAt(160, 'Mehr Geld für deine Wünsche')], full, bare),
    ).toEqual([])
    expect(
      check(POST, [lineAt(100, 'Werde proWIN Beraterin'), lineAt(160, 'Sandra, deine proWIN Beraterin')], full, bare),
    ).toEqual([])
    expect(
      check(POST, [lineAt(100, 'Fr, 20. März · 19 Uhr'), lineAt(160, 'Sa, 21. März · 15 Uhr')], full, bare),
    ).toEqual([])
    /* short function words, the packshot label and runs of one block are no repetition */
    const a = text(full, { l: 80, t: 800, r: 500, b: 840 }, INK, { text: 'Komm zu mir nach Hause' })
    const b = text(full, { l: 80, t: 880, r: 500, b: 920 }, INK, { text: 'Bei mir zu Hause in Saarbrücken' })
    expect(check(POST, [a, b], full, bare)).toEqual([])
    const label = text(full, { l: 700, t: 300, r: 1000, b: 340 }, INK, { text: 'Packshot Orange & Ingwer' })
    const sub = text(full, { l: 80, t: 500, r: 600, b: 540 }, INK, { text: 'Orange & Ingwer Duschgel' })
    expect(check(POST, [label, sub], full, bare)).toEqual([])
    const same = text(full, { l: 80, t: 960, r: 600, b: 1000 }, INK, { text: 'kleine Überraschung' }, brush.block)
    expect(check(POST, [brush, same], full, bare)).toEqual([])
  })

  it('compares a draft only with same-sized drafts created before it in the run', () => {
    const draft = (id: string, width = 1080, height = 1080) => ({ id, width, height })
    const created = [draft('a'), draft('story', 1080, 1920), draft('b'), draft('c')]
    expect(earlierDrafts(draft('c'), created).map((f) => f.id)).toEqual(['a', 'b'])
    expect(earlierDrafts(draft('a'), created)).toEqual([])
    /* a frame the run only edited is no draft of this request */
    expect(earlierDrafts(draft('old'), created)).toEqual([])
  })

  it('tells open from clean checks and reminds once about open frames', () => {
    expect(designCheckOpen(formatFindings(['Margin: x']))).toBe(true)
    expect(designCheckOpen(formatFindings([]))).toBe(false)
    expect(designCheckOpen(undefined)).toBe(false)
    expect(openFindingsNudge(new Map())).toBeUndefined()
    expect(openFindingsNudge(new Map([['f1', 'Story B']]))).toMatch(
      /still reports measured findings on "Story B" \(f1\)/,
    )
  })
})
