import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, spawnInfo } from '../src/game.js'
import { B, biomes, heroes, names, spells, tech } from '../src/catalog.js'
import { generate, index, inside, routes, tile, W } from '../src/world.js'

// Keep individual freight and hunger assertions isolated from the starting farm.
const fresh = () => {
  const sim = new Game(null, 404)
  sim.remove(sim.g.builds.find(b => b.id === 'farm'), false)
  return sim
}
const load = sim => new Game(JSON.parse(sim.save()))
function advance(sim, seconds) {
  for (let i = 0; i < Math.round(seconds * 20); i++) sim.tick(.05)
}
// Travel time depends on the actual lane through the settlement. Bound each
// leg in simulation ticks so stalled crews fail even if the game clock stops.
function advanceUntil(sim, event, ready, seconds = 30) {
  for (let i = 0; i < seconds * 20 && !ready(); i++) sim.tick(.05)
  assert.ok(ready(), 'Timed out after ' + seconds + 's waiting for ' + event)
}
// Install isolated test fixtures without waiting for unrelated research or delivery.
function install(sim, id, x, y) {
  const b = sim.create(id, x, y)
  b.plan = false
  sim.rebuild()
  return b
}

test('seeded maps supply all starting resources and a dry portal in every biome', () => {
  assert.deepEqual(generate(77), generate(77))
  assert.notDeepEqual(generate(77).rifts, generate(78).rifts)
  for (const seed of [0, 1, 404, 789, 2 ** 30 - 1]) {
    const sim = new Game(null, seed)
    const { ground, regions, nodes, rifts } = sim.map
    assert.equal(new Set(regions).size, biomes.length)
    assert.equal(new Set(rifts.map(p => p.b)).size, biomes.length)
    for (const { x, y, b } of rifts) {
      assert.ok(inside(x, y))
      assert.equal(ground[index(x, y)], 0)
      assert.equal(regions[index(x, y)], b)
    }
    const local = nodes.filter(n => sim.claim[index(n.x, n.y)])
    for (const k of ['wood', 'stone', 'manashards', 'ironore', 'herbs']) {
      assert.ok(local.some(n => n.k === k), k)
    }
  }
})

test('catalog costs and recipes use known materials and acyclic research prerequisites', () => {
  for (const d of [...Object.values(B), ...Object.values(tech), ...heroes]) {
    for (const cost of [d.cost, d.input || {}]) {
      for (const [k, n] of Object.entries(cost)) {
        assert.ok(names[k] && Number.isInteger(n) && n > 0, d.name + ' uses ' + k)
      }
    }
    if (d.out && d.out !== 'region') assert.ok(names[d.out], d.out)
    const visited = new Set()
    for (let k = d.need || d.needs; k; k = tech[k].needs) {
      assert.ok(tech[k] && !visited.has(k), d.name + ' requires ' + k)
      visited.add(k)
    }
  }
})

test('weighted routes prefer cheap detours, connect every tile and honor gates', () => {
  const costs = new Float32Array(W * W).fill(1)
  for (let x = 0; x <= 12; x++) costs[index(x, 1)] = .16
  const next = routes(costs, [])
  const home = index(0, 0)
  assert.equal(tile(next[index(12, 0)]).y, 1)
  assert.equal(next[home], -1)
  for (let i = 0; i < next.length; i++) {
    let p = i, steps = 0
    while (p !== home && steps++ < W * 2) p = next[p]
    assert.equal(p, home, 'unreachable tile ' + i)
  }
  const viaGate = routes(costs, [{ x: 35, y: 20 }])
  assert.equal(viaGate[index(35, 20)], home)
  assert.equal(viaGate[index(36, 20)], index(35, 20))
})

test('a claim depends on delivery and shrinks on destruction while explored land stays visible', () => {
  const sim = fresh()
  const far = index(10, 0)
  assert.ok(sim.place('house', 10, 0))
  const before = sim.g.stock.stone
  assert.equal(sim.place('claim', 6, 0), '')
  assert.ok(sim.place('claim', 6, 0))
  assert.equal(sim.g.stock.stone, before - B.claim.cost.stone)
  assert.equal(sim.claim[far], 0)
  advanceUntil(sim, 'claim stone delivery', () => !sim.at.get(index(6, 0)).plan)
  assert.equal(sim.claim[far], 1)
  assert.equal(sim.issue('house', 10, 0), '')
  sim.remove(sim.at.get(index(6, 0)), false)
  assert.equal(sim.claim[far], 0)
  assert.equal(sim.seen[far], 1)
})

