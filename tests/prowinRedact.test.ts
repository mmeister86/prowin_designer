import { describe, expect, it } from 'vitest'
import { createRedactionSession, redactPii } from '../server/prowin/redact.ts'
import { SHAPE_SNIPPETS } from '../server/prowin/shapeKit.ts'

describe('redactPii', () => {
  it('replaces e-mail addresses and leaves no original behind', () => {
    const text = 'Kontakt: max@example.de, bitte melden'
    const redacted = redactPii(text)
    expect(redacted).toBe('Kontakt: [E-Mail entfernt], bitte melden')
    expect(redacted).not.toContain('max@example.de')
  })

  it.each(['+49 170 1234567', '0170/123456', '030 901820'])('replaces the phone number %j', (phone) => {
    const redacted = redactPii(`Ruf ${phone} an`)
    expect(redacted).toBe('Ruf [Telefon entfernt] an')
    expect(redacted).not.toContain(phone)
  })

  it.each(['DE89 3704 0044 0532 0130 00', 'DE89370400440532013000'])('replaces the IBAN %j', (iban) => {
    const redacted = redactPii(`Konto: ${iban}`)
    expect(redacted).toBe('Konto: [IBAN entfernt]')
    expect(redacted).not.toContain(iban)
  })

  it.each(['Online-Party: Do., 14. Okt., 20 Uhr', '120 x 80 cm', 'ab 29,99 €', 'Artikel 123456'])(
    'leaves non-PII text %j unchanged',
    (text) => {
      expect(redactPii(text)).toBe(text)
    },
  )

  it('redacts every class in one pass without touching surrounding text', () => {
    const text = 'max@example.de, +49 170 1234567, DE89 3704 0044 0532 0130 00, 120 x 80 cm'
    expect(redactPii(text)).toBe('[E-Mail entfernt], [Telefon entfernt], [IBAN entfernt], 120 x 80 cm')
  })
})

describe('SVG geometry', () => {
  /* "0 0 1080 1080" and path data are runs of numbers the phone pattern would take for a number; the Resident
     renders the redacted markup, so a rewritten viewBox shows it a mis-scaled shape */
  it.each(Object.entries(SHAPE_SNIPPETS))('leaves the shape kit snippet %s as it is', (_name, snippet) => {
    expect(createRedactionSession().redact(snippet)).toBe(snippet)
    expect(redactPii(snippet)).toBe(snippet)
  })

  it.each([
    '<svg viewBox="0 0 1080 1080"></svg>',
    '<svg viewBox=\'0 0 100 60\' preserveAspectRatio="none"></svg>',
    '<path fill="#a9c6e2" d="M70 70H170c10 0 12-10 6-18c-11-14 2-38 24-38c22 0 35 24 24 38Z"/>',
    '<polyline points="0 0 120 40 240 0 360 40"/>',
    '<polygon points="0,0 1080,0 1080,640 0,720"/>',
  ])('leaves %j unchanged', (markup) => {
    expect(redactPii(markup)).toBe(markup)
  })

  it('still redacts contact data beside and inside an SVG', () => {
    const markup =
      '<svg viewBox="0 0 1080 1080"><text>0681 123456</text><a href="tel:+49 681 123456">Anruf</a></svg><p>max@example.de</p>'
    expect(redactPii(markup)).toBe(
      '<svg viewBox="0 0 1080 1080"><text>[Telefon entfernt]</text><a href="tel:[Telefon entfernt]">Anruf</a></svg><p>[E-Mail entfernt]</p>',
    )
  })

  it.each([
    /* not geometry: two numbers are no viewBox, path data starts with a move, and other attributes do not count */
    '<svg viewBox="0681 123456"></svg>',
    '<path d="0681 123456"/>',
    '<path d="M0 0 Ruf 0681 123456"/>',
    '<div data-d="M0 0 0681 123456"></div>',
    '<div id="0681 123456"></div>',
    '<polyline points="Tel 0681 123456"/>',
    'viewBox 0681 12 34 56',
  ])('redacts a number that only sits near geometry: %j', (markup) => {
    expect(redactPii(markup)).toContain('[Telefon entfernt]')
    expect(redactPii(markup)).not.toContain('123456')
  })

  it('round-trips markup with geometry and contact data', () => {
    const session = createRedactionSession()
    const markup = '<svg viewBox="0 0 1080 1080"><path d="M0 0 1080 200 0 400Z"/></svg><p>0681 123456</p>'
    const redacted = session.redact(markup)
    expect(redacted).toBe('<svg viewBox="0 0 1080 1080"><path d="M0 0 1080 200 0 400Z"/></svg><p>[[PII-1]]</p>')
    expect(session.restore(redacted)).toBe(markup)
  })
})

describe('createRedactionSession', () => {
  it('assigns one stable token per distinct original', () => {
    const session = createRedactionSession()
    expect(session.redact('max@example.de und max@example.de')).toBe('[[PII-1]] und [[PII-1]]')
    expect(session.size).toBe(1)
  })

  it('numbers distinct originals in order of first appearance', () => {
    const session = createRedactionSession()
    expect(session.redact('a@b.de, c@d.de, a@b.de')).toBe('[[PII-1]], [[PII-2]], [[PII-1]]')
  })

  it('counts distinct originals across all classes and reuses tokens', () => {
    const session = createRedactionSession()
    session.redact('max@example.de')
    const redacted = session.redact('+49 170 1234567, max@example.de, DE89 3704 0044 0532 0130 00')
    expect(redacted).not.toContain('max@example.de')
    expect(redacted).not.toContain('+49 170 1234567')
    expect(redacted).not.toContain('DE89 3704 0044 0532 0130 00')
    expect(redacted.match(/\[\[PII-1\]\]/g)).toHaveLength(1)
    expect(session.size).toBe(3)
  })

  it.each(['Mail max@example.de oder +49 170 1234567', 'Konto DE89370400440532013000, Party 20 Uhr, 120 x 80 cm'])(
    'round-trips %j through redact and restore',
    (text) => {
      const session = createRedactionSession()
      expect(session.restore(session.redact(text))).toBe(text)
    },
  )

  it('leaves foreign tokens untouched in restore', () => {
    const session = createRedactionSession()
    const text = '[[PII-99]] max@example.de'
    const redacted = session.redact(text)
    expect(redacted).toBe('[[PII-99]] [[PII-1]]')
    expect(session.restore(redacted)).toBe(text)
  })
})
