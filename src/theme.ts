import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script'
import type { Theme } from '@/lib/types'

declare global {
  interface Window {
    setTheme(choice: Theme): void
  }
}

// Runs before the page draws, so a dark theme never flashes white.
export default defineUnlistedScript(() => {
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const apply = () => {
    const choice = localStorage.getItem('theme') || 'auto'
    document.documentElement.dataset.theme = choice === 'auto' ? (dark.matches ? 'dark' : 'light') : choice
  }
  apply()
  dark.addEventListener('change', apply)
  addEventListener('storage', apply)
  window.setTheme = (choice) => {
    localStorage.setItem('theme', choice)
    apply()
  }
})
