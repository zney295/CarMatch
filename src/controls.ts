import type { Parking } from './game'
import { $ } from './ui'

const directions = new Map([
  ['ArrowUp', [0, -1]],
  ['ArrowDown', [0, 1]],
  ['ArrowLeft', [-1, 0]],
  ['ArrowRight', [1, 0]],
])

export function setupControls(scene: Parking) {
  const board = $('game')
  const dialog = $<HTMLDialogElement>('result')
  const stage = $<HTMLSelectElement>('stage')
  board.onfocus = () => scene.moveSelection()
  board.onblur = () => scene.clearSelection()

  function cycle(step: number) {
    const panel = dialog.open ? dialog : $('play')
    const controls = [...panel.querySelectorAll<HTMLElement>('button:enabled, select:enabled, #game:not([inert])')]
      .filter((el) => !el.hidden)
    const index = controls.findIndex((el) => el === document.activeElement)
    controls[(index + step + controls.length) % controls.length]?.focus()
  }

  document.addEventListener('keydown', (event) => {
    if ($('play').hidden || event.altKey || event.ctrlKey || event.metaKey) return
    const vector = directions.get(event.key)
    if (dialog.open) {
      if (!vector) return
      cycle(vector[0] || vector[1])
    } else if (vector && event.target === document.body) {
      board.focus()
    } else if (event.target === board) {
      if (vector) scene.moveSelection(vector[0], vector[1])
      else if (event.key === 'Enter' || event.key === ' ') {
        if (!event.repeat) scene.chooseSelection()
      } else return
    } else return
    event.preventDefault()
  })

  // Only sample input while a standard controller is connected. The HUD
  // continues to update from the same game events as touch and keyboard.
  let running = false
  let previous = -1
  function readPad() {
    const pad = Array.from(navigator.getGamepads()).find((p) => p?.mapping === 'standard')
    if (!pad) {
      previous = -1
      running = false
      return
    }
    requestAnimationFrame(readPad)
    let key = pad.buttons.findIndex((button) => button.pressed)
    if (key < 0) {
      const [x, y] = pad.axes
      if (Math.abs(x) > 0.6) key = x < 0 ? 14 : 15
      else if (Math.abs(y) > 0.6) key = y < 0 ? 12 : 13
    }
    if (key === previous) return
    previous = key
    if (key < 0 || $('play').hidden || !document.hasFocus()) return
    document.body.classList.add('using-pad')
    const active = document.activeElement
    if (key === 4 || key === 5) return cycle(key === 4 ? -1 : 1)
    if (!dialog.open && (key === 1 || active === document.body)) return board.focus()
    if (key === 0) {
      if (active === board) scene.chooseSelection()
      else if (active === stage) board.focus()
      else if (active instanceof HTMLButtonElement) active.click()
    }
    if (key < 12 || key > 15) return
    const step = key % 2 ? 1 : -1
    if (active === board) scene.moveSelection(key >= 14 ? step : 0, key < 14 ? step : 0)
    else if (active === stage && key >= 14) {
      stage.selectedIndex = (stage.selectedIndex + step + stage.length) % stage.length
      stage.dispatchEvent(new Event('change'))
    } else cycle(step)
  }
  window.addEventListener('gamepadconnected', () => {
    if (running) return
    running = true
    requestAnimationFrame(readPad)
  })
  document.addEventListener('pointerdown', () => document.body.classList.remove('using-pad'))
}
