// Cleaning runs here, not in the popup, so closing the popup cannot stop it halfway.
import { saveJob } from '@/lib/storage'
import { clean, inTurn } from '@/lib/clean'
import { openSettingsPage } from '@/lib/ui'
import type { Job, Message } from '@/lib/types'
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

    let running = false

    chrome.runtime.onMessage.addListener((msg: Message, _sender, reply) => {
      if (msg.type !== 'clean') return
      if (running) {
        reply({ started: false })
        return
      }
      running = true
      // Save the state before replying, so the popup never sees an old job.
      let job: Job = {
        ...msg.info,
        phase: !msg.visits.length ? 'extras' : msg.backup ? 'backup' : 'deleting',
        total: msg.visits.length,
        deleted: 0,
        updated: Date.now(),
        cache: Boolean(msg.extras?.cache),
        siteData: Boolean(msg.extras?.siteData),
      }
      const save = (patch: Partial<Job>) => {
        job = { ...job, ...patch, updated: Date.now() }
        return saveJob(job)
      }
      // Regular activity keeps Chrome from stopping this worker, and tells the popup it is alive.
      const heartbeat = setInterval(() => save({}), 10_000)
      save({})
        .then(() => reply({ started: true }))
        .then(() =>
          inTurn(async () => {
            const done = await clean({
              visits: msg.visits,
              backup: msg.backup,
              extras: msg.extras,
              onBackup: (file) => save({ phase: 'deleting', file }),
              onProgress: (deleted) => save({ deleted }),
              onExtras: (deleted) => save({ phase: 'extras', deleted }),
            })
            await save(
              done.noBackup
                ? { phase: 'no-backup' }
                : { phase: 'done', deleted: done.deleted, cache: done.cache, siteData: done.siteData },
            )
          }),
        )
        .catch((error) => save({ phase: 'failed', error: String(error?.message ?? error) }))
        .finally(() => {
          clearInterval(heartbeat)
          running = false
        })
      return true
    })
  },
})
