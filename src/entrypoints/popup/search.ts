import { scan } from '@/lib/history'
import { rangeBounds } from '@/lib/match'
import type { Found } from '@/lib/types'
import type { Choices } from '@/entrypoints/popup/choices'
import { settings } from '@/entrypoints/popup/settings'

let latest = 0

/** Makes any search that is still running give up. Returns the id for the next one. */
export const startSearch = () => ++latest

/**
 * Finds the visits. When history is not wanted there is nothing to look for.
 * Returns null when a newer search has started.
 */
export async function search(form: Choices, id = startSearch()): Promise<Found | null> {
  if (!form.history) return id === latest ? { visits: [], kept: 0, toClear: 0 } : null
  const bounds = rangeBounds(form.range, Date.now(), form.from, form.to)
  if (!bounds) return null
  const found = await scan(form.query, bounds, settings.keepList, () => id === latest)
  return id === latest ? found : null
}
