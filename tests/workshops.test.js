import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game.js'
import { B } from '../src/catalog.js'

function setup(...ids) {
  const sim = new Game(null, 94)
  const buildings = ids.map((id, i) => sim.create(id, 2 + i, 1))
  for (const b of buildings) b.plan = false
  sim.rebuild()
  return [sim, ...buildings]
}
function advance(sim, seconds) {
  for (let i = 0; i < seconds * 20; i++) sim.tick(.05)
}
// A delivery can involve several trips. Stop on the first complete shipment,
// leaving the exact quantity and input accounting to the assertions below.
function awaitDelivery(sim, goods, seconds = 50) {
  const missing = () => Object.keys(goods).filter(k => sim.g.stock[k] < goods[k])
  for (let i = 0; i < seconds * 20 && missing().length; i++) sim.tick(.05)
  assert.deepEqual(missing(), [], 'Undelivered goods after ' + seconds + 's')
}

test('workshops count whole batches at the shop and in transit, then refill after spending', () => {
  const [sim, a, b] = setup('smelt', 'smelt')
  const initialOre = sim.g.stock.ironore
  sim.setTarget(a, 5)
  sim.setTarget(b, 5)
  sim.dispatch()
  assert.equal(sim.productionStatus(a), 'Supplies en route')
  assert.equal(sim.g.stock.ironore, initialOre - 8)
  assert.equal(sim.g.stock.ironingots, 0)
  assert.equal(sim.productionPlan().expected.ironingots, 8)
  const resumed = new Game(JSON.parse(sim.save()))
  const workshop = resumed.byId.get(a.num)
  assert.equal(resumed.target(workshop), 5)
  advance(resumed, 45)
  const stock = resumed.g.stock
  assert.equal(stock.ironingots, 8)
  assert.equal(stock.ironore, initialOre - 8)
  assert.equal(resumed.productionStatus(workshop), 'Target met')
  stock.ironingots -= 4
  awaitDelivery(resumed, { ironingots: 8 })
  advance(resumed, .5) // Allow another dispatch pass to catch duplicate orders.
  assert.equal(stock.ironingots, 8)
  assert.equal(stock.ironore, initialOre - 12)
  assert.equal(resumed.productionPlan().expected.ironingots, 8)
})

test('raised and unlimited targets apply only to the workshop that was changed', () => {
  const [sim, a, b] = setup('smelt', 'smelt')
  sim.setTarget(a, 4)
  sim.setTarget(b, 8)
  awaitDelivery(sim, { ironingots: 8 })
  assert.equal(sim.g.stock.ironingots, 8)
  assert.equal(sim.productionPlan().expected.ironingots, 8)
  sim.setTarget(b, 12)
  sim.dispatch()
  const order = sim.g.workers.find(w => w.cargo.ironore)
  assert.equal(order.num, b.num)
  assert.equal(order.cargo.ironore, 4)
  awaitDelivery(sim, { ironingots: 12 })
  assert.equal(sim.g.stock.ironingots, 12)
  assert.equal(sim.productionPlan().expected.ironingots, 12)
  sim.setTarget(b, null)
  const resumed = new Game(JSON.parse(sim.save()))
  assert.equal(resumed.target(resumed.byId.get(a.num)), 4)
  assert.equal(resumed.target(resumed.byId.get(b.num)), null)
  awaitDelivery(resumed, { ironingots: 16 })
  assert.ok(resumed.g.stock.ironingots > 12)
})

test('a faster producer cannot strand another workshop’s paid batch', () => {
  const [sim, slow, fast] = setup('smelt', 'smelt')
  sim.setTarget(slow, 4)
  sim.setTarget(fast, 12)
  fast.level = 3
  const initialOre = sim.g.stock.ironore
  advance(sim, 45)
  assert.equal(sim.g.stock.ironingots, 12)
  assert.equal(sim.g.stock.ironore, initialOre - 12)
  assert.equal(slow.store.ironore, 0)
  assert.equal(sim.productionStatus(fast), 'Target met')
})

test('the World Garden stops at one seed instead of consuming spare titan loot', () => {
  const [sim, garden] = setup('seed')
  for (const [k,n] of Object.entries(B.seed.input)) sim.g.stock[k] = 3*n
  assert.equal(sim.target(garden), 1)
  advance(sim, 90)
  assert.equal(sim.g.stock.worldseed, 1)
  for (const [k,n] of Object.entries(B.seed.input)) assert.equal(sim.g.stock[k], 2*n)
})

test('an older recipe can assemble a batch across deliveries of a shared input', () => {
  const [sim, mill, press] = setup('dust', 'press')
  sim.g.stock.manashards = 3
  assert.equal(sim.productionStatus(mill), 'Needs Mana Shards')
  sim.g.orders.push({ type:'gather', x:3, y:0, cargo:{manashards:1} })
  sim.dispatch()
  sim.dispatch()
  // Until the porter returns, the three shards are still available to the player.
  assert.equal(sim.g.stock.manashards, 3)
  awaitDelivery(sim, { crystaldust: 4 })
  assert.equal(sim.g.stock.crystaldust, 4)
  assert.equal(sim.g.stock.arcaneink, 0)
  assert.equal(sim.productionStatus(press), 'Needs Mana Shards')
  // No further shipments are coming, so the mill won't hoard these two shards.
  sim.g.stock.manashards = 2
  awaitDelivery(sim, { arcaneink: 6 })
  assert.equal(sim.g.stock.arcaneink, 6)
})

test('evenly contested materials feed both workshops before either buys a second batch', () => {
  const [sim, cell, rune] = setup('cells', 'plate')
  Object.assign(sim.g.stock, {steel:5, crystaldust:8, enchantedstone:4})
  sim.dispatch()
  const dispatched = id => sim.g.workers.find(w => w.num === id).cargo.steel
  assert.equal(dispatched(cell.num), 2)
  assert.equal(dispatched(rune.num), 3)
  awaitDelivery(sim, { manabatteries: 2, runicplates: 3 })
  assert.equal(sim.g.stock.manabatteries, 2)
  assert.equal(sim.g.stock.runicplates, 3)
})
