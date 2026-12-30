// When a schedule runs. No Chrome APIs here, so it can be unit tested.
import { RANGES } from '@/lib/match'
import type { RangeId, Schedule } from '@/types'

type Days = Pick<Schedule, 'freq' | 'days'>

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const newSchedule = (): Schedule => ({
  freq: 'day',
  days: [0],
  time: '18:00',
  backup: true,
  notify: true,
  on: true,
})

/** Whether a schedule needs a time of day. */
export const hasTime = (freq: string) => freq === 'day' || freq === 'days'

const weekday = (date: Date) => (date.getDay() + 6) % 7
const daysOf = (s: Days) => (s.freq === 'day' ? [0, 1, 2, 3, 4, 5, 6] : s.days)

/** The first run after the given moment, in ms. Null when it does not follow the clock. */
export function nextRun(s: Schedule, after: number) {
  if (s.freq === 'hour') {
    const d = new Date(after)
    d.setMinutes(60, 0, 0)
    return d.getTime()
  }
  if (!hasTime(s.freq)) return null
  const [hour, minute] = s.time.split(':').map(Number)
  const now = new Date(after)
  for (let i = 0; i <= 7; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, minute)
    if (d.getTime() > after && daysOf(s).includes(weekday(d))) return d.getTime()
  }
  return null
}

/** The longest wait between two runs, in hours. Zero when it cannot be known. */
export function longestGap(s: Days) {
  if (s.freq === 'hour') return 1
  if (s.freq === 'open') return 0
  const days = [...daysOf(s)].sort((a, b) => a - b)
  return 24 * Math.max(...days.map((d, i) => (i + 1 < days.length ? days[i + 1] - d : days[0] + 7 - d)))
}

/** A longer range to suggest when visits between two runs would be missed, or null when none are. */
export function betterRange(s: Days, range: RangeId) {
  const longer: RangeId[] = ['1h', '24h', '7d']
  const hours = (r: RangeId) => RANGES[r].ms / 3600e3
  const gap = longestGap(s)
  return hours(range) >= gap ? null : (longer.find((r) => hours(r) >= gap) ?? null)
}

const clock = (time: string) =>
  new Date(`2000-01-01T${time}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** "Mon and Fri at 18:00" */
export function describeSchedule(s: Schedule | null) {
  if (!s) return 'No schedule'
  if (s.freq === 'hour') return 'Every hour'
  if (s.freq === 'open') return 'When Chrome opens'
  if (daysOf(s).length === 7) return `Every day at ${clock(s.time)}`
  const names = [...s.days].sort((a, b) => a - b).map((d) => DAYS[d].slice(0, 3))
  return `${names.join(', ').replace(/, (\w+)$/, ' and $1')} at ${clock(s.time)}`
}

/** Shown wherever a schedule is set up. */
export const scheduleWarning = (signsOut: boolean) =>
  `Scheduled cleans delete without asking you first.${signsOut ? " You'll be signed out each time." : ''}`

/** "today at 18:00", "yesterday at 09:15", "Fri 25 Dec at 18:00" */
export function describeMoment(ms: number, now = Date.now()) {
  const d = new Date(ms)
  const day = (offset: number) => {
    const x = new Date(now)
    x.setDate(x.getDate() + offset)
    return x.toDateString()
  }
  const name = { [day(-1)]: 'yesterday', [day(0)]: 'today', [day(1)]: 'tomorrow' }[d.toDateString()]
  const date = name ?? d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
  return `${date} at ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}
