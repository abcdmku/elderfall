import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game.js'
import { buildCell } from '../src/land.js'
import { B, tech } from '../src/catalog.js'
import { dist, index, tile } from '../src/world.js'

const dt = .05
const fresh = () => new Game(null, 72)
const resume = sim => new Game(JSON.parse(sim.save()))
const position = ({ x, y }) => ({ x, y })

function until(sim, event, ready, seconds = 30) {
  for (let i = 0; i < seconds / dt && !ready(); i++) sim.tick(dt)
  assert.ok(ready(), 'Timed out waiting for ' + event)
}

// Fixed landmarks on the keep model, independent of the pathfinder.
const doorway = { x: -.522, y: .875 }
const landing = { x: -.83, y: 1.525 }
const apron = { x: -1, y: 2 }

function checkKeep(p) {
  if (Math.max(Math.abs(p.x), Math.abs(p.y)) >= 2) return
  // The only walkable strip inside the keep footprint is the entrance stair.
  const [a, b] = p.y <= landing.y ? [doorway, landing] : [landing, apron]
  const t = (p.y - a.y) / (b.y - a.y)
  assert.ok(t >= 0 && t <= 1 && Math.abs(p.x - (a.x + t * (b.x - a.x))) < .02,
    'Porter cut through the keep at ' + p.x + ', ' + p.y)
}

test('first farm porter walks down the front steps, pauses for pickup and returns food through the gate', () => {
  const sim = fresh()
  const { g } = sim
  const farm = g.builds.find(b => b.id === 'farm')
  until(sim, 'first automatic dispatch', () => g.workers.length > 0, 8)
  const porter = g.workers[0]
  assert.equal(porter.num, farm.num)
  assert.equal(porter.mode, 'walk')
  assert.ok(dist(doorway, porter) <= 1.1 * dt)
  assert.ok(porter.path[0].h > .3)
  const steps = new Set()
  let peak = 0, stopped = 0, cargo, previousFood
  for (let i = 0; i < 30 / dt && g.workers.includes(porter); i++) {
    const previous = position(porter)
    const returning = porter.back
    assert.equal(g.made.food, 0, 'Food credited before reaching the keep')
    previousFood = g.stock.food
    sim.tick(dt)
    const speed = dist(previous, porter) / dt
    peak = Math.max(peak, speed)
    assert.ok(speed <= 1.1, 'Porter jumped or sprinted at ' + speed + ' tiles/s')
    checkKeep(porter)
    if (dist(porter, landing) < .05) steps.add(returning)
    if (!returning && porter.back) {
      assert.ok(dist(porter, farm) <= 1.5)
      cargo = { ...porter.cargo }
      assert.equal(cargo.food, B.farm.qty)
      assert.ok(cargo.grain > 0)
    } else if (returning && speed === 0) {
      assert.ok(dist(porter, farm) <= 1.5)
      stopped += dt
    }
  }
  assert.ok(!g.workers.includes(porter))
  assert.equal(steps.size, 2, 'Both directions must pass the stair landing')
  assert.ok(peak >= 1, 'Expected the road to increase walking speed')
  assert.ok(Math.abs(stopped - .65) <= dt + 1e-8, 'Pickup pause lasted ' + stopped + 's')
  assert.deepEqual(position(porter), doorway)
  assert.equal(g.made.food, cargo.food)
  assert.equal(g.stock.food, previousFood + cargo.food)
  assert.equal(g.stock.grain, cargo.grain)
})

