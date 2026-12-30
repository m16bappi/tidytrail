// Dates and times: how they are shown, and how date inputs write them. No Chrome APIs here.
export const HOUR = 3600e3

/** The local date as "2026-01-05", the format date inputs use. */
export function isoDay(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Midnight at the start of "2026-01-05", or null when that is not a date. */
export function parseDay(ymd = '') {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null
}

/** "2026-01-05" as a short date in the reader's own format */
export const shortDay = (ymd?: string) => parseDay(ymd)?.toLocaleDateString() ?? ''

const timeOfDay = (date: Date) => date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** "18:00" in the reader's own format */
export const clock = (time: string) => timeOfDay(new Date(`2000-01-01T${time}`))

/** Always two digits for the hour, so times line up in a list. */
export const listTime = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

function nearDay(date: Date, now: number) {
  const day = (offset: number) => {
    const d = new Date(now)
    d.setDate(d.getDate() + offset)
    return d.toDateString()
  }
  if (date.toDateString() === day(0)) return 'today'
  if (date.toDateString() === day(-1)) return 'yesterday'
  return date.toDateString() === day(1) ? 'tomorrow' : null
}

/** "today at 18:00", "yesterday at 09:15", "Fri 25 Dec at 18:00" */
export function describeMoment(ms: number, now = Date.now()) {
  const d = new Date(ms)
  const date = nearDay(d, now) ?? d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
  return `${date} at ${timeOfDay(d)}`
}

/** "Today", "Yesterday", "Friday, December 25, 2026" */
export function dayName(ms: number, now = Date.now()) {
  const d = new Date(ms)
  const near = nearDay(d, now)
  if (near) return { yesterday: 'Yesterday', today: 'Today', tomorrow: 'Tomorrow' }[near]
  return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}
