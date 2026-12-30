import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { dayName, listTime, parseDay, shortDay } from '@/lib/dates'
import { backupProblem, briefExtras, countWithExtras, deleteLabel, onlyExtras, queryName } from '@/lib/text'

const none = { cache: false, siteData: false }
const cache = { cache: true, siteData: false }
const cookies = { cache: false, siteData: true }
const both = { cache: true, siteData: true }

test('the delete button says exactly what will go', () => {
  assert.equal(deleteLabel(1, none), 'Delete 1 visit')
  assert.equal(deleteLabel(2, cache), 'Delete and clear cache')
  assert.equal(deleteLabel(0, cookies), 'Clear only cookies')
  assert.equal(deleteLabel(2, both), 'Delete and clear all')
  assert.equal(deleteLabel(0, both), 'Clear the rest')
})

test('extras are named the same way beside a count and on their own', () => {
  assert.equal(countWithExtras(3, none), '3 visits')
  assert.equal(countWithExtras(1, cookies), '1 visit and cookies')
  assert.equal(countWithExtras(3, both), '3 visits, cookies and cache')
  assert.deepEqual([briefExtras(cache), briefExtras(both)], ['cache', 'more'])
  assert.deepEqual(
    [onlyExtras(cache), onlyExtras(cookies), onlyExtras(both)],
    ['Cache only', 'Cookies only', 'Cache,\ncookies'],
  )
})

test('queries are named by what they match', () => {
  assert.equal(queryName({ scope: 'all' }), 'All websites')
  assert.equal(queryName({ scope: 'sites', hosts: ['a.com', 'b.com'] }), 'a.com, b.com')
  assert.equal(queryName({ scope: 'keyword', keyword: 'cake' }), '"cake"')
})

test('days are named from today, across a month end', () => {
  const now = new Date(2026, 2, 1, 12).getTime()
  assert.equal(dayName(new Date(2026, 2, 1, 1).getTime(), now), 'Today')
  assert.equal(dayName(new Date(2026, 1, 28, 23).getTime(), now), 'Yesterday')
  assert.match(dayName(new Date(2026, 1, 27).getTime(), now), /2026/)
  assert.match(listTime(new Date(2026, 1, 27, 9, 5).getTime()), /^09.05/)
  assert.equal(shortDay('2026-02-27'), new Date(2026, 1, 27).toLocaleDateString())
  assert.equal(parseDay('27/02/2026'), null)
})

test('a failed backup is explained, and an unknown reason is shown as it is', () => {
  assert.match(backupProblem('USER_CANCELED'), /cancelled/)
  assert.match(backupProblem('Download canceled by the user'), /cancelled/)
  assert.match(backupProblem('FILE_ACCESS_DENIED'), /folder/)
  assert.equal(backupProblem('SERVER_FAILED'), "Chrome couldn't save the backup. (SERVER_FAILED)")
})
