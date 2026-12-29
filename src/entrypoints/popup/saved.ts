// The Saved profiles tab.
import { $, el } from '@/lib/dom'
import { ExtrasName, extrasName, shortExtras } from '@/lib/extras'
import { describeProfile, plural } from '@/lib/profiles'
import { describeMoment, describeSchedule } from '@/lib/schedule'
import type { Profile, Run } from '@/lib/types'
import { formOf } from '@/entrypoints/popup/choices'
import { openProfile } from '@/entrypoints/popup/preview'
import { openSchedule } from '@/entrypoints/popup/schedule'
import { backToTabs, onTabOpen, openSettings, openTab } from '@/entrypoints/popup/screens'
import { search, startSearch } from '@/entrypoints/popup/search'
import { settings } from '@/entrypoints/popup/settings'

const icon = (d: string, color = '') =>
  `<svg class="size-4.5 flex-none fill-none stroke-current stroke-[1.8] ${color}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" viewBox="0 0 20 20">${d}</svg>`
const CLOCK = icon('<circle cx="10" cy="10" r="7"/><path d="M10 6v4.2l2.8 1.8"/>')
const PLUS = icon('<path d="M10 5v10M5 10h10"/>')
const CHEVRON = icon('<path d="M8 4l6 6-6 6"/>', 'text-muted')
const CARD_BUTTON_CLASS =
  'flex w-full items-center gap-2.5 text-left focus-visible:rounded-xl focus-visible:-outline-offset-3'
const fromHtml = (html: string) => document.createRange().createContextualFragment(html) // only for the icons above

async function drawCards(note?: string) {
  drawSavedNote(note)
  const counts = new Map<Profile, HTMLElement>()
  $('cards').replaceChildren(
    ...settings.profiles.map((p) => {
      const count = el('span', {
        className: 'text-right text-sm font-semibold whitespace-pre text-clear',
        textContent: p.history
          ? '…'
          : p.cache && p.siteData
            ? 'Cache,\ncookies'
            : `${p.cache ? 'Cache' : 'Cookies'} only`,
      })
      if (p.history) counts.set(p, count)
      const text = el(
        'span',
        { className: 'min-w-0 flex-1' },
        el('span', { className: 'block truncate font-display text-[17px]/5.5 font-bold', textContent: p.name }),
        el('span', {
          className: 'block truncate text-sm text-muted',
          textContent: describeProfile({ ...p, cache: false, siteData: false }),
        }),
      )
      const open = el(
        'button',
        {
          type: 'button',
          className: `${CARD_BUTTON_CLASS} min-h-15 py-2.25 pr-3 pl-3.5`,
          onclick: () => openProfile(p, backToTabs),
        },
        text,
        count,
        fromHtml(CHEVRON),
      )
      const s = p.schedule
      const state = el('span', {
        className: `flex-1 ${s?.on ? 'text-ink' : ''}`,
        textContent: s ? `${describeSchedule(s)}${s.on ? '' : ', paused'}` : 'Add a schedule',
      })
      const when = el(
        'button',
        {
          type: 'button',
          className: `${CARD_BUTTON_CLASS} min-h-10.5 border-t border-line px-3.5 text-[13px] font-semibold text-keep ${s?.on ? 'bg-keep-soft' : ''}`,
          onclick: () => openSchedule(p),
        },
        fromHtml(s ? CLOCK : PLUS),
        state,
        ...(s ? [el('span', { textContent: 'Change' })] : []),
      )
      when.setAttribute('aria-label', `${state.textContent}, ${p.name}`)
      return el('div', { className: 'flex-none overflow-hidden rounded-xl border border-line' }, open, when)
    }),
  )
  if (!settings.profiles.length) {
    $('cards').append(
      el('p', {
        className: 'my-auto text-center text-muted',
        textContent: 'No saved profiles yet. Make your choices under Custom, then save them here.',
      }),
    )
  }
  const id = startSearch()
  for (const [p, count] of counts) {
    const found = await search(formOf(p), id)
    if (!found) return
    count.textContent =
      plural(found.toClear) + (extrasName(p) ? `\n+ ${p.cache && p.siteData ? 'more' : shortExtras(p)}` : '')
  }
}

async function drawSavedNote(note?: string) {
  const { runs = [] } = await chrome.storage.local.get<{ runs?: Run[] }>('runs')
  const [last] = runs
  if (note || !last) {
    $('saved-note').replaceChildren(
      el('span', {
        className: 'text-muted',
        textContent: note ?? 'Your ready-made choices. Pick one to preview it, or run it on a schedule.',
      }),
    )
    return
  }
  const title = {
    done: last.deleted
      ? `${plural(last.deleted)}${last.cache || last.siteData ? ` + ${last.cache && last.siteData ? 'more' : shortExtras(last)}` : ''} cleared automatically`
      : `${ExtrasName(last)} cleared`,
    empty: 'Nothing to clear at the last run',
    'no-backup': 'Last run skipped: no backup saved',
    failed: 'Something went wrong at the last run',
  }[last.result]
  $('saved-note').replaceChildren(
    el(
      'span',
      {},
      el('strong', { className: 'block', textContent: title }),
      el('span', { className: 'text-muted', textContent: `${last.profile}, ${describeMoment(last.at)}` }),
    ),
    el('button', {
      type: 'button',
      className: 'link flex-none text-[13px]',
      textContent: 'See all runs',
      onclick: () => openSettings('#runs'),
    }),
  )
}

$('new-profile').onclick = () => openTab('custom')
$('manage').onclick = () => openSettings('#profiles')
onTabOpen('saved', drawCards)
