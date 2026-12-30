import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game.js'
import { advanceHero } from '../src/hero-route.js'
import { dist, index } from '../src/world.js'

function move(sim,x,y,tx,ty){
  return Object.assign(sim.g.heroes[0],{x,y,tx,ty})
}
function follow(sim,h,ticks=240){
  const steps=[]
  for(let t=0;t<ticks&&(h.x!==h.tx||h.y!==h.ty);t++){
    const before={x:h.x,y:h.y}
    advanceHero(sim,h,.05)
    assert.ok(dist(before,h)<=.135001,'no teleporting between lanes')
    steps.push({x:h.x,y:h.y})
  }
  return steps
}
function build(sim,id,x,y){
  const b=sim.create(id,x,y)
  b.plan=false
  return b
}

test('scouts go around the keep and stop outside an occupied destination',()=>{
  const sim=new Game(null,404)
  const h=move(sim,-4,0,4,0)
  const path=follow(sim,h)
  assert.ok(path.every(p=>Math.abs(p.x)>=2||Math.abs(p.y)>=2))
  assert.deepEqual(path.at(-1),{x:4,y:0})
  h.tx=3;h.ty=3
  const farm=sim.at.get(index(3,3))
  const approach=follow(sim,h)
  assert.ok(approach.every(p=>Math.max(Math.abs(p.x-3),Math.abs(p.y-3))>=1))
  assert.equal(dist(approach.at(-1),farm),1)
  assert.equal(h.x,h.tx)
  assert.equal(h.y,h.ty)
})

test('a wall built during a command diverts a hero through its gate',()=>{
  const sim=new Game(null,404),h=move(sim,5,0,12,0)
  follow(sim,h,4)
  for(let y=-4;y<=4;y++)build(sim,y===2?'gate':'wall',8,y)
  sim.rebuild()
  const path=follow(sim,h)
  assert.ok(path.some(p=>Math.abs(p.x-8)<.14&&Math.abs(p.y-2)<.14))
  assert.ok(path.every(p=>Math.abs(p.x-8)>.25||Math.abs(p.y-2)<.75))
  assert.deepEqual(path.at(-1),{x:12,y:0})
})

test('walking heroes cannot pass through an unbroken enclosure',()=>{
  const sim=new Game(null,404),h=move(sim,5,0,10,0)
  for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){
    if(Math.max(Math.abs(dx),Math.abs(dy))===2)build(sim,'wall',10+dx,dy)
  }
  sim.rebuild()
  const path=follow(sim,h)
  assert.ok(path.every(p=>Math.max(Math.abs(p.x-10),Math.abs(p.y))>2))
  assert.deepEqual(path.at(-1),{x:7.5,y:0})
})

test('a saved scout continues exploring and can receive a new order mid-route',()=>{
  const sim=new Game(null,404),h=sim.g.heroes[0]
  h.tx=22;h.ty=0
  follow(sim,h,40)
  const resumed=new Game(JSON.parse(sim.save())),scout=resumed.g.heroes[0]
  assert.equal(resumed.seen[index(22,0)],0)
  follow(resumed,scout,160)
  assert.equal(resumed.seen[index(22,0)],1)
  assert.equal(resumed.claim[index(22,0)],0)
  assert.equal(scout.x,22)
  scout.tx=4
  follow(resumed,scout,15)
  scout.ty=-7;scout.tx=24
  assert.deepEqual(follow(resumed,scout).at(-1),{x:24,y:-7})
})
