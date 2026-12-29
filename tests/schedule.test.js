import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { betterRange, describeMoment, describeSchedule, longestGap, nextRun } from '../extension/lib/schedule.js';

const at = (...parts) => new Date(...parts).getTime();
const now = at(2026, 11, 29, 18, 30); // a Tuesday
const days = (...d) => ({ freq: 'days', days: d, time: '18:00' });

test('nextRun finds the next hour, day or chosen day', () => {
  assert.equal(nextRun({ freq: 'hour' }, now), at(2026, 11, 29, 19));
  assert.equal(nextRun({ freq: 'hour' }, at(2026, 11, 31, 23, 0)), at(2027, 0, 1, 0));
  assert.equal(nextRun({ freq: 'day', time: '18:00' }, now), at(2026, 11, 30, 18));
  assert.equal(nextRun({ freq: 'day', time: '18:45' }, now), at(2026, 11, 29, 18, 45));
  assert.equal(nextRun(days(0, 4), now), at(2027, 0, 1, 18));
  assert.equal(nextRun({ freq: 'open' }, now), null);
});

test('nextRun never returns the moment it was given, and waits a full week for a single day', () => {
  assert.equal(nextRun(days(1), at(2026, 11, 29, 18)), at(2027, 0, 5, 18));
  assert.equal(nextRun(days(1), at(2026, 11, 29, 17, 59)), at(2026, 11, 29, 18));
});

test('longestGap and betterRange spot visits that would be missed', () => {
  assert.equal(longestGap(days(0, 4)), 96);
  assert.equal(longestGap(days(2)), 168);
  assert.equal(longestGap({ freq: 'day' }), 24);
  assert.equal(betterRange(days(0, 4), '24h'), '7d');
  assert.equal(betterRange(days(2), '7d'), null);
  assert.equal(betterRange({ freq: 'day' }, '24h'), null);
  assert.equal(betterRange({ freq: 'day' }, '15m'), '24h');
  assert.equal(betterRange({ freq: 'hour' }, '15m'), '1h');
  assert.equal(betterRange({ freq: 'open' }, '15m'), null);
  assert.equal(betterRange(days(2), '1mo'), null);
  assert.equal(betterRange(days(2), 'ever'), null);
});

test('schedules and moments read naturally', () => {
  assert.match(describeSchedule(days(4, 0)), /^Mon and Fri at /);
  assert.match(describeSchedule(days(0, 2, 4)), /^Mon, Wed and Fri at /);
  assert.match(describeSchedule(days(0, 1, 2, 3, 4, 5, 6)), /^Every day at /);
  assert.equal(describeSchedule(null), 'No schedule');
  assert.match(describeMoment(at(2026, 11, 28, 9), now), /^yesterday at /);
  assert.match(describeMoment(at(2026, 11, 30, 9), now), /^tomorrow at /);
  assert.match(describeMoment(at(2026, 11, 25, 9), now), /25/);
});
