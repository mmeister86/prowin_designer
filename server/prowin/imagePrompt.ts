import type { Canvas } from '../../shared/types.ts'
import { extractRoleTexts } from '../../shared/prowin/templateAttributes.ts'
import { EMAIL, IBAN, PHONE, isIban, isPhone } from './redact.ts'

/* Prompt filter and builder for Magnific One (spec E-8, E-9). Free text that
   reaches the image service must not carry personal data: regex-level PII
   (always) plus canvas texts and people names (when the caller supplies them). */

export const MAGNIFIC_PROMPT_MAX = 2000
export const IMAGE_PROMPT_SUFFIX = 'no text, no letters, no logos, no watermarks'

/* Source: DESIGN-prowin.md § 7 (Bildsprache): bright calm everyday scenes, soft daylight,
   room for text, no products/packaging/labels, no real people shown as a customer. */
export const BRAND_IMAGERY =
  'Bright, calm everyday scene with soft natural daylight and open space for text, ' +
  'no products, packaging or labels, no real person depicted as a customer or advisor'

export interface PiiContext {
  /** texts of contact/date elements */
  texts: readonly string[]
  /** people names (members, owner) */
  names: readonly string[]
}

export const EMPTY_PII_CONTEXT: PiiContext = { texts: [], names: [] }

const NO_MOTIF = 'Der Bildprompt enthält nach dem Entfernen personenbezogener Daten kein Motiv mehr.'

/** Contact/date texts of every frame plus the given people. Does not query anything itself. */
export function collectPiiContext(canvas: Pick<Canvas, 'frames'>, people: string[]): PiiContext {
  const texts = canvas.frames.flatMap((frame) => extractRoleTexts(frame.html ?? '', ['contact', 'date']))
  return { texts, names: people.map((p) => p.trim()).filter(Boolean) }
}

const MAX_TERMS = 200
const L = '\\p{L}\\p{N}'
const DATE = new RegExp(`(?<![${L}.])(?:\\d{1,2}\\.\\d{1,2}\\.(?:\\d{4}|\\d{2})|\\d{4}-\\d{2}-\\d{2})(?![${L}])`, 'gu')
const STREET = new RegExp(
  `(?<![${L}])[\\p{L}][\\p{L}-]*(?:stra(?:ß|ss)e|str\\.|weg|gasse|platz|allee|ring|damm)\\s*\\d+\\s?[a-z]?(?![${L}])`,
  'giu',
)
/* looser phone forms the redact guard misses: "(0170) 1234567", "170 1234567";
   a digit group run with separators, >= 7 digits in total (checked in strip) */
const PHONE_BRACKET = /(?<![\p{L}\p{N}])\(\+?\d[\d ]*\)[ \t/-]*\d[\d \t/-]*\d(?![\p{L}\p{N}])/gu
const PHONE_GROUPS = new RegExp(`(?<![${L}#.,+])\\d{2,}(?:[ \\t/-]\\d{2,})+(?![${L}])`, 'gu')
const digitCount = (m: string) => m.replace(/\D/g, '').length

const PLZ_ORT = new RegExp(`(?<![${L}])\\d{5}\\s+\\p{Lu}[\\p{L}-]+(?:\\s+\\p{Lu}[\\p{L}-]+)?`, 'gu')

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
}

/** Case-insensitive, Unicode-bounded match of a literal (whitespace-flexible). */
function literal(text: string): RegExp {
  const body = text.trim().split(/\s+/).map(escapeRegex).join('\\s+')
  return new RegExp(`(?<![${L}])${body}(?![${L}])`, 'giu')
}

/** Terms shorter than 3 characters are not removed (too many false hits); at most MAX_TERMS, longest first.
 *  whole text, then its lines/comma parts, then capitalised words, longest first */
function contextTerms(texts: readonly string[], names: readonly string[]): string[] {
  const terms = new Set<string>()
  const add = (t: string) => {
    const v = t.trim()
    if (v.length >= 3) terms.add(v)
  }
  for (const text of texts) {
    add(text)
    for (const part of text.split(/[\n,]+/)) add(part)
    for (const word of text.split(/[\s,;:()]+/))
      if (/^\p{Lu}/u.test(word)) add(word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
  }
  for (const name of names) {
    add(name)
    for (const part of name.split(/[\s-]+/)) add(part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
  }
  return [...terms]
    .filter((t) => t.length >= 3)
    .sort((a, b) => b.length - a.length)
    .slice(0, MAX_TERMS)
}

/** Remove personal data from a free-text image prompt. */
export function sanitizeImagePrompt(
  raw: string,
  context: PiiContext = EMPTY_PII_CONTEXT,
): { prompt: string; removed: number } {
  let removed = 0
  let text = raw
  const strip = (re: RegExp, keep?: (m: string) => boolean) => {
    text = text.replace(re, (m) => {
      if (keep && !keep(m)) return m
      removed++
      return ' '
    })
  }
  strip(EMAIL)
  strip(IBAN, isIban)
  strip(DATE)
  strip(PHONE, isPhone)
  strip(PHONE_BRACKET, (m) => digitCount(m) >= 7)
  strip(PHONE_GROUPS, (m) => digitCount(m) >= 7)
  strip(STREET)
  strip(PLZ_ORT)
  for (const term of contextTerms(context.texts, context.names)) strip(literal(term))
  return { prompt: normalize(text), removed }
}

function normalize(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,;:.!?])/g, '$1')
    .replace(/([,;:])(?:\s*[,;:.])+/g, '$1')
    .replace(/(?:\s*,)+\s*(?=\.)/g, '')
    .replace(/(^|\s)([,;:.]\s*)+(?=\S)/g, '$1')
    .replace(/^[\s,;:.]+|[\s,;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Drop a previously built brand line and suffix so a rebuild never doubles them. */
function stripBuilt(prompt: string): string {
  let s = prompt.trim()
  if (s.endsWith(IMAGE_PROMPT_SUFFIX)) s = s.slice(0, -IMAGE_PROMPT_SUFFIX.length)
  s = s.split(BRAND_IMAGERY).join(' ')
  return s.replace(/\s+/g, ' ').replace(/^[\s,;:.]+|[\s,;:.]+$/g, '')
}

/** `<motif>. <brand imagery>. <suffix>`, motif cut so the whole stays within 2000 characters. */
export function buildMagnificPrompt(sanitized: { prompt: string; removed?: number }): string {
  let motif = stripBuilt(sanitized.prompt)
  if (!motif) throw new Error(NO_MOTIF)
  const tail = `. ${BRAND_IMAGERY}. ${IMAGE_PROMPT_SUFFIX}`
  const room = MAGNIFIC_PROMPT_MAX - tail.length
  if (motif.length > room) {
    motif = motif.slice(0, room)
    /* never end on half a surrogate pair */
    if (/[\ud800-\udbff]$/.test(motif)) motif = motif.slice(0, -1)
    const cut = motif.lastIndexOf(' ')
    if (cut > room / 2) motif = motif.slice(0, cut)
    motif = motif.replace(/[\s,;:.]+$/g, '')
  }
  return `${motif}${tail}`
}
