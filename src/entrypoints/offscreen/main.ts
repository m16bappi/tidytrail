import type { Message } from '@/lib/types'

// A service worker cannot create a file URL, so this hidden page does it.
chrome.runtime.onMessage.addListener((msg: Message, _sender, reply) => {
  if (msg.type !== 'create-file') return
  reply(URL.createObjectURL(new Blob([msg.text], { type: msg.mime })))
})
