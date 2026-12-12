import sharp from 'sharp'
import type { Page } from 'puppeteer-core'
import type { Frame } from '../../shared/types.ts'
import { effectiveSafeZone } from '../../shared/prowin/safeZones.ts'
import { loadFramePage } from '../screenshot.ts'
import { BRAND_FONTS } from './brandTokens.ts'

/**
 * Measured design check for proWIN frames, appended to screenshot_frame results.
 *
 * Agents judged legibility from their own screenshot and repeatedly missed text on busy photo
 * areas, low-contrast brush lines, empty stretches and text in safe zones. The check renders the
 * frame twice: once with every glyph in pure magenta (the mask of where letters are drawn) and
 * once with every glyph transparent (what is behind them). It measures
 * contrast and calm behind exactly those pixels (so rotated ribbons and tight leading are judged
 * by their ink, not by their boxes) and reports what layoutCraft.ts forbids, in plain sentences
 * the agent can act on. Findings are advisory: nothing is blocked.
 */

export interface Box {
  l: number
  t: number
  r: number
  b: number
}

export interface TextLine {
  text: string
  family: string
  weight: number
  size: number
  /** text colour as 0-255 RGB plus alpha 0-1 (element opacity folded in) */
  rgba: [number, number, number, number]
  /** index of the block element holding the text; related blocks contain one another */
  block: number
  related: number[]
  /** line boxes of this text run, frame pixels */
  rects: Box[]
  /** set by an ancestor rotation or skew: its boxes are axis-aligned hulls, not its shape */
  rotated: boolean
}

export interface Measured {
  lines: TextLine[]
  /** visible <img> elements and background images, frame pixels */
  images: Box[]
  /** logo images (alt or class names a logo), marked data-check-logo in the page */
  logos: Box[]
  /** product images the agent marked data-packshot (layoutCraft.ts § 8) */
  packshots: Box[]
  /** alt and class text of the logos: names the product world */
  logoNames: string[]
}

export interface Pixels {
  /** RGB, 3 bytes per pixel */
  data: Buffer
  width: number
  height: number
}

const MAX_FINDINGS = 10
const MAX_CHECK_HEIGHT = 4000
const MAX_SIZES = 6
/** luminance spread behind a logo above which its claim line stops reading */
const LOGO_BUSY = 0.1
const KI_NOTE = /Mit Unterstützung von KI/i

/** Hosted family → weights, from the faces frameBrand.ts injects. */
const HOSTED = BRAND_FONTS.reduce<Record<string, Set<number>>>((acc, font) => {
  ;(acc[font.family] ??= new Set()).add(font.weight)
  return acc
}, {})

/** Text-to-edge margin per preset (layoutCraft.ts § 1); the check allows 8 px tolerance. */
function marginFor(frame: Pick<Frame, 'preset' | 'width' | 'height'>): number {
  switch (frame.preset) {
    case 'ig-post':
    case 'ig-story':
    case 'wa-status':
      return 80
    case 'fb-post':
      return 64
    case 'a4':
      return 56
    default:
      return Math.round(Math.min(frame.width, frame.height) * 0.06)
  }
}

interface TypeFloor {
  /** how the format is named in findings */
  name: string
  headline: number
  text: number
  note: number
}

/** Minimum sizes from the type table (layoutCraft.ts § 2); none for custom frames. */
function typeFloorFor(frame: Pick<Frame, 'preset'>): TypeFloor | undefined {
  switch (frame.preset) {
    case 'ig-post':
      return { name: 'post', headline: 110, text: 30, note: 20 }
    case 'ig-story':
    case 'wa-status':
      return { name: 'story', headline: 150, text: 38, note: 24 }
    case 'fb-post':
      return { name: 'Facebook post', headline: 84, text: 26, note: 18 }
    case 'a4':
      return { name: 'A4 page', headline: 64, text: 15, note: 10 }
    default:
      return undefined
  }
}

