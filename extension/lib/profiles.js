import { RANGES } from './match.js';

export const plural = (n, word = 'visit') => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

/** "youtube.com, reddit.com, last 24 hours" */
export function describeProfile(p) {
  const what = { all: 'Everything', sites: (p.hosts ?? []).join(', '), keyword: `Pages with "${p.keyword}"` }[p.scope];
  return `${what}, ${RANGES[p.range].label.replace(/^the /, '')}`;
}
