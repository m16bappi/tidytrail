// What a clean would delete, before it starts.
import { getJob } from '@/lib/storage'
import { rangeBounds } from '@/lib/match'
import { settings } from '@/lib/preferences'
import { $, buttonById, el, inputById } from '@/lib/ui'
import { extrasName, plural, shortExtras } from '@/lib/text'
import { drawJob, problem } from '@/entrypoints/popup/progress'
import { backToTabs, show } from '@/entrypoints/popup/navigation'
import type { CleanMessage, FoundVisit, Profile } from '@/lib/types'
import type { Choices, Selection } from '@/entrypoints/popup/choices'
import { about, describeRange, formOf, search } from '@/entrypoints/popup/choices'

const PAGE = 200

let current: Selection | null = null
let goBack = backToTabs
let unticked = new Set<FoundVisit>()

/** Finds what a saved profile would clear, then shows it. */
export async function openProfile(p: Profile, back: () => void) {
  const form = formOf(p)
  const found = await search(form)
  if (found) openPreview({ ...form, found }, back)
}

export function openPreview(selection: Selection, back: () => void) {
  current = selection
  goBack = back
  const { found, query } = current
  const { cache, siteData } = current
  if (!found.toClear && (cache || siteData)) {
    $('confirm-title').textContent = `Clear ${extrasName(current)}?`
    $('confirm-about').textContent = about(current)
    const one = query.scope !== 'all'
    const facts = {
      none: current.history,
      out: siteData,
      domain: siteData && one,
      since: siteData && current.range !== 'ever',
      in: !siteData,
      own: cache && one,
      size: cache,
    }
    for (const [id, on] of Object.entries(facts)) $(`f-${id}`).hidden = !on
    $('f-out-title').textContent = current.range === 'ever' ? "You'll be signed out" : 'You may be signed out'
    return show('confirm')
  }
  if (!found.toClear) {
    $('empty-title').textContent = found.kept ? 'Nothing to delete' : 'No visits to clear'
    $('empty-about').textContent = found.kept
      ? `All ${plural(found.kept)} that matched are on your keep list.`
      : `No visits found for ${query.scope === 'all' ? 'any website' : query.name} in ${describeRange(current)}.`
    $('search-ever').hidden = current.range === 'ever'
    return show('empty')
  }
  unticked = new Set()
  $('preview-about').textContent = about(current)
  $('preview-about').title = about(current)
  $('backup-row').hidden = !settings.offerBackup
  $('extras-too').hidden = !cache && !siteData
  $('extras-name').textContent = `Also clears ${extrasName(current)}`
  $('extras-where').textContent = !siteData
    ? about(current)
    : current.range === 'ever'
      ? "You'll be signed out"
      : 'You may be signed out. Older cookies stay.'
  $('list').replaceChildren()
  $('list').scrollTop = 0
  addRows(0)
  drawSelection()
  show('preview')
}

const shield =
  '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M6 1.2l4 1.4v3c0 2.4-1.6 4.2-4 5.2-2.4-1-4-2.8-4-5.2v-3z"/></svg>'

// The dotted line is the trail that joins the visits.
const ROW_CLASS =
  'relative flex min-h-12.5 items-center gap-3 pr-1.5 before:absolute before:inset-y-0 before:left-2 before:border-l-3 before:border-dotted before:border-line'

