// Cleaning runs here, not in the popup, so closing the popup cannot stop it halfway.
import { startJob } from '@/lib/clean'
import type { Message } from '@/types'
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
    chrome.storage.local.onChanged.addListener((changes) => {
      if (changes.profiles) runDue()
    })
    chrome.notifications.onClicked.addListener((id) => {
      chrome.notifications.clear(id)
      openSettingsPage('#runs')
    })

    chrome.runtime.onMessage.addListener((msg: Message, _sender, reply) => {
      if (msg.type !== 'clean') return
      startJob(msg).then(
        (started) => reply({ started }),
        () => reply({ started: false }),
      )
      return true
    })
  },
})
