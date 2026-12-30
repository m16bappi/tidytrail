// The list of saved profiles.
import { $, el } from '@/lib/ui'
import type { Schedule } from '@/types'
import { describeMoment } from '@/lib/dates'
import { describeProfile } from '@/lib/text'
import { settings } from '@/lib/preferences'
import { openEditor } from '@/entrypoints/options/editor'
import { describeSchedule, nextRun } from '@/lib/schedule'
import { getSettings, onSaved, updateProfiles } from '@/lib/storage'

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
    updateProfiles((all) => all.map((p) => (p.schedule ? { ...p, schedule: { ...p.schedule, on: !anyOn } } : p)))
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
          updateProfiles((all) =>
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

$('new-profile').onclick = () => openEditor(null)

// Every change is drawn from here, whether it was made on this page, in the popup or in another tab.
onSaved('profiles', async () => {
  settings.profiles = (await getSettings()).profiles
  drawProfiles()
})
onSaved('runs', drawProfiles) // the next run has moved on

drawProfiles()
