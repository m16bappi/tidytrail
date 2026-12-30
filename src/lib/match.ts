// Pure rules for deciding which visits match. No Chrome APIs here, so it can be unit tested.
import type { Bounds, FormRange, KeptSite, Query, RangeId } from '@/types'

const stripWww = (host: string) => host.replace(/^www\./, '')

/** "https://www.YouTube.com/watch" -> "youtube.com". Returns null if it is not a website address. */
export function parseHost(input: string) {
  const text = input.trim()
  if (!text || /\s/.test(text)) return null
  const scheme = text.match(/^([a-z][a-z\d+.-]*):\/\//i)
  if (scheme && !/^https?$/i.test(scheme[1])) return null
  let host: string
  try {
    host = new URL(scheme ? text : `http://${text}`).hostname
  } catch {
    return null
  }
  host = stripWww(host.replace(/^\*\./, '').replace(/\.$/, ''))
  // Refuse a bare word such as "com", which would match far more than intended.
  if (!host.includes('.') && host !== 'localhost' && !host.startsWith('[')) return null
  return host
}

/** "youtube.com, reddit.com" -> { hosts: [...], invalid: [...] } */
export function parseHosts(input: string) {
  const hosts: string[] = []
  const invalid: string[] = []
  for (const part of input.split(/[\s,]+/).filter(Boolean)) {
    const host = parseHost(part)
    if (!host) invalid.push(part)
    else if (!hosts.includes(host)) hosts.push(host)
  }
  return { hosts, invalid }
}

/** Turns typed text into a query. When it cannot, invalid is the first bad address, or '' if nothing was typed. */
export function readQuery(
  scope: Query['scope'],
  text: string,
): { query: Query; invalid?: undefined } | { query: null; invalid: string } {
  if (scope === 'all') return { query: { scope } }
  if (scope === 'keyword') {
    const keyword = text.trim()
    return keyword ? { query: { scope, keyword } } : { query: null, invalid: '' }
  }
  const { hosts, invalid } = parseHosts(text)
  if (invalid.length || !hosts.length) return { query: null, invalid: invalid[0] ?? '' }
  return { query: { scope, hosts } }
}

/** Host of a web page in history, without "www.". Null for chrome://, file:// and so on. */
export function hostOf(url: string) {
  try {
    const u = new URL(url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return stripWww(u.hostname.replace(/\.$/, ''))
  } catch {
    return null
  }
}

/** The leading dot matters: "example.com" must not match "notexample.com". */
export function hostMatches(host: string | null, site: string, includeSubdomains = true) {
  if (!host || !site) return false
  return host === site || (includeSubdomains && host.endsWith(`.${site}`))
}

export function isKept(url: string, keepList: KeptSite[]) {
  const host = hostOf(url)
  return host !== null && keepList.some((k) => hostMatches(host, k.host, k.subdomains))
}

function decoded(url: string) {
  try {
    return decodeURIComponent(url.replace(/\+/g, ' '))
  } catch {
    return url
  }
}

/** An incomplete query matches nothing. */
export function matchesQuery(item: { url: string; title?: string }, query: Query) {
  if (query.scope === 'all') return true
  if (query.scope === 'sites') {
    const host = hostOf(item.url)
    return (query.hosts ?? []).some((h) => hostMatches(host, h))
  }
  if (query.scope === 'keyword') {
    const word = (query.keyword ?? '').trim().toLocaleLowerCase()
    if (!word) return false
    return [item.title ?? '', item.url, decoded(item.url)].some((t) => t.toLocaleLowerCase().includes(word))
  }
  return false
}

const HOUR = 3600e3
export const RANGES: Record<RangeId, { ms: number; label: string }> = {
  '15m': { ms: HOUR / 4, label: 'the last 15 minutes' },
  '1h': { ms: HOUR, label: 'the last hour' },
  '24h': { ms: 24 * HOUR, label: 'the last 24 hours' },
  '7d': { ms: 7 * 24 * HOUR, label: 'the last 7 days' },
  '1mo': { ms: 28 * 24 * HOUR, label: 'the past month' }, // the shortest month; rangeBounds uses the calendar
  ever: { ms: Infinity, label: 'all time' },
}

/** The same day and time one month earlier, or that month's last day if it is shorter. */
function monthBefore(now: number) {
  const d = new Date(now)
  const day = d.getDate()
  d.setMonth(d.getMonth() - 1)
  if (d.getDate() !== day) d.setDate(0)
  return d.getTime()
}

const localDay = (ymd = '') => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null
}

/** Returns null when the dates are not usable. */
export function rangeBounds(range: RangeId, now: number): Bounds
export function rangeBounds(range: FormRange, now: number, from?: string, to?: string): Bounds | null
export function rangeBounds(range: FormRange, now: number, from?: string, to?: string): Bounds | null {
  if (range === 'dates') {
    const a = localDay(from)
    const b = localDay(to)
    if (!a || !b || a > b) return null
    b.setDate(b.getDate() + 1) // the whole last day; setDate copes with clock changes
    return { start: a.getTime(), end: Math.min(b.getTime(), now) }
  }
  const r = RANGES[range]
  if (!r) return null
  const start = range === '1mo' ? monthBefore(now) : now - r.ms
  return { start: Math.max(0, start), end: now }
}