// Titles and addresses come from websites, so they are only ever set as text, never as HTML.
function addRows(start: number) {
  if (!current) return
  const { visits } = current.found
  const end = Math.min(start + PAGE, visits.length)
  const nodes: HTMLElement[] = []
  for (let i = start; i < end; i++) {
    const v = visits[i]
    if (i === 0 || dayName(visits[i - 1].time) !== dayName(v.time))
      nodes.push(
        el('div', {
          className: 'relative bg-page pt-1.5 pb-0.5 text-[12px] font-semibold text-muted',
          textContent: dayName(v.time),
        }),
      )
    const address = v.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
    const text = el(
      'span',
      { className: 'min-w-0 flex-1' },
      el('span', { className: 'block truncate font-medium', textContent: v.title || address }),
      el('span', { className: 'block truncate text-xs text-muted', textContent: address, title: v.url }),
    )
    if (v.kept) {
      nodes.push(
        el(
          'div',
          { className: ROW_CLASS },
          el('span', {
            className: 'relative grid size-5 flex-none place-items-center rounded-full bg-keep text-on-fill',
            innerHTML: shield,
          }),
          text,
          el('span', {
            className: 'rounded-[6px] bg-keep-soft px-2 py-0.5 text-[12px] font-semibold text-keep',
            textContent: 'Kept',
          }),
        ),
      )
      continue
    }
    const box = el('input', { type: 'checkbox', className: 'relative accent-clear', checked: !unticked.has(v) })
    box.onchange = () => {
      if (box.checked) unticked.delete(v)
      else unticked.add(v)
      drawSelection()
    }
    const time = new Date(v.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    nodes.push(
      el(
        'label',
        { className: ROW_CLASS },
        box,
        text,
        el('span', { className: 'text-[12px] text-muted', textContent: time }),
      ),
    )
  }
  if (end < visits.length) {
    const more = el('button', {
      type: 'button',
      id: 'more',
      className: 'link w-full',
      textContent: `Show more (${(visits.length - end).toLocaleString()} left)`,
    })
    more.onclick = () => {
      more.remove()
      addRows(end)
    }
    nodes.push(more)
  }
  $('list').append(...nodes)
}

function drawSelection() {
  if (!current) return
  const n = current.found.toClear - unticked.size
  $('preview-title').textContent =
    n === 0 ? 'Nothing selected' : n === 1 ? 'Delete this visit?' : `Delete these ${plural(n)}?`
  $('delete').textContent = !extrasName(current)
    ? `Delete ${plural(n)}`
    : current.cache && current.siteData
      ? n
        ? 'Delete and clear all'
        : 'Clear the rest'
      : `${n ? 'Delete and clear' : 'Clear only'} ${shortExtras(current)}`
  buttonById('delete').disabled = n === 0 && !extrasName(current)
  $('toggle-all').textContent = unticked.size ? 'Tick all' : 'Untick all'
}

$('toggle-all').onclick = () => {
  if (!current) return
  unticked = unticked.size ? new Set() : new Set(current.found.visits.filter((v) => !v.kept))
  for (const box of $('list').querySelectorAll('input')) box.checked = !unticked.size
  drawSelection()
}

async function start(button: HTMLButtonElement) {
  if (!current) return
  const bounds = rangeBounds(current.range, Date.now(), current.from, current.to)
  if (!bounds) return
  button.disabled = true
  const visits = current.found.visits
    .filter((v) => !v.kept && !unticked.has(v))
    .map(({ url, title, time }) => ({ url, title, time }))
  const { query, cache, siteData } = current
  const message: CleanMessage = {
    type: 'clean',
    visits,
    backup: settings.offerBackup && inputById('backup').checked,
    extras: cache || siteData ? { query, since: bounds.start, cache, siteData } : null,
    info: { about: about(current), history: current.history, kept: current.found.kept, left: unticked.size },
  }
  // The background script saves the job before it replies, so a saved job means the clean started.
  await chrome.runtime.sendMessage(message).catch(() => {})
  const job = await getJob()
  button.disabled = false
  if (job) drawJob(job)
  else problem('Cleaning did not start', 'Nothing was deleted. Try again.')
}
$('delete').onclick = () => start(buttonById('delete'))
$('clear-extras').onclick = () => {
  unticked = new Set()
  start(buttonById('clear-extras'))
}
$('see-size').onclick = () => {
  chrome.tabs.create({ url: 'chrome://settings/clearBrowserData' })
  window.close()
}

$('search-ever').onclick = async () => {
  if (!current) return
  const form: Choices = { ...current, range: 'ever' }
  const found = await search(form)
  if (found) openPreview({ ...form, found }, goBack)
}

for (const button of document.querySelectorAll<HTMLElement>('[data-back]')) button.onclick = () => goBack()

const dayName = (time: number) => {
  const day = new Date(time).toDateString()
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (day === new Date().toDateString()) return 'Today'
  if (day === yesterday.toDateString()) return 'Yesterday'
  return new Date(time).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}
