import { test } from 'bun:test'
import assert from 'node:assert/strict'
import type { Query, RangeId } from '@/types'
import { backupName, toBackup } from '@/lib/backup'
import { hostMatches, hostOf, isKept, matchesQuery, parseHost, parseHosts, rangeBounds, readQuery } from '@/lib/match'

test('parseHost cleans up what people type', () => {
  for (const [input, host] of [
    ['youtube.com', 'youtube.com'],
    ['  https://www.YouTube.com/watch?v=1 ', 'youtube.com'],
    ['*.example.com', 'example.com'],
    ['example.com:8080/a', 'example.com'],
    ['localhost:3000', 'localhost'],
    ['münchen.de', 'xn--mnchen-3ya.de'],
  ])
    assert.equal(parseHost(input), host, input)
})

test('parseHost refuses anything that is not a full address', () => {
  for (const input of ['', ' ', 'com', 'two words', 'file:///etc/hosts', 'chrome://history'])
    assert.equal(parseHost(input), null, input)
})

test('parseHosts splits, removes repeats and reports mistakes', () => {
  assert.deepEqual(parseHosts('a.com, www.a.com b.com oops'), { hosts: ['a.com', 'b.com'], invalid: ['oops'] })
})

test('a site never matches a different site with a similar name', () => {
  assert.equal(hostMatches('example.com', 'example.com'), true)
  assert.equal(hostMatches('mail.example.com', 'example.com'), true)
  assert.equal(hostMatches('mail.example.com', 'example.com', false), false)
  assert.equal(hostMatches('notexample.com', 'example.com'), false)
  assert.equal(hostMatches('example.com.evil.net', 'example.com'), false)
  assert.equal(hostMatches('example.com', 'mail.example.com'), false)
})

test('the keep list treats www as the same site', () => {
  const keep = [{ host: 'example.com', subdomains: false }]
  assert.equal(isKept('https://www.example.com/a', keep), true)
  assert.equal(isKept('https://shop.example.com/a', keep), false)
  assert.equal(hostOf('chrome-extension://abc/x.html'), null)
})

test('queries match what they say, and an unfinished query matches nothing', () => {
  const item = { url: 'https://a.com/s?q=bike+repair', title: 'Search' }
  assert.equal(matchesQuery(item, { scope: 'keyword', keyword: 'BIKE REPAIR' }), true)
  assert.equal(matchesQuery(item, { scope: 'keyword', keyword: 'search' }), true)
  assert.equal(matchesQuery(item, { scope: 'keyword', keyword: ' ' }), false)
  assert.equal(matchesQuery(item, { scope: 'sites', hosts: [] }), false)
  assert.equal(matchesQuery(item, {} as Query), false)
  assert.equal(matchesQuery({ url: 'https://a.com/%E0%A4%A' }, { scope: 'keyword', keyword: 'x' }), false)
})

test('date ranges cover whole local days', () => {
  const now = new Date(2026, 11, 29, 12).getTime()
  assert.deepEqual(rangeBounds('dates', now, '2026-12-01', '2026-12-02'), {
    start: new Date(2026, 11, 1).getTime(),
    end: new Date(2026, 11, 3).getTime(),
  })
  assert.equal(rangeBounds('dates', now, '2026-12-29', '2026-12-29')?.end, now)
  assert.equal(rangeBounds('dates', now, '2026-12-03', '2026-12-02'), null)
  assert.equal(rangeBounds('dates', now, '', '2026-12-02'), null)
  assert.deepEqual(rangeBounds('ever', now), { start: 0, end: now })
  assert.equal(rangeBounds('nonsense' as RangeId, now), null)
})

test('15 minutes and one month reach back the right amount', () => {
  const at = (year: number, month: number, day: number, hour: number, minute = 0) =>
    new Date(year, month, day, hour, minute).getTime()
  const now = at(2026, 11, 29, 12)
  assert.equal(rangeBounds('15m', now).start, at(2026, 11, 29, 11, 45))
  assert.equal(rangeBounds('1mo', now).start, at(2026, 10, 29, 12))
  assert.equal(rangeBounds('1mo', at(2026, 0, 15, 12)).start, at(2025, 11, 15, 12)) // across a new year
  assert.equal(rangeBounds('1mo', at(2026, 2, 31, 12)).start, at(2026, 1, 28, 12)) // February has no 31st
})

test('CSV backups are quoted and cannot run spreadsheet formulas', () => {
  const visits = [{ url: 'https://a.com/', title: '=HYPERLINK("x"), hi', time: 0 }]
  assert.equal(
    toBackup(visits, 'csv').text,
    '\ufeffvisited_at,title,url\r\n"1970-01-01T00:00:00.000Z","\'=HYPERLINK(""x""), hi","https://a.com/"\r\n',
  )
  assert.equal(JSON.parse(toBackup(visits, 'json').text).visits[0].title, visits[0].title)
  assert.equal(backupName(new Date(2026, 0, 5), 'csv'), 'tidytrail-2026-01-05.csv')
})

test('typed text becomes a query, or names what is wrong with it', () => {
  assert.deepEqual(readQuery('all', 'ignored'), { query: { scope: 'all' } })
  assert.deepEqual(readQuery('sites', 'www.a.com, b.com'), { query: { scope: 'sites', hosts: ['a.com', 'b.com'] } })
  assert.deepEqual(readQuery('sites', 'a.com, nope'), { query: null, invalid: 'nope' })
  assert.deepEqual(readQuery('sites', ' '), { query: null, invalid: '' })
  assert.deepEqual(readQuery('keyword', ' cake '), { query: { scope: 'keyword', keyword: 'cake' } })
  assert.deepEqual(readQuery('keyword', ' '), { query: null, invalid: '' })
})
