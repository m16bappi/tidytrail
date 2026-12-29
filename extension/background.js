// Deletion runs here, not in the popup, so closing the popup cannot stop it halfway.
import { backupName, toBackup } from './lib/backup.js';
import { deleteVisits } from './lib/history.js';
import { getSettings } from './lib/settings.js';

let running = false;

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.type !== 'clean') return;
  if (running) {
    reply({ started: false });
    return;
  }
  running = true;
  // Save the state before replying, so the popup never sees an old job.
  let job = { ...msg.info, phase: msg.backup ? 'backup' : 'deleting', total: msg.visits.length, deleted: 0 };
  const save = (patch) => {
    job = { ...job, ...patch, updated: Date.now() };
    return chrome.storage.session.set({ job });
  };
  save({})
    .then(() => reply({ started: true }))
    .then(() => run(msg, save))
    .catch((error) => save({ phase: 'failed', error: String(error?.message ?? error) }))
    .finally(() => {
      running = false;
    });
  return true;
});

async function run({ visits, backup }, save) {
  // Regular activity keeps Chrome from stopping this worker, and tells the popup it is alive.
  const heartbeat = setInterval(() => save({}), 10_000);
  try {
    if (backup) {
      const file = await saveBackup(visits);
      if (!file) return await save({ phase: 'no-backup' });
      await save({ phase: 'deleting', file });
    }
    const { keepList } = await getSettings();
    const deleted = await deleteVisits(visits, keepList, (n) => save({ deleted: n }));
    await save({ phase: 'done', deleted });
  } finally {
    clearInterval(heartbeat);
  }
}

/** Resolves only once the file is fully on disk. Returns null if it was cancelled or failed. */
async function saveBackup(visits) {
  const { backupFormat } = await getSettings();
  const { text, type } = toBackup(visits, backupFormat);
  if (!(await chrome.offscreen.hasDocument())) {
    await chrome.offscreen.createDocument({
      url: 'offscreen/offscreen.html',
      reasons: ['BLOBS'],
      justification: 'Create the history backup file before anything is deleted.',
    });
  }
  try {
    const url = await chrome.runtime.sendMessage({ target: 'offscreen', text, type });
    const id = await chrome.downloads.download({ url, filename: backupName(new Date(), backupFormat) });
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
