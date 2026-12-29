// What can be cleared besides history: cached files, and cookies with other site data.
// Chrome clears these by website and from a start time, but not by word or up to an end date.
import { hostMatches, hostOf, isKept, rangeBounds } from '@/lib/match'
import type { Extras, ExtrasRequest, FormRange, KeptSite, Query } from '@/lib/types'

interface Choices {
  query: Query
  range: FormRange
  from?: string
  to?: string
}

/** Why each one cannot be cleared, or '' when it can. */
export type Blocked = Record<keyof Extras, string>

/**
 * The part of an address that shares cookies: "mail.example.com" -> "example.com".
 * This is a close guess. When it is wrong it groups too much, which only protects more.
 */
export function cookieDomain(host: string) {
  if (/^[\d.]+$/.test(host) || host.startsWith('[')) return host
  const parts = host.split('.')
  const twoPartEnding =
    parts.at(-1)?.length === 2 && /^(ac|co|com|edu|gob|gov|net|or|org|ne|go)$/.test(parts.at(-2) ?? '')
  return parts.slice(twoPartEnding ? -3 : -2).join('.')
}

const sharesCookies = (host: string, keepList: KeptSite[]) =>
  keepList.some((k) => cookieDomain(k.host) === cookieDomain(host))

export function blockedExtras({ query, range, from, to }: Choices, keepList: KeptSite[], now = Date.now()): Blocked {
  const both = (reason: string) => ({ cache: reason, siteData: reason })
  if (query.scope === 'keyword') return both('Not available for keywords')
  if (range === 'dates') {
    const bounds = rangeBounds(range, now, from, to)
    if (!bounds || bounds.end < now) return both('Only for dates up to today')
  }
  if (query.scope !== 'sites') return both('')
  if (query.hosts.every((h) => isKept(`https://${h}/`, keepList))) return both('On your keep list')
  return { cache: '', siteData: query.hosts.some((h) => sharesCookies(h, keepList)) ? 'Shared with a kept site' : '' }
}

/** The extras a profile or a set of choices will really clear. */
export function allowedExtras({ cache, siteData, ...form }: Choices & Extras, keepList: KeptSite[]): Extras {
  const blocked = blockedExtras(form, keepList)
  return { cache: Boolean(cache && !blocked.cache), siteData: Boolean(siteData && !blocked.siteData) }
}

const usual = (host: string) => [`https://${host}`, `http://${host}`, `https://www.${host}`, `http://www.${host}`]

/**
 * Which websites to give chrome.browsingData, or null when there is nothing to clear.
 * Chrome needs exact addresses, so subdomains are the ones found in the given history addresses.
 */
export function removalOptions(
  query: Query,
  keepList: KeptSite[],
  since: number,
  urls: string[],
): chrome.browsingData.RemovalOptions | null {
  const visited = new Set(urls.filter((url) => hostOf(url)).map((url) => new URL(url).origin))
  if (query.scope === 'all') {
    const kept = [...keepList.flatMap((k) => usual(k.host)), ...[...visited].filter((o) => isKept(o, keepList))]
    return kept.length ? { since, excludeOrigins: [...new Set(kept)] } : { since }
  }
  if (query.scope !== 'sites') return null
  const wanted = [
    ...query.hosts.flatMap(usual),
    ...[...visited].filter((o) => query.hosts.some((h) => hostMatches(hostOf(o), h))),
  ]
  const [first, ...others] = [...new Set(wanted)].filter((o) => !isKept(o, keepList))
  // Never call Chrome without a list here: no list means every website.
  return first ? { since, origins: [first, ...others] } : null
}

const SITE_DATA = {
  cookies: true,
  localStorage: true,
  indexedDB: true,
  cacheStorage: true,
  serviceWorkers: true,
  fileSystems: true,
}

/** Returns what was really cleared. */
export async function clearExtras({
  query,
  since,
  cache,
  siteData,
  keepList,
  urls,
}: ExtrasRequest & { keepList: KeptSite[]; urls: string[] }): Promise<Extras> {
  const items = await chrome.history.search({ text: '', startTime: 0, maxResults: 0 })
  const options = removalOptions(query, keepList, since, [...urls, ...items.flatMap((i) => i.url ?? [])])
  // Checked again here, in case the keep list changed after the preview.
  const cookies = siteData && !blockedExtras({ query, range: 'ever' }, keepList).siteData
  if (!options || (!cache && !cookies)) return { cache: false, siteData: false }
  await chrome.browsingData.remove(options, { cache, ...(cookies ? SITE_DATA : {}) })
  return { cache, siteData: cookies }
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

/** "cached files", "cookies and site data", "cookies, site data and cached files" */
export function extrasName({ cache, siteData }: Partial<Extras>) {
  if (cache && siteData) return 'cookies, site data and cached files'
  return siteData ? 'cookies and site data' : cache ? 'cached files' : ''
}
export const ExtrasName = (extras: Partial<Extras>) => capital(extrasName(extras) || ' ')

/** For small spaces: "cache", "cookies", "cache and cookies" */
export const shortExtras = ({ cache, siteData }: Partial<Extras>) =>
  [cache && 'cache', siteData && 'cookies'].filter(Boolean).join(' and ')
