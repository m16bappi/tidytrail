// Wording: how counts, extras, queries and profiles are written.
import { RANGES } from '@/lib/match'
import type { Extras, Profile, Query } from '@/types'

export const plural = (n: number, word = 'visit') => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

export const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

/** "cached files", "cookies and site data", "cookies, site data and cached files" */
export function extrasName({ cache, siteData }: Partial<Extras>) {
  if (cache && siteData) return 'cookies, site data and cached files'
  return siteData ? 'cookies and site data' : cache ? 'cached files' : ''
}
export const extrasTitle = (extras: Partial<Extras>) => capital(extrasName(extras) || ' ')

/** For small spaces: "cache", "cookies", "cache and cookies" */
export const shortExtras = ({ cache, siteData }: Partial<Extras>) =>
  [cache && 'cache', siteData && 'cookies'].filter(Boolean).join(' and ')

/** "All websites", "youtube.com, reddit.com", or the word in quotes */
export function queryName(query: Query) {
  if (query.scope === 'all') return 'All websites'
  return query.scope === 'sites' ? query.hosts.join(', ') : `"${query.keyword}"`
}

/** For a line that already holds a count, so both together become "more". */
export const briefExtras = (extras: Extras) => (extras.cache && extras.siteData ? 'more' : shortExtras(extras))

/** For a profile that leaves history alone: "Cache only", "Cookies only", or both on two lines */
export const onlyExtras = (extras: Extras) =>
  extras.cache && extras.siteData ? 'Cache,\ncookies' : `${extras.cache ? 'Cache' : 'Cookies'} only`

/** "3 visits", "3 visits and cache", "3 visits, cookies and cache" */
export function countWithExtras(visits: number, extras: Extras) {
  if (extras.cache && extras.siteData) return `${plural(visits)}, cookies and cache`
  return shortExtras(extras) ? `${plural(visits)} and ${shortExtras(extras)}` : plural(visits)
}

/** The button that starts a clean, for the visits that are still ticked. */
export function deleteLabel(visits: number, extras: Extras) {
  if (extras.cache && extras.siteData) return visits ? 'Delete and clear all' : 'Clear the rest'
  if (!shortExtras(extras)) return `Delete ${plural(visits)}`
  return `${visits ? 'Delete and clear' : 'Clear only'} ${shortExtras(extras)}`
}

/** "youtube.com, reddit.com, last 24 hours + cache" */
export function describeProfile(p: Profile) {
  const what = p.scope === 'all' ? 'Everything' : p.scope === 'sites' ? p.hosts.join(', ') : `Pages with "${p.keyword}"`
  const short = shortExtras(p)
  const extra = !short ? '' : p.history ? ` + ${short}` : `, ${short} only`
  return `${what}, ${RANGES[p.range].label.replace(/^the /, '')}${extra}`
}

/** Why a backup was not saved, from the error Chrome gave. */
export function backupProblem(error: string) {
  if (/USER_CANCELED|canceled by the user/i.test(error)) return 'The backup was cancelled before it was saved.'
  if (error === 'FILE_NO_SPACE') return 'There is no room on the disk for the backup.'
  if (error === 'FILE_ACCESS_DENIED') return "Chrome isn't allowed to save the backup in that folder."
  if (/invalid string length/i.test(error)) return 'This is too much history for one backup, so choose a shorter time.'
  return `Chrome couldn't save the backup. (${error})`
}

/** "18 visits deleted, cached files cleared" */
export function describeResult({ deleted, ...extras }: { deleted: number } & Partial<Extras>) {
  if (!extrasName(extras)) return `${plural(deleted)} deleted`
  return deleted ? `${plural(deleted)} deleted, ${extrasName(extras)} cleared` : `${extrasTitle(extras)} cleared`
}
