import '@/entrypoints/popup/custom'
import '@/entrypoints/popup/saved'
import { drawJob, savedJob } from '@/entrypoints/popup/result'
import { openTab, show } from '@/entrypoints/popup/screens'

const job = await savedJob()
if (job) drawJob(job)
else {
  show('home')
  openTab('custom')
}
