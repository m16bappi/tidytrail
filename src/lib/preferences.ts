import { getSettings } from '@/lib/storage'

/** The saved settings, as every part of an open page sees them. Importing this also applies the theme. */
export const settings = await getSettings()
window.setTheme(settings.theme)
