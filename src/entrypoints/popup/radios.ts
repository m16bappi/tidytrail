import type { FormRange, Query, Schedule } from '@/lib/types'

/** The radio buttons of one group, with the values each group can have. */
type Radios = { scope: Query['scope'] | 'site'; range: FormRange; freq: Schedule['freq'] }

export function picked<K extends keyof Radios>(name: K) {
  const input = document.querySelector<HTMLInputElement>(`input[name=${name}]:checked`)
  if (!input) throw new Error(`Nothing is chosen for ${name}`)
  return input.value as Radios[K]
}

export function pick<K extends keyof Radios>(name: K, value: Radios[K]) {
  for (const input of document.querySelectorAll<HTMLInputElement>(`input[name=${name}]`)) {
    input.checked = input.value === value
  }
}
