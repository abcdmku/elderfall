// Run with "node tools/stress.js [entities] [ticks]". No browser or rendering.
import { strict as assert } from 'node:assert'
import { performance } from 'node:perf_hooks'
import { Game } from '../src/game.js'
import { hash, index, R } from '../src/world.js'

const seed = 74211
const count = Number(process.argv[2] ?? 3000)
const samples = Number(process.argv[3] ?? 180)
for (const n of [count, samples]) assert.ok(Number.isSafeInteger(n) && n > 0, 'Use positive integers')
const sim = new Game(null, seed)
const { g } = sim
g.wave = 20
g.wait = samples + 60

// Spread real towers across the map. Each fires and takes damage normally.
for (let y = -R + 4; y < R; y += 6) {
  for (let x = -R + 4; x < R; x += 6) {
    if (Math.hypot(x, y) > 8 && !sim.map.ground[index(x, y)]) {
      sim.create('arrow', x, y).plan = false
    }
  }
}
sim.rebuild()
const initialBuildings = g.builds.length
let spawned = 0, fired = 0

// Replenish both populations outside the timed section, so even the last
// measurement sees at least count enemies and count in-flight projectiles.
function replenish() {
  while (g.monsters.length < count) {
    const i = ++spawned
    sim.spawn({ kind: i % 6, b: i % 8 })
    const m = g.monsters.at(-1)
    const radius = 15 + hash(i, 1, seed) * (R - 20)
    const angle = hash(i, 2, seed) * Math.PI * 2
    m.x = Math.cos(angle) * radius
    m.y = Math.sin(angle) * radius
  }
  while (g.shots.length < count) {
    const i = ++fired
    const m = g.monsters[Math.floor(hash(i, 3, seed) * g.monsters.length)]
    const angle = hash(i, 4, seed) * Math.PI * 2
    const range = 1 + hash(i, 5, seed) * 4
    g.shots.push({
      kind: 'arrow', num: m.num, dmg: 22, magic: false,
      x: m.x + range * Math.cos(angle), y: m.y + range * Math.sin(angle),
      tx: m.x, ty: m.y
    })
  }
}

const dt = 1 / 20
const times = []
for (let step = -20; step < samples; step++) {
  replenish()
  const start = performance.now()
  sim.tick(dt)
  if (step >= 0) times.push(performance.now() - start)
  assert.ok(!g.lost && !g.won, 'Simulation stopped early')
}
assert.equal(spawned, g.kills + g.monsters.length)
for (const entity of [...g.monsters, ...g.shots]) {
  assert.ok(Number.isFinite(entity.x) && Number.isFinite(entity.y))
}
times.sort((a, b) => a - b)
const pct = fraction => times[Math.ceil(samples * fraction) - 1]
const mean = times.reduce((a, b) => a + b, 0) / samples
console.log('Headless simulation, seed', seed, 'on', process.version, process.platform, process.arch)
console.log(count, 'foes and at least', count, 'projectiles per tick,', initialBuildings, 'initial buildings')
console.log(samples, 'measured ticks after 20 warmup ticks at', 1 / dt, 'Hz')
console.table({
  'Mean (ms)': mean.toFixed(2),
  'Median (ms)': pct(.5).toFixed(2),
  '95th percentile (ms)': pct(.95).toFixed(2),
  'Maximum (ms)': pct(1).toFixed(2),
  'Ticks over budget': times.filter(t => t > dt * 1000).length,
  'Total defeated': g.kills
})
