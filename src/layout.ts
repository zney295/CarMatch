import { CAPACITY } from './rules.ts'

// Logical units. The canvas renders at twice this resolution.
export const gameWidth = 600
export const maxGameHeight = 984
const verticalMargin = 92 // top curb, horizontal street curbs, bottom margin

export function boardLayout(cols: number, rows: number, portraitRatio = 0) {
  const available = Math.min(maxGameHeight, Math.max(740, Math.floor(gameWidth * portraitRatio)))
  // Keep lot cells and tray slots at an exact 1:1 scale, with room for the horizontal street between them.
  const fit = (w: number, h: number) =>
    Math.min((gameWidth - 42) / Math.max(w, CAPACITY), (available - verticalMargin) / (h + 1.65))
  const normal = fit(cols, rows)
  const sideways = fit(rows, cols)
  // Only turn the grid if doing so makes each touch target noticeably larger.
  const turned = portraitRatio > 0 && cols > rows && sideways >= normal * 1.05
  const cell = turned ? sideways : normal
  const gridWidth = (turned ? rows : cols) * cell
  const gridHeight = (turned ? cols : rows) * cell
  const streetHeight = Math.max(30, Math.min(48, Math.round(cell * 0.62)))
  const trayWidth = CAPACITY * cell
  const trayHeight = cell
  const height = Math.max(440, Math.ceil(gridHeight + streetHeight + trayHeight) + verticalMargin)
  const trayTop = height - 26 - trayHeight
  const trayY = trayTop + trayHeight / 2
  const streetY = trayTop - streetHeight / 2 - 11
  const top = Math.max(20, streetY - streetHeight / 2 - 15 - gridHeight)
  return {
    cols,
    turned,
    height,
    cell,
    gridWidth,
    gridHeight,
    left: (gameWidth - gridWidth) / 2,
    top,
    streetY,
    streetHeight,
    trayWidth,
    trayStep: cell,
    trayTop,
    trayHeight,
    trayY,
  }
}
export type BoardLayout = ReturnType<typeof boardLayout>

export function trayCenter(layout: BoardLayout, index: number) {
  return {
    x: (gameWidth - layout.trayWidth) / 2 + (index + 0.5) * layout.trayStep,
    y: layout.trayY,
  }
}

// The authored grid, solver and replay indices always stay in their original order.
export function cellCenter(layout: BoardLayout, index: number) {
  const { cols, turned, left, top, cell } = layout
  const col = (index % cols) + 0.5
  const row = Math.floor(index / cols) + 0.5
  return {
    x: left + (turned ? row : col) * cell,
    y: top + (turned ? cols - col : row) * cell,
  }
}

// Use screen coordinates even when portrait mode turns the original grid.
// If a car just departed, stay close to its space without revealing a legal move.
export function focusCar(layout: BoardLayout, cars: Iterable<number>, from: number, dx: number, dy: number) {
  const origin = cellCenter(layout, from)
  let target: number | undefined
  let best = Infinity
  for (const i of cars) {
    const point = cellCenter(layout, i)
    const x = point.x - origin.x
    const y = point.y - origin.y
    const forward = x * dx + y * dy
    if ((dx || dy) && forward <= 0) continue
    const distance = dx || dy ? forward + 2 * Math.abs(x * dy - y * dx) : Math.hypot(x, y)
    if (distance < best) {
      best = distance
      target = i
    }
  }
  return target
}

export function gridPoint(layout: BoardLayout, x: number, y: number) {
  const col = (x - layout.left) / layout.cell
  const row = (y - layout.top) / layout.cell
  return layout.turned ? { x: layout.cols - row, y: col } : { x: col, y: row }
}
