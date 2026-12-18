// Short, synthesized effects plus a lightweight CC0 background music loop.
import bgmUrl from './assets/bgm.mp3'

let context: AudioContext | undefined
let bus: GainNode | undefined
let noise: AudioBuffer | undefined
let bgm: HTMLAudioElement | undefined
let bgmWanted = false
export let muted = false

function ensureBgm() {
  if (bgm || typeof Audio === 'undefined') return bgm
  const track = new Audio(bgmUrl)
  track.loop = true
  track.volume = 0.24
  track.preload = 'auto'
  bgm = track
  return bgm
}

function syncBgm() {
  if (!bgmWanted || muted || (typeof document !== 'undefined' && document.hidden)) {
    bgm?.pause()
    return
  }
  const track = ensureBgm()
  if (track && track.paused) void track.play().catch(() => {})
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', syncBgm)
}

export function startBgm() {
  bgmWanted = true
  syncBgm()
}

export function stopBgm() {
  bgmWanted = false
  bgm?.pause()
}

export function unlockAudio() {
  if (muted || !window.AudioContext) return
  try {
    context ??= new AudioContext({ latencyHint: 'interactive' })
    if (context.state !== 'running') void context.resume().catch(() => {})
    if (!noise) {
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
      const samples = noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
  } catch {
    // Animation and input must keep working if audio is unavailable.
    context = undefined
  }
  syncBgm()
}

// Detach the SFX mix, including scheduled notes, when leaving a round or muting.
export function hush() {
  if (!bus || !context) return
  const old = bus
  old.gain.setTargetAtTime(0, context.currentTime, 0.004)
  window.setTimeout(() => old.disconnect(), 32)
  bus = undefined
}

export function sound(on: boolean) {
  muted = !on
  if (on) unlockAudio()
  else hush()
  syncBgm()
}

type Voice = 'sine' | 'triangle' | 'noise'
function play(kind: Voice, hz: number[], length: number, volume: number, delay = 0, sustain = false) {
  const ctx = context
  if (!ctx || muted) return
  if (!bus) {
    bus = ctx.createGain()
    bus.gain.value = 0.7
    bus.connect(ctx.destination)
  }
  const t = ctx.currentTime + delay
  const env = ctx.createGain()
  let source: AudioScheduledSourceNode
  let pitch: AudioParam
  if (kind === 'noise') {
    const hiss = ctx.createBufferSource()
    hiss.buffer = noise!
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 1.1
    hiss.connect(filter).connect(env)
    pitch = filter.frequency
    source = hiss
  } else {
    const tone = ctx.createOscillator()
    tone.type = kind
    tone.connect(env)
    pitch = tone.frequency
    source = tone
  }
  pitch.setValueAtTime(hz[0], t)
  for (let i = 1; i < hz.length; i++)
    pitch.exponentialRampToValueAtTime(hz[i], t + (length * i) / (hz.length - 1))
  env.connect(bus)
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(volume, t + (sustain ? length * 0.16 : 0.004))
  if (sustain) env.gain.linearRampToValueAtTime(volume * 0.76, t + length * 0.72)
  env.gain.exponentialRampToValueAtTime(0.0001, t + length)
  source.start(t)
  source.stop(t + length)
  source.onended = () => {
    source.disconnect()
    env.disconnect()
  }
}

function chime(notes: number[], gap: number, duration: number) {
  notes.forEach((hz, i) => {
    play('sine', [hz * 1.02, hz, hz], duration, 0.16, i * gap)
    play('triangle', [hz * 2], duration * 0.45, 0.032, i * gap)
  })
}

export const fx = {
  tap() {
    play('sine', [860, 490], 0.066, 0.095)
    play('noise', [2700, 950], 0.035, 0.08)
  },
  drive(seconds: number) {
    play('sine', [370, 680], 0.075, 0.12)
    play('triangle', [105, 245, 156], seconds, 0.065, 0, true)
    play('noise', [640, 1800, 480], seconds, 0.072, 0, true)
  },
  motor(seconds: number) {
    play('triangle', [145, 310, 290, 95], seconds, 0.065, 0, true)
    play('noise', [490, 1250, 980, 390], seconds, 0.12, 0, true)
  },
  tooth() {
    play('noise', [3800, 1350], 0.046, 0.19)
    play('triangle', [1010, 590], 0.055, 0.085)
  },
  latch() {
    play('noise', [2300, 620], 0.075, 0.24)
    play('triangle', [465, 145], 0.115, 0.15)
    play('sine', [1420, 1040], 0.07, 0.055, 0.024)
  },
  land() {
    play('sine', [340, 102], 0.13, 0.18)
    play('noise', [1500, 390], 0.06, 0.16)
  },
  blocked() {
    play('triangle', [210, 98], 0.124, 0.14)
    play('triangle', [175, 84], 0.123, 0.12, 0.09)
  },
  warning: () => chime([698, 587], 0.095, 0.16),
  match: () => chime([660, 831, 988], 0.062, 0.29),
  win: () => chime([523, 659, 784, 1046, 1318], 0.103, 0.54),
  lose: () => chime([392, 330, 247, 196], 0.122, 0.48),
}