function luminance(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

function quote(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return `"${clean.length > 40 ? `${clean.slice(0, 39)}…` : clean}"`
}

function hex([r, g, b]: [number, number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

/** Collects every visible text run with its computed type and line boxes (runs in the page). */
function collectText(): Measured {
  const lines: TextLine[] = []
  const blocks: Element[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    const raw = node.textContent ?? ''
    if (!raw.trim()) continue
    const el = node.parentElement
    if (!el) continue
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') continue
    let opacity = 1
    for (let up: Element | null = el; up; up = up.parentElement) opacity *= Number(getComputedStyle(up).opacity)
    if (opacity === 0) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    const rects = [...range.getClientRects()]
      .filter((r) => r.width > 1 && r.height > 1)
      .map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }))
    if (!rects.length) continue
    let block: Element = el
    while (block.parentElement && block !== document.body && getComputedStyle(block).display.startsWith('inline'))
      block = block.parentElement
    let rotated = false
    for (let up: Element | null = el; up && !rotated; up = up.parentElement) {
      const t = getComputedStyle(up).transform
      const m = /^matrix\(([^,]+),\s*([^,]+),\s*([^,]+)/.exec(t)
      rotated = !!m && (Math.abs(Number(m[2])) > 0.01 || Math.abs(Number(m[3])) > 0.01)
    }
    let index = blocks.indexOf(block)
    if (index < 0) index = blocks.push(block) - 1
    const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(cs.color)
    lines.push({
      text: raw.trim(),
      family: (cs.fontFamily.split(',')[0] ?? '').replace(/["']/g, '').trim(),
      weight: Number(cs.fontWeight),
      size: Math.round(parseFloat(cs.fontSize)),
      rgba: m
        ? [Number(m[1]), Number(m[2]), Number(m[3]), (m[4] === undefined ? 1 : Number(m[4])) * opacity]
        : [0, 0, 0, opacity],
      block: index,
      related: [],
      rects,
      rotated,
    })
  }
  const images: Box[] = []
  const logos: Box[] = []
  const packshots: Box[] = []
  const logoNames: string[] = []
  for (const el of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue
    if (el.tagName !== 'IMG' && !cs.backgroundImage.includes('url(')) continue
    const r = el.getBoundingClientRect()
    if (r.width <= 1 || r.height <= 1) continue
    const box = { l: r.left, t: r.top, r: r.right, b: r.bottom }
    if (el.hasAttribute('data-packshot')) packshots.push(box)
    if (el instanceof HTMLImageElement && /logo|prowin/i.test(`${el.alt} ${el.className}`)) {
      el.setAttribute('data-check-logo', '')
      logos.push(box)
      logoNames.push(`${el.alt} ${el.className}`)
    } else images.push(box)
  }
  for (const line of lines) {
    const own = blocks[line.block]
    line.related = blocks.flatMap((other, i) => (own && (own.contains(other) || other.contains(own)) ? [i] : []))
  }
  return { lines, images, logos, packshots, logoNames }
}

interface Ink {
  /** tight box around the glyph pixels of this run */
  box: Box
  /** 10th percentile contrast between text colour and the background behind its glyphs */
  p10: number
  /** luminance standard deviation of the background behind (and just around) its glyphs */
  busy: number
}

/** Glyph pixels of one run: where the magenta render differs from the glyph-less render. */
function inkOf(mask: Pixels, bare: Pixels, line: TextLine): Ink | undefined {
  const [tr, tg, tb, ta] = line.rgba
  const contrasts: number[] = []
  const lums: number[] = []
  const box: Box = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity }
  const step = line.size >= 80 ? 2 : 1
  for (const rect of line.rects) {
    /* the content box is taller than the letters (font ascent/descent): scan the glyph band
       only, or tightly stacked neighbours would count as this run's ink */
    const mid = (rect.t + rect.b) / 2
    const half = line.rotated ? (rect.b - rect.t) / 2 : Math.min((rect.b - rect.t) / 2, line.size * 0.5)
    const x0 = Math.max(0, Math.floor(rect.l))
    const x1 = Math.min(mask.width - 1, Math.ceil(rect.r))
    const y0 = Math.max(0, Math.floor(mid - half))
    const y1 = Math.min(mask.height - 1, Math.ceil(mid + half))
    for (let y = y0; y <= y1; y += step)
      for (let x = x0; x <= x1; x += step) {
        const i = (y * mask.width + x) * 3
        const br = bare.data[i] ?? 0
        const bg = bare.data[i + 1] ?? 0
        const bb = bare.data[i + 2] ?? 0
        const diff =
          Math.abs((mask.data[i] ?? 0) - br) +
          Math.abs((mask.data[i + 1] ?? 0) - bg) +
          Math.abs((mask.data[i + 2] ?? 0) - bb)
        if (diff < 90) continue
        box.l = Math.min(box.l, x)
        box.r = Math.max(box.r, x + 1)
        box.t = Math.min(box.t, y)
        box.b = Math.max(box.b, y + 1)
        const bgLum = luminance(br, bg, bb)
        lums.push(bgLum)
        contrasts.push(
          contrast(luminance(tr * ta + br * (1 - ta), tg * ta + bg * (1 - ta), tb * ta + bb * (1 - ta)), bgLum),
        )
      }
  }
  if (contrasts.length < 12) return undefined
  contrasts.sort((a, b) => a - b)
  const mean = lums.reduce((a, b) => a + b, 0) / lums.length
  const busy = Math.sqrt(lums.reduce((a, b) => a + (b - mean) ** 2, 0) / lums.length)
  return { box, p10: contrasts[Math.floor(contrasts.length * 0.1)] ?? 0, busy }
}

/** Tallest stretch of 8 px rows that carry no glyphs and are one flat colour edge to edge. */
function emptyBand(bare: Pixels, inked: Box[]): { from: number; to: number } | undefined {
  const band = 8
  const rows = Math.floor(bare.height / band)
  const hasText = new Array<boolean>(rows).fill(false)
  for (const b of inked)
    for (let y = Math.max(0, Math.floor(b.t / band)); y <= Math.min(rows - 1, Math.floor(b.b / band)); y++)
      hasText[y] = true
  const flat = (row: number) => {
    const y = row * band + band / 2
    let min = 1
    let max = 0
    for (let x = 0; x < bare.width; x += 8) {
      const i = (y * bare.width + x) * 3
      const l = luminance(bare.data[i] ?? 0, bare.data[i + 1] ?? 0, bare.data[i + 2] ?? 0)
      min = Math.min(min, l)
      max = Math.max(max, l)
    }
    return max - min < 0.03
  }
  let best: { from: number; to: number } | undefined
  let start = -1
  for (let row = 0; row <= rows; row++) {
    const empty = row < rows && !hasText[row] && flat(row)
    if (empty && start < 0) start = row
    if (!empty && start >= 0) {
      if (!best || (row - start) * band > best.to - best.from) best = { from: start * band, to: row * band }
      start = -1
    }
  }
  return best
}

function overlaps(a: Box, b: Box, min: number): boolean {
  return Math.min(a.r, b.r) - Math.max(a.l, b.l) > min && Math.min(a.b, b.b) - Math.max(a.t, b.t) > min
}

export function analyzeDesign(
  frame: Pick<Frame, 'preset' | 'safeZoneOverride' | 'width' | 'height'>,
  measured: Measured,
  /** render with every glyph in pure magenta */
  mask: Pixels,
  /** render with every glyph transparent */
  bare: Pixels,
  /** `bare` with the logos hidden: what stands behind them */
  plate?: Pixels,
): string[] {
  const findings: string[] = []
  const { lines } = measured
  const h = Math.min(frame.height, bare.height)
  const inks = lines.map((line) => inkOf(mask, bare, line))

  /* 1. legibility against what is actually behind the glyphs */
  const reported = new Set<number>()
  lines.forEach((line, i) => {
    const ink = inks[i]
    if (!ink || reported.has(line.block)) return
    const need = line.size >= 60 ? 3 : 4.5
    const what = `${quote(line.text)} (${line.family} ${line.size}px, ${hex(line.rgba)})`
    if (ink.p10 < need) {
      reported.add(line.block)
      findings.push(
        `Low contrast: ${what} reaches only ${ink.p10.toFixed(1)}:1 against what is behind its letters (needs ${need}:1). Put it on a solid field, band or panel, change its colour, or move it to a calm area of the photo.`,
      )
    } else if (ink.busy > 0.12 && line.size < 60) {
      reported.add(line.block)
      findings.push(
        `Busy background: ${what} sits on a busy part of the photo. Small text belongs on a solid field, band, bar or note.`,
      )
    }
  })

  /* 2. margins, safe zone and overflow, judged by the ink */
  const margin = marginFor(frame) - 8
  const safe = effectiveSafeZone(frame)
  lines.forEach((line, i) => {
    const box = inks[i]?.box
    if (!box) return
    if (box.l < 1 || box.t < 1 || box.r > frame.width - 1 || box.b > frame.height - 1) {
      findings.push(`Overflow: ${quote(line.text)} is cut off at the frame edge. Shorten it or reduce its size.`)
      return
    }
    if (safe && (box.t < safe.top || box.b > frame.height - safe.bottom)) {
      const side = box.t < safe.top ? 'top' : 'bottom'
      findings.push(
        `Safe zone: ${quote(line.text)} sits in the ${side} safe zone (${side === 'top' ? safe.top : safe.bottom} px), where platform UI covers it. Move it inside; only the photo or colour field may run there.`,
      )
      return
    }
    const sides = [box.l, frame.width - box.r]
    if (!safe || frame.height <= frame.width) sides.push(box.t, frame.height - box.b)
    const edge = Math.min(...sides)
    if (KI_NOTE.test(line.text) && box.t < frame.height * 0.75)
      findings.push(
        `KI note: ${quote(line.text)} stands at y ${Math.round(box.t)}; it belongs near the bottom edge, in the closing group (layoutCraft.ts § 8).`,
      )
    /* the KI note may stand in the margin zone (layoutCraft.ts § 8), not at the very edge */
    const floor = KI_NOTE.test(line.text) ? 40 : margin
    if (edge < floor)
      findings.push(
        `Margin: ${quote(line.text)} comes within ${Math.round(edge)} px of the frame edge; ${floor === margin ? `text keeps at least ${margin + 8} px` : 'the KI note keeps at least 48 px'}.`,
      )
  })

  /* 3. distinct text blocks whose letters collide */
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i]!
      const b = lines[j]!
      const ia = inks[i]
      const ib = inks[j]
      if (!ia || !ib || a.rotated || b.rotated || a.related.includes(b.block)) continue
      if (overlaps(ia.box, ib.box, Math.max(4, Math.min(a.size, b.size) * 0.15)))
        findings.push(`Collision: ${quote(a.text)} runs into ${quote(b.text)}. Give each its own space.`)
    }

  /* 4. type system */
  const faces = new Set<string>()
  for (const line of lines) if (!HOSTED[line.family]?.has(line.weight)) faces.add(`${line.family} ${line.weight}`)
  for (const face of faces)
    findings.push(
      `Font: ${face} is not hosted and renders as a fallback. Use only the faces and weights of the design system.`,
    )
  const sizes = [...new Set(lines.map((l) => l.size))].sort((a, b) => b - a)
  if (sizes.length > MAX_SIZES)
    findings.push(`Type scale: ${sizes.length} sizes (${sizes.join('/')} px); use at most ${MAX_SIZES}.`)
  /* a headline breaks between words: an inserted hyphen or a soft hyphen splits one */
  for (const line of lines)
    if (line.size >= 60 && (/\p{L}-$/u.test(line.text) || line.text.includes('\u00ad')))
      findings.push(
        `Hyphenated headline: ${quote(line.text.replace(/\u00ad/g, ''))} splits a word across lines. Break between words: shorten or rephrase it, or reduce its size.`,
      )
  /* widows are judged per block: a bold last word is its own run but sits on the block's line */
  const blocks = new Map<number, TextLine[]>()
  for (const line of lines) if (!line.rotated) blocks.set(line.block, [...(blocks.get(line.block) ?? []), line])
  for (const runs of blocks.values()) {
    const whole = runs.map((r) => r.text).join(' ')
    if (whole.split(/\s+/).length < 3) continue
    const size = Math.max(...runs.map((r) => r.size))
    const rows: Box[] = []
    for (const rect of runs.flatMap((r) => r.rects)) {
      const mid = (rect.t + rect.b) / 2
      const row = rows.find((r) => Math.abs((r.t + r.b) / 2 - mid) < size * 0.4)
      if (row) {
        row.l = Math.min(row.l, rect.l)
        row.r = Math.max(row.r, rect.r)
      } else rows.push({ ...rect })
    }
    if (rows.length < 2) continue
    rows.sort((a, b) => a.t - b.t)
    const last = rows[rows.length - 1]!
    const widest = Math.max(...rows.map((r) => r.r - r.l))
    if (last.r - last.l < widest * 0.18)
      findings.push(`Widow: ${quote(whole)} leaves a single short word on its last line. Rebalance the break.`)
  }

  const floor = typeFloorFor(frame)
  if (floor && lines.length) {
    const largest = Math.max(...lines.map((l) => l.size))
    if (largest < floor.headline - 2)
      findings.push(
        `Type size: the largest text is ${largest} px; a ${floor.name} headline is at least ${floor.headline} px. Make the headline the poster.`,
      )
    const small = new Map<number, TextLine>()
    let note: TextLine | undefined
    for (const line of lines) {
      if (KI_NOTE.test(line.text)) note = line
      else if (line.size < floor.text - 1 && !small.has(line.size)) small.set(line.size, line)
    }
    for (const line of [...small.values()].slice(0, 3))
      findings.push(
        `Type size: ${quote(line.text)} is ${line.size} px; text on a ${floor.name} is at least ${floor.text} px (details, contact, benefits, labels). Enlarge it or cut words.`,
      )
    if (note && note.size < floor.note - 1)
      findings.push(`Type size: the KI note is ${note.size} px; on a ${floor.name} it is at least ${floor.note} px.`)
  }

  /* 5. a story's photo carries it (layoutCraft.ts § 1) */
  if (frame.height >= frame.width * 1.5) {
    const photos = (measured.images ?? []).filter(
      (b) => Math.min(b.r, frame.width) - Math.max(b.l, 0) >= frame.width * 0.5,
    )
    if (photos.length) {
      const covered = new Array<boolean>(Math.ceil(frame.height / 8)).fill(false)
      for (const b of photos)
        for (let row = Math.max(0, Math.floor(b.t / 8)); row < Math.min(covered.length, Math.ceil(b.b / 8)); row++)
          covered[row] = true
      const share = Math.round((covered.filter(Boolean).length * 800) / frame.height)
      if (share < 35)
        findings.push(
          `Photo: the photo covers ${share} % of the story height; on a story it takes 40–60 % (or runs full-bleed behind the text). Enlarge it.`,
        )
    }
  }

  /* 6. text sits on a photo or beside it, never half over its edge (ribbons are exempt) */
  lines.forEach((line, i) => {
    const ink = inks[i]
    /* text on its own flat plate (a packshot area, a note) carries the plate across the edge */
    if (!ink || line.rotated || ink.busy < 0.03) return
    const { box } = ink
    const area = (box.r - box.l) * (box.b - box.t)
    for (const img of measured.images) {
      const w = Math.min(box.r, img.r) - Math.max(box.l, img.l)
      const hh = Math.min(box.b, img.b) - Math.max(box.t, img.t)
      const share = w > 0 && hh > 0 ? (w * hh) / area : 0
      if (share > 0.04 && share < 0.96) {
        findings.push(
          `Photo edge: ${quote(line.text)} hangs over the edge of a photo (${Math.round(share * 100)} % of its letters on it). Keep it fully on the photo or fully beside it.`,
        )
        return
      }
    }
  })

  /* 7. an advertised product is the hero (layoutCraft.ts § 8) */
  const heroShare = frame.preset === 'a4' ? 0.25 : 0.38
  for (const shot of measured.packshots) {
    const share = (Math.min(shot.b, frame.height) - Math.max(shot.t, 0)) / frame.height
    if (share < heroShare)
      findings.push(
        `Packshot: the product image is ${Math.round(share * 100)} % of the frame height; the advertised product is the hero at ${frame.preset === 'a4' ? '25–40' : '40–60'} %. Enlarge it (keep its proportions).`,
      )
  }

  /* 8. a product world keeps its colours (layoutCraft.ts § 3) */
  const names = measured.logoNames.join(' ')
  const foreign = /reinigung/i.test(names)
    ? {
        world: 'symbiotische Reinigung',
        colour: 'yourday yellow',
        rgb: [247, 208, 63],
        use: 'blue, hellblau and white',
      }
    : /wellness/i.test(names)
      ? {
          world: 'new wellness',
          colour: 'reinigung blue',
          rgb: [21, 103, 157],
          use: 'wellness orange and warm neutrals',
        }
      : undefined
  if (foreign) {
    let hits = 0
    let total = 0
    for (let y = 0; y < h; y += 4)
      for (let x = 0; x < bare.width; x += 4) {
        const i = (y * bare.width + x) * 3
        total++
        if (
          Math.abs((bare.data[i] ?? 0) - foreign.rgb[0]!) +
            Math.abs((bare.data[i + 1] ?? 0) - foreign.rgb[1]!) +
            Math.abs((bare.data[i + 2] ?? 0) - foreign.rgb[2]!) <
          45
        )
          hits++
      }
    const share = total ? hits / total : 0
    if (share > 0.12)
      findings.push(
        `Colour: ${foreign.colour} covers ${Math.round(share * 100)} % of a ${foreign.world} design; that world speaks in ${foreign.use}. Recolour its fields.`,
      )
  }

  /* 9. the logo needs a calm ground (layoutCraft.ts § 6) */
  if (plate)
    for (const logo of measured.logos) {
      const lums: number[] = []
      for (let y = Math.max(0, Math.floor(logo.t)); y < Math.min(plate.height, Math.ceil(logo.b)); y += 2)
        for (let x = Math.max(0, Math.floor(logo.l)); x < Math.min(plate.width, Math.ceil(logo.r)); x += 2) {
          const i = (y * plate.width + x) * 3
          lums.push(luminance(plate.data[i] ?? 0, plate.data[i + 1] ?? 0, plate.data[i + 2] ?? 0))
        }
      if (lums.length < 12) continue
      const mean = lums.reduce((a, b) => a + b, 0) / lums.length
      const busy = Math.sqrt(lums.reduce((a, b) => a + (b - mean) ** 2, 0) / lums.length)
      if (busy > LOGO_BUSY)
        findings.push(
          `Logo: the logo sits on a busy part of the photo (x ${Math.round(logo.l)}, y ${Math.round(logo.t)}); its fine lettering gets lost. Put it on a calm, light area, a white strip or a solid field.`,
        )
    }

  /* 10. leftover space */
  const empty = emptyBand(
    { ...bare, height: h },
    inks.flatMap((ink) => (ink ? [ink.box] : [])),
  )
  if (empty && empty.to - empty.from > h * 0.15)
    findings.push(
      `Empty stretch: y ${empty.from}–${empty.to} px (${Math.round(((empty.to - empty.from) * 100) / h)} % of the height) is one flat colour without content. Let the photo or a colour device own it, or distribute the groups.`,
    )

  return findings.slice(0, MAX_FINDINGS)
}

