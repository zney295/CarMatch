import '@fontsource-variable/nunito/wght.css'
import './style.css'
import {
  createIcons,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CarFront,
  ChevronDown,
  CirclePlay,
  Copy,
  Download,
  FlagTriangleRight,
  PencilRuler,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  ScanSearch,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  Trophy,
  TrafficCone,
} from 'lucide'
import type { setupEditor } from './editor'
import { moves, remainingCars, initial, issue, type Level, type State } from './rules'
import { readBook } from './catalog'
import { defaults, sourceKey } from './policy'
import { carOrder } from './remix'
import { launch } from './game'
import { setupControls } from './controls'
import { boardLayout, cellCenter, gameWidth } from './layout'
import { fx, muted, sound, startBgm, stopBgm, unlockAudio } from './audio'
import { $, notice } from './ui'
import demo from '../examples/levels.json'

const icons = {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CarFront,
  ChevronDown,
  CirclePlay,
  Copy,
  Download,
  FlagTriangleRight,
  PencilRuler,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  ScanSearch,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  Trophy,
  TrafficCone,
}
createIcons({ icons })
const dialog = $<HTMLDialogElement>('result')
const select = $<HTMLSelectElement>('stage')
const isEditorLink = () => location.hash === '#editor'
if (isEditorLink()) $('play').hidden = true
dialog.oncancel = (e) => e.preventDefault()
// A replay can start before the first canvas tap, especially on touch devices.
document.addEventListener('click', (event) => {
  if (event.target instanceof Element && event.target.closest('button')) {
    unlockAudio()
    fx.tap()
  }
})

function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const layer = document.createElement('div')
  layer.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none'
  layer.setAttribute('aria-hidden', 'true')
  dialog.append(layer)
  const shades = ['#ffcc45', '#45c7ff', '#ff625f', '#6be5a2', '#b38afa']
  for (let i = 0; i < 36; i++) {
    const piece = document.createElement('i')
    const side = i % 2 ? 1 : -1
    const origin = side === 1 ? 'left' : 'right'
    piece.style.cssText = 'position:absolute;top:67%;width:8px;height:13px;border-radius:2px'
    piece.style[origin] = '0'
    piece.style.background = shades[i % shades.length]
    layer.append(piece)
    const dx = side * (8 + Math.random() * 44)
    const height = 33 + Math.random() * 38
    const frames = Array.from({ length: 17 }, (_, j) => {
      const t = j / 16
      const y = 4 * height * (t * t - t) + 35 * t * t
      return {
        transform:
          'translate(' +
          t * dx +
          'vw,' +
          y +
          'vh) rotate(' +
          side * t * 630 +
          'deg) rotateY(' +
          t * 510 +
          'deg)',
        opacity: Math.min(1, (1 - t) * 4),
      }
    })
    piece.animate(frames, { duration: 900 + Math.random() * 400, delay: Math.random() * 95, fill: 'both' })
  }
  window.setTimeout(() => layer.remove(), 1450)
}
const PROGRESS_KEY = 'ghep-xe.progress.v1'
function readUnlocked(maxIndex: number) {
  try {
    const saved = Number(localStorage.getItem(PROGRESS_KEY))
    if (Number.isInteger(saved) && saved >= 0) return Math.min(saved, maxIndex)
  } catch {
    /* Storage can be unavailable in private browsing. */
  }
  return 0
}
function saveUnlocked(levelIndex: number) {
  try {
    localStorage.setItem(PROGRESS_KEY, String(levelIndex))
  } catch {
    /* Storage can be unavailable or full. */
  }
}

