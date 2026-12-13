import { describe, expect, it } from 'vitest'
import {
  ARROW_PATH,
  BLOB_PATH,
  BRUSH_SWASH_PATH,
  BUBBLE_PATH,
  CHECK_PATH,
  DEVICE_LABELS,
  devicesOf,
  DROP_PATH,
  GROUND_DEVICES,
  LEAF_PATH,
  PORTRAIT_RING_PATH,
  PROWIN_SHAPES,
  PUZZLE_PATH,
  RING_PATH,
  SHAPE_SNIPPETS,
  SPARK_PATH,
  UNDERLINE_PATH,
  WAVE_PATH,
  WAVE_V_PATH,
} from '../server/prowin/shapeKit.ts'
import { PROWIN_LAYOUT_CRAFT } from '../server/prowin/layoutCraft.ts'

const PATHS = [
  BRUSH_SWASH_PATH,
  PUZZLE_PATH,
  ARROW_PATH,
  LEAF_PATH,
  DROP_PATH,
  WAVE_PATH,
  WAVE_V_PATH,
  BLOB_PATH,
  RING_PATH,
  UNDERLINE_PATH,
  CHECK_PATH,
  SPARK_PATH,
  BUBBLE_PATH,
  PORTRAIT_RING_PATH,
]

/** Tags opened and closed in order, so a pasted snippet cannot swallow the rest of a frame. */
function balanced(html: string): boolean {
  const stack: string[] = []
  for (const [, close, name, selfClose] of html.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
    const tag = (name ?? '').toLowerCase()
    if (selfClose || tag === 'img' || tag === 'br') continue
    if (!close) stack.push(tag)
    else if (stack.pop() !== tag) return false
  }
  return stack.length === 0
}

describe('proWIN shape kit', () => {
  it('ships only well-formed SVG path data', () => {
    for (const d of PATHS) {
      expect(d).toMatch(/^M[\d\s.,MLHVCSQTAZmlhvcsqtaz-]+$/)
      expect(d).not.toMatch(/NaN|undefined/)
    }
  })

  it('ships balanced, finite snippets with the frame fonts only', () => {
    for (const [name, html] of Object.entries(SHAPE_SNIPPETS)) {
      expect(balanced(html), name).toBe(true)
      expect(html, name).not.toMatch(/NaN|undefined|Infinity/)
      /* Sofia Sans Condensed (--prowin-font-display) is hosted at 700/800 only */
      expect(html, name).not.toMatch(/prowin-font-display\);font-weight:900/)
    }
  })

  it('keeps the quarter circle text on the 80 px margin', () => {
    expect(SHAPE_SNIPPETS.quarter).toMatch(/<p style="position:absolute;left:80px;bottom:88px/)
  })

  it('is part of the binding layout craft, with every snippet embedded', () => {
    expect(PROWIN_LAYOUT_CRAFT).toContain(PROWIN_SHAPES)
    for (const html of Object.values(SHAPE_SNIPPETS)) expect(PROWIN_SHAPES).toContain(html)
    expect(PROWIN_SHAPES).toContain(DROP_PATH)
    expect(PROWIN_LAYOUT_CRAFT).toMatch(/Never hyphenate a headline word/)
    expect(PROWIN_LAYOUT_CRAFT).toMatch(/Packshot first/)
  })

  it('varies the drafts and keeps generated people from standing as the advertiser', () => {
    expect(PROWIN_SHAPES).toMatch(/no two drafts share the same device set/)
    expect(PROWIN_SHAPES).toMatch(/never a generated or stock person as the advertiser/)
    expect(PROWIN_SHAPES).toMatch(/never comes out of a generated person's mouth/)
    expect(PROWIN_SHAPES).toMatch(/never on product posts or offers/)
    expect(PROWIN_LAYOUT_CRAFT).toMatch(/never create\s+test, scratch or helper frames/)
    expect(PROWIN_LAYOUT_CRAFT).toMatch(/hand-drawn ticks of § 4a/)
    expect(PROWIN_LAYOUT_CRAFT).not.toMatch(/no shadow, no rounded corners/)
  })

  it('names the kit devices a frame uses, in kit order', () => {
    expect(devicesOf(`<body>${SHAPE_SNIPPETS.swash}${SHAPE_SNIPPETS.wave}</body>`)).toEqual(['wave', 'swash'])
    expect(devicesOf(SHAPE_SNIPPETS.waveVertical)).toEqual(['wave'])
    expect(devicesOf('<body><h1>Komm in mein TEAM!</h1></body>')).toEqual([])
    const expected: Record<keyof typeof SHAPE_SNIPPETS, string[]> = {
      swash: ['swash'],
      puzzle: ['puzzle'],
      arrow: ['arrow'],
      silhouette: ['silhouette'],
      wave: ['wave'],
      waveVertical: ['wave'],
      arch: ['arch'],
      blob: ['blob'],
      quarter: [],
      ring: ['ring'],
      underline: ['underline'],
      ticks: ['ticks'],
      sparks: ['sparks'],
      bubble: ['bubble'],
      taped: ['taped'],
      tag: ['tag'],
      note: ['note'],
      halo: [],
      foam: ['foam'],
      citrus: ['citrus'],
      portrait: ['portrait'],
    }
    for (const [name, html] of Object.entries(SHAPE_SNIPPETS))
      expect(devicesOf(html), name).toEqual(expected[name as keyof typeof SHAPE_SNIPPETS])
    /* a recoloured, resized copy is still the same device */
    expect(devicesOf(SHAPE_SNIPPETS.wave.replace('#f7d03f', '#15679d').replace('top:571px', 'top:400px'))).toEqual([
      'wave',
    ])
    expect(GROUND_DEVICES.map((device) => DEVICE_LABELS[device])).toEqual([
      'wave edge',
      'arch',
      'organic photo shape',
      'puzzle piece',
    ])
  })

  it('ties the devices to the occasion and rations the wave edge', () => {
    for (const occasion of [
      'Recruiting, team',
      'Invitation, party',
      'Offer, deadline',
      'Product, symbiontische Reinigung',
      'Product, new wellness',
      'Introduction',
    ])
      expect(PROWIN_SHAPES).toContain(`- ${occasion}`)
    expect(PROWIN_SHAPES).toMatch(/Offer, deadline[^\n]*swing tag/)
    expect(PROWIN_SHAPES).toMatch(/Invitation, party[^\n]*taped photo/)
    expect(PROWIN_SHAPES).toMatch(/wave edge builds at most one draft of a request/)
  })

  it('names the marker hand, the logo ground and the copy rules', () => {
    expect(PROWIN_LAYOUT_CRAFT).toMatch(/--prowin-font-hand\\?`\s*\('Kalam'/)
    expect(PROWIN_LAYOUT_CRAFT).toMatch(/never use[^.]*'Permanent Marker'/)
    expect(PROWIN_LAYOUT_CRAFT).toMatch(/only on white or a very light, neutral ground/)
    expect(PROWIN_LAYOUT_CRAFT).toMatch(/Every fact stands once/)
    expect(PROWIN_LAYOUT_CRAFT).toMatch(/never larger/)
  })
})