test('manual gathering needs a round trip and its cooldown survives a save', () => {
  const sim = fresh()
  const i = index(5, 2)
  const before = sim.g.stock.ironore
  assert.equal(sim.gather(sim.nodes.get(i)), '')
  advance(sim, .5)
  assert.equal(sim.g.stock.ironore, before)
  const restored = load(sim)
  assert.ok(restored.gather(restored.nodes.get(i)))
  advanceUntil(restored, 'pickup at the ore deposit', () => restored.g.workers[0]?.back)
  assert.equal(restored.g.stock.ironore, before)
  assert.equal(restored.g.workers[0].cargo.ironore, 6)
  advanceUntil(restored, 'ore delivery', () => !restored.g.workers.length)
  assert.equal(restored.g.stock.ironore, before + 6)
  advanceUntil(restored, 'gather cooldown', () => restored.g.time >= restored.nodes.get(i).available, 12)
  assert.equal(restored.gather(restored.nodes.get(i)), '')
})

test('cancelling a build recalls materials once, both before and after a crew leaves', () => {
  for (const departed of [false, true]) {
    const sim = fresh()
    const { wood, stone } = sim.g.stock
    assert.equal(sim.place('store', 5, 2), '')
    const plan = sim.at.get(index(5, 2))
    if (departed) advanceUntil(sim, 'builder departure', () => sim.g.workers[0]?.walked > .5, 5)
    assert.ok(plan.plan)
    sim.remove(plan, true)
    sim.remove(plan, true)
    advanceUntil(sim, 'builder return', () => !sim.g.workers.length && !sim.g.orders.length)
    assert.equal(sim.g.stock.wood, wood)
    assert.equal(sim.g.stock.stone, stone)
    assert.equal(sim.g.workers.length, 0)
    assert.ok(!sim.at.has(index(5, 2)))
  }
})

test('a powered gate shortens freight routes and disconnecting it restores the land route', () => {
  const sim = fresh()
  const original = sim.pathTo(16, 2)
  install(sim, 'portal', 15, 1)
  assert.deepEqual(sim.pathTo(16, 2), original)
  const well = install(sim, 'well', 15, 2)
  const shortcut = sim.pathTo(16, 2)
  assert.ok(shortcut.length < original.length)
  assert.ok(shortcut.some(p => p.warp))
  const stock = sim.g.stock.wood
  sim.g.orders.push({ type: 'gather', x: 16, y: 2, cargo: { wood: 8 } })
  advanceUntil(sim, 'pickup beyond the portal', () => sim.g.workers[0]?.back, 12)
  assert.equal(sim.g.workers[0].cargo.wood, 8)
  assert.ok(sim.g.workers[0].x > 15)
  sim.remove(well, false)
  assert.deepEqual(sim.pathTo(16, 2), original)
  advance(sim, 1)
  assert.ok(sim.g.workers[0].x > 10)
  advanceUntil(sim, 'land crossing after the power cut', () => sim.g.workers[0]?.x <= 10)
  assert.ok(sim.g.workers[0].x > 9)
  assert.equal(sim.g.stock.wood, stock)
  advanceUntil(sim, 'return without the portal', () => !sim.g.workers.length)
  assert.equal(sim.g.stock.wood, stock + 8)
})

test('paving and unpaving change routing costs only after the road is available', () => {
  const sim = fresh()
  const i = index(2, -2)
  assert.equal(sim.place('road', 2, -2), '')
  assert.ok(!sim.g.roads[i])
  advanceUntil(sim, 'road completion', () => !sim.at.has(i))
  assert.ok(sim.g.roads[i])
  assert.ok(sim.issue('road', 2, -2))
  sim.makeRoute()
  const paved = sim.costs[i]
  assert.equal(sim.unpave(2, -2), '')
  sim.makeRoute()
  assert.ok(sim.costs[i] > paved)
})

