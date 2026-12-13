/* Logs which model Requesty actually served for a policy, so a routing policy that falls back to a
   non-EU provider shows up in the server log instead of going unnoticed. Logs once per policy and
   again whenever the served model changes. The prefixes below are the Requesty catalog entries
   known to be global or outside the EU (checked 03.12.2026); everything else is only logged. */

const NON_EU = [/^anthropic\//i, /^openai\//i, /@eu-west-2$/i, /@us-/i]
const lastServed = new Map<string, string>()

export function isKnownNonEuModel(served: string): boolean {
  return NON_EU.some((re) => re.test(served))
}

export function noteServedModel(requested: string, served: unknown): void {
  if (typeof served !== 'string' || !served || lastServed.get(requested) === served) return
  lastServed.set(requested, served)
  if (isKnownNonEuModel(served))
    console.warn(`[requesty] ${requested} served by ${served}: not an EU deployment, fix the routing policy`)
  else console.log(`[requesty] ${requested} served by ${served}`)
}

export const _internal = { reset: () => lastServed.clear() }
