import type { Settings, Visit } from '@/types'

type Page = Pick<Visit, 'url' | 'time'>

function storageArea(data: Record<string, unknown>) {
  return {
    async get(query: string | Record<string, unknown>) {
      const defaults = typeof query === 'string' ? {} : query
      const keys = typeof query === 'string' ? [query] : Object.keys(query)
      const saved = keys.filter((key) => key in data).map((key) => [key, data[key]])
      return structuredClone({ ...defaults, ...Object.fromEntries(saved) })
    },
    async set(patch: Record<string, unknown>) {
      Object.assign(data, structuredClone(patch))
    },
  }
}

/** Replaces the global chrome with one that keeps everything in memory. Call it at the start of each test. */
export function fakeChrome(pages: Page[] = [], settings: Partial<Settings> = {}) {
  const local: Record<string, unknown> = structuredClone(settings)
  const state = {
    visits: [...pages],
    local,
    /** What happened, in order. */
    log: [] as string[],
    cleared: [] as { options: chrome.browsingData.RemovalOptions; types: chrome.browsingData.DataTypeSet }[],
    /** The text of each backup file. */
    backups: [] as string[],
    alarm: null as number | null,
    downloadsFail: false,
    downloads: [] as {
      id: number
      filename: string
      byExtensionId: string
      exists: boolean
      state: string
      error?: string
    }[],
  }
  const remove = (gone: (visit: Page) => boolean) => {
    state.log.push('delete')
    state.visits = state.visits.filter((visit) => !gone(visit))
  }
  const api = {
    history: {
      async search({ startTime = 0, endTime = Infinity }) {
        const found = state.visits.filter((v) => v.time >= startTime && v.time <= endTime)
        return [...new Set(found.map((v) => v.url))].map((url) => ({ url, title: url }))
      },
      getVisits: async ({ url }: { url: string }) =>
        state.visits.filter((v) => v.url === url).map((v) => ({ visitTime: v.time })),
      deleteUrl: async ({ url }: { url: string }) => remove((v) => v.url === url),
      // Like Chrome, this removes every page visited in the range.
      deleteRange: async ({ startTime, endTime }: { startTime: number; endTime: number }) =>
        remove((v) => v.time >= startTime && v.time < endTime),
    },
    browsingData: {
      async remove(options: chrome.browsingData.RemovalOptions, types: chrome.browsingData.DataTypeSet) {
        state.cleared.push({ options, types })
      },
    },
    downloads: {
      async download({ filename }: { filename: string }) {
        state.log.push('backup')
        const id = state.downloads.length + 1
        const failed = state.downloadsFail
        state.downloads.push({
          id,
          filename: `/Downloads/${filename}`,
          byExtensionId: 'tidytrail',
          exists: !failed,
          state: failed ? 'interrupted' : 'complete',
          error: failed ? 'FILE_NO_SPACE' : undefined,
        })
        return id
      },
      search: async ({ id }: { id: number }) => state.downloads.filter((d) => d.id === id),
      async removeFile(id: number) {
        for (const d of state.downloads) if (d.id === id) d.exists = false
      },
      onChanged: { addListener() {}, removeListener() {} },
    },
    offscreen: { hasDocument: async () => false, createDocument: async () => {}, closeDocument: async () => {} },
    runtime: {
      id: 'tidytrail',
      getURL: (path: string) => path,
      getPlatformInfo: async () => {},
      /** Only the hidden page that makes the backup file is ever connected to. */
      connect() {
        const pieces: string[] = []
        let answer: (url: string) => void = () => {}
        return {
          onMessage: { addListener: (listener: typeof answer) => (answer = listener) },
          onDisconnect: { addListener() {} },
          disconnect() {},
          postMessage(packet: { piece?: string }) {
            if (packet.piece !== undefined) return pieces.push(packet.piece)
            state.backups.push(pieces.join(''))
            answer('blob:backup')
          },
        }
      },
    },
    alarms: {
      async create(_name: string, { when }: { when: number }) {
        state.alarm = when
      },
      async clear() {
        state.alarm = null
      },
    },
    notifications: {
      async create(_id: string, { message }: { message: string }) {
        state.log.push(`notify: ${message}`)
      },
    },
    storage: { local: storageArea(local), session: storageArea({}) },
  }
  globalThis.chrome = api as unknown as typeof chrome
  return state
}
