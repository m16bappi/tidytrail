// When a schedule runs. No Chrome APIs here, so it can be unit tested.
// A schedule is { freq: 'hour' | 'day' | 'days' | 'open', days: [0-6, Monday is 0], time: 'HH:MM', backup, notify, on }.
import { RANGES } from './match.js';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const newSchedule = () => ({ freq: 'day', days: [0], time: '18:00', backup: true, notify: true, on: true });

const weekday = (date) => (date.getDay() + 6) % 7;
const daysOf = (s) => (s.freq === 'day' ? [0, 1, 2, 3, 4, 5, 6] : s.days);

/** The first run after the given moment, in ms. Null when it does not follow the clock. */
export function nextRun(s, after) {
  if (s.freq === 'hour') {
    const d = new Date(after);
    d.setMinutes(60, 0, 0);
    return d.getTime();
  }
  if (s.freq !== 'day' && s.freq !== 'days') return null;
  const [hour, minute] = s.time.split(':').map(Number);
  const now = new Date(after);
  for (let i = 0; i <= 7; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, minute);
    if (d.getTime() > after && daysOf(s).includes(weekday(d))) return d.getTime();
  }
  return null;
}

/** The longest wait between two runs, in hours. Zero when it cannot be known. */
export function longestGap(s) {
  if (s.freq === 'hour') return 1;
  if (s.freq === 'open') return 0;
  const days = [...daysOf(s)].sort((a, b) => a - b);
  return 24 * Math.max(...days.map((d, i) => (i + 1 < days.length ? days[i + 1] - d : days[0] + 7 - d)));
}

/** A longer range to suggest when visits between two runs would be missed, or null when none are. */
export function betterRange(s, range) {
  const hours = (r) => (r === '1mo' ? 28 * 24 : RANGES[r].ms / 3600e3);
  const gap = longestGap(s);
  return hours(range) >= gap ? null : ['1h', '24h', '7d'].find((r) => hours(r) >= gap);
}

const clock = (time) => new Date(`2000-01-01T${time}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** "Mon and Fri at 18:00" */
export function describeSchedule(s) {
  if (!s) return 'No schedule';
  if (s.freq === 'hour') return 'Every hour';
  if (s.freq === 'open') return 'When Chrome opens';
  if (daysOf(s).length === 7) return `Every day at ${clock(s.time)}`;
  const names = [...s.days].sort((a, b) => a - b).map((d) => DAYS[d].slice(0, 3));
  return `${names.join(', ').replace(/, (\w+)$/, ' and $1')} at ${clock(s.time)}`;
}

/** "today at 18:00", "yesterday at 09:15", "Fri 25 Dec at 18:00" */
export function describeMoment(ms, now = Date.now()) {
  const d = new Date(ms);
  const day = (offset) => {
    const x = new Date(now);
    x.setDate(x.getDate() + offset);
    return x.toDateString();
  };
  const name = { [day(-1)]: 'yesterday', [day(0)]: 'today', [day(1)]: 'tomorrow' }[d.toDateString()];
  const date = name ?? d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  return `${date} at ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}
