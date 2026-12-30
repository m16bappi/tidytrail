// The table of recent scheduled cleans.
import type { Run } from '@/types'
import { describeMoment } from '@/lib/schedule'
import { getRuns, onSaved } from '@/lib/storage'
import { $, el, showFileButton } from '@/lib/ui'
import { describeResult, capital } from '@/lib/text'

const SHORT = 10
const NO_BACKUP: Partial<Record<Run['result'], string>> = {
  empty: 'None needed',
  'no-backup': "Couldn't save",
  failed: 'None',
}
let allRuns = false

export async function drawRuns() {
  const runs = await getRuns()
  const files = new Map((await chrome.downloads.search({})).map((d) => [d.id, d.exists]))
  $('runs-table').hidden = !runs.length
  $('no-runs').hidden = runs.length > 0
  $('more-runs').hidden = allRuns || runs.length <= SHORT
  $('run-rows').replaceChildren(
    ...runs.slice(0, allRuns ? undefined : SHORT).map((r) => {
      const result = {
        done: describeResult(r),
        empty: 'Nothing to clear',
        'no-backup': 'Skipped, nothing cleared',
        failed: 'Something went wrong',
      }[r.result]
      const { file } = r
      let backup: Node | string = NO_BACKUP[r.result] ?? (r.deleted ? 'Off' : 'None needed')
      if (file && files.get(file.id)) {
        const button = showFileButton(file)
        button.classList.add('min-h-8', 'p-0')
        backup = button
      } else if (file) backup = 'Removed'
      return el(
        'tr',
        {},
        el('th', { scope: 'row', textContent: capital(describeMoment(r.at)) }),
        el('td', { textContent: r.profile }),
        el('td', {
          textContent: result,
          className: r.result === 'no-backup' || r.result === 'failed' ? 'font-semibold text-clear' : '',
        }),
        el('td', { textContent: r.kept.toLocaleString() }),
        el('td', {}, backup),
      )
    }),
  )
}
$('more-runs').onclick = () => {
  allRuns = true
  drawRuns()
}

onSaved('runs', drawRuns)
