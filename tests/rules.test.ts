import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initial, moves, status, take, readLevels, label } from '../src/rules.ts'
import { solve } from '../src/solver.ts'

const levels = readLevels(JSON.parse(readFileSync('examples/levels.json', 'utf8')))
const start = initial(levels[0])
function play(cells: string) {
  let s = start
  for (const cell of cells.split(' ')) {
    const m = moves(s).find((m) => label(m.at, s.width) === cell)
    assert.ok(m)
    s = take(s, m).next
  }
  return s
}
test('BFS finds the three shortest routes, cannot cross walls or wrap rows', () => {
  assert.deepEqual(
    moves(start).map((m) => m.path),
    [
      [17, 22],
      [15, 20, 21, 22],
      [19, 24, 23, 22],
    ],
  )
  assert.equal(moves({ ...start, board: '##X' + 'R##', width: 3 }).length, 0)
  assert.deepEqual(moves({ ...start, board: 'X..RX', width: 5 })[0].path, [3, 4])
  assert.throws(() => play('A1'))
  assert.throws(() => play('A4 A4'))
})
test('last slot resolves a triple before loss', () => {
  const s = play('A4 A3 A2 C4 C3 E4 A1')
  assert.equal(status(s), 'playing')
  assert.equal(s.tray, 'YGGB')
})
test('dead branch, full tray, blocked and timeout stay distinct', () => {
  const s = play('A4 A3 C4 C3 E4 E3')
  assert.equal(status(s), 'playing')
  assert.equal(solve(s).outcome, 'dead')
  assert.equal(solve(s).dead.length, 3)
  for (const m of moves(s)) assert.equal(status(take(s, m).next), 'full')
  assert.equal(status({ ...start, board: 'X#RRR' }), 'blocked')
  assert.equal(solve(start, 0).outcome, 'unknown')
})
test('solution replays and minimum capacity is sharp', () => {
  const a = solve(start)
  assert.equal(a.order.length, 12)
  assert.equal(a.safe.length, 3)
  assert.equal(status(play(a.order.map((i) => label(i, 5)).join(' '))), 'win')
  assert.equal(a.minCapacity, 5)
  assert.equal(solve({ ...start, capacity: 4 }).outcome, 'dead')
})
test('reject broken data, allow incomplete editor drafts', () => {
  for (const rows of [['RRX'], ['RRR'], ['XRRR', '##'], ['X?RRR']])
    assert.throws(() => readLevels([{ ...levels[0], rows }]))
  assert.throws(() => readLevels([...levels, ...levels]))
  assert.equal(readLevels([{ ...levels[0], rows: ['..'] }], true).length, 1)
})
