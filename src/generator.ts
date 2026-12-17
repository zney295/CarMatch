import { advanceWheel, colors, initial, moves, remainingCars, type Level } from './rules.ts'
import { carOrder, carCells, place, pattern, replayWins, shuffle, validLibrary } from './remix.ts'
import { solve, type Analysis } from './solver.ts'
import { defaults, accepts, sourceKey, type Metrics, type Library } from './policy.ts'

type Rates = { random: number; greedy: number; matched: number; turns: number }
const win: Rates = { random: 1, greedy: 1, matched: 0, turns: 0 }
const loss: Rates = { random: 0, greedy: 0, matched: 0, turns: 0 }

// Intern each wheel configuration once. Both kinds of moves advance it, but
// only taking the gate removes its car. The gate never becomes a through road.
function wheelStates(start?: string[]) {
  const ids = new Map<string, number>()
  const states: { color: number; afterParked: number; afterGate: number }[] = []
  function add(slots: string[]): number {
    const key = slots.join('')
    const known = ids.get(key)
    if (known !== undefined) return known
    const id = states.length
    ids.set(key, id)
    const state = { color: slots.length ? colors.indexOf(slots[3]) : -1, afterParked: id, afterGate: id }
    states.push(state)
    if (state.color >= 0) {
      state.afterParked = add(advanceWheel(slots, false).slots)
      state.afterGate = add(advanceWheel(slots, true).slots)
    }
    return id
  }
  add(start ?? [])
  return states
}

// Compute exact bot probabilities without running pathfinding for every branch.
// A parked car can only leave. Once its cell opens, all cars it can reach via
// the original empty roads become available and stay available until taken.
export function measure(level: Level, analysis: Analysis, budget = 2000): Metrics | undefined {
  if (budget <= 0 || analysis.outcome !== 'solved' || !analysis.minCapacity || analysis.untested) return
  const stop = performance.now() + budget
  const start = initial(level)
  const gate = start.wheel?.gate
  const wheel = wheelStates(start.wheel?.slots)
  const open = moves(start).map((m) => m.at)
  const board = start.board.replaceAll('X', '#')
  const carColors = [...board].map((c) => colors.indexOf(c))
  const flags = new Uint8Array(board.length) // 0 blocked, 1 available, 2 taken
  for (const at of open) flags[at] = 1
  let positions = 0
  const bits = carColors.map((color) => (color < 0 ? 0 : 1 << positions++))
  const neighbors = carColors.map((color, at) => {
    if (color < 0 || at === gate) return []
    const source = board.slice(0, at) + 'X' + board.slice(at + 1)
    return moves({ ...start, board: source }).map((m) => m.at)
  })
  const tray = new Uint8Array(colors.length)
  const cache = new Map<number | string, Rates>()
  function visit(mask: number, spin: number, filled: number, left: number): Rates | undefined {
    if (!left && !filled) return win
    if (filled >= start.capacity || !open.length) return loss
    // Remaining cells and wheel determine tray counts modulo 3. Keep the full
    // position vector for boards too big for a 32-bit mask.
    const key = positions <= 31 ? spin * 0x80000000 + mask : String.fromCharCode(spin, ...flags)
    const known = cache.get(key)
    if (known) return known
    if (cache.size >= 500000 || performance.now() >= stop) return
    const n = open.length
    const r = { random: 0, greedy: 0, matched: 0, turns: 0 }
    const wheelState = wheel[spin]
    let best = -1,
      ties = 0
    for (let i = 0; i < n; i++) {
      const at = open[i]
      const color = at === gate ? wheelState.color : carColors[at]
      const count = tray[color]
      const match = count === 2
      const nextSpin = at === gate ? wheelState.afterGate : wheelState.afterParked
      const vacated = at !== gate || wheel[nextSpin].color < 0
      // Update the available set in place and restore it before the next sibling.
      const last = open[n - 1]
      if (vacated) {
        open[i] = last
        open.pop()
        flags[at] = 2
        for (const j of neighbors[at])
          if (!flags[j]) {
            flags[j] = 1
            open.push(j)
          }
      }
      tray[color] = match ? 0 : count + 1
      const child = visit(vacated ? mask | bits[at] : mask, nextSpin, filled + (match ? -2 : 1), left - 1)
      if (!child) return
      tray[color] = count
      if (vacated) {
        while (open.length > n - 1) flags[open.pop()!] = 0
        flags[at] = 1
        open.push(last)
        open[i] = at
      }
      r.random += child.random / n
      if (count > best) {
        best = count
        ties = 0
        r.greedy = 0
      }
      if (count === best) {
        r.greedy += child.greedy
        ties++
      }
      r.matched += (match ? 1 : child.matched) / n
      r.turns += (match ? 1 : child.turns + child.matched) / n
    }
    r.greedy /= ties
    cache.set(key, r)
    return r
  }
  const rates = visit(0, 0, 0, remainingCars(start))
  if (!rates) return
  return {
    random: rates.random * 100,
    greedy: rates.greedy * 100,
    firstMatch: rates.turns / rates.matched,
    safe: analysis.safe.length,
    openings: analysis.safe.length + analysis.dead.length,
    minTray: analysis.minCapacity,
    states: cache.size,
  }
}

