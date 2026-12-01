import { describe, expect, it } from 'vitest'
import type { Canvas } from '../shared/types.ts'
import { extractRoleTexts } from '../shared/prowin/templateAttributes.ts'
import {
  BRAND_IMAGERY,
  EMPTY_PII_CONTEXT,
  IMAGE_PROMPT_SUFFIX,
  buildMagnificPrompt,
  collectPiiContext,
  sanitizeImagePrompt,
} from '../server/prowin/imagePrompt.ts'

const html = `<div data-od-id="k" data-od-role="contact"><p>Erika Mustermann</p><p>Hauptstraße 5, 12345 Berlin</p></div>
<span data-od-id="d" data-od-role="date">12. Mai 2026</span>
<h1 data-od-id="h" data-od-role="headline">Frühling</h1>
<script>const x = '<div data-od-role="contact">Geheim</div>'</script>`

const canvas = {
  id: 'c',
  frames: [{ html }, { html: '<p data-od-role="contact">Zweite &amp; Dritte</p>' }],
} as unknown as Canvas

describe('extractRoleTexts', () => {
  it('reads contact and date text, strips nested markup, skips scripts', () => {
    expect(extractRoleTexts(html, ['contact', 'date'])).toEqual([
      'Erika Mustermann Hauptstraße 5, 12345 Berlin',
      '12. Mai 2026',
    ])
  })
})

describe('collectPiiContext', () => {
  it('gathers contact/date texts from all frames plus people', () => {
    const ctx = collectPiiContext(canvas, ['Max Muster'])
    expect(ctx.texts).toContain('12. Mai 2026')
    expect(ctx.texts).toContain('Zweite & Dritte')
    expect(ctx.names).toEqual(['Max Muster'])
  })
})

describe('sanitizeImagePrompt', () => {
  const clean = (raw: string, ctx = EMPTY_PII_CONTEXT) => sanitizeImagePrompt(raw, ctx)

  it('removes e-mail, phone, IBAN, dates, street and PLZ Ort', () => {
    const raw =
      'Küche, Mail erika@example.de, Tel +49 170 1234567 oder 0170 1234567, DE89 3704 0044 0532 0130 00, ' +
      'am 12.05.2026 / 3.4.26 / 2026-05-12, Hauptstraße 5, 10115 Berlin, Tageslicht'
    const { prompt, removed } = clean(raw)
    expect(prompt).toContain('Küche')
    expect(prompt).toContain('Tageslicht')
    for (const bad of ['@', '170', '0170', 'DE89', '2026', '12.05', 'Hauptstra', '10115', 'Berlin']) {
      expect(prompt).not.toContain(bad)
    }
    expect(removed).toBeGreaterThanOrEqual(8)
  })

  it('removes other street forms', () => {
    expect(clean('Gartenweg 12a, Marienplatz 3, Lindenallee 7, Hauptstr. 4, Bahnhofstrasse 1, Küche').prompt).toBe(
      'Küche',
    )
  })

  it('keeps design words, hex colors and counts', () => {
    const raw = 'Helle Küche mit 3 Gläsern, Farbe #0077d3, Tageslicht, 2 Pflanzen'
    const { prompt, removed } = clean(raw)
    expect(prompt).toBe(raw)
    expect(removed).toBe(0)
  })

  it('removes context texts whole, per line/comma and as capitalised words, case-insensitively', () => {
    const ctx = collectPiiContext(canvas, ['Max Muster'])
    const { prompt } = clean(
      'Szene für erika mustermann, MUSTERMANN am Küchentisch, Berlin, Frühling, max und muster, Mai',
      ctx,
    )
    expect(prompt.toLowerCase()).not.toMatch(/erika|mustermann|berlin|\bmai\b|\bmax\b|\bmuster\b/)
    expect(prompt).toContain('Küchentisch')
    expect(prompt).toContain('Frühling')
  })

  it('uses Unicode word boundaries and escapes regex metacharacters', () => {
    const ctx = { texts: ['Müller (Büro) +1'], names: ['Süß'] }
    const { prompt } = clean('Süß, Süßigkeiten, Müller, Büro, Müllerei', ctx)
    expect(prompt).toContain('Süßigkeiten')
    expect(prompt).toContain('Müllerei')
    expect(prompt).not.toMatch(/(^|[ ,])Süß([ ,]|$)/)
    expect(prompt).not.toMatch(/(^|[ ,])Müller([ ,]|$)/)
    expect(() => clean('(a+b', { texts: ['(a+b'], names: [] })).not.toThrow()
  })

  it('does not match context words inside longer words', () => {
    const { prompt } = clean('Maien und Maib', { texts: ['Mai'], names: [] })
    expect(prompt).toBe('Maien und Maib')
  })

  it('normalizes whitespace and punctuation', () => {
    expect(clean('Küche ,  , Tageslicht ;  .').prompt).toBe('Küche, Tageslicht')
  })
})

