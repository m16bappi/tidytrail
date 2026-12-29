import { isKept, matchesQuery } from '@/lib/match'
import type { Bounds, Found, FoundVisit, KeptSite, Query, Visit } from '@/lib/types'

const BATCH = 50

/** Runs fn over items, a batch at a time. */
export async function inBatches<T>(items: T[], fn: (item: T) => unknown, onBatch?: (done: number) => unknown) {
  for (let i = 0; i < items.length; i += BATCH) {
    await Promise.all(items.slice(i, i + BATCH).map((item) => fn(item)))
    if ((await onBatch?.(Math.min(i + BATCH, items.length))) === false) return false
  }
  return true
}

/** The pages in history that have an address, which Chrome's types say may be missing. */
async function findPages({ start, end }: Bounds) {
  const items = await chrome.history.search({ text: '', startTime: start, endTime: end, maxResults: 0 })
  return items.flatMap(({ url, title }) => (url ? [{ url, title }] : []))
}

const timesOf = async (url: string) => (await chrome.history.getVisits({ url })).flatMap((v) => v.visitTime ?? [])

/**
 * Finds every visit that matches, split into those to clear and those the keep list protects.
 * Newest first. Returns null if isCurrent() turns false, because the user changed the options.
 */
export async function scan(
  query: Query,
  bounds: Bounds,
  keepList: KeptSite[],
  isCurrent = () => true,
): Promise<Found | null> {
  const pages = await findPages(bounds)
  if (!isCurrent()) return null
  const visits: FoundVisit[] = []
  const finished = await inBatches(
    pages.filter((page) => matchesQuery(page, query)),
    async ({ url, title }) => {
      const kept = isKept(url, keepList)
      for (const time of new Set(await timesOf(url))) {
        if (time < bounds.start || time >= bounds.end) continue
        visits.push({ url, title: title || '', time, kept })
      }
    },
    () => isCurrent(),
  )
  if (!finished) return null
  visits.sort((a, b) => b.time - a.time)
  const kept = visits.filter((v) => v.kept).length
  return { visits, kept, toClear: visits.length - kept }
}

/** Times of protected visits, so a delete that works by time can never hit one. */
async function protectedTimes(bounds: Bounds, keepList: KeptSite[]) {
  const times = new Set<number>()
  if (!keepList.length) return times
  const pages = await findPages(bounds)
  await inBatches(
    pages.filter((page) => isKept(page.url, keepList)),
    async ({ url }) => {
      for (const time of await timesOf(url)) times.add(time)
    },
  )
  return times
}

/**
 * Deletes exactly the given visits and returns how many are really gone.
 * chrome.history.deleteUrl removes every visit to a page, even outside the chosen dates, so it is used
 * only when all of a page's visits were chosen. Otherwise each visit is removed by its own timestamp.
 */
export async function deleteVisits(visits: Visit[], keepList: KeptSite[], onProgress?: (deleted: number) => unknown) {
  const byUrl = new Map<string, Set<number>>()
  let earliest = Infinity
  let latest = 0
  for (const v of visits) {
    if (isKept(v.url, keepList)) continue // checked again here, in case the list changed after the preview
    byUrl.set(v.url, (byUrl.get(v.url) ?? new Set()).add(v.time))
    earliest = Math.min(earliest, v.time)
    latest = Math.max(latest, v.time)
  }
  const guard = byUrl.size ? await protectedTimes({ start: earliest, end: latest + 1 }, keepList) : new Set<number>()
  let deleted = 0
  await inBatches(
    [...byUrl],
    async ([url, chosen]) => {
      const before = await timesOf(url)
      const wanted = before.filter((t) => chosen.has(t))
      if (!wanted.length) return
      if (wanted.length === before.length) {
        await chrome.history.deleteUrl({ url })
      } else {
        for (const t of wanted) {
          if (!guard.has(t)) await chrome.history.deleteRange({ startTime: t, endTime: t + 0.001 })
        }
      }
      const left = new Set(await timesOf(url))
      deleted += wanted.filter((t) => !left.has(t)).length
    },
    () => onProgress?.(deleted),
  )
  return deleted
}
