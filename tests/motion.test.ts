import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lerpAngle, parkingCurve, pathPose, sampleCurve, spinPose } from '../src/motion.ts'

test('each passing wheel slot clicks once, with the same small overshoot for long turns', () => {
  for (let steps = 1; steps <= 5; steps++) {
    const positions = Array.from({ length: 101 }, (_, i) => spinPose(i / 100, steps))
    assert.equal(positions[0], 0)
    assert.equal(positions.at(-1), steps)
    assert.ok(Math.abs((Math.max(...positions) - steps) * 60 - 2.4) < 1e-6)
    const ticks = positions.map((t) => Math.floor(t + 0.5))
    assert.deepEqual(
      ticks.filter((x, i) => i && x !== ticks[i - 1]),
      Array.from({ length: steps }, (_, i) => i + 1),
    )
  }
})

test('car follows the corner tangent and lands exactly on the exit', () => {
  const road = [
    { x: 0, y: 0 },
    { x: 0, y: 100 },
    { x: 100, y: 100 },
  ]
  const mid = pathPose(road, 1)
  assert.ok(mid.x > 0 && mid.x < 10 && mid.y > 90 && mid.y < 100)
  assert.equal(mid.angle, -Math.PI / 4)
  assert.deepEqual(pathPose(road, 0), { x: 0, y: 0, angle: 0 })
  assert.deepEqual(pathPose(road, 2), { x: 100, y: 100, angle: -Math.PI / 2 })
})

test('parking curve routes straight out to the horizontal street, cruises, then turns into the bay', () => {
  const exit = { x: 520, y: 540 }
  const target = { x: 80, y: 690 }
  const streetY = 605
  const curve = parkingCurve(exit, target, streetY)
  assert.ok(curve.length > Math.hypot(target.x - exit.x, target.y - exit.y))
  const start = sampleCurve(curve, 0)
  const mid = sampleCurve(curve, 0.5)
  const end = sampleCurve(curve, 1)
  assert.equal(start.x, exit.x)
  assert.equal(start.y, exit.y)
  // Mid-journey cruises horizontally along the street facing left (+π/2)
  assert.ok(Math.abs(mid.y - streetY) < 1)
  assert.ok(Math.abs(mid.angle - Math.PI / 2) < 0.05)
  assert.equal(end.x, target.x)
  assert.equal(end.y, target.y)
  assert.ok(Math.abs(end.angle) < 1e-6)
  // Straight shot when aligned vertically
  const straight = parkingCurve({ x: 300, y: 540 }, { x: 300, y: 690 }, streetY)
  assert.ok(Math.abs(straight.length - 150) < 1e-6)
  // Shortest-arc angle interpolation never wraps the long way around ±π.
  const blended = lerpAngle(Math.PI * 0.9, -Math.PI * 0.9, 0.5)
  assert.ok(Math.abs(Math.abs(blended) - Math.PI) < 1e-6)
})
