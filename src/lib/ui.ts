// Building blocks for the pages.
import { DAYS } from '@/lib/schedule'
import type { BackupFile } from '@/lib/types'

/** Finds an element by id. Pass a class, such as HTMLInputElement, to use what only that kind has. */
export function $(id: string): HTMLElement
export function $<T extends HTMLElement>(id: string, type: new () => T): T
export function $(id: string, type: new () => HTMLElement = HTMLElement) {
  const node = document.getElementById(id)
  if (!(node instanceof type)) throw new Error(`#${id} is missing, or is not a ${type.name}`)
  return node
}

export const inputById = (id: string) => $(id, HTMLInputElement)
export const buttonById = (id: string) => $(id, HTMLButtonElement)

export const radios = (name: string) => document.querySelectorAll<HTMLInputElement>(`input[name=${name}]`)

export function pickRadio(name: string, value: string) {
  for (const input of radios(name)) input.checked = input.value === value
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  Object.assign(node, props)
  node.append(...children)
  return node
}

/** A button for each day of the week. At least one day always stays chosen. */
export function drawDays(box: HTMLElement, days: number[], onChange: (days: number[]) => void) {
  box.replaceChildren(
    ...DAYS.map((name, i) => {
      const day = el('button', { type: 'button', className: 'day-toggle', textContent: name.slice(0, 3) })
      day.setAttribute('aria-label', name)
      day.setAttribute('aria-pressed', String(days.includes(i)))
      day.onclick = () => {
        const next = days.includes(i) ? days.filter((d) => d !== i) : [...days, i].sort()
        if (!next.length) return
        onChange(next)
        box.querySelectorAll('button')[i].focus() // the change draws new buttons
      }
      return day
    }),
  )
}

export const showFileButton = (file: BackupFile) =>
  el('button', {
    type: 'button',
    className: 'link link-underline',
    textContent: 'Show file',
    onclick: () => chrome.downloads.show(file.id),
  })

/** Opens the settings page in a new tab. "#runs" is the list of recent runs. */
export const openSettingsPage = (hash: '#settings' | '#profiles' | '#runs') =>
  chrome.tabs.create({ url: chrome.runtime.getURL(`options.html${hash}`) })
