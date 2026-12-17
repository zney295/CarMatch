import { arrows, box, grad } from './art'
import { gameWidth, type BoardLayout } from './layout'
import { CAPACITY } from './rules'

type Pen = CanvasRenderingContext2D

// The curb, street sidewalk and tray share the same sunlit stone lip and warm shadow (beach theme).
function frame(p: Pen, x: number, y: number, w: number, h: number, r: number, alert = false) {
  p.save()
  p.shadowColor = '#67321270'
  p.shadowOffsetX = 7
  p.shadowOffsetY = 11
  p.shadowBlur = 15
  box(p, x, y + 7, w, h, r, '#9b6951')
  p.restore()
  box(p, x, y + 5, w, h, r, grad(p, x, y, w, 0, '#c7936a', '#e5b581', '#c68c65'))
  box(p, x, y, w, h, r, alert ? '#ff6243' : grad(p, x, y, 0, h, '#fffef1', '#ffefd1', '#ffe4bd'))
  box(
    p,
    x + 3,
    y + 3,
    w - 6,
    h - 6,
    Math.max(2, r - 3),
    alert ? '#ff8a4d' : grad(p, x, y, w, h, '#fff1d7', '#efd4ad', '#ffedd2'),
  )
}

export function lot(p: Pen, x: number, y: number, w: number, h: number) {
  frame(p, x - 13, y - 13, w + 26, h + 26, 25)
  box(p, x - 6, y - 6, w + 12, h + 12, 18, '#fffae5')
  box(p, x - 6, y - 7, w + 12, h + 11, 18, '#283745')
  box(p, x - 5, y - 4, w + 10, h + 8, 16, grad(p, x, y, w * 0.4, h, '#414f5e', '#596977', '#657583'))
  // Inset shade just inside the lip.
  box(p, x - 5, y - 4, w + 10, 15, 10, grad(p, 0, y - 4, 0, 15, '#17253974', '#18263600'))
}

export function bay(p: Pen) {
  for (const x of [-47, 44]) box(p, x, -33, 3, 66, 1.5, '#fff6db73')
}

export function finish(p: Pen) {
  box(p, -43, -43, 86, 88, 13, '#283e48')
  box(p, -42, -42, 84, 85, 12, grad(p, 0, -42, 0, 80, '#89ffdc', '#09b995'))
  box(p, -39, -39, 78, 80, 10, grad(p, 0, -40, 0, 74, '#2bd8b2', '#009c8c'))
  arrows(p, 0, -9, 1.45)
  for (let x = -4; x < 4; x++)
    for (let y = 0; y < 2; y++) box(p, x * 10, 24 + y * 9, 10, 9, 0, (x + y) % 2 ? '#fffdf2' : '#203546')
}

function disc(p: Pen, r: number, ...paints: string[]) {
  box(p, -r, -r, r * 2, r * 2, r, paints.length === 1 ? paints[0] : grad(p, 0, -r, 0, 2 * r, ...paints))
}

export function turntable(p: Pen) {
  disc(p, 149, '#253643')
  disc(p, 146, '#fff6df', '#9d9387', '#d1c6ad')
  disc(p, 140, '#1e3042')
  disc(p, 136, '#8294a2', '#506477')
  for (let i = 0; i < 6; i++) {
    p.rotate(Math.PI / 3)
    box(p, -4, -132, 8, 264, 4, '#2b405355')
  }
  disc(p, 48, '#2b4151')
  disc(p, 44, '#fff1cf', '#c39e76')
  disc(p, 39, '#253b4b', '#476070')
  p.strokeStyle = '#ffdf77'
  p.lineWidth = 7
  p.lineCap = 'round'
  p.beginPath()
  p.arc(0, 0, 21, Math.PI * 0.29, Math.PI * 1.85)
  p.stroke()
  p.fillStyle = '#ffdf77'
  p.fill(new Path2D('M7 -10 L32 -16 L25 6Z'))
  // Fixed opening in the rim. It never changes with the move list.
  box(p, -31, 133, 62, 18, 4, '#586a79')
  for (const x of [-38, 27]) {
    box(p, x, 130, 11, 24, 4, '#233847')
    box(p, x + 2, 130, 7, 21, 3, '#fff0ce')
    box(p, x + 2, 136, 7, 7, 1, '#eb6846')
  }
}

export function seats(p: Pen, diagnostic?: string) {
  p.setTransform(2, 0, 0, 2, 300, 300)
  p.clearRect(-150, -150, 300, 300)
  for (let i = 0; i < 6; i++) {
    p.save()
    p.translate(100 * Math.sin((i * Math.PI) / 3), -100 * Math.cos((i * Math.PI) / 3))
    if (i === 3 && diagnostic) disc(p, 44, diagnostic)
    else disc(p, 44, '#3d5261', '#9dafb8')
    disc(p, 41, '#1a2a36', '#526674')
    disc(p, 36, '#354959')
    p.restore()
  }
}