// Put the claimed starter ore deposit behind a wall. For the enclosed case,
// close the remaining three sides and queue the job before opening the gate.
for (const enclosed of [false, true]) {
  test(enclosed ? 'an enclosed deposit waits for a gate, then uses it both ways'
    : 'a porter walks around the end of a wall in both directions', () => {
    const sim = fresh()
    const { g } = sim
    g.builds.find(b => b.id === 'farm').off = true
    for (let y = 0; y <= 4; y++) for (let x = 4; x <= 7; x++) {
      if (x === 4 || enclosed && (y === 0 || y === 4 || x === 7)) {
        if (g.roads[index(x, y)]) assert.equal(sim.unpave(x, y), '')
        sim.create('wall', x, y).plan = false
      }
    }
    sim.rebuild()
    const initial = g.stock.ironore
    assert.equal(sim.gather(sim.nodes.get(index(5, 2))), '')
    if (enclosed) {
      assert.deepEqual(sim.pathTo(5, 2), [])
      for (let i = 0; i < 5 / dt; i++) sim.tick(dt)
      assert.equal(g.stock.ironore, initial)
      assert.equal(g.workers.length, 0)
      assert.equal(g.orders.length, 1)
      sim.remove(sim.at.get(index(4, 2)), false)
      sim.create('gate', 4, 2).plan = false
      sim.rebuild()
    }
    until(sim, 'ore run', () => g.workers.length > 0, 2)
    const [w] = g.workers
    const crossings = new Set()
    for (let i = 0; i < 45 / dt && g.workers.includes(w); i++) {
      const previous = position(w)
      sim.tick(dt)
      assert.ok(dist(previous, w) <= 1.1 * dt)
      checkKeep(w)
      if (Math.abs(w.x - 4) < .49) {
        if (enclosed) assert.ok(Math.abs(w.y - 2) <= .5, 'Missed the gate')
        else assert.ok(w.y <= -.49 || w.y >= 4.49, 'Clipped a solid wall')
        if (Math.abs(w.x - 4) < .05) crossings.add(w.back)
      }
    }
    assert.equal(crossings.size, 2)
    assert.equal(g.stock.ironore, initial + 6)
    assert.equal(g.workers.length, 0)
  })
}

test('clicks on painted bends resolve to the path even across a tile corner', () => {
  const sim = fresh()
  for(const point of [{x:-4.45,y:1.53},{x:4.45,y:-.51},{x:2.46,y:.45}]){
    const {x,y}=buildCell(sim,point)
    assert.ok(!sim.g.roads[index(Math.round(point.x),Math.round(point.y))])
    assert.ok(sim.g.roads[index(x,y)])
    blockedWithoutCost(sim,'arrow',x,y)
  }
  for(const site of [{x:-4,y:-2},{x:4,y:-1},{x:0,y:3}]){
    assert.deepEqual(buildCell(sim,site),site)
    assert.equal(sim.issue('arrow',site.x,site.y),'')
  }
})

test('an in-flight delivery from a legacy save returns along the new steps exactly once', () => {
  const sim = fresh()
  const farm=sim.g.builds.find(b=>b.id==='farm')
  farm.off=true
  sim.g.workers=[{type:'haul',mode:'walk',num:farm.num,x:1,y:1,back:true,
    step:3,path:[index(3,3),index(2,2),index(1,1),index(0,0)],cargo:{food:6},cap:12}]
  const copy=resume(sim)
  const [worker]=copy.g.workers
  assert.deepEqual(position(worker.path.at(-1)),doorway)
  until(copy,'legacy delivery',()=>!copy.g.workers.length)
  assert.equal(copy.g.made.food,6)
})

function suppliedKingdom() {
  const sim = fresh()
  for (const id of Object.keys(tech)) sim.g.tech[id] = true
  for (const k of Object.keys(sim.g.stock)) sim.g.stock[k] = 200
  sim.rebuild()
  return sim
}

function blockedWithoutCost(sim, id, x, y) {
  const { g } = sim
  const before = { ...g.stock }
  const orders = g.orders.length
  const occupant = sim.at.get(index(x, y))
  assert.ok(sim.issue(id, x, y), id + ' preview allowed overlap')
  assert.ok(sim.place(id, x, y), id + ' overlapped the protected tile')
  assert.deepEqual(g.stock, before, id + ' charged for rejected placement')
  assert.equal(g.orders.length, orders)
  assert.equal(sim.at.get(index(x, y)), occupant)
}

test('road plans and finished roads reserve their tiles for every construction type across saves', () => {
  let sim = suppliedKingdom()
  // Establish that each choice is otherwise valid, including resource and
  // river requirements. Pave each distinct site only once.
  const sites = new Map()
  for (const id of Object.keys(B).filter(id => id !== 'nexus')) {
    const i = sim.claim.findIndex((claimed, i) => {
      if (!claimed || sim.g.roads[i]) return false
      const { x, y } = tile(i)
      return !sim.issue('road', x, y) && !sim.issue(id, x, y)
    })
    assert.notEqual(i, -1, 'No valid site for ' + id)
    if (!sites.has(i)) sites.set(i, [])
    sites.get(i).push(id)
  }
  for (const i of sites.keys()) {
    const { x, y } = tile(i)
    assert.equal(sim.place('road', x, y), '')
  }
  sim = resume(sim)
  for (const [i, ids] of sites) {
    const { x, y } = tile(i)
    assert.ok(sim.at.get(i).plan && !sim.g.roads[i])
    for (const id of ids) blockedWithoutCost(sim, id, x, y)
  }
  until(sim, 'all planned roads to be paved', () => [...sites.keys()].every(i => sim.g.roads[i]))
  sim = resume(sim)
  for (const [i, ids] of sites) {
    const { x, y } = tile(i)
    assert.ok(sim.g.roads[i] && !sim.at.has(i))
    for (const id of ids) blockedWithoutCost(sim, id, x, y)
    assert.equal(sim.unpave(x, y), '')
    for (const id of ids) assert.equal(sim.issue(id, x, y), '', id + ' remained blocked after unpaving')
  }
})

