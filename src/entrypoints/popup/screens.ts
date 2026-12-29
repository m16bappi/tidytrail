import { $ } from '@/lib/dom'
import { settings } from '@/entrypoints/popup/settings'

type Screen = 'home' | 'schedule' | 'preview' | 'confirm' | 'working' | 'done' | 'empty' | 'problem'
type Tab = 'custom' | 'saved'

export function show(id: Screen) {
  for (const s of document.querySelectorAll<HTMLElement>('.screen')) s.hidden = s.id !== id
  $(id).querySelector<HTMLElement>('h1[tabindex]')?.focus({ preventScroll: true })
}

export function openSettings(hash: '#settings' | '#profiles' | '#runs') {
  chrome.tabs.create({ url: chrome.runtime.getURL(`options.html${hash}`) })
  window.close()
}

const drawTab: Partial<Record<Tab, (note?: string) => void>> = {}

/** Each tab says how to draw itself, so this file does not depend on them. */
export function onTabOpen(name: Tab, draw: (note?: string) => void) {
  drawTab[name] = draw
}

export function openTab(name: Tab, note?: string) {
  for (const tab of ['custom', 'saved'] as const) {
    $(tab).hidden = tab !== name
    $(`tab-${tab}`).setAttribute('aria-selected', String(tab === name))
    $(`tab-${tab}`).tabIndex = tab === name ? 0 : -1
  }
  $('profile-count').textContent = String(settings.profiles.length)
  drawTab[name]?.(note)
}

/** Back to the first screen, on the tab that was open. */
export function backToTabs() {
  show('home')
  openTab($('custom').hidden ? 'saved' : 'custom')
}

$('tab-custom').onclick = () => openTab('custom')
$('tab-saved').onclick = () => openTab('saved')
$('tabs').onkeydown = (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  const next = $('custom').hidden ? 'custom' : 'saved'
  openTab(next)
  $(`tab-${next}`).focus()
}

$('settings').onclick = () => openSettings('#settings')
