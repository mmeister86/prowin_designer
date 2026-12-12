import { describe, expect, it } from 'vitest'
import {
  analyzeDesign,
  designCheckOpen,
  formatFindings,
  openFindingsNudge,
  type Box,
  type Pixels,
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
  } = {},
) {
  return analyzeDesign(frame as typeof POST, { lines, images, logos, packshots, logoNames }, full, bare, plate).filter(
    (f) => sizes || !f.startsWith('Type size'),
  )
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
