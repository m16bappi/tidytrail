import { onLarge } from '@/lib/transfer'

// A service worker cannot create a file URL, so this hidden page does it.
onLarge('create-file', (pieces, type) => URL.createObjectURL(new Blob(pieces, { type })))
