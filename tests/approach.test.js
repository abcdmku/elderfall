import test from 'node:test'
import assert from 'node:assert/strict'
import {Game} from '../src/game.js'
import {B} from '../src/catalog.js'
import {R,index} from '../src/world.js'

// Isolate movement by removing defending fire and random terrain.
function valley(){
  const s=new Game(null,42)
  s.g.builds=[s.hub]
  s.hub.off=true
  s.g.heroes=[]
  s.g.roads={}
  s.map.ground.fill(0)
  s.map.nodes=[]
  s.rebuild()
  return s
}
function attacker(s,p,kind=0){
  s.spawn({kind,b:0})
  return Object.assign(s.g.monsters.at(-1),p)
}
function advance(s,seconds){
  for(let t=0;t<Math.round(seconds*20);t++)s.tick(.05)
}

test('invasion paths share a cached terrain field and reach the Nexus on every seed tested',()=>{
  for(const seed of [0,1,42,97531]){
    const s=new Game(null,seed)
    for(const p of s.g.rifts){
      const path=s.approach(p)
      assert.equal(index(path[0].x,path[0].y),index(p.x,p.y))
      assert.deepEqual(path.at(-1),{x:0,y:0})
      assert.equal(path.length,new Set(path.map(q=>index(q.x,q.y))).size)
      assert.equal(path,s.approach(p))
    }
    const field=s.assaultMap
    s.rebuild()
    s.approach(s.g.rifts[1])
    assert.equal(field,s.assaultMap)
  }
})

test('ground units favor a nearby bridge, flyers keep heading straight, and a removed bridge changes the route',()=>{
  const s=valley(),p={x:10,y:0}
  for(let y=-R;y<=R;y++)s.map.ground[index(5,y)]=1
  s.g.roads[index(5,2)]=1
  const crossing=()=>s.approach(p).find(q=>q.x===5).y
  assert.equal(crossing(),2)
  const beast=attacker(s,p),flyer=attacker(s,p,4)
  advance(s,5.8)
  assert.equal(Math.round(beast.x),5)
  assert.equal(Math.round(beast.y),2)
  assert.equal(flyer.y,0)
  assert.ok(flyer.x<4)
  delete s.g.roads[index(5,2)]
  s.rebuild()
  assert.equal(crossing(),0)
})

test('a lone wall diverts foot troops but a long wall draws a breach attack',()=>{
  for(const length of [1,15]){
    const s=valley(),p={x:10,y:0}
    const walls=Array.from({length},(_,i)=>s.create('wall',5,i-Math.floor(length/2)))
    for(const w of walls)w.plan=false
    s.rebuild()
    const path=s.approach(p)
    const m=attacker(s,p)
    advance(s,14)
    if(length===1){
      assert.ok(path.some(q=>q.y!==0))
      assert.equal(walls[0].hp,B.wall.hp)
      assert.ok(s.hub.hp<B.nexus.hp)
    }else{
      assert.ok(path.every(q=>q.y===0))
      assert.ok(walls.some(w=>w.hp<B.wall.hp))
      assert.ok(m.x>5)
      assert.equal(s.hub.hp,B.nexus.hp)
    }
  }
})

test('a diagonal barrier cannot be bypassed through touching corners',()=>{
  const s=valley(),walls=[]
  for(let i=-4;i<=9;i++){
    const b=s.create('wall',i,9-i)
    b.plan=false
    walls.push(b)
  }
  s.rebuild()
  const m=attacker(s,{x:8,y:8})
  advance(s,16)
  assert.ok(walls.some(w=>w.hp<B.wall.hp))
  assert.ok(m.x+m.y>9)
  assert.equal(s.hub.hp,B.nexus.hp)
})

test('in-progress waypoints survive a save without persisting the routing cache',()=>{
  const s=new Game(null,97531)
  s.spawn({kind:0,b:4})
  advance(s,2)
  const copy=new Game(JSON.parse(s.save()))
  assert.equal(copy.assaultMap,undefined)
  advance(s,5)
  advance(copy,5)
  assert.deepEqual(JSON.parse(s.save()).monsters,JSON.parse(copy.save()).monsters)
})
