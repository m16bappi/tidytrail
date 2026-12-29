// Progress of a clean, and what it did.
import { $, el } from '@/lib/dom'
import { ExtrasName, extrasName } from '@/lib/extras'
import { plural } from '@/lib/profiles'
import type { Job } from '@/lib/types'
import { openTab, show } from '@/entrypoints/popup/screens'

const STALE = 45_000 // the background script saves the job at least every 10 seconds
const progress = $('progress', HTMLProgressElement)

export const savedJob = async () => (await chrome.storage.session.get<{ job?: Job }>('job')).job

function problem(title: string, text: string) {
  $('problem-title').textContent = title
  $('problem-about').textContent = text
  show('problem')
}

export function drawJob(job?: Job) {
  if (!job) return
  const { phase } = job
  const active = phase === 'backup' || phase === 'deleting' || phase === 'extras'
  if (active && Date.now() - job.updated > STALE) {
    if (phase === 'extras')
      return problem('Cleaning was interrupted', `${ExtrasName(job)} may not be cleared. Try again.`)
    return problem(
      'Cleaning was interrupted',
      `${plural(job.deleted)} of ${job.total.toLocaleString()} were deleted before it stopped. Search again to clear the rest.`,
    )
  }
  if (active) {
    const [title, text] = {
      backup: ['Saving your backup…', 'Nothing is deleted until the file is saved.'],
      deleting: ['Deleting visits…', `${job.deleted.toLocaleString()} of ${job.total.toLocaleString()}`],
      extras: [`Clearing ${extrasName(job)}…`, 'This can take up to a minute.'],
    }[phase]
    $('working-title').textContent = title
    $('working-about').textContent = text
    progress.hidden = phase === 'extras'
    progress.max = job.total
    progress.value = job.deleted
    $('step').textContent = phase === 'extras' && job.history ? `✓ ${plural(job.deleted)} deleted` : ''
    if ($('working').hidden) show('working')
    return
  }
  if (phase === 'no-backup') {
    return problem(
      'Nothing was deleted',
      "The backup file wasn't saved, so TidyTrail stopped. Try again, or untick the backup in the preview.",
    )
  }
  if (phase === 'failed') {
    return problem(
      'Something went wrong',
      `${plural(job.deleted)} of ${job.total.toLocaleString()} were deleted. Search again to clear the rest. (${job.error})`,
    )
  }
  $('done-title').textContent = job.history
    ? `${plural(job.deleted)} deleted`
    : extrasName(job)
      ? `${ExtrasName(job)} cleared`
      : 'Nothing was cleared'
  $('done-about').textContent = job.about
  const fact = (title: string, text: string, button?: HTMLElement) =>
    el(
      'div',
      {},
      el('div', {}, el('strong', { textContent: title }), el('span', { textContent: text })),
      ...(button ? [button] : []),
    )
  const facts: HTMLElement[] = []
  if (extrasName(job)) {
    const title = job.history
      ? `${ExtrasName(job)} cleared`
      : job.siteData
        ? 'Sign in again where you need to'
        : 'You are still signed in'
    facts.push(
      fact(title, job.siteData ? 'Passwords saved in Chrome are still there' : 'Pages may load slower the first time'),
    )
  }
  if (!job.total && !extrasName(job))
    facts.push(fact('Protected by your keep list', 'It changed after you made your choices'))
  const missed = job.total - job.deleted
  if (missed > 0) facts.push(fact(`${plural(missed)} not deleted`, 'Already gone, or protected by your keep list'))
  if (job.history && job.kept) facts.push(fact(`${plural(job.kept)} kept`, 'Protected by your keep list'))
  if (job.left) facts.push(fact(`${plural(job.left)} left alone`, 'Unticked in the preview'))
  const { file } = job
  if (file) {
    facts.push(
      fact(
        'Backup saved',
        file.name,
        el('button', {
          type: 'button',
          className: 'link',
          textContent: 'Show file',
          onclick: () => chrome.downloads.show(file.id),
        }),
      ),
    )
  }
  $('facts').replaceChildren(...facts)
  show('done')
}

chrome.storage.session.onChanged.addListener((changes) => {
  drawJob(changes.job?.newValue as Job | undefined)
})

for (const button of document.querySelectorAll<HTMLElement>('[data-home]')) {
  button.onclick = async () => {
    await chrome.storage.session.remove('job') // the result has been seen
    show('home')
    openTab('custom')
  }
}
