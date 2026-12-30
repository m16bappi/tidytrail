// The keep list: websites whose visits are never deleted.
import { parseHost } from '@/lib/match'
import type { KeptSite } from '@/types'
import { $, el, inputById } from '@/lib/ui'
import { settings } from '@/lib/preferences'
import { getSettings, onSaved, updateKeepList } from '@/lib/storage'

const addInput = inputById('add')

async function changeKeepList(change: (keepList: KeptSite[]) => KeptSite[]) {
  settings.keepList = await updateKeepList(change)
  drawKeepList()
}

function drawKeepList() {
  $('keep-rows').replaceChildren(
    ...settings.keepList.map((site) => {
      const box = el('input', { type: 'checkbox', checked: site.subdomains })
      box.onchange = () => {
        // Changed in place and not drawn again, so the box keeps the focus.
        site.subdomains = box.checked
        updateKeepList((all) => all.map((s) => (s.host === site.host ? { ...s, subdomains: box.checked } : s)))
      }
      const remove = el('button', { type: 'button', className: 'link text-clear', textContent: 'Remove' })
      remove.setAttribute('aria-label', `Remove ${site.host}`)
      remove.onclick = () => {
        changeKeepList((all) => all.filter((s) => s.host !== site.host))
        addInput.focus()
      }
      return el(
        'div',
        { className: 'flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-line py-2' },
        el('strong', { className: 'flex-[1_1_180px] text-[16px] wrap-anywhere', textContent: site.host }),
        el('label', { className: 'check gap-2.5 text-muted' }, box, 'Include subdomains'),
        remove,
      )
    }),
  )
}

$('add-form').onsubmit = (e) => {
  e.preventDefault()
  const host = parseHost(addInput.value)
  if (!host) $('add-error').textContent = 'Enter a full address, such as example.com'
  else if (settings.keepList.some((s) => s.host === host))
    $('add-error').textContent = `${host} is already on your keep list`
  else {
    changeKeepList((all) => [...all.filter((s) => s.host !== host), { host, subdomains: true }])
    $('add-error').textContent = ''
    addInput.value = ''
  }
}

onSaved('keepList', async () => {
  const { keepList } = await getSettings()
  if (JSON.stringify(keepList) === JSON.stringify(settings.keepList)) return
  settings.keepList = keepList
  drawKeepList()
})

drawKeepList()
