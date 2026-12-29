// What can be cleared besides history: cached files, and cookies with other site data.
// Chrome clears these by website and from a start time, but not by word or up to an end date.
import { hostMatches, hostOf, isKept, rangeBounds } from './match.js';

/**
 * The part of an address that shares cookies: "mail.example.com" -> "example.com".
 * This is a close guess. When it is wrong it groups too much, which only protects more.
 */
export function cookieDomain(host) {
  if (/^[\d.]+$/.test(host) || host.startsWith('[')) return host;
  const parts = host.split('.');
  const twoPartEnding = parts.at(-1).length === 2 && /^(ac|co|com|edu|gob|gov|net|or|org|ne|go)$/.test(parts.at(-2) ?? '');
  return parts.slice(twoPartEnding ? -3 : -2).join('.');
}

const sharesCookies = (host, keepList) => keepList.some((k) => cookieDomain(k.host) === cookieDomain(host));

/** Why these cannot be cleared for the given choices: { cache, siteData }, with '' when they can. */
export function blockedExtras({ query, range, from, to }, keepList, now = Date.now()) {
  const both = (reason) => ({ cache: reason, siteData: reason });
  if (query.scope === 'keyword') return both('Not available for keywords');
  if (range === 'dates') {
    const bounds = rangeBounds(range, now, from, to);
    if (!bounds || bounds.end < now) return both('Only for dates up to today');
  }
  if (query.scope !== 'sites') return both('');
  if (query.hosts.every((h) => isKept(`https://${h}/`, keepList))) return both('On your keep list');
  return { cache: '', siteData: query.hosts.some((h) => sharesCookies(h, keepList)) ? 'Shared with a kept site' : '' };
}

/** The extras a profile or a set of choices will really clear. */
export function allowedExtras({ cache, siteData, ...form }, keepList) {
  const blocked = blockedExtras(form, keepList);
  return { cache: Boolean(cache && !blocked.cache), siteData: Boolean(siteData && !blocked.siteData) };
}

const usual = (host) => [`https://${host}`, `http://${host}`, `https://www.${host}`, `http://www.${host}`];

/**
 * Which websites to give chrome.browsingData, or null when there is nothing to clear.
 * Chrome needs exact addresses, so subdomains are the ones found in the given history addresses.
 */
export function removalOptions(query, keepList, since, urls) {
  const visited = new Set(urls.filter((url) => hostOf(url)).map((url) => new URL(url).origin));
  if (query.scope === 'all') {
    const kept = [...keepList.flatMap((k) => usual(k.host)), ...[...visited].filter((o) => isKept(o, keepList))];
    return kept.length ? { since, excludeOrigins: [...new Set(kept)] } : { since };
  }
  if (query.scope !== 'sites') return null;
  const wanted = [...query.hosts.flatMap(usual), ...[...visited].filter((o) => query.hosts.some((h) => hostMatches(hostOf(o), h)))];
  const origins = [...new Set(wanted)].filter((o) => !isKept(o, keepList));
  // Never call Chrome without a list here: no list means every website.
  return origins.length ? { since, origins } : null;
}

const SITE_DATA = { cookies: true, localStorage: true, indexedDB: true, cacheStorage: true, serviceWorkers: true, fileSystems: true };

/** Returns what was really cleared: { cache, siteData }. */
export async function clearExtras({ query, since, cache, siteData, keepList, urls = [] }) {
  const items = await chrome.history.search({ text: '', startTime: 0, maxResults: 0 });
  const options = removalOptions(query, keepList, since, [...urls, ...items.map((i) => i.url)]);
  // Checked again here, in case the keep list changed after the preview.
  const cookies = siteData && !blockedExtras({ query, range: 'ever' }, keepList).siteData;
  if (!options || (!cache && !cookies)) return { cache: false, siteData: false };
  await chrome.browsingData.remove(options, { cache: Boolean(cache), ...(cookies ? SITE_DATA : {}) });
  return { cache: Boolean(cache), siteData: Boolean(cookies) };
}

/* ---------- Wording ---------- */

const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** "cached files", "cookies and site data", "cookies, site data and cached files" */
export function extrasName({ cache, siteData }) {
  if (cache && siteData) return 'cookies, site data and cached files';
  return siteData ? 'cookies and site data' : cache ? 'cached files' : '';
}
export const ExtrasName = (extras) => capital(extrasName(extras) || ' ');

/** For small spaces: "cache", "cookies", "cache and cookies" */
export const shortExtras = ({ cache, siteData }) => [cache && 'cache', siteData && 'cookies'].filter(Boolean).join(' and ');
