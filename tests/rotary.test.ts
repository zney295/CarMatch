import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, moves, readLevels, remainingCars, status, take, type State } from '../src/rules.ts'
import { solve } from '../src/solver.ts'

const rotor = {
  id: 'test',
  trayCapacity: 7,
  rows: ['.....', '.....', '.....', '.....', '..X..'],
  rotary: { center: [2, 1], slots: [...'RGBRGB'] },
}
function turn(s: State, at: number) {
  const m = moves(s).find((m) => m.at === at)
  assert.ok(m)
  return take(s, m)
}

test('only seven slots are playable, including a triple that clears on slot seven', () => {
  const lane = (row: string) => initial(readLevels([{ id: 'lane', rows: [row] }])[0])
  const seven = lane('XRRGGBBRGB')
  const a = solve(seven)
  assert.equal(seven.capacity, 7)
  assert.equal(a.minCapacity, 7)
  assert.equal(status(a.order.reduce((s, i) => turn(s, i).next, seven)), 'win')
  const eight = lane('XRRGGBBYRGBYY')
  assert.equal(solve(eight).outcome, 'dead')
  assert.equal(solve(eight).minCapacity, undefined)
  const other = { id: 'bad', trayCapacity: 8, rows: ['XRRR'] }
  assert.throws(() => readLevels([other]), /7/)
  assert.equal(initial(other).capacity, 7)
  assert.equal(readLevels([other], true)[0].trayCapacity, 7)
  const mixed = solve(lane('YXRRGGBBRGBYY'))
  assert.deepEqual(mixed.safe, [2])
  assert.deepEqual(mixed.dead, [0])
})

test('wheel never permits a side exit, even when the entry is blocked by a movable car', () => {
  const s = initial(readLevels([{ ...rotor, rows: ['.....', '.....', '.....', '.RGB.', '..X..'] }])[0])
  assert.equal(remainingCars(s), 9)
  assert.ok(!moves(s).some((m) => m.at === 12))
  const next = turn(s, 17).next
  assert.ok(moves(next).some((m) => m.at === 12))
  assert.equal(next.board[12], 'B')
  assert.equal(s.board[12], 'R')
  assert.equal(remainingCars(next), 8)
})

test('clockwise rotation skips holes, retains the last car, stops on empty', () => {
  const l = readLevels(
    [
      {
        ...rotor,
        rows: ['.....', '.....', '.....', '...G.', '..X..'],
        rotary: { center: [2, 1], slots: [...'G..R..'] },
      },
    ],
    true,
  )[0]
  const a = turn(initial(l), 12)
  assert.equal(a.steps, 3)
  assert.equal(a.next.board[12], 'G')
  const b = turn(a.next, 18)
  assert.equal(b.steps, 0)
  assert.equal(b.next.board[12], 'G')
  const c = turn(b.next, 12)
  assert.equal(c.steps, 0)
  assert.equal(c.next.board[12], '#')
  assert.equal(remainingCars(c.next), 0)
})

test('an external triple advances the wheel only once', () => {
  const l = readLevels([
    {
      ...rotor,
      rows: ['.....', '.....', '.....', 'YYY..', '..X..'],
      rotary: { center: [2, 1], slots: [...'RRRGGG'] },
    },
  ])[0]
  const s = turn(turn(initial(l), 15).next, 16).next
  const third = turn(s, 17)
  assert.equal(third.match, true)
  assert.equal(third.steps, 1)
  assert.deepEqual(third.next.wheel!.slots, [...'GGGRRR'])
})

test('solve and replay with wheel and empty gate on load', () => {
  for (const slots of ['RRRGGG', 'R.R.R.', 'RGBRGB']) {
    const rows = slots === 'RGBRGB' ? ['.....', '.....', '.....', '.RGB.', '..X..'] : rotor.rows
    const l = readLevels([{ ...rotor, rows, rotary: { ...rotor.rotary, slots: [...slots] } }])[0]
    let state = initial(l)
    const a = solve(state)
    assert.equal(a.outcome, 'solved')
    assert.ok(a.minCapacity && a.minCapacity <= 7)
    if (a.minCapacity > 3) assert.equal(solve({ ...state, capacity: a.minCapacity - 1 }).outcome, 'dead')
    const minimum = a.order.reduce((s, i) => turn(s, i).next, { ...state, capacity: a.minCapacity })
    assert.equal(status(minimum), 'win')
    assert.equal(a.order.length, remainingCars(state))
    for (const i of a.order) state = turn(state, i).next
    assert.equal(status(state), 'win')
    assert.deepEqual(l.rotary!.slots, [...slots])
  }
})

test('reject invalid wheel geometry, malformed slots and unbalanced totals', () => {
  for (const center of [
    [0, 1],
    [2, 3],
    [1.5, 1],
  ]) {
    assert.throws(() => readLevels([{ ...rotor, rotary: { ...rotor.rotary, center } }]))
  }
  for (const slots of ['RGB', 'XXXXXX', 'RGBRGB']) {
    assert.throws(() => readLevels([{ ...rotor, rotary: { ...rotor.rotary, slots: [...slots] } }]))
  }
  assert.throws(() => readLevels([{ ...rotor, rows: ['.###.', ...rotor.rows.slice(1)] }]))
})
