import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, readLevels, status } from '../src/rules.ts'
import { Traffic } from '../src/traffic.ts'

function road(...rows: string[]) {
  return new Traffic<number>(initial({ id: 'test', rows, trayCapacity: 7 }))
}

// Reproduce only the sprite operations, using the reservations in tap order.
function landAll(t: Traffic<number>, tray = '') {
  const order: number[] = []
  while (t.road.length) {
    t.advance(Infinity)
    const trip = t.beginParking()
    assert.ok(trip)
    assert.equal(t.beginParking(), undefined)
    order.push(trip.vehicle)
    const cars = [...tray]
    cars.splice(trip.slot, 0, trip.color)
    assert.ok(cars.length <= 7)
    if (trip.match) assert.equal(cars.splice(trip.slot - 2, 3).join(''), trip.color.repeat(3))
    tray = cars.join('')
    t.road.shift()
  }
  assert.equal(tray, t.state.tray)
  return order
}

test('a rapid tap opens the next car immediately and a second tap cannot duplicate it', () => {
  const t = road('XRRR')
  assert.equal(t.depart(2, 2), undefined)
  for (const i of [1, 2, 3]) {
    assert.ok(t.depart(i, i))
    assert.equal(t.depart(i, i), undefined)
  }
  t.advance(0.8)
  const [a, b, c] = t.road
  assert.ok(a.distance > b.distance && b.distance > c.distance && c.distance > 0)
  assert.equal(t.beginParking(), undefined)
  assert.equal(status(t.state), 'win')
  assert.deepEqual(landAll(t), [1, 2, 3])
})

test('two independent lanes move together but a shorter route does not overtake an earlier tap', () => {
  const t = road('R...X#BX')
  const a = t.depart(0, 0)!,
    b = t.depart(6, 6)!
  t.advance(1)
  assert.equal(a.distance, 1)
  assert.equal(b.distance, 1)
  assert.equal(t.beginParking(), undefined)
  assert.deepEqual(landAll(t), [0, 6])
})

test('a merging vehicle waits for the exit to clear, then follows during landing', () => {
  const t = road('R..X..B')
  const a = t.depart(0, 0)!,
    b = t.depart(6, 6)!
  t.advance(1)
  assert.equal(a.distance, b.distance)
  t.advance(5)
  assert.equal(t.beginParking(), a)
  t.advance(1)
  assert.ok(b.distance <= 2)
  a.phase = 'clear'
  t.advance(3)
  assert.equal(b.distance, 3)
  assert.equal(t.beginParking(), undefined)
  t.road.shift()
  assert.deepEqual(landAll(t, 'R'), [6])
})

test('seven reservations lock a full tray, but a match on the last slot frees space for the next tap', () => {
  const lost = road('XRRGGBBYRGBYY')
  for (let i = 1; i <= 7; i++) assert.ok(lost.depart(i, i))
  assert.equal(status(lost.state), 'full')
  assert.equal(lost.depart(8, 8), undefined)
  assert.equal(landAll(lost).length, 7)
  const won = road('XRRGGBBRGB')
  for (let i = 1; i <= 9; i++) assert.ok(won.depart(i, i))
  assert.equal(won.road[6].match, true)
  assert.equal(landAll(won).length, 9)
  assert.equal(status(won.state), 'win')
})

test('reservations preserve grouped inserts across consecutive matches', () => {
  const t = road('XYGPYYGPGP')
  for (let i = 1; i <= 9; i++) assert.ok(t.depart(i, i))
  assert.deepEqual(
    t.road.slice(0, 5).map((m) => m.slot),
    [0, 1, 2, 1, 2],
  )
  assert.equal(landAll(t).length, 9)
  assert.equal(status(t.state), 'win')
})

test('only the gate waits during rotation, one spin is queued per valid tap', () => {
  const level = readLevels([
    {
      id: 'ring',
      rows: ['.....', '.....', '.....', 'R...G', '..X.B'],
      rotary: { center: [2, 1], slots: [...'RGBRGB'] },
    },
  ])[0]
  const t = new Traffic<number>(initial(level))
  assert.equal(t.depart(12, 12)?.color, 'R')
  assert.equal(t.depart(12, 12), undefined)
  assert.equal(t.depart(15, 15)?.color, 'R')
  assert.deepEqual(t.rotations, [1, 1])
  t.rotations.shift()
  assert.equal(t.depart(12, 12), undefined)
  t.rotations.shift()
  assert.equal(t.depart(12, 12)?.color, 'G')
  assert.deepEqual(landAll(t), [12, 15, 12])
})