async function start() {
  const params = new URLSearchParams(location.search)
  const mode = params.get('mode')
  const fixedLayout = mode === 'hard' || mode === 'published'
  const file = mode === 'hard' ? './data/hard-mode.json' : './data/levels.json'
  let published: Level[] = []
  let revision: string | null = null
  try {
    const response = await fetch(file, { cache: 'no-store' })
    if (!response.ok) throw Error('HTTP ' + response.status)
    published = readBook(await response.json())
    if (mode !== 'hard') revision = response.headers.get('X-Levels-Revision')
  } catch (e) {
    notice('Không đọc được ' + file + '. ' + String(e))
  }
  const sample = readBook(demo)
  let campaign = published.length ? published : sample
  const target = Number(params.get('level')) - 1
  const hasDirectLevel = params.has('level') && !!campaign[target]
  const skipTitle = hasDirectLevel || fixedLayout
  let unlocked = readUnlocked(Math.max(0, campaign.length - 1))
  let current = hasDirectLevel ? target : unlocked
  launch((scene) => {
    setupControls(scene)
    // The editor hides the Phaser container. Never fit the canvas to a zero-size parent.
    const host = $('game')
    const panel = host.parentElement!
    const portrait = matchMedia('(orientation: portrait)')
    const layoutFor = (level: Level) => {
      let ratio = 0
      if (portrait.matches && panel.clientWidth) {
        const free = panel.clientHeight - $('hud').offsetHeight - parseFloat(getComputedStyle(panel).rowGap)
        ratio = free / panel.clientWidth
      }
      return boardLayout(level.rows[0].length, level.rows.length, ratio)
    }
    let refreshBoard: (() => void) | undefined
    const fit = () => {
      refreshBoard?.()
      const { width, height } = host.getBoundingClientRect()
      if (width && height) scene.scale.setParentSize(width, height).refresh()
    }
    const gameSize = new ResizeObserver(fit)
    gameSize.observe(host)
    // On phones the canvas can move while keeping its width, e.g. after loading.
    gameSize.observe(panel)
    let preview = false,
      sequence: Level[] = campaign,
      index = current,
      activeLevel: Level = campaign[current]
    let editor: ReturnType<typeof setupEditor> | undefined
    const lastOrders = new Map<string, string>()
    let shuffling: Worker | undefined
    function cancelShuffle() {
      refreshBoard = undefined
      shuffling?.terminate()
      shuffling = undefined
      host.inert = false
      $('retry').disabled = false
      $('coach').hidden = true
    }

    function playDraft(levels: Level[], i: number, order?: number[]) {
      editor?.pause()
      preview = true
      sequence = levels
      $('editor').hidden = true
      $('title').hidden = true
      $('boardArea').hidden = false
      $('play').classList.remove('on-title')
      $('play').hidden = false
      // Both return buttons belong to the editor session, never to the public game.
      const back = document.createElement('button')
      back.id = 'edit'
      back.className = 'yellow'
      back.innerHTML = '<i data-lucide="pencil-ruler"></i>Về thiết kế'
      const resultBack = document.createElement('button')
      resultBack.textContent = 'Về thiết kế'
      resultBack.id = 'return'
      back.onclick = resultBack.onclick = edit
      $('sound').after(back)
      dialog.append(resultBack)
      createIcons({ icons })
      window.scrollTo(0, 0)
      play(i, order)
    }
    function endPreview() {
      if (!preview) return
      preview = false
      $('edit').remove()
      $('return').remove()
    }
    async function applyLevels(levels: Level[], blanks: string[]) {
      if (!revision) throw Error('Hãy mở editor bằng npm run dev trên máy phát triển.')
      const response = await fetch(file, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Levels-Revision': revision },
        body: JSON.stringify(levels),
      })
      if (!response.ok) throw Error(await response.text())
      const saved = response.headers.get('X-Levels-Revision')
      if (!saved) throw Error('Máy chủ chưa xác nhận đã lưu tệp.')
      const fresh = await fetch(file, { cache: 'no-store' })
      if (!fresh.ok || fresh.headers.get('X-Levels-Revision') !== saved)
        throw Error('Phiên bản trên máy chủ đã thay đổi. Hãy tải lại để kiểm tra.')
      const confirmed = readBook(await fresh.json())
      if (JSON.stringify(confirmed) !== JSON.stringify(readBook(levels)))
        throw Error('Bộ màn đọc lại chưa khớp với bản gửi. Hãy kiểm tra tệp trước khi phát hành.')
      revision = saved
      published = campaign = confirmed
      unlocked = Math.min(unlocked, Math.max(0, campaign.length - 1))
      current = 0
      showGame()
      const automatic = levels.filter((l) => (l.randomization ?? defaults).mode === 3)
      const fallback = automatic.filter((l) => !l.library?.variants.length).length
      const count = confirmed.reduce((n, l) => n + (l.library?.variants.length ?? 0), 0)
      notice(
        'Đã lưu ' +
          levels.length +
          ' màn vào data/levels.json.' +
          (blanks.length ? ' ' + blanks.join(', ') + ' còn trống, đã giữ trong bản nháp.' : '') +
          (count ? ' Có ' + count + ' biến thể.' : '') +
          (fallback ? ' ' + fallback + ' màn giữ bố cục khi chơi lại.' : ''),
      )
    }
    async function edit() {
      if (!isEditorLink()) return
      cancelShuffle()
      if (!editor) {
        const module = await import('./editor')
        if (!isEditorLink()) return
        editor ??= module.setupEditor(published, playDraft, revision ? applyLevels : undefined)
        $('back').onclick = () => showGame()
        createIcons({ icons })
      }
      dialog.close()
      endPreview()
      stopBgm()
      scene.stopRound()
      $('play').hidden = true
      $('editor').hidden = false
      document.title = 'Thiết kế màn | Ghép Xe'
      editor.open()
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', () => {
      if (isEditorLink()) void edit()
      else if (preview || $('play').hidden) showGame()
    })
    function visibleCount() {
      if (preview || fixedLayout) return sequence.length
      const maxAllowed = hasDirectLevel ? Math.max(unlocked, target) : unlocked
      return Math.min(sequence.length, Math.max(1, maxAllowed + 1))
    }
    function refreshStageSelect(selected: number) {
      const count = visibleCount()
      select.replaceChildren(
        ...sequence
          .slice(0, count)
          .map((l, j) => new Option(sequence === sample ? 'Màn mẫu' : l.id, String(j))),
      )
      select.value = String(selected)
      select.disabled = count <= 1
      select.nextElementSibling!.toggleAttribute('hidden', select.disabled)
    }
    function showTitle() {
      cancelShuffle()
      dialog.close()
      endPreview()
      scene.stopRound()
      $('editor').hidden = true
      $('boardArea').hidden = true
      $('roundStatus').textContent = ''
      $('title').hidden = false
      $('play').classList.add('on-title')
      $('play').hidden = false
      const resumeIndex = Math.min(unlocked, Math.max(0, campaign.length - 1))
      const resumed = resumeIndex > 0
      const startBtn = $('startGame')
      startBtn.innerHTML = resumed
        ? '<i data-lucide="play"></i>Tiếp tục · ' + campaign[resumeIndex].id
        : '<i data-lucide="play"></i>Bắt đầu chơi'
      $('startFirst').hidden = !resumed
      const progress = $('titleProgress')
      progress.hidden = !resumed
      if (resumed) progress.textContent = 'Đã mở ' + (resumeIndex + 1) + ' / ' + campaign.length + ' màn'
      createIcons({ icons })
    }
    function showGame(startIndex = current) {
      editor?.pause()
      endPreview()
      sequence = campaign
      history.replaceState(null, '', location.pathname + location.search)
      document.title = 'Ghép Xe'
      $('editor').hidden = true
      $('title').hidden = true
      $('boardArea').hidden = false
      $('play').classList.remove('on-title')
      $('play').hidden = false
      window.scrollTo(0, 0)
      startBgm()
      play(startIndex)
    }
    $('startGame').onclick = () => {
      unlockAudio()
      showGame(Math.min(unlocked, Math.max(0, campaign.length - 1)))
    }
    $('startFirst').onclick = () => {
      unlockAudio()
      showGame(0)
    }
    $('sound').onclick = () => {
      sound(muted)
      const button = $('sound')
      button.title = muted ? 'Bật âm thanh' : 'Tắt âm thanh'
      button.setAttribute('aria-label', button.title)
      button.innerHTML = muted ? '<i data-lucide="volume-x"></i>' : '<i data-lucide="volume-2"></i>'
      createIcons({ icons })
    }
    function play(i: number, order?: number[]) {
      cancelShuffle()
      dialog.close()
      const maxIndex = Math.max(0, visibleCount() - 1)
      const clamped = Math.max(0, Math.min(i, maxIndex))
      index = clamped
      if (!preview) current = clamped
      refreshStageSelect(clamped)
      const source = sequence[clamped]
      // Direct layout links and editor replays always use the authored arrangement.
      if (preview || (fixedLayout && sequence === published)) return runRound(source, clamped, order)

      const key = 'ghep-xe.round.v2.' + JSON.stringify([source.id, sourceKey(source)])
      let previous = lastOrders.get(key)
      try {
        previous ??= sessionStorage.getItem(key) ?? undefined
      } catch {
        /* In-memory history still works without browser storage. */
      }
      const begin = (level: Level) => {
        const cars = carOrder(level)
        lastOrders.set(key, cars)
        try {
          sessionStorage.setItem(key, cars)
        } catch {
          /* Storage can be unavailable or full. */
        }
        runRound(level, clamped)
      }
      if (!previous) return begin(source)

      scene.freezeRound()
      host.inert = true
      $('retry').disabled = true
      $('roundStatus').textContent = 'Đang xếp xe…'
      let worker: Worker
      try {
        worker = new Worker(new URL('./remix.worker.ts', import.meta.url), { type: 'module' })
      } catch {
        cancelShuffle()
        notice('Không khởi động được bộ xáo xe. Đang dùng màn gốc.')
        return begin(source)
      }
      shuffling = worker
      const finish = (level: Level | null) => {
        if (worker !== shuffling) return
        cancelShuffle()
        if (!level) notice('Chưa xác nhận được cách xếp mới. Đang dùng màn gốc.')
        begin(level ?? source)
      }
      worker.onmessage = ({ data }) => {
        if (worker !== shuffling) return
        if (data.library) source.library = data.library
        finish(data.level)
      }
      worker.onerror = () => finish(null)
      worker.postMessage({ level: source, previous })
    }
    function runRound(level: Level, i: number, order?: number[]) {
      activeLevel = level
      const firstRotary = sequence.findIndex((l) => !!l.rotary)
      const totalCars = remainingCars(initial(level))
      const coach = $('coach')
      const coachText = $('coachText')
      $('roundStatus').textContent = ''
      let layout = layoutFor(level)
      let latestState: State = initial(level)
      let latestPhase = 'playing'
      const updateCoach = (state: State, phase: string) => {
        latestState = state
        latestPhase = phase
        if (order || preview || phase !== 'playing') {
          coach.hidden = true
          return
        }
        const taken = totalCars - remainingCars(state)
        let tip: { x: number; y: number; dir: 'up' | 'down'; text: string } | undefined
        if (i === 0 && taken === 0) {
          const open = moves(state)
          const focus = open[0]?.at
          if (focus !== undefined) {
            const p = cellCenter(layout, focus)
            tip = {
              x: p.x,
              y: p.y - layout.cell * 0.56,
              dir: 'down',
              text: 'Chạm xe có đường thoáng\nđể lái ra khay!',
            }
          }
        } else if (i === 0 && taken === 1) {
          tip = {
            x: gameWidth / 2,
            y: layout.trayTop - 6,
            dir: 'down',
            text: 'Đủ 3 xe cùng màu trong khay\nsẽ tự ghép và dọn chỗ!',
          }
        } else if (level.rotary && i === firstRotary && taken === 0 && state.wheel) {
          const p = cellCenter(layout, state.wheel.gate)
          const showBelow = p.y < layout.height * 0.55
          tip = {
            x: p.x,
            y: showBelow ? p.y + layout.cell * 0.62 : p.y - layout.cell * 0.62,
            dir: showBelow ? 'up' : 'down',
            text: 'Vòng xoay: chỉ lấy xe ở cửa ▼.\nMỗi lượt lấy xe, vòng xoay 1 nấc!',
          }
        }
        if (!tip) {
          coach.hidden = true
          return
        }
        // Keep the bubble safely inside the board while pointing the arrow right at the target.
        const rawX = (tip.x / gameWidth) * 100
        const boxX = Math.max(26, Math.min(74, rawX))
        const tipOffset = Math.max(14, Math.min(86, 50 + ((rawX - boxX) * 100) / 48))
        coach.dataset.dir = tip.dir
        coach.style.setProperty('--box-x', boxX + '%')
        coach.style.setProperty('--box-y', (tip.y / layout.height) * 100 + '%')
        coach.style.setProperty('--tip-x', tipOffset + '%')
        if (coachText.textContent !== tip.text) coachText.textContent = tip.text
        coach.hidden = false
      }
      const sizeCanvas = () => {
        panel.style.setProperty('--game-aspect', String(gameWidth / layout.height))
        if (scene.scale.height !== layout.height * 2) scene.scale.setGameSize(gameWidth * 2, layout.height * 2)
      }
      sizeCanvas()
      fit()
      let pending = false
      refreshBoard = () => {
        const next = layoutFor(level)
        pending = false
        if (layout.cell === next.cell && layout.turned === next.turned) return
        if (!scene.relayout(next)) {
          pending = true
          return
        }
        layout = next
        sizeCanvas()
        updateCoach(latestState, latestPhase)
      }
      scene.play(
        level,
        layout,
        (state, phase) => {
          if (pending) fit()
          updateCoach(state, phase)
          const remaining = remainingCars(state)
          $('remaining').textContent = String(remaining)
          $('counter').title = 'Còn ' + remaining + ' xe trong bãi'
          if (order) {
            $('roundStatus').textContent = 'Đang phát lời giải · ' + (order.length - remaining) + ' / ' + order.length
          } else if (preview && $<HTMLInputElement>('showMoves').checked) {
            $('roundStatus').textContent = 'Xanh còn cách thắng · Đỏ vô nghiệm · Vàng chưa rõ'
          }
          if (phase === 'playing') return
          const won = phase === 'win'
          if (won && !preview && !order && !fixedLayout) {
            const nextUnlocked = Math.min(sequence.length - 1, i + 1)
            if (nextUnlocked > unlocked) {
              unlocked = nextUnlocked
              saveUnlocked(unlocked)
              refreshStageSelect(i)
            }
          }
          $('badge').innerHTML = won ? '<i data-lucide="trophy"></i>' : '<i data-lucide="traffic-cone"></i>'
          createIcons({ icons })
          $('resultTitle').textContent = won ? 'Đã dọn sạch bãi' : phase === 'full' ? 'Khay đã đầy' : 'Hết đường ra'
          $('summary').textContent = won
            ? 'Bạn đã ghép hết ' + remainingCars(initial(level)) + ' xe'
            : phase === 'full'
              ? 'Còn ' + remaining + ' xe trong bãi'
              : 'Không có xe nào tới được lối ra'
          $('next').hidden = !won || i === sequence.length - 1 || !!order || !!issue(sequence[i + 1])
          $('same').hidden = won || preview || !!order || (fixedLayout && sequence === published)
          const primary = dialog.querySelector<HTMLButtonElement>('button:not([hidden])')!
          for (const button of dialog.querySelectorAll('button')) button.autofocus = button === primary
          dialog.showModal()
          if (won) celebrate()
        },
        order,
        preview && !order && $<HTMLInputElement>('showMoves').checked,
      )
    }
    $('same').onclick = () => {
      cancelShuffle()
      dialog.close()
      runRound(activeLevel, index)
    }
    $('again').onclick = $('retry').onclick = () => play(index)
    $('next').onclick = () => play(index + 1)
    select.onchange = () => {
      const error = issue(sequence[+select.value])
      if (error) {
        notice(error)
        select.value = String(index)
      } else play(+select.value)
    }
    if (isEditorLink()) void edit()
    else if (skipTitle) showGame()
    else showTitle()
  })
}
void start()
