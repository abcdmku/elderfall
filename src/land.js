import * as T from 'three'
import {R,index,inside,river,tile,hash,clamp} from './world.js'
import {waterLevel} from './art/river.js'

// World units remain identical to the simulation grid. Only the shore and
// wilderness have significant relief, so building footprints stay level.
const smooth = t => (t=clamp(t,0,1), t*t*(3-2*t))
export function elevation(x,z,seed){
 const bank=Math.abs(x-river(z,seed))
 const lip=smooth((bank-.86)/.54)
 const valley=smooth((Math.hypot(x,z)-4.6)/6)
 const hill=(.16+.21*Math.sin(.93*x+.43*z)+.17*Math.cos(.83*z-.36*x))*valley
 return lip*hill+(1-lip)*(waterLevel(z)-.26)
}
export function walkingY(x,z,seed){
 const bank=Math.abs(x-river(z,seed))
 if(Math.abs(z-2)<.52&&bank<1.42)return .02+.25*(1-(bank/1.42)**2)
 return Math.max(waterLevel(z)+.012,elevation(x,z,seed))
}
function orthoNoise(x,z,seed){
 const u=Math.floor(x),v=Math.floor(z),t=smooth(x-u),k=smooth(z-v)
 return (hash(u,v,seed)*(1-t)+hash(u+1,v,seed)*t)*(1-k)
   +(hash(u,v+1,seed)*(1-t)+hash(u+1,v+1,seed)*t)*k
}
const palette=[
 ['#506737','#798e45','#b2b357'],['#436746','#637e43','#849752'],['#588477','#8daf83','#a1baa4'],['#7c5244','#ad7453','#be8d60'],['#465339','#777744','#8e9045'],['#8eaaab','#ced5cf','#e2e1cc'],['#52464c','#78605b','#856968'],['#77766a','#939777','#b0a483']
]
function dab(c,x,z,w,h,color){
 c.fillStyle=color;c.beginPath();c.ellipse(x,z,w,h,-.3,0,6.284);c.fill()
}
function patch(c,x,z,r,paint){
 const grad=c.createRadialGradient(x,z,0,x,z,r)
 grad.addColorStop(0,paint);grad.addColorStop(.52,paint+'ae');grad.addColorStop(1,paint+'00')
 c.fillStyle=grad;c.fillRect(x-r,z-r,2*r,2*r)
}
function texture(canvas){
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return map
}
function canvas(n){
 return Object.assign(document.createElement('canvas'),{width:n,height:n})
}
export const landSteps=7
const extent=12,texels=48
// A seed has the same brush grain on every landscape chunk. Composite it
// once and share the transparent sheet across all visible regions.
function grain(seed){
 const sheet=canvas(extent*texels),c=sheet.getContext('2d')
 c.scale(texels,texels)
 const brush=['#ffe99939','#fffbb927','#ffcd7025','#30533723','#2f531d1b']
 for(let i=0;i<12500;i++){
   const x=hash(i,10,seed)*extent,z=hash(i,11,seed)*extent
   const size=.014+hash(i,12)*.085,col=brush[i%5]
   dab(c,x,z,size,size*.35,col)
   if(i%9===0)dab(c,x,z+.04,size*1.6,size*.25,col)
 }
 return sheet
}
function backdrop(sim,x0,z0,grain){
 const surface=canvas(extent*texels)
 const c=surface.getContext('2d'),seed=sim.g.seed
 c.scale(texels,texels);c.translate(-x0,-z0)
 c.fillStyle='#819648';c.fillRect(x0,z0,extent,extent)
 for(let x=x0-2;x<x0+extent+2;x++)for(let z=z0-2;z<z0+extent+2;z++){
   const p=palette[sim.region(x,z)],q=orthoNoise(x*.44,z*.44,seed)+(Math.hypot(x,z)<4?.12:0)
   patch(c,x,z,1.68,p[q<.34?0:q>.69?2:1])
   for(let i=0;i<7;i++){
     const a=x+hash(x*11+i,z,seed),b=z+hash(z*11+i,x,seed)
     c.globalAlpha=.42
     patch(c,a,b,.29+hash(i+x,z,seed),p[hash(x,z*7+i,seed)>.56?2:0])
   }
   c.globalAlpha=1
   let bank=Math.abs(x-river(z,seed))
   if(bank<1.85)patch(c,x,z,1.33,bank<1.15?'#937856':'#718348')
   else if(sim.nodes.get(index(x,z))?.k==='wood')patch(c,x,z,1.5,'#496638')
 }
 c.resetTransform();c.drawImage(grain,0,0)
 return surface
}
// Calculate only the road segments which can touch this chunk. Include
// adjacent tiles because a building can turn an endpoint into a junction.
function localPaths(sim,x0,z0,size=extent){
 const roads=sim.g.roads
 const edges=[]
 const has=(x,y)=>inside(x,y)&&(roads[index(x,y)]||sim.at.has(index(x,y)))
 for(let y=Math.max(-R,z0-1);y<=Math.min(R,z0+size+1);y++)
 for(let x=Math.max(-R,x0-1);x<=Math.min(R,x0+size+1);x++){
   const i=index(x,y)
   if(!roads[i])continue
   let linked=false
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
     if(!dx&&!dy)continue
     if(!has(x+dx,y+dy))continue
     if(dx&&dy&&(has(x+dx,y)||has(x,y+dy)))continue
     linked=true
     const j=index(x+dx,y+dy)
     if(j<i&&roads[j])continue
     if(Math.max(x,x+dx)<x0||Math.min(x,x+dx)>x0+size||
        Math.max(y,y+dy)<z0||Math.min(y,y+dy)>z0+size)continue
     edges.push([i,j])
   }
   if(!linked&&x>=x0&&y>=z0&&x<=x0+size&&y<=z0+size)edges.push([i,i])
 }
 return edges
}
function knot(x,y){
 return [x+.17*Math.sin(y*1.6)*Math.min(1,Math.abs(x+7)/3),y+.21*Math.sin(x*1.37)*clamp((x+6)/3,0,1)]
}
// A curved diagonal can clip the corner of a neighboring tile. Hit-test
// the painted trail as well as the reserved cells for both tap and hover.
export function buildCell(sim,p){
 const x=Math.round(p.x),y=Math.round(p.y),cell={x,y}
 if(!inside(x,y)||sim.g.roads[index(x,y)]||sim.at.has(index(x,y)))return cell
 if(Math.abs(p.x-x)<.15&&Math.abs(p.y-y)<.15)return cell
 for(const [i,j] of localPaths(sim,x-1,y-1,2)){
   const a=tile(i),b=tile(j)
   const [ax,ay]=knot(a.x,a.y),[bx,by]=knot(b.x,b.y)
   const dx=bx-ax,dy=by-ay
   const t=clamp(((p.x-ax)*dx+(p.y-ay)*dy)/(dx*dx+dy*dy||1),0,1)
   const bend=2*t*(1-t)
   if(Math.hypot(p.x-ax-dx*t-.06*bend,p.y-ay-dy*t-.09*bend)<.245){
     return t>.5&&sim.g.roads[j]?b:a
   }
 }
 return cell
}
function paths(c,segments){
 if(!segments.length)return
 const edges=segments.map(([i,j])=>{
   const a=tile(i),b=tile(j)
   return [i,a,b,...knot(a.x,a.y),...knot(b.x,b.y)]
 })
 c.lineCap='round'
 for(let [size,col] of [[.87,'#987e4345'],[.72,'#b6975781'],[.56,'#b69153'],[.44,'#c4a064'],[.32,'#ccab75']]){
   c.strokeStyle=col;c.lineWidth=size
   for(let [i,,,x,y,u,v] of edges){
     c.beginPath();c.moveTo(x,y);c.quadraticCurveTo((x+u)*.5+.06,(y+v)*.5+.09,u+.001,v);c.stroke()
     for(let k=0;k<18;k++){
       let t=k/18,r=(hash(k,i+25)-.5)*.102,ang=k*2.4
       dab(c,x+(u-x)*t+Math.cos(ang)*(size*.48+r),y+(v-y)*t+Math.sin(ang)*(size*.48+r),.102,.063,col)
     }
   }
 }
 for(let [i,a,b] of edges){
    for(let k=0;k<100;k++){
      const s=hash(i,k+301),l=.016+.055*hash(i,44+k)
      let [x,y]=knot(a.x+(b.x-a.x)*s,a.y+(b.y-a.y)*s)
      x+=(hash(k,512+i)-.5)*.8
      y+=(hash(i,k+15)-.5)*.81
      dab(c,x,y,l,l*.52,k%3?'#a271413d':'#fff1b553')
      if(k%11===0)dab(c,x-.01,y-.02,l,l*.46,'#fce6ad8d')
    }
 }
}
export class Landscapes {
 constructor(scene,sim){
   this.scene=scene;this.sim=sim;this.chunks=new Map();this.grain=grain(sim.g.seed)
 }
 dispose(){
   for(const {mesh} of this.chunks.values()){
     this.scene.remove(mesh);mesh.material.map.dispose();mesh.geometry.dispose();mesh.material.dispose()
   }
   this.chunks.clear()
 }
 make(x,z){
   const bg=backdrop(this.sim,x,z,this.grain),surface=canvas(bg.width)
   const geo=new T.PlaneGeometry(extent,extent,extent*landSteps,extent*landSteps).rotateX(-Math.PI*.5)
   const pos=geo.attributes.position
   for(let i=0;i<pos.count;i++)pos.setY(i,elevation(x+extent/2+pos.getX(i),z+extent/2+pos.getZ(i),this.sim.g.seed))
   geo.computeVertexNormals()
   const mat=new T.MeshLambertMaterial({map:texture(surface)})
   const mesh=new T.Mesh(geo,mat)
   mesh.receiveShadow=true;mesh.position.set(x+extent/2,0,z+extent/2)
   this.scene.add(mesh)
   return {bg,mesh,surface,x,z}
 }
 refresh(chunk){
   const {sim}=this,{x,z}=chunk
   const overlaps=(p,r)=>p.x+r>x&&p.y+r>z&&p.x-r<x+extent&&p.y-r<z+extent
   const rifts=sim.g.rifts.filter(p=>!p.sealed&&overlaps(p,3.8))
   const builds=sim.g.builds.filter(b=>overlaps(b,b.id==='nexus'?2.38:1.04))
   const segments=localPaths(sim,x,z)
   // Preserve draw order and encode every input to the canvas. State such
   // as health, upgrades and staffing has no effect on a footprint.
   const signature=JSON.stringify([
     rifts.map(p=>index(p.x,p.y)),
     builds.map(b=>[index(b.x,b.y),b.id==='nexus']),
     segments
   ])
   if(signature!==chunk.signature){
     this.paint(chunk,rifts,builds,segments)
     chunk.signature=signature
   }
   chunk.rev=sim.revision
 }
 paint(chunk,rifts,builds,segments){
  const {bg,mesh,surface,x,z}=chunk,c=surface.getContext('2d')
  c.resetTransform();c.drawImage(bg,0,0)
  c.setTransform(texels,0,0,texels,-x*texels,-z*texels)
  for(let p of rifts){
    patch(c,p.x,p.y,3.8,'#75605c');patch(c,p.x,p.y,2.55,'#584451')
    for(let i=0;i<48;i++){
      let d=hash(i,1)*2.65
      patch(c,p.x+Math.sin(i)*d,p.y+Math.cos(i)*d,.43,'#52404f')
    }
  }
  for(let b of builds){
    patch(c,b.x,b.y,b.id==='nexus'?2.38:1.04,'#a18555')
  }
  paths(c,segments)
  for(let b of builds){
    const r=b.id==='nexus'?1.94:.82
    c.globalAlpha=.76;patch(c,b.x+.04,b.y+.02,r,'#352d1f')
    c.globalAlpha=1
  }
  mesh.material.map.needsUpdate=true
 }
 visit(x,z,rx,rz){
   for(let chunk of this.chunks.values())chunk.mesh.visible=false
   let a=Math.max(-4,Math.floor((x-rx)/extent)),b=Math.min(3,Math.floor((x+rx)/extent))
   let j=Math.max(-4,Math.floor((z-rz)/extent)),k=Math.min(3,Math.floor((z+rz)/extent))
   for(let i=a;i<=b;i++)for(let m=j;m<=k;m++){
     const id=i+m*12
     if(!this.chunks.has(id))this.chunks.set(id,this.make(i*extent,m*extent))
     let chunk=this.chunks.get(id)
     if(chunk.rev!==this.sim.revision)this.refresh(chunk)
     chunk.mesh.visible=true
   }
   if(this.chunks.size>25)for(let [id,chunk] of this.chunks){
     if(chunk.mesh.visible)continue
     this.scene.remove(chunk.mesh)
     chunk.mesh.geometry.dispose();chunk.mesh.material.map.dispose();chunk.mesh.material.dispose()
     this.chunks.delete(id)
     if(this.chunks.size<=25)break
   }
 }
}
