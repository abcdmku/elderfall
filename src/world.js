import {biomes} from './catalog.js'
export const R=48, W=R*2+1, index=(x,y)=>(y+R)*W+x+R
export const tile=i=>({x:i%W-R,y:Math.floor(i/W)-R})
export const inside=(x,y)=>Math.abs(x)<=R&&Math.abs(y)<=R
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))
export function hash(x,y,s=0){
 let a=(Math.imul(x,198491317)^Math.imul(y,6542989)^s)>>>0
 a=Math.imul(a^(a>>>16),0x7feb352d)
 a=Math.imul(a^(a>>>15),0x846ca68b)
 return ((a^(a>>>16))>>>0)/4294967296
}
export function river(y,s){
 return -6.8+.75*Math.cos((y+.8)*.68)-.32*Math.sin(y*.77)+Math.min(5,Math.max(0,Math.abs(y)-9)*.25)*Math.sin(y*.21+s)
}
export function generate(seed){
 const regions=new Uint8Array(W*W), nodes=[], rifts=[], ground=new Uint8Array(W*W)
 const theta=hash(seed,4)*Math.PI*2
 const at=(x,y)=>hash(x,y,seed)
 function deposit(x,y,k,art,size){
   nodes.push({x,y,k,art:'n'+art,size,available:0})
 }
 for(let y=-R;y<=R;y++)for(let x=-R;x<=R;x++){
  let r=Math.hypot(x,y),a=(Math.atan2(y,x)+theta+Math.PI*4+.105*Math.sin(r*.56)+.04*Math.cos(x))%(Math.PI*2)
  let b=r<13+Math.sin(x/3)+Math.cos(y/4)?0:1+Math.floor(a*7/(2*Math.PI))
  regions[index(x,y)]=b
  const water=Math.abs(x-river(y,seed))<1.11
  if(water)ground[index(x,y)]=1
  if(water||Math.abs(x)<10&&Math.abs(y)<8)continue
  const roll=at(x,y),v=at(x+86,y),patch=at(Math.floor(x/3),Math.floor(y/3))
  if(roll<.06)deposit(x,y,['stone','ironore','manashards','herbs'][Math.floor(v*4)],[4,5,6,8][Math.floor(v*4)],.98)
  else if(roll<.08)deposit(x,y,biomes[b][2],[8,3,7,5,7,6,10,9][b],1.35)
  else if(roll<.13+(b===1?.55:.37)*patch**2)deposit(x,y,'wood',b===5||b===1?1:v<.26?2:v<.58?3:0,1.3+patch*.4)
 }
 // The founding valley has reliable starter deposits on every seed.
 for(const [k,art,points] of [
  ['wood',1,[[-5,-3],[-4,-4],[-6,-4],[-5,-5],[-4,-5],[-2,-6],[3,-7],[5,-6],[6,-7],[7,-7],[9,3],[8,4],[7,5],[6,6],[4,7],[-4,7],[-3,6],[-1,7],[2,8],[-8,-3],[-9,-2],[-9,4]]],
  ['wood',3,[[-6,-3],[-3,-5],[-1,-7],[1,-7],[2,-6],[4,-6],[6,-6],[8,3],[8,5],[5,6],[-5,6],[-5,5],[-9,-4],[-9,6],[-7,-1],[9,0]]],
  ['stone',4,[[-4,3],[-5,3],[-4,4],[4,-4],[5,-4],[6,4]]],
  ['ironore',5,[[5,2],[6,2],[5,3],[-7,-5]]],
  ['manashards',6,[[1,-4],[2,-4],[-2,4],[-3,4],[7,-5]]],
  ['herbs',8,[[2,5],[-5,0],[-3,-3],[7,1]]]
 ])for(const [x,y] of points)if(!ground[index(x,y)])deposit(x,y,k,art===3&&at(x,y)>.5?0:art,art<4?1.36+at(x,y)*.43:.93+at(x,y)*.38)
 for(let j=0;j<8;j++){
  let angle=(j-.5)*Math.PI*2/7-theta,r=21+at(j,77)*10
  let x=j===0?7:Math.round(Math.cos(angle)*r),y=j===0?-4:Math.round(Math.sin(angle)*r)
  while(ground[index(x,y)])x++
  rifts.push({x,y,b:j,sealed:false})
  regions[index(x,y)]=j
 }
 return {seed,regions,ground,nodes:nodes.filter(n=>!rifts.some(p=>dist(n,p)<1.85)),rifts}
}

// One weighted shortest-path field shared by every land hauler.
export function routes(costs,gates){
 let best=new Float64Array(W*W).fill(Infinity),parent=new Int32Array(W*W).fill(-1)
 const root=index(0,0),heap=[]
 function push(k,d,p){
   if(best[k]<=d+.000001)return
   best[k]=d; parent[k]=p
   let j=heap.length
   while(j>0&&heap[(j-1)>>1].d>d){heap[j]=heap[(j-1)>>1];j=(j-1)>>1}
   heap[j]={k,d}
 }
 push(root,0,-1)
 for(const gate of gates)push(index(gate.x,gate.y),.2,root)
 while(heap.length){
  let {k,d}=heap[0],last=heap.pop(),j=0
  if(heap.length){
   while(2*j+1<heap.length){
    let c=2*j+1
    if(heap[c+1]?.d<heap[c].d)c++
    if(heap[c].d>=last.d)break
    heap[j]=heap[c]; j=c
   }
   heap[j]=last
  }
  if(best[k]<d-.0001)continue
  let {x,y}=tile(k)
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
    if((a||b)&&inside(x+a,y+b)){
     let next=k+a+b*W
     push(next,d+(costs[k]+costs[next])*(a&&b?.7071:.5),k)
    }
  }
 }
 return parent
}

