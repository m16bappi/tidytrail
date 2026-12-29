import { blockedExtras } from '../../lib/extras.js'
import { RANGES, parseHost, parseHosts } from '../../lib/match.js'
import { describeProfile, describeResult } from '../../lib/profiles.js'
import { DAYS, betterRange, describeMoment, describeSchedule, newSchedule, nextRun } from '../../lib/schedule.js'
import { getSettings, saveSettings, updateProfiles } from '../../lib/settings.js'

const $ = (id) => document.getElementById(id)
const settings = await getSettings()
window.setTheme(settings.theme)

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}

/* ---------- Keep list ---------- */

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
        $('add').focus()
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
  const host = parseHost($('add').value)
  if (!host) $('add-error').textContent = 'Enter a full address, such as example.com'
  else if (settings.keepList.some((s) => s.host === host))
    $('add-error').textContent = `${host} is already on your keep list`
  else {
    settings.keepList.push({ host, subdomains: true })
    saveSettings({ keepList: settings.keepList })
    $('add-error').textContent = ''
    $('add').value = ''
    drawKeepList()
  }
}

/* ---------- Profiles and schedules ---------- */

async function changeProfiles(change) {
  settings.profiles = await updateProfiles(change)
  drawProfiles()
}

function nextLabel(s) {
  if (!s) return 'Only when you start it'
  if (!s.on) return 'Paused'
  if (s.freq === 'open') return 'Next: next time you open it'
  return `Next: ${describeMoment(nextRun(s, Date.now()))}`
}

