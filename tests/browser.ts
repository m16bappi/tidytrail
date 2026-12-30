// Runs the built extension in a real Chrome: "bun run test:browser".
// The name has no ".test", so the quick "bun test" leaves this file out.
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { newSchedule } from '@/lib/schedule'
import { afterEach, beforeEach, test } from 'bun:test'
import type { KeptSite, Profile, Settings } from '@/types'

const EXTENSION = path.resolve(import.meta.dir, '../dist/chrome-mv3')
const POPUP = { width: 380, height: 600 }
const PAGE = { width: 1200, height: 900 }

/** Google Chrome itself refuses --load-extension, so this needs Chromium or Chrome for Testing. */
function findBrowser() {
  const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright')
  const app = '*/chrome-mac*/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
  const installed = () => [...new Bun.Glob(app).scanSync({ cwd: cache, absolute: true })].sort().at(-1)
  const found = process.env.BUN_CHROME_PATH ?? Bun.which('chromium') ?? Bun.which('chromium-browser') ?? installed()
  if (!found) throw new Error('Set BUN_CHROME_PATH to Chromium or Chrome for Testing')
  return found
}

/** Chrome makes the id of an unpacked extension from its folder. */
function extensionId() {
  const hash = new Bun.CryptoHasher('sha256').update(EXTENSION).digest('hex').slice(0, 32)
  return [...hash].map((digit) => String.fromCharCode(97 + parseInt(digit, 16))).join('')
}

const backend = {
  type: 'chrome' as const,
  path: findBrowser(),
  argv: [
    '--headless=new',
    `--disable-extensions-except=${EXTENSION}`,
    `--load-extension=${EXTENSION}`,
    ...(process.env.CI ? ['--no-sandbox'] : []), // the CI machine does not allow Chrome's sandbox
  ],
}

let views: Bun.WebView[] = []

async function open(page: string, size: typeof POPUP) {
  const view = new Bun.WebView({ ...size, backend })
  views.push(view)
  await view.navigate('about:blank') // cdp() needs a page first
  await view.cdp('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false })
  await view.navigate(`chrome-extension://${extensionId()}/${page}`)
  return view
}

/** Runs a function inside the page. It can only use its argument, not variables from this file. */
const run = <T, A = undefined>(view: Bun.WebView, fn: (arg: A) => T, arg?: A) =>
  view.evaluate(`(${fn})(${JSON.stringify(arg)})`) as Promise<Awaited<T>>

const textOf = (view: Bun.WebView, id: string) => run(view, (id) => document.getElementById(id)?.textContent, id)

async function until(what: string, check: () => Promise<boolean>) {
  const deadline = Date.now() + 10_000
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`Waited too long: ${what}`)
    await Bun.sleep(50)
  }
}

const shown = (view: Bun.WebView, id: string) =>
  until(`#${id} is shown`, () => run(view, (id) => document.getElementById(id)?.checkVisibility() === true, id))

const listedHosts = (view: Bun.WebView) =>
  run(view, () => [...document.querySelectorAll('#keep-rows strong')].map((site) => site.textContent))

const savedHosts = (view: Bun.WebView) =>
  run(view, async () =>
    (await chrome.storage.local.get<{ keepList: KeptSite[] }>('keepList')).keepList.map((k) => k.host),
  )

async function visit(view: Bun.WebView, urls: string[]) {
  await run(view, (urls) => Promise.all(urls.map((url) => chrome.history.addUrl({ url }))).then(() => {}), urls)
}

const visited = (view: Bun.WebView) =>
  run(view, async () => {
    const items = await chrome.history.search({ text: '', startTime: 0 })
    return items.flatMap((i) => (i.url?.startsWith('https:') ? [i.url] : [])).sort()
  })

async function save(view: Bun.WebView, settings: Partial<Settings>) {
  await run(view, (settings) => chrome.storage.local.set(settings), settings)
}

/** From the popup's first screen to the preview of everything. */
async function previewEverything(popup: Bun.WebView) {
  await shown(popup, 'home')
  await popup.click('label:has([name=scope][value=all])')
  await popup.click('#go:enabled')
  await shown(popup, 'preview')
}

