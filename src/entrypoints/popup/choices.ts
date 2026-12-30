// What to clear: reading the choices, describing them, and finding the visits.
import { settings } from '@/lib/preferences'
import { pickRadio, radios } from '@/lib/ui'
import { findVisits, targetOf } from '@/lib/plan'
import { rangeBounds, RANGES } from '@/lib/match'
import type { FormRange, Found, Profile, Query, Schedule, Target } from '@/types'

/** The name is what the pages call the query. */
export interface Choices extends Target {
  query: Query & { name: string }
}

export type Selection = Choices & { found: Found }

export function formOf(p: Profile): Choices {
  const target = targetOf(p, settings.keepList)
  const name = p.scope === 'all' ? 'All websites' : p.scope === 'keyword' ? `"${p.keyword}"` : p.hosts.join(', ')
  return { ...target, query: { ...target.query, name } }
}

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

/** Finds the visits. Returns null when a newer search has started. */
export async function search(form: Choices, id = startSearch()): Promise<Found | null> {
  const bounds = rangeBounds(form.range, Date.now(), form.from, form.to)
  if (!bounds) return null
  const found = await findVisits(form, bounds, settings.keepList, () => id === latest)
  return id === latest ? found : null
}
