import { issue, type Level } from './rules.ts'
import {
  defaults,
  parsePolicy,
  sourceKey,
  accepts,
  type Library,
  type Entry,
  type Metrics,
  type Policy,
} from './policy.ts'
import { carCells, carOrder, paint, place } from './remix.ts'
import { invalidateLibrary } from './catalog'
import { $, notice } from './ui'
import './lab.css'

const field = (id: string) => $<HTMLInputElement>(id)
const limits = [
  'seed',
  'minTray',
  'maxTray',
  'randomMin',
  'randomMax',
  'greedyMin',
  'greedyMax',
  'safeMin',
] as const

export function setupLab(
  level: () => Level,
  change: (fn: () => void) => void,
  play: (levels: Level[], index: number, order?: number[]) => void,
) {
  const status = $('labStatus'),
    mode = $<HTMLSelectElement>('randomMode')
  let running: Worker | undefined
  const jump = () => $('variantLab').scrollIntoView({ block: 'start' })
  $('openLab').onclick = jump
  $('jumpGrid').onclick = () => $('grid').scrollIntoView({ block: 'center' })
  function stop() {
    running?.terminate()
    running = undefined
    $('cancelGen').hidden = true
    $('check').disabled = $('generate').disabled = $('measure').disabled = !!issue(level())
  }
  $('cancelGen').onclick = () => {
    stop()
    status.textContent = 'Đã dừng. Bộ trước vẫn giữ nguyên.'
  }
  function row(entry: Entry, index: number) {
    const s = entry.stats,
      base = index === -1
    const tr = document.createElement('tr')
    const title = base ? 'Gốc' : '#' + (index + 1) + ' · ' + entry.seed
    for (const v of [
      title,
      String(entry.solution.length),
      s.minTray + ' ô',
      s.safe + '/' + s.openings,
      s.random.toFixed(2) + '%',
      s.greedy.toFixed(2) + '%',
      s.firstMatch.toFixed(2),
    ]) {
      const cell = tr.insertCell()
      cell.textContent = v
    }
    const actions = tr.insertCell()
    function button(title: string, action: () => void) {
      const b = document.createElement('button')
      b.textContent = title
      b.className = 'small'
      b.onclick = action
      actions.append(b)
    }
    const preview = (order?: number[]) => {
      const l = place(level(), entry.order)
      if (!base) l.id += ' · ' + entry.id
      play([l], 0, order)
    }
    button('Chơi', () => preview())
    button('Tự phát', () => preview(entry.solution))
    if (!base)
      button('Bỏ', () =>
        change(() => {
          level().library!.variants.splice(index, 1)
        }),
      )
    $('variants').append(tr)
  }

  function display(base?: Entry) {
    const l = level(),
      lib = l.library,
      p = l.randomization ?? defaults
    $('variants').replaceChildren()
    const entry = base ?? lib?.base
    $('report').hidden = !entry
    if (entry) row(entry, -1)
    lib?.variants.forEach(row)
    $('resetPack').hidden = !lib?.variants.length
    if (issue(l)) {
      status.textContent = issue(l)
    } else if (p.mode === 1) {
      status.textContent = 'Một bố cục logic. Khi chơi lại, các nhóm xe đổi màu đồng loạt.'
    } else {
      const n = lib?.variants.length ?? 0
      status.textContent = lib
        ? n + '/' + p.count + ' biến thể sau ' + lib.attempts + ' lần thử.'
        : 'Chưa tạo biến thể.'
      if (p.mode === 3) {
        if (entry)
          status.textContent +=
            ' Mẫu cần ' + entry.solution.length + ' lượt và tối thiểu ' + entry.stats.minTray + ' ô khay.'
        if (!lib) status.textContent += ' Sẽ tự tạo khi áp dụng hoặc xuất JSON.'
        else if (!n) status.textContent += ' Bộ biến thể trống. Khi chơi lại chỉ đổi bảng màu.'
        return
      }
      if (!n && entry && p.safeMin > entry.stats.openings) {
        status.textContent +=
          ' Bố cục chỉ có ' +
          entry.stats.openings +
          ' nước mở đầu. Hãy giảm mức mở đầu an toàn hoặc chọn Bám sát mẫu.'
        return
      }
      if (!n) status.textContent += ' Khi chơi lại chỉ đổi bảng màu.'
      if (entry)
        status.textContent += accepts(entry.stats, p)
          ? ' Bản gốc đạt bộ lọc.'
          : ' Bản gốc nằm ngoài bộ lọc, vẫn giữ nguyên lượt đầu.'
    }
  }

  function sync() {
    stop()
    const l = level()
    if (l.randomization?.locked.length) {
      const occupied = carCells(l).all
      l.randomization.locked = l.randomization.locked.filter((cell) => occupied.includes(cell))
    }
    invalidateLibrary(l)
    const p = l.randomization ?? defaults
    $('labTitle').textContent = 'Độ khó & biến thể · ' + l.id
    $('openLab').textContent =
      p.mode !== 1 && l.library ? 'Biến thể (' + l.library.variants.length + ')' : 'Biến thể'
    mode.value = String(p.mode)
    $('constraints').hidden = p.mode !== 2
    $('modeExplanation').textContent =
      p.mode === 3
        ? 'Chỉ cần vẽ một màn. Game tự giữ tối đa 10 bố cục cùng số lượt thắng, số ô khay tối thiểu và số nước mở đầu an toàn. Tỷ lệ thắng của mỗi bot lệch tối đa 5 điểm phần trăm, lượt ghép đầu trung bình lệch tối đa 1 lượt.'
        : p.mode === 1
          ? 'Chỉ đổi bảng màu. Các xe cùng màu luôn đổi cùng nhau. Khóa một xe sẽ giữ màu cả nhóm.'
          : 'Xáo riêng bãi và vòng xoay theo bộ lọc. Nếu chưa có bộ biến thể, editor tự tạo khi lưu hoặc xuất JSON. Ưu tiên độ khó gần mẫu khi mẫu đạt bộ lọc.'
    for (const key of limits) field(key).value = String(p[key])
    field('variantCount').value = String(p.count)
    field('locked').value = p.locked.join(', ')
    field('allSafe').checked = p.allSafe
    $('generate').textContent =
      p.mode === 3
        ? l.library
          ? 'Tạo lại theo mẫu'
          : 'Tạo theo mẫu'
        : p.mode === 1
          ? 'Thử đổi màu'
          : 'Tạo biến thể'
    display()
  }
  function commit() {
    try {
      const before = level().randomization ?? defaults
      const draft = {
        ...before,
        mode: Number(mode.value) as Policy['mode'],
        locked: field('locked')
          .value.toUpperCase()
          .split(/[,;\s]+/)
          .filter(Boolean),
      }
      for (const key of limits) draft[key] = field(key).valueAsNumber
      draft.count = field('variantCount').valueAsNumber
      if (draft.mode === 3 && before.mode !== 3) draft.count = defaults.count
      draft.allSafe = field('allSafe').checked
      const p = parsePolicy(draft)
      const cells = carCells(level()).all
      if (p.locked.some((c) => !cells.includes(c))) throw Error('Chỉ khóa tọa độ đang có xe.')
      if (JSON.stringify(before) !== JSON.stringify(p))
        change(() => {
          level().randomization = p
        })
    } catch (e) {
      sync()
      notice(String(e))
    }
  }
  mode.onchange = commit
  $('settings').onchange = commit
  $('resetPack').onclick = () =>
    change(() => {
      const l = level()
      if (l.library) l.library.variants = []
    })
  $('measure').onclick = () => {
    $('check').click()
    jump()
  }
  $('generate').onclick = () => {
    const l = level(),
      p = l.randomization ?? defaults
    if (issue(l)) return
    if (p.mode === 1) {
      const original = carOrder(l)
      const order = paint(l, original, original, Math.random)
      if (order === original) return notice('Các nhóm màu đã khóa, không còn cách đổi màu.')
      return play([place(l, order)], 0)
    }
    const policy = p.mode === 3 && l.library ? { ...p, seed: (p.seed + 200) >>> 0 } : p
    const request = { ...l, randomization: policy }
    const job = new Worker(new URL('./generate.worker.ts', import.meta.url), { type: 'module' })
    running = job
    $('check').disabled = $('generate').disabled = $('measure').disabled = true
    $('cancelGen').hidden = false
    status.textContent = 'Đang đo bản gốc…'
    job.onerror = () => {
      if (running === job) {
        stop()
        status.textContent = 'Lỗi tạo biến thể. Hãy thử lại.'
      }
    }
    job.onmessage = ({ data }) => {
      if (running !== job) return
      if (data.attempt !== undefined) {
        status.textContent = 'Đã thử ' + data.attempt + '/200 · Đạt ' + data.accepted + '/' + p.count
        return
      }
      stop()
      if (data.error) {
        status.textContent = data.error
        return
      }
      const lib: Library = data.library
      if (l !== level() || lib.source !== sourceKey(request)) return
      if (!lib.variants.length && l.library?.variants.length) {
        status.textContent = 'Không có bản mới đạt yêu cầu. Đã giữ bộ trước.'
        return
      }
      change(() => {
        l.randomization = structuredClone(policy)
        l.library = lib
      })
      jump()
    }
    job.postMessage({ job: 'generate', level: request })
  }
  return {
    sync,
    busy: () => !!running,
    measuring() {
      stop()
      $('generate').disabled = $('measure').disabled = true
      status.textContent = 'Đang tính xác suất thắng…'
    },
    measured(stats: Metrics | undefined, solution: number[], dead = false) {
      stop()
      if (dead) {
        status.textContent = 'Màn gốc vô nghiệm với khay 7 ô. Hãy sửa lưới trước khi tạo biến thể.'
        return
      }
      if (!stats) {
        status.textContent = 'Chưa có đủ dữ liệu để kết luận độ khó.'
        return
      }
      display({ stats, order: carOrder(level()), seed: 0, id: 'base', solution })
    },
  }
}
