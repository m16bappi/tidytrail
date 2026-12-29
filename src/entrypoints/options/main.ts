import { $, el, inputById } from '@/lib/dom'
import { blockedExtras } from '@/lib/extras'
import { RANGES, parseHost, parseHosts } from '@/lib/match'
import { describeProfile, describeResult } from '@/lib/profiles'
import { DAYS, betterRange, describeMoment, describeSchedule, newSchedule, nextRun } from '@/lib/schedule'
import { getSettings, saveSettings, updateProfiles } from '@/lib/settings'
import type { BackupFormat, Profile, Query, RangeId, Run, Schedule, Theme } from '@/lib/types'

const settings = await getSettings()
window.setTheme(settings.theme)

const addInput = inputById('add')
const editor = $('editor', HTMLDialogElement)
const nameInput = inputById('p-name')
const scopeSelect = $('p-scope', HTMLSelectElement)
const termInput = inputById('p-term')
const rangeSelect = $('p-range', HTMLSelectElement)
const historyBox = inputById('p-history')
const cacheBox = inputById('p-cache')
const siteDataBox = inputById('p-siteData')
const freqSelect = $('p-freq', HTMLSelectElement)
const timeInput = inputById('p-time')
const backupBox = inputById('p-backup')
const notifyBox = inputById('p-notify')

const pickedScope = () => scopeSelect.value as Query['scope']
const pickedRange = () => rangeSelect.value as RangeId
const pickedFreq = () => freqSelect.value as Schedule['freq'] | 'none'

function drawKeepList() {
  const save = () => saveSettings({ keepList: settings.keepList })
  $('keep-rows').replaceChildren(
    ...settings.keepList.map((site) => {
      const box = el('input', { type: 'checkbox', checked: site.subdomains })
      box.onchange = () => {
        site.subdomains = box.checked
        save()
      }
      const remove = el('button', { type: 'button', className: 'link text-clear', textContent: 'Remove' })
      remove.setAttribute('aria-label', `Remove ${site.host}`)
      remove.onclick = () => {
        settings.keepList = settings.keepList.filter((s) => s !== site)
        save()
        drawKeepList()
        addInput.focus()
      }
      return el(
        'div',
        { className: 'flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-line py-2' },
        el('strong', { className: 'flex-[1_1_180px] text-[16px] wrap-anywhere', textContent: site.host }),
        el('label', { className: 'check gap-2.5 text-muted' }, box, 'Include subdomains'),
        remove,
      )
    }),
  )
}

$('add-form').onsubmit = (e) => {
  e.preventDefault()
  const host = parseHost(addInput.value)
  if (!host) $('add-error').textContent = 'Enter a full address, such as example.com'
  else if (settings.keepList.some((s) => s.host === host))
    $('add-error').textContent = `${host} is already on your keep list`
  else {
    settings.keepList.push({ host, subdomains: true })
    saveSettings({ keepList: settings.keepList })
    $('add-error').textContent = ''
    addInput.value = ''
    drawKeepList()
  }
}

async function changeProfiles(change: (profiles: Profile[]) => Profile[]) {
  settings.profiles = await updateProfiles(change)
  drawProfiles()
}

function nextLabel(s: Schedule | null) {
  if (!s) return 'Only when you start it'
  if (!s.on) return 'Paused'
  const next = nextRun(s, Date.now())
  return next === null ? 'Next: next time you open it' : `Next: ${describeMoment(next)}`
}

