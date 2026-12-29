// Runs saved profiles on their schedules.
import { clean, inTurn } from './clean.js'
import { allowedExtras } from './extras.js'
import { scan } from './history.js'
import { rangeBounds } from './match.js'
import { describeResult } from './profiles.js'
import { nextRun } from './schedule.js'
import { getSettings } from './settings.js'

const ALARM = 'next-clean'
const MAX_RUNS = 100

const active = (p) => p.schedule?.on
const timing = ({ freq, days, time }) => JSON.stringify([freq, freq === 'days' ? days : 0, freq === 'hour' ? 0 : time])

/**
 * Runs whatever is due, then sets one alarm for the next run.
 * Due times are saved, so a run missed while Chrome was closed happens once at the next start.
 */
export function runDue() {
  return inTurn(async () => {
    const { due: saved = {} } = await chrome.storage.local.get('due')
    const { profiles } = await getSettings()
    const due = {}
    for (const p of profiles.filter(active)) {
      const key = timing(p.schedule)
      const known = saved[p.id]?.key === key ? saved[p.id].at : null
      if (known && known <= Date.now()) await runProfile(p, known)
      const at = known && known > Date.now() ? known : nextRun(p.schedule, Date.now())
      if (at) due[p.id] = { key, at }
      await chrome.storage.local.set({ due: { ...saved, ...due } })
    }
    await chrome.storage.local.set({ due })
    const times = Object.values(due).map((d) => d.at)
    if (times.length) await chrome.alarms.create(ALARM, { when: Math.min(...times) })
    else await chrome.alarms.clear(ALARM)
  })
}

export function runOnOpen() {
  return inTurn(async () => {
    const { profiles } = await getSettings()
    for (const p of profiles) if (active(p) && p.schedule.freq === 'open') await runProfile(p, Date.now())
  })
}

/** A late run reaches back from when it should have run, so the delay leaves no gap. */
async function runProfile(profile, dueAt) {
  const heartbeat = setInterval(() => chrome.runtime.getPlatformInfo(), 20_000)
  const run = {
    at: Date.now(),
    profileId: profile.id,
    profile: profile.name,
    deleted: 0,
    kept: 0,
    cache: false,
    siteData: false,
    file: null,
  }
  try {
    const { keepList } = await getSettings()
    const bounds = { start: rangeBounds(profile.range, dueAt).start, end: Date.now() }
    const found = profile.history ? await scan(profile, bounds, keepList) : { visits: [], kept: 0 }
    run.kept = found.kept
    const visits = found.visits.filter((v) => !v.kept)
    const { cache, siteData } = allowedExtras(
      { query: profile, range: profile.range, cache: profile.cache, siteData: profile.siteData },
      keepList,
    )
    const extras = cache || siteData ? { query: profile, since: bounds.start, cache, siteData } : null
    if (!visits.length && !extras) run.result = 'empty'
    else {
      const done = await clean({ visits, backup: profile.schedule.backup, extras, folder: 'TidyTrail' })
      if (done.noBackup) run.result = 'no-backup'
      else
        Object.assign(run, {
          result: 'done',
          deleted: done.deleted,
          cache: done.cache,
          siteData: done.siteData,
          file: done.file,
        })
    }
  } catch (error) {
    console.error(error)
    run.result = 'failed'
  } finally {
    clearInterval(heartbeat)
  }
  await saveRun(run)
  if (run.file) await removeOldBackups(profile.id, run.file.id)
  if (profile.schedule.notify && run.result !== 'empty') await notify(run)
}

/** Keeps counts only. The pages themselves are never written here. */
async function saveRun(run) {
  const { runs = [] } = await chrome.storage.local.get('runs')
  await chrome.storage.local.set({ runs: [run, ...runs].slice(0, MAX_RUNS) })
}

async function removeOldBackups(profileId, newest) {
  const { scheduledBackups } = await getSettings()
  const { backups = {} } = await chrome.storage.local.get('backups')
  const ids = [newest, ...(backups[profileId] ?? [])]
  const keep = scheduledBackups || ids.length // 0 means keep all
  for (const id of ids.slice(keep)) {
    const [item] = await chrome.downloads.search({ id })
    if (item?.byExtensionId === chrome.runtime.id && item.exists) await chrome.downloads.removeFile(id).catch(() => {})
  }
  await chrome.storage.local.set({ backups: { ...backups, [profileId]: ids.slice(0, keep) } })
}

async function notify(run) {
  const message = {
    done: `${describeResult(run)}${run.kept ? `, ${run.kept.toLocaleString()} kept` : ''}.`,
    'no-backup': "Nothing was cleared, because the backup couldn't be saved.",
    failed: 'Something went wrong. TidyTrail will try again at the next run.',
  }[run.result]
  await chrome.notifications
    .create(`run-${run.at}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/128.png'),
      title: `TidyTrail: ${run.profile}`,
      message,
    })
    .catch(() => {})
}
