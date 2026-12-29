/** Finds an element by id. Pass a class, such as HTMLInputElement, to use what only that kind has. */
export function $(id: string): HTMLElement
export function $<T extends HTMLElement>(id: string, type: new () => T): T
export function $(id: string, type: new () => HTMLElement = HTMLElement) {
  const node = document.getElementById(id)
  if (!(node instanceof type)) throw new Error(`#${id} is missing, or is not a ${type.name}`)
  return node
}

export const inputById = (id: string) => $(id, HTMLInputElement)
export const buttonById = (id: string) => $(id, HTMLButtonElement)

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  Object.assign(node, props)
  node.append(...children)
  return node
}
