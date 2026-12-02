import { appendFileSync } from 'node:fs'

const { URL, Request } = globalThis

// Test-process boundary only: do not turn this into a production-wide host policy.
const REQUESTY = 'https://router.eu.requesty.ai/v1/chat/completions'
const MAGNIFIC = 'https://api.magnific.com/v1/ai/magnific-one'
const TASK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Exactly: Requesty chat completions, Magnific One create (POST) and poll (GET, task UUID).
// The whole href is compared, so no query, fragment, userinfo, port or other scheme can match.
function targetAllowed(url, method, redirect) {
  if (!url || redirect !== 'error') return false
  if (url.href === REQUESTY) return true
  if (url.href === MAGNIFIC) return method === 'POST'
  if (url.href.startsWith(MAGNIFIC + '/')) return method === 'GET' && TASK_ID.test(url.href.slice(MAGNIFIC.length + 1))
  return false
}

export function installAiEgress(fetch, journalPath) {
  return async (input, init) => {
    let url
    try {
      url = new URL(input instanceof Request ? input.url : input)
    } catch {
      // Invalid input must still leave evidence without echoing its contents.
    }
    const redirect = init?.redirect ?? (input instanceof Request ? input.redirect : 'follow')
    const method = String(init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    const allowed = targetAllowed(url, method, redirect)
    appendFileSync(
      journalPath,
      JSON.stringify({
        origin: url?.origin ?? '[invalid]',
        pathname: allowed ? url.pathname : '[blocked]',
        allowed,
      }) + '\n',
    )
    if (!allowed) throw new Error('AI egress rejected; see test journal')
    return fetch(input, init)
  }
}
