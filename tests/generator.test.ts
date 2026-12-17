import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { invalidateLibrary, readBook } from '../src/catalog.ts'
import { autoLibrary, generate, measure, prepareLibrary, verify } from '../src/generator.ts'
import { accepts, defaults, layoutKey } from '../src/policy.ts'
import {
  carCells,
  carOrder,
  pattern,
  place,
  remix,
  replayWins,
  validLibrary,
  validOrder,
} from '../src/remix.ts'
import { initial, readLevels } from '../src/rules.ts'
import { solve } from '../src/solver.ts'

// The editor can replace the entire public campaign with a single custom level.
const published = JSON.parse(readFileSync('examples/bundled.json', 'utf8'))
const book = readBook(published)

test('27-car rotary level uses exact rates beyond 50,000 states and produces verified variants', () => {
  const [level] = readLevels([
    {
      id: 'Large rotary',
      rows: [
        'B#######...#',
        '.#....G#...#',
        '.Y.....#...#',
        'YO####O##.##',
        '.#BGB#.....Y',
        '.#G###G###.#',
        '.#Y#BYB.##.#',
        '.#R####OP#PG',
        '.#.#######.#',
        'X#.........#',
      ],
      rotary: { center: [9, 1], slots: [...'BGRYPR'] },
      randomization: { ...defaults, mode: 2, count: 1 },
    },
  ])
  const lib = prepareLibrary(level)!
  const stats = lib.base.stats
  // Reference values from exhaustive traversal with moves() and take().
  assert.equal(stats.states, 136666)
  assert.equal(stats.minTray, 5)
  assert.equal(stats.safe, 1)
  assert.ok(Math.abs(stats.random - 1.2162921701524843) < 1e-8)
  assert.ok(Math.abs(stats.greedy - 73.41623213654191) < 1e-8)
  assert.ok(Math.abs(stats.firstMatch - 6.563398083826373) < 1e-8)
  assert.equal(lib.variants.length, 1)
  assert.equal(lib.variants[0].solution.length, 27)
  assert.equal(verify({ ...level, library: lib }), 'solved')
  assert.equal(prepareLibrary({ ...level, library: { ...lib, variants: [] } }), undefined)
  const automatic = generate({ ...level, randomization: { ...defaults, count: 1 } })
  assert.equal(automatic.variants[0].stats.minTray, 5)
  assert.ok(validLibrary({ ...level, randomization: { ...defaults, count: 1 } }, automatic))
})

test('a single lane with more than 31 cars uses the full state key', () => {
  const [l] = readLevels([
    {
      id: 'Long lane',
      rows: ['X' + 'R'.repeat(15), '#'.repeat(15) + 'R', 'R'.repeat(16), 'R' + '#'.repeat(15)],
    },
  ])
  const s = measure(l, solve(initial(l)))!
  assert.deepEqual([s.states, s.random, s.greedy, s.firstMatch], [33, 100, 100, 3])
})

test('all four bundled boards keep their layouts and verified packs, Hard Mode stays separate', () => {
  assert.deepEqual(book.slice(0, 4).map(layoutKey), readLevels(published).slice(0, 4).map(layoutKey))
  assert.deepEqual(
    book.slice(0, 4).map((l) => l.randomization?.mode),
    [1, 1, 2, 2],
  )
  assert.deepEqual(
    book.slice(0, 4).map((l) => l.library?.variants.length),
    [0, 0, 10, 10],
  )
  assert.deepEqual(readBook(JSON.parse(JSON.stringify(book))), book)
  for (const [i, l] of book.slice(0, 4).entries()) {
    assert.equal(verify(l), 'solved')
    const entries = [l.library!.base, ...l.library!.variants]
    assert.equal(new Set(entries.map((v) => pattern(v.order))).size, entries.length)
    for (const entry of entries) {
      assert.ok(accepts(entry.stats, l.randomization!))
      assert.equal(entry.stats.minTray, [3, 3, 5, 3][i])
      assert.equal(entry.stats.safe, [3, 3, 2, 5][i])
      assert.equal(entry.stats.openings, entry.stats.safe)
      assert.ok(replayWins(place(l, entry.order), entry.solution))
    }
  }
  const [hard] = readBook(JSON.parse(readFileSync('public/data/hard-mode.json', 'utf8')))
  assert.equal(hard.library, undefined)
  assert.equal(verify(hard), 'solved')
})

