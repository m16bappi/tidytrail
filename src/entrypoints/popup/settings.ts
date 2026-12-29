import { getSettings } from '@/lib/settings'

/** The saved settings, shared by every screen. */
export const settings = await getSettings()
window.setTheme(settings.theme)