test('repairs take effect on delivery and upgrades require on-site work even after a save', () => {
  const sim = fresh()
  const tower = install(sim, 'arrow', 3, -1)
  tower.hp = 10
  tower.repairing = true
  sim.g.orders.push({ num: tower.num, type: 'repair', cargo: { stone: 8 } })
  advance(sim, .5)
  assert.equal(tower.hp, 10)
  const restored = load(sim)
  const b = restored.byId.get(tower.num)
  advanceUntil(restored, 'tower repair', () => !b.repairing)
  assert.equal(b.hp, B.arrow.hp)
  assert.equal(b.repairing, false)
  restored.upgrade(b)
  assert.equal(b.level, 1)
  assert.ok(b.upgrading)
  advanceUntil(restored, 'upgrade crew arrival', () => restored.g.workers.some(w => w.num === b.num && w.labor > 0))
  advance(restored, 1)
  assert.equal(b.level, 1)
  advanceUntil(restored, 'tower upgrade', () => !b.upgrading, 1)
  assert.equal(b.level, 2)
  assert.equal(b.hp, B.arrow.hp * 2)
})

test('a save with ore in transit resumes exactly once and preserves the workshop, quests and research', () => {
  const sim = fresh()
  sim.study('mining')
  assert.equal(sim.place('smelt', 4, 1), '')
  assert.equal(sim.place('farm', -3, -2), '')
  advanceUntil(sim, 'ore dispatch', () => sim.g.workers.some(w => w.cargo.ironore))
  assert.ok(sim.g.workers.some(w => w.cargo.ironore > 0))
  assert.equal(sim.g.stock.ironingots, 0)
  const restored = load(sim)
  advance(sim, 45)
  advance(restored, 45)
  assert.ok(restored.g.stock.ironingots > 0)
  assert.ok(restored.g.done.length > 0)
  assert.ok(restored.g.tech.mining)
  assert.deepEqual(JSON.parse(restored.save()), JSON.parse(sim.save()))
})

test('storage limits delivery and a new warehouse lets buffered goods move again', () => {
  const sim = fresh()
  const quarry = install(sim, 'quarry', -4, 2)
  sim.g.stock.stone = sim.storage
  advance(sim, 25)
  assert.equal(sim.g.stock.stone, sim.storage)
  assert.ok(quarry.out.stone > 0)
  const oldLimit = sim.storage
  install(sim, 'store', 4, -1)
  advanceUntil(sim, 'quarry delivery', () => sim.g.stock.stone > oldLimit)
  assert.ok(sim.g.stock.stone > oldLimit)
  assert.ok(sim.g.stock.stone <= sim.storage)
})

test('losing a warehouse during a haul preserves overflow until space is available', () => {
  const sim = fresh()
  const store = sim.g.builds.find(b => b.id === 'store')
  sim.g.stock.wood = B.nexus.storage - 2
  sim.g.orders.push({ type: 'gather', x: 4, y: 0, cargo: { wood: 8 } })
  advanceUntil(sim, 'wood pickup before warehouse loss', () => sim.g.workers[0]?.back)
  assert.equal(sim.g.workers[0].cargo.wood, 8)
  sim.remove(store, false)
  advanceUntil(sim, 'overflow delivery', () => !sim.g.workers.length)
  assert.equal(sim.g.stock.wood, sim.storage)
  assert.equal(sim.hub.out.wood, 6)
  sim.g.stock.wood -= 4
  advance(sim, .5)
  assert.equal(sim.g.stock.wood, sim.storage)
  assert.equal(sim.hub.out.wood, 2)
})

test('only one porter reserves the last warehouse slot across competing producers', () => {
  const sim = fresh()
  for (let i = 1; i <= 4; i++) install(sim, 'lumber', -2 - i, 1).out.wood = 12
  sim.g.stock.wood = sim.storage - 1
  sim.dispatch()
  sim.dispatch()
  assert.equal(sim.g.workers.length, 1)
  advanceUntil(sim, 'last reserved slot to fill', () => {
    assert.ok(sim.g.workers.length <= 1, 'another porter claimed the same slot')
    return !sim.g.workers.length
  })
  assert.equal(sim.g.stock.wood, sim.storage)
  assert.ok(!sim.hub.out.wood)
})

