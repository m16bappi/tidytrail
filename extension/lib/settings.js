// Settings live in chrome.storage.local, so they never leave this device.
const DEFAULTS = { keepList: [], profiles: [], offerBackup: true, backupFormat: 'csv', theme: 'auto' };

export async function getSettings() {
  const settings = await chrome.storage.local.get(DEFAULTS);
  for (const p of settings.profiles) if (p.range === '4w') p.range = '1mo';
  return settings;
}

export async function saveSettings(patch) {
  await chrome.storage.local.set(patch);
}
