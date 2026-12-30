import * as T from 'three'
import {keep} from './art/keep.js'
import {rift} from './art/rift.js'
import {hamlet} from './art/hamlet.js'
import {woodland} from './art/woods.js'
import {workshop} from './art/workshop.js'
import {WALK_STRIDE,stride as strides} from './art/company.js'
import {clip,frameBuffer} from './art/motion.js'
import {riverScene,bridge} from './art/river.js'
import {Landscapes,elevation,walkingY} from './land.js'
import {hash,index,inside,river,tile,W} from './world.js'
import {B,heroes} from './catalog.js'
import {Surface} from './finish.js'
import {GroundMarks} from './ground.js'
import {upgradeSeconds} from './freight.js'

// Cadences measured from Corealm's Mage, Warrior and Rogue idle loops
// and the rime wolf, ghoul, golem, hellkite and mole animation library.
const heroIdle=[1.667,1.333,1.333],foeIdle=[6.967,7.317,4.65,2.55,1.333,4.65,2.55]
const heroRecover=[.43,.37,.25],foeRecover=[.28,.33,.42,.48,.32,.34,.6]
const models=new Map()
const homes=new Set(['house','farm','lumber','quarry','mine','store','herb','hunt','orchard','fish','camp','bake','mill'])
const treeTypes=new Set(['fir','gold','oak','snag','rock','brush','stone','iron','shard','berries','relic'])
const tau=2*Math.PI
const transform=new T.Object3D()
const tone=new T.Color()
const use=(key,make)=>{
 if(!models.has(key)){
   const a=make()
   a.updateMatrixWorld(true)
   a.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true}})
   models.set(key,a)
 }
 return models.get(key)
}
function tuft(){
 const p=[],colors=[]
 for(let i=0;i<15;i++){
   let x=hash(i,31)*.28,z=hash(i,42)*.23,y=.07+hash(i,81)*.12
   p.push(x-.016,0,z,x+.016,0,z,x+hash(i,12)*.09-.045,y,z-.04)
   let c=new T.Color([0x9d9d4b,0x5f7d39,0x99b354,0xbcc859,0x7b953f][i%5])
   for(let j=0;j<3;j++)colors.push(c.r,c.g,c.b)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 return new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
}
function groundShadow(){
 const plane=new T.PlaneGeometry(.69,.42).rotateX(-Math.PI*.5)
 const data=new Uint8Array(32*32*4)
 for(let u=0;u<32;u++)for(let v=0;v<32;v++){
   const k=(v*32+u)*4
   data[k]=data[k+1]=data[k+2]=255
   data[k+3]=151*Math.max(0,1-((u-15.5)**2+(v-15.5)**2)/255)**2
 }
 const map=new T.DataTexture(data,32,32)
 map.magFilter=T.LinearFilter;map.needsUpdate=true
 return new T.Mesh(plane,new T.MeshBasicMaterial({color:0x211c26,map,transparent:true,depthWrite:false}))
}
function prefab(id,v=0){
 return use(id+':'+v,()=>{
   if(id==='shade')return groundShadow()
   if(id==='grass')return tuft()
   if(treeTypes.has(id))return woodland(id,v&3,v>=4)
   if(id==='shardMine')return workshop('shard',v+1)
   if(id==='bridge')return bridge()
   if(id==='nexus')return keep()
   if(id==='rift')return rift()
   if(homes.has(id)||id==='cart'||id==='golem'||id==='sky')return hamlet(id,v+1)
   return workshop(id,v+1)
 })
}
const buildingKey=id=>id==='shard'?'shardMine':id
export const buildingModel=(id,level=1)=>prefab(buildingKey(id),level-1)
const roofs=new WeakMap()
function roofHeight(id,level){
 const model=buildingModel(id,level)
 if(!roofs.has(model))roofs.set(model,new T.Box3().setFromObject(model).max.y)
 return roofs.get(model)
}
const footprints=new Map()
// An isolated farm can spread out into the meadow. Abutting yards need to
// fit inside the road grid, including their outside sheds and loading docks.
export function buildingScale(sim,id,x,y){
 if(id==='nexus'||id==='wall'||id==='gate'||B[id].line)return 1
 let adjacent=false
 for(let k=-1;k<=1;k++)for(let j=-1;j<=1;j++){
   if((!j&&!k)||!inside(x+j,y+k))continue
   const b=sim.at.get(index(x+j,y+k))
   if(b&&b.id!=='road'&&b.id!=='wire'&&b.id!=='belt')adjacent=true
 }
 if(!adjacent)return id==='farm'?1.12:1
 if(!footprints.has(id)){
   const size=new T.Box3().setFromObject(buildingModel(id)).getSize(new T.Vector3())
   footprints.set(id,Math.min(.91,1/Math.max(size.x,size.z)))
 }
 return footprints.get(id)
}
// Reuse mesh buffers for every copy of a material and model. A moving
// army updates transforms only, without rebuilding its individual meshes.
class Instances {
 constructor(scene,dynamic=false){this.scene=scene;this.dynamic=dynamic;this.list=new Map()}
 reset(){for(const batch of this.list.values())batch.count=0}
 put(asset,x,y,z,angle=0,scale=1,tint=0xffffff,phase=0,action='walk'){
   const animated=this.dynamic&&asset!=='shade'
   const group=animated?clip(asset,action):prefab(asset,phase)
   transform.position.set(x,y,z)
   transform.rotation.set(0,angle,0)
   transform.scale.setScalar(scale)
   transform.updateMatrix()
   group.traverse(o=>{
     if(!o.isMesh||o.name==='sails')return
     let mesh=this.list.get(o)
     if(!mesh||mesh.count>=mesh.instanceMatrix.count){
       const prev=mesh
       const cap=prev?prev.count*2:8
       if(animated)frameBuffer(o.geometry,cap)
       mesh=new T.InstancedMesh(o.geometry,o.material,cap)
       mesh.frustumCulled=false
       mesh.count=0;mesh.castShadow=asset!=='grass'&&asset!=='brush';mesh.receiveShadow=true
       if(this.dynamic){mesh.layers.set(1);mesh.castShadow=false}
       this.scene.add(mesh)
       this.list.set(o,mesh)
       if(prev){
         mesh.count=prev.count
         mesh.instanceMatrix.array.set(prev.instanceMatrix.array)
         mesh.setColorAt(0,tone)
         mesh.instanceColor.array.set(prev.instanceColor.array)
         this.scene.remove(prev);prev.dispose()
       }
     }
     if(animated)mesh.geometry.attributes.frame.setX(mesh.count,phase)
     mesh.setMatrixAt(mesh.count,this.mtx.multiplyMatrices(transform.matrix,o.matrixWorld))
     mesh.setColorAt(mesh.count++,tone.setHex(tint))
   })
 }
 mtx=new T.Matrix4()
 apply(){
   for(let mesh of this.list.values()){
     mesh.visible=mesh.count>0
     if(!mesh.visible)continue
     mesh.instanceMatrix.needsUpdate=true
     mesh.instanceColor.needsUpdate=true
     const frame=mesh.geometry.attributes.frame
     if(frame){
       frame.clearUpdateRanges();frame.addUpdateRange(0,mesh.count);frame.needsUpdate=true
     }
   }
 }
}
export class Valley{
 facing=new WeakMap()
 constructor(el){
   this.render=new T.WebGLRenderer({canvas:el,alpha:false,antialias:true,powerPreference:'high-performance'})
   const gl=this.render.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
   this.software=!!(ext&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)))
   this.render.setClearColor(0x182a2a)
   this.render.shadowMap.enabled=true;this.render.shadowMap.type=T.PCFSoftShadowMap
   this.render.shadowMap.autoUpdate=false
   this.surface=new Surface(this.render)
   this.scene=new T.Scene()
   this.marks=new GroundMarks(this.scene)
   this.cam=new T.OrthographicCamera(-10,10,6,-6,.1,180)
   this.sun=new T.DirectionalLight(0xffedcd,2.42)
   this.sun.castShadow=true
   let shadow=this.sun.shadow
   let size=this.software?1536:3072
   shadow.mapSize.set(size,size);shadow.normalBias=.013;shadow.bias=-.0002
   shadow.camera.far=124
   const sky=new T.HemisphereLight(0xe3efff,0x93849f,1.68)
   sky.layers.enable(1);this.sun.layers.enable(1)
   this.scene.add(sky,this.sun,this.sun.target)
   this.fixed=new Instances(this.scene)
   this.moving=new Instances(this.scene,true)
   this.extras=new T.Group()
   this.scene.add(this.extras)
   this.ghosts=new Map()
 }
 resize(w,h,dpr){
   this.render.setPixelRatio(Math.min(dpr,this.software?1:1.6,Math.sqrt(5100000/(w*h))));this.render.setSize(w,h,false)
   this.ref=null
 }
 init(sim){
   this.sim=sim;this.ref=null
   this.land?.dispose()
   if(this.water){
     this.scene.remove(this.water)
     this.water.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose()}})
   }
   this.water=riverScene(sim.g.seed);this.scene.add(this.water)
   this.water.traverse(m=>{if(m.isMesh&&!m.castShadow)m.layers.set(1)})
   this.land=new Landscapes(this.scene,sim)
 }
 populate(view,rx,rz){
   let {sim:S}=this,g=S.g,seed=g.seed
   const F=this.fixed
   F.reset()
   this.extras.clear();this.rotors=[];this.picks=[];this.fissures=[]
   let x0=Math.floor(view.x-rx),x1=Math.ceil(view.x+rx)
   let z0=Math.floor(view.y-rz),z1=Math.ceil(view.y+rz)
   const near=o=>o.x>=x0&&o.x<=x1&&o.y>=z0&&o.y<=z1
   const Y=(x,z)=>elevation(x,z,seed)
   const rand=(x,z)=>hash(x,z,seed)
   const far=view.size<45
   // Cache a scout's surroundings beyond the fog boundary. New discoveries
   // generally change just the visibility mask, without a shadow-map pass.
   const scouts=g.heroes.map(h=>({x:h.x,z:h.y}))
   this.scouts=scouts
   const prepared=(x,z)=>S.seen[index(x,z)]||scouts.some(h=>(x-h.x)**2+(z-h.z)**2<100)
   function plant(id,x,z,s,v,a,tint=0xffffff){
     F.put(id,x,Y(x,z)-.02,z,a,s,tint,far&&id!=='grass'?v+4:v)
   }
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
     const i=index(x,z)
     if(!inside(x,z)||!prepared(x,z))continue
     let bank=Math.abs(x-river(z,seed))
     const n=S.nodes.get(i),a=rand(x,z),varn=Math.floor(rand(z+12,x)*4)
     if(bank<1.09||S.at.has(i)||g.roads[i])continue
     const zone=S.region(x,z)
     const blight=g.rifts.some(p=>!p.sealed&&(x-p.x)**2+(z-p.y)**2<7)
     if(n){
       const wood=n.k==='wood'
       let id=({stone:'stone',ironore:'iron',manashards:'shard',herbs:'berries',ancientrelics:'relic',livingwood:'oak',grain:'brush',soulcrystals:'shard',dragonsteel:'iron',voidessence:'snag',primordialessence:'rock'})[n.k]||'stone'
       let size=wood?.84+.58*a:.78+.23*a
       if(wood){
         const autumn=(x<-3&&z<-3||x>4&&z>3||x<-4&&z>3||z<-6&&x<0)
         id=blight||zone===3||zone===6||zone===4&&a<.75?'snag':zone===5?'fir':zone===1?'oak':autumn&&a<.54?'gold':a<.77?'fir':'oak'
         const obscures=S.at.has(i-W)||S.at.has(i-2*W)||[i-W,i-2*W].some(j=>S.nodes.has(j)&&S.nodes.get(j).k!=='wood')
         if(obscures)size*=.55
         if(!obscures&&a>.32&&bank>1.65)plant(id==='snag'?'snag':'fir',x+.41,z-.42,.5+a*.28,(varn+2)%4,a*tau)
       }
       plant(id,x+(a-.5)*.47,z+(rand(z,x)-.5)*.58,size,varn,a*3.76,wood?[0xffffff,0xcaedf0,0xbcefff,0xd49e76,0xbada9d,0xc2e6ff,0xa398bd,0xffdbc6][zone]:0xffffff)
       this.picks.push({data:{kind:'node',n},o:n,y:Y(x,z),height:wood?size*1.82:.72,width:wood?Math.min(size,1):1})
     }else if(blight&&a>.75)plant('snag',x,z,.6+a*.4,varn,a*5)
     else if((z< -6||z>6||Math.abs(x)>8)&&a<.66&&!blight&&zone===0){
       const k=rand(x+7,z)
       plant(k<.64?'fir':k<.82?'oak':'gold',x+.8*(a-.3),z-.32,.62+rand(x+2,z+15)*.72,varn,tau*k)
     }
     else if(a<.29&&Math.hypot(x,z)>1.92){
       if(zone===3||zone===6)plant('rock',x,z,.5+a*2,varn,a*13,zone===6?0x806885:0xcd906f)
       else if(zone===7&&a<.11)plant('relic',x,z,1+a*4,varn,a*21)
       else if(zone===5)plant('rock',x,z,.77+a*2,varn,a*13,0xe1f2ff)
       else plant('brush',x+.17,z-.18,.64+rand(x-1,z)*.46,varn,a*32)
     }
     if(!far&&!blight&&zone!==3&&zone!==6&&zone!==5){
       for(let j=0;j<4;j++){
         const ax=x+rand(x*4+j,z+17)-.5,bz=z+rand(z*4+j,x+19)-.5
         plant('grass',ax,bz,.42+rand(j+x,z)*.63,0,a*3)
       }
     }
   }
   for(let z=z0;z<=z1;z++){
    if(z< -48||z>48)continue
    const cx=river(z,seed)
    if(cx<x0-2||cx>x1+2)continue
    let isBridge=Math.abs(z-2)<1||g.roads[index(Math.round(cx),z)]
    if(isBridge){F.put('bridge',cx,0,z);continue}
    for(let side of [-1,1])for(let t=0;t<7;t++){
      let bz=z+(t-3)*.14,dx=rand(z*15+t,side),ax=river(bz,seed)+side*(.92+rand(t+53,z*side)*.52)
      if(!prepared(Math.round(ax),Math.round(bz)))continue
      const scale=(.16+.83*dx**2)*(z>4.7?1.76:1)
      if(t%3!==1||z>4)plant('rock',ax,bz,scale,t%4,dx*tau)
      if(dx>.38)plant('brush',ax+side*.18,bz,.51+dx*.56,t%4,dx*2)
      if(t%2===0)plant('grass',ax+side*.22,bz,1+dx*1.12,0,dx)
    }
   }
   for(let p of g.rifts)if(near(p)&&prepared(p.x,p.y)){
     if(p.sealed)plant('gold',p.x,p.y,1.15,2,.41)
     else{
       F.put('rift',p.x,Y(p.x,p.y),p.y,-.18)
       this.fissures.push(p)
       for(let j=0;j<2;j++)plant('snag',p.x+(j?1:-1)*1.35,p.y-.71,.81,j,j)
     }
     this.picks.push({data:{kind:'rift',p},o:p,y:Y(p.x,p.y),width:2.2,height:1.75})
   }
   for(let b of g.builds)if(near(b)){
     const id=b.id,i=index(b.x,b.y),y=Y(b.x,b.y)
     const scale=buildingScale(S,id,b.x,b.y)
     const angle=id==='wall'||id==='gate'?(S.at.get(i-W)?.id==='wall'||S.at.get(i+W)?.id==='wall'?Math.PI*.5:0):id==='nexus'?0:rand(b.x,b.y)*.28-.14
     if(id!=='road'){
       const key=buildingKey(id)
       F.put(key,b.x,y,b.y,angle,scale*(b.plan?.67:1),b.plan?0xbba775:b.off?0x999999:0xffffff,b.level-1)
       if(id==='farm'&&!b.plan){
        const m=buildingModel(id,b.level).getObjectByName('sails')
        const t=new T.Group(),d=m.clone()
        d.layers.set(1);d.castShadow=false;t.add(d);t.position.set(b.x,y,b.y);t.rotation.y=angle;t.scale.setScalar(scale)
        this.extras.add(t);this.rotors.push([b,d])
       }
     }
     this.picks.push({data:{kind:'building',b},o:b,y,width:id==='nexus'?3.25:Math.max(.8,B[id].size*scale),height:id==='road'?.08:roofHeight(id,b.level)*scale*(b.plan?.67:1)})
   }
   F.apply()
   this.render.shadowMap.needsUpdate=true
 }
 preview(ui,o){
   if(this.currentGhost)this.currentGhost.visible=false
   const id=ui.tool
   if(!B[id]||!o||id==='road'||!inside(o.x,o.y)||this.sim.g.roads[index(o.x,o.y)])return
   if(!this.ghosts.has(id)){
     const group=buildingModel(id).clone()
     group.traverse(m=>{
       if(!m.isMesh)return
       m.layers.set(1);m.material=m.material.clone();m.material.transparent=true
       m.material.opacity=.7;m.castShadow=false
     })
     const wrap=new T.Group()
     wrap.add(group);this.ghosts.set(id,wrap);this.scene.add(wrap)
   }
   let ghost=this.currentGhost=this.ghosts.get(id)
   ghost.visible=true;ghost.position.set(o.x,elevation(o.x,o.y,this.sim.g.seed)+.04,o.y)
   ghost.scale.setScalar(buildingScale(this.sim,id,o.x,o.y))
   ghost.traverse(m=>{if(m.isMesh)m.material.color.setHex(o.error?0xff6e59:0xb9ffad)})
 }
 draw(view,time,ui,cursor,point){
   if(view.sim!==this.sim)this.init(view.sim)
   let S=this.sim,g=S.g,seed=g.seed,w=view.w/view.size,h=view.h/view.size
   const rx=w/2+1.5,rz=h/view.pitch/2+4
   const x=view.x,z=view.y+(view.h*.5-view.oy)/view.dy,cam=this.cam
   const projection=(wide,high)=>{
     cam.left=-wide/2;cam.right=wide/2;cam.top=high/2;cam.bottom=-high/2;cam.updateProjectionMatrix()
   }
   const ref=this.ref,now=performance.now()
   if(this.zoom!==view.z){this.zoom=view.z;this.zoomAt=now}
   let dirty=!ref||ref.rev!==S.revision||2*Math.abs(ref.x-x)+w>ref.w||2*Math.abs(ref.z-z)*view.pitch+h>ref.h
     ||(ref.zoom!==view.z&&(now-this.zoomAt>145||view.z>ref.zoom*1.36))
   if(!dirty&&ref.seen!==g.seen.length){
     for(let j=ref.seen;j<g.seen.length;j++){
       const p=tile(g.seen[j])
       if(Math.abs(p.x-ref.x)<ref.w/2+2&&Math.abs(p.y-ref.z)<ref.h/2/view.pitch+4&&
          !this.scouts.some(h=>(p.x-h.x)**2+(p.y-h.z)**2<100)){dirty=true;break}
     }
     ref.seen=g.seen.length
   }
   if(dirty||this.cameraX!==x||this.cameraZ!==z||this.cameraWidth!==w){
     cam.position.set(x,70*view.pitch,z+70*view.rise);cam.lookAt(x,0,z);cam.updateMatrixWorld()
     this.cameraX=x;this.cameraZ=z;this.cameraWidth=w
     if(dirty){
       const overscan=1.34,wide=w*overscan,high=h*overscan
       const marginX=wide*.5+1.5,marginZ=high*.5/view.pitch+4
       this.sun.position.set(x-23,34,z+14);this.sun.target.position.set(x,0,z)
       const r=Math.max(marginX,marginZ)*1.18
       Object.assign(this.sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r})
       this.sun.shadow.camera.updateProjectionMatrix()
       this.land.visit(x,z,marginX,marginZ)
       this.populate(view,marginX,marginZ)
       this.ref={x,z,w:wide,h:high,zoom:view.z,seen:g.seen.length,rev:S.revision}
       projection(wide,high)
       cam.layers.set(0)
       this.surface.bake(this.scene,cam,x,z,overscan)
       cam.layers.set(1)
     }
     projection(w,h)
     this.surface.scroll(cam,x-this.ref.x,z-this.ref.z,view.pitch,view.rise)
   }
   this.water.userData.update(time)
   for(const [b,d] of this.rotors)if(!b.off)d.rotation.z=.69-time*.71
   this.moving.reset()
   const put=(id,x,z,rot,k=1,phase=0,lift=0,tint=0xffffff,action='walk')=>{
     if(Math.abs(x-view.x)>rx||Math.abs(z-view.y)>rz)return
     const y=walkingY(x,z,seed)
     if(!farUnits)this.moving.put('shade',x+.067,y+.026+(lift<.5?lift:0),z-.026,-.39,k*(id==='u10'?2.8:id==='u7'||id==='u11'?1.75:1))
     this.moving.put(id,x,y+lift,z,rot,k,tint,phase,action)
   }
   const farUnits=view.size<43

   for(const w of g.workers){
     const at=view.position(w),next=w.path[Math.min(w.step,w.path.length-1)]||at
     const prev=w.path[Math.max(0,Math.min(w.step-1,w.path.length-2))]||at
     const idle=w.rest>0||w.labor>0||w.stranded
     const target=idle&&w.destination?w.destination:next,from=idle?at:prev
     const angle=Math.atan2(target.x-from.x,target.y-from.y)
     const pose=this.facing.get(w)||{yaw:angle,t:time}
     const delta=angle-pose.yaw
     const turn=1-Math.exp(-14*Math.max(0,time-pose.t))
     pose.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*turn
     pose.t=time;this.facing.set(w,pose)
     const t=Math.min(1,Math.hypot(at.x-prev.x,at.y-prev.y)/(Math.hypot(next.x-prev.x,next.y-prev.y)||1))
     const lift=(prev.h||0)*(1-t)+(next.h||0)*t
     const cargo=w.cargo||{}
     const load=w.labor>0?'builder':cargo.wood?'u0':cargo.stone||cargo.ironore?'ore':Object.values(cargo).some(Boolean)?'sack':'villager'
     const id=w.mode==='walk'?load:w.mode==='cart'?'u11':w.mode
     const stride=strides[id]??WALK_STRIDE
     const phase=id==='builder'?((upgradeSeconds-w.labor)*16)%8:idle?2:((at.walked||0)*8/stride)%8
     // Passing space on a road narrows to the width of the gatehouse stair.
     const road=g.roads[index(Math.round(at.x),Math.round(at.y))]
     const lane=w.mode!=='walk'||idle?0:lift>0?.077:road?.15:.042
     pose.lane=pose.lane==null?lane:pose.lane+(lane-pose.lane)*turn
     put(id,at.x+pose.lane*Math.cos(pose.yaw),at.y-pose.lane*Math.sin(pose.yaw),pose.yaw,1,phase,id==='sky'?1.55:lift,0xffffff,id==='golem'&&idle?'idle':'walk')
   }
   const actor=(o,id,isHero)=>{
     if(Math.abs(o.x-view.x)>rx||Math.abs(o.y-view.y)>rz)return
     const at=view.position(o),dx=o.x-(at.fromX??o.x),dz=o.y-(at.fromY??o.y)
     const moving=dx*dx+dz*dz>1e-7,flight=o.kind===4,frozen=o.freeze>0
     const hit=o.swing,age=hit?time-hit.time:Infinity
     const recovery=isHero?heroRecover[o.id]:foeRecover[o.kind]
     const attacking=hit&&age<hit.release+recovery
     const target=attacking?hit.yaw:moving?Math.atan2(dx,dz):isHero?.37:Math.atan2(-o.x,-o.y)
     let pose=this.facing.get(o)
     if(!pose){pose={t:time,yaw:target,phase:0,action:'idle'};this.facing.set(o,pose)}
     if(!frozen){
       const delta=target-pose.yaw
       pose.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-(attacking?19:11)*Math.max(0,time-pose.t)))
       if(attacking){
         pose.action='attack'
         pose.phase=age<hit.release?4*Math.max(0,age/hit.release):4+4*(age-hit.release)/recovery
       }else if(moving||flight){
         pose.action='walk'
         pose.phase=flight?(time*8/1.033+o.num)%8:((at.walked||0)*8/strides[id])%8
       }else{
         pose.action='idle'
         pose.phase=(time*8/(isHero?heroIdle[o.id]:foeIdle[o.kind])+(o.num||o.id)*2.71)%8
       }
     }
     pose.t=time
     const lift=flight?.68+Math.sin(pose.phase*.785)*.08:0
     put(id,at.x,at.y,pose.yaw,1,pose.phase,lift,frozen?0x92dcff:0xffffff,pose.action)
   }
   for(const h of g.heroes)actor(h,heroes[h.id].art,true)
   for(const m of g.monsters)actor(m,'u'+(m.kind+4),false)
   this.moving.apply()
   this.preview(ui,cursor)
   this.marks.draw(view,time,ui,point,cursor)
   this.surface.show(this.scene,this.cam)
 }
}