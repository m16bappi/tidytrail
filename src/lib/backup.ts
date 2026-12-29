// Turns visits into a file. No Chrome APIs here.
import type { BackupFormat, Visit } from '@/lib/types'

function csvCell(value: string) {
  let text = value
  // Page titles come from websites. A leading = + - @ could run as a formula in a spreadsheet.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export function toBackup(visits: Visit[], format: BackupFormat) {
  const rows = visits.map((v) => ({ visited_at: new Date(v.time).toISOString(), title: v.title, url: v.url }))
  if (format === 'json') {
    return { type: 'application/json', text: JSON.stringify({ app: 'TidyTrail', visits: rows }, null, 2) }
  }
  const lines = rows.map((r) => [r.visited_at, r.title, r.url].map(csvCell).join(','))
  // The byte order mark makes Excel read accents and other scripts correctly.
  return { type: 'text/csv', text: `\ufeffvisited_at,title,url\r\n${lines.join('\r\n')}\r\n` }
}

export function backupName(date: Date, format: BackupFormat) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `tidytrail-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.${format}`
}