function drawProfiles() {
  const scheduled = settings.profiles.flatMap((p) => p.schedule ?? [])
  const anyOn = scheduled.some((s) => s.on)
  $('pause').hidden = !scheduled.length
  $('pause').textContent = anyOn ? 'Pause all' : 'Resume all'
  $('pause').onclick = () =>
    changeProfiles((all) => all.map((p) => (p.schedule ? { ...p, schedule: { ...p.schedule, on: !anyOn } } : p)))
  $('profile-rows').replaceChildren(
    ...settings.profiles.map((p) => {
      const s = p.schedule
      const edit = el('button', {
        type: 'button',
        className: 'link link-underline',
        textContent: 'Edit',
        onclick: () => openEditor(p),
      })
      edit.setAttribute('aria-label', `Edit ${p.name}`)
      let control: HTMLElement
      if (s) {
        const box = el('input', { type: 'checkbox', checked: s.on })
        box.setAttribute('aria-label', `Run ${p.name} automatically`)
        box.onchange = () =>
          changeProfiles((all) =>
            all.map((x) => (x.id === p.id && x.schedule ? { ...x, schedule: { ...x.schedule, on: box.checked } } : x)),
          )
        control = el('label', { className: 'check gap-2.5' }, box, 'Run automatically')
      } else {
        control = el('button', {
          type: 'button',
          className: 'link',
          textContent: 'Add a schedule',
          onclick: () => openEditor(p, 'day'),
        })
        control.setAttribute('aria-label', `Add a schedule to ${p.name}`)
      }
      return el(
        'div',
        { className: 'flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-line py-3.5' },
        el(
          'div',
          { className: 'min-w-0 flex-[2_1_220px] wrap-anywhere' },
          el('strong', { className: 'block text-[17px]', textContent: p.name }),
          el('span', { className: 'text-muted', textContent: describeProfile(p) }),
        ),
        el(
          'div',
          { className: 'min-w-0 flex-[1_1_170px] wrap-anywhere' },
          el('strong', { className: 'block', textContent: describeSchedule(s) }),
          el('span', { className: 'text-muted', textContent: nextLabel(s) }),
        ),
        control,
        edit,
      )
    }),
  )
  if (!settings.profiles.length)
    $('profile-rows').append(
      el('p', { className: 'border-b border-line py-3.5 text-muted', textContent: 'No profiles yet.' }),
    )
}

let editing: Profile | null = null
let days: number[] = []

function drawEditor() {
  const scope = pickedScope()
  $('p-term-row').hidden = scope === 'all'
  $('p-term-label').textContent =
    scope === 'sites' ? 'Websites, separated by commas' : 'Word in the page title or address'
  termInput.placeholder = scope === 'sites' ? 'example.com, example.org' : 'recipe'
  const { hosts } = parseHosts(termInput.value)
  const query: Query =
    scope === 'sites' ? { scope, hosts } : scope === 'keyword' ? { scope, keyword: termInput.value } : { scope }
  const blocked =
    scope === 'sites' && !hosts.length
      ? { cache: '', siteData: '' }
      : blockedExtras({ query, range: 'ever' }, settings.keepList)
  for (const [box, reason] of [
    [cacheBox, blocked.cache],
    [siteDataBox, blocked.siteData],
  ] as const) {
    box.disabled = Boolean(reason)
    if (reason) box.checked = false
  }
  const signsOut = siteDataBox.checked
  $('p-remove-note').textContent = blocked.cache
    ? `Cached files and cookies: ${blocked.cache.toLowerCase()}.`
    : blocked.siteData
      ? 'Cookies: shared with a site on your keep list, so clearing them would sign you out there.'
      : signsOut
        ? 'You will be signed out of these websites.'
        : ''
  $('p-schedule-note').textContent =
    `Scheduled cleans delete without asking you first.${signsOut ? " You'll be signed out each time." : ''}`
  const freq = pickedFreq()
  $('p-days').hidden = freq !== 'days'
  timeInput.hidden = freq !== 'days' && freq !== 'day'
  $('p-options').hidden = freq === 'none'
  $('p-days').replaceChildren(
    ...DAYS.map((name, i) => {
      const day = el('button', { type: 'button', className: 'day-toggle h-11', textContent: name.slice(0, 3) })
      day.setAttribute('aria-label', name)
      day.setAttribute('aria-pressed', String(days.includes(i)))
      day.onclick = () => {
        const next = days.includes(i) ? days.filter((d) => d !== i) : [...days, i].sort()
        if (next.length) days = next
        drawEditor()
        $('p-days').querySelectorAll('button')[i].focus()
      }
      return day
    }),
  )
  const range = pickedRange()
  const better = freq !== 'none' && betterRange({ freq, days }, range)
  $('p-warning').textContent = better
    ? `Some things would be missed, because runs are further apart than ${RANGES[range].label}. Choose ${RANGES[better].label} or longer.`
    : ''
}

