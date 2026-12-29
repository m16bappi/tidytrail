import { ExtrasName, extrasName, shortExtras } from './extras.js';
import { RANGES } from './match.js';

export const plural = (n, word = 'visit') => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

/** "youtube.com, reddit.com, last 24 hours + cache" */
export function describeProfile(p) {
  const what = { all: 'Everything', sites: (p.hosts ?? []).join(', '), keyword: `Pages with "${p.keyword}"` }[p.scope];
  const short = shortExtras(p);
  const extra = !short ? '' : p.history ? ` + ${short}` : `, ${short} only`;
  return `${what}, ${RANGES[p.range].label.replace(/^the /, '')}${extra}`;
}

/** "18 visits deleted, cached files cleared" */
export function describeResult({ deleted, ...extras }) {
  if (!extrasName(extras)) return `${plural(deleted)} deleted`;
  return deleted ? `${plural(deleted)} deleted, ${extrasName(extras)} cleared` : `${ExtrasName(extras)} cleared`;
}