// Straight horizontal street curb + perpendicular T-junction exit driveway (sunlit stone beach theme).
export function streetFrame(p: Pen, layout: BoardLayout, bottomExits: number[]) {
  const { streetY, streetHeight, top, gridHeight, cell, trayWidth } = layout
  const roadTop = streetY - streetHeight / 2
  const span = Math.max(trayWidth + 24, layout.gridWidth + 24)
  const roadLeft = Math.max(14, (gameWidth - span) / 2)
  const roadWidth = Math.min(gameWidth - 28, span)
  const lotBottom = top + gridHeight

  frame(p, roadLeft - 6, roadTop - 7, roadWidth + 12, streetHeight + 14, 15)

  const gateW = Math.max(36, Math.min(72, cell * 0.84))
  for (const ex of bottomExits) {
    const gx = Math.max(24, Math.min(gameWidth - 24 - gateW, ex - gateW / 2))
    const gy = lotBottom - 2
    const gh = roadTop - gy + 6
    if (gh > 0) frame(p, gx - 8, gy, gateW + 16, gh, 8)
  }
}

// 7 curbside waiting bays synchronized 1:1 with the lot cell size.
export function rack(p: Pen, layout: BoardLayout, alert: boolean) {
  const { trayTop: y, trayWidth: w, trayHeight: h, trayStep: step } = layout
  const left = (gameWidth - w) / 2
  frame(p, left - 12, y - 10, w + 24, h + 20, 22, alert)
  box(p, left - 4, y - 3, w + 8, h + 7, 15, '#fffae5')
  box(p, left - 4, y - 4, w + 8, h + 6, 15, grad(p, 0, y - 4, 0, h + 6, '#1d3341', '#566879'))
  for (let i = 0; i < CAPACITY; i++) {
    const x = left + i * step + 2
    box(p, x, y + 2, step - 4, h - 4, 11, '#8394a0')
    box(p, x, y + 1, step - 4, h - 4, 11, '#152838')
    box(p, x + 1, y + 4, step - 6, h - 8, 10, grad(p, 0, y + 4, 0, h - 8, '#253b4d', '#3f5568'))
    box(p, x + step * 0.3, y + h - 10, step * 0.4 - 4, 3, 1.5, '#afc8d144')
  }
}

// Continuous asphalt joining the straight horizontal street, perpendicular exit gates, and open bay entry.
export function streetRoad(p: Pen, layout: BoardLayout, bottomExits: number[]) {
  const { streetY, streetHeight, top, gridHeight, trayTop, trayWidth, cell } = layout
  const roadTop = streetY - streetHeight / 2
  const span = Math.max(trayWidth + 24, layout.gridWidth + 24)
  const roadLeft = Math.max(14, (gameWidth - span) / 2)
  const roadWidth = Math.min(gameWidth - 28, span)
  const lotBottom = top + gridHeight
  const trayLeft = (gameWidth - trayWidth) / 2

  // 1. Main straight horizontal street
  box(p, roadLeft, roadTop, roadWidth, streetHeight, 10, grad(p, 0, roadTop, 0, streetHeight, '#4e5f6e', '#3d4d5c'))
  box(p, roadLeft, roadTop, roadWidth, 7, 5, grad(p, 0, roadTop, 0, 7, '#17253955', '#17253900'))

  // 2. Open perpendicular exit driveways from each bottom exit gate onto the horizontal street
  const gateW = Math.max(36, Math.min(72, cell * 0.84))
  for (const ex of bottomExits) {
    const gx = Math.max(24, Math.min(gameWidth - 24 - gateW, ex - gateW / 2))
    const gy = lotBottom - 5
    const gh = roadTop + 8 - gy
    if (gh > 0) {
      p.fillStyle = grad(p, 0, gy, 0, gh, '#586876', '#4e5f6e')
      p.fillRect(gx, gy, gateW, gh)
      p.fillStyle = '#fff6db45'
      p.fillRect(gx + 2, gy + 3, 2, gh - 5)
      p.fillRect(gx + gateW - 4, gy + 3, 2, gh - 5)
    }
    // Small striped gate bollards (matching the rotary gate posts)
    for (const bx of [gx - 6, gx + gateW + 6]) {
      box(p, bx - 4, lotBottom - 2, 8, 13, 3, '#233847')
      box(p, bx - 2.5, lotBottom - 1, 5, 10, 2, '#fff0ce')
      box(p, bx - 2.5, lotBottom + 2.5, 5, 3.5, 1, '#eb6846')
    }
  }

  // 3. Open asphalt strip connecting the street straight into the 7 curbside bays
  const openY = roadTop + streetHeight - 4
  const openH = trayTop + 2 - openY
  if (openH > 0) {
    p.fillStyle = grad(p, 0, openY, 0, openH, '#3d4d5c', '#2b4050')
    p.fillRect(trayLeft + 4, openY, trayWidth - 8, openH)
  }

  // 4. Crisp warm-cream dashed centerline along the horizontal street
  p.save()
  p.strokeStyle = '#fff6db85'
  p.lineWidth = 2.4
  p.lineCap = 'round'
  p.setLineDash([12, 11])
  p.beginPath()
  p.moveTo(roadLeft + 14, streetY)
  p.lineTo(roadLeft + roadWidth - 14, streetY)
  p.stroke()
  p.setLineDash([])
  p.restore()
}
