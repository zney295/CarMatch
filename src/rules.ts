import type { Policy, Library } from './policy.ts'
import { parsePolicy } from './policy.ts'

export const CAPACITY = 7
export type Rotary = { center: [number, number]; slots: string[] }
export type Level = {
  id: string
  rows: string[]
  trayCapacity: number
  rotary?: Rotary
  randomization?: Policy
  library?: Library
}
export const colors = 'RGBYPO'
export const names: Record<string, string> = {
  R: 'Đỏ',
  G: 'Xanh lá',
  B: 'Xanh dương',
  Y: 'Vàng',
  P: 'Tím',
  O: 'Cam',
  '#': 'Tường',
  '.': 'Tẩy',
  X: 'Lối ra',
  '@': 'Vòng xoay',
}
// Clockwise from 12 o'clock. The bottom-middle slot (3) is the only gate.
export const slotLayout = [5, 0, 1, -1, -1, -1, 4, 3, 2]
export function footprint(r: Rotary, width: number) {
  const [x, y] = r.center
  return slotLayout.map((_, i) => (y - 1 + Math.floor(i / 3)) * width + x - 1 + (i % 3))
}
export function placementError(rows: string[], r: Rotary) {
  const [x, y] = r.center
  const w = rows[0].length
  if (x < 1 || x >= w - 1 || y < 1 || y >= rows.length - 2)
    return 'Cần vùng 3×3 và một hàng bên dưới cho cửa ra.'
  const grid = rows.join('')
  return footprint(r, w).some((i) => grid[i] !== '.') ? 'Vùng 3×3 phải trống.' : ''
}
export function allCells(l: Level) {
  return l.rows.join('') + (l.rotary?.slots.join('') ?? '')
}

