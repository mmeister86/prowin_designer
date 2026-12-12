import { describe, expect, it } from 'vitest'
import {
  ARROW_PATH,
  BRUSH_SWASH_PATH,
  DROP_PATH,
  LEAF_PATH,
  PROWIN_SHAPES,
  PUZZLE_PATH,
} from '../server/prowin/shapeKit.ts'
import { PROWIN_LAYOUT_CRAFT } from '../server/prowin/layoutCraft.ts'

describe('proWIN shape kit', () => {
  it('ships only well-formed SVG path data', () => {
    for (const d of [BRUSH_SWASH_PATH, PUZZLE_PATH, ARROW_PATH, LEAF_PATH, DROP_PATH]) {
      expect(d).toMatch(/^M[\d\s.,MLHVCSQTAZmlhvcsqtaz-]+$/)
      expect(d).not.toMatch(/NaN|undefined/)
    }
  })

  it('is part of the binding layout craft, with every path embedded', () => {
    expect(PROWIN_LAYOUT_CRAFT).toContain(PROWIN_SHAPES)
    for (const d of [BRUSH_SWASH_PATH, PUZZLE_PATH, ARROW_PATH, LEAF_PATH, DROP_PATH])
      expect(PROWIN_LAYOUT_CRAFT).toContain(d)
    expect(PROWIN_LAYOUT_CRAFT).toMatch(/Never hyphenate a headline word/)
    expect(PROWIN_LAYOUT_CRAFT).toMatch(/Packshot first/)
  })
})
