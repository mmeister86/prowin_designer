import { describe, expect, it } from 'vitest'
import { designCheckText } from '../server/prowin/designCheck.ts'
import { createRedactionSession } from '../server/prowin/redact.ts'
import { SHAPE_SNIPPETS } from '../server/prowin/shapeKit.ts'
import { findBrowserPath } from '../server/screenshot.ts'
import type { Frame } from '../shared/types.ts'

/* What analyzeDesign is given comes from the page: round fields, the logo's field, the angle of a
   rotated run and the kit devices in the markup. These run the whole check in Chromium. */

function post(body: string, name = 'Entwurf B'): Frame {
  return {
    id: 'check-frame',
    canvasId: 'check-canvas',
    name,
    x: 0,
    y: 0,
    width: 1080,
    height: 1080,
    preset: 'ig-post',
    html: `<!doctype html><html><body style="margin:0;width:1080px;height:1080px;position:relative;overflow:hidden;background:#fff">${body}</body></html>`,
    createdAt: 0,
    updatedAt: 0,
    updatedBy: 'test',
  }
}

const LOGO = '<img alt="proWIN Logo" style="display:block;width:220px;height:60px">'
const disc = (style: string, inner = '') =>
  `<div style="position:absolute;border-radius:50%;background:#fff;${style}">${inner}</div>`
const FIELD = '<div style="position:absolute;inset:0;background:#15679d"></div>'

describe.skipIf(!findBrowserPath())('proWIN design check in Chromium', () => {
  it('counts a round field beside the wave edge, but not the white field that holds the logo', async () => {
    const logoField = disc(
      'right:-200px;bottom:-200px;width:700px;height:700px;padding:180px;box-sizing:border-box',
      LOGO,
    )
    const withLogoField = await designCheckText(post(FIELD + SHAPE_SNIPPETS.wave + logoField))
    expect(withLogoField).toBeDefined()
    expect(withLogoField).not.toMatch(/Ground shapes/)
    const withDisc = await designCheckText(
      post(FIELD + SHAPE_SNIPPETS.wave + logoField + disc('left:560px;top:120px;width:460px;height:460px')),
    )
    expect(withDisc).toMatch(/Ground shapes: wave edge \+ 1 round field/)
  }, 60_000)

  it('does not take a packshot for the logo', async () => {
    const packshot =
      '<img data-packshot alt="proWIN ALLESKÖNNER" style="position:absolute;right:120px;top:300px;width:240px;height:520px">'
    const check = await designCheckText(post(FIELD + packshot))
    expect(check).toBeDefined()
    expect(check).not.toMatch(/Logo ground/)
  }, 60_000)

  it('measures the redacted markup the Resident renders: shapes keep their geometry', async () => {
    const arch =
      '<div style="position:absolute;left:72px;top:96px;width:400px;height:800px;background:#f7a412;border-radius:999px 999px 0 0"></div>'
    const contact = '<p style="position:absolute;left:560px;top:900px;margin:0;font:40px/1 sans-serif">0681 123456</p>'
    const frame = post(SHAPE_SNIPPETS.puzzle + arch + contact)
    const redacted = createRedactionSession().redact(frame.html)
    expect(redacted).toContain('[[PII-1]]')
    expect(redacted).toContain(SHAPE_SNIPPETS.puzzle)
    expect(await designCheckText({ ...frame, html: redacted })).toMatch(/Ground shapes: arch \+ puzzle piece/)
  }, 60_000)

  it('asks a later draft for other devices than an earlier one', async () => {
    const earlier = [{ name: 'Entwurf A', html: SHAPE_SNIPPETS.wave }]
    expect(await designCheckText(post(SHAPE_SNIPPETS.wave), earlier)).toMatch(
      /Variety: the wave edge already builds "Entwurf A"/,
    )
    expect(await designCheckText(post(SHAPE_SNIPPETS.wave))).not.toMatch(/Variety/)
  }, 60_000)

  it('finds a slanted ribbon that runs into the headline', async () => {
    const headline =
      '<h1 style="position:absolute;left:100px;top:300px;margin:0;font:900 120px/1 sans-serif;color:#231f20">Headline</h1>'
    const ribbon = (top: number) =>
      `<p style="position:absolute;left:100px;top:${top}px;margin:0;font:60px/1 sans-serif;color:#231f20;transform:rotate(-4deg)">Schreib mir gern!</p>`
    expect(await designCheckText(post(headline + ribbon(345)))).toMatch(
      /Collision: "Headline" runs into "Schreib mir gern!"/,
    )
    expect(await designCheckText(post(headline + ribbon(520)))).not.toMatch(/Collision/)
  }, 60_000)
})
