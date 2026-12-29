import { ExtrasName, allowedExtras, blockedExtras, extrasName, shortExtras } from '../../lib/extras.js'
import { scan } from '../../lib/history.js'
import { RANGES, parseHost, parseHosts, rangeBounds } from '../../lib/match.js'
import { describeProfile, plural } from '../../lib/profiles.js'
import { DAYS, betterRange, describeMoment, describeSchedule, newSchedule } from '../../lib/schedule.js'
import { getSettings, updateProfiles } from '../../lib/settings.js'

const $ = (id) => document.getElementById(id)
const PAGE = 200

const settings = await getSettings()
window.setTheme(settings.theme)
let siteHost = null // website in the current tab
let current = null // { query, range, history, cache, siteData, found }: what the counts and preview are showing
let origin = 'home' // the screen to go back to from the preview
let scanId = 0
let unticked = new Set()

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id
  $(id).querySelector('h1[tabindex]')?.focus({ preventScroll: true })
}

function openSettings(hash) {
  chrome.tabs.create({ url: chrome.runtime.getURL(`options.html${hash}`) })
  window.close()
}

const picked = (name) => document.querySelector(`input[name=${name}]:checked`).value
const pick = (name, value) => {
  document.querySelector(`input[name=${name}][value='${value}']`).checked = true
}

/** Finds the visits. When history is not wanted there is nothing to look for. */
async function search(form, id) {
  if (!form.history) return id === scanId ? { visits: [], kept: 0, toClear: 0 } : null
  const bounds = rangeBounds(form.range, Date.now(), form.from, form.to)
  const found = await scan(form.query, bounds, settings.keepList, () => id === scanId)
  return id === scanId ? found : null
}

/* ---------- Tabs ---------- */

function openTab(name, note) {
  for (const tab of ['custom', 'saved']) {
    $(tab).hidden = tab !== name
    $(`tab-${tab}`).setAttribute('aria-selected', tab === name)
    $(`tab-${tab}`).tabIndex = tab === name ? 0 : -1
  }
  $('profile-count').textContent = settings.profiles.length
  $('name-form').hidden = true
  if (name === 'custom') refresh()
  else drawCards(note)
}

$('tab-custom').onclick = () => openTab('custom')
$('tab-saved').onclick = () => openTab('saved')
$('tabs').onkeydown = (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  const next = $('custom').hidden ? 'custom' : 'saved'
  openTab(next)
  $(`tab-${next}`).focus()
}

/* ---------- Custom ---------- */

const terms = { sites: '', keyword: '' }
const wanted = { cache: true, siteData: false } // remembered while a box is off because of the other choices

/** Reads the form. Returns the choices, or { hint } when something is missing. */
function readForm() {
  const scope = picked('scope')
  let query
  if (scope === 'all') query = { scope, name: 'All websites' }
  if (scope === 'site') {
    if (!siteHost) return { hint: "This tab isn't a website" }
    query = { scope: 'sites', hosts: [siteHost], name: siteHost }
  }
  if (scope === 'sites') {
    const { hosts, invalid } = parseHosts($('term').value)
    if (invalid.length) return { hint: `"${invalid[0].slice(0, 24)}" isn't a full address` }
    if (!hosts.length) return { hint: 'Enter a website to see matches' }
    query = { scope, hosts, name: hosts.join(', ') }
  }
  if (scope === 'keyword') {
    const keyword = $('term').value.trim()
    if (!keyword) return { hint: 'Enter a word to see matches' }
    query = { scope, keyword, name: `"${keyword}"` }
  }
  const range = picked('range')
  if (range === 'dates' && !rangeBounds(range, Date.now(), $('from').value, $('to').value)) {
    return { hint: 'Choose a start and end date' }
  }
  const form = { query, range, from: $('from').value, to: $('to').value, history: $('history').checked }
  return {
    ...form,
    blocked: blockedExtras(form, settings.keepList),
    ...allowedExtras({ ...form, ...wanted }, settings.keepList),
  }
}

function drawForm() {
  const scope = picked('scope')
  const typed = scope === 'sites' || scope === 'keyword'
  $('term-row').hidden = !typed
  $('site-row').hidden = typed
  if (typed) {
    $('term-label').textContent = scope === 'sites' ? 'Website address' : 'Word in the page title or address'
    $('term').placeholder = scope === 'sites' ? 'example.com' : 'recipe'
    $('term').value = terms[scope]
  } else if (scope === 'all') {
    $('site-row').textContent = 'Every page you visited, except sites on your keep list.'
  } else {
    $('site-row').textContent = siteHost
      ? `${siteHost}, the website in your current tab.`
      : "Your current tab isn't a website. Open one, or choose Website and type an address."
  }
  $('dates').hidden = picked('range') !== 'dates'
}

