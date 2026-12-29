// Settings live in chrome.storage.local, so they never leave this device.
const DEFAULTS = { keepList: [], profiles: [], offerBackup: true, backupFormat: 'csv', theme: 'auto' };

export const getSettings = () => chrome.storage.local.get(DEFAULTS);

export async function saveSettings(patch) {
  await chrome.storage.local.set(patch);
}
