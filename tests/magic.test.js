import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {Game} from '../src/game.js'
import {Magic} from '../src/art/magic.js'

test('a saved meteor strikes once at the end of its flight and respects its radius',()=>{
  const sim=new Game(null,42)
  sim.g.heroes=[]
  sim.hub.cd=5
  for(const x of [3,6.1]){
    sim.spawn({kind:3,b:0,entry:{x,y:0}})
    const m=sim.g.monsters.at(-1)
    m.hp=m.max=500
    m.freeze=2
  }
  assert.ok(sim.cast(0,3,0))
  assert.equal(sim.g.mana,70)
  assert.equal(sim.cast(0,3,0),false)
  sim.tick(.05)
  sim.tick(.05)
  const resumed=new Game(JSON.parse(sim.save()))
  for(const game of [sim,resumed]){
    game.tick(.05)
    game.tick(.05)
    const health=()=>game.g.monsters.map(m=>m.hp)
    assert.deepEqual(health(),[500,500])
    game.tick(.05)
    assert.deepEqual(health(),[340,500])
    assert.equal(game.g.fireball,undefined)
    assert.ok(game.fx.some(f=>f.k==='fire'))
    game.tick(.05)
    assert.deepEqual(health(),[340,500])
  }
  assert.deepEqual(JSON.parse(resumed.save()),JSON.parse(sim.save()))
})

test('spells render through one finite, bounded batch even with thousands of shots',()=>{
  const sim=new Game(null,42),scene=new Scene(),fx=new Magic(scene)
  const view={sim,x:0,y:0,rise:Math.sqrt(1-.63**2),pitch:.63,position:p=>p}
  const draw=()=>{
    fx.draw(view,sim.g.time,15,15,[])
    assert.equal(scene.children.length,1)
    assert.ok(fx.mesh.visible&&fx.i>0&&fx.i<=fx.idx.count&&fx.n<=fx.buf.count)
    assert.ok(fx.buf.array.subarray(0,fx.n*fx.buf.stride).every(Number.isFinite))
    assert.ok(fx.idx.array.subarray(0,fx.i).every(i=>i<fx.n))
  }
  sim.hub.hp-=400
  sim.spawn({kind:3,b:0,entry:{x:3,y:0}})
  assert.ok(sim.cast(1,3,0))
  assert.equal(sim.g.monsters[0].freeze,8)
  assert.ok(sim.cast(2,0,0))
  assert.deepEqual(sim.fx.find(f=>f.k==='heal').targets.map(b=>b.num),[sim.hub.num])
  assert.ok(sim.cast(0,3,0))
  for(let i=0;i<25;i++){
    draw()
    sim.tick(.05)
  }
  for(let i=0;i<3000;i++){
    sim.g.shots.push({magic:true,kind:i%2?'mage':'spire',level:1,x:1,y:0,tx:3,ty:0,ox:0,oy:0})
  }
  draw()
  sim.g.shots=[]
  sim.fx=[]
  sim.g.monsters=[]
  fx.draw(view,sim.g.time,15,15,[])
  assert.equal(fx.mesh.visible,false)
})