async function capture(page: Page, frame: Frame): Promise<Pixels> {
  const shot = await page.screenshot({
    type: 'png',
    clip: { x: 0, y: 0, width: Math.round(frame.width), height: Math.round(Math.min(frame.height, MAX_CHECK_HEIGHT)) },
  })
  const { data, info } = await sharp(Buffer.from(shot)).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}

export function formatFindings(findings: string[]): string {
  return findings.length
    ? `Design check (measured, proWIN rules): ${findings.length} finding${findings.length === 1 ? '' : 's'}. Fix them, then take a new screenshot.\n${findings.map((f, i) => `${i + 1}. ${f}`).join('\n')}`
    : 'Design check (measured, proWIN rules): no measurable issues. Still judge composition and brand fit by eye.'
}

/** True when a design check text reports at least one finding. */
export function designCheckOpen(text: string | undefined): boolean {
  return !!text && /^Design check \(measured, proWIN rules\): \d+ finding/.test(text)
}

/** One closing reminder when frames still carry measured findings at the end of a run. */
export function openFindingsNudge(open: ReadonlyMap<string, string>): string | undefined {
  if (!open.size) return undefined
  const frames = [...open].map(([id, name]) => `"${name}" (${id})`).join(', ')
  return `The design check still reports measured findings on ${frames}. Fix them now and take a new screenshot of each; a finding stays only if it is clearly wrong for this design, and then say why in your summary.`
}

