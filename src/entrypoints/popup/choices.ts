import { allowedExtras } from '@/lib/extras'
import { RANGES } from '@/lib/match'
import type { Extras, FormRange, Found, Profile, Query } from '@/lib/types'
import { settings } from '@/entrypoints/popup/settings'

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
