import Phaser from 'phaser'
import { box, carArt, palette, wall } from './art'
import { bay, finish, lot, rack, seats, streetFrame, streetRoad, turntable } from './boardArt'
import { colors, initial, names, status, type Level, type State } from './rules'
import { Traffic, type Trip } from './traffic'
import type { Analysis } from './solver'

import { fx, hush, unlockAudio } from './audio'
import { lerpAngle, parkingCurve, pathPose, sampleCurve, spinPose } from './motion'
import { carAt } from './hitTest'
import {
  cellCenter,
  focusCar,
  gameWidth,
  gridPoint,
  maxGameHeight,
  trayCenter,
  type BoardLayout,
} from './layout'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const speed = (ms: number) => (reduced.matches ? 1 : ms)
export type Notify = (state: State, phase: ReturnType<typeof status>) => void

type Rider = {
  car: Phaser.GameObjects.Image
  scale: number
  path: { x: number; y: number }[]
  angle: number
}

export class Parking extends Phaser.Scene {
  private traffic!: Traffic<Rider>
  private get s() {
    return this.traffic.state
  }
  private get choices() {
    return this.traffic.choices
  }
  private layout!: BoardLayout
  private get cell() {
    return this.layout.cell
  }
  private get trayY() {
    return this.layout.trayY
  }
  private spinning = false
  private auto: number[] = []
  private replay = false
  private notify!: Notify
  private pad!: Phaser.Textures.CanvasTexture
  private discTexture!: Phaser.Textures.CanvasTexture
  private disc?: Phaser.GameObjects.Image
  private cars = new Map<number, Phaser.GameObjects.Image>()
  private selected?: number
  private cursor = document.getElementById('cursor')!
  private ring: (Phaser.GameObjects.Image | undefined)[] = []
  private diagnostic?: Worker
  private analysis?: Analysis
  private showMoves = false
  private tray: Phaser.GameObjects.Image[] = []
  private ready!: () => void

  constructor(ready: () => void) {
    super('parking')
    this.ready = ready
  }

