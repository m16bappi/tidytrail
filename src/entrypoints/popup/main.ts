import { getJob } from '@/lib/storage'
import { drawJob } from '@/entrypoints/popup/progress'
import { openTab, show } from '@/entrypoints/popup/navigation'
import '@/entrypoints/popup/form'
import '@/entrypoints/popup/profiles'

const job = await getJob()
if (job) drawJob(job)
else {
  show('home')
  openTab('custom')
}