const describeRange = (r) => {
  if (r.range !== 'dates') return RANGES[r.range].label
  const day = (ymd) => new Date(`${ymd}T00:00`).toLocaleDateString()
  return r.from === r.to ? day(r.from) : `${day(r.from)} to ${day(r.to)}`
}

/** "youtube.com, last 7 days" */
const about = (r) => `${r.query.name}, ${describeRange(r).replace(/^the /, '')}`

async function refresh() {
  drawForm()
  const id = ++scanId
  const form = readForm()
  current = null
  $('go').disabled = true
  drawExtras(form)
  const extras = extrasName(form)
  const canSave = !form.hint && form.range !== 'dates' && (form.history || extras)
  if (!canSave) $('name-form').hidden = true
  $('save-as').hidden = !canSave || !$('name-form').hidden
  if (form.hint) return drawCounts(null, form.hint)
  if (!form.history) drawCounts(null, 'Not selected')
  else drawCounts(null, 'Counting…')
  const found = await search(form, id)
  if (!found) return
  current = { ...form, found }
  if (form.history) drawCounts(found)
  $('go').disabled = !form.history && !extras
}

function drawCounts(found, hint) {
  if (hint) return $('counts').replaceChildren(el('span', { className: 'text-muted', textContent: hint }))
  $('counts').replaceChildren(
    el('span', { className: 'text-clear', textContent: plural(found.toClear) }),
    ...(found.kept
      ? [el('span', { className: 'ml-3 text-keep', textContent: `${found.kept.toLocaleString()} kept` })]
      : []),
  )
}

function drawExtras({ hint, blocked, query, ...form }) {
  const sites = query?.hosts?.length > 1 ? 'These websites' : query?.hosts?.[0]
  const notes = { cache: sites || 'All websites', siteData: 'Signs you out' }
  for (const id of ['cache', 'siteData']) {
    $(id).disabled = Boolean(hint || blocked[id])
    $(id).checked = Boolean(form[id])
    $(`${id}-note`).textContent = hint ? '' : blocked[id] || notes[id]
  }
}

$('history').onchange = refresh
for (const id of ['cache', 'siteData']) {
  $(id).onchange = () => {
    wanted[id] = $(id).checked
    refresh()
  }
}

let typing
$('term').oninput = () => {
  terms[picked('scope')] = $('term').value
  // The old count no longer matches what is typed, so it cannot be used from here on.
  scanId++
  current = null
  $('go').disabled = true
  clearTimeout(typing)
  typing = setTimeout(refresh, 250)
}
$('term').onkeydown = async (e) => {
  if (e.key !== 'Enter') return
  clearTimeout(typing)
  await refresh()
  if (current) openPreview('home')
}
for (const input of document.querySelectorAll('#scope input, #range input, #dates input')) input.onchange = refresh
$('go').onclick = () => current && openPreview('home')

$('save-as').onclick = () => {
  $('save-as').hidden = true
  $('name-form').hidden = false
  $('name').value = ''
  $('name').focus()
}
$('name-form').onsubmit = async (e) => {
  e.preventDefault()
  const { query, range, hint, history, cache, siteData } = readForm()
  if (hint || range === 'dates' || (!history && !cache && !siteData)) return
  const { scope, hosts, keyword } = query
  const profile = {
    id: crypto.randomUUID(),
    name: $('name').value.trim() || query.name.slice(0, 30),
    scope,
    hosts,
    keyword,
    range,
    history,
    cache,
    siteData,
    schedule: null,
  }
  settings.profiles = await updateProfiles((all) => [profile, ...all])
  openTab('saved', `${profile.name} is saved. Add a schedule to run it automatically.`)
  $('tab-saved').focus()
}

/* ---------- Saved profiles ---------- */

const icon = (d, color = '') =>
  `<svg class="size-4.5 flex-none fill-none stroke-current stroke-[1.8] ${color}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" viewBox="0 0 20 20">${d}</svg>`
const CLOCK = icon('<circle cx="10" cy="10" r="7"/><path d="M10 6v4.2l2.8 1.8"/>')
const PLUS = icon('<path d="M10 5v10M5 10h10"/>')
const CHEVRON = icon('<path d="M8 4l6 6-6 6"/>', 'text-muted')
const CARD_BUTTON_CLASS =
  'flex w-full items-center gap-2.5 text-left focus-visible:rounded-xl focus-visible:-outline-offset-3'
const fromHtml = (html) => document.createRange().createContextualFragment(html) // only for the icons above

const formOf = (p) => ({
  query: {
    ...p,
    name: p.scope === 'all' ? 'All websites' : p.scope === 'keyword' ? `"${p.keyword}"` : p.hosts.join(', '),
  },
  range: p.range,
  history: p.history,
  ...allowedExtras({ query: p, range: p.range, cache: p.cache, siteData: p.siteData }, settings.keepList),
})

