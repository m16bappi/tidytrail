// The schedule of one saved profile.
import { $, el, inputById } from '@/lib/dom'
import { ExtrasName, extrasName, shortExtras } from '@/lib/extras'
import { RANGES } from '@/lib/match'
import { describeProfile, plural } from '@/lib/profiles'
import { DAYS, betterRange, describeSchedule, newSchedule } from '@/lib/schedule'
import { updateProfiles } from '@/lib/settings'
import type { Profile, RangeId, Schedule } from '@/lib/types'
import { formOf } from '@/entrypoints/popup/choices'
import { openProfile } from '@/entrypoints/popup/preview'
import { pick, picked } from '@/entrypoints/popup/radios'
import { openTab, show } from '@/entrypoints/popup/screens'
import { search, startSearch } from '@/entrypoints/popup/search'
import { settings } from '@/entrypoints/popup/settings'

const time = inputById('time')
let edited: { profile: Profile; schedule: Schedule; range: RangeId } | null = null // changes that are not saved yet

export function openSchedule(profile: Profile) {
  const schedule = structuredClone(profile.schedule ?? newSchedule())
  edited = { profile, range: profile.range, schedule }
  $('s-name').textContent = profile.name
  $('s-off').hidden = !profile.schedule
  $('s-save').textContent = profile.schedule ? 'Save changes' : 'Turn on schedule'
  inputById('s-backup').checked = schedule.backup
  inputById('s-notify').checked = schedule.notify
  time.value = schedule.time
  pick('freq', schedule.freq)
  drawSchedule()
  show('schedule')
}

function backToSchedule() {
  show('schedule')
  drawSchedule()
}

async function drawSchedule() {
  if (!edited) return
  const draft = edited
  const { schedule: s, profile } = draft
  const changed = { ...profile, range: draft.range }
  $('s-about').textContent = describeProfile(changed)
  $('time-row').hidden = s.freq !== 'day' && s.freq !== 'days'
  $('days').hidden = s.freq !== 'days'
  $('time-label').textContent = s.freq === 'days' ? 'Days and time' : 'Time'
  $('days').replaceChildren(
    ...DAYS.map((name, i) => {
      const day = el('button', { type: 'button', className: 'day-toggle', textContent: name.slice(0, 3) })
      day.setAttribute('aria-label', name)
      day.setAttribute('aria-pressed', String(s.days.includes(i)))
      day.onclick = () => {
        const next = s.days.includes(i) ? s.days.filter((d) => d !== i) : [...s.days, i].sort()
        if (next.length) s.days = next
        drawSchedule()
        $('days').querySelectorAll('button')[i].focus()
      }
      return day
    }),
  )
  const better = betterRange(s, draft.range)
  if (better) {
    startSearch()
    $('hint-title').textContent = profile.history ? 'Some visits would be missed' : 'Some data would be missed'
    $('hint-text').textContent = `Runs are further apart than ${RANGES[draft.range].label}`
    $('hint-go').textContent = `Use ${RANGES[better].label.replace('the last ', '')}`
    $('hint-go').onclick = () => {
      draft.range = better
      drawSchedule()
    }
    return
  }
  $('hint-title').textContent = profile.history ? 'Counting visits…' : `${ExtrasName(profile)} would be cleared`
  $('s-warning').textContent =
    `Scheduled cleans delete without asking you first.${profile.siteData ? " You'll be signed out each time." : ''}`
  $('hint-text').textContent = 'Your keep list stays protected'
  $('hint-go').textContent = profile.history ? 'See them' : 'Details'
  $('hint-go').onclick = () => openProfile(changed, backToSchedule)
  const found = await search(formOf(changed))
  if (found && profile.history)
    $('hint-title').textContent =
      `${plural(found.toClear)}${!extrasName(profile) ? '' : profile.cache && profile.siteData ? ', cookies and cache' : ` and ${shortExtras(profile)}`} would go now`
}

for (const input of document.querySelectorAll<HTMLInputElement>('#freq input')) {
  input.onchange = () => {
    if (!edited) return
    edited.schedule.freq = picked('freq')
    drawSchedule()
  }
}
time.onchange = () => {
  if (!edited) return
  if (time.value) edited.schedule.time = time.value
  else time.value = edited.schedule.time
}
for (const key of ['backup', 'notify'] as const) {
  const box = inputById(`s-${key}`)
  box.onchange = () => {
    if (edited) edited.schedule[key] = box.checked
  }
}

async function saveSchedule(profile: Profile, patch: Partial<Pick<Profile, 'schedule' | 'range'>>, note: string) {
  settings.profiles = await updateProfiles((all) => all.map((p) => (p.id === profile.id ? { ...p, ...patch } : p)))
  show('home')
  openTab('saved', note)
}
$('s-save').onclick = () => {
  if (!edited) return
  const { profile, range } = edited
  const schedule = { ...edited.schedule, on: true }
  saveSchedule(profile, { schedule, range }, `${profile.name} will run automatically. ${describeSchedule(schedule)}.`)
}
$('s-off').onclick = () => {
  if (!edited) return
  saveSchedule(edited.profile, { schedule: null }, `The schedule for ${edited.profile.name} is off.`)
}
$('schedule-back').onclick = () => {
  show('home')
  openTab('saved')
}