test('tier 1 only renames colors, preserving a working solution and difficulty', () => {
  for (const level of book.slice(0, 2)) {
    const original = carOrder(level)
    const copy = remix(level, original, () => 0.32)!
    assert.notEqual(carOrder(copy), original)
    assert.equal(pattern(carOrder(copy)), pattern(original))
    assert.ok(replayWins(copy, level.library!.base.solution))
    assert.deepEqual(measure(copy, solve(initial(copy))), level.library!.base.stats)
  }
})

test('tier 2 honors locks and separates the board and the wheel, including gaps', () => {
  const level = structuredClone(book[3])
  level.randomization = { ...defaults, mode: 2, count: 3, locked: ['A1', 'C1'] }
  const original = carOrder(level)
  const before = structuredClone(level)
  const lib = generate(level)
  assert.deepEqual(level, before)
  assert.deepEqual(lib, generate(level))
  assert.equal(lib.variants.length, 3)
  assert.ok(validLibrary(level, lib))
  level.library = lib
  for (const entry of lib.variants) {
    const candidate = place(level, entry.order)
    assert.deepEqual(carCells(candidate), carCells(level))
    assert.deepEqual([...candidate.rotary!.slots].sort(), [...level.rotary!.slots].sort())
    assert.ok(validOrder(level, entry.order))
  }
  const retry = remix(level, original, () => 0.12)!
  for (const cell of level.randomization.locked) {
    const i = carCells(level).all.indexOf(cell)
    assert.ok(i >= 0)
    assert.equal(carOrder(retry)[i], original[i])
  }
  const swapped = [...original]
  ;[swapped[1], swapped[8]] = [swapped[8], swapped[1]]
  assert.equal(validOrder({ ...level, randomization: defaults }, swapped.join('')), false)
})

test('stale, duplicate and corrupted variants cannot replace a valid authored layout', () => {
  for (const mutate of [
    (l) => {
      l.randomization!.seed++
    },
    (l) => {
      l.rows[0] = 'BRBY#'
    },
    (l) => {
      l.library!.variants[0].solution[0] = -1
    },
    (l) => {
      l.library!.variants[1] = l.library!.variants[0]
    },
  ] as Array<(l: (typeof book)[number]) => void>) {
    const l = structuredClone(book[2])
    mutate(l)
    assert.equal(verify(l), 'stale')
    const [loaded] = readBook([l])
    assert.equal(loaded.library, undefined)
    assert.deepEqual(loaded.rows, l.rows)
  }
  const tampered = structuredClone(book[2])
  tampered.library!.variants[0].stats.firstMatch++
  assert.equal(verify(tampered), 'stale')
})

test('unattainable constraints fall back to palette only and unknown metrics are never approved', () => {
  const level = structuredClone(book[2])
  level.randomization = { ...defaults, mode: 2, safeMin: 10 }
  level.library = generate(level)
  assert.equal(level.library.attempts, 200)
  assert.equal(level.library.variants.length, 0)
  assert.equal(pattern(carOrder(remix(level, carOrder(level))!)), pattern(carOrder(level)))
  assert.equal(measure(level, solve(initial(level)), 0), undefined)
  const [dead] = readLevels([{ id: 'blocked', rows: ['X#RRR'] }])
  assert.throws(() => generate(dead), /vô nghiệm/)
})

test('a forced first triple has exact probabilities and average turn even with locked colors', () => {
  const [l] = readLevels([{ id: 'forced', rows: ['XRRR'] }])
  l.randomization = { ...defaults, locked: ['B1'] }
  const stats = generate(l).base.stats
  assert.deepEqual([stats.random, stats.greedy, stats.firstMatch], [100, 100, 3])
  assert.equal(carOrder(remix(l, carOrder(l))!), 'RRR')
})

