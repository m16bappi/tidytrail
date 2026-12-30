// Shapes shared by the popup, the settings page, the background script and what is saved in chrome.storage.

export type RangeId = '15m' | '1h' | '24h' | '7d' | '1mo' | 'ever'
/** 'dates' also needs a first and last day, so it is never saved in a profile. */
export type FormRange = RangeId | 'dates'

/** Start is included, end is not. In ms. */
export interface Bounds {
  start: number
  end: number
}

export type Query = { scope: 'all' } | { scope: 'sites'; hosts: string[] } | { scope: 'keyword'; keyword: string }

export interface Extras {
  cache: boolean
  siteData: boolean
}

/** What to clear, from the form or from a saved profile. */
export interface Target extends Extras {
  query: Query
  range: FormRange
  /** The first and last day, only used when range is 'dates'. */
  from?: string
  to?: string
  history: boolean
}

export interface ExtrasRequest extends Extras {
  query: Query
  since: number
}

export interface KeptSite {
  host: string
  subdomains: boolean
}

export interface Schedule {
  freq: 'hour' | 'day' | 'days' | 'open'
  /** 0 is Monday. Only used when freq is 'days'. */
  days: number[]
  /** HH:MM, on a 24 hour clock. */
  time: string
  backup: boolean
  notify: boolean
  on: boolean
}

export type Profile = Query &
  Extras & {
    id: string
    name: string
    range: RangeId
    history: boolean
    schedule: Schedule | null
  }

export type BackupFormat = 'csv' | 'json'
export type Theme = 'auto' | 'light' | 'dark'

export interface Settings {
  keepList: KeptSite[]
  profiles: Profile[]
  offerBackup: boolean
  backupFormat: BackupFormat
  /** How many to keep for each profile. 0 keeps all. */
  scheduledBackups: number
  theme: Theme
}

export interface Visit {
  url: string
  title: string
  time: number
}

export interface FoundVisit extends Visit {
  /** Protected by the keep list. */
  kept: boolean
}

export interface Found {
  visits: FoundVisit[]
  kept: number
  toClear: number
}

export interface BackupFile {
  /** Chrome's download id. */
  id: number
  name: string
}

/** What the popup knows about a clean, and shows again with the result. */
export interface JobInfo {
  about: string
  history: boolean
  kept: number
  left: number
}

/** A clean started from the popup, saved in chrome.storage.session. */
export interface Job extends JobInfo, Extras {
  phase: 'backup' | 'deleting' | 'extras' | 'done' | 'no-backup' | 'failed'
  total: number
  deleted: number
  updated: number
  file?: BackupFile
  /** Why the phase is 'no-backup' or 'failed'. */
  error?: string
}

/** The record of one scheduled clean. Counts only, never the pages. */
export interface Run extends Extras {
  at: number
  profileId: string
  profile: string
  result: 'done' | 'empty' | 'no-backup' | 'failed'
  deleted: number
  kept: number
  file: BackupFile | null
}

/** When each profile runs next, by profile id. The key changes when its schedule does. */
export type Due = Record<string, { key: string; at: number }>

export interface CleanMessage {
  type: 'clean'
  visits: Visit[]
  backup: boolean
  extras: ExtrasRequest | null
  info: JobInfo
}

/** Asks the offscreen page for a file URL. */
export interface CreateFileMessage {
  type: 'create-file'
  text: string
  mime: string
}

export type Message = CleanMessage | CreateFileMessage