describe('hyphens and loose phone forms', () => {
  it('handles hyphenated context terms without throwing and removes them', () => {
    const ctx = { texts: ['030-123456', 'info@my-firma.de'], names: ['Meyer-Schmidt'] }
    const { prompt } = sanitizeImagePrompt('Meyer-Schmidt, Schmidt, 030-123456, Küche', ctx)
    expect(prompt).toBe('Küche')
  })

  it('removes a hyphenated e-mail given as a context term', () => {
    const { prompt } = sanitizeImagePrompt('Szene bei info@my-firma.de', { texts: ['info@my-firma.de'], names: [] })
    expect(prompt).toBe('Szene bei')
  })

  it('keeps a short surname when many long contact frames are present', () => {
    const texts = Array.from({ length: 200 }, (_, i) => `Sehr lange Kontaktzeile Nummer ${i} Musterstadt`)
    const { prompt } = sanitizeImagePrompt('Küche Ott Tageslicht', { texts, names: ['Anna Ott'] })
    expect(prompt).toBe('Küche Tageslicht')
  })

  it('fails closed with a German error when there are too many terms', () => {
    const texts = Array.from({ length: 1200 }, (_, i) => `Kontakt${i}`)
    expect(() => sanitizeImagePrompt('Küche', { texts, names: [] })).toThrow(
      'Zu viele Kontaktangaben auf der Arbeitsfläche, um den Bildprompt sicher zu filtern.',
    )
  })

  it('removes bracketed and grouped phone numbers', () => {
    expect(sanitizeImagePrompt('Küche (0170) 1234567').prompt).toBe('Küche')
    expect(sanitizeImagePrompt('Küche 170 1234567').prompt).toBe('Küche')
    expect(sanitizeImagePrompt('Küche (030) 12 34 56 78').prompt).toBe('Küche')
  })

  it('keeps design numbers', () => {
    const raw = '3 Gläser, 2026, 50 % Licht, #0077d3, 16 9'
    expect(sanitizeImagePrompt(raw).prompt).toBe(raw)
  })
})

describe('buildMagnificPrompt', () => {
  it('ends with the exact suffix and carries the brand line', () => {
    const out = buildMagnificPrompt({ prompt: 'Helle Küche', removed: 0 })
    expect(out).toBe(`Helle Küche. ${BRAND_IMAGERY}. no text, no letters, no logos, no watermarks`)
    expect(IMAGE_PROMPT_SUFFIX).toBe('no text, no letters, no logos, no watermarks')
  })

  it('stays within 2000 characters for very long input and keeps the suffix', () => {
    const out = buildMagnificPrompt({ prompt: 'Küche '.repeat(2000), removed: 0 })
    expect(out.length).toBeLessThanOrEqual(2000)
    expect(out.endsWith(IMAGE_PROMPT_SUFFIX)).toBe(true)
    expect(out).toContain(BRAND_IMAGERY)
  })

  it('is idempotent', () => {
    const once = buildMagnificPrompt({ prompt: 'Helle Küche', removed: 0 })
    expect(buildMagnificPrompt({ prompt: once, removed: 0 })).toBe(once)
    expect(buildMagnificPrompt({ prompt: `Helle Küche. ${IMAGE_PROMPT_SUFFIX}`, removed: 0 })).toBe(once)
  })

  it('is idempotent for a truncated long prompt too', () => {
    const once = buildMagnificPrompt({ prompt: 'Küche 😀 '.repeat(500), removed: 0 })
    expect(once.length).toBeLessThanOrEqual(2000)
    expect(buildMagnificPrompt({ prompt: once, removed: 0 })).toBe(once)
    expect(once).not.toMatch(/[\ud800-\udbff]\. /)
  })

  it('throws a German error when no motif is left', () => {
    expect(() => buildMagnificPrompt({ prompt: ' , ', removed: 2 })).toThrow(
      'Der Bildprompt enthält nach dem Entfernen personenbezogener Daten kein Motiv mehr.',
    )
    expect(() => buildMagnificPrompt({ prompt: `. ${BRAND_IMAGERY}. ${IMAGE_PROMPT_SUFFIX}`, removed: 0 })).toThrow(
      /kein Motiv/,
    )
  })
})
