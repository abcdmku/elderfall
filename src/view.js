import {R,W,clamp,index,inside,hash} from './world.js'
import {B,heroes,names,foes} from './catalog.js'
import {breeze} from './art/breeze.js'
import {Valley} from './valley.js'
import {walkingY,buildCell} from './land.js'
import {workProgress,upgradeSeconds} from './freight.js'

const ring=(c,x,y,rx,ry,fill,edge,w=1.4)=>{
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
 if(fill){c.fillStyle=fill;c.fill()}
 if(edge){c.lineWidth=w;c.strokeStyle=edge;c.stroke()}
}
function haze(c,x,y,r,color){
 if(r<=0)return
 const gradient=c.createRadialGradient(x,y,0,x,y,r)
 gradient.addColorStop(0,color);gradient.addColorStop(1,color.slice(0,7)+'00')
 c.fillStyle=gradient;c.fillRect(x-r,y-r,r*2,r*2)
}
function label(c,x,y,text,color='#fff4db'){
 c.font='600 14px "Source Sans 3",sans-serif'
 const w=c.measureText(text).width+22
 x=clamp(x,w/2+6,innerWidth-w/2-6)
 c.beginPath();c.roundRect(x-w/2,y-13,w,26,4);c.fillStyle='#10201eef';c.fill()
 c.fillStyle=color;c.textAlign='center';c.fillText(text,x,y+5)
}
function stroke(c,pts,color,w=1.5,pattern=[],shift=0){
 if(!pts.length)return
 c.beginPath();c.lineWidth=w;c.strokeStyle=color;c.setLineDash(pattern);c.lineDashOffset=shift
 for(let p of pts)c.lineTo(...p)
 c.stroke();c.setLineDash([]);c.lineDashOffset=0
}
let supplyArt
function resourcePin(c,view,node,plot){
 const [x,y]=view.ground(node.x,node.y)
 if(!supplyArt.naturalWidth)return
 const i=Object.keys(names).indexOf(node.k)
 if(i<0)return
 const w=supplyArt.naturalWidth/6,h=supplyArt.naturalHeight/5
 const lift=clamp(view.size*1.25,37,90)
 const scale=clamp(view.size/56,1,1.3)
 c.save()
 c.translate(x,y-lift)
 c.scale(scale,scale)
 c.beginPath();c.roundRect(-17,-32,34,32,6)
 c.moveTo(-6,-1);c.lineTo(0,6);c.lineTo(6,-1)
 c.fillStyle='#122722';c.fill()
 c.lineWidth=1;c.strokeStyle='#ddc186';c.stroke()
 c.drawImage(supplyArt,i%6*w,Math.floor(i/6)*h,w,h,-15,-31,30,30)
 c.restore()
 if(plot){
   const [u,v]=view.ground(plot.x,plot.y)
   stroke(c,[[u,v-2],[u,v-28]],'#302621',3.5)
   stroke(c,[[u,v-2],[u,v-28]],'#e2c07d',1.8)
   c.beginPath();c.moveTo(u+1,v-29);c.lineTo(u+18,v-24);c.lineTo(u+1,v-19)
   c.fillStyle='#a4f7af';c.fill()
 }
}
function brokenLink(c,x,y){
 c.save()
 c.translate(x,y)
 ring(c,0,0,12,12,'#481e19','#ff876e',1.8)
 c.rotate(-Math.PI/4)
 c.lineWidth=2.2;c.strokeStyle='#fff0cf'
 for(let i=0;i<2;i++){
   c.beginPath();c.moveTo(-2,-3);c.arc(-5,0,3,-Math.PI/2,Math.PI/2,true)
   c.lineTo(-3,3);c.stroke()
   c.rotate(Math.PI)
 }
 stroke(c,[[3,-7],[-3,7]],'#ff9377',2.3)
 c.restore()
}
// Flecks follow short ballistic arcs. The dust clears as the new roof settles.
function upgradeBurst(c,view,f,roof){
 const age=2.4-f.ttl,s=view.size,h=view.dy
 const [x,y]=view.ground(f.x,f.y),top=view.ground(f.x,f.y,roof)[1]
 const p=Math.min(1,age/1.15)
 if(p<1){
   c.globalAlpha=(1-p)**2
   haze(c,x,(y+top)*.5,s*1.28,'#ffe6a7da')

   for(let i=0;i<32;i++){
     const a=i*2.4,spread=.36+p*(.5+hash(i,2)*.62)
     const px=x+s*Math.sin(a)*spread,py=y+h*Math.cos(a)*spread*.68
     if(i%3===0){
       haze(c,px,py-s*p*.28,s*(.19+p*.38),'#eed2a79a')
       continue
     }
     const rise=(.58+hash(i,3))*p*(2.3-1.6*p)*Math.max(s,y-top)
     c.globalAlpha=Math.min(1,2*(1-p))
     haze(c,px,py-rise,.096*s,'#ffcd6bbb')
     stroke(c,[[px,py-rise],[px+s*.018*Math.sin(a),py-rise-s*.044]],'#fff4bb',1.9)
   }
 }
 c.globalAlpha=1
}
function worksite(c,view,b,q){
 const w=view.sim.g.workers.find(w=>w.num===b.num&&!w.back&&(w.type==='build'||w.type==='upgrade'))
 const [x,y]=view.ground(b.x,b.y,q.height+.17)
 const progress=workProgress(w)
 c.fillStyle='#20271e';c.fillRect(x-22,y-3,44,6)
 c.fillStyle='#f9c06a';c.fillRect(x-21,y-2,Math.max(2,42*progress),4)
 if(!w||w.stranded)return
 if(w.labor>0){
   const [tx,ty]=view.ground(w.x,w.y,.25)
   const t=((upgradeSeconds-w.labor)*2)%1
   const s=view.size
   c.globalAlpha=1-t
   for(let j=0;j<9;j++){
     const u=t*(hash(j,7)-.5),v=t*(.28+.48*hash(j,8)-.65*t)
     ring(c,tx+s*u,ty-s*v,1.5,1.5,j%2?'#ffdc85':'#925429')
   }
   haze(c,tx,ty-s*.12,s*(.16+t*.35),'#fdd694a3')
   c.globalAlpha=1
 }
}
// Mist is world-anchored, so panning reveals continuous folds of cloud.
// Its colour field is independent of unexplored resources and terrain.
let mist
function cloudLayer(){
 if(mist)return mist
 mist=document.createElement('canvas')
 const size=mist.width=mist.height=W*4,c=mist.getContext('2d')
 const image=c.createImageData(size,size)
 const noise=(x,y)=>{
   const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
   const a=u*u*(3-2*u),b=v*v*(3-2*v)
   return (hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)+(hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const warp=noise(x/15,y/18)*16,uv=y+warp
   const density=noise(x/31,uv/18)*.47+noise((x+warp)/12,uv/6)*.32+noise(x/5,uv/3)*.16+hash(x,y)*.05
   const v=Math.pow(density,2.25)
   const i=(x+size*y)*4
   image.data[i]=13+74*v
   image.data[i+1]=31+85*v
   image.data[i+2]=38+88*v
   image.data[i+3]=255
 }
 c.putImageData(image,0,0)
 return mist
}
const fogMap=sim=>{
 const raw=document.createElement('canvas'),out=document.createElement('canvas')
 raw.width=raw.height=out.width=out.height=W*4
 let c=raw.getContext('2d')
 c.fillStyle='#172b31';c.fillRect(0,0,W*4,W*4)
 for(let i of sim.g.seen)c.clearRect(i%W*4,Math.floor(i/W)*4,4,4)
 c=out.getContext('2d');c.filter='blur(3px)';c.drawImage(raw,0,0)
 c.filter='none';c.globalCompositeOperation='source-in';c.drawImage(cloudLayer(),0,0)
 return out
}
export class View{
 // Simulation ticks at 20 Hz. Interpolate the last completed step in render
 // space, keeping input, damage, deliveries and save data authoritative.
 previous=new WeakMap()
 beforeStep(){
   const g=this.sim.g
   for(const list of [g.heroes,g.workers,g.monsters,g.shots])for(const o of list){
     let p=this.previous.get(o)
     if(!p){p={};this.previous.set(o,p)}
     p.fromX=o.x;p.fromY=o.y;p.fromWalk=o.walked??0
   }
 }
 position(o){
   const p=this.previous.get(o)
   if(!p||Math.abs(o.x-p.fromX)>1.5||Math.abs(o.y-p.fromY)>1.5)return o
   p.x=p.fromX+(o.x-p.fromX)*this.alpha
   p.y=p.fromY+(o.y-p.fromY)*this.alpha
   if(o.walked!=null)p.walked=p.fromWalk+(o.walked-p.fromWalk)*this.alpha
   return p
 }
 constructor(el,sim){
   this.el=el;this.sim=sim
   if(!supplyArt){
     supplyArt=new Image()
     supplyArt.src=new URL('../assets/goods/supplies.webp',import.meta.url).href
   }
   this.x=this.y=0;this.z=1;this.keys=new Set()
   this.valley=new Valley(document.getElementById('landscape'))
   this.resize()
 }
 resize(){
   this.w=innerWidth;this.h=innerHeight
   this.dpr=Math.min(devicePixelRatio,1.65)
   this.el.width=this.w*this.dpr;this.el.height=this.h*this.dpr
   this.valley.resize(this.w,this.h,this.dpr)
   this.refresh()
 }
 refresh(){
   this.pitch=.63;this.rise=Math.sqrt(1-this.pitch**2)
   this.size=clamp(Math.min(this.w/18.7,this.h/10.74),40,128)*this.z
   this.dy=this.size*this.pitch;this.ox=this.w*.5;this.oy=this.h*.513
 }
 screen(x,y,height=0){return [this.ox+(x-this.x)*this.size,this.oy+(y-this.y)*this.dy-height*this.rise*this.size]}
 ground(x,y,z=0){return this.screen(x,y,walkingY(x,y,this.sim.g.seed)+z)}
 point(px,py){
   const x=(px-this.ox)/this.size+this.x,z=(py-this.oy)/this.dy+this.y
   let y=z
   for(let i=0;i<3;i++)y=z+this.rise*walkingY(x,y,this.sim.g.seed)/this.pitch
   return {x,y}
 }
 pan(x,y){this.x=clamp(x,-R+1,R-1);this.y=clamp(y,-R+1,R-1)}
 focus(x,y){this.pan(x,y)}
 zoom(z,x=this.ox,y=this.oy){
   const a=this.point(x,y);this.z=clamp(z,.43,2.15);this.refresh()
   const b=this.point(x,y);this.pan(this.x+a.x-b.x,this.y+a.y-b.y)
 }
 pick(px,py){
   const S=this.sim
   let {x,y}=this.point(px,py)
   let candidate=null,fore=-Infinity
   const test=(data,o,h,w)=>{
    const [a,b]=this.ground(o.x,o.y)
    const dx=(px-a)/this.size,dy=(b-py)/this.size
    if(Math.abs(dx)>w*.53||dy< -w*.225||dy>h*.79)return
    // In dense towns, a rear doorstep wins over the roof in front of it.
    const score=(data.h||data.m?.kind===4?1:0)-Math.abs(dy-.21)-Math.abs(dx)*.46
    if(score>fore){candidate=data;fore=score}
   }
   for(let q of this.valley.picks||[]){
     if(q.data.b||S.seen[index(q.o.x,q.o.y)])test(q.data,q.o,q.height,q.width)
   }
   for(let h of S.g.heroes)test({kind:'hero',h},h,.83,.55)
   for(let m of S.g.monsters)if(m.hp>0)test({kind:'foe',m},m,m.boss?1.92:m.kind===4?1.3:.75,.58)
   if(candidate)return candidate
   x=Math.round(x);y=Math.round(y)
   if(!inside(x,y))return null
   const b=S.at.get(index(x,y)),n=S.nodes.get(index(x,y))
   if(b)return {kind:'building',b}
   if(n&&S.seen[index(x,y)])return {kind:'node',n}
   return {kind:'tile',x,y}
 }
 atmosphere(c,t){
  const S=this.sim,g=S.g,s=this.size
  if(this.seen!==g.seen.length||this.seed!==g.seed){
   this.seen=g.seen.length;this.seed=g.seed;this.fog=fogMap(S)
  }
  if(!g.won){
   const [x,y]=this.screen(-R-.5,-R-.5)
   c.drawImage(this.fog,x,y,s*W,this.dy*W)
   for(let p of g.rifts)if(!p.sealed&&!S.seen[index(p.x,p.y)]){
     const [a,b]=this.screen(p.x,p.y)
     ring(c,a,b,4,4,'#e28b79','#6a3233',2)
   }
  }
  for(let p of this.valley.fissures){
    if(!S.seen[index(p.x,p.y)])continue
    const [x,y]=this.ground(p.x,p.y,.62)
    haze(c,x,y,s*.8,'#a64aa84d')
    for(let i=0;i<19;i++){
      const d=(i*.47+.28*t)%1
      c.globalAlpha=Math.sin(d*3.14)
      haze(c,x+s*(Math.sin(t+d*5+2*i)*(.44-d*.28)),y-s*(d*1.46-.35),s*(i%3?.047:.155),i%3?'#ffc1d9ed':'#df8fb57c')
    }
    c.globalAlpha=1
  }
  for(const b of g.builds){
    if(b.off||b.plan||!b.ok)continue
    const ch=b.id==='nexus'?[1.24,2.59,-.21]:b.id==='house'?[-.18,1.18,-.16]:b.id==='smelt'||b.id==='forge'?[0,1,0]:null
    if(ch){
      const [x,y]=this.ground(b.x+ch[0],b.y+ch[2],ch[1])
      if(x< -80||x>this.w+80||y< -40||y>this.h+90)continue
      for(let i=0;i<11;i++){
       let u=(t*.25+i/11)%1
       c.globalAlpha=.4*(1-u)
       haze(c,x+s*(u*.38+.033*Math.sin(t+i)),y-s*(u*.77),s*(.06+u*.195),'#f9f3d8b3')
      }
      c.globalAlpha=1
    }
  }
  breeze(c,this,t)
  if(g.weather){
    c.fillStyle=['','#1d43782b','#dcefff48','#ffae5431','#67398a4d','#1610336b'][g.weather]
    c.fillRect(0,0,this.w,this.h)
    if(g.weather<5)for(let j=0;j<170;j++){
      let x=(hash(j,1)*this.w+t*(g.weather===3?280:50))%this.w,y=(hash(j,2)*this.h+t*(g.weather===1?450:54))%this.h
      stroke(c,[[x,y],[x+1,y+(g.weather===1?11:1)]],g.weather===4?'#be80fecc':'#fff9e977',g.weather===1?1:2)
    }
  }
 }
 draw(time,ui,alpha=1){
  this.alpha=alpha
  const S=this.sim,g=S.g,vs=this.valley,s=this.size,c=this.el.getContext('2d')
  const d=B[ui.tool]
  let o=null,point=ui.cursor&&this.point(ui.cursor.x,ui.cursor.y)
  if(d&&point){
    const {x,y}=buildCell(S,point)
    o={x,y,error:S.issue(ui.tool,x,y)}
  }
  vs.draw(this,time,ui,o,point)
  c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,this.w,this.h);c.lineCap='round'
  this.atmosphere(c,time)
  vs.marks.onFog(c,this)
  if(o?.error&&ui.issue?.id===ui.tool){
    // A canopy can hide the rejected ground cell. Pin the last failed tap.
    const [x,y]=this.ground(o.x,o.y)
    c.beginPath();c.roundRect(x-11,y-32,22,22,5)
    c.moveTo(x-5,y-11);c.lineTo(x,y-4);c.lineTo(x+5,y-11)
    c.fillStyle='#ad3423';c.fill()
    for(const s of [-1,1])stroke(c,[[x-4,y-21-4*s],[x+4,y-21+4*s]],'#fff8df',2.6)
  }
  const selected=ui.selected,active=selected?.b||selected?.h||selected?.p||selected?.n
  if(selected?.n&&!S.claim[index(active.x,active.y)])resourcePin(c,this,active,vs.marks.proposedClaim)
  for(let q of vs.picks)if(q.data.b){
    const b=q.o
    const [x,y]=this.ground(b.x,b.y,q.height+.08)
    if(ui.grid&&!b.plan&&!b.off&&!b.ok)brokenLink(c,x,y-13)
    if(b.plan||b.upgrading)worksite(c,this,b,q)
    else if(b.hp<B[b.id].hp*b.level){
      c.fillStyle='#19221d';c.fillRect(x-21,y-2,42,5)
      c.fillStyle='#add580';c.fillRect(x-20,y-1,40*b.hp/(B[b.id].hp*b.level),3)
    }
  }
  // Reserve short rows of screen space, bounded by the viewport even for
  // a dense wave. Never stack bars more than three rows above a creature.
  const cols=Math.ceil(this.w/6)+24,cells=cols*(Math.ceil(this.h)+8)
  if(g.monsters.length){
    if(!this.barSlots||this.barSlots.length<cells)this.barSlots=new Uint8Array(cells)
    else this.barSlots.fill(0,0,cells)
  }
  for(let m of g.monsters){
    if(m.hp<=0)continue
    const at=this.position(m)
    let [x,y]=this.ground(at.x,at.y,m.boss?2.12:m.kind===4?1.24:m.kind===3?1.3:m.kind===2?1.04:.84),w=m.boss?58:22
    if(x< -35||x>this.w+35||y<0||y>this.h)continue
    let row=Math.round(y),min=Math.max(0,row-21)
    const start=Math.floor((x-w/2-2)/6)+12,end=Math.ceil((x+w/2+2)/6)+12
    for(;row>=min;row-=7){
      const offset=cols*row
      let i=start
      while(i<end&&!this.barSlots[offset+i]&&!this.barSlots[offset+6*cols+i])i++
      if(i!==end)continue
      for(let j=offset;j<=offset+6*cols;j+=cols)this.barSlots.fill(1,j+start,j+end)
      break
    }
    if(row<min&&!m.boss)continue
    y=Math.max(0,row);x=Math.round(x)
    c.fillStyle='#271c1b';c.fillRect(x-w/2-1,y-1,w+2,5);c.fillStyle='#f47660';c.fillRect(x-w/2,y,w*m.hp/m.max,3)
  }
  for(let shot of g.shots){
    if(shot.delay>0||shot.magic)continue
    const at=this.position(shot)
    let [x,y]=this.ground(at.x,at.y,.57),color=shot.enemy?'#ed6e7d':'#ffdf84'
    if(x< -20||x>this.w+20||y< -20||y>this.h+20)continue
    let a=Math.atan2(shot.ty-shot.y,shot.tx-shot.x)
    stroke(c,[[x,y],[x-14*Math.cos(a),y-14*Math.sin(a)]],color,2)
    ring(c,x,y,2,2,'#fff')
  }
  for(let f of S.fx){
    if(f.k==='upgrade'){
      const q=vs.picks.find(q=>q.data.b?.num===f.num)
      if(q)upgradeBurst(c,this,f,q.height)
      continue
    }
    if(f.magic||f.duration||f.k==='emerge'||f.k==='delivery')continue
    let [x,y]=this.ground(f.x,f.y,.32),color=f.k==='build'?'#ffdf79':f.k==='hurt'?'#ff3c13':'#ffdf8a'
    let r=f.k==='build'?.82:.53
    let t=clamp(f.ttl/(r>.6?.65:.24),0,1)
    c.globalAlpha=t;haze(c,x,y,r*s,color+'ab');c.globalAlpha=1
  }
  const a=ui.hover
  if(!ui.tool&&a&&ui.cursor&&a.kind!=='tile'){
    const o=a.b||a.n||a.h||a.p||a.m
    const age=performance.now()-ui.hoverAt
    if(age>400&&age<4000&&active!==o){
      const title=a.b?B[o.id].name+(o.plan?' · Building':o===S.hub?'':' · Level '+o.level):
       a.n?names[o.k]:a.p?o.sealed?'Reclaimed grove':'Corruption portal':a.h?heroes[o.id].name:foes[o.kind]
      label(c,ui.cursor.x,ui.cursor.y-24,title)
    }
  }
 }
}