async function drawCards(note) {
  drawSavedNote(note)
  const counts = new Map()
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
          onclick: () => openProfile(p),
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
  const id = ++scanId
  for (const [p, count] of counts) {
    const found = await search(formOf(p), id)
    if (!found) return
    count.textContent =
      plural(found.toClear) + (extrasName(p) ? `\n+ ${p.cache && p.siteData ? 'more' : shortExtras(p)}` : '')
  }
}

async function drawSavedNote(note) {
  const { runs = [] } = await chrome.storage.local.get('runs')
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

async function openProfile(p, from = 'home') {
  const form = formOf(p)
  const found = await search(form, ++scanId)
  if (!found) return
  current = { ...form, found }
  openPreview(from)
}

$('new-profile').onclick = () => openTab('custom')
$('manage').onclick = () => openSettings('#profiles')

/* ---------- Schedule ---------- */

let edited = null // { profile, schedule, range }: changes that are not saved yet

function openSchedule(profile) {
  edited = { profile, range: profile.range, schedule: structuredClone(profile.schedule ?? newSchedule()) }
  $('s-name').textContent = profile.name
  $('s-off').hidden = !profile.schedule
  $('s-save').textContent = profile.schedule ? 'Save changes' : 'Turn on schedule'
  $('s-backup').checked = edited.schedule.backup
  $('s-notify').checked = edited.schedule.notify
  $('time').value = edited.schedule.time
  pick('freq', edited.schedule.freq)
  drawSchedule()
  show('schedule')
}

async function drawSchedule() {
  const { schedule: s, profile } = edited
  const draft = { ...profile, range: edited.range }
  $('s-about').textContent = describeProfile(draft)
  $('time-row').hidden = s.freq !== 'day' && s.freq !== 'days'
  $('days').hidden = s.freq !== 'days'
  $('time-label').textContent = s.freq === 'days' ? 'Days and time' : 'Time'
  $('days').replaceChildren(
    ...DAYS.map((name, i) => {
      const day = el('button', { type: 'button', className: 'day-toggle', textContent: name.slice(0, 3) })
      day.setAttribute('aria-label', name)
      day.setAttribute('aria-pressed', s.days.includes(i))
      day.onclick = () => {
        const next = s.days.includes(i) ? s.days.filter((d) => d !== i) : [...s.days, i].sort()
        if (next.length) s.days = next
        drawSchedule()
        $('days').children[i].focus()
      }
      return day
    }),
  )
  const better = betterRange(s, edited.range)
  if (better) {
    scanId++
    $('hint-title').textContent = profile.history ? 'Some visits would be missed' : 'Some data would be missed'
    $('hint-text').textContent = `Runs are further apart than ${RANGES[edited.range].label}`
    $('hint-go').textContent = `Use ${RANGES[better].label.replace('the last ', '')}`
    $('hint-go').onclick = () => {
      edited.range = better
      drawSchedule()
    }
    return
  }
  $('hint-title').textContent = profile.history ? 'Counting visits…' : `${ExtrasName(profile)} would be cleared`
  $('s-warning').textContent =
    `Scheduled cleans delete without asking you first.${profile.siteData ? " You'll be signed out each time." : ''}`
  $('hint-text').textContent = 'Your keep list stays protected'
  $('hint-go').textContent = profile.history ? 'See them' : 'Details'
  $('hint-go').onclick = () => openProfile(draft, 'schedule')
  const found = await search(formOf(draft), ++scanId)
  if (found && profile.history)
    $('hint-title').textContent =
      `${plural(found.toClear)}${!extrasName(profile) ? '' : profile.cache && profile.siteData ? ', cookies and cache' : ` and ${shortExtras(profile)}`} would go now`
}

for (const input of document.querySelectorAll('#freq input')) {
  input.onchange = () => {
    edited.schedule.freq = input.value
    drawSchedule()
  }
}
$('time').onchange = () => {
  if ($('time').value) edited.schedule.time = $('time').value
  else $('time').value = edited.schedule.time
}
$('s-backup').onchange = (e) => (edited.schedule.backup = e.target.checked)
$('s-notify').onchange = (e) => (edited.schedule.notify = e.target.checked)

async function saveSchedule(patch, note) {
  const { id } = edited.profile
  settings.profiles = await updateProfiles((all) => all.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  show('home')
  openTab('saved', note)
}
$('s-save').onclick = () => {
  const schedule = { ...edited.schedule, on: true }
  saveSchedule(
    { schedule, range: edited.range },
    `${edited.profile.name} will run automatically. ${describeSchedule(schedule)}.`,
  )
}
$('s-off').onclick = () => saveSchedule({ schedule: null }, `The schedule for ${edited.profile.name} is off.`)
$('schedule-back').onclick = () => {
  show('home')
  openTab('saved')
}

/* ---------- Preview ---------- */

const dayName = (time) => {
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

function openPreview(from) {
  origin = from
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
    $('f-out').querySelector('strong').textContent =
      current.range === 'ever' ? "You'll be signed out" : 'You may be signed out'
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
  $('preview-about').title = $('preview-about').textContent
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
function addRows(start) {
  const { visits } = current.found
  const end = Math.min(start + PAGE, visits.length)
  const nodes = []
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
  $('delete').disabled = n === 0 && !extrasName(current)
  $('toggle-all').textContent = unticked.size ? 'Tick all' : 'Untick all'
}

$('toggle-all').onclick = () => {
  unticked = unticked.size ? new Set() : new Set(current.found.visits.filter((v) => !v.kept))
  for (const box of $('list').querySelectorAll('input')) box.checked = !unticked.size
  drawSelection()
}

async function start(button) {
  button.disabled = true
  const visits = current.found.visits
    .filter((v) => !v.kept && !unticked.has(v))
    .map(({ url, title, time }) => ({ url, title, time }))
  const { cache, siteData } = current
  const { scope, hosts } = current.query
  const since = rangeBounds(current.range, Date.now(), current.from, current.to).start
  await chrome.runtime.sendMessage({
    type: 'clean',
    visits,
    backup: settings.offerBackup && $('backup').checked,
    extras: cache || siteData ? { query: { scope, hosts }, since, cache, siteData } : null,
    info: { about: about(current), history: current.history, kept: current.found.kept, left: unticked.size },
  })
  button.disabled = false
  drawJob((await chrome.storage.session.get('job')).job)
}
$('delete').onclick = () => start($('delete'))
$('clear-extras').onclick = () => {
  unticked = new Set()
  start($('clear-extras'))
}
$('see-size').onclick = () => {
  chrome.tabs.create({ url: 'chrome://settings/clearBrowserData' })
  window.close()
}

$('search-ever').onclick = async () => {
  const form = { ...current, range: 'ever' }
  const found = await search(form, ++scanId)
  if (!found) return
  current = { ...form, found }
  openPreview(origin)
}

for (const button of document.querySelectorAll('[data-back]')) {
  button.onclick = () => {
    show(origin)
    if (origin === 'schedule') drawSchedule()
    else openTab($('custom').hidden ? 'saved' : 'custom')
  }
}

/* ---------- Progress and result ---------- */

const STALE = 45_000

function problem(title, text) {
  $('problem-title').textContent = title
  $('problem-about').textContent = text
  show('problem')
}

function drawJob(job) {
  if (!job) return
  const active = ['backup', 'deleting', 'extras'].includes(job.phase)
  if (active && Date.now() - job.updated > STALE) {
    if (job.phase === 'extras')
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
    }[job.phase]
    $('working-title').textContent = title
    $('working-about').textContent = text
    $('progress').hidden = job.phase === 'extras'
    $('progress').max = job.total
    $('progress').value = job.deleted
    $('step').textContent = job.phase === 'extras' && job.history ? `✓ ${plural(job.deleted)} deleted` : ''
    if ($('working').hidden) show('working')
    return
  }
  if (job.phase === 'no-backup') {
    return problem(
      'Nothing was deleted',
      "The backup file wasn't saved, so TidyTrail stopped. Try again, or untick the backup in the preview.",
    )
  }
  if (job.phase === 'failed') {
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
  const fact = (title, text, button) =>
    el(
      'div',
      {},
      el('div', {}, el('strong', { textContent: title }), el('span', { textContent: text })),
      ...(button ? [button] : []),
    )
  const facts = []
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
  if (job.file) {
    facts.push(
      fact(
        'Backup saved',
        job.file.name,
        el('button', {
          type: 'button',
          className: 'link',
          textContent: 'Show file',
          onclick: () => chrome.downloads.show(job.file.id),
        }),
      ),
    )
  }
  $('facts').replaceChildren(...facts)
  show('done')
}

chrome.storage.session.onChanged.addListener((changes) => {
  if (changes.job?.newValue) drawJob(changes.job.newValue)
})

for (const button of document.querySelectorAll('[data-home]')) {
  button.onclick = async () => {
    await chrome.storage.session.remove('job') // the result has been seen
    show('home')
    openTab('custom')
  }
}

/* ---------- Start ---------- */

$('settings').onclick = () => openSettings('#settings')

const today = new Date()
$('to').value = $('from').value =
  `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
$('to').max = $('from').max = $('to').value

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
siteHost = /^https?:/.test(tab?.url ?? '') ? parseHost(tab.url) : null
terms.sites = siteHost ?? ''

const { job } = await chrome.storage.session.get('job')
if (job) drawJob(job)
else {
  show('home')
  openTab('custom')
}
