// All sound is local to this tab. Importing the module never opens a device.
let ctx, master, noise, breeze, forestTimer
let muted = false
let voices = 0
const next = new Map()
const random = (a, b) => a + Math.random() * (b - a)
const limits = {
  click: .045, select: .07, place: .10, build: .18, upgrade: .46, error: .32,
  attack: 1.5, hit: .11, arrow: .13, magic: .17, fire: .32,
  ice: .32, heal: .32, success: .4, victory: 3, defeat: 3
}

function volume() {
  if (!master) return
  const gain = master.gain, now = ctx.currentTime
  const target = muted || document.hidden ? 0 : .72
  gain.cancelScheduledValues(now)
  gain.setValueAtTime(gain.value, now)
  gain.linearRampToValueAtTime(target, now + .018)
  clearTimeout(forestTimer)
  if (target) forestTimer = setTimeout(forest, random(3500, 8200))
}

export function mute(value) {
  muted = Boolean(value)
  volume()
}

export function unlock() {
  if (muted) return
  try {
    if (!ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Audio) return
      ctx = new Audio()
      master = ctx.createGain()
      master.gain.value = 0
      master.connect(ctx.destination)
      noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
      const samples = noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = random(-1, 1)

      // A continuous low rustle under occasional distant bird calls.
      const source = ctx.createBufferSource()
      source.buffer = noise
      source.loop = true
      breeze = ctx.createBiquadFilter()
      breeze.type = 'bandpass'
      breeze.frequency.value = 480
      breeze.Q.value = .8
      const gain = ctx.createGain()
      gain.gain.value = .032
      source.connect(breeze).connect(gain).connect(master)
      source.start()
      document.addEventListener('visibilitychange', volume)
      volume()
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
  } catch {
    // Audio may be blocked by browser settings. Keep gameplay available.
    muted = true
  }
}

// Short swept resonances and filtered air share a single envelope. Count even
// scheduled tails against the limit to bound the graph on accelerated waves.
function layer(air, from, to, length, level, delay = 0, attack = .003, q = .9) {
  if (voices >= 28) return
  const start = ctx.currentTime + delay
  const source = air ? ctx.createBufferSource() : ctx.createOscillator()
  const amp = ctx.createGain()
  let pitch
  if (air) {
    source.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = q
    source.connect(filter).connect(amp)
    pitch = filter.frequency
  } else {
    source.connect(amp)
    pitch = source.frequency
  }
  const drift = random(.94, 1.06)
  pitch.setValueAtTime(from * drift, start)
  pitch.exponentialRampToValueAtTime(to * drift, start + length)
  amp.gain.setValueAtTime(0, start)
  amp.gain.linearRampToValueAtTime(level, start + attack)
  amp.gain.exponentialRampToValueAtTime(.00001, start + length)
  amp.connect(master)
  voices++
  source.onended = () => {
    voices--
    source.disconnect()
    amp.disconnect()
  }
  if (air) source.start(start, random(0, 3 - length))
  else source.start(start)
  source.stop(start + length)
}

function forest() {
  if (muted || document.hidden) return
  const wait = random(6200, 14600)
  if (ctx.state === 'running') {
    breeze.frequency.setTargetAtTime(random(290, 810), ctx.currentTime, 2.8)
    if (voices < 4) {
      const call = random(1980, 3010)
      layer(false, call, call * 1.52, .15, .005, 0, .058)
      layer(false, call * 1.28, call * .83, .21, .004, random(.13, .24), .05)
    }
  }
  forestTimer = setTimeout(forest, wait)
}

export function play(key) {
  if (!ctx || muted || document.hidden || ctx.state !== 'running') return
  if (!Object.hasOwn(limits, key) || ctx.currentTime < (next.get(key) || 0)) return
  // Leave space for interface feedback when hundreds of projectiles arrive.
  if (voices >= 14 && (key === 'hit' || key === 'arrow' || key === 'magic')) return
  next.set(key, ctx.currentTime + limits[key])
  switch (key) {
    case 'click':
      layer(true, 3400, 920, .06, .14)
      layer(false, 680, 390, .067, .055)
      break
    case 'select':
      layer(true, 1900, 570, .105, .13)
      layer(false, 880, 760, .105, .041)
      layer(false, 2340, 2240, .15, .012)
      break
    case 'place':
      layer(false, 156, 63, .25, .15)
      layer(true, 730, 180, .32, .33)
      layer(true, 2350, 800, .16, .11, .044)
      break
    case 'build':
      for (const t of [0, .128]) {
        layer(true, 2350, 535, .19, .19, t)
        layer(false, 270, 120, .18, .102, t)
      }
      layer(false, 1685, 1640, .52, .025, .13)
      break
    case 'upgrade':
      // Two light mallet taps, then the sharper snap of a metal fitting.
      for (const t of [0, .083]) {
        layer(true, 1440, 430, .12, .16, t)
        layer(false, 325, 114, .13, .085, t)
      }
      layer(false, 184, 78, .28, .105, .242)
      layer(true, 4400, 1520, .21, .15, .242)
      layer(false, 2030, 1990, .47, .031, .245)
      layer(true, 3760, 3500, .52, .115, .246, .005, 11)
      break
    case 'error':
      layer(true, 950, 240, .24, .19)
      layer(false, 210, 90, .23, .078)
      break
    case 'attack':
      layer(true, 80, 330, 1.65, .38, 0, .28, .45)
      layer(false, 144, 72, 1.23, .17, .32)
      layer(true, 940, 130, .87, .32, .32)
      break
    case 'hit':
      layer(true, 1260, 250, .14, .2)
      layer(false, 185, 64, .155, .085)
      break
    case 'arrow':
      layer(true, 3300, 540, .24, .12, 0, .028, 1.45)
      layer(false, 470, 110, .09, .037)
      break
    case 'magic':
      layer(true, 560, 2900, .31, .115, 0, .062, 2)
      layer(false, 1360, 285, .32, .026, .048, .026)
      break
    case 'fire':
      layer(true, 430, 2200, .49, .26, 0, .113)
      layer(true, 660, 108, 1.31, .56, .112, .038, .5)
      layer(false, 116, 39, .77, .19, .12)
      break
    case 'ice':
      layer(true, 1270, 5900, .81, .16, 0, .07)
      for (let i = 0; i < 6; i++) {
        const hz = random(2350, 4530)
        layer(false, hz, hz * .98, random(.23, .71), .024, random(0, .28))
      }
      break
    case 'heal':
      layer(true, 327, 3150, 1.6, .19, 0, .43, 1.7)
      layer(false, 385, 1098, .96, .043, 0, .29)
      layer(true, 4500, 2050, 1.1, .072, .28, .19)
      break
    case 'success':
      layer(true, 2180, 771, .22, .115)
      layer(false, 1580, 1510, .57, .033)
      layer(false, 3590, 3570, .36, .014, .018)
      break
    case 'victory':
      layer(true, 240, 2300, 2.6, .34, 0, .61, .54)
      for (let i = 0; i < 11; i++) {
        const hz = random(1650, 4450)
        layer(false, hz, hz * .986, 1.2, .018, random(.35, 1.26), .012)
      }
      break
    case 'defeat':
      layer(true, 1800, 135, 2.5, .31, 0, .036, .54)
      layer(false, 150, 36, 2.2, .16, 0, .027)
      layer(true, 300, 88, 1.9, .49, .27, .033)
      break
  }
}
