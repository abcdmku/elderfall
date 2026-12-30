import * as T from 'three'
import {R,clamp,index,inside} from './world.js'
import {walkingY,landSteps} from './land.js'
import {B,heroes,spells,buildingScale} from './catalog.js'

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
 if(kind< -3.5)d=p.x;
 else if(kind< -2.5){
   // Inward tips and a small dot leave the centre of the target visible.
   vec2 v=abs(p);
   float along=max(v.x,v.y);
   d=min(length(p)-.11*radius,max(along-radius,min(v.x,v.y)-.42*(along-.43*radius)));
 }else if(kind< -1.5)d=max(abs(p.x),abs(p.y))-radius;
 if(kind>=0.)d=length(vec2(p.x-clamp(p.x,0.,kind),p.y));
 float aa=max(.003,fwidth(d));
 float edge=1.-smoothstep(brush.z*.5-aa*.5,brush.z*.5+aa*.5,abs(d));
 float opacity=max(edge,abs(brush.w)*step(d,0.));
 vec3 shade=tint.rgb;
 if(kind>=0.&&brush.y>=0.){
   if(brush.w<0.){
     float pulse=1.-smoothstep(.0,.19,abs(fract(.68*(p.x+brush.y)-time*.87)-.5));
     shade=mix(shade,vec3(1.),pulse*.88);
   }else{
     float dash=fract(3.7*(p.x+brush.y)-time*1.28);
     opacity*=mix(.28,1.,smoothstep(.0,.09,dash)*(1.-smoothstep(.55,.64,dash)));
   }
 }
 // A thin dark edge preserves contrast over pale roads, water and snow.
 if(brush.w<0.){
   float under=.72*(1.-smoothstep(.5*brush.z+.46*aa,.5*brush.z+1.55*aa,abs(d)));
   float combined=opacity+under*(1.-opacity);
   shade=mix(vec3(.005,.014,.013),shade,opacity/max(.001,combined));
   opacity=combined;
 }
 if(opacity<.005)discard;
 gl_FragColor=vec4(shade,opacity*tint.a);
 #include <colorspace_fragment>
}`
const color=new T.Color()
const spellTones=[0xffae50,0x96eeff,0x96ff97]
const invalid=0xff755d, gold=0xffe9ad, power=0x74f8ff
const revealed=(sim,x,y)=>inside(x,y)&&sim.seen[index(x,y)]
const ringSize=b=>b.id==='nexus'?1.81:b.id==='farm'&&buildingScale(b.id,b.x,b.y)>1?1.16:.76
const injured=b=>b.hp<B[b.id].hp*b.level

// With no pointer, place the preview on a useful target in the central
// playable area. On touch the first tap still chooses the actual aim point.
function suggested(view,id){
 const {sim,x,y}=view
 let best=Infinity,target
 if(id!=null)for(const o of (id===2?sim.g.builds:sim.g.monsters)){
   if(id===2?!injured(o):o.hp<=0)continue
   const dx=o.x-x,dy=o.y-y,d=dx*dx+dy*dy
   if(d>=best||Math.abs(dx)*view.size>view.w*.42||Math.abs(dy)*view.dy>view.h*.29)continue
   if(!revealed(sim,Math.round(o.x),Math.round(o.y)))continue
   best=d;target=o
 }
 if(target)return target
 // Prefer clear ground near the camera rather than hiding the cursor
 // under the keep. An unexplored view should still show a rejected aim.
 const short=view.w>view.h&&view.h<530&&id!=null
 const offsets=short?[[0,0],[3,0],[-3,0],[2,-1],[-2,-1]]:[[0,0],[0,2],[2,1],[-2,1],[0,-2]]
 for(const [dx,dy] of offsets){
   const a=Math.round(x)+dx,b=Math.round(y)+dy,i=index(a,b)
   if(!inside(a,b)||sim.at.has(i)||sim.nodes.has(i)||Math.abs(a)<2&&Math.abs(b)<2)continue
   if(id==null||sim.seen[i])return {x:a,y:b}
 }
 return {x,y}
}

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
 // Negative kinds are circles, squares, aim points and grid coverage.
 // Lines use their length and dash offset in place of kind and radius.
 // A negative offset draws a solid line. Negative fill enables edging.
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
   const start=this.vertices
   let j=start*stride,k=this.indices
   for(let b=z0;b<=z1;b++)for(let a=x0;a<=x1;a++){
     const i=(b+center)*side+a+center,wx=a/landSteps,wz=b/landSteps
     if(Number.isNaN(this.heights[i]))this.heights[i]=walkingY(wx,wz,this.seed)+.018
     data[j++]=wx;data[j++]=this.heights[i];data[j++]=wz
     data[j++]=kind===-4?this.coverage[this.vertices-start]:(wx-x)*u+(wz-z)*v;data[j++]=(wz-z)*u-(wx-x)*v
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
 reticle(sim,o,tone){
   const x=Math.round(o.x),y=Math.round(o.y)
   if(!revealed(sim,x,y))this.fogTarget={x:o.x,y:o.y,scout:tone!==invalid,inside:inside(x,y)}
   else this.patch(o.x,o.y,-3,clamp(17*this.pixel,.22,.5),this.pixel,-1,tone)
 }
 // Fog is composited after the 3D pass. Mark only the hidden destination
 // on its mask, never drawing range lines over the map or exposing terrain.
 onFog(c,view){
   const p=this.fogTarget
   if(!p){
     for(const {x,y,tx,ty} of view.sim.g.heroes){
       if((x!==tx||y!==ty)&&inside(tx,ty)&&!revealed(view.sim,Math.round(tx),Math.round(ty)))
         this.fogMark(c,view,{x:tx,y:ty,inside:true,scout:true})
     }
   }else this.fogMark(c,view,p)
 }
 fogMark(c,view,p){
   const [x,y]=view.ground(p.x,p.y)
   c.save()
   if(p.inside)c.globalCompositeOperation='source-atop'
   c.translate(x,y)
   c.strokeStyle=p.scout?'#ffe5a5':'#ff866e'
   c.lineWidth=2.3
   c.beginPath()
   c.ellipse(0,0,17,11,0,0,Math.PI*2)
   if(!p.scout){
     c.moveTo(-5,-4);c.lineTo(5,4);c.moveTo(5,-4);c.lineTo(-5,4)
   }
   c.stroke()
   if(p.scout){
     c.fillStyle='#ffe5a5'
     c.strokeStyle='#192721'
     c.beginPath();c.arc(0,-17,8,Math.PI*.84,Math.PI*2.16)
     c.lineTo(0,0);c.closePath();c.stroke();c.fill()
     c.fillStyle='#242e22'
     c.beginPath();c.arc(0,-17,3,0,Math.PI*2);c.fill()
   }
   c.restore()
 }
 aim(view,tool,point){
   const {sim}=view,g=sim.g,id=+tool.at(-1)
   if(tool.startsWith('hero')){
     const hero=g.heroes.find(h=>h.id===id)
     if(!hero)return
     const at=view.position(hero),range=heroes[id].range*(g.weather===3?.8:1)+hero.path[1]*.6
     this.circle(at,range,gold,1.75,-.055,.8)
     this.circle(at,.465,gold,3,-.18)
     // Orders snap to tiles, and scouts can enter the fog of war.
     const p=point||suggested(view)
     const goal={x:Math.round(p.x),y:Math.round(p.y)}
     const tone=inside(goal.x,goal.y)?0xb0ffda:invalid
     this.circle(goal,.56,tone,1.9,-.09)
     this.reticle(sim,goal,tone)
     return
   }
   const p=point||suggested(view,id),heal=id===2,r=id===0?3:4
   // Casting is limited by exploration, never by distance from the mage.
   const valid=revealed(sim,Math.round(p.x),Math.round(p.y))&&!g.won&&!g.lost&&
     !g.spell[id]&&g.mana>=spells[id][2]
   const tone=valid?spellTones[id]:invalid
   this.circle(p,r,tone,2.5,-.10)
   if(valid){
     let count=0
     for(const o of (heal?g.builds:g.monsters)){
       if((o.x-p.x)**2+(o.y-p.y)**2>r*r)continue
       if(heal){
         const damaged=injured(o)
         this.circle(o,ringSize(o),tone,damaged?3:1.6,damaged?-.18:-.025,damaged?1:.65)
       }else{
         if(o.hp<=0)continue
         this.circle(view.position(o),o.boss?.75:.36,tone,2.2,-.20)
       }
       if(++count>=48)break
     }
   }
   this.reticle(sim,p,tone)
 }
 // The distance to the union of relay fields gives one outer contour
 // without stacking translucent disks where several relays overlap.
 powerReach(relays){
   const row=this.right-this.left+1,n=row*(this.bottom-this.top+1)
   if(!this.coverage||this.coverage.length<n)this.coverage=new Float32Array(n)
   this.coverage.fill(1,0,n)
   for(const station of relays){
     const r=B[station.id].link
     const {x,y}=station
     const left=Math.max(this.left,(x-r)*landSteps-2),right=Math.min(this.right,(x+r)*landSteps+2)
     const top=Math.max(this.top,(y-r)*landSteps-2),bottom=Math.min(this.bottom,(y+r)*landSteps+2)
     for(let b=top;b<=bottom;b++)for(let a=left;a<=right;a++){
       const i=(b-this.top)*row+a-this.left
       const d=((a/landSteps-x)**2+(b/landSteps-y)**2-r*r)/(2*r)
       this.coverage[i]=Math.min(d,this.coverage[i])
     }
   }
   this.patch(0,0,-4,R,2*this.pixel,-.075,power,.84)
 }
 frontier(sim,id,o,cx,cz){
   // Follow the *union* of existing claims. Only light up usable lots on
   // its inside edge, even where roads or a river interrupt the frontier.
   const r=B[id].claim,claim=sim.claim
   const x0=Math.round(this.left/landSteps),x1=Math.round(this.right/landSteps)
   const z0=Math.round(this.top/landSteps),z1=Math.round(this.bottom/landSteps)
   const edge=(x,z,u,v)=>this.patch(x,z,1,-1,2.3*this.pixel,0,0xffdf87,.95,u,v)
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
     const i=index(x,z)
     if(!claim[i]){
       // Match Game.explore's tile-centre test. Already owned ground stays clear.
       if(o&&!o.error&&(x-o.x)**2+(z-o.y)**2<=r*r)this.patch(x,z,-2,.5,0,1,0x79ffcf,.22)
       continue
     }
     const west=x>-R&&!claim[index(x-1,z)],east=x<R&&!claim[index(x+1,z)]
     const north=z>-R&&!claim[index(x,z-1)],south=z<R&&!claim[index(x,z+1)]
     if(west)edge(x-.5,z-.5,0,1)
     if(east)edge(x+.5,z-.5,0,1)
     if(north)edge(x-.5,z-.5,1,0)
     if(south)edge(x-.5,z+.5,1,0)
     const rim=west||east||north||south
     const alpha=rim?.95:.32*(1-Math.hypot(x-cx,z-cz)/8)
     if(alpha>0&&!sim.issue(id,x,z))this.patch(x,z,-2,.44,(rim?2:1.2)*this.pixel,rim?-.34:.05,rim?0xb7ffac:gold,alpha)
   }
 }
 // Mark a reachable plot from which the selected resource can be claimed.
 claimSite(sim,o){
   const range=B.claim.claim,r=Math.floor(range)
   let best=Infinity,site
   for(let y=o.y-r;y<=o.y+r;y++)for(let x=o.x-r;x<=o.x+r;x++){
     const d=(x-o.x)**2+(y-o.y)**2
     if(d>=best||d>range*range||!inside(x,y)||!sim.claim[index(x,y)]||sim.issue('claim',x,y))continue
     best=d;site={x,y}
   }
   this.proposedClaim=site
   if(site)this.patch(site.x,site.y,-2,.44,2.6*this.pixel,-.32,0xb7ffac)
 }
 route(points,color,grid=false){
   let distance=0
   for(let i=1;i<points.length;i++){
     const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz)
     if(!len||len>1.5&&(a.warp||b.warp))continue
     const u=dx/len,v=dz/len
     // Split long grid links so a diagonal never covers a giant rectangle.
     for(let t=0;t<len;t+=1.5)this.patch(a.x+t*u,a.y+t*v,Math.min(1.5,len-t),distance+t,(grid?4.8:3)*this.pixel,grid?-.01:0,color,.94,u,v)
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
   const aim=ui.tool&&!d
   const moving=ui.selected?.h||ui.hover?.m||ui.hover?.h||g.workers.some(w=>w.type==='upgrade'&&!w.back)||
     sim.fx.some(f=>f.k==='build'||f.k==='upgrade')
   const key=moving?null:[view.x,view.y,view.size,view.w,view.h,sim.revision,sim.links,
     ui.selected,ui.hover,ui.tool,ui.grid,gate,o?.error,o?.x??point?.x,o?.y??point?.y,aim&&g.time,g.seen.length,
     (d?.node||d?.claim)&&Object.entries(d.cost).every(([k,n])=>g.stock[k]>=n)]
   if(key&&this.previous&&key.every((value,i)=>value===this.previous[i]))return
   this.previous=key
   this.fogTarget=null
   this.proposedClaim=null
   this.vertices=this.indices=0
   this.pixel=clamp(1/view.size,.007,.038)
   const rx=view.w/view.size/2+1,rz=view.h/view.dy/2+2
   this.left=Math.max(-center,Math.floor((view.x-rx)*landSteps))
   this.right=Math.min(center,Math.ceil((view.x+rx)*landSteps))
   this.top=Math.max(-center,Math.floor((view.y-rz)*landSteps))
   this.bottom=Math.min(center,Math.ceil((view.y+rz)*landSteps))
   if(ui.grid||d?.power||d?.link){
     const relays=ui.grid?sim.live.filter(b=>B[b.id].link):[]
     if(relays.length)this.powerReach(relays)
     for(const [a,b] of sim.links)this.route([b,a],a.ok?power:invalid,true)
     for(const b of relays)this.circle(b,ringSize(b),power,2.2,-.085)
     if(sim.outage)for(const b of g.builds){
       if(!b.plan&&!b.off&&!b.ok)this.circle(b,.84,invalid,3.3,-.19)
     }
   }
   if(gate)this.route(sim.approach(gate),0xff9667)
   const selected=ui.selected,active=selected?.b||selected?.n||selected?.h||selected?.p
   if(active){
     const r=selected.b&&B[active.id].range
     if(r)this.circle(active,r,0xffe399,1.8,.09,.8)
     this.circle(selected.h?view.position(active):active,selected.b?ringSize(active):selected.p?1.16:selected.h?.465:.74,gold,2.6,-.08)
     if(selected.b&&B[active.id].out&&!active.upgrading)this.route(sim.pathTo(active.x,active.y),0xffe89a)
     if(selected.n&&!sim.claim[index(active.x,active.y)])this.claimSite(sim,active)
   }else if(selected?.kind==='tile'&&!ui.tool){
     const {x,y}=selected
     if(revealed(sim,x,y))this.patch(x,y,-2,.475,2.8*this.pixel,-.14,gold)
     else if(inside(x,y))this.fogTarget={x,y,scout:true,inside:true}
   }
   if(d){
     const cx=o?.x??Math.round(view.x),cz=o?.y??Math.round(view.y)
     if(d.claim)this.frontier(sim,ui.tool,o,cx,cz)
     else for(let i=-7;i<=7;i++)for(let j=-7;j<=7;j++){
       const x=cx+i,z=cz+j
       if(!inside(x,z)||!sim.claim[index(x,z)]||sim.at.has(index(x,z))||g.roads[index(x,z)])continue
       if(d.node&&sim.issue(ui.tool,x,z))continue
       const fade=clamp(1-Math.hypot(i,j)/9,0,1)
       this.patch(x,z,-2,.484,1.15*this.pixel,d.node?.25:.025,0xffe9a9,fade*(d.node?.8:.4))
     }
     if(o){
       const color=o.error?0xff5643:0xb7ffac,r=d.range||d.link
       if(r)this.circle(o,r,color,2,.12,.88)
       this.patch(o.x,o.y,-2,.475,3*this.pixel,-.38,color)
       if(o.error)for(const sign of [-1,1])
         this.patch(o.x-.23,o.y-.23*sign,.46*Math.SQRT2,-1,3*this.pixel,-.01,0xffa38d,1,Math.SQRT1_2,sign*Math.SQRT1_2)
       if(!o.error&&(d.out||d.road||d.storage))this.route(sim.pathTo(o.x,o.y),0xffedb1)
     }
   }else if(aim)this.aim(view,ui.tool,point)
   const a=ui.hover,hover=a?.b||a?.n||a?.h||a?.p||a?.m
   if(!ui.tool&&hover&&active!==hover){
     const r=hover===sim.hub?1.76:a.p?1.08:a.h||a.m?.kind===4?.39:.72
     this.circle(hover,r,0xffefb5,2.2,.1,.96)
   }
   for(const w of g.workers)if(w.type==='upgrade'&&!w.back&&!w.labor&&!w.stranded){
     this.route([view.position(w),...w.path.slice(w.step)],0xface82)
   }
   for(const f of sim.fx){
     if(f.k==='build')this.circle(f,.82*(1-f.ttl/.65),0xffdf79,2,0,f.ttl/.65)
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