test('one full farm output does not block production of the other output', () => {
  const sim = fresh()
  const farm = install(sim, 'farm', 2, -2)
  sim.g.stock.food = sim.storage
  farm.out.food = B.farm.qty * 6
  advance(sim, 55)
  assert.ok(sim.g.stock.grain > 12)
  sim.g.stock.grain = sim.storage
  sim.g.stock.food = 200
  advance(sim, 55)
  assert.ok(sim.g.stock.food > 200)
  assert.ok(farm.out.grain <= 18)
})

test('cutting a conduit stops dependent workshops and towers even with spare power elsewhere', () => {
  const sim = fresh()
  const wire = install(sim, 'wire', 5, 0)
  const forge = install(sim, 'smelt', 8, 0)
  const tower = install(sim, 'mage', 9, 0)
  forge.store.ironore = 10
  assert.ok(forge.ok && tower.ok)
  sim.remove(wire, false)
  assert.ok(sim.supply > sim.demand)
  assert.ok(!forge.ok && !tower.ok)
  assert.equal(sim.outage, 2)
  advance(sim, 10)
  assert.equal(forge.progress, 0)
  install(sim, 'wire', 5, 0)
  advance(sim, 1)
  assert.ok(forge.ok && tower.ok && forge.progress > 0)
})

test('battery reserves discharge only on their own grid and eventually run out', () => {
  const sim = fresh()
  const source = install(sim, 'well', 20, 0)
  const battery = install(sim, 'battery', 21, 1)
  const tower = install(sim, 'mage', 22, 0)
  advance(sim, 4)
  assert.ok(battery.charge > 0)
  sim.remove(source, false)
  const charge = battery.charge
  advance(sim, 1)
  assert.ok(tower.ok && battery.charge < charge)
  advance(sim, 35)
  assert.equal(battery.charge, 0)
  assert.equal(tower.ok, false)
})

test('mana storms brown out an overloaded grid until a stabilizer is installed', () => {
  const sim = fresh()
  install(sim, 'beam', 2, 0)
  install(sim, 'beam', 3, 0)
  assert.equal(sim.outage, 0)
  const normal = sim.supply
  sim.g.weather = 4
  sim.grid(1)
  assert.ok(sim.outage && sim.supply < normal)
  install(sim, 'stabilize', 3, 1)
  assert.equal(sim.supply, normal)
  assert.equal(sim.outage, 0)
})

test('research enforces prerequisites, stock, time, single occupancy and local claims', () => {
  const sim = fresh()
  const g = sim.g
  g.stock.ironingots = tech.trade.cost.ironingots
  sim.study('trade')
  assert.equal(g.study, null)
  const wood = g.stock.wood
  sim.study('mining')
  sim.study('war')
  assert.equal(g.study.id, 'mining')
  assert.equal(g.stock.wood, wood - tech.mining.cost.wood)
  assert.ok(!g.tech.mining)
  advance(sim, 25)
  assert.ok(g.tech.mining && !g.study)
  const cap = sim.storage
  sim.study('trade')
  advance(sim, 40)
  assert.equal(sim.storage, 2 * cap)
  sim.study('wilds')
  assert.equal(g.study, null)
  g.stock.livingwood = 2
  sim.study('bio1')
  assert.equal(g.study, null)
  const { x, y } = g.rifts[1]
  install(sim, 'claim', x, y + 1)
  sim.study('bio1')
  assert.equal(g.study.id, 'bio1')
})

test('food shortage lowers productivity and housing caps normal immigration', () => {
  const hungry = fresh(), fed = fresh()
  hungry.g.stock.food = 0
  fed.g.stock.food = 500
  fed.remove(fed.g.builds.find(b => b.id === 'house'), false)
  advance(hungry, 100)
  advance(fed, 100)
  assert.ok(hungry.efficiency < fed.efficiency)
  assert.ok(hungry.g.people < fed.g.people)
  assert.equal(fed.g.people, fed.beds)
  assert.ok(fed.g.stock.food < 500)
})

