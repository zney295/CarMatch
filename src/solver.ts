import { moves, take, status, type State } from './rules.ts'

export type Analysis = {
  outcome: 'solved' | 'dead' | 'unknown'
  order: number[]
  safe: number[]
  dead: number[]
  untested: number
  minCapacity?: number
  states: number
}

// With fixed starting state and capacity, remaining cells and wheel determine tray counts
// modulo three. Tray order only affects animation, never reachability.
export function solve(start: State, budget = 3000): Analysis {
  const end = performance.now() + budget
  const a: Analysis = { outcome: 'unknown', order: [], safe: [], dead: [], untested: 0, states: 0 }
  let memo = new Map<string, number[] | null>()
  function search(s: State): number[] | null | undefined {
    if (s.tray.length >= s.capacity) return null
    const key = s.wheel ? s.board + ':' + s.wheel.slots.join('') : s.board
    if (memo.has(key)) return memo.get(key)
    if (performance.now() >= end || a.states >= 120000) return undefined
    a.states++
    const options = moves(s)
    if (status(s, options) === 'win') return []
    const score = (at: number) =>
      s.tray.indexOf(s.board[at]) === -1 ? 0 : s.tray.includes(s.board[at].repeat(2)) ? 2 : 1
    options.sort((x, y) => score(y.at) - score(x.at))
    for (const m of options) {
      const tail = search(take(s, m).next)
      if (tail === undefined) return undefined
      if (tail) {
        const answer = [m.at, ...tail]
        memo.set(key, answer)
        return answer
      }
    }
    memo.set(key, null)
    return null
  }
  const path = search(start)
  const choices = moves(start)
  if (path === undefined) {
    a.untested = choices.length
    return a
  }
  if (path === null) {
    a.outcome = 'dead'
    a.dead = choices.map((m) => m.at)
    return a
  }
  a.outcome = 'solved'
  a.order = path
  // Find minimum feasible capacity by monotonic binary search.
  const mainMemo = memo
  let low = Math.max(3, start.tray.length + 1),
    high = start.capacity
  while (low < high) {
    const capacity = Math.floor((low + high) / 2)
    memo = new Map()
    const result = search({ ...start, capacity })
    if (result === undefined) break
    if (result) {
      high = capacity
      a.order = result
    } else low = capacity + 1
  }
  if (low === high) a.minCapacity = low
  memo = mainMemo
  for (const m of choices) {
    const result = m.at === a.order[0] ? a.order : search(take(start, m).next)
    if (result === undefined) a.untested++
    else (result ? a.safe : a.dead).push(m.at)
  }
  return a
}
