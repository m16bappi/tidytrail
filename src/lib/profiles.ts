import { ExtrasName, extrasName, shortExtras } from '@/lib/extras'
import { RANGES } from '@/lib/match'
import type { Extras, Profile } from '@/lib/types'

export const plural = (n: number, word = 'visit') => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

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
