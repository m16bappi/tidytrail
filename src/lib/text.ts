// Wording and formats used in more than one place.
import { RANGES } from '@/lib/match'
import type { Extras, Profile, Query } from '@/types'

export const plural = (n: number, word = 'visit') => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

export const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

/** The local date as "2026-01-05", the format date inputs use. */
export function isoDay(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** "cached files", "cookies and site data", "cookies, site data and cached files" */
export function extrasName({ cache, siteData }: Partial<Extras>) {
  if (cache && siteData) return 'cookies, site data and cached files'
  return siteData ? 'cookies and site data' : cache ? 'cached files' : ''
}
export const ExtrasName = (extras: Partial<Extras>) => capital(extrasName(extras) || ' ')

/** For small spaces: "cache", "cookies", "cache and cookies" */
export const shortExtras = ({ cache, siteData }: Partial<Extras>) =>
  [cache && 'cache', siteData && 'cookies'].filter(Boolean).join(' and ')

/** "All websites", "youtube.com, reddit.com", or the word in quotes */
export function queryName(query: Query) {
  if (query.scope === 'all') return 'All websites'
  return query.scope === 'sites' ? query.hosts.join(', ') : `"${query.keyword}"`
}

/** "youtube.com, reddit.com, last 24 hours + cache" */
export function describeProfile(p: Profile) {
  const what = p.scope === 'all' ? 'Everything' : p.scope === 'sites' ? p.hosts.join(', ') : `Pages with "${p.keyword}"`
  const short = shortExtras(p)
  const extra = !short ? '' : p.history ? ` + ${short}` : `, ${short} only`
  return `${what}, ${RANGES[p.range].label.replace(/^the /, '')}${extra}`
}

/** "18 visits deleted, cached files cleared" */
export function describeResult({ deleted, ...extras }: { deleted: number } & Partial<Extras>) {
  if (!extrasName(extras)) return `${plural(deleted)} deleted`
  return deleted ? `${plural(deleted)} deleted, ${extrasName(extras)} cleared` : `${ExtrasName(extras)} cleared`
}
