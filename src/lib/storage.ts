// What is saved. Everything stays in chrome.storage on this device.
import type { Due, Job, KeptSite, Profile, Run, Settings } from '@/types'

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

/** Calls the listener whenever this value is saved, also from another page. */
export function onSaved(key: 'keepList' | 'profiles' | 'runs', listener: () => unknown) {
  chrome.storage.local.onChanged.addListener((changes) => {
    if (changes[key]) listener()
  })
}

/** Changes the profile list as it is saved now, so an open popup and settings page cannot undo each other. */
export async function updateProfiles(change: (profiles: Profile[]) => Profile[]) {
  const { profiles } = await getSettings()
  const next = change(profiles)
  await saveSettings({ profiles: next })
  return next
}

/** Changes the keep list as it is saved now, so one settings tab cannot drop a site another tab added. */
export async function updateKeepList(change: (keepList: KeptSite[]) => KeptSite[]) {
  const { keepList } = await getSettings()
  const next = change(keepList)
  await saveSettings({ keepList: next })
  return next
}

const MAX_RUNS = 100

/** Scheduled cleans, newest first. */
export async function getRuns() {
  const { runs = [] } = await chrome.storage.local.get<{ runs?: Run[] }>('runs')
  return runs
}

export async function addRun(run: Run) {
  await chrome.storage.local.set({ runs: [run, ...(await getRuns())].slice(0, MAX_RUNS) })
}

export async function getDue() {
  const { due = {} } = await chrome.storage.local.get<{ due?: Due }>('due')
  return due
}

export const saveDue = (due: Due) => chrome.storage.local.set({ due })

async function getAllBackupIds() {
  const { backups = {} } = await chrome.storage.local.get<{ backups?: Record<string, number[]> }>('backups')
  return backups
}

/** Chrome's download ids of a profile's scheduled backups, newest first. */
export const getBackupIds = async (profileId: string) => (await getAllBackupIds())[profileId] ?? []

export async function saveBackupIds(profileId: string, ids: number[]) {
  await chrome.storage.local.set({ backups: { ...(await getAllBackupIds()), [profileId]: ids } })
}

/** The clean started from the popup, until its result has been seen or Chrome closes. */
export async function getJob() {
  return (await chrome.storage.session.get<{ job?: Job }>('job')).job
}

export const saveJob = (job: Job) => chrome.storage.session.set({ job })
export const clearJob = () => chrome.storage.session.remove('job')

export function onJobChange(listener: (job?: Job) => void) {
  chrome.storage.session.onChanged.addListener((changes) => {
    if (changes.job) listener(changes.job.newValue as Job | undefined)
  })
}
