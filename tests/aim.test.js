import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {Game} from '../src/game.js'
import {GroundMarks} from '../src/ground.js'
import {landSteps} from '../src/land.js'
import {heroes} from '../src/catalog.js'
import {index} from '../src/world.js'

function fixture(){
  const sim=new Game(null,42), marks=new GroundMarks(new Scene())
  const view={sim,x:0,y:0,w:390,h:650,size:40,dy:25.2,position:o=>o}
  const rings=[]
  const circle=marks.circle.bind(marks)
  marks.circle=(target,r,...style)=>{
    rings.push({target,r})
    circle(target,r,...style)
  }
  return {sim,marks,view,rings}
}

test('touch aim shows an initial target, then follows the exact cast point and radius',()=>{
  const {sim,marks,view,rings}=fixture()
  const a={x:2.5,y:1,hp:100},b={x:-3.25,y:1,hp:100}
  sim.g.monsters.push(a,b)
  const before=sim.save()
  marks.draw(view,0,{tool:'spell0'})
  assert.deepEqual(rings[0],{target:a,r:3})
  assert.equal(rings.length,2)
  rings.length=0
  const p={x:.75,y:1}
  marks.draw(view,0,{tool:'spell1'},p)
  assert.deepEqual(rings[0],{target:p,r:4})
  assert.equal(rings.length,3)
  assert.equal(sim.save(),before)
  assert.ok(sim.cast(1,p.x,p.y))
  assert.deepEqual([a.freeze,b.freeze],[8,8])
})

test('Regrowth favours damaged buildings and scouting can cross an unexplored spell boundary',()=>{
  const {sim,marks,view,rings}=fixture()
  const farm=sim.g.builds.find(b=>b.id==='farm')
  farm.hp-=40
  marks.draw(view,0,{tool:'spell2'})
  assert.deepEqual(rings[0],{target:farm,r:4})
  const p={x:22.2,y:20.6}
  marks.draw(view,0,{tool:'spell2'},p)
  assert.equal(marks.fogTarget.scout,false)
  assert.equal(sim.cast(2,p.x,p.y),false)
  sim.g.weather=3
  sim.g.heroes[0].path[1]=2
  rings.length=0
  marks.draw(view,0,{tool:'hero0'},p)
  assert.equal(rings[0].r,heroes[0].range*.8+1.2)
  assert.deepEqual(rings.at(-1).target,{x:22,y:21})
  assert.equal(marks.fogTarget.scout,true)
  marks.draw(view,0,{tool:''})
  assert.equal(marks.fogTarget,null)
})

test('mana coverage has a single outer edge and shrinks when a relay is switched off',()=>{
  const {sim,marks,view}=fixture()
  const well=sim.g.builds.find(b=>b.id==='well')
  const depth=(x,y)=>marks.coverage[(y*landSteps-marks.top)*(marks.right-marks.left+1)+x*landSteps-marks.left]
  marks.draw(view,0,{tool:'',grid:true})
  assert.ok(depth(well.x,6)<0)
  assert.ok(depth(0,5)<0)
  well.off=true;sim.rebuild()
  marks.draw(view,0,{tool:'',grid:true})
  assert.ok(depth(well.x,6)>0)
  assert.equal(depth(0,5),0)
})

test('landscape defaults keep the four-tile radius above the dock',()=>{
  const {marks,view,rings}=fixture()
  Object.assign(view,{w:844,h:390})
  for(const tool of ['spell1','spell2']){
    rings.length=0
    marks.draw(view,0,{tool})
    const {target,r}=rings[0]
    assert.ok(view.h/2+(target.y+r)*view.dy<view.h-76)
  }
})

test('tile selection outlines the road, then pins only unexplored scouting goals',()=>{
  const {sim,marks,view}=fixture()
  const road={kind:'tile',x:1,y:2},hidden={kind:'tile',x:20,y:20}
  assert.ok(sim.g.roads[index(1,2)])
  marks.draw(view,0,{selected:road})
  assert.equal(marks.data.array[9],-2)
  assert.equal(marks.fogTarget,null)
  marks.draw(view,0,{selected:hidden})
  const pins=[]
  marks.fogMark=(_c,_view,p)=>pins.push(p)
  marks.onFog(null,view)
  assert.deepEqual(pins,[{x:20,y:20,inside:true,scout:true}])
  Object.assign(sim.g.heroes[0],{tx:20,ty:20})
  marks.draw(view,0,{})
  marks.onFog(null,view)
  assert.deepEqual(pins[1],pins[0])
  sim.seen[index(20,20)]=1
  marks.onFog(null,view)
  assert.equal(pins.length,2)
})

test('suggested claim site is a legal plot in reach of the selected deposit',()=>{
  const {sim,marks,view}=fixture()
  const plots=[]
  marks.patch=(x,y,kind)=>{if(kind===-2)plots.push({x,y})}
  const n={x:8,y:0}
  marks.draw(view,0,{selected:{kind:'node',n}})
  assert.equal(plots.length,1)
  const {x,y}=plots[0]
  assert.equal(sim.issue('claim',x,y),'')
  assert.ok(Math.hypot(x-n.x,y-n.y)<=5.5)
})