  create() {
    this.cameras.main.setZoom(2).setOrigin(0, 0)
    for (const c of colors) this.textures.addCanvas(c, carArt(c))
    this.pad = this.textures.createCanvas('board', gameWidth * 2, maxGameHeight * 2)!
    this.discTexture = this.textures.createCanvas('rotary-seats', 600, 600)!
    // Some touch browsers only allow playback at the end of a gesture.
    this.input.on('pointerup', unlockAudio)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.clearSelection()
      if (!this.traffic || this.replay || !this.choices.length) return
      const i = this.indexAt(pointer)
      if (!this.cars.has(i)) return
      unlockAudio()
      this.choose(i)
    })
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.traffic) return
      this.input.setDefaultCursor(this.cars.has(this.indexAt(pointer)) ? 'pointer' : 'default')
    })
    this.ready()
  }

  private indexAt(pointer: Phaser.Input.Pointer) {
    const { x, y } = gridPoint(this.layout, pointer.x / 2, pointer.y / 2)
    return carAt(
      this.s.board,
      this.s.width,
      x,
      y,
      pointer.wasTouch ? (this.cell * this.scale.displaySize.width) / gameWidth : undefined,
    )
  }
  private pos(i: number) {
    return cellCenter(this.layout, i)
  }
  clearSelection() {
    this.selected = undefined
    this.cursor.hidden = true
    this.cursor.parentElement!.setAttribute('aria-label', 'Bãi xe')
  }
  moveSelection(dx = 0, dy = 0) {
    if (!this.traffic || this.replay || !this.choices.length) return this.clearSelection()
    const from = this.selected
    const target =
      from === undefined
        ? this.choices.find(({ at }) => this.cars.has(at))?.at
        : (focusCar(this.layout, this.cars.keys(), from, dx, dy) ?? (this.cars.has(from) ? from : undefined))
    if (target === undefined) return this.clearSelection()
    this.selected = target
    const { x, y } = this.pos(target)
    this.cursor.hidden = false
    this.cursor.style.left = (x / gameWidth) * 100 + '%'
    this.cursor.style.top = (y / this.layout.height) * 100 + '%'
    this.cursor.style.width = (this.cell / gameWidth) * 100 + '%'
    this.cursor.parentElement!.setAttribute('aria-label', 'Xe ' + names[this.s.board[target]].toLowerCase())
  }
  chooseSelection() {
    if (this.selected === undefined) return this.moveSelection()
    unlockAudio()
    this.choose(this.selected)
  }
  private slot(i: number) {
    return trayCenter(this.layout, i)
  }
  stopRound() {
    this.freezeRound()
    this.children.removeAll(true)
  }
  // Keep the last rendered board while the replay worker checks the next one.
  freezeRound() {
    this.clearSelection()
    hush()
    this.disc = undefined
    this.analysis = undefined
    this.diagnostic?.terminate()
    this.diagnostic = undefined
    this.ring = []
    this.tweens.killAll()
    this.time.removeAllEvents()
    this.cars.clear()
    this.tray = []
    this.spinning = false
    this.auto = []
    if (this.traffic) {
      this.traffic.road.length = 0
      this.traffic.rotations.length = 0
      this.traffic.choices = []
    }
  }
  play(level: Level, layout: BoardLayout, notify: Notify, order: number[] = [], showMoves = false) {
    this.stopRound()
    this.showMoves = showMoves
    this.notify = notify
    this.traffic = new Traffic(initial(level))
    this.auto = order.slice()
    this.replay = order.length > 0
    this.add.image(0, 0, 'board').setOrigin(0, 0).setScale(0.5)
    for (let i = 0; i < this.s.board.length; i++) {
      const c = this.s.board[i]
      if (!colors.includes(c) || i === this.s.wheel?.gate) continue
      this.cars.set(i, this.add.image(0, 0, c))
    }
    const wheel = this.s.wheel
    if (wheel) {
      this.disc = this.add.image(0, 0, 'rotary-seats')
      this.ring = wheel.slots.map((c) => (c === '.' ? undefined : this.add.image(0, 0, c)))
    }
    this.relayout(layout)
    this.onIdle()
  }
  relayout(layout: BoardLayout) {
    // A trip keeps its original path until the landing animation has finished.
    if (this.traffic.road.length || this.traffic.rotations.length) return false
    this.layout = layout
    for (const [i, car] of this.cars) {
      const { x, y } = this.pos(i)
      this.tweens.killTweensOf(car)
      car.setPosition(x, y).setDisplaySize(this.cell, this.cell)
    }
    if (this.disc && this.s.wheel) {
      const center = this.pos(this.s.wheel.gate - this.s.width)
      this.disc.setPosition(center.x, center.y).setScale(this.cell / 200)
      for (const car of this.ring) car?.setDisplaySize(this.cell * 0.86, this.cell * 0.86)
      this.placeRing(0)
    }
    this.tray.forEach((car, i) => {
      const { x, y } = this.slot(i)
      this.tweens.killTweensOf(car)
      car.setPosition(x, y).setDisplaySize(this.cell * 0.92, this.cell * 0.92)
    })
    this.draw(this.analysis)
    if (this.selected !== undefined) this.moveSelection()
    return true
  }
  private ringPoint(index: number) {
    const center = this.pos(this.s.wheel!.gate - this.s.width)
    const angle = (index * Math.PI) / 3 - (this.layout.turned ? Math.PI / 2 : 0)
    return {
      x: center.x + this.cell * Math.sin(angle),
      y: center.y - this.cell * Math.cos(angle),
    }
  }
  private placeRing(offset: number) {
    this.disc!.setAngle(offset * 60 - (this.layout.turned ? 90 : 0))
    this.ring.forEach((sprite, i) => {
      if (!sprite) return
      const { x, y } = this.ringPoint(i + offset)
      sprite.setPosition(x, y)
    })
  }
  private spin(steps: number, done: () => void) {
    if (!steps) return done()
    const duration = speed(285 + steps * 75)
    if (!reduced.matches) fx.motor(duration * 0.0008)
    let passed = 0
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration,
      onUpdate: (tween) => {
        const offset = spinPose(tween.getValue() ?? 0, steps)
        this.placeRing(offset)
        const crossed = Math.floor(offset + 0.5)
        if (crossed > passed && !reduced.matches) fx.tooth()
        passed = crossed
      },
      onComplete: () => {
        this.ring = this.ring.slice(-steps).concat(this.ring.slice(0, -steps))
        this.placeRing(0)
        fx.latch()
        done()
      },
    })
  }
  private flash(x: number, y: number, radius: number, color: number) {
    const glow = this.add.circle(x, y, radius, color, 0.2).setStrokeStyle(3, color).setDepth(4)
    this.tweens.add({
      targets: glow,
      scale: 1.26,
      alpha: 0,
      duration: 225,
      ease: 'Quad.out',
      onComplete: () => glow.destroy(),
    })
  }
  private onIdle() {
    if (this.traffic.road.length || this.traffic.rotations.length) return
    if (this.ring[3]) this.cars.set(this.s.wheel!.gate, this.ring[3])
    const phase = status(this.s, this.choices)
    if (phase === 'playing' && this.showMoves) {
      const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      this.diagnostic = worker
      worker.onmessage = ({ data }: { data: Analysis }) => {
        worker.terminate()
        if (this.diagnostic === worker) this.draw(data)
      }
      worker.postMessage(this.s)
    }
    this.notify(this.s, phase)
    if (document.activeElement === this.cursor.parentElement) this.moveSelection()
    if (phase === 'win') fx.win()
    else if (phase === 'blocked' || phase === 'full') fx.lose()
    if (phase === 'playing' && this.auto.length)
      this.time.delayedCall(330, () => this.choose(this.auto.shift()!))
  }
  private drawSeats(diagnostic?: string) {
    seats(this.discTexture.context, diagnostic)
    this.discTexture.refresh()
  }
  private draw(analysis?: Analysis) {
    this.analysis = analysis
    const p = this.pad.context
    p.setTransform(2, 0, 0, 2, 0, 0)
    p.clearRect(0, 0, gameWidth, maxGameHeight)
    const c = this.cell
    const { left, top, gridWidth, gridHeight, turned } = this.layout
    const lotBottom = top + gridHeight
    const bottomExits: number[] = []
    for (let i = 0; i < this.s.board.length; i++) {
      if (this.s.board[i] !== 'X') continue
      const pos = this.pos(i)
      if (pos.y >= lotBottom - c * 0.75) bottomExits.push(pos.x)
    }
    streetFrame(p, this.layout, bottomExits)
    lot(p, left, top, gridWidth, gridHeight)
    rack(p, this.layout, this.s.tray.length === this.s.capacity - 1)
    streetRoad(p, this.layout, bottomExits)
    const wheel = this.s.wheel
    for (let i = 0; i < this.s.board.length; i++) {
      if (
        wheel &&
        Math.abs((i % this.s.width) - (wheel.gate % this.s.width)) <= 1 &&
        Math.abs(Math.floor(i / this.s.width) - Math.floor(wheel.gate / this.s.width) + 1) <= 1
      )
        continue
      const tile = this.s.board[i],
        pos = this.pos(i)
      p.save()
      p.translate(pos.x, pos.y)
      p.scale(c / 100, c / 100)
      if (tile === '#') wall(p, -42, -44, 84, 86)
      else if (tile === 'X') finish(p)
      else if (tile !== '.') bay(p)
      p.restore()
    }
    if (wheel) {
      const center = this.pos(wheel.gate - this.s.width)
      p.save()
      p.translate(center.x, center.y)
      p.scale(c / 100, c / 100)
      if (turned) p.rotate(-Math.PI / 2)
      turntable(p)
      p.restore()
      this.drawSeats()
    }
    if (this.showMoves && analysis)
      for (const { at } of this.choices) {
        const { x, y } = this.pos(at)
        const color = analysis.dead.includes(at)
          ? '#ff4058'
          : analysis.safe.includes(at)
            ? '#45ff98'
            : '#ffc545'
        if (at === wheel?.gate) {
          this.drawSeats(color)
          continue
        }
        box(p, x - c * 0.49, y - c * 0.49, c * 0.98, c * 0.98, c * 0.16, color)
        box(p, x - c * 0.42, y - c * 0.42, c * 0.84, c * 0.84, c * 0.12, '#334963')
      }
    this.pad.refresh()
  }
  private choose(i: number) {
    const car = this.cars.get(i)
    if (!car) return
    this.tweens.killTweensOf(car)
    car.setX(this.pos(i).x)
    const rider: Rider = { car, scale: car.scale, path: [], angle: 0 }
    const trip = this.traffic.depart(i, rider)
    if (!trip) {
      fx.blocked()
      if (!reduced.matches) this.flash(car.x, car.y, this.cell * 0.43, 0xff5966)
      this.tweens.add({
        targets: car,
        x: car.x + (reduced.matches ? 0 : 4),
        yoyo: true,
        repeat: 2,
        duration: speed(42),
      })
      return
    }

    this.diagnostic?.terminate()
    this.diagnostic = undefined
    this.cars.delete(i)
    const wheel = this.s.wheel
    if (wheel) {
      if (i === wheel.gate) this.ring[3] = undefined
      if (this.traffic.rotations.length) {
        const oldGate = this.cars.get(wheel.gate)
        if (oldGate) this.tweens.killTweensOf(oldGate)
        this.cars.delete(wheel.gate)
      }
    }
    car.setDepth(3)
    if (this.selected !== undefined) this.moveSelection()
    rider.path = trip.move.path.map((cell) => this.pos(cell))
    fx.drive(Math.min(0.6, 0.1 + rider.path.length * 0.09))
    this.draw()
    this.notify(this.s, 'playing')
    if (this.s.tray.length === this.s.capacity - 1) fx.warning()
  }

  update(_time: number, delta: number) {
    const traffic = this.traffic
    if (!traffic?.road.length && !traffic?.rotations.length) return
    const msPerCell = Math.max(55, Math.min(132, this.cell * 1.15))
    traffic.advance(reduced.matches ? Infinity : Math.min(50, delta) / msPerCell)
    let leavingGate = false
    const steer = reduced.matches ? 1 : Math.min(1, delta * 0.026)
    for (const { vehicle, move, distance, phase } of traffic.road) {
      if (phase !== 'driving') continue
      const { car, path, scale } = vehicle
      const pose = pathPose(path, distance)
      const lift = reduced.matches ? 0 : Math.sin(Math.PI * Math.min(1, distance))
      car.setPosition(pose.x, pose.y).setScale(scale * (1 + lift * 0.085))
      if (distance < 0.38 && !reduced.matches) {
        const u = distance / 0.38
        vehicle.angle = lerpAngle(0, pose.angle, u * u * (3 - 2 * u))
      } else {
        vehicle.angle = lerpAngle(vehicle.angle, pose.angle, steer)
      }
      car.setRotation(vehicle.angle)
      if (move.at === this.s.wheel?.gate && distance < 0.85) leavingGate = true
    }

    // Only the rotating gate waits for the wheel. Road traffic never pauses.
    if (!this.spinning && !leavingGate && traffic.rotations.length) {
      this.spinning = true
      this.spin(traffic.rotations[0], () => {
        this.spinning = false
        traffic.rotations.shift()
        if (traffic.rotations.length) return
        if (this.ring[3]) this.cars.set(this.s.wheel!.gate, this.ring[3])
        this.draw()
        this.onIdle()
      })
    }
    const ready = traffic.beginParking()
    if (ready) this.park(ready)
  }

  private park(turn: Trip<Rider>) {
    const { car, path, scale: initialScale } = turn.vehicle
    const exit = path[path.length - 1]
    const target = this.slot(turn.slot)
    const endScale = (this.cell * 0.92) / car.width
    this.tray.splice(turn.slot, 0, car)
    this.tray.forEach((sprite, j) => {
      if (sprite !== car)
        this.tweens.add({ targets: sprite, ...this.slot(j), duration: speed(165), ease: 'Cubic.out' })
    })
    const complete = () => {
      this.traffic.road.shift()
      this.onIdle()
    }
    const finishMatch = () => {
      if (!turn.match) {
        complete()
        return
      }
      const group = this.tray.splice(turn.slot - 2, 3)
      if (!reduced.matches) {
        const color = palette[turn.color][1]
        this.time.delayedCall(95, () => {
          this.burst(group[1].x, this.trayY, color)
          for (const item of group) this.flash(item.x, item.y, this.cell * 0.38, 0xfff6b5)
        })
      }
      fx.match()
      const scale = group[0].scale
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: speed(240),
        onUpdate: (tween) => {
          const t = tween.getValue() ?? 0
          const k =
            t < 0.4
              ? 1 + 0.15 * Math.sin(((t / 0.4) * Math.PI) / 2)
              : 1.15 * (1 - Math.pow((t - 0.4) / 0.6, 2))
          group.forEach((item) => item.setScale(scale * k))
        },
        onComplete: () => {
          group.forEach((item) => item.destroy())
          this.tray.forEach((sprite, j) =>
            this.tweens.add({ targets: sprite, ...this.slot(j), duration: speed(120), ease: 'Cubic.out' }),
          )
          this.time.delayedCall(speed(130), complete)
        },
      })
    }

    const startAngle = Phaser.Math.Angle.Wrap(car.rotation)
    const curve = parkingCurve(exit, target, this.layout.streetY)
    const msPerCell = Math.max(55, Math.min(132, this.cell * 1.15))
    const pxPerMs = this.cell / msPerCell
    const duration = speed(Math.max(200, Math.min(440, (curve.length / pxPerMs) * 1.05)))
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 0
        const u = 1 - Math.pow(1 - t, 1.35)
        if (u >= 0.28) turn.phase = 'clear'
        const pose = sampleCurve(curve, u)
        const blend = t < 0.16 ? t / 0.16 : 1
        const heading = lerpAngle(startAngle, pose.angle, blend * blend * (3 - 2 * blend))
        const scaleEase = t * t * (3 - 2 * t)
        car
          .setPosition(pose.x, pose.y)
          .setRotation(heading)
          .setScale(initialScale + (endScale - initialScale) * scaleEase)
      },
      onComplete: () => {
        fx.land()
        car.setPosition(target.x, target.y).setAngle(0).setScale(endScale)
        this.tweens.add({
          targets: car,
          scaleX: endScale * 1.065,
          scaleY: endScale * 0.91,
          yoyo: true,
          duration: speed(45),
          ease: 'Sine.out',
          onComplete: finishMatch,
        })
      },
    })
  }
  private burst(x: number, y: number, color: string) {
    for (let i = 0; i < 18; i++) {
      const a = (i * Math.PI) / 9,
        r = i % 2 ? 90 : 63
      const piece = this.add
        .star(x, y, 4, 3, 8, Phaser.Display.Color.HexStringToColor([color, '#fff799', '#fff'][i % 3]).color)
        .setDepth(5)
      this.tweens.add({
        targets: piece,
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r,
        alpha: 0,
        angle: 130,
        duration: 475,
        ease: 'Quad.out',
        onComplete: () => piece.destroy(),
      })
    }
  }
}

export function launch(ready: (scene: Parking) => void) {
  const scene = new Parking(() => ready(scene))
  new Phaser.Game({
    type: Phaser.CANVAS,
    parent: 'game',
    width: gameWidth * 2,
    height: maxGameHeight * 2,
    transparent: true,
    scene,
    backgroundColor: 'rgba(0,0,0,0)',
    audio: { noAudio: true },
    banner: false,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  })
}
