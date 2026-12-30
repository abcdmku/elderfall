import { test } from 'node:test'
import assert from 'node:assert/strict'
import { View } from '../src/view.js'
import { Valley } from '../src/valley.js'
import { Group } from 'three'
import { Game } from '../src/game.js'
import { index } from '../src/world.js'

function scene(){
  const view=Object.create(View.prototype)
  Object.assign(view,{x:0,y:0,w:1440,h:900,z:1,sim:new Game(null,42),previous:new WeakMap(),valley:{picks:[]}})
  view.refresh()
  return view
}

test('interpolated motion never changes a save or sweeps a gate transfer across the map',()=>{
  const v=scene(),h=v.sim.g.heroes[0]
  v.alpha=.5
  const first=h.x
  v.beforeStep()
  h.x+=.1
  const state=v.sim.save()
  assert.equal(v.position(h).x,first+.05)
  assert.equal(v.sim.save(),state)
  v.beforeStep()
  h.x+=12
  assert.equal(v.position(h).x,h.x)
})

test('a nearby landmark cached for scouting cannot be inspected through fog',()=>{
  const v=scene(),p=v.sim.g.rifts[1],i=index(p.x,p.y)
  v.focus(p.x,p.y)
  v.valley.picks=[{data:{kind:'rift',p},o:p,height:1.75,width:2.2}]
  const at=v.ground(p.x,p.y)
  assert.equal(v.sim.seen[i],0)
  assert.equal(v.pick(...at).kind,'tile')
  v.sim.explore(p.x,p.y,1)
  assert.equal(v.pick(...at).p,p)
})

test('placing a tower next to the starting farm leaves the mill, sails and yard at full size',()=>{
  const v=scene(),sim=v.sim
  const fixed={reset(){},apply(){},put(id,x,h,y,angle,scale){
    if(id==='farm'||id==='arrow')this[id]={angle,scale}
  }}
  const valley={sim,fixed,extras:new Group(),render:{shadowMap:{}},scene:new Group(),ghosts:new Map()}
  const draw=()=>{
    Valley.prototype.populate.call(valley,v,5,5)
    const farm=valley.picks.find(p=>p.data.b?.id==='farm')
    const rotor=valley.rotors[0][1].parent
    return {...fixed.farm,sails:rotor.scale.x,width:farm.width,height:farm.height}
  }
  const original=draw()
  assert.equal(original.scale,1.12)
  assert.equal(original.sails,original.scale)
  Valley.prototype.preview.call(valley,{tool:'arrow'},{x:4,y:2})
  const ghost=valley.currentGhost
  assert.equal(sim.place('arrow',4,2),'')
  const tower=sim.at.get(index(4,2))
  assert.deepEqual(draw(),original)
  sim.finish(tower)
  assert.deepEqual(draw(),original)
  assert.deepEqual(fixed.arrow,{scale:ghost.scale.x,angle:ghost.rotation.y})
  sim.remove(tower,false)
  assert.deepEqual(draw(),original)
})

test('a doorway can be selected behind a tall tower',()=>{
  const v=scene(),s=v.sim
  const farm=s.at.get(index(3,3))
  const tower=s.create('arrow',3,4)
  s.rebuild()
  v.valley.picks=[farm,tower].map(b=>({data:{kind:'building',b},o:b,height:2,width:1}))
  assert.equal(v.pick(...v.ground(3,3)).b,farm)
  assert.equal(v.pick(...v.ground(3,4)).b,tower)
})
