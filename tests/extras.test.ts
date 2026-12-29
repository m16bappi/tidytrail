import assert from 'node:assert/strict'
import { test } from 'bun:test'
import { blockedExtras, cookieDomain, extrasName, removalOptions } from '@/lib/extras'
import { describeProfile, describeResult } from '@/lib/profiles'
import type { Profile, Query } from '@/lib/types'

const urls = [
  'https://m.example.com/a',
  'https://notexample.com/',
  'http://example.com:8080/x',
  'https://music.kept.com/',
  'chrome://settings',
]
const keep = [{ host: 'kept.com', subdomains: true }]

test('one website clears its own addresses and never a similar name', () => {
  const options = removalOptions({ scope: 'sites', hosts: ['example.com'] }, [], 5, urls)
  assert.equal(options?.since, 5)
  assert.equal(options?.excludeOrigins, undefined)
  const origins: string[] = options?.origins ?? []
  for (const o of [
    'https://example.com',
    'https://www.example.com',
    'https://m.example.com',
    'http://example.com:8080',
  ])
    assert.ok(origins.includes(o), o)
  assert.ok(!origins.some((o) => o.includes('notexample') || o.includes('kept')))
})

test('everything protects the keep list, including subdomains found in history', () => {
  const options = removalOptions({ scope: 'all' }, keep, 0, urls)
  assert.equal(options?.origins, undefined)
  assert.ok(
    options?.excludeOrigins?.includes('https://kept.com') && options.excludeOrigins.includes('https://music.kept.com'),
  )
  assert.deepEqual(removalOptions({ scope: 'all' }, [], 0, urls), { since: 0 })
})

test('it returns nothing rather than a request that would clear every website', () => {
  assert.equal(removalOptions({ scope: 'sites', hosts: ['kept.com'] }, keep, 0, urls), null)
  assert.equal(removalOptions({ scope: 'sites', hosts: [] }, [], 0, urls), null)
  assert.equal(removalOptions({ scope: 'keyword', keyword: 'a' }, [], 0, urls), null)
  assert.equal(removalOptions({} as Query, [], 0, urls), null)
})

const now = new Date(2026, 11, 29, 12).getTime()
const site = (...hosts: string[]) => ({ query: { scope: 'sites' as const, hosts }, range: '7d' as const })

test('extras are blocked where Chrome cannot clear them', () => {
  assert.deepEqual(blockedExtras(site('example.com'), [], now), { cache: '', siteData: '' })
  assert.match(blockedExtras({ query: { scope: 'keyword', keyword: 'a' }, range: '7d' }, [], now).cache, /keywords/)
  const dates = { ...site('example.com'), range: 'dates' as const, from: '2026-12-01' }
  assert.match(blockedExtras({ ...dates, to: '2026-12-10' }, [], now).siteData, /up to today/)
  assert.equal(blockedExtras({ ...dates, to: '2026-12-29' }, [], now).cache, '')
  assert.match(blockedExtras(site('a.kept.com'), keep, now).cache, /keep list/)
})

test('cookies are blocked when a kept site would be signed out too', () => {
  const mail = [{ host: 'mail.shop.com', subdomains: true }]
  for (const host of ['shop.com', 'www.shop.com']) {
    assert.match(blockedExtras(site(host), mail, now).siteData, /kept/)
    assert.equal(blockedExtras(site(host), mail, now).cache, '')
  }
  assert.match(blockedExtras(site('other.com', 'shop.com'), mail, now).siteData, /kept/)
  assert.equal(blockedExtras(site('myshop.com'), mail, now).siteData, '')
  assert.equal(blockedExtras({ query: { scope: 'all' }, range: '7d' }, mail, now).siteData, '')
})

test('cookieDomain groups sites that share cookies', () => {
  for (const [host, domain] of [
    ['a.b.example.com', 'example.com'],
    ['shop.example.co.uk', 'example.co.uk'],
    ['example.co.uk', 'example.co.uk'],
    ['127.0.0.1', '127.0.0.1'],
    ['localhost', 'localhost'],
  ])
    assert.equal(cookieDomain(host), domain)
  assert.notEqual(cookieDomain('a.co.uk'), cookieDomain('b.co.uk'))
})

test('wording', () => {
  const p: Profile = {
    id: '1',
    name: 'A',
    scope: 'sites',
    hosts: ['a.com'],
    range: '24h',
    history: true,
    cache: true,
    siteData: false,
    schedule: null,
  }
  assert.equal(describeProfile(p), 'a.com, last 24 hours + cache')
  assert.equal(
    describeProfile({ ...p, history: false, siteData: true }),
    'a.com, last 24 hours, cache and cookies only',
  )
  assert.equal(describeResult({ deleted: 1, cache: true }), '1 visit deleted, cached files cleared')
  assert.equal(describeResult({ deleted: 0, siteData: true }), 'Cookies and site data cleared')
  assert.equal(describeResult({ deleted: 2 }), '2 visits deleted')
  assert.equal(extrasName({}), '')
})
