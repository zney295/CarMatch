import {
  allCells,
  colors,
  initial,
  moves,
  take,
  status,
  label,
  footprint,
  slotLayout,
  type Level,
} from './rules.ts'
import { defaults, sourceKey, accepts, type Library, type Entry } from './policy.ts'
import { solve } from './solver.ts'

// Stable compact storage: occupied board cells in row order, then occupied slots.
export function carOrder(level: Level) {
  return [...allCells(level)].filter((c) => colors.includes(c)).join('')
}

export function place(source: Level, order: string): Level {
  let i = 0
  const fill = (cell: string) => (colors.includes(cell) ? order[i++] : cell)
  const result = { ...source, rows: source.rows.map((row) => [...row].map(fill).join('')) }
  delete result.library
  if (source.rotary) result.rotary = { ...source.rotary, slots: source.rotary.slots.map(fill) }
  return result
}

export function shuffle(values: string[], random: () => number) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[values[i], values[j]] = [values[j], values[i]]
  }
  return values
}

// A palette swap alone leaves this pattern unchanged (e.g. RGR and BYB).
export function pattern(order: string) {
  const ids = [...new Set(order)]
  return [...order].map((c) => ids.indexOf(c)).join('')
}

export function carCells(level: Level) {
  const w = level.rows[0].length
  const board = [...level.rows.join('')].flatMap((c, i) => (colors.includes(c) ? [label(i, w)] : []))
  const wheel = level.rotary
  const ring = wheel
    ? wheel.slots.flatMap((c, i) =>
        c === '.' ? [] : [label(footprint(wheel, w)[slotLayout.indexOf(i)], w)],
      )
    : []
  return { board, ring, all: [...board, ...ring] }
}

export function replayWins(level: Level, solution: number[], capacity = level.trayCapacity) {
  if (!Array.isArray(solution) || solution.length !== carOrder(level).length) return false
  let state = initial(level)
  state.capacity = capacity
  for (const at of solution) {
    const move = moves(state).find((m) => m.at === at)
    if (!move) return false
    state = take(state, move).next
  }
  return status(state) === 'win'
}

const sorted = (s: string) => [...s].sort().join('')
export function validOrder(level: Level, order: string) {
  const original = carOrder(level)
  if (typeof order !== 'string' || order.length !== original.length) return false
  const cells = carCells(level),
    n = cells.board.length
  return (
    sorted(order.slice(0, n)) === sorted(original.slice(0, n)) &&
    sorted(order.slice(n)) === sorted(original.slice(n)) &&
    (level.randomization?.locked ?? []).every((cell) => {
      const i = cells.all.indexOf(cell)
      return i >= 0 && order[i] === original[i]
    })
  )
}

function validEntry(level: Level, entry: Entry) {
  const stats = entry?.stats
  return (
    typeof entry?.id === 'string' &&
    Number.isInteger(entry.seed) &&
    stats &&
    [
      stats.minTray,
      stats.safe,
      stats.openings,
      stats.random,
      stats.greedy,
      stats.firstMatch,
      stats.states,
    ].every(Number.isFinite) &&
    Number.isInteger(stats.minTray) &&
    stats.minTray >= 3 &&
    stats.minTray <= level.trayCapacity &&
    validOrder(level, entry.order) &&
    replayWins(place(level, entry.order), entry.solution, stats.minTray)
  )
}

// Treat imported libraries as untrusted. A stale or broken pack never replaces its base.
export function validLibrary(level: Level, lib: Library) {
  const policy = level.randomization ?? defaults
  if (
    !lib ||
    lib.source !== sourceKey(level) ||
    lib.base?.order !== carOrder(level) ||
    !validEntry(level, lib.base) ||
    !Array.isArray(lib.variants) ||
    lib.variants.length > (policy.mode === 1 ? 0 : policy.count) ||
    !Number.isInteger(lib.attempts)
  )
    return false
  const seen = new Set([pattern(lib.base.order)])
  for (const entry of lib.variants) {
    if (
      !validEntry(level, entry) ||
      !accepts(entry.stats, policy, lib.base.stats) ||
      seen.has(pattern(entry.order))
    )
      return false
    seen.add(pattern(entry.order))
  }
  return true
}

// Apply a bijection to the palette. A locked cell pins its entire color group.
export function paint(source: Level, order: string, previous: string, random: () => number) {
  const original = carOrder(source)
  const cells = carCells(source).all
  const pinned = new Set(source.randomization?.locked.map((cell) => original[cells.indexOf(cell)]))
  const groups = [...new Set(order)].filter((c) => !pinned.has(c))
  if (!groups.length) return order
  const palette = shuffle(
    [...colors].filter((c) => !pinned.has(c)),
    random,
  )
  const fresh = palette.findIndex((c) => !previous.includes(c))
  if (fresh > 0) palette.unshift(...palette.splice(fresh, 1))
  for (let offset = 0; offset < palette.length; offset++) {
    const result = [...order]
      .map((c) => (pinned.has(c) ? c : palette[(groups.indexOf(c) + offset) % palette.length]))
      .join('')
    if (result !== original && result !== previous) return result
  }
  return order
}

export function remix(source: Level, previous: string, random = Math.random): Level | null {
  const original = carOrder(source)
  const lib = source.library
  let order = original
  if (lib && validLibrary(source, lib)) {
    const pool = lib.variants.filter((v) => pattern(v.order) !== pattern(previous))
    if (pool.length) order = pool[Math.floor(random() * pool.length)].order
  } else if (!original || solve(initial(source), 350).outcome !== 'solved') return null
  return place(source, paint(source, order, previous, random))
}
