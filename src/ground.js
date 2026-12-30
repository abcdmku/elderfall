import * as T from 'three'
import {R,clamp,index,inside} from './world.js'
import {walkingY,landSteps} from './land.js'
import {B} from './catalog.js'

// Only tessellate the patches with active markings. Match the land's vertices
// and triangle diagonals so even the outer edge of a range follows the hills.
// The live layer tests against the cached landscape and moving objects.
const stride=13,side=2*R*landSteps+1,center=(side-1)/2
const vertexShader=`
attribute vec2 local;
attribute vec4 ink;
attribute vec4 style;
varying vec2 p;
varying vec4 tint;
varying vec4 brush;
void main(){
 p=local;
 tint=ink;
 brush=style;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const fragmentShader=`
varying vec2 p;
varying vec4 tint;
varying vec4 brush;
uniform float time;
void main(){
 float kind=brush.x, radius=abs(brush.y);
 float d=length(p)-radius;
 if(kind< -1.5)d=max(abs(p.x),abs(p.y))-radius;
 if(kind>=0.)d=length(vec2(p.x-clamp(p.x,0.,kind),p.y));
 float aa=max(.003,fwidth(d));
 float edge=1.-smoothstep(brush.z*.5-aa*.5,brush.z*.5+aa*.5,abs(d));
 float opacity=max(edge,brush.w*step(d,0.));
 if(kind>=0.){
   float dash=fract(3.7*(p.x+brush.y)-time*1.28);
   opacity*=mix(.28,1.,smoothstep(.0,.09,dash)*(1.-smoothstep(.55,.64,dash)));
 }
 if(opacity<.005)discard;
 gl_FragColor=vec4(tint.rgb,opacity*tint.a);
 #include <colorspace_fragment>
}`
const color=new T.Color()
export class GroundMarks{
 constructor(scene){
   this.heights=new Float32Array(side*side).fill(NaN)
   this.material=new T.ShaderMaterial({vertexShader,fragmentShader,
     uniforms:{time:{value:0}},transparent:true,depthWrite:false,depthTest:true})
   this.mesh=new T.Mesh(new T.BufferGeometry(),this.material)
   this.mesh.layers.set(1);this.mesh.frustumCulled=false;this.mesh.renderOrder=3
   this.mesh.visible=false;scene.add(this.mesh)
   this.allocate(8192)
 }
 allocate(cap){
   const g=new T.BufferGeometry()
   const data=new T.InterleavedBuffer(new Float32Array(cap*stride),stride).setUsage(T.DynamicDrawUsage)
   for(const [name,n,offset] of [['position',3,0],['local',2,3],['ink',4,5],['style',4,9]]){
     g.setAttribute(name,new T.InterleavedBufferAttribute(data,n,offset))
   }
   g.setIndex(new T.BufferAttribute(new Uint32Array(cap*6),1).setUsage(T.DynamicDrawUsage))
   if(this.data){
     data.array.set(this.data.array)
     g.index.array.set(this.mesh.geometry.index.array)
   }
   this.mesh.geometry.dispose();this.mesh.geometry=g;this.data=data
 }
 // kind -1 is a circle, -2 a square. For a line kind is its length.
 patch(x,z,kind,radius,width,fill,tone,alpha=1,u=1,v=0){
   const pad=width+this.pixel*2,reach=(kind<0?radius:0)+pad
   const dx=kind<0?0:u*kind,dz=kind<0?0:v*kind
   const x0=Math.max(this.left,Math.floor((Math.min(x,x+dx)-reach)*landSteps))
   const x1=Math.min(this.right,Math.ceil((Math.max(x,x+dx)+reach)*landSteps))
   const z0=Math.max(this.top,Math.floor((Math.min(z,z+dz)-reach)*landSteps))
   const z1=Math.min(this.bottom,Math.ceil((Math.max(z,z+dz)+reach)*landSteps))
   if(x0>=x1||z0>=z1)return
   const row=x1-x0+1,needed=this.vertices+row*(z1-z0+1)
   if(needed>this.data.count)this.allocate(Math.max(needed,this.data.count*2))
   const data=this.data.array,idx=this.mesh.geometry.index.array
   color.set(tone)
   let j=this.vertices*stride,k=this.indices
   for(let b=z0;b<=z1;b++)for(let a=x0;a<=x1;a++){
     const i=(b+center)*side+a+center,wx=a/landSteps,wz=b/landSteps
     if(Number.isNaN(this.heights[i]))this.heights[i]=walkingY(wx,wz,this.seed)+.018
     data[j++]=wx;data[j++]=this.heights[i];data[j++]=wz
     data[j++]=(wx-x)*u+(wz-z)*v;data[j++]=(wz-z)*u-(wx-x)*v
     data[j++]=color.r;data[j++]=color.g;data[j++]=color.b;data[j++]=alpha
     data[j++]=kind;data[j++]=radius;data[j++]=width;data[j++]=fill
     const n=this.vertices++
     if(b===z1||a===x1)continue
     idx[k++]=n;idx[k++]=n+row;idx[k++]=n+1
     idx[k++]=n+row;idx[k++]=n+row+1;idx[k++]=n+1
   }
   this.indices=k
 }
 circle(o,r,color,width=2,fill=.07,alpha=1){
   this.patch(o.x,o.y,-1,r,width*this.pixel,fill,color,alpha)
 }
 route(points,color){
   let distance=0
   for(let i=1;i<points.length;i++){
     const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz)
     if(!len||len>1.5&&(a.warp||b.warp))continue
     const u=dx/len,v=dz/len
     // Split long grid links so a diagonal never covers a giant rectangle.
     for(let t=0;t<len;t+=1.5)this.patch(a.x+t*u,a.y+t*v,Math.min(1.5,len-t),distance+t,3*this.pixel,0,color,.94,u,v)
     distance+=len
   }
 }
 draw(view,time,ui,point,o){
   const sim=view.sim,g=sim.g,d=B[ui.tool]
   this.material.uniforms.time.value=time
   if(this.seed!==g.seed){this.heights.fill(NaN);this.seed=g.seed}
   // Most frames only advance the dash shader. Reuse the buffers until
   // the camera, selected target, routes, or available build plots change.
   const gate=(ui.threat||d?.tab===2||g.active&&g.spawn.length||g.wait<25&&g.wait>0)
     ?g.active?g.rifts[g.spawn[0]?.b]:sim.wavePortal:null
   const moving=ui.selected?.h||ui.hover?.m||ui.hover?.h||g.workers.some(w=>w.type==='upgrade'&&!w.back)||
     sim.fx.some(f=>['build','upgrade','ice','fire','heal'].includes(f.k))
   const key=moving?null:[view.x,view.y,view.size,view.w,view.h,sim.revision,sim.links,
     ui.selected,ui.hover,ui.tool,ui.grid,gate,o?.error,o?.x??point?.x,o?.y??point?.y,
     d?.node&&Object.entries(d.cost).every(([k,n])=>g.stock[k]>=n)]
   if(key&&this.previous&&key.every((value,i)=>value===this.previous[i]))return
   this.previous=key
   this.vertices=this.indices=0
   this.pixel=clamp(1/view.size,.007,.038)
   const rx=view.w/view.size/2+1,rz=view.h/view.dy/2+2
   this.left=Math.max(-center,Math.floor((view.x-rx)*landSteps))
   this.right=Math.min(center,Math.ceil((view.x+rx)*landSteps))
   this.top=Math.max(-center,Math.floor((view.y-rz)*landSteps))
   this.bottom=Math.min(center,Math.ceil((view.y+rz)*landSteps))
   if(ui.grid||d?.power||d?.link)for(const [a,b] of sim.links)this.route([a,b],a.ok?0x93ece7:0xf47457)
   if(gate)this.route(sim.approach(gate),0xff9667)
   const selected=ui.selected,active=selected?.b||selected?.n||selected?.h||selected?.p
   if(active){
     const r=selected.b&&B[active.id].range
     if(r)this.circle(active,r,0xffe399,1.8,.09,.8)
     this.circle(active,active===sim.hub?1.8:selected.p?1.16:.74,0xffe9ad,2.6)
     if(selected.b&&B[active.id].out&&!active.upgrading)this.route(sim.pathTo(active.x,active.y),0xffe89a)
   }
   if(d){
     const cx=o?.x??Math.round(view.x),cz=o?.y??Math.round(view.y)
     for(let i=-7;i<=7;i++)for(let j=-7;j<=7;j++){
       const x=cx+i,z=cz+j
       if(!inside(x,z)||!sim.claim[index(x,z)]||sim.at.has(index(x,z))||g.roads[index(x,z)])continue
       if(d.node&&sim.issue(ui.tool,x,z))continue
       const fade=clamp(1-Math.hypot(i,j)/9,0,1)
       this.patch(x,z,-2,.484,1.15*this.pixel,d.node?.25:.025,0xffe9a9,fade*(d.node?.8:.4))
     }
     if(o){
       const color=o.error?0xfb7856:0xf3ffb5,r=d.range||d.claim||d.link
       if(r)this.circle(o,r,color,2,.12,.88)
       this.patch(o.x,o.y,-2,.475,3*this.pixel,.25,color)
       if(!o.error&&(d.out||d.road||d.storage))this.route(sim.pathTo(o.x,o.y),0xffedb1)
     }
   }else if(ui.tool&&point){
     this.circle(point,ui.tool==='spell0'?3:ui.tool.startsWith('spell')?4:.45,0xb7f6ff,2.5,.16)
   }
   const a=ui.hover,hover=a?.b||a?.n||a?.h||a?.p||a?.m
   if(!ui.tool&&hover&&active!==hover){
     const r=hover===sim.hub?1.76:a.p?1.08:a.h||a.m?.kind===4?.39:.72
     this.circle(hover,r,0xffefb5,2.2,.1,.96)
   }
   for(const w of g.workers)if(w.type==='upgrade'&&!w.back&&!w.labor&&!w.stranded){
     this.route([view.position(w),...w.path.slice(w.step)],0xface82)
   }
   for(const f of sim.fx){
     if(f.k==='delivery'||f.k==='hit'||f.k==='hurt'||f.k==='burst')continue
     const r={fire:3,ice:4,heal:4,build:.82}[f.k]
     if(r)this.circle(f,r*(1-f.ttl/.65),f.k==='ice'?0x96deff:f.k==='heal'?0x7bfd82:0xffdf79,2,0,f.ttl/.65)
     if(f.k==='upgrade'&&f.ttl>1.25){
       const p=(2.4-f.ttl)/1.15
       this.circle(f,.46+p,0xffe4a1,3,0,(1-p)**2)
     }
   }
   const geo=this.mesh.geometry
   this.mesh.visible=this.indices>0
   if(!this.mesh.visible)return
   geo.setDrawRange(0,this.indices)
   for(const [attr,n] of [[this.data,this.vertices*stride],[geo.index,this.indices]]){
     attr.clearUpdateRanges();attr.addUpdateRange(0,n);attr.needsUpdate=true
   }
 }
}
