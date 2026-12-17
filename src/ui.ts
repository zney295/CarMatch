export const $ = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as T
let timer = 0
export function notice(text: string, ms = 4500) {
  $('notice').textContent = text
  $('notice').hidden = false
  clearTimeout(timer)
  timer = window.setTimeout(() => ($('notice').hidden = true), ms)
}