test('one design automatically produces replayable variants with the same shortest win and minimum tray', () => {
  const boards = readLevels(published)
  for (const board of boards.slice(2, 4)) {
    const snapshot = structuredClone(board)
    const lib = autoLibrary(board)!
    assert.deepEqual(board, snapshot)
    assert.ok(lib.variants.length > 0 && lib.variants.length <= 10)
    const base = lib.base
    assert.equal(base.solution.length, 12)
    assert.equal(base.stats.minTray, board.rotary ? 3 : 5)
    const saved = readBook(JSON.parse(JSON.stringify([{ ...board, library: lib }])))[0]
    assert.deepEqual(saved.library, lib)
    assert.equal(verify(saved), 'solved')
    assert.equal(autoLibrary(saved), undefined)
    for (const variant of lib.variants) {
      const candidate = place(board, variant.order)
      const result = solve(initial(candidate))
      assert.equal(variant.solution.length, base.solution.length)
      assert.equal(result.minCapacity, base.stats.minTray)
      assert.equal(result.safe.length, base.stats.safe)
      assert.equal(result.untested, 0)
      assert.ok(replayWins(candidate, variant.solution))
      assert.ok(Math.abs(variant.stats.random - base.stats.random) <= 5 + 1e-8)
      assert.ok(Math.abs(variant.stats.greedy - base.stats.greedy) <= 5 + 1e-8)
      assert.ok(Math.abs(variant.stats.firstMatch - base.stats.firstMatch) <= 1 + 1e-8)
    }
    const retry = remix(saved, carOrder(board), () => 0.2)!
    assert.notEqual(pattern(carOrder(retry)), pattern(carOrder(board)))
    assert.equal(solve(initial(retry)).minCapacity, base.stats.minTray)
  }
})

test('auto mode derives its limits from the sample even if the manual settings disagree', () => {
  const [board] = readLevels([published[2]])
  board.randomization = { ...defaults, minTray: 7, maxTray: 7, safeMin: 40, locked: ['A1'] }
  const lib = generate(board)
  assert.ok(lib.variants.length)
  assert.ok(validLibrary(board, lib))
  for (const v of lib.variants) {
    assert.equal(v.order[0], lib.base.order[0])
    assert.equal(v.stats.minTray, 5)
  }
  for (const bad of [{ minTray: 4 }, { safe: 1 }, { random: 70 }, { greedy: 90 }, { firstMatch: 3 }]) {
    const copy = structuredClone(lib)
    Object.assign(copy.variants[0].stats, bad)
    assert.equal(validLibrary(board, copy), false)
  }
  const altered = structuredClone(lib)
  altered.variants[0].solution.pop()
  assert.equal(validLibrary(board, altered), false)
})

test('an edited preset becomes a new template, explicit manual filters and saved exclusions survive', () => {
  const board = structuredClone(book[0])
  assert.equal(autoLibrary(board), undefined)
  board.rows = ['RRB', 'BRB', '.X.']
  invalidateLibrary(board)
  assert.equal(board.randomization!.mode, 3)
  assert.equal(board.library, undefined)
  const lib = autoLibrary(board)!
  assert.equal(lib.base.order, 'RRBBRB')
  lib.variants = []
  const saved = readBook([{ ...board, library: lib }])[0]
  assert.equal(autoLibrary(saved), undefined)
  assert.equal(pattern(carOrder(remix(saved, carOrder(board))!)), pattern(lib.base.order))
  const manual = structuredClone(book[2])
  manual.randomization!.randomMin = 75
  invalidateLibrary(manual)
  assert.equal(manual.randomization!.mode, 2)
  assert.equal(autoLibrary(manual), undefined)
})

test('an impossible swap, exhausted measurement and unsolvable template never approve arbitrary boards', () => {
  const [mono, dead] = readLevels([
    { id: 'one', rows: ['XRRR'] },
    { id: 'blocked', rows: ['X#RRR'] },
  ])
  assert.equal(autoLibrary(mono)!.variants.length, 0)
  assert.equal(autoLibrary(mono, 0), undefined)
  assert.throws(() => autoLibrary(dead), /vô nghiệm/)
})
