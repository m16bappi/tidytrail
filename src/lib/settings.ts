// Settings live in chrome.storage.local, so they never leave this device.
import type { Profile, Settings } from '@/lib/types'

const DEFAULTS: Settings = {
  keepList: [],
  profiles: [],
  offerBackup: true,
  backupFormat: 'csv',
  scheduledBackups: 10,
  theme: 'auto',
}

export async function getSettings() {
  const settings = await chrome.storage.local.get<Settings>(DEFAULTS)
  // Profiles saved by earlier versions can miss these fields, or use the old name for a month.
  for (const p of settings.profiles) {
    if ((p.range as string) === '4w') p.range = '1mo'
    p.history ??= true
    p.cache ??= false
    p.siteData ??= false
  }
  return settings
}

export async function saveSettings(patch: Partial<Settings>) {
  await chrome.storage.local.set(patch)
}

/** Changes the profile list as it is saved now, so an open popup and settings page cannot undo each other. */
export async function updateProfiles(change: (profiles: Profile[]) => Profile[]) {
  const { profiles } = await getSettings()
  const next = change(profiles)
  await saveSettings({ profiles: next })
  return next
}
