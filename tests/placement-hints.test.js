import test from 'node:test'
import assert from 'node:assert/strict'
import {Game} from '../src/game.js'

test('border placement points claim tools inward and other buildings toward expansion',()=>{
  const sim=new Game(null,42)
  const before=sim.save()
  for(const id of ['claim','watch','outpost','citadel']){
    const hint=sim.issue(id,7,0)
    assert.match(hint,/inside your border/i)
    assert.doesNotMatch(hint,/Claim Stone/i)
    assert.equal(sim.place(id,7,0),hint)
  }
  assert.match(sim.issue('house',7,0),/Claim Stone/)
  assert.equal(sim.save(),before)
  assert.equal(sim.place('claim',6,0),'')
})

test('placement explains the blocking tile or missing resource before spending anything',()=>{
  const sim=new Game(null,42)
  assert.match(sim.issue('claim',3,0),/Road/)
  assert.match(sim.issue('claim',0,0),/empty tile/)
  assert.match(sim.issue('lumber',3,1),/2½ tiles of Wood/)
  sim.g.stock.stone=15
  assert.match(sim.place('claim',6,0),/5 more Stone/)
  assert.equal(sim.g.stock.stone,15)
})
