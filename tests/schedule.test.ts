import { test } from 'bun:test'
import assert from 'node:assert/strict'
import type { Schedule } from '@/types'
import { describeMoment } from '@/lib/dates'
import { betterRange, describeSchedule, longestGap, newSchedule, nextRun } from '@/lib/schedule'

const at = (year: number, month: number, day: number, hour: number, minute = 0) =>
  new Date(year, month, day, hour, minute).getTime()
const now = at(2026, 11, 29, 18, 30) // a Tuesday
const every = (freq: Schedule['freq'], time = '18:00'): Schedule => ({ ...newSchedule(), freq, time })
const days = (...d: number[]): Schedule => ({ ...every('days'), days: d })

test('nextRun finds the next hour, day or chosen day', () => {
  assert.equal(nextRun(every('hour'), now), at(2026, 11, 29, 19))
  assert.equal(nextRun(every('hour'), at(2026, 11, 31, 23, 0)), at(2027, 0, 1, 0))
  assert.equal(nextRun(every('day'), now), at(2026, 11, 30, 18))
  assert.equal(nextRun(every('day', '18:45'), now), at(2026, 11, 29, 18, 45))
  assert.equal(nextRun(days(0, 4), now), at(2027, 0, 1, 18))
  assert.equal(nextRun(every('open'), now), null)
})

test('nextRun never returns the moment it was given, and waits a full week for a single day', () => {
  assert.equal(nextRun(days(1), at(2026, 11, 29, 18)), at(2027, 0, 5, 18))
  assert.equal(nextRun(days(1), at(2026, 11, 29, 17, 59)), at(2026, 11, 29, 18))
})

test('longestGap and betterRange spot visits that would be missed', () => {
  assert.equal(longestGap(days(0, 4)), 96)
  assert.equal(longestGap(days(2)), 168)
  assert.equal(longestGap(every('day')), 24)
  assert.equal(betterRange(days(0, 4), '24h'), '7d')
  assert.equal(betterRange(days(2), '7d'), null)
  assert.equal(betterRange(every('day'), '24h'), null)
  assert.equal(betterRange(every('day'), '15m'), '24h')
  assert.equal(betterRange(every('hour'), '15m'), '1h')
  assert.equal(betterRange(every('open'), '15m'), null)
  assert.equal(betterRange(days(2), '1mo'), null)
  assert.equal(betterRange(days(2), 'ever'), null)
})

test('schedules and moments read naturally', () => {
  assert.match(describeSchedule(days(4, 0)), /^Mon and Fri at /)
  assert.match(describeSchedule(days(0, 2, 4)), /^Mon, Wed and Fri at /)
  assert.match(describeSchedule(days(0, 1, 2, 3, 4, 5, 6)), /^Every day at /)
  assert.equal(describeSchedule(null), 'No schedule')
  assert.match(describeMoment(at(2026, 11, 28, 9), now), /^yesterday at /)
  assert.match(describeMoment(at(2026, 11, 30, 9), now), /^tomorrow at /)
  assert.match(describeMoment(at(2026, 11, 25, 9), now), /25/)
})
