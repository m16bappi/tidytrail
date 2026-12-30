// One clean at a time: save the backup, delete the visits, then clear cached files and site data.
import { clearExtras } from '@/lib/extras'
import { backupProblem } from '@/lib/text'
import { deleteVisits } from '@/lib/history'
import { backupName, toBackup } from '@/lib/backup'
import { getSettings, saveJob } from '@/lib/storage'
import type { BackupFile, CleanMessage, CreateFileMessage, Extras, ExtrasRequest, Job, Visit } from '@/types'

interface CleanOptions {
  visits: Visit[]
  backup: boolean
  /** Null clears history only. */
  extras: ExtrasRequest | null
  /** A folder inside Downloads. Without it, Chrome may ask where to save the backup. */
  folder?: string
  onBackup?: (file: BackupFile) => unknown
  onProgress?: (deleted: number) => unknown
  onExtras?: (deleted: number) => unknown
}

/** noBackup says why the backup failed, and that nothing was touched. */
type CleanResult = { noBackup: string } | ({ noBackup?: undefined; deleted: number; file: BackupFile | null } & Extras)

let queue: Promise<unknown> = Promise.resolve()

/** Runs jobs one after another, so a scheduled clean and a manual one never overlap. */
export function inTurn<T>(job: () => Promise<T>) {
  const result = queue.then(job)
  queue = result.catch(() => {})
  return result
}

export async function clean({
  visits,
  backup,
  extras,
  folder,
  onBackup,
  onProgress,
  onExtras,
}: CleanOptions): Promise<CleanResult> {
  let file: BackupFile | null = null
  if (backup && visits.length) {
    try {
      file = await saveBackup(visits, folder)
    } catch (error) {
      return { noBackup: backupProblem(error instanceof Error ? error.message : String(error)) }
    }
    await onBackup?.(file)
  }
  const { keepList } = await getSettings()
  const deleted = visits.length ? await deleteVisits(visits, keepList, onProgress) : 0
  let cleared = { cache: false, siteData: false }
  if (extras) {
    await onExtras?.(deleted)
    // The addresses just deleted from history are passed on, because they name the subdomains to clear.
    cleared = await clearExtras({ ...extras, keepList, urls: visits.map((v) => v.url) })
  }
  return { deleted, file, ...cleared }
}

let running = false

/**
 * Starts the clean the popup asked for, and saves its progress for the popup to show.
 * Resolves once it has started, not once it is done. False when another one is still running.
 */
export async function startJob({ visits, backup, extras, info }: CleanMessage) {
  if (running) return false
  running = true
  let job: Job = {
    ...info,
    phase: !visits.length ? 'extras' : backup ? 'backup' : 'deleting',
    total: visits.length,
    deleted: 0,
    updated: Date.now(),
    cache: Boolean(extras?.cache),
    siteData: Boolean(extras?.siteData),
  }
  const save = (patch: Partial<Job>) => {
    job = { ...job, ...patch, updated: Date.now() }
    return saveJob(job)
  }
  // Regular activity keeps Chrome from stopping this worker, and tells the popup it is alive.
  const heartbeat = setInterval(() => save({}), 10_000)
  const finish = () => {
    clearInterval(heartbeat)
    running = false
  }
  try {
    await save({}) // before the popup hears back, so it never sees an old job
  } catch (error) {
    finish()
    throw error
  }
  inTurn(async () => {
    const done = await clean({
      visits,
      backup,
      extras,
      onBackup: (file) => save({ phase: 'deleting', file }),
      onProgress: (deleted) => save({ deleted }),
      onExtras: (deleted) => save({ phase: 'extras', deleted }),
    })
    await save(
      done.noBackup !== undefined
        ? { phase: 'no-backup', error: done.noBackup }
        : { phase: 'done', deleted: done.deleted, cache: done.cache, siteData: done.siteData },
    )
  })
    .catch((error) => save({ phase: 'failed', error: String(error?.message ?? error) }))
    .finally(finish)
  return true
}

/** Resolves only once the file is fully on disk. Throws if it was cancelled or failed. */
async function saveBackup(visits: Visit[], folder?: string): Promise<BackupFile> {
  const { backupFormat } = await getSettings()
  const { text, type } = toBackup(visits, backupFormat)
  try {
    if (!(await chrome.offscreen.hasDocument())) {
      await chrome.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['BLOBS'],
        justification: 'Create the history backup file before anything is deleted.',
      })
    }
    const message: CreateFileMessage = { type: 'create-file', text, mime: type }
    const url: string = await chrome.runtime.sendMessage(message)
    const name = backupName(new Date(), backupFormat)
    // A scheduled clean has nobody there to answer a "save as" window.
    const options = folder ? { filename: `${folder}/${name}`, saveAs: false } : { filename: name }
    const id = await chrome.downloads.download({ url, ...options })
    const item = await downloadFinished(id)
    return { id, name: item.filename.split(/[\\/]/).pop() ?? name }
  } finally {
    await chrome.offscreen.closeDocument().catch(() => {})
  }
}

function downloadFinished(id: number) {
  return new Promise<chrome.downloads.DownloadItem>((resolve, reject) => {
    const check = async () => {
      const [item] = await chrome.downloads.search({ id })
      if (item?.state === 'in_progress') return
      chrome.downloads.onChanged.removeListener(check)
      if (item?.state === 'complete') resolve(item)
      else reject(new Error(item?.error ?? 'the download is gone'))
    }
    chrome.downloads.onChanged.addListener(check)
    check()
  })
}