function drawProfiles() {
  const scheduled = settings.profiles.filter((p) => p.schedule)
  const anyOn = scheduled.some((p) => p.schedule.on)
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
      let control
      if (s) {
        const box = el('input', { type: 'checkbox', checked: s.on })
        box.setAttribute('aria-label', `Run ${p.name} automatically`)
        box.onchange = () =>
          changeProfiles((all) =>
            all.map((x) => (x.id === p.id ? { ...x, schedule: { ...x.schedule, on: box.checked } } : x)),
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

let editing = null
let days = []

function drawEditor() {
  const scope = $('p-scope').value
  $('p-term-row').hidden = scope === 'all'
  $('p-term-label').textContent =
    scope === 'sites' ? 'Websites, separated by commas' : 'Word in the page title or address'
  $('p-term').placeholder = scope === 'sites' ? 'example.com, example.org' : 'recipe'
  const { hosts } = parseHosts($('p-term').value)
  const blocked =
    scope === 'sites' && !hosts.length
      ? { cache: '', siteData: '' }
      : blockedExtras({ query: { scope, hosts }, range: 'ever' }, settings.keepList)
  for (const id of ['cache', 'siteData']) {
    $(`p-${id}`).disabled = Boolean(blocked[id])
    if (blocked[id]) $(`p-${id}`).checked = false
  }
  const signsOut = $('p-siteData').checked
  $('p-remove-note').textContent = blocked.cache
    ? `Cached files and cookies: ${blocked.cache.toLowerCase()}.`
    : blocked.siteData
      ? 'Cookies: shared with a site on your keep list, so clearing them would sign you out there.'
      : signsOut
        ? 'You will be signed out of these websites.'
        : ''
  $('p-schedule-note').textContent =
    `Scheduled cleans delete without asking you first.${signsOut ? " You'll be signed out each time." : ''}`
  const freq = $('p-freq').value
  $('p-days').hidden = freq !== 'days'
  $('p-time').hidden = freq !== 'days' && freq !== 'day'
  $('p-options').hidden = freq === 'none'
  $('p-days').replaceChildren(
    ...DAYS.map((name, i) => {
      const day = el('button', { type: 'button', className: 'day-toggle h-11', textContent: name.slice(0, 3) })
      day.setAttribute('aria-label', name)
      day.setAttribute('aria-pressed', days.includes(i))
      day.onclick = () => {
        const next = days.includes(i) ? days.filter((d) => d !== i) : [...days, i].sort()
        if (next.length) days = next
        drawEditor()
        $('p-days').children[i].focus()
      }
      return day
    }),
  )
  const range = $('p-range').value
  const better = freq !== 'none' && betterRange({ freq, days }, range)
  $('p-warning').textContent = better
    ? `Some things would be missed, because runs are further apart than ${RANGES[range].label}. Choose ${RANGES[better].label} or longer.`
    : ''
}

function openEditor(profile, freq) {
  editing = profile
  const s = profile?.schedule ?? newSchedule()
  days = [...s.days]
  $('editor-title').textContent = profile ? 'Edit profile' : 'New profile'
  $('p-name').value = profile?.name ?? ''
  $('p-scope').value = profile?.scope ?? 'sites'
  $('p-term').value = profile?.hosts?.join(', ') ?? profile?.keyword ?? ''
  $('p-range').value = profile?.range ?? '24h'
  $('p-history').checked = profile?.history ?? true
  $('p-cache').checked = profile?.cache ?? false
  $('p-siteData').checked = profile?.siteData ?? false
  $('p-freq').value = freq ?? (profile?.schedule ? s.freq : 'none')
  $('p-time').value = s.time
  $('p-backup').checked = s.backup
  $('p-notify').checked = s.notify
  $('p-delete').hidden = !profile
  $('p-error').textContent = ''
  drawEditor()
  $('editor').showModal()
}

$('new-profile').onclick = () => openEditor(null)
$('p-scope').onchange = () => {
  $('p-term').value = ''
  drawEditor()
}
$('p-range').onchange = $('p-freq').onchange = $('p-term').onchange = $('p-siteData').onchange = drawEditor
$('p-cancel').onclick = () => $('editor').close()
$('p-delete').onclick = () => {
  const { id } = editing
  changeProfiles((all) => all.filter((p) => p.id !== id))
  $('editor').close()
}
$('editor-form').onsubmit = (e) => {
  e.preventDefault()
  const freq = $('p-freq').value
  const profile = {
    id: editing?.id ?? crypto.randomUUID(),
    name: $('p-name').value.trim(),
    scope: $('p-scope').value,
    range: $('p-range').value,
    history: $('p-history').checked,
    cache: $('p-cache').checked,
    siteData: $('p-siteData').checked,
    schedule: null,
  }
  const fail = (text, field) => {
    $('p-error').textContent = text
    $(field).focus()
  }
  if (!profile.name) return fail('Give the profile a name', 'p-name')
  if (profile.scope === 'sites') {
    const { hosts, invalid } = parseHosts($('p-term').value)
    if (invalid.length || !hosts.length) return fail('Enter full addresses, such as example.com', 'p-term')
    profile.hosts = hosts
  }
  if (profile.scope === 'keyword') {
    profile.keyword = $('p-term').value.trim()
    if (!profile.keyword) return fail('Enter a word to look for', 'p-term')
  }
  if (!profile.history && !profile.cache && !profile.siteData)
    return fail('Choose at least one thing to clear', 'p-history')
  if (freq !== 'none') {
    const time = $('p-time').value
    if (!time && (freq === 'day' || freq === 'days')) return fail('Choose a time', 'p-time')
    const on = editing?.schedule?.on ?? true
    profile.schedule = {
      freq,
      days,
      time: time || '18:00',
      backup: $('p-backup').checked,
      notify: $('p-notify').checked,
      on,
    }
  }
  changeProfiles((all) =>
    all.some((p) => p.id === profile.id) ? all.map((p) => (p.id === profile.id ? profile : p)) : [...all, profile],
  )
  $('editor').close()
}

/* ---------- Recent runs ---------- */

const SHORT = 10
let allRuns = false

async function drawRuns() {
  const { runs = [] } = await chrome.storage.local.get('runs')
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
      let backup =
        { empty: 'None needed', 'no-backup': "Couldn't save", failed: 'None' }[r.result] ??
        (r.deleted ? 'Off' : 'None needed')
      if (r.file)
        backup = files.get(r.file.id)
          ? el('button', {
              type: 'button',
              className: 'link link-underline min-h-8 p-0',
              textContent: 'Show file',
              onclick: () => chrome.downloads.show(r.file.id),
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

/* ---------- Backups and theme ---------- */

$('offer-backup').checked = settings.offerBackup
$('offer-backup').onchange = (e) => saveSettings({ offerBackup: e.target.checked })
for (const [name, key] of [
  ['format', 'backupFormat'],
  ['theme', 'theme'],
]) {
  for (const input of document.querySelectorAll(`input[name=${name}]`)) {
    input.checked = input.value === settings[key]
    input.onchange = () => {
      saveSettings({ [key]: input.value })
      if (key === 'theme') window.setTheme(input.value)
    }
  }
}
$('keep-backups').value = settings.scheduledBackups
$('keep-backups').onchange = (e) => saveSettings({ scheduledBackups: Number(e.target.value) })

drawKeepList()
drawProfiles()
await drawRuns()

/* ---------- Pages ---------- */

// "#runs" is the list of recent runs, on the Profiles page.
function openPage() {
  const page = ['#profiles', '#runs'].includes(location.hash) ? 'profiles' : 'settings'
  for (const id of ['profiles', 'settings']) {
    const link = document.querySelector(`nav a[href='#${id}']`)
    $(id).hidden = id !== page
    if (id === page) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  document.title = page === 'profiles' ? 'TidyTrail profiles' : 'TidyTrail settings'
  if (location.hash === '#runs') $('runs').scrollIntoView()
  else window.scrollTo(0, 0)
}
addEventListener('hashchange', openPage)
openPage()
