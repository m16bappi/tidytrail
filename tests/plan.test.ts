import { test } from 'bun:test'
import { fakeChrome } from './chrome'
import type { Profile } from '@/types'
import assert from 'node:assert/strict'
import { findVisits, planClean, targetOf } from '@/lib/plan'

const profile: Profile = {
  id: 'p1',
  name: 'Mine',
  scope: 'sites',
  hosts: ['a.com'],
  range: '24h',
  history: true,
  cache: true,
  siteData: true,
  schedule: null,
}
const bounds = { start: 0, end: 10 }

test('a profile that leaves history alone never plans a visit', async () => {
  fakeChrome([{ url: 'https://a.com/', time: 1 }])
  const target = targetOf({ ...profile, history: false }, [])
  const found = await findVisits(target, bounds, [])
  assert.deepEqual(planClean(target, found?.visits ?? [], 0), {
    visits: [],
    extras: { query: { scope: 'sites', hosts: ['a.com'] }, since: 0, cache: true, siteData: true },
  })
})

test('a saved profile drops the extras that its keep list now blocks', () => {
  const near = targetOf(profile, [{ host: 'mail.a.com', subdomains: true }])
  assert.deepEqual([near.cache, near.siteData], [true, false])
  const same = targetOf(profile, [{ host: 'a.com', subdomains: true }])
  assert.equal(planClean(same, [], 0).extras, null)
})
