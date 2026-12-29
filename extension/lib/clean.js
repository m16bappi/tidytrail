// One clean at a time: save the backup, then delete.
import { backupName, toBackup } from './backup.js';
import { deleteVisits } from './history.js';
import { getSettings } from './settings.js';

let queue = Promise.resolve();

/** Runs jobs one after another, so a scheduled clean and a manual one never overlap. */
export function inTurn(job) {
  const result = queue.then(job);
  queue = result.catch(() => {});
  return result;
}

/** Returns { deleted, file }, or { noBackup: true } when the backup failed and nothing was deleted. */
export async function clean({ visits, backup, folder, onBackup, onProgress }) {
  let file = null;
  if (backup) {
    file = await saveBackup(visits, folder);
    if (!file) return { noBackup: true };
    await onBackup?.(file);
  }
  const { keepList } = await getSettings();
  return { deleted: await deleteVisits(visits, keepList, onProgress), file };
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
