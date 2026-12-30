import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, contains, quests } from '../src/game.js'
import { B, tech, biomes, names, heroes } from '../src/catalog.js'
import { index, tile, dist } from '../src/world.js'

// A scripted player, using only ordinary build, research, defense and
// progression commands. All materials must actually arrive at the Nexus.
test('a seeded kingdom can reclaim the continent from a fresh save', t => {
  let game = new Game(null, 42)
  let g = game.g
  let nextCast = 1
  function until(check, goal) {
    const end = g.time + 240
    while (!check()) {
      if (g.lost || g.time > end || g.won) {
        assert.fail(`Stalled at ${Math.round(g.time)}s: ${goal}\n` +
          JSON.stringify({ stock: g.stock, events: g.log.slice(0, 8), power: [game.supply,game.demand] }))
      }
      game.tick(.05)
      if (g.time >= nextCast) {
        nextCast++
        const threat = g.monsters.find(m => game.seen[index(Math.round(m.x), Math.round(m.y))])
        if (threat) {
          game.cast(0, threat.x, threat.y)
          game.cast(1, threat.x, threat.y)
        }
        const damaged = g.builds.find(b => b.hp < B[b.id].hp*b.level-80)
        if (damaged) game.cast(2, damaged.x, damaged.y)
      }
    }
  }
  function afford(cost) {
    until(() => contains(g.stock, cost), 'stock for ' + JSON.stringify(cost))
  }
  function place(id, target = game.hub, matches = () => true) {
    afford(B[id].cost)
    const site = g.seen.map(tile)
      .filter(p => game.claim[index(p.x,p.y)] && matches(p))
      .sort((a,b) => dist(a,target)-dist(b,target))
      .find(p => !game.issue(id, p.x, p.y))
    assert.ok(site, `No space for ${id}`)
    assert.equal(game.place(id, site.x, site.y), '')
    const building = game.at.get(index(site.x, site.y))
    until(() => !building.plan, id)
    return building
  }
  function build(...ids) {
    for (const id of ids) place(id)
  }
  function study(...ids) {
    for (const id of ids) {
      afford(tech[id].cost)
      game.study(id)
      assert.equal(g.study?.id, id)
      until(() => g.tech[id], tech[id].name)
    }
  }

  build('lumber','lumber','quarry','quarry','mine','farm','smelt','shard')
  study('mining','grid')
  build('lumber','herb','shard','smelt','academy','dust','arrow','ley')
  study('work','trade')
  // Leave a surplus after the automatic workshops take their inputs.
  build('mill','press','cart','forge','house','farm','herb','mine','smelt','dust')
  study('ritual','war','runes')
  build('enchant','potions','spell','stabilize','ley','spire')
  study('settle','court','automation')
  build('plate','cells','golem','forge','forge','rsteel','claim')
  study('wilds','rift','flight')
  build('reactor','sky','artifact')
  for (const id of [1,2]) {
    afford(heroes[id].cost)
    game.recruit(id)
  }
  assert.equal(g.heroes.length, 3)

  // Resume in the middle of the campaign, with freight in flight.
  assert.ok(g.workers.length)
  game = new Game(JSON.parse(game.save()))
  g = game.g
  const first = g.rifts[0]
  function huntTitan() {
    until(() => !g.hunt, 'titan hunt ready')
    // A titan or an incoming wave may have destroyed the forward claim.
    if (!game.claim[index(first.x,first.y)]) place('citadel',first)
    game.hunt(first)
    assert.ok(g.monsters.some(m => m.hunt))
  }
  t.diagnostic('First titan hunt at ' + Math.round(g.time) + 's')
  huntTitan()
  afford({ divinesparks: 2 })
  huntTitan()
  afford({ divinesparks: 4 })

  for (const p of g.rifts) {
    // Secure the remote frontier with citadels. Cheap claim stones
    // close to an active portal can be overrun before it is sealed.
    for (let i=0; i<6 && !game.claim[index(p.x,p.y)]; i++) {
      place(i === 0 ? 'claim' : 'citadel',p)
    }
    assert.ok(game.claim[index(p.x,p.y)], 'Claim ' + biomes[p.b][0])
    if (p.b) place('camp', game.hub, q => game.region(q.x,q.y) === p.b)
    until(() => !game.canSeal(p), 'seal ' + biomes[p.b][0])
    game.seal(p)
    assert.equal(p.sealed,true)
  }
  t.diagnostic('Final rift sealed at ' + Math.round(g.time) + 's')

  study('world')
  build('core')
  const garden = place('seed')
  afford({ worldseed: 1 })
  until(() => !g.monsters.length && !g.active, 'final attackers')
  assert.equal(game.count,8)
  assert.ok(g.waves > 0)
  for (const k in names) assert.ok(g.made[k] > 0, 'Delivered ' + names[k])
  t.diagnostic('World Seed delivered at ' + Math.round(g.time) + 's')

  // Sealing every rift must not lock the player out of further titan
  // rewards. Spend four more sparks on the optional legendary defenses.
  game.remove(garden,true)
  study('death','legend')
  for (const towers of [['storm','phoenix'], ['sentinel','tree']]) {
    huntTitan()
    assert.ok(g.monsters.some(m => m.hunt))
    build(...towers)
  }
  study(...Object.keys(tech).filter(id => id.startsWith('bio')))
  assert.deepEqual(Object.keys(g.tech).sort(), Object.keys(tech).sort())
  assert.equal(g.won,false)
  const seeds = g.stock.worldseed
  game.restore()
  assert.equal(g.won,true)
  assert.equal(g.stock.worldseed,seeds-1)
  assert.equal(new Set(g.done).size,quests.length)
  assert.ok(game.claim.every(Boolean))
  const completed = new Game(JSON.parse(game.save()))
  assert.equal(completed.g.won,true)
  assert.deepEqual(completed.g.done,g.done)
  assert.ok(completed.claim.every(Boolean))
  t.diagnostic(`Victory after ${Math.round(g.time)}s, ${g.waves} waves and ${g.kills} kills`)
})