/** Text block for screenshot results; undefined when the check cannot run (never fails the tool). */
export async function designCheckText(frame: Frame): Promise<string | undefined> {
  if (!frame.html?.trim()) return undefined
  try {
    const loaded = await loadFramePage(frame)
    try {
      const { page } = loaded
      /* tsx/esbuild annotates nested functions with __name (see inspectFrame) */
      await page.evaluate('globalThis.__name = (target) => target')
      const measured = await page.evaluate(collectText)
      const glyphs = (color: string) =>
        `*,*::before,*::after{color:${color}!important;-webkit-text-fill-color:${color}!important;text-shadow:none!important;-webkit-text-stroke:0!important;text-decoration-color:transparent!important}`
      const style = await page.addStyleTag({ content: glyphs('#ff00ff') })
      const mask = await capture(page, frame)
      await style.evaluate((el, css) => (el.textContent = css), glyphs('transparent'))
      const bare = await capture(page, frame)
      let plate: Pixels | undefined
      if (measured.logos.length) {
        await style.evaluate(
          (el, css) => (el.textContent = css),
          `${glyphs('transparent')}[data-check-logo]{visibility:hidden!important}`,
        )
        plate = await capture(page, frame)
      }
      const findings = analyzeDesign(frame, measured, mask, bare, plate)
      console.log(
        `[design-check] frame=${frame.id} findings=${findings.length}${findings.length ? ` kinds=${[...new Set(findings.map((f) => f.split(':')[0]))].join(',')}` : ''}`,
      )
      return formatFindings(findings)
    } finally {
      await loaded.close()
    }
  } catch (error) {
    console.warn('[design-check] skipped', error instanceof Error ? error.message : error)
    return undefined
  }
}
