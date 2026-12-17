import { colors } from './rules.ts'

// x and y are fractional grid coordinates. Only small touch targets borrow
// space from empty road or the curb. Never prefer a movable car over a blocked one.
export function carAt(board: string, width: number, x: number, y: number, touchCellPx = Infinity) {
  const col = Math.floor(x)
  const row = Math.floor(y)
  const index = (cx: number, cy: number) =>
    cx < 0 || cx >= width || cy < 0 || cy * width >= board.length ? -1 : cy * width + cx
  const direct = index(col, row)
  if (direct !== -1 && board[direct] !== '.') return colors.includes(board[direct]) ? direct : -1
  if (touchCellPx >= 40 || touchCellPx <= 0) return -1

  const radius = Math.min(0.7, 20 / touchCellPx)
  let nearest = -1
  let distance = radius
  for (const [cx, cy] of [
    [col - 1, row],
    [col + 1, row],
    [col, row - 1],
    [col, row + 1],
  ]) {
    const i = index(cx, cy)
    if (i === -1 || !colors.includes(board[i])) continue
    const d = Math.hypot(x - cx - 0.5, y - cy - 0.5)
    if (d < distance) {
      nearest = i
      distance = d
    } else if (Math.abs(d - distance) < 1e-6) nearest = -1
  }
  return nearest
}
