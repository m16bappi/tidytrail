// What to clear: reading the choices, describing them, and finding the visits.
import { queryName } from '@/lib/text'
import { settings } from '@/lib/preferences'
import { pickRadio, radios } from '@/lib/ui'
import { findVisits, targetOf } from '@/lib/plan'
import { rangeBounds, RANGES } from '@/lib/match'
import type { FormRange, Found, Profile, Query, Schedule, Target } from '@/types'

export type Selection = Target & { found: Found }

export const formOf = (p: Profile) => targetOf(p, settings.keepList)

export const describeRange = (r: Target) => {
  if (r.range !== 'dates') return RANGES[r.range].label
  const day = (ymd = '') => new Date(`${ymd}T00:00`).toLocaleDateString()
  return r.from === r.to ? day(r.from) : `${day(r.from)} to ${day(r.to)}`
}

/** "youtube.com, last 7 days" */
export const about = (r: Target) => `${queryName(r.query)}, ${describeRange(r).replace(/^the /, '')}`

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
export async function search(form: Target, id = startSearch()): Promise<Found | null> {
  const bounds = rangeBounds(form.range, Date.now(), form.from, form.to)
  if (!bounds) return null
  const found = await findVisits(form, bounds, settings.keepList, () => id === latest)
  return id === latest ? found : null
}
