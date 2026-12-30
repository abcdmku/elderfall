import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3} from 'three'
import {B} from '../src/catalog.js'
import {buildingModel} from '../src/valley.js'
import {woodland} from '../src/art/woods.js'
import {company} from '../src/art/company.js'
import {rift} from '../src/art/rift.js'

function verify(model,label,limit,draws=1){
  let meshes=0,triangles=0
  model.traverse(o=>{
    if(!o.isMesh)return
    meshes++
    const {attributes,index}=o.geometry
    for(const key of ['position','normal','color']){
      const attr=attributes[key]
      assert.ok(attr && attr.count===attributes.position.count,label+' '+key)
      assert.ok(attr.array.every(Number.isFinite),label+' nonfinite '+key)
    }
    triangles+=(index?.count??attributes.position.count)/3
  })
  assert.ok(meshes>0 && meshes<=draws,label+' meshes '+meshes)
  assert.ok(triangles>0 && triangles<=limit,label+' triangles '+triangles)
  return triangles
}

test('all placeable models respect the rendering budget and are reused',()=>{
  for(const id of Object.keys(B)){
    if(id==='road')continue // roads are painted onto terrain
    const asset=buildingModel(id)
    assert.equal(buildingModel(id),asset)
    verify(asset,id,id==='nexus'?45000:6000,id==='farm'?2:1)
  }
  assert.equal(buildingModel('shard').name,'shard')
  assert.ok(buildingModel('farm').getObjectByName('sails'))
  verify(rift(),'rift',4000)
})

test('each upgrade has distinct, cached geometry within the building footprint and draw budget',()=>{
  for(const id of Object.keys(B)){
    if(id==='nexus'||id==='road')continue // fixed capital and terrain paint
    const counts=new Set()
    for(const level of [1,2,3]){
      const label=id+' level '+level
      const model=buildingModel(id,level)
      assert.ok(model===buildingModel(id,level),label+' not cached')
      if(level===1)assert.ok(model===buildingModel(id),label+' differs from default')
      // The farm includes an independently animated windmill and a wider field.
      const farm=id==='farm'
      const triangles=verify(model,label,farm&&level>1?7000:6000,farm?2:1)
      assert.ok(!counts.has(triangles),label+' repeats an earlier triangle count of '+triangles)
      counts.add(triangles)
      const {min,max}=new Box3().setFromObject(model,true)
      const reach=farm?1.35:1
      for(const axis of ['x','z']){
        assert.ok(min[axis]<0&&max[axis]>0&&min[axis]>=-reach&&max[axis]<=reach,
          label+' outside '+axis+' footprint')
      }
      assert.ok(min.y>=-.7&&min.y<=.01&&max.y>.08&&max.y<4,label+' outside vertical bounds')
    }
  }
})

test('distant woodland keeps all variants and costs under half the triangles',()=>{
  let near=0,far=0
  for(const kind of ['oak','fir','gold','brush','snag','rock','stone','iron','berries','shard','relic']){
    for(let i=0;i<4;i++){
      near+=verify(woodland(kind,i),kind,3000)
      far+=verify(woodland(kind,i,true),kind,1400)
    }
  }
  assert.ok(far<near/2)
})

test('each unit animation pose fits in a single instanced draw',()=>{
  const ids=['villager','builder','sack','ore','golem','sky',...Array.from({length:12},(_,i)=>'u'+i)]
  for(const id of ids)for(let j=0;j<8;j++)verify(company(id,j*Math.PI/4),id,650)
})
