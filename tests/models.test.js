import {test} from 'node:test'
import assert from 'node:assert/strict'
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
  const ids=['villager','sack','ore','golem','sky',...Array.from({length:12},(_,i)=>'u'+i)]
  for(const id of ids)for(let j=0;j<8;j++)verify(company(id,j*Math.PI/4),id,650)
})
