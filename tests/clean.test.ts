import { test } from 'bun:test'
import { fakeChrome } from './chrome'
import assert from 'node:assert/strict'
import { clean, inTurn } from '@/lib/clean'
import { deleteVisits, scan } from '@/lib/history'
import { getSettings, updateKeepList } from '@/lib/storage'

const visit = (url: string, time: number) => ({ url, time, title: url })
const keepList = [{ host: 'kept.com', subdomains: true }]

test('a search counts only visits inside the range and marks protected ones', async () => {
  fakeChrome([
    visit('https://a.com/', 99),
    visit('https://a.com/', 100),
    visit('https://a.com/', 199),
    visit('https://a.com/', 200),
    visit('https://www.kept.com/', 150),
  ])
  const found = await scan({ scope: 'all' }, { start: 100, end: 200 }, keepList)
  assert.deepEqual(
    found?.visits.map((v) => [v.time, v.kept]),
    [
      [199, false],
      [150, true],
      [100, false],
    ],
  )
  assert.equal(found?.toClear, 2)
  assert.equal(found?.kept, 1)
})

test('only the chosen visits of a page are deleted', async () => {
  const state = fakeChrome([visit('https://a.com/', 1), visit('https://a.com/', 2), visit('https://b.com/', 3)])
  assert.equal(await deleteVisits([visit('https://a.com/', 2)], []), 1)
  assert.deepEqual(
    state.visits.map((v) => v.time),
    [1, 3],
  )
})

test('a protected page visited at the same moment survives, and the count stays honest', async () => {
  const kept = visit('https://kept.com/', 2)
  const state = fakeChrome([visit('https://a.com/', 1), visit('https://a.com/', 2), kept])
  assert.equal(await deleteVisits([visit('https://a.com/', 2)], keepList), 0)
  assert.ok(state.visits.includes(kept))
})

test('a site added to the keep list after the preview is not deleted', async () => {
  const pages = [visit('https://a.com/', 1), visit('https://mail.kept.com/', 2)]
  const state = fakeChrome(pages, { keepList })
  const done = await clean({ visits: pages, backup: false, extras: null })
  assert.equal(!done.noBackup && done.deleted, 1)
  assert.deepEqual(state.visits, [pages[1]])
})

test('nothing is deleted or cleared when the backup fails', async () => {
  const pages = [visit('https://a.com/', 1)]
  const state = fakeChrome(pages)
  state.downloadsFail = true
  const extras = { query: { scope: 'all' as const }, since: 0, cache: true, siteData: true }
  assert.deepEqual(await clean({ visits: pages, backup: true, extras }), { noBackup: true })
  assert.deepEqual(state.visits, pages)
  assert.deepEqual(state.cleared, [])
})

test('the backup is saved before the first visit is deleted', async () => {
  const pages = [visit('https://a.com/', 1)]
  const state = fakeChrome(pages)
  await clean({ visits: pages, backup: true, extras: null })
  assert.deepEqual(state.log, ['backup', 'delete'])
})

test('cookies stay when the site now shares a sign-in with a kept site', async () => {
  const state = fakeChrome([], { keepList: [{ host: 'mail.a.com', subdomains: true }] })
  const extras = { query: { scope: 'sites' as const, hosts: ['a.com'] }, since: 0, cache: true, siteData: true }
  const done = await clean({ visits: [], backup: false, extras })
  assert.deepEqual(done, { noBackup: false, deleted: 0, file: null, cache: true, siteData: false })
  assert.deepEqual(state.cleared[0].types, { cache: true })
  assert.ok(state.cleared[0].options.origins?.length)
})

test('cleans never overlap, and a failed one does not block the next', async () => {
  const log: string[] = []
  const slow = inTurn(async () => {
    log.push('first starts')
    await Bun.sleep(5)
    log.push('first ends')
    throw new Error('stopped')
  })
  const next = inTurn(async () => log.push('second'))
  await assert.rejects(slow, /stopped/)
  await next
  assert.deepEqual(log, ['first starts', 'first ends', 'second'])
})

test('changing the keep list starts from what is saved, not from an old copy', async () => {
  fakeChrome([], { keepList })
  await updateKeepList((all) => [...all, { host: 'bank.com', subdomains: true }])
  await updateKeepList((all) => [...all, { host: 'mail.org', subdomains: true }])
  assert.deepEqual(
    (await getSettings()).keepList.map((k) => k.host),
    ['kept.com', 'bank.com', 'mail.org'],
  )
})