test('unpaving a starter road permits a conveyor, whose plan blocks crossing road orders', () => {
  let sim = suppliedKingdom()
  const i = index(2, 2)
  assert.ok(sim.g.roads[i])
  blockedWithoutCost(sim, 'belt', 2, 2)
  assert.equal(sim.unpave(2, 2), '')
  sim = resume(sim)
  assert.ok(!sim.g.roads[i])
  assert.equal(sim.place('belt', 2, 2), '')
  blockedWithoutCost(sim, 'road', 2, 2)
  until(sim, 'conveyor delivery', () => !sim.at.get(i).plan)
  blockedWithoutCost(sim, 'road', 2, 2)
})

test('the keep landing stays protected even when restoring a save without its road', () => {
  const sim = suppliedKingdom()
  const i = index(apron.x, apron.y)
  assert.ok(sim.g.roads[i])
  assert.ok(sim.unpave(apron.x, apron.y))
  assert.ok(sim.g.roads[i])
  const legacy = JSON.parse(sim.save())
  delete legacy.roads[i]
  const restored = new Game(legacy)
  for (const id of ['house', 'wall', 'gate', 'spikes', 'belt']) {
    blockedWithoutCost(restored, id, apron.x, apron.y)
  }
})

test('saving during pickup and partway home preserves the exact trip and credits one harvest', () => {
  const sim = fresh()
  until(sim, 'farm pickup', () => sim.g.workers[0]?.rest > 0)
  const copies = [resume(sim)]
  for (let i = 0; i < 8 / dt; i++) {
    if (i === 2 / dt) {
      const [w] = sim.g.workers
      assert.ok(w.back && w.rest <= 0 && w.cargo.food)
      copies.push(resume(sim))
    }
    sim.tick(dt)
    for (const copy of copies) {
      copy.tick(dt)
      assert.deepEqual(copy.g.workers, sim.g.workers)
      assert.deepEqual(copy.g.stock, sim.g.stock)
    }
  }
  assert.equal(sim.g.made.food, B.farm.qty)
  for (const copy of copies) assert.deepEqual(JSON.parse(copy.save()), JSON.parse(sim.save()))
})

test('an upgrade resumed in transit and during labor finishes once and emits one completion effect', () => {
  let sim = fresh()
  const house = sim.g.builds.find(b => b.id === 'house')
  const cost = sim.upgradeCost(house)
  const stock = { ...sim.g.stock }
  const crew = () => sim.g.workers.find(w => w.type === 'upgrade')
  sim.upgrade(house)
  until(sim, 'crew on the road', () => crew()?.walked > 2)
  sim = resume(sim)
  assert.deepEqual(crew().cargo, cost)
  until(sim, 'work on site', () => crew()?.labor > 0)
  const arrival = sim.g.time
  const worksite = position(crew())
  for (let i = 0; i < 10; i++) sim.tick(dt)
  sim = resume(sim)
  const b = sim.byId.get(house.num)
  const effects = new Set()
  for (let i = 0; i < 12 / dt; i++) {
    const working = b.upgrading
    if (working) {
      assert.equal(b.level, 1)
      assert.deepEqual(position(crew()), worksite)
    }
    sim.tick(dt)
    for (const effect of sim.fx) if (effect.k === 'upgrade') effects.add(effect)
    if (working && !b.upgrading) assert.ok(Math.abs(sim.g.time - arrival - 1.5) <= dt + 1e-8)
    assert.equal(effects.size, b.upgrading ? 0 : 1, 'Effect must fire once on completion')
    if (!b.upgrading && !crew()) break
  }
  assert.equal(effects.size, 1)
  const [effect] = effects
  assert.equal(effect.num, b.num)
  assert.equal(effect.level, 2)
  assert.equal(b.level, 2)
  assert.equal(b.hp, B.house.hp * 2)
  assert.ok(!crew() && !b.upgrading)
  for (const [k, n] of Object.entries(cost)) assert.equal(sim.g.stock[k], stock[k] - n)
})
