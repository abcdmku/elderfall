import test from 'node:test'
import assert from 'node:assert/strict'
import {Game} from '../src/game.js'
import {index,dist} from '../src/world.js'

function advance(sim,seconds){
  for(let i=0;i<Math.round(seconds*20);i++)sim.tick(.05)
}

test('two scouts enter the eastern road before wave one and the keep can defend itself',()=>{
  for(const seed of [0,42,875420]){
    const sim=new Game(null,seed),{g}=sim
    const initialHP=g.builds.map(b=>b.hp)
    advance(sim,4.3)
    assert.equal(g.monsters.length,0)
    advance(sim,.2)
    assert.equal(g.monsters.length,1)
    const first=g.monsters[0]
    const entry=sim.fx.find(e=>e.k==='emerge')
    assert.ok(entry&&entry.x>3&&entry.x<4&&entry.y===0)
    assert.ok(first.patrol&&dist(first,entry)<.2)
    advance(sim,.5)
    assert.ok(first.x<entry.x-.4&&first.hp>0&&first.hp<first.max)
    advance(sim,.7)
    assert.equal(g.monsters.length,2)
    assert.ok(g.monsters[1].patrol&&g.monsters[1].x>first.x)
    advance(sim,4.3)
    assert.equal(g.kills,2)
    assert.equal(g.heroes[0].xp,10)
    assert.deepEqual(g.builds.map(b=>b.hp),initialHP)
    assert.equal(g.active,false)
    assert.equal(g.wave,0)
    assert.ok(Math.abs(g.wait-140)<1e-6)
  }
})

test('saving between scouts keeps the next arrival without repeating the first',()=>{
  const sim=new Game(null,23)
  advance(sim,5)
  const resumed=new Game(JSON.parse(sim.save()))
  for(const game of [sim,resumed])advance(game,1)
  assert.equal(resumed.g.kills+resumed.g.monsters.length,2)
  assert.deepEqual(JSON.parse(resumed.save()),JSON.parse(sim.save()))
})

test('opening scouts respect a sealed portal and do not materialize inside a replaced road',()=>{
  const sealed=new Game(null,23)
  sealed.g.rifts[0].sealed=true
  advance(sealed,7)
  assert.equal(sealed.g.kills+sealed.g.monsters.length,0)

  const sim=new Game(null,23)
  delete sim.g.roads[index(4,0)]
  sim.create('wall',4,0).plan=false
  sim.rebuild()
  advance(sim,4.5)
  assert.equal(sim.g.monsters.length,1)
  assert.ok(dist(sim.g.monsters[0],sim.g.rifts[0])<1)
})
