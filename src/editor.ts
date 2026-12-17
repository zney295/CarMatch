import { carArt, surface, wall, arrows, box } from './art'
import {
  initial,
  issue,
  label,
  names,
  colors,
  type Level,
  type Rotary,
  allCells,
  footprint,
  placementError,
  slotLayout,
  CAPACITY,
  moves,
  take,
} from './rules'
import type { Analysis } from './solver'
import { isBlank, readBook } from './catalog'
import { defaults, sourceKey } from './policy'
import { setupLab } from './lab'
import { $, notice } from './ui'
import markup from './editor.html?raw'

const storage = 'ghep-xe.drafts.v1'
const field = (name: string) => $<HTMLInputElement>(name)
const blank = (id: string): Level => ({
  id,
  rows: ['.....', '.....', '.....', '.....', '..X..'],
  trayCapacity: CAPACITY,
  randomization: structuredClone(defaults),
})
type Book = { levels: Level[]; at: number }
export function setupEditor(
  published: Level[],
  play: (levels: Level[], i: number, order?: number[]) => void,
  apply?: (levels: Level[], blanks: string[]) => Promise<void>,
) {
  $('editor').innerHTML = markup
  $('applyGame').hidden = !apply
  let book: Book = { levels: published.length ? structuredClone(published) : [blank('Màn 1')], at: 0 }
  // Mirror the editor's complete book, including unfinished levels, outside the public build.
  let backupTimer = 0
  let pendingBackup = Promise.resolve()
  function backupDraft() {
    if (!apply) return
    window.clearTimeout(backupTimer)
    backupTimer = window.setTimeout(() => {
      const body = JSON.stringify(book.levels)
      pendingBackup = pendingBackup.then(async () => {
        try {
          const result = await fetch('./data/draft.json', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body,
          })
          if (!result.ok) throw Error()
          $('saveStatus').textContent = 'Đã lưu ' + book.levels.length + ' màn nháp vào data/draft.json'
        } catch {
          $('saveStatus').textContent = 'Chưa ghi được data/draft.json. Hãy xuất JSON để sao lưu.'
        }
      })
    }, 350)
  }
  function loadDraft() {
    try {
      const saved = localStorage.getItem(storage)
      if (!saved) return
      const data = JSON.parse(saved)
      const levels = readBook(data.levels, true)
      // An older local draft can predate the pack generated for the same layout.
      for (const [i, l] of levels.entries()) {
        if (l.library) continue
        const live = published.find((item) => item.id === l.id)
        // An empty one-cell placeholder can predate the first published layout.
        // Keep any actual draft, including a custom grid or shuffle settings.
        if (live && l.rows.length === 1 && l.rows[0] === '.' && !l.randomization) {
          levels[i] = structuredClone(live)
          continue
        }
        const pack = live?.library
        if (pack && pack.source === sourceKey(l)) {
          l.randomization ??= structuredClone(defaults)
          l.library = structuredClone(pack)
        }
      }
      if (levels.length) {
        book = { levels, at: levels[data.at] ? data.at : 0 }
        $('saveStatus').textContent = 'Đã lưu nháp trên máy'
        backupDraft()
      }
    } catch {
      notice('Không đọc được bản nháp trên máy.')
    }
  }
  const level = () => book.levels[book.at]
  let brush = 'R',
    stroke = '',
    worker: Worker | undefined,
    answer: Analysis | undefined
  const history: Book[] = [],
    future: Book[] = []
  const images: Record<string, string> = {}
  for (const c of colors + '#X') {
    if (colors.includes(c)) images[c] = carArt(c).toDataURL()
    else {
      const p = surface(100, 100)
      if (c === '#') wall(p, 12, 6, 76, 86)
      else {
        box(p, 8, 8, 84, 84, 14, '#1e6950')
        arrows(p, 50, 48, 1.6)
      }
      images[c] = p.canvas.toDataURL()
    }
  }
  function wheelHelp() {
    const help = $('wheelHelp')
    help.hidden = !level().rotary && brush !== '@'
    help.textContent = level().rotary
      ? 'Tô xe vào 6 ô quanh vòng. Cửa ▼ ở dưới. Tẩy tâm ↻ để xóa vòng.' +
        (level().rotary!.slots[3] === '.' ? ' Cửa trống sẽ tự đón xe đầu tiên.' : '')
      : 'Chạm vào tâm vùng trống 3×3. Chừa một hàng phía dưới cho cửa ra.'
  }
  const selected = (c: string) => {
    brush = c
    wheelHelp()
    for (const b of $('palette').children)
      b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.tool === c))
  }
  for (const c of colors + '#X.@') {
    const b = document.createElement('button')
    b.dataset.tool = c
    b.title = names[c]
    b.innerHTML =
      (c === '@'
        ? '<span class="spin-icon">↻</span>'
        : c === '.'
          ? '<span class="erase">×</span>'
          : '<img alt="" src="' + images[c] + '">') +
      '<span>' +
      names[c] +
      '</span><strong></strong>'
    b.onclick = () => selected(c)
    $('palette').append(b)
  }
  selected(brush)
  function save() {
    backupDraft()
    try {
      localStorage.setItem(storage, JSON.stringify(book))
      $('saveStatus').textContent = 'Đã lưu nháp trên máy'
    } catch {
      $('saveStatus').textContent = 'Không thể lưu. Hãy xuất JSON.'
    }
  }
  function checkpoint() {
    history.push(structuredClone(book))
    if (history.length > 60) history.shift()
    future.length = 0
  }
  const lab = setupLab(level, change, play)
  function refresh() {
    showBookStatus()
    lab.sync()
    wheelHelp()
    for (const tile of grid.querySelectorAll<HTMLElement>('[data-result]')) delete tile.dataset.result
    worker?.terminate()
    worker = undefined
    answer = undefined
    $('analysis').replaceChildren()
    delete $('analysis').dataset.outcome
    $('replay').hidden = true
    const error = issue(level())
    $('try').disabled = $('check').disabled = !!error
    $('validation').textContent = error || 'Đủ bộ ba. Hãy kiểm tra lời giải.'
    $('validation').classList.toggle('warn', !!error)
    $('undo').disabled = !history.length
    $('redo').disabled = !future.length
    for (const b of $('palette').querySelectorAll('button')) {
      const c = b.dataset.tool!,
        n = allCells(level()).split(c).length - 1
      const count = b.querySelector('strong')!
      count.textContent = colors.includes(c) ? String(n) : ''
      count.classList.toggle('warn', n % 3 !== 0)
    }
  }
  function tile(button: HTMLButtonElement, i: number) {
    const w = level().rows[0].length,
      r = level().rotary,
      part = r ? footprint(r, w).indexOf(i) : -1,
      slot = slotLayout[part],
      c = r && slot >= 0 ? r.slots[slot] : level().rows[Math.floor(i / w)][i % w]
    button.classList.toggle('rotary', part >= 0)
    button.classList.toggle('seat', slot >= 0)
    button.classList.toggle('gate', slot === 3)
    button.textContent = part === 4 ? '↻' : part === 3 ? '↑' : part === 5 ? '↓' : ''
    button.style.backgroundImage = images[c] ? 'url(' + images[c] + ')' : 'none'
    button.title =
      label(i, w) +
      ' · ' +
      (part < 0 ? '' : slot === 3 ? 'Cửa vòng · ' : 'Vòng xoay · ') +
      (c === '.' ? 'Trống' : names[c])
    button.setAttribute('aria-label', button.title)
  }
  function paint(cell: HTMLButtonElement, c: string) {
    const i = Number(cell.dataset.cell),
      rows = level().rows,
      w = rows[0].length,
      x = i % w,
      y = Math.floor(i / w)
    const r = level().rotary
    const part = r ? footprint(r, w).indexOf(i) : -1
    if (c === '@') {
      stroke = ''
      if (r) return notice('Mỗi màn có một vòng. Dùng Tẩy ở tâm để xóa.')
      const rotary: Rotary = { center: [x, y], slots: Array(6).fill('.') }
      const error = placementError(rows, rotary)
      if (error) return notice(error)
      change(() => {
        level().rotary = rotary
      })
      selected('R')
      return
    }
    if (r && part >= 0) {
      if (part === 4 && c === '.' && !changed) {
        change(() => {
          delete level().rotary
        })
        return
      }
      const slot = slotLayout[part]
      if (slot < 0 || !(colors + '.').includes(c) || r.slots[slot] === c) return
      if (!changed) checkpoint()
      r.slots[slot] = c
    } else {
      if (rows[y][x] === c) return
      if (!changed) checkpoint()
      rows[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1)
    }
    changed = true
    tile(cell, i)
    refresh()
    save()
  }
  let changed = false
  const grid = $('grid')
  grid.oncontextmenu = (e) => e.preventDefault()
  grid.onpointerdown = (e) => {
    const cell = e.target as HTMLButtonElement
    if (cell.dataset.cell === undefined) return
    e.preventDefault()
    changed = false
    stroke = e.button === 2 ? '.' : brush
    paint(cell, stroke)
    if (stroke) grid.setPointerCapture(e.pointerId)
  }
  grid.onpointermove = (e) => {
    if (!stroke || !grid.hasPointerCapture(e.pointerId)) return
    const cell = document.elementFromPoint(e.clientX, e.clientY) as HTMLButtonElement | null
    if (cell?.dataset.cell !== undefined) paint(cell, stroke)
  }
  grid.onlostpointercapture = () => {
    stroke = ''
  }
  function render(persist = true) {
    stroke = ''
    const l = level(),
      w = l.rows[0].length,
      h = l.rows.length
    $('levels').replaceChildren(
      ...book.levels.map((item, i) => {
        const b = document.createElement('button')
        b.textContent = item.id
        b.title = item.id
        b.classList.toggle('current', i === book.at)
        b.onclick = () => {
          book.at = i
          render()
        }
        return b
      }),
    )
    $('up').disabled = book.at === 0
    $('down').disabled = book.at === book.levels.length - 1
    field('levelName').value = l.id
    field('cols').value = String(w)
    field('rows').value = String(h)
    grid.style.gridTemplateColumns = '20px repeat(' + w + ',minmax(0,1fr))'
    grid.style.maxWidth = 'min(' + (82 * w + 32) + 'px, calc(var(--grid-height) * ' + w / h + ' + 32px))'
    grid.replaceChildren()
    for (let y = -1; y < h; y++)
      for (let x = -1; x < w; x++) {
        if (x === -1 || y === -1) {
          const text = document.createElement('span')
          text.textContent = y === -1 ? (x === -1 ? '' : String.fromCharCode(65 + x)) : String(y + 1)
          grid.append(text)
        } else {
          const b = document.createElement('button'),
            i = y * w + x
          b.dataset.cell = String(i)
          tile(b, i)
          b.onclick = (e) => {
            if (e.detail === 0) {
              changed = false
              paint(b, brush)
            }
          }
          grid.append(b)
        }
      }
    refresh()
    if (persist) save()
  }
  function showBookStatus() {
    const blanks = book.levels.filter(isBlank).length
    $('bookStatus').textContent =
      book.levels.length +
      ' màn · ' +
      (apply
        ? blanks
          ? blanks + ' màn trống chỉ lưu trong bản nháp.'
          : 'Lưu vào public/data/levels.json để đưa vào bản build tiếp theo.'
        : 'Chế độ chỉ đọc tệp game. Xuất JSON hoặc mở editor trên máy phát triển để áp dụng.')
  }
  function change(fn: () => void) {
    checkpoint()
    fn()
    render()
  }
  function add(copy: boolean) {
    let n = book.levels.length + 1
    while (book.levels.some((l) => l.id === 'Màn ' + n)) n++
    const id = 'Màn ' + n
    change(() => {
      book.levels.push(copy ? { ...structuredClone(level()), id } : blank(id))
      book.at = book.levels.length - 1
    })
  }
  $('new').onclick = () => add(false)
  $('copy').onclick = () => add(true)
  $('delete').onclick = () => {
    if (confirm('Xóa “' + level().id + '” khỏi bộ màn?'))
      change(() => {
        book.levels.splice(book.at, 1)
        if (!book.levels.length) book.levels.push(blank('Màn 1'))
        book.at = Math.min(book.at, book.levels.length - 1)
      })
  }
  for (const id of ['up', 'down'])
    $(id).onclick = () =>
      change(() => {
        const newIndex = book.at + (id === 'up' ? -1 : 1)
        book.levels.splice(newIndex, 0, ...book.levels.splice(book.at, 1))
        book.at = newIndex
      })
  function restore(from: Book[], to: Book[]) {
    if (from.length) {
      to.push(book)
      book = from.pop()!
      render()
    }
  }
  $('undo').onclick = () => restore(history, future)
  $('redo').onclick = () => restore(future, history)
  field('levelName').onchange = () => {
    const name = field('levelName').value.trim()
    if (!name || book.levels.some((l, i) => name === l.id && i !== book.at)) {
      notice('Tên màn phải khác nhau và không để trống.')
      field('levelName').value = level().id
      return
    }
    change(() => {
      level().id = name
    })
  }
  for (const id of ['rows', 'cols'])
    field(id).onchange = () => {
      if (!field(id).checkValidity() || !field(id).value) {
        notice('Kích thước 1–16. Khay cố định 7 ô.')
        render()
        return
      }
      const w = +field('cols').value,
        h = +field('rows').value
      const rows = Array.from({ length: h }, (_, i) => (level().rows[i] ?? '').slice(0, w).padEnd(w, '.'))
      const r = level().rotary
      if (r && placementError(rows, r)) {
        notice('Kích thước mới cắt mất vòng xoay hoặc cửa ra.')
        render()
        return
      }
      change(() => {
        level().rows = rows
      })
    }
  $('import').onclick = () => field('file').click()
  field('file').onchange = async () => {
    const input = field('file'),
      file = input.files?.[0]
    if (!file) return
    input.value = ''
    try {
      const levels = readBook(JSON.parse(await file.text()), true)
      if (!levels.length) throw Error('Bộ màn trống.')
      if (
        confirm(
          'Thay bộ màn bằng ' +
            levels.length +
            ' màn từ tệp? Khay luôn được đặt về 7 ô. Bạn có thể hoàn tác.',
        )
      )
        change(() => {
          book = { levels, at: 0 }
        })
    } catch (e) {
      notice('Không thể nhập. ' + String(e))
    }
  }
  $('playAll').onclick = () => {
    const levels = structuredClone(book.levels.filter((l) => !isBlank(l)))
    if (!levels.length) return notice('Bộ màn chỉ có lưới trống.')
    const invalid = levels.find((l) => issue(l))
    if (invalid) return notice(invalid.id + ' · ' + issue(invalid))
    play(levels, 0)
  }
  // Both actions verify the same isolated copy. Never publish edits made during a check.
  async function verifyBook(action: 'apply' | 'export') {
    if (lab.busy()) return notice('Hãy chờ tạo xong biến thể hoặc bấm Dừng.')
    const draft = structuredClone(book.levels)
    const snapshot = JSON.stringify(draft)
    const levels = action === 'apply' ? draft.filter((l) => !isBlank(l)) : draft
    if (!levels.length) return notice('Bộ màn chỉ có lưới trống. Game vẫn giữ bộ màn cũ.')
    let created = false
    $('export').disabled = $('applyGame').disabled = true
    let checker: Worker | undefined
    let reason = ''
    try {
      const solver = new Worker(new URL('./generate.worker.ts', import.meta.url), { type: 'module' })
      checker = solver
      for (const [index, l] of levels.entries()) {
        const preparing = !l.library && l.randomization?.mode !== 1
        $('bookStatus').textContent =
          (preparing ? 'Đang tạo theo mẫu ' : 'Đang kiểm tra màn ') +
          (index + 1) +
          ' / ' +
          levels.length +
          '…'
        reason = issue(l)
        if (!reason) {
          const outcome = await new Promise<Analysis['outcome'] | 'stale'>((resolve) => {
            solver.onmessage = ({ data }) => {
              if (data.error) reason = data.error
              if (data.library) {
                l.randomization ??= structuredClone(defaults)
                l.library = data.library
                created = true
              }
              resolve(data.outcome ?? 'unknown')
            }
            solver.onerror = () => resolve('unknown')
            solver.postMessage({ job: 'verify', level: l })
          })
          if (!reason && outcome !== 'solved')
            reason =
              outcome === 'dead'
                ? 'Vô nghiệm với 7 ô.'
                : outcome === 'stale'
                  ? 'Hãy tạo lại bộ biến thể.'
                  : 'Chưa xác nhận được lời giải.'
        }
        if (reason) {
          reason = l.id + ' · ' + reason
          break
        }
      }
    } catch {
      reason = 'Không chạy được bộ giải.'
    } finally {
      checker?.terminate()
      $('export').disabled = $('applyGame').disabled = false
      showBookStatus()
    }
    if ($('editor').hidden) return
    if (snapshot !== JSON.stringify(book.levels)) return notice('Bộ màn đã thay đổi. Hãy thử lại.')
    if (!reason && created) {
      book.levels = structuredClone(draft)
      lab.sync()
      save()
    }
    if (action === 'apply') {
      if (!apply || reason) {
        const message = reason + ' Chưa áp dụng. Bộ màn đang chơi vẫn giữ nguyên.'
        $('bookStatus').textContent = message
        return notice(message)
      }
      $('editor').inert = true
      $('bookStatus').textContent = 'Đang ghi public/data/levels.json…'
      try {
        await apply(
          levels,
          draft.filter(isBlank).map((l) => l.id),
        )
      } catch (error) {
        notice(error instanceof Error ? error.message : 'Không thể lưu bộ màn. Hãy kiểm tra máy chủ.')
      } finally {
        $('editor').inert = false
        showBookStatus()
      }
      return
    }
    if (reason && !confirm(reason + ' Chỉ xuất bản nháp để sao lưu?')) return
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(levels, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = reason ? 'draft.json' : 'levels.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
  }
  $('export').onclick = () => verifyBook('export')
  $('applyGame').onclick = () => verifyBook('apply')
  $('try').onclick = () => play(book.levels, book.at)
  $('replay').onclick = () => {
    if (answer?.outcome === 'solved') play(book.levels, book.at, answer.order)
  }
  $('check').onclick = () => {
    refresh()
    lab.measuring()
    const output = $('analysis')
    output.textContent = 'Đang tìm lời giải…'
    const solver = new Worker(new URL('./generate.worker.ts', import.meta.url), { type: 'module' })
    worker = solver
    solver.onerror = () => {
      if (worker !== solver) return
      lab.measured(undefined, [])
      output.textContent = 'Không chạy được bộ giải. Hãy thử lại.'
      solver.terminate()
    }
    solver.onmessage = ({ data }) => {
      solver.terminate()
      if (worker !== solver) return
      if (data.error) {
        lab.measured(undefined, [])
        output.textContent = data.error
        return
      }
      const a: Analysis = data.analysis
      lab.measured(data.stats, a.order, a.outcome === 'dead')
      answer = a
      for (const { at } of moves(initial(level()))) {
        const b = grid.querySelector<HTMLElement>('[data-cell="' + at + '"]')!
        b.dataset.result = a.safe.includes(at) ? '✓' : a.dead.includes(at) ? '×' : '?'
      }
      const text = (ids: number[]) => ids.map((i) => label(i, level().rows[0].length)).join(' → ')
      $('validation').textContent = ''
      const lines = [
        a.outcome === 'solved'
          ? 'Lời giải ngắn nhất · ' + a.order.length + ' lượt'
          : a.outcome === 'dead'
            ? 'Vô nghiệm với 7 ô'
            : 'Hết giới hạn tìm kiếm, chưa kết luận',
      ]
      if (a.outcome === 'solved')
        lines.push(
          a.minCapacity ? 'Khay tối thiểu ' + a.minCapacity + ' / 7 ô' : 'Chưa xác định mức tối thiểu',
        )
      if (data.stats)
        lines.push(
          'Bot ngẫu nhiên thắng ' +
            data.stats.random.toFixed(2) +
            '% · Ưu tiên ghép ' +
            data.stats.greedy.toFixed(2) +
            '%',
        )
      if (a.safe.length) lines.push('Mở đầu an toàn · ' + text(a.safe).replaceAll(' → ', ', '))
      if (a.dead.length) lines.push('Mở đầu dẫn tới thua · ' + text(a.dead).replaceAll(' → ', ', '))
      if (a.untested) lines.push(a.untested + ' nước chưa kiểm tra')
      if (a.order.length) {
        let state = initial(level())
        const order = a.order.map((at) => {
          const move = moves(state).find((m) => m.at === at)!
          const caption =
            label(at, state.width) + (at === state.wheel?.gate ? ' (' + names[state.board[at]] + ')' : '')
          state = take(state, move).next
          return caption
        })
        lines.push(order.join(' → '))
      }
      output.dataset.outcome = a.outcome
      output.textContent = lines.join('\n')
      $('replay').hidden = a.outcome !== 'solved'
    }
    solver.postMessage({ job: 'measure', level: level() })
  }
  let opened = false
  window.addEventListener('storage', (e) => {
    if (e.key !== storage || !opened) return
    history.length = future.length = 0
    opened = false
    if (!$('editor').hidden) {
      loadDraft()
      render(false)
      opened = true
      notice('Đã cập nhật bản nháp từ thẻ khác.')
    }
  })
  return {
    pause() {
      if (lab.busy()) lab.sync()
    },
    open() {
      if (!opened) {
        loadDraft()
        render(false)
        opened = true
      }
    },
  }
}
