import {R,W,index,inside,dist,tile} from './world.js'
import {B} from './catalog.js'

// Half-tile lanes let crews use the space between neighboring yards.
// A wall also closes the seams at its ends. Gates leave a crossing open.
const side=2*W+1,mid=W
const key=(x,y)=>(y*2+mid)*side+x*2+mid
const point=i=>({x:(i%side-mid)*.5,y:(Math.floor(i/side)-mid)*.5})
const apron=key(-1,2)
export const threshold={x:-.522,y:.875,h:.342}
const stairs={x:-.83,y:1.525,h:0}
const offsets=[1,-1,side,-side,side+1,side-1,1-side,-1-side]
const doors=[0,1,-1,side,-side,side-1,side+1,-side+1,-side-1]
function clearLane(f,i,j){
 const d=j-i
 if(!f.cost[j])return false
 if(Math.abs(d)===side||Math.abs(d)===1)return true
 const across=Math.sign(d)*side
 return f.cost[i+across]&&f.cost[j-across]
}
// Walkers share the same half-tile geometry without using freight portals.
export const laneGrid={key,point,offsets,clearLane}
function solve(f,portals){
 const {cost}=f
 const best=f.best=new Float64Array(cost.length).fill(Infinity)
 const parent=f.parent=new Int32Array(cost.length).fill(-1)
 const heap=[],scores=[]
 function add(i,v,p){
   if(best[i]<=v+.00001)return
   parent[i]=p;best[i]=v
   let j=heap.length
   while(j){
     const up=(j-1)>>1
     if(scores[up]<=v)break
     heap[j]=heap[up];scores[j]=scores[up];j=up
   }
   heap[j]=i;scores[j]=v
 }
 add(apron,0,-1)
 for(const gate of portals)add(key(gate.x,gate.y),.2,apron)
 while(heap.length){
   const i=heap[0],v=scores[0],tail=heap.pop(),value=scores.pop()
   if(heap.length){
     let j=0
     while(2*j+1<heap.length){
       let k=2*j+1
       if(scores[k+1]<scores[k])k++
       if(scores[k]>=value)break
       heap[j]=heap[k];scores[j]=scores[k];j=k
     }
     heap[j]=tail;scores[j]=value
   }
   if(v>best[i])continue
   for(let a=0;a<8;a++){
     const j=i+offsets[a]
     if(!clearLane(f,i,j))continue
     add(j,v+(cost[i]+cost[j])*(a<4?.25:.35355339),i)
   }
 }
}
export function lanes(sim,costs,portals){
 const cost=new Float32Array(side*side)
 for(let y=-R;y<=R;y+=.5)for(let x=-R;x<=R;x+=.5){
   const i=index(Math.round(x),Math.round(y))
   const j=index(Math.floor(x),Math.floor(y))
   let c=costs[i]
   if(x%1)c=Math.min(c,costs[i-1])
   if(y%1)c=Math.min(c,costs[i-W],costs[j])
   cost[key(x,y)]=c
 }
 const wall=(x,y)=>inside(x,y)&&sim.at.get(index(x,y))?.id==='wall'
 for(const {x,y,id,plan} of sim.g.builds){
   if(id==='nexus'||id==='road'||id==='belt'||id==='gate'||B[id].trap||id==='portal'&&!plan)continue
   const i=key(x,y)
   cost[i]=0
   if(id==='wall'){
     if(wall(x+1,y))cost[i+1]=0
     if(wall(x,y+1))cost[i+side]=0
   }else if(id!=='wire'&&id!=='claim'){
     const adjoining=offsets.some(d=>{
       const p=point(i+2*d)
       return inside(p.x,p.y)&&sim.at.has(index(p.x,p.y))
     })
     // Adjoining yards share an alley. Isolated buildings have wider roofs.
     if(!adjoining)for(const d of offsets)cost[i+d]=0
   }
 }
 for(let y=-1.5;y<=1.5;y+=.5)for(let x=-1.5;x<=1.5;x+=.5)cost[key(x,y)]=0
 cost[apron]=.5
 const f={cost,paths:new Map()}
 solve(f,portals)
 return f
}

export function access(f,x,y){
 const id=index(x,y)
 if(f.paths.has(id))return f.paths.get(id)
 const k=key(x,y)
 let end=k
 if(!f.cost[k]){
   let score=Infinity
   for(let n=1;n<=2;n++)for(const d of doors){
     const j=k+d*n
     if(!f.cost[j])continue
     const value=f.best[j]+(n===1?0:.55)
     if(value<score){score=value;end=j}
   }
   if(!Number.isFinite(score))return []
 }
 if(!Number.isFinite(f.best[end]))return []
 const path=accessFromLane(f,end).reverse()
 f.paths.set(id,path)
 return path
}
export function speedAt(sim,w,a,b){
 if(w.mode==='sky')return 4.5
 if(a.h!=null||b.h!=null)return .87
 const at=p=>sim.field.cost[key(p.x,p.y)]||1
 const cost=(at(a)+at(b))*.5
 const road=cost<=.51,cart=w.mode==='cart',heavy=w.mode==='golem'
 const pace=road?(cart?1.87:heavy?1.3:1.04):(cart?1.06:heavy?.94:.8)
 return pace*(sim.g.weather===2&&!sim.g.tech.bio5?.6:1)*(cost<.3?1.75:cost>1?1/cost:1)
}
// The material trip and the final hammer strokes share one progress bar.
export const upgradeSeconds=1.5
export function workProgress(w){
 if(!w||w.stranded)return 0
 if(w.labor>0)return 1-.25*w.labor/upgradeSeconds
 const origin=w.path[w.step-1],dest=w.path[w.step]
 if(!dest)return 1
 const fraction=1-dist(w,dest)/Math.max(.001,dist(origin,dest))
 const trip=Math.max(0,Math.min(1,(w.step-1+fraction)/Math.max(1,w.path.length-1)))
 return w.type==='upgrade'?trip*.75:trip
}
export function legacyDelivery(sim,w){
 if(typeof w.path[0]!=='number')return
 const end=tile(w.back?w.path[0]:w.path.at(-1))
 w.destination=end
 const path=sim.pathTo(end.x,end.y,w.mode==='sky')
 if(!path.length){
   w.path=[{x:w.x,y:w.y}];w.step=1;w.stranded=end
   return
 }
 if(w.back)path.reverse()
 let nearest=0
 for(let j=1;j<path.length;j++)if(dist(w,path[j])<dist(w,path[nearest]))nearest=j
 w.path=path;w.step=Math.min(Math.max(1,path.length-1),nearest+1)
 Object.assign(w,{x:path[w.step-1].x,y:path[w.step-1].y})
}
export function homeward(f,p){
 const k=key(Math.round(p.x*2)/2,Math.round(p.y*2)/2)
 let i=k
 if(!f.cost[i]){
   i=doors.map(d=>k+d).filter(j=>Number.isFinite(f.best[j])).sort((a,b)=>f.best[a]-f.best[b])[0]
 }
 if(!Number.isFinite(f.best[i]))return []
 const q=point(i)
 const path=accessFromLane(f,i)
 if(dist(p,q)>.001)path.unshift({x:p.x,y:p.y})
 return path
}
function accessFromLane(f,i){
 const points=[]
 for(;i!==-1;i=f.parent[i]){
   const p=point(i)
   if(f.parent[i]===apron&&dist(p,point(apron))>1)p.warp=true
   points.push(p)
 }
 return [...points,stairs,threshold]
}
export function obstructed(f,p){
 return p.h==null&&!f.cost[key(p.x,p.y)]
}
