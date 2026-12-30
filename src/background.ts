// Cleaning runs here, not in the popup, so closing the popup cannot stop it halfway.
import { startJob } from '@/lib/clean'
import { onSaved } from '@/lib/storage'
import { onLarge } from '@/lib/transfer'
import { openSettingsPage } from '@/lib/ui'
import { runDue, runOnOpen } from '@/lib/scheduler'
import { defineBackground } from 'wxt/utils/define-background'

export default defineBackground({
  type: 'module',
  main() {
    chrome.runtime.onStartup.addListener(() => {
      runOnOpen()
      runDue()
    })
    chrome.runtime.onInstalled.addListener(() => runDue())
    chrome.alarms.onAlarm.addListener(() => runDue())
    onSaved('profiles', runDue)
    chrome.notifications.onClicked.addListener((id) => {
      chrome.notifications.clear(id)
      openSettingsPage('#runs')
    })

    // Resolves to whether the clean has started.
    onLarge('clean', (pieces) => startJob(JSON.parse(pieces.join(''))).catch(() => false))
  },
})