function openEditor(profile: Profile | null, freq?: Schedule['freq']) {
  editing = profile
  const s = profile?.schedule ?? newSchedule()
  days = [...s.days]
  $('editor-title').textContent = profile ? 'Edit profile' : 'New profile'
  nameInput.value = profile?.name ?? ''
  scopeSelect.value = profile?.scope ?? 'sites'
  termInput.value =
    profile?.scope === 'sites' ? profile.hosts.join(', ') : profile?.scope === 'keyword' ? profile.keyword : ''
  rangeSelect.value = profile?.range ?? '24h'
  historyBox.checked = profile?.history ?? true
  cacheBox.checked = profile?.cache ?? false
  siteDataBox.checked = profile?.siteData ?? false
  freqSelect.value = freq ?? (profile?.schedule ? s.freq : 'none')
  timeInput.value = s.time
  backupBox.checked = s.backup
  notifyBox.checked = s.notify
  $('p-delete').hidden = !profile
  $('p-error').textContent = ''
  drawEditor()
  editor.showModal()
}

$('new-profile').onclick = () => openEditor(null)
scopeSelect.onchange = () => {
  termInput.value = ''
  drawEditor()
}
rangeSelect.onchange = freqSelect.onchange = termInput.onchange = siteDataBox.onchange = drawEditor
$('p-cancel').onclick = () => editor.close()
$('p-delete').onclick = () => {
  const id = editing?.id
  changeProfiles((all) => all.filter((p) => p.id !== id))
  editor.close()
}
$('editor-form').onsubmit = (e) => {
  e.preventDefault()
  const freq = pickedFreq()
  const name = nameInput.value.trim()
  const scope = pickedScope()
  const history = historyBox.checked
  const cache = cacheBox.checked
  const siteData = siteDataBox.checked
  const fail = (text: string, field: HTMLElement) => {
    $('p-error').textContent = text
    field.focus()
  }
  if (!name) return fail('Give the profile a name', nameInput)
  let query: Query
  if (scope === 'sites') {
    const { hosts, invalid } = parseHosts(termInput.value)
    if (invalid.length || !hosts.length) return fail('Enter full addresses, such as example.com', termInput)
    query = { scope, hosts }
  } else if (scope === 'keyword') {
    const keyword = termInput.value.trim()
    if (!keyword) return fail('Enter a word to look for', termInput)
    query = { scope, keyword }
  } else query = { scope }
  if (!history && !cache && !siteData) return fail('Choose at least one thing to clear', historyBox)
  let schedule: Schedule | null = null
  if (freq !== 'none') {
    const time = timeInput.value
    if (!time && (freq === 'day' || freq === 'days')) return fail('Choose a time', timeInput)
    schedule = {
      freq,
      days,
      time: time || '18:00',
      backup: backupBox.checked,
      notify: notifyBox.checked,
      on: editing?.schedule?.on ?? true,
    }
  }
  const profile: Profile = {
    ...query,
    id: editing?.id ?? crypto.randomUUID(),
    name,
    range: pickedRange(),
    history,
    cache,
    siteData,
    schedule,
  }
  changeProfiles((all) =>
    all.some((p) => p.id === profile.id) ? all.map((p) => (p.id === profile.id ? profile : p)) : [...all, profile],
  )
  editor.close()
}

