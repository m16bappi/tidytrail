// The window for adding or changing a profile.
import { settings } from '@/lib/preferences'
import { blockedExtras } from '@/lib/extras'
import { updateProfiles } from '@/lib/storage'
import { $, drawDays, inputById } from '@/lib/ui'
import { parseHosts, RANGES, readQuery } from '@/lib/match'
import type { Profile, Query, RangeId, Schedule } from '@/types'
import { betterRange, hasTime, newSchedule, scheduleWarning } from '@/lib/schedule'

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
  $('p-schedule-note').textContent = scheduleWarning(signsOut)
  const freq = pickedFreq()
  $('p-days').hidden = freq !== 'days'
  timeInput.hidden = !hasTime(freq)
  $('p-options').hidden = freq === 'none'
  drawDays($('p-days'), days, (next) => {
    days = next
    drawEditor()
  })
  const range = pickedRange()
  const better = freq !== 'none' && betterRange({ freq, days }, range)
  $('p-warning').textContent = better
    ? `Some things would be missed, because runs are further apart than ${RANGES[range].label}. Choose ${RANGES[better].label} or longer.`
    : ''
}

export function openEditor(profile: Profile | null, freq?: Schedule['freq']) {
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

scopeSelect.onchange = () => {
  termInput.value = ''
  drawEditor()
}
rangeSelect.onchange = freqSelect.onchange = termInput.onchange = siteDataBox.onchange = drawEditor
$('p-cancel').onclick = () => editor.close()
$('p-delete').onclick = () => {
  const id = editing?.id
  updateProfiles((all) => all.filter((p) => p.id !== id))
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
  const { query } = readQuery(scope, termInput.value)
  if (!query)
    return fail(scope === 'sites' ? 'Enter full addresses, such as example.com' : 'Enter a word to look for', termInput)
  if (!history && !cache && !siteData) return fail('Choose at least one thing to clear', historyBox)
  let schedule: Schedule | null = null
  if (freq !== 'none') {
    const time = timeInput.value
    if (!time && hasTime(freq)) return fail('Choose a time', timeInput)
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
  updateProfiles((all) =>
    all.some((p) => p.id === profile.id) ? all.map((p) => (p.id === profile.id ? profile : p)) : [...all, profile],
  )
  editor.close()
}
