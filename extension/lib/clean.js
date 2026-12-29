// One clean at a time: save the backup, delete the visits, then clear cached files and site data.
import { backupName, toBackup } from './backup.js';
import { clearExtras } from './extras.js';
import { deleteVisits } from './history.js';
import { getSettings } from './settings.js';

let queue = Promise.resolve();

/** Runs jobs one after another, so a scheduled clean and a manual one never overlap. */
export function inTurn(job) {
  const result = queue.then(job);
  queue = result.catch(() => {});
  return result;
}

/**
 * extras is { query, since, cache, siteData }, or null to clear history only.
 * Returns { deleted, file, cache, siteData }, or { noBackup: true } when the backup failed and nothing was touched.
 */
export async function clean({ visits, backup, extras, folder, onBackup, onProgress, onExtras }) {
  let file = null;
  if (backup && visits.length) {
    file = await saveBackup(visits, folder);
    if (!file) return { noBackup: true };
    await onBackup?.(file);
  }
  const { keepList } = await getSettings();
  const deleted = visits.length ? await deleteVisits(visits, keepList, onProgress) : 0;
  let cleared = { cache: false, siteData: false };
  if (extras) {
    await onExtras?.(deleted);
    // The addresses just deleted from history are passed on, because they name the subdomains to clear.
    cleared = await clearExtras({ ...extras, keepList, urls: visits.map((v) => v.url) });
  }
  return { deleted, file, ...cleared };
}

/** Resolves only once the file is fully on disk. Returns null if it was cancelled or failed. */
async function saveBackup(visits, folder) {
  const { backupFormat } = await getSettings();
  const { text, type } = toBackup(visits, backupFormat);
  try {
    if (!(await chrome.offscreen.hasDocument())) {
      await chrome.offscreen.createDocument({
        url: 'offscreen/offscreen.html',
        reasons: ['BLOBS'],
        justification: 'Create the history backup file before anything is deleted.',
      });
    }
    const url = await chrome.runtime.sendMessage({ target: 'offscreen', text, type });
    const name = backupName(new Date(), backupFormat);
    // A scheduled clean has nobody there to answer a "save as" window.
    const options = folder ? { filename: `${folder}/${name}`, saveAs: false } : { filename: name };
    const id = await chrome.downloads.download({ url, ...options });
    const item = await downloadFinished(id);
    return item && { id, name: item.filename.split(/[\\/]/).pop() };
  } catch {
    return null;
  } finally {
    await chrome.offscreen.closeDocument().catch(() => {});
  }
}

function downloadFinished(id) {
  return new Promise((resolve) => {
    const check = async () => {
      const [item] = await chrome.downloads.search({ id });
      if (item?.state === 'in_progress') return;
      chrome.downloads.onChanged.removeListener(check);
      resolve(item?.state === 'complete' ? item : null);
    };
    chrome.downloads.onChanged.addListener(check);
    check();
  });
}
