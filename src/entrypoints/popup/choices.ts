// What to clear: reading the choices, describing them, and finding the visits.
import { allowedExtras } from '@/lib/extras'
import { scan } from '@/lib/history'
import { rangeBounds, RANGES } from '@/lib/match'
import { settings } from '@/lib/preferences'
import type { Extras, FormRange, Found, Profile, Query, Schedule } from '@/lib/types'
import { pickRadio, radios } from '@/lib/ui'

/** What to clear, from the form or from a saved profile. */
export interface Choices extends Extras {
  query: Query & { name: string }
  range: FormRange
  from?: string
  to?: string
  history: boolean
}

export type Selection = Choices & { found: Found }

export const formOf = (p: Profile): Choices => ({
  query: {
    ...p,
    name: p.scope === 'all' ? 'All websites' : p.scope === 'keyword' ? `"${p.keyword}"` : p.hosts.join(', '),
  },
  range: p.range,
  history: p.history,
  ...allowedExtras({ query: p, range: p.range, cache: p.cache, siteData: p.siteData }, settings.keepList),
})

export const describeRange = (r: Choices) => {
  if (r.range !== 'dates') return RANGES[r.range].label
  const day = (ymd = '') => new Date(`${ymd}T00:00`).toLocaleDateString()
  return r.from === r.to ? day(r.from) : `${day(r.from)} to ${day(r.to)}`
}

/** "youtube.com, last 7 days" */
export const about = (r: Choices) => `${r.query.name}, ${describeRange(r).replace(/^the /, '')}`

/** The radio buttons of one group, with the values each group can have. */
type Radios = { scope: Query['scope'] | 'site'; range: FormRange; freq: Schedule['freq'] }

export function picked<K extends keyof Radios>(name: K) {
  const input = [...radios(name)].find((radio) => radio.checked)
  if (!input) throw new Error(`Nothing is chosen for ${name}`)
  return input.value as Radios[K]
}

export const pick = <K extends keyof Radios>(name: K, value: Radios[K]) => pickRadio(name, value)

let latest = 0

/** Makes any search that is still running give up. Returns the id for the next one. */
export const startSearch = () => ++latest

/**
 * Finds the visits. When history is not wanted there is nothing to look for.
 * Returns null when a newer search has started.
 */
export async function search(form: Choices, id = startSearch()): Promise<Found | null> {
  if (!form.history) return id === latest ? { visits: [], kept: 0, toClear: 0 } : null
  const bounds = rangeBounds(form.range, Date.now(), form.from, form.to)
  if (!bounds) return null
  const found = await scan(form.query, bounds, settings.keepList, () => id === latest)
  return id === latest ? found : null
}