function rng(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

function buildLibrary(
  level: Level,
  progress?: (attempt: number, accepted: number) => void,
  budget = 15000,
): Library | undefined {
  const deadline = performance.now() + budget
  const remaining = (limit: number) => Math.min(limit, deadline - performance.now())
  const p = level.randomization ?? defaults
  const original = carOrder(level)
  const cells = carCells(level)
  if (p.locked.some((c) => !cells.all.includes(c))) throw Error('Chỉ khóa tọa độ đang có xe.')
  const a = solve(initial(level), remaining(3000)),
    stats = measure(level, a, remaining(2000))
  if (a.outcome === 'dead') throw Error('Màn gốc vô nghiệm với 7 ô.')
  if (!stats || !replayWins(level, a.order, stats.minTray)) return
  const base = { id: 'base', order: original, solution: a.order, stats, seed: p.seed }
  const lib: Library = { source: sourceKey(level), base, variants: [], attempts: 0 }
  if (p.mode === 1) return lib
  const indices = cells.all.flatMap((cell, i) => (p.locked.includes(cell) ? [] : [i]))
  const zones = [
    indices.filter((i) => i < cells.board.length),
    indices.filter((i) => i >= cells.board.length),
  ]
  const seen = new Set([pattern(original)])
  // Interleave single swaps with full shuffles to find close neighbours of hard designs.
  // When the manual ranges include the original, prefer near matches first.
  // Broader matches still count if there aren't enough close ones.
  const preferClose = p.mode === 2 && accepts(stats, p)
  const near: Library['variants'] = []
  const reserve: Library['variants'] = []
  const pairs =
    p.mode === 3 || preferClose
      ? zones.flatMap((zone) =>
          zone.flatMap((i, k) =>
            zone
              .slice(k + 1)
              .filter((j) => original[i] !== original[j])
              .map((j) => [i, j]),
          ),
        )
      : []
  const singlePairs = pairs.slice()
  const pick = rng(p.seed)
  const closeMode = p.mode === 3 || preferClose
  const multiBudget = performance.now() + Math.min(budget * 0.45, p.count * 1200)
  for (let n = 0; n < 200 && lib.variants.length < p.count && performance.now() < deadline; n++) {
    if (lib.variants.length + near.length >= p.count && performance.now() >= multiBudget) break
    const seed = (p.seed + n) >>> 0
    const random = rng(seed)
    const values = [...original]
    if (closeMode && (n % 4 === 0 || n % 4 === 1) && pairs.length) {
      const swaps = 2 + (Math.floor(n / 2) % 3)
      for (let k = 0; k < swaps; k++) {
        const [i, j] = pairs[Math.floor(random() * pairs.length)]
        if (values[i] !== values[j]) [values[i], values[j]] = [values[j], values[i]]
      }
    } else if (closeMode && n % 4 === 2 && singlePairs.length) {
      const [i, j] = singlePairs.splice(Math.floor(pick() * singlePairs.length), 1)[0]
      values[i] = original[j]
      values[j] = original[i]
    } else
      for (const zone of zones) {
        const bag = shuffle(
          zone.map((i) => original[i]),
          random,
        )
        zone.forEach((i, k) => (values[i] = bag[k]))
      }
    lib.attempts++
    if (n % 5 === 0) progress?.(n, lib.variants.length)
    const order = values.join(''),
      shape = pattern(order)
    if (seen.has(shape)) continue
    seen.add(shape)
    const candidate = place(level, order)
    const analysis = solve(initial(candidate), remaining(120))
    // One car leaves per turn. A complete replay proves this length is minimal.
    if (!analysis.minCapacity || analysis.untested || analysis.order.length !== a.order.length) continue
    const full = lib.variants.length + near.length + reserve.length >= p.count
    if (
      (p.mode === 3 || full) &&
      (analysis.minCapacity !== stats.minTray || analysis.safe.length !== stats.safe)
    )
      continue
    if (
      p.mode === 2 &&
      (analysis.minCapacity < p.minTray ||
        analysis.minCapacity > p.maxTray ||
        analysis.safe.length < p.safeMin ||
        (p.allSafe && analysis.dead.length))
    )
      continue
    const metrics = measure(candidate, analysis, remaining(2000))
    if (!metrics || !accepts(metrics, p, stats) || !replayWins(candidate, analysis.order, metrics.minTray))
      continue
    let changed = 0
    for (let i = 0; i < original.length; i++) if (original[i] !== order[i]) changed++
    const entry = { id: 'v' + (n + 1), seed, order, solution: analysis.order, stats: metrics }
    if (preferClose && !accepts(metrics, defaults, stats)) {
      if (!full) reserve.push(entry)
    } else if (changed <= 2 && (p.mode === 3 || preferClose)) {
      if (lib.variants.length + near.length < p.count) near.push(entry)
    } else lib.variants.push(entry)
  }
  lib.variants.push(...near.slice(0, p.count - lib.variants.length))
  lib.variants.push(...reserve.slice(0, p.count - lib.variants.length))
  return lib
}

export function generate(level: Level, progress?: (attempt: number, accepted: number) => void) {
  const library = buildLibrary(level, progress)
  if (!library) throw Error('Chưa đo đủ độ khó của mẫu. Không tạo bố cục chưa được kiểm chứng.')
  return library
}

// A saved pack (even an intentionally empty one) belongs to the designer.
export function autoLibrary(level: Level, budget?: number) {
  if (level.library || (level.randomization ?? defaults).mode !== 3) return
  return buildLibrary(level, undefined, budget)
}

// On publication, generate missing packs using the designer's own filters as well.
export function prepareLibrary(level: Level) {
  if (level.library || level.randomization?.mode === 1) return
  const lib = buildLibrary(level)
  if (level.randomization?.mode === 2 && !lib?.variants.length) return
  return lib
}

// Recompute scores on publication, including JSON imported from another machine.
export function verify(level: Level) {
  const lib = level.library
  if (!lib) return solve(initial(level)).outcome
  if (!validLibrary(level, lib)) return 'stale'
  for (const entry of [lib.base, ...lib.variants]) {
    const board = place(level, entry.order)
    const a = solve(initial(board)),
      stats = measure(board, a)
    if (!stats) return 'unknown'
    if ((Object.keys(stats) as (keyof Metrics)[]).some((k) => Math.abs(stats[k] - entry.stats[k]) > 1e-7))
      return 'stale'
  }
  return 'solved'
}
