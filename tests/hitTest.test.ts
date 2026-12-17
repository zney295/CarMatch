import { test } from 'node:test'
import assert from 'node:assert/strict'
import { carAt } from '../src/hitTest.ts'
import { boardLayout, cellCenter, focusCar, gameWidth, gridPoint, maxGameHeight, trayCenter } from '../src/layout.ts'
import { CAPACITY } from '../src/rules.ts'

test('keyboard focus follows the screen axes on a rotated grid and stays near a departed car', () => {
  const grid = boardLayout(12, 10, 1.7)
  const cars = [1, 12, 13, 14, 25]
  assert.equal(focusCar(grid, cars, 13, 1, 0), 25)
  assert.equal(focusCar(grid, cars, 13, 0, 1), 12)
  assert.equal(focusCar(grid, cars, 13, 0, -1), 14)
  assert.equal(focusCar(grid, cars, 1, -1, 0), undefined)
  assert.equal(focusCar(grid, [0, 14, 36], 13, 0, 0), 14)
  assert.equal(focusCar(grid, [], 13, 0, 0), undefined)
})

test('the board and tray fit without overlap for every supported grid shape', () => {
  for (let cols = 1; cols <= 16; cols++) {
    for (let rows = 1; rows <= 16; rows++) {
      for (const ratio of [0, 1.28, 1.4, 1.8]) {
        const layout = boardLayout(cols, rows, ratio)
        const { left, top, height, gridHeight, trayTop, trayHeight, trayStep, streetY, streetHeight, cell } = layout
        assert.ok(left >= 21 - 1e-6 && top >= 20 - 1e-6)
        assert.ok(height <= maxGameHeight)
        // Lot cells and tray slots stay strictly 1:1 in size
        assert.equal(trayStep, cell)
        assert.equal(trayHeight, cell)
        // Straight street fits cleanly between lot bottom and tray top
        assert.ok(streetY - streetHeight / 2 >= top + gridHeight + 4 - 1e-6)
        assert.ok(trayTop >= streetY + streetHeight / 2 + 4 - 1e-6)
        assert.ok(trayTop + trayHeight + 12 < height)
        const first = trayCenter(layout, 0)
        const last = trayCenter(layout, CAPACITY - 1)
        assert.ok(Math.abs(last.x - first.x - (CAPACITY - 1) * trayStep) < 1e-6)
        assert.ok(Math.abs(first.y - trayTop - trayHeight / 2) < 1e-6)
        assert.ok(first.x - trayStep / 2 >= 21 - 1e-6)
        assert.ok(last.x + trayStep / 2 <= gameWidth - 21 + 1e-6)
      }
    }
  }
})

test('a tall phone fits the wide level upright with a larger grid and the same exit index', () => {
  const desktop = boardLayout(12, 10)
  const portrait = boardLayout(12, 10, 615 / 390)
  assert.equal(desktop.turned, false)
  assert.equal(boardLayout(12, 10, 1.1).turned, false)
  assert.equal(boardLayout(7, 7, 1.7).turned, false)
  assert.equal(portrait.turned, true)
  assert.ok(portrait.cell * (390 / gameWidth) >= 36)
  assert.ok(portrait.height * (390 / gameWidth) <= 615)
  const exit = cellCenter(portrait, 9 * 12)
  assert.ok(exit.x > gameWidth / 2 && exit.y > portrait.height / 2)
  const gate = cellCenter(portrait, 2 * 12 + 9)
  const center = cellCenter(portrait, 12 + 9)
  assert.ok(Math.abs(gate.x - center.x - portrait.cell) < 1e-6)
  assert.equal(gate.y, center.y)
})

test('a touch just beyond a small car can land on empty road or curb', () => {
  const board = 'R..' + '.B.' + '...'
  assert.equal(carAt(board, 3, -0.12, 0.5, 27), 0)
  assert.equal(carAt(board, 3, 2.12, 1.5, 27), 4)
  assert.equal(carAt(board, 3, 1.5, 0.89, 27), 4)
  assert.equal(carAt(board, 3, 1.5, 2.11, 27), 4)
  assert.equal(carAt(board, 3, 1.5, 2.22, 27), -1)
  assert.equal(carAt(board, 3, 1.5, 2.11, 45), -1)
  assert.equal(carAt(board, 3, 1.5, 2.11), -1)
})

test('hit tolerance respects walls, exits, adjacent cars, and row boundaries', () => {
  const board = 'RB#' + 'X.R' + '..Y'
  assert.equal(carAt(board, 3, 0.99, 0.5, 20), 0)
  assert.equal(carAt(board, 3, 1.01, 0.5, 20), 1)
  assert.equal(carAt(board, 3, 2.02, 0.5, 20), -1)
  assert.equal(carAt(board, 3, 0.5, 1.02, 20), -1)
  assert.equal(carAt(board, 3, -0.1, 2.5, 20), -1)
  assert.equal(carAt(board, 3, 1.98, 1.02, 20), -1)
  assert.equal(carAt(board, 3, 3.05, 2.5, 20), 8)
})

test('all cells on a large board map to the same indices at phone and desktop scales', () => {
  for (const [cols, rows] of [
    [12, 10],
    [16, 16],
  ]) {
    const board = 'R'.repeat(cols * rows)
    for (const ratio of [0, 1.31, 1.6]) {
      const layout = boardLayout(cols, rows, ratio)
      for (const canvasWidth of [240, 320, 390, 490, 616, 738, 960]) {
        const scale = canvasWidth / gameWidth
        for (let i = 0; i < board.length; i++) {
          const pos = cellCenter(layout, i)
          const px = Math.round(pos.x * scale)
          const py = Math.round(pos.y * scale)
          const { x, y } = gridPoint(layout, px / scale, py / scale)
          assert.equal(carAt(board, cols, x, y, layout.cell * scale), i)
        }
      }
    }
  }
})
