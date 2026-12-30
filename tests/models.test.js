import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3} from 'three'
import {B} from '../src/catalog.js'
import {buildingModel} from '../src/valley.js'
import {woodland} from '../src/art/woods.js'
import {company} from '../src/art/company.js'
import {clip,frames,frameBuffer} from '../src/art/motion.js'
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


test('each animation keeps a fixed vertex count, finite positions and one instanced draw',()=>{
  const limit={villager:1200,builder:1200,sack:1200,ore:1200,u0:1200,golem:1200,sky:500,u11:500,
    u1:2100,u2:2100,u3:2100,u4:900,u5:1250,u6:1250,u7:1450,u8:1200,u9:1200,u10:2100}
  for(const [id,budget] of Object.entries(limit)){
    const actions=id==='golem'?['walk','idle']:/^u([1-9]|10)$/.test(id)?['walk','idle','attack']:['walk']
    for(const action of actions){
      const name=id+' '+action
      const asset=clip(id,action)
      const triangles=verify(asset,name,budget)
      assert.equal(asset,clip(id,action),name+' should reuse its baked motion')
      const data=asset.children[0].userData.atlas.image.data
      assert.ok(data.every(v=>(v&0x7c00)!==0x7c00),name+' half-float overflow')
      for(let j=1;j<frames;j++){
        const model=company(id,j*2*Math.PI/frames,action)
        assert.equal(verify(model,name,budget),triangles,name+' frame '+j)
      }
    }
  }
})

test('growing a crowd preserves the previous animation offsets',()=>{
  const mesh=clip('u4').children[0]
  frameBuffer(mesh.geometry,8)
  mesh.geometry.attributes.frame.setX(3,4.5)
  frameBuffer(mesh.geometry,16)
  assert.equal(mesh.geometry.attributes.frame.count,16)
  assert.equal(mesh.geometry.attributes.frame.getX(3),4.5)
})