test('recruitment is paid once, scouts reveal terrain and experience accrues locally', () => {
  const sim = fresh()
  const g = sim.g
  sim.recruit(1)
  assert.equal(g.heroes.length, 1)
  g.stock.ironingots = 2 * heroes[1].cost.ironingots
  sim.recruit(1)
  sim.recruit(1)
  assert.equal(g.stock.ironingots, heroes[1].cost.ironingots)
  const [mage, knight] = g.heroes
  assert.equal(sim.seen[index(22, 0)], 0)
  knight.tx = 22
  knight.ty = 0
  advance(sim, 10)
  assert.equal(sim.seen[index(22, 0)], 1)
  assert.equal(sim.claim[index(22, 0)], 0)
  sim.wave()
  advance(sim, 26)
  assert.ok(mage.level > knight.level || mage.xp > knight.xp)
  mage.gear = 1
  mage.path[0] = 1
  assert.deepEqual(load(sim).g.heroes, g.heroes)
})

test('spells consume mana once and preserve cooldowns, pending waves and projectiles on reload', () => {
  const sim = fresh()
  install(sim, 'arrow', 4, -1)
  const g = sim.g
  const mana = g.mana
  assert.equal(sim.cast(1, 35, 33), false)
  assert.equal(sim.cast(1, 6, -1), true)
  assert.equal(sim.cast(1, 6, -1), false)
  assert.equal(g.mana, mana - spells[1][2])
  sim.wave()
  for (let i = 0; i < 120 && !g.shots.length; i++) sim.tick(.05)
  assert.ok(g.shots.length && g.spawn.length && g.monsters.length)
  const resumed = load(sim)
  assert.equal(resumed.cast(1, 6, -1), false)
  advance(sim, 30)
  advance(resumed, 30)
  assert.equal(g.waves, 1)
  assert.deepEqual(JSON.parse(resumed.save()), JSON.parse(sim.save()))
})

test('wave milestones spawn bosses, scale up, and only use unsealed portals', () => {
  let previous = 0
  for (const [wave, type] of [[1, 'Invasion'], [10, 'Siege captain'], [25, 'Regional titan'], [50, 'Catastrophe']]) {
    const sim = fresh()
    const g = sim.g
    g.rifts[0].sealed = true
    g.wave = wave - 1
    sim.wave()
    sim.wave()
    assert.equal(g.wave, wave)
    assert.equal(spawnInfo(wave), type)
    assert.ok(g.spawn.length > previous)
    assert.equal(g.spawn.some(m => m.boss), wave !== 1)
    assert.ok(g.spawn.every(m => m.b !== 0))
    if (wave === 50) {
      assert.equal(new Set(g.spawn.map(m => m.b)).size, 7)
      assert.equal(g.weather, 4)
    }
    previous = g.spawn.length
  }
})

test('walls intercept ground attackers but flyers cross them and burrowers emerge inside', () => {
  const sim = fresh()
  const wall = install(sim, 'wall', -6, 0)
  sim.spawn({ kind: 0, b: 0 })
  sim.spawn({ kind: 4, b: 0 })
  sim.spawn({ kind: 5, b: 0 })
  const [ground, air, burrower] = sim.g.monsters
  assert.ok(Math.hypot(burrower.x, burrower.y) < 5)
  Object.assign(ground, { x: -6.2, y: 0 })
  Object.assign(air, { x: -6.2, y: 0 })
  advance(sim, .5)
  assert.ok(wall.hp < B.wall.hp)
  assert.ok(ground.x < -6)
  assert.ok(air.x > -6)
})

test('boss loot dropped directly on the Nexus needs no return trip', () => {
  const sim = fresh()
  sim.spawn({ kind: 6, b: 0, boss: true, hunt: true })
  Object.assign(sim.g.monsters[0], { x: 0, y: 0, hp: 0 })
  advance(sim, .5)
  assert.ok(sim.g.stock.divinesparks > 0)
  assert.equal(sim.g.workers.length, 0)
})

test('defeat freezes the simulation and persists through reload', () => {
  const sim = fresh()
  sim.hub.hp = 1
  sim.spawn({ kind: 3, b: 0 })
  Object.assign(sim.g.monsters[0], { x: .4, y: .3 })
  advance(sim, 2)
  assert.ok(sim.g.lost)
  const resumed = load(sim)
  const before = resumed.save()
  resumed.wave()
  advance(resumed, 15)
  assert.equal(resumed.save(), before)
})
