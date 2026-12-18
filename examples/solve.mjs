import { readFileSync } from 'node:fs'
import { initial, label, moves, status, take } from '../src/rules.ts'
import { readBook as readLevels } from '../src/catalog.ts'
import { verify } from '../src/generator.ts'
import { solve } from '../src/solver.ts'

const [id, ...prefix] = process.argv.slice(2)
const all = id === '--all' || id === '--release'
const file = all
  ? (prefix[0] ?? new URL('../public/data/levels.json', import.meta.url))
  : new URL('levels.json', import.meta.url)
let raw = JSON.parse(readFileSync(file, 'utf8'))
let levels = readLevels(raw)
if (id === '--release' && !levels.length) {
  console.log('Chưa có màn chính thức, kiểm tra màn mẫu.')
  raw = JSON.parse(readFileSync(new URL('levels.json', import.meta.url), 'utf8'))
  levels = readLevels(raw)
}
const chosen = all ? levels : levels.filter((l) => l.id === (id ?? levels[0]?.id))
if (!chosen.length) throw Error(all ? 'Chưa có màn chính thức trong tệp.' : 'Không tìm thấy mã màn.')

for (const level of chosen) {
  const rawEntry = Array.isArray(raw) ? raw.find((r) => r && r.id === level.id) : undefined
  if (rawEntry?.library !== undefined && !level.library)
    throw Error('Bộ biến thể không hợp lệ hoặc đã cũ: ' + level.id)
  if (level.library && verify(level) !== 'solved')
    throw Error('Không xác nhận được bộ biến thể của ' + level.id)
  let s = initial(level)
  const name = (i) => label(i, s.width)
  const choose = (i) => {
    const move = moves(s).find((m) => m.at === i)
    if (!move) throw Error('Nước đi không hợp lệ.')
    s = take(s, move).next
    return move
  }
  if (!all)
    for (const cell of prefix) {
      const m = moves(s).find((m) => name(m.at) === cell.toUpperCase())
      if (!m) throw Error('Không thể lấy xe ở ' + cell)
      choose(m.at)
    }
  console.log(level.id, '· Khay', s.tray || 'trống')
  const a = solve(s)
  if (a.outcome === 'unknown') {
    console.log('CHƯA KẾT LUẬN')
    process.exitCode = 2
    continue
  }
  if (a.outcome === 'dead') {
    console.log(
      status(s) === 'full' ? 'THUA vì đầy khay.' : 'VÔ NGHIỆM. Có thể lấy ' + a.dead.map(name).join(' '),
    )
    if (all) process.exitCode = 1
    continue
  }
  console.log(
    a.order.length +
      ' lượt · Khay tối thiểu ' +
      (a.minCapacity ?? 'chưa rõ') +
      ' · ' +
      a.order.map(name).join(' '),
  )
  for (const i of a.order) {
    const color = s.board[i]
    const move = choose(i)
    if (!all) console.log(color, move.path.map(name).join(' → '), '| Khay', s.tray || 'trống')
  }
  if (status(s) !== 'win') throw Error('Phát lại lời giải thất bại.')
  console.log('ĐÃ THẮNG.')
}
