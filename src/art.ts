type Pen = CanvasRenderingContext2D
export const palette: Record<string, string[]> = {
  R: ['#ff9189', '#ff474c', '#c21d42', '#781639'],
  G: ['#c4fb6f', '#60dc46', '#1aaf5c', '#0e6544'],
  B: ['#73e2ff', '#259dff', '#1857de', '#233b86'],
  Y: ['#fff699', '#ffda28', '#ff970a', '#ad4e1f'],
  P: ['#efbcff', '#b874fe', '#8441dc', '#532981'],
  O: ['#ffca69', '#ff8e31', '#ee4f17', '#a73527'],
}
export function surface(w: number, h: number, scale = 1) {
  const canvas = document.createElement('canvas')
  canvas.width = w * scale
  canvas.height = h * scale
  const pen = canvas.getContext('2d')!
  pen.scale(scale, scale)
  return pen
}
export function box(
  p: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string | CanvasGradient,
) {
  p.fillStyle = color
  p.beginPath()
  p.roundRect(x, y, w, h, r)
  p.fill()
}
function oval(p: Pen, x: number, y: number, w: number, h: number, fill: string) {
  p.fillStyle = fill
  p.beginPath()
  p.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
  p.fill()
}
function poly(p: Pen, color: string | CanvasGradient, ...xy: number[]) {
  p.fillStyle = color
  p.beginPath()
  for (let i = 0; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1])
  p.closePath()
  p.fill()
}
export function grad(p: Pen, x: number, y: number, w: number, h: number, ...colors: string[]) {
  const g = p.createLinearGradient(x, y, x + w, y + h)
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
  return g
}
export function arrows(p: Pen, x: number, y: number, s: number, color = '#fff') {
  p.save()
  p.translate(x, y)
  p.scale(s, s)
  for (const d of [-7, 5]) poly(p, color, -15, d - 6, 0, d + 1, 15, d - 6, 15, d + 1, 0, d + 9, -15, d + 1)
  p.restore()
}

// Render a small lacquered coupe once per paint colour. The nose points down.
export function carArt(color: string) {
  const p = surface(100, 100, 3)
  const [light, base, shade, edge] = palette[color]
  const shape = (d: string, paint: string | CanvasGradient) => {
    p.fillStyle = paint
    p.fill(new Path2D(d))
  }
  const shell = 'M19 27 Q19 4 38 3 Q50 1 62 3 Q81 4 81 27 L82 68 Q84 90 66 93 Q50 96 34 93 Q16 90 18 68 Z'
  p.shadowColor = '#0714259c'
  p.shadowBlur = 13
  p.shadowOffsetY = 10
  box(p, 19, 8, 64, 87, 20, '#132331')
  p.shadowColor = 'transparent'
  for (const x of [15, 74]) {
    for (const y of [15, 61]) box(p, x, y, 11, 21, 4, grad(p, x, y, 0, 20, '#344050', '#101a25'))
  }
  shape(shell, grad(p, 17, 0, 66, 0, edge, shade, base, base, base, shade, edge))
  p.save()
  p.translate(1.5, 0)
  p.scale(0.97, 0.95)
  shape(shell, grad(p, 15, 5, 65, 32, light, base, base, shade))
  p.restore()
  shape('M22 26 Q20 4 41 4 L59 4 Q74 5 77 16 Q71 8 59 8 L39 8 Q26 8 22 26', '#fff9e99c')
  shape(
    'M23 32 Q22 13 37 12 Q50 10 63 12 Q77 13 77 32 L78 61 Q79 72 68 73 Q50 76 32 73 Q21 72 22 61Z',
    '#142940',
  )
  shape('M27 29 Q26 13 40 14 L60 14 Q73 14 73 29 Z', grad(p, 0, 13, 0, 16, '#6797ac', '#1a354d'))
  shape(
    'M25 60 L31 44 H69 L75 60 Q79 70 65 71 Q50 73 35 71 Q21 70 25 60',
    grad(p, 42, 50, 45, 20, '#152f49', '#336787', '#82c0d4'),
  )
  shape('M27 67 L43 49 H51 L32 70 Q28 70 27 67 M37 70 L55 50 H58 L40 71Z', '#dbffff36')
  shape('M28 57 L32 27 Q32 22 40 22 H60 Q68 22 68 27 L72 57 Q50 52 28 57', shade)
  box(p, 30, 20, 40, 35, 10, grad(p, 29, 31, 42, 8, light, base, base, shade))
  box(p, 32, 21, 36, 31, 8, grad(p, 33, 21, 12, 32, light, base, base))
  shape('M32 35 Q30 21 42 21 H57 Q64 21 65 26 Q60 23 52 24 L40 25 Q34 25 32 35', '#fff9de9e')
  shape('M23 74 Q48 79 77 74 Q79 88 62 88 H38 Q22 87 23 74', grad(p, 42, 74, 1, 15, base, base, shade))
  for (const sign of [-1, 1]) {
    p.save()
    p.translate(50, 0)
    p.scale(sign, 1)
    shape('M25 32 L20 33 L22 53 L26 59 Z', grad(p, 20, 30, 4, 25, '#5085a4', '#13273d', '#446d89'))
    shape('M29 23 Q33 52 29 72 L27 59 L27 36Z', '#ffffff59')
    box(p, 12, 6, 12, 5, 2.5, edge)
    box(p, 13, 6, 10, 3, 1.5, '#ff674f')
    box(p, 28, 55, 11, 9, 4, edge)
    box(p, 28, 54, 11, 7, 3, grad(p, 0, 54, 0, 7, light, base, shade))
    p.rotate(0.26)
    oval(p, 40, 74, 6.6, 5, shade)
    oval(p, 40, 73, 5.7, 4.3, '#ffda85')
    oval(p, 40, 72, 5, 3.6, '#ffffef')
    p.restore()
  }
  box(p, 38, 85, 24, 6, 3, edge)
  box(p, 40, 85, 20, 4, 2, '#1b2836')
  box(p, 42, 90, 16, 1.6, 1, '#fff6dd85')
  return p.canvas
}

export function wall(p: Pen, x: number, y: number, w: number, h: number) {
  p.save()
  p.translate(x, y)
  p.scale(w / 84, h / 86)
  box(p, 2, 6, 84, 83, 12, '#1e293a61')
  box(p, 0, 3, 84, 82, 12, '#605e5c')
  box(p, 0, 0, 84, 82, 12, grad(p, 0, 0, 0, 82, '#fff6dc', '#cfc6b7', '#91877f'))
  box(p, 1, 1, 82, 73, 11, grad(p, 7, 1, 49, 66, '#fff6e2', '#e2d9c9'))
  box(p, 5, 5, 74, 64, 8, grad(p, 8, 6, 7, 64, '#c4b9a8', '#ddd4c5'))
  for (const a of [13, 71])
    for (const b of [13, 61]) {
      oval(p, a, b + 1, 3, 3, '#f9f1df')
      oval(p, a, b, 3, 3, '#928e88')
    }
  box(p, 4, 26, 76, 24, 4, '#fff7e6')
  box(p, 4, 25, 76, 23, 4, '#827b72')
  box(p, 5, 26, 74, 20, 3, '#fff2d1')
  p.clip()
  for (let i = -12; i < 80; i += 24) poly(p, '#df6544', i, 46, i + 13, 26, i + 25, 26, i + 12, 46)
  p.restore()
}
