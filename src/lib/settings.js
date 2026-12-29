// Settings live in chrome.storage.local, so they never leave this device.
const DEFAULTS = {
  keepList: [],
  profiles: [],
  offerBackup: true,
  backupFormat: 'csv',
  scheduledBackups: 10,
  theme: 'auto',
}

export async function getSettings() {
  const settings = await chrome.storage.local.get(DEFAULTS)
  for (const p of settings.profiles) {
    if (p.range === '4w') p.range = '1mo'
    p.history ??= true
    p.cache ??= false
    p.siteData ??= false
  }
  return settings
}

export async function saveSettings(patch) {
  await chrome.storage.local.set(patch)
}

/** Changes the profile list as it is saved now, so an open popup and settings page cannot undo each other. */
export async function updateProfiles(change) {
  const { profiles } = await getSettings()
  const next = change(profiles)
  await saveSettings({ profiles: next })
  return next
}
