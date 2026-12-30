import { saveSettings } from '@/lib/storage'
import { settings } from '@/lib/preferences'
import type { BackupFormat, Theme } from '@/types'
import { drawRuns } from '@/entrypoints/options/runs'
import { $, inputById, pickRadio, radios } from '@/lib/ui'
import '@/entrypoints/options/keeplist'
import '@/entrypoints/options/profiles'

const offerBackup = inputById('offer-backup')
offerBackup.checked = settings.offerBackup
offerBackup.onchange = () => saveSettings({ offerBackup: offerBackup.checked })

function bindRadios<T extends string>(name: string, current: T, onPick: (value: T) => void) {
  pickRadio(name, current)
  for (const input of radios(name)) input.onchange = () => onPick(input.value as T)
}
bindRadios<BackupFormat>('format', settings.backupFormat, (backupFormat) => saveSettings({ backupFormat }))
bindRadios<Theme>('theme', settings.theme, (theme) => {
  saveSettings({ theme })
  window.setTheme(theme)
})

const keepBackups = $('keep-backups', HTMLSelectElement)
keepBackups.value = String(settings.scheduledBackups)
keepBackups.onchange = () => saveSettings({ scheduledBackups: Number(keepBackups.value) })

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

await drawRuns() // first, so "#runs" can scroll to a table that is already there
openPage()