// All tests share one Chrome, so each starts by emptying it.
beforeEach(async () => {
  const page = await open('options.html', PAGE)
  await run(page, async () => {
    await Promise.all([chrome.storage.local.clear(), chrome.storage.session.clear(), chrome.history.deleteAll()])
  })
})

afterEach(() => {
  for (const view of views) view.close()
  views = []
})

test('clearing everything leaves the keep list alone', async () => {
  const [setup] = views
  await visit(setup, ['https://one.com/a', 'https://two.com/b', 'https://kept.org/', 'https://mail.kept.org/x'])
  await save(setup, { keepList: [{ host: 'kept.org', subdomains: true }] })
  const popup = await open('popup.html', POPUP)
  await previewEverything(popup)
  await popup.click('#backup') // no backup, so nothing lands in Downloads
  await popup.click('#delete')
  await shown(popup, 'done')
  assert.match((await textOf(popup, 'done-title')) ?? '', /^\d+ visits deleted$/)
  assert.deepEqual(await visited(popup), ['https://kept.org/', 'https://mail.kept.org/x'])
})

test('two settings tabs keep the sites added in each', async () => {
  const first = await open('options.html#settings', PAGE)
  const second = await open('options.html#settings', PAGE)
  for (const [tab, host] of [
    [second, 'bank.com'],
    [first, 'mail.org'],
  ] as const) {
    await tab.click('#add')
    await tab.type(host)
    await tab.press('Enter')
    await until(`${host} is listed`, async () => (await listedHosts(tab)).includes(host))
  }
  assert.deepEqual(await savedHosts(first), ['bank.com', 'mail.org'])
  for (const tab of [first, second]) {
    await until('both sites are listed', async () => (await listedHosts(tab)).join() === 'bank.com,mail.org')
  }
})

test('the schedule screen warns about signing out for the open profile only', async () => {
  const profile = (name: string, siteData: boolean): Profile => ({
    id: name,
    name,
    scope: 'sites',
    hosts: ['one.com'],
    range: '1h', // shorter than a day, so the screen also warns about missed visits
    history: true,
    cache: false,
    siteData,
    schedule: newSchedule(),
  })
  await save(views[0], { profiles: [profile('Cookies', true), profile('History', false)] })
  const popup = await open('popup.html', POPUP)
  await popup.click('#tab-saved')
  const warnings = []
  for (const card of [1, 2]) {
    await popup.click(`#cards > :nth-child(${card}) button:nth-child(2)`)
    await shown(popup, 'schedule')
    warnings.push(await textOf(popup, 's-warning'))
    await popup.click('#schedule-back')
  }
  assert.deepEqual(warnings, [
    "Scheduled cleans delete without asking you first. You'll be signed out each time.",
    'Scheduled cleans delete without asking you first.',
  ])
})

test('a clean that cannot start says so and deletes nothing', async () => {
  await visit(views[0], ['https://one.com/a'])
  const popup = await open('popup.html', POPUP)
  await previewEverything(popup)
  await run(popup, () => {
    chrome.runtime.sendMessage = () => Promise.reject(new Error('Could not establish connection'))
  })
  await popup.click('#delete')
  await shown(popup, 'problem')
  assert.equal(await textOf(popup, 'problem-title'), 'Cleaning did not start')
  assert.deepEqual(await visited(popup), ['https://one.com/a'])
})

test('clearing cookies for a limited time explains what happens to older data', async () => {
  const profile = (name: string, range: Profile['range']): Profile => ({
    id: name,
    name,
    scope: 'sites',
    hosts: ['one.com'],
    range,
    history: false,
    cache: false,
    siteData: true,
    schedule: null,
  })
  await save(views[0], { profiles: [profile('Hour', '1h'), profile('Ever', 'ever')] })
  const popup = await open('popup.html', POPUP)
  await popup.click('#tab-saved')
  const notes = []
  for (const card of [1, 2]) {
    await popup.click(`#cards > :nth-child(${card}) button`)
    await shown(popup, 'confirm')
    notes.push(
      await run(popup, () => ['f-since', 'f-stored'].map((id) => document.getElementById(id)?.checkVisibility())),
    )
    await popup.click('#confirm [data-back]')
  }
  assert.deepEqual(notes, [
    [true, true],
    [false, false],
  ])
})
