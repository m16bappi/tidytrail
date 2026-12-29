import { isKept, matchesQuery } from './match.js';

const BATCH = 50;

/** Runs fn over items, a batch at a time. */
export async function inBatches(items, fn, onBatch) {
  for (let i = 0; i < items.length; i += BATCH) {
    await Promise.all(items.slice(i, i + BATCH).map(fn));
    if ((await onBatch?.(Math.min(i + BATCH, items.length))) === false) return false;
  }
  return true;
}

/**
 * Finds every visit that matches, split into those to clear and those the keep list protects.
 * Newest first. Returns null if isCurrent() turns false, because the user changed the options.
 */
export async function scan(query, bounds, keepList, isCurrent = () => true) {
  const items = await chrome.history.search({ text: '', startTime: bounds.start, endTime: bounds.end, maxResults: 0 });
  if (!isCurrent()) return null;
  const visits = [];
  const matching = items.filter((item) => item.url && matchesQuery(item, query));
  const finished = await inBatches(
    matching,
    async (item) => {
      const kept = isKept(item.url, keepList);
      const seen = new Set();
      for (const v of await chrome.history.getVisits({ url: item.url })) {
        if (v.visitTime < bounds.start || v.visitTime >= bounds.end || seen.has(v.visitTime)) continue;
        seen.add(v.visitTime);
        visits.push({ url: item.url, title: item.title || '', time: v.visitTime, kept });
      }
    },
    () => isCurrent(),
  );
  if (!finished) return null;
  visits.sort((a, b) => b.time - a.time);
  const kept = visits.filter((v) => v.kept).length;
  return { visits, kept, toClear: visits.length - kept };
}

/** Times of protected visits, so a delete that works by time can never hit one. */
async function protectedTimes(start, end, keepList) {
  const times = new Set();
  if (!keepList.length) return times;
  const items = await chrome.history.search({ text: '', startTime: start, endTime: end, maxResults: 0 });
  await inBatches(items.filter((i) => isKept(i.url, keepList)), async (item) => {
    for (const v of await chrome.history.getVisits({ url: item.url })) times.add(v.visitTime);
  });
  return times;
}

const timesOf = async (url) => (await chrome.history.getVisits({ url })).map((v) => v.visitTime);

/**
 * Deletes exactly the given visits and returns how many are really gone.
 * chrome.history.deleteUrl removes every visit to a page, even outside the chosen dates, so it is used
 * only when all of a page's visits were chosen. Otherwise each visit is removed by its own timestamp.
 */
export async function deleteVisits(visits, keepList, onProgress) {
  const byUrl = new Map();
  let earliest = Infinity;
  let latest = 0;
  for (const v of visits) {
    if (isKept(v.url, keepList)) continue; // checked again here, in case the list changed after the preview
    if (!byUrl.has(v.url)) byUrl.set(v.url, new Set());
    byUrl.get(v.url).add(v.time);
    earliest = Math.min(earliest, v.time);
    latest = Math.max(latest, v.time);
  }
  const guard = byUrl.size ? await protectedTimes(earliest, latest + 1, keepList) : new Set();
  let deleted = 0;
  await inBatches(
    [...byUrl],
    async ([url, chosen]) => {
      const before = await timesOf(url);
      const wanted = before.filter((t) => chosen.has(t));
      if (!wanted.length) return;
      if (wanted.length === before.length) {
        await chrome.history.deleteUrl({ url });
      } else {
        for (const t of wanted) {
          if (!guard.has(t)) await chrome.history.deleteRange({ startTime: t, endTime: t + 0.001 });
        }
      }
      const left = new Set(await timesOf(url));
      deleted += wanted.filter((t) => !left.has(t)).length;
    },
    () => onProgress?.(deleted),
  );
  return deleted;
}
