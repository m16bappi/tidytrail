import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'

export default defineConfig({
  srcDir: 'src',
  outDir: 'dist',
  imports: false,
  hooks: {
    'entrypoints:found': (wxt, infos) => {
      infos.push(
        { name: 'background', inputPath: `${wxt.config.srcDir}/background.ts`, type: 'background' },
        { name: 'theme', inputPath: `${wxt.config.srcDir}/theme.ts`, type: 'unlisted-script' },
      )
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
    optimizeDeps: { entries: ['src/entrypoints/**/*.html'] },
  }),
  manifest: {
    name: 'TidyTrail: Safe History Cleaner',
    short_name: 'TidyTrail',
    description:
      'Preview, back up and clear history, cookies and cache by website or date, or on a schedule. Everything stays on your device.',
    minimum_chrome_version: '116',
    icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
    permissions: [
      'history',
      'storage',
      'activeTab',
      'downloads',
      'offscreen',
      'alarms',
      'notifications',
      'browsingData',
    ],
    incognito: 'not_allowed',
  },
})
