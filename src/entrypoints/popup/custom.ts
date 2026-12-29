// The Custom tab: choose what to clear.
import { $, buttonById, el, inputById } from '@/lib/dom'
import { allowedExtras, blockedExtras, extrasName } from '@/lib/extras'
import type { Blocked } from '@/lib/extras'
import { parseHost, parseHosts, rangeBounds } from '@/lib/match'
import { plural } from '@/lib/profiles'
import { updateProfiles } from '@/lib/settings'
import type { Found, Profile } from '@/lib/types'
import type { Choices, Selection } from '@/entrypoints/popup/choices'
import { openPreview } from '@/entrypoints/popup/preview'
import { picked } from '@/entrypoints/popup/radios'
import { backToTabs, onTabOpen, openTab } from '@/entrypoints/popup/screens'
import { search, startSearch } from '@/entrypoints/popup/search'
import { settings } from '@/entrypoints/popup/settings'

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
const siteHost = tab?.url && /^https?:/.test(tab.url) ? parseHost(tab.url) : null

const term = inputById('term')
const go = buttonById('go')
const nameForm = $('name-form')
const terms = { sites: siteHost ?? '', keyword: '' }
const wanted = { cache: true, siteData: false } // remembered while a box is off because of the other choices
let current: Selection | null = null // null while the form is incomplete or still counting

/** Reads the form. Returns the choices, or a hint when something is missing. */
function readForm(): { hint: string } | (Choices & { hint?: undefined; blocked: Blocked }) {
  const scope = picked('scope')
  let query: Choices['query'] = { scope: 'all', name: 'All websites' }
  if (scope === 'site') {
    if (!siteHost) return { hint: "This tab isn't a website" }
    query = { scope: 'sites', hosts: [siteHost], name: siteHost }
  }
  if (scope === 'sites') {
    const { hosts, invalid } = parseHosts(term.value)
    if (invalid.length) return { hint: `"${invalid[0].slice(0, 24)}" isn't a full address` }
    if (!hosts.length) return { hint: 'Enter a website to see matches' }
    query = { scope, hosts, name: hosts.join(', ') }
  }
  if (scope === 'keyword') {
    const keyword = term.value.trim()
    if (!keyword) return { hint: 'Enter a word to see matches' }
    query = { scope, keyword, name: `"${keyword}"` }
  }
  const range = picked('range')
  if (range === 'dates' && !rangeBounds(range, Date.now(), inputById('from').value, inputById('to').value)) {
    return { hint: 'Choose a start and end date' }
  }
  const form = {
    query,
    range,
    from: inputById('from').value,
    to: inputById('to').value,
    history: inputById('history').checked,
  }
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
    term.placeholder = scope === 'sites' ? 'example.com' : 'recipe'
    term.value = terms[scope]
  } else if (scope === 'all') {
    $('site-row').textContent = 'Every page you visited, except sites on your keep list.'
  } else {
    $('site-row').textContent = siteHost
      ? `${siteHost}, the website in your current tab.`
      : "Your current tab isn't a website. Open one, or choose Website and type an address."
  }
  $('dates').hidden = picked('range') !== 'dates'
}

async function refresh() {
  drawForm()
  const id = startSearch()
  const form = readForm()
  current = null
  go.disabled = true
  drawExtras(form)
  const extras = form.hint === undefined && extrasName(form)
  const canSave = form.hint === undefined && form.range !== 'dates' && (form.history || extras)
  if (!canSave) nameForm.hidden = true
  $('save-as').hidden = !canSave || !nameForm.hidden
  if (form.hint !== undefined) return drawCountsHint(form.hint)
  drawCountsHint(form.history ? 'Counting…' : 'Not selected')
  const found = await search(form, id)
  if (!found) return
  current = { ...form, found }
  if (form.history) drawCounts(found)
  go.disabled = !form.history && !extras
}

function preview() {
  if (current) openPreview(current, backToTabs)
}

function drawCountsHint(hint: string) {
  $('counts').replaceChildren(el('span', { className: 'text-muted', textContent: hint }))
}

function drawCounts(found: Found) {
  $('counts').replaceChildren(
    el('span', { className: 'text-clear', textContent: plural(found.toClear) }),
    ...(found.kept
      ? [el('span', { className: 'ml-3 text-keep', textContent: `${found.kept.toLocaleString()} kept` })]
      : []),
  )
}

function drawExtras(form: ReturnType<typeof readForm>) {
  const ready = form.hint === undefined ? form : null
  const hosts = ready?.query.scope === 'sites' ? ready.query.hosts : []
  const sites = hosts.length > 1 ? 'These websites' : hosts[0]
  const notes = { cache: sites || 'All websites', siteData: 'Signs you out' }
  for (const id of ['cache', 'siteData'] as const) {
    inputById(id).disabled = !ready || Boolean(ready.blocked[id])
    inputById(id).checked = Boolean(ready?.[id])
    $(`${id}-note`).textContent = ready ? ready.blocked[id] || notes[id] : ''
  }
}

$('history').onchange = refresh
for (const id of ['cache', 'siteData'] as const) {
  inputById(id).onchange = () => {
    wanted[id] = inputById(id).checked
    refresh()
  }
}

let typing: ReturnType<typeof setTimeout> | undefined
term.oninput = () => {
  const scope = picked('scope')
  if (scope === 'sites' || scope === 'keyword') terms[scope] = term.value
  // The old count no longer matches what is typed, so it cannot be used from here on.
  startSearch()
  current = null
  go.disabled = true
  clearTimeout(typing)
  typing = setTimeout(refresh, 250)
}
term.onkeydown = async (e) => {
  if (e.key !== 'Enter') return
  clearTimeout(typing)
  await refresh()
  preview()
}
for (const input of document.querySelectorAll<HTMLInputElement>('#scope input, #range input, #dates input'))
  input.onchange = refresh
go.onclick = preview

$('save-as').onclick = () => {
  $('save-as').hidden = true
  nameForm.hidden = false
  inputById('name').value = ''
  $('name').focus()
}
nameForm.onsubmit = async (e) => {
  e.preventDefault()
  const form = readForm()
  if (form.hint !== undefined) return
  const { query, range, history, cache, siteData } = form
  if (range === 'dates' || (!history && !cache && !siteData)) return
  const profile: Profile = {
    ...query,
    id: crypto.randomUUID(),
    name: inputById('name').value.trim() || query.name.slice(0, 30),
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

const today = new Date()
const isoToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
for (const id of ['from', 'to']) {
  inputById(id).value = isoToday
  inputById(id).max = isoToday
}

onTabOpen('custom', () => {
  nameForm.hidden = true
  refresh()
})