const SHORT = 10
const NO_BACKUP: Partial<Record<Run['result'], string>> = {
  empty: 'None needed',
  'no-backup': "Couldn't save",
  failed: 'None',
}
let allRuns = false

async function drawRuns() {
  const { runs = [] } = await chrome.storage.local.get<{ runs?: Run[] }>('runs')
  const files = new Map((await chrome.downloads.search({})).map((d) => [d.id, d.exists]))
  $('runs-table').hidden = !runs.length
  $('no-runs').hidden = runs.length > 0
  $('more-runs').hidden = allRuns || runs.length <= SHORT
  $('run-rows').replaceChildren(
    ...runs.slice(0, allRuns ? undefined : SHORT).map((r) => {
      const result = {
        done: describeResult(r),
        empty: 'Nothing to clear',
        'no-backup': 'Skipped, nothing cleared',
        failed: 'Something went wrong',
      }[r.result]
      const { file } = r
      let backup: Node | string = NO_BACKUP[r.result] ?? (r.deleted ? 'Off' : 'None needed')
      if (file)
        backup = files.get(file.id)
          ? el('button', {
              type: 'button',
              className: 'link link-underline min-h-8 p-0',
              textContent: 'Show file',
              onclick: () => chrome.downloads.show(file.id),
            })
          : 'Removed'
      const when = describeMoment(r.at)
      return el(
        'tr',
        {},
        el('th', { scope: 'row', textContent: when[0].toUpperCase() + when.slice(1) }),
        el('td', { textContent: r.profile }),
        el('td', {
          textContent: result,
          className: r.result === 'no-backup' || r.result === 'failed' ? 'font-semibold text-clear' : '',
        }),
        el('td', { textContent: r.kept.toLocaleString() }),
        el('td', {}, backup),
      )
    }),
  )
}
$('more-runs').onclick = () => {
  allRuns = true
  drawRuns()
}

// The popup and the scheduler can change things while this page is open.
chrome.storage.local.onChanged.addListener(async (changes) => {
  if (changes.profiles) {
    settings.profiles = (await getSettings()).profiles
    drawProfiles()
  }
  if (changes.runs) {
    drawRuns()
    drawProfiles() // the next run has moved on
  }
})

const offerBackup = inputById('offer-backup')
offerBackup.checked = settings.offerBackup
offerBackup.onchange = () => saveSettings({ offerBackup: offerBackup.checked })

function bindRadios<T extends string>(name: string, current: T, onPick: (value: T) => void) {
  for (const input of document.querySelectorAll<HTMLInputElement>(`input[name=${name}]`)) {
    input.checked = input.value === current
    input.onchange = () => onPick(input.value as T)
  }
}
bindRadios<BackupFormat>('format', settings.backupFormat, (backupFormat) => saveSettings({ backupFormat }))
bindRadios<Theme>('theme', settings.theme, (theme) => {
  saveSettings({ theme })
  window.setTheme(theme)
})

const keepBackups = $('keep-backups', HTMLSelectElement)
keepBackups.value = String(settings.scheduledBackups)
keepBackups.onchange = () => saveSettings({ scheduledBackups: Number(keepBackups.value) })

drawKeepList()
drawProfiles()
await drawRuns()

// "#runs" is the list of recent runs, on the Profiles page.
function openPage() {
  const page = ['#profiles', '#runs'].includes(location.hash) ? 'profiles' : 'settings'
  for (const id of ['profiles', 'settings']) {
    const link = document.querySelector(`nav a[href='#${id}']`)
    $(id).hidden = id !== page
    if (id === page) link?.setAttribute('aria-current', 'page')
    else link?.removeAttribute('aria-current')
  }
  document.title = page === 'profiles' ? 'TidyTrail profiles' : 'TidyTrail settings'
  if (location.hash === '#runs') $('runs').scrollIntoView()
  else window.scrollTo(0, 0)
}
addEventListener('hashchange', openPage)
openPage()
