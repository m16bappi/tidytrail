// Chrome refuses a message over 64 MB, so what can be larger is sent in pieces: the visits to clear, and the backup.

/** In characters. One takes up to 6 bytes in a message, so a piece stays under 48 MB. */
const PIECE = 8_000_000

type Name = 'clean' | 'create-file'
type Packet = { piece: string } | { end: string }

/** Cuts text without splitting an emoji or another character that is stored as two. */
export function piecesOf(text: string, size = PIECE) {
  const pieces: string[] = []
  for (let start = 0; start < text.length;) {
    let end = Math.min(start + size, text.length)
    if (end < text.length && /[\ud800-\udbff]/.test(text[end - 1])) end++
    pieces.push(text.slice(start, end))
    start = end
  }
  return pieces
}

/** Resolves with the answer. Rejects when nobody listens, or the other side stops before it answers. */
export function sendLarge<T>(name: Name, text: string, detail = '') {
  return new Promise<T>((resolve, reject) => {
    const port = chrome.runtime.connect({ name })
    const send = (packet: Packet) => port.postMessage(packet)
    port.onMessage.addListener((answer: T) => {
      resolve(answer)
      port.disconnect()
    })
    port.onDisconnect.addListener(() => reject(new Error(chrome.runtime.lastError?.message ?? 'No answer')))
    for (const piece of piecesOf(text)) send({ piece })
    send({ end: detail })
  })
}

/** Answers once every piece has arrived. If the sender goes away before that, nothing happens. */
export function onLarge(name: Name, answer: (pieces: string[], detail: string) => unknown) {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== name) return
    const pieces: string[] = []
    port.onMessage.addListener(async (packet: Packet) => {
      if ('piece' in packet) {
        pieces.push(packet.piece)
        return
      }
      const result = await answer(pieces, packet.end)
      try {
        port.postMessage(result)
      } catch {
        // The popup was closed while it waited.
      }
    })
  })
}
