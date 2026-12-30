// What a clean will delete. The popup and the scheduler both use this, so a preview and a scheduled run agree.
import { scan } from '@/lib/history'
import { allowedExtras } from '@/lib/extras'
import type { Bounds, ExtrasRequest, Found, FoundVisit, KeptSite, Profile, Query, Target, Visit } from '@/types'

function queryOf(p: Profile): Query {
  if (p.scope === 'sites') return { scope: p.scope, hosts: p.hosts }
  if (p.scope === 'keyword') return { scope: p.scope, keyword: p.keyword }
  return { scope: p.scope }
}

/** What a saved profile clears, without the extras that are blocked now. */
export function targetOf(p: Profile, keepList: KeptSite[]): Target {
  const { range, history, cache, siteData } = p
  const query = queryOf(p)
  return { query, range, history, ...allowedExtras({ query, range, cache, siteData }, keepList) }
}

/** When history is not wanted there is nothing to look for. Returns null if isCurrent() turns false. */
export async function findVisits(
  { query, history }: Target,
  bounds: Bounds,
  keepList: KeptSite[],
  isCurrent?: () => boolean,
): Promise<Found | null> {
  return history ? scan(query, bounds, keepList, isCurrent) : { visits: [], kept: 0, toClear: 0 }
}

/** Leaves out protected visits, so they are not in the backup either. */
export function planClean({ query, cache, siteData }: Target, found: FoundVisit[], since: number) {
  const visits: Visit[] = found.filter((v) => !v.kept).map(({ url, title, time }) => ({ url, title, time }))
  const extras: ExtrasRequest | null = cache || siteData ? { query, since, cache, siteData } : null
  return { visits, extras }
}