// Positive steps move clockwise. Never perform a full revolution for a lone car.
export function stepsToGate(slots: string[]) {
  for (let n = 1; n < 6; n++) if (slots[(9 - n) % 6] !== '.') return n
  return 0
}
function rotate(slots: string[], steps: number) {
  return steps ? slots.slice(-steps).concat(slots.slice(0, -steps)) : slots
}
export function advanceWheel(before: string[], takeGate: boolean) {
  const left = before.slice()
  if (takeGate) left[3] = '.'
  const steps = stepsToGate(left)
  return { steps, slots: rotate(left, steps) }
}
export const MAX_SIZE = 16
export function readLevels(input: unknown, drafts = false): Level[] {
  if (!Array.isArray(input)) throw Error('Cần một mảng các màn chơi.')
  const seen = new Set<string>()
  return input.map((level, i) => {
    const { id, rows, trayCapacity } = level ?? {}
    const prefix = 'Màn ' + (i + 1) + ' · '
    if (typeof id !== 'string' || !id.trim() || id.length > 40 || seen.has(id.trim()))
      throw Error(prefix + 'Tên trống, trùng hoặc dài quá 40 ký tự.')
    seen.add(id.trim())
    if (!drafts && trayCapacity !== undefined && trayCapacity !== CAPACITY)
      throw Error(prefix + 'Khay chơi phải có đúng 7 ô.')
    const w = rows?.[0]?.length
    if (!Array.isArray(rows) || !w || rows.length > MAX_SIZE || w > MAX_SIZE)
      throw Error(prefix + 'Kích thước lưới từ 1 đến 16 mỗi chiều.')
    rows.forEach((r, y) => {
      if (typeof r !== 'string' || r.length !== w)
        throw Error(prefix + 'Hàng ' + (y + 1) + ' sai chiều dài.')
      const x = r.search(/[^RGBYPO.#X]/)
      if (x !== -1) throw Error(prefix + 'Ký hiệu lạ ở ' + label(y * w + x, w))
    })
    const value: Level = { id: id.trim(), rows, trayCapacity: CAPACITY }
    if (level.randomization !== undefined) value.randomization = parsePolicy(level.randomization)
    if (level.rotary !== undefined) {
      const { center, slots } = level.rotary ?? {}
      if (
        !Array.isArray(center) ||
        center.length !== 2 ||
        !center.every(Number.isInteger) ||
        !Array.isArray(slots) ||
        slots.length !== 6 ||
        !slots.every((c) => typeof c === 'string' && /^[RGBYPO.]$/.test(c))
      )
        throw Error(prefix + 'Vòng xoay cần tâm [cột, hàng] và 6 vị trí xe.')
      value.rotary = { center: [center[0], center[1]], slots }
      const problem = placementError(rows, value.rotary)
      if (problem) throw Error(prefix + problem)
    }
    const error = issue(value)
    if (error && !drafts) throw Error(prefix + error)
    return value
  })
}

export function issue(level: Level) {
  const cells = allCells(level)
  if (level.rotary && !countCars(level.rotary.slots.join('')))
    return 'Hãy đặt xe vào vòng xoay hoặc xóa vòng.'
  if (!cells.includes('X')) return 'Hãy đặt ít nhất một lối ra.'
  if (!/[RGBYPO]/.test(cells)) return 'Hãy đặt xe vào bãi.'
  const invalid = [...colors].filter((c) => (cells.split(c).length - 1) % 3)
  return invalid.length
    ? 'Số xe mỗi màu phải chia hết cho 3. Kiểm tra ' + invalid.map((c) => names[c]).join(', ') + '.'
    : ''
}

export type State = {
  board: string
  tray: string
  width: number
  capacity: number
  wheel?: { gate: number; slots: string[] }
}
export type Move = { at: number; path: number[] }
export function initial(l: Level): State {
  const width = l.rows[0].length
  const state: State = { board: l.rows.join(''), width, tray: '', capacity: CAPACITY }
  if (l.rotary) {
    const cells = [...state.board]
    const area = footprint(l.rotary, width)
    for (const i of area) cells[i] = '#'
    const gate = area[7]
    const raw = l.rotary.slots
    const slots = rotate(raw, raw[3] === '.' ? stepsToGate(raw) : 0)
    // Only the gate is visible to BFS. Its other three neighbours are walls.
    cells[gate] = slots[3] === '.' ? '#' : slots[3]
    state.board = cells.join('')
    state.wheel = { gate, slots }
  }
  return state
}
export const label = (i: number, w: number) => String.fromCharCode(65 + (i % w)) + (1 + Math.floor(i / w))
export const countCars = (board: string) => board.replace(/[.#X]/g, '').length
export const remainingCars = (s: State) =>
  countCars(s.board) + (s.wheel?.slots.filter((c, i) => i !== 3 && c !== '.').length ?? 0)

// Multi-source BFS stops at the first car on each path. Every route ends at an exit.
export function moves({ board, width, tray, capacity }: State): Move[] {
  if (tray.length >= capacity) return []
  const queue: number[] = []
  const parent = new Int16Array(board.length).fill(-2)
  for (let i = 0; i < board.length; i++)
    if (board[i] === 'X') {
      parent[i] = -1
      queue.push(i)
    }
  const result: Move[] = []
  for (const p of queue) {
    for (const j of [p - width, p + width, p % width ? p - 1 : -1, (p + 1) % width ? p + 1 : -1]) {
      if (parent[j] !== -2 || board[j] === '#') continue
      parent[j] = p
      if (board[j] === '.') queue.push(j)
      else {
        const path: number[] = []
        for (let k = j; k !== -1; k = parent[k]) path.push(k)
        result.push({ at: j, path })
      }
    }
  }
  return result
}

// Accept only moves produced by moves(state). Insert beside matching cars, then clear.
export function take(s: State, m: Move) {
  const color = s.board[m.at]
  const last = s.tray.lastIndexOf(color)
  const slot = last < 0 ? s.tray.length : last + 1
  const filled = s.tray.slice(0, slot) + color + s.tray.slice(slot)
  const match = filled.slice(Math.max(0, slot - 2), slot + 1) === color.repeat(3)
  const next: State = {
    ...s,
    board: s.board.slice(0, m.at) + '.' + s.board.slice(m.at + 1),
    tray: match ? filled.replace(color.repeat(3), '') : filled,
  }
  let steps = 0
  if (s.wheel) {
    const { gate } = s.wheel
    const rotation = advanceWheel(s.wheel.slots, m.at === gate)
    const slots = rotation.slots
    steps = rotation.steps
    next.wheel = { gate, slots }
    next.board =
      next.board.slice(0, gate) + (slots[3] === '.' ? '#' : slots[3]) + next.board.slice(gate + 1)
  }
  return { next, filled, match, slot, steps }
}

export function status(s: State, available = moves(s)) {
  if (!s.tray && !remainingCars(s)) return 'win'
  if (s.tray.length >= s.capacity) return 'full'
  return available.length ? 'playing' : 'blocked'
}
