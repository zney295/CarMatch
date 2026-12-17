type Point = { x: number; y: number }

export function wrapAngle(a: number) {
  let r = (a + Math.PI) % (Math.PI * 2)
  if (r < 0) r += Math.PI * 2
  return r - Math.PI
}

export function lerpAngle(from: number, to: number, t: number) {
  return from + wrapAngle(to - from) * t
}

// Distance is measured in grid steps. Round just the middle of a turn with a
// quadratic Bézier, preserving both the incoming and outgoing velocities.
export function pathPose(path: Point[], distance: number) {
  const last = path.length - 1
  const i = Math.min(last - 1, Math.floor(distance))
  const corner = Math.round(distance)
  const radius = 0.29
  if (corner > 0 && corner < last && Math.abs(distance - corner) < radius) {
    const a = path[corner - 1],
      b = path[corner],
      c = path[corner + 1]
    const t = (distance - corner + radius) / (2 * radius)
    const u = 1 - t
    const dx = (b.x - a.x) * u + (c.x - b.x) * t
    const dy = (b.y - a.y) * u + (c.y - b.y) * t
    return {
      x: b.x + radius * ((a.x - b.x) * u * u + (c.x - b.x) * t * t),
      y: b.y + radius * ((a.y - b.y) * u * u + (c.y - b.y) * t * t),
      angle: Math.atan2(-dx, dy),
    }
  }
  const a = path[i],
    b = path[i + 1]
  return {
    x: a.x + (b.x - a.x) * (distance - i),
    y: a.y + (b.y - a.y) * (distance - i),
    angle: Math.atan2(a.x - b.x, b.y - a.y),
  }
}

export type ParkingCurve = {
  points: { x: number; y: number; s: number }[]
  length: number
}

// Build a realistic parking-street route: drive straight out of the exit gate onto the
// horizontal street, cruise along the street lane, then turn cleanly into the target bay.
export function parkingCurve(exit: Point, target: Point, streetY: number): ParkingCurve {
  const dx = target.x - exit.x
  const raw: Point[] = []
  const push = (x: number, y: number) => {
    const last = raw[raw.length - 1]
    if (!last || Math.hypot(x - last.x, y - last.y) > 0.25) raw.push({ x, y })
  }

  const laneY = Math.max(exit.y + 14, Math.min(target.y - 16, streetY))
  const r = Math.min(20, Math.abs(dx) * 0.45, Math.abs(laneY - exit.y) * 0.78, Math.abs(target.y - laneY) * 0.78)

  if (Math.abs(dx) < 8 || r < 4) {
    // Straight shot when the target bay sits directly below the exit gate.
    for (let k = 0; k <= 16; k++) {
      const t = k / 16
      push(exit.x + dx * t, exit.y + (target.y - exit.y) * t)
    }
  } else {
    const sign = dx > 0 ? 1 : -1
    const sampleQuad = (p0: Point, p1: Point, p2: Point, steps: number) => {
      for (let k = 0; k <= steps; k++) {
        const t = k / steps
        const u = 1 - t
        push(
          u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
          u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
        )
      }
    }
    // 1. Straight down from exit gate to first bend
    push(exit.x, exit.y)
    const b1Start = { x: exit.x, y: laneY - r }
    const b1Corner = { x: exit.x, y: laneY }
    const b1End = { x: exit.x + sign * r, y: laneY }
    push(b1Start.x, b1Start.y)
    // 2. Smooth 90-degree turn onto the horizontal street
    sampleQuad(b1Start, b1Corner, b1End, 10)
    // 3. Straight cruise along the horizontal street
    const b2Start = { x: target.x - sign * r, y: laneY }
    const b2Corner = { x: target.x, y: laneY }
    const b2End = { x: target.x, y: laneY + r }
    push(b2Start.x, b2Start.y)
    // 4. Smooth 90-degree turn into the curbside bay
    sampleQuad(b2Start, b2Corner, b2End, 10)
    // 5. Pull straight into the bay center
    push(target.x, target.y)
  }

  const points: { x: number; y: number; s: number }[] = []
  let total = 0
  for (let i = 0; i < raw.length; i++) {
    if (i > 0) total += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y)
    points.push({ x: raw[i].x, y: raw[i].y, s: total })
  }
  return { points, length: total }
}

// Sample the street curve at normalized arc-length fraction u in [0, 1].
export function sampleCurve(curve: ParkingCurve, u: number) {
  const frac = Math.max(0, Math.min(1, u))
  const { points, length } = curve
  if (!length || points.length < 2) {
    const p = points[0] ?? { x: 0, y: 0 }
    return { x: p.x, y: p.y, angle: 0 }
  }
  const dist = frac * length
  let lo = 0
  let hi = points.length - 1
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (points[mid].s <= dist) lo = mid
    else hi = mid
  }
  const a = points[lo]
  const b = points[hi]
  const span = b.s - a.s
  const t = span > 1e-6 ? (dist - a.s) / span : 0
  const x = a.x + (b.x - a.x) * t
  const y = a.y + (b.y - a.y) * t
  const tangent = Math.atan2(a.x - b.x, b.y - a.y)
  // Smoothly align upright over the final bay pull-in.
  const settle = frac > 0.85 ? (frac - 0.85) / 0.15 : 0
  const smooth = settle * settle * (3 - 2 * settle)
  const angle = lerpAngle(tangent, 0, smooth)
  return { x, y, angle }
}

// Travel a fixed 2.4 degrees past the detent, even when skipping several slots.
export function spinPose(t: number, steps: number) {
  const overshoot = 2.4 / 60
  if (t < 0.8) {
    const u = t / 0.8
    return (steps + overshoot) * u * u * (3 - 2 * u)
  }
  return steps + (overshoot * (1 + Math.cos((t - 0.8) * 5 * Math.PI))) / 2
}
