import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initial, moves, readLevels, status, take, type Level } from '../src/rules.ts'
import { solve } from '../src/solver.ts'
import { carOrder, remix, pattern } from '../src/remix.ts'
import { generate } from '../src/generator.ts'
import { defaults } from '../src/policy.ts'

const [demo] = readLevels(JSON.parse(readFileSync('examples/levels.json', 'utf8')))
function rng(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

function verify(source: Level, previous: string, seed: number) {
  const snapshot = structuredClone(source)
  const variant = remix(source, previous, rng(seed))
  assert.ok(variant)
  assert.deepEqual(source, snapshot)
  assert.equal(variant.id, source.id)
  assert.equal(variant.trayCapacity, source.trayCapacity)
  const cars = carOrder(variant)
  assert.notEqual(cars, carOrder(source))
  assert.notEqual(cars, previous)
  const groups = (s: string) => [...new Set(s)].map((c) => s.split(c).length - 1).sort((a, b) => a - b)
  assert.deepEqual(groups(cars), groups(carOrder(source)))
  const mask = (s: string) => s.replace(/[RGBYPO]/g, '*')
  assert.deepEqual(variant.rows.map(mask), source.rows.map(mask))
  assert.deepEqual(variant.rotary?.center, source.rotary?.center)
  assert.equal(mask(variant.rotary?.slots.join('') ?? ''), mask(source.rotary?.slots.join('') ?? ''))
  const fresh = readLevels([variant])[0]
  let state = initial(fresh)
  const result = solve(state)
  assert.equal(result.outcome, 'solved')
  for (const at of result.order) {
    const move = moves(state).find((m) => m.at === at)
    assert.ok(move)
    state = take(state, move).next
  }
  assert.equal(status(state), 'win')
  return { cars, capacity: result.minCapacity }
}

test('retry changes both palette and the car group positions on the sample', () => {
  const signature = (s: string) => [...s].map((c) => s.indexOf(c))
  const sample = structuredClone(demo)
  sample.randomization = { ...defaults, mode: 2, minTray: 5, maxTray: 5 }
  sample.library = generate(sample)
  let previous = carOrder(sample)
  for (let seed = 1; seed <= 12; seed++) {
    const { cars, capacity } = verify(sample, previous, seed)
    assert.ok([...cars].some((c) => !previous.includes(c)))
    assert.notDeepEqual(signature(cars), signature(previous))
    assert.notDeepEqual(signature(cars), signature(carOrder(demo)))
    assert.ok(sample.library.variants.some((v) => pattern(v.order) === pattern(cars)))
    assert.equal(capacity, 5)
    previous = cars
  }
})

test('rotary slots and board share the same color groups and keep all gaps', () => {
  const [ring] = readLevels([
    {
      id: 'ring',
      rows: ['.....', '.....', '.....', 'RR..G', 'B.X.B'],
      rotary: { center: [2, 1], slots: [...'B.GRG.'] },
    },
  ])
  const { cars } = verify(ring, carOrder(ring), 12)
  assert.notEqual(cars.slice(-4), carOrder(ring).slice(-4))
})
test('recolor fallback works for one color and constrained seven-slot levels', () => {
  for (const level of readLevels([
    { id: 'mono', rows: ['XRRR'] },
    { id: 'tight', rows: ['XRRGGBBRGB'] },
  ])) {
    const previous = verify(level, carOrder(level), 7).cars
    verify(level, previous, 12)
  }
})
test('rejects an unsolvable level instead of silently reshuffling its design', () => {
  const [dead] = readLevels([{ id: 'blocked', rows: ['X#RRR'] }])
  assert.equal(remix(dead, carOrder(dead), rng(1)), null)
})
