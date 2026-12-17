import type { Level } from './rules.ts'

export type Policy = {
  mode: 1 | 2 | 3
  seed: number
  count: number
  minTray: number
  maxTray: number
  randomMin: number
  randomMax: number
  greedyMin: number
  greedyMax: number
  safeMin: number
  allSafe: boolean
  locked: string[]
}

export type Metrics = {
  random: number
  greedy: number
  firstMatch: number
  safe: number
  openings: number
  minTray: number
  states: number
}

export type Entry = {
  id: string
  seed: number
  order: string
  solution: number[]
  stats: Metrics
}

export type Library = {
  source: string
  base: Entry
  variants: Entry[]
  attempts: number
}

export const defaults: Policy = {
  mode: 3,
  seed: 42,
  count: 10,
  minTray: 3,
  maxTray: 7,
  randomMin: 0,
  randomMax: 100,
  greedyMin: 0,
  greedyMax: 100,
  safeMin: 1,
  allSafe: true,
  locked: [],
}

export function parsePolicy(value: Policy): Policy {
  if (
    !value ||
    ![1, 2, 3].includes(value.mode) ||
    typeof value.allSafe !== 'boolean' ||
    !Array.isArray(value.locked) ||
    value.locked.some((cell) => typeof cell !== 'string' || !/^[A-P]([1-9]|1[0-6])$/.test(cell))
  )
    throw Error('Cấu hình xáo xe hoặc tọa độ khóa không hợp lệ.')
  const result = { ...defaults }
  for (const key of Object.keys(defaults) as (keyof Policy)[]) {
    if (key === 'mode' || key === 'locked' || key === 'allSafe') continue
    const n = value[key]
    const [min, max] =
      key === 'seed'
        ? [0, 4294967295]
        : key === 'count'
          ? [1, 10]
          : key === 'safeMin'
            ? [0, 256]
            : key.endsWith('Tray')
              ? [3, 7]
              : [0, 100]
    if (!Number.isInteger(n) || n < min || n > max) throw Error('Kiểm tra giới hạn của ' + key + '.')
    result[key] = n
  }
  if (
    result.minTray > result.maxTray ||
    result.randomMin > result.randomMax ||
    result.greedyMin > result.greedyMax
  )
    throw Error('Cận dưới phải nhỏ hơn hoặc bằng cận trên.')
  return { ...result, mode: value.mode, allSafe: value.allSafe, locked: [...new Set(value.locked)].sort() }
}

export function layoutKey(level: Level) {
  return JSON.stringify([level.rows, level.rotary?.center, level.rotary?.slots, level.trayCapacity])
}

// Bump the version when the movement, match or scoring rules change.
export function sourceKey(level: Level) {
  return JSON.stringify([1, layoutKey(level), level.randomization ?? defaults])
}

export function accepts(stats: Metrics, p: Policy, base?: Metrics) {
  const within = (v: number, low: number, high: number) => v >= low - 1e-8 && v <= high + 1e-8
  if (p.mode === 3) {
    // Recompute against the current design. Old manual ranges can be stale after edits.
    return (
      !!base &&
      stats.minTray === base.minTray &&
      stats.safe === base.safe &&
      stats.openings === base.openings &&
      within(stats.random, base.random - 5, base.random + 5) &&
      within(stats.greedy, base.greedy - 5, base.greedy + 5) &&
      within(stats.firstMatch, base.firstMatch - 1, base.firstMatch + 1)
    )
  }
  return (
    within(stats.minTray, p.minTray, p.maxTray) &&
    within(stats.random, p.randomMin, p.randomMax) &&
    within(stats.greedy, p.greedyMin, p.greedyMax) &&
    stats.safe >= p.safeMin &&
    (!p.allSafe || stats.safe === stats.openings)
  )
}
