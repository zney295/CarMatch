import { moves, take, type Move, type State } from './rules.ts'

export type Trip<T> = {
  vehicle: T
  move: Move
  distance: number
  phase: 'driving' | 'leaving' | 'clear'
  slot: number
  match: boolean
  color: string
}

const gap = 1.17 // grid cells, with extra room for the nose at a bend

// The rule state includes every accepted tap. Sprites can lag behind it, but
// enter the tray in the same order, using the slot reserved by take().
export class Traffic<T> {
  state: State
  choices: Move[]
  readonly road: Trip<T>[] = []
  readonly rotations: number[] = []
  private readonly occupied = new Map<number, number>()

  constructor(state: State) {
    this.state = state
    this.choices = moves(state)
  }

  depart(at: number, vehicle: T) {
    if (at === this.state.wheel?.gate && this.rotations.length) return
    const move = this.choices.find((m) => m.at === at)
    if (!move) return
    const color = this.state.board[at]
    const { next, steps, slot, match } = take(this.state, move)
    const trip: Trip<T> = { vehicle, move, color, slot, match, distance: 0, phase: 'driving' }
    this.road.push(trip)
    if (steps) this.rotations.push(steps)
    this.state = next
    this.choices = moves(next)
    return trip
  }

  // Earlier taps have right of way at shared cells. The leader can never need
  // a later car's starting cell: it was still occupied when BFS chose its path.
  advance(cells: number) {
    this.occupied.clear()
    for (const trip of this.road) {
      if (trip.phase === 'clear') continue
      const path = trip.move.path
      const end = path.length - 1
      let to = Math.min(end, trip.distance + cells)
      for (let i = 0; i < path.length; i++) {
        const clearance = this.occupied.get(path[i])
        if (clearance !== undefined) to = Math.min(to, i - clearance)
      }
      trip.distance = Math.max(trip.distance, to)
      for (let i = 0; i < path.length; i++) {
        const clearance = gap - Math.max(0, trip.distance - i)
        if (clearance > 0) this.occupied.set(path[i], clearance)
      }
    }
  }

  beginParking() {
    const first = this.road[0]
    if (!first || first.phase !== 'driving' || first.distance < first.move.path.length - 1) return
    first.phase = 'leaving'
    return first
  }
}
