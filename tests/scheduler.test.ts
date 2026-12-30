import { test } from 'bun:test'
import { HOUR } from '@/lib/dates'
import { fakeChrome } from './chrome'
import assert from 'node:assert/strict'
import { getRuns } from '@/lib/storage'
import { newSchedule } from '@/lib/schedule'
import type { Profile, Schedule } from '@/types'
import { runDue, runOnOpen } from '@/lib/scheduler'

const ago = (hours: number) => Date.now() - hours * HOUR
const profile = (schedule: Partial<Schedule> = {}): Profile => ({
  id: 'p1',
  name: 'Hourly',
  scope: 'all',
  range: '1h',
  history: true,
  cache: false,
  siteData: false,
  schedule: { ...newSchedule(), freq: 'hour', ...schedule },
})

type State = ReturnType<typeof fakeChrome>

/** Lets the scheduler plan the profile, then pretends the planned moment was some hours ago. */
async function makeOverdue(state: State, hours: number) {
  await runDue()
  const due = state.local.due as Record<string, { at: number }>
  due.p1.at = ago(hours)
}

test('a missed run happens once, reaches back from its due time, and plans the next', async () => {
  const pages = [5, 3.5, 0.1].map((hours) => ({ url: `https://a.com/${hours}`, time: ago(hours) }))
  const state = fakeChrome(pages, { profiles: [profile()] })
  await makeOverdue(state, 3)
  await runDue()
  assert.deepEqual(state.visits, [pages[0]])
  assert.ok(state.alarm && state.alarm > Date.now())
  await runDue()
  const runs = await getRuns()
  assert.equal(runs.length, 1)
  assert.equal(runs[0].result, 'done')
  assert.equal(runs[0].deleted, 2)
})

test('a scheduled clean keeps protected sites and reports counts only', async () => {
  const pages = [
    { url: 'https://secret.com/', time: ago(0.5) },
    { url: 'https://kept.com/', time: ago(0.4) },
  ]
  const state = fakeChrome(pages, { profiles: [profile()], keepList: [{ host: 'kept.com', subdomains: true }] })
  await makeOverdue(state, 0.1)
  await runDue()
  assert.deepEqual(state.visits, [pages[1]])
  assert.deepEqual(state.log, ['backup', 'delete', 'notify: 1 visit deleted, 1 kept.'])
  assert.ok(state.backups[0].includes('secret.com') && !state.backups[0].includes('kept.com'))
  assert.ok(!JSON.stringify(await getRuns()).includes('secret.com'))
})

test('a failed backup skips the clean and says so', async () => {
  const pages = [{ url: 'https://a.com/', time: ago(0.5) }]
  const state = fakeChrome(pages, { profiles: [profile()] })
  state.downloadsFail = true
  await makeOverdue(state, 0.1)
  await runDue()
  assert.deepEqual(state.visits, pages)
  assert.equal((await getRuns())[0].result, 'no-backup')
  assert.equal(state.log.at(-1), 'notify: Nothing was cleared. There is no room on the disk for the backup.')
})

test('a paused schedule never runs and leaves no alarm', async () => {
  const pages = [{ url: 'https://a.com/', time: ago(0.5) }]
  const state = fakeChrome(pages, {
    profiles: [profile({ on: false }), { ...profile({ freq: 'open', on: false }), id: 'p2' }],
  })
  await runDue()
  await runOnOpen()
  assert.deepEqual(state.visits, pages)
  assert.equal(state.alarm, null)
})

test('"When Chrome opens" runs at start and not by the clock', async () => {
  const state = fakeChrome([{ url: 'https://a.com/', time: ago(0.5) }], { profiles: [profile({ freq: 'open' })] })
  await runDue()
  assert.equal(state.visits.length, 1)
  await runOnOpen()
  assert.equal(state.visits.length, 0)
})

test('only the newest scheduled backups stay', async () => {
  const state = fakeChrome([], { profiles: [profile({ freq: 'open' })], scheduledBackups: 2 })
  for (let i = 0; i < 3; i++) {
    state.visits.push({ url: 'https://a.com/', time: ago(0.1) })
    await runOnOpen()
  }
  assert.deepEqual(
    state.downloads.map((d) => d.exists),
    [false, true, true],
  )
})
