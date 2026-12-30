import {R,W,clamp,index,inside,hash} from './world.js'
import {B,heroes,names,foes} from './catalog.js'
import {breeze} from './art/breeze.js'
import {Valley} from './valley.js'
import {drawMini} from './minimap.js'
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
// Flecks follow short ballistic arcs. The dust clears as the new roof settles.
function upgradeBurst(c,view,f,roof,showLabel){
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
 c.globalAlpha=Math.min(1,f.ttl*2.2,age*6)
 if(showLabel)label(c,x,top-9-25*(1-Math.exp(-age*2.2)),B[f.id].name+'  ·  Level '+f.level,'#f9d68e')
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
const fogMap=sim=>{
 const raw=document.createElement('canvas'),out=document.createElement('canvas')
 raw.width=raw.height=out.width=out.height=W*4
 let c=raw.getContext('2d')
 c.fillStyle='#172b31';c.fillRect(0,0,W*4,W*4)
 for(let i of sim.g.seen)c.clearRect(i%W*4,Math.floor(i/W)*4,4,4)
 c=out.getContext('2d');c.filter='blur(3px)';c.drawImage(raw,0,0)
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
 constructor(el,mini,sim){
   this.el=el;this.mini=mini;this.sim=sim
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
 miniPoint(x,y){
   let box=this.mini.getBoundingClientRect()
   this.pan((x-box.left)/box.width*2*R-R,(y-box.top)/box.height*2*R-R)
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
  const S=this.sim,g=S.g,vs=this.valley,s=this.size,h=this.dy,c=this.el.getContext('2d')
  const d=B[ui.tool]
  let o=null,point=ui.cursor&&this.point(ui.cursor.x,ui.cursor.y)
  if(d&&point){
    const {x,y}=buildCell(S,point)
    o={x,y,error:S.issue(ui.tool,x,y)}
  }
  vs.draw(this,time,ui,o,point)
  c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,this.w,this.h);c.lineCap='round'
  this.atmosphere(c,time)
  const selected=ui.selected,active=selected?.b||selected?.h||selected?.p||selected?.n
  if(o?.error){
    const [x,y]=this.ground(o.x,o.y)
    label(c,x,y+h*.88,o.error,'#ffb09a')
  }
  let plan
  for(let q of vs.picks)if(q.data.b){
    const b=q.o
    const [x,y]=this.ground(b.x,b.y,q.height+.08)
    if(b.plan||b.upgrading)worksite(c,this,b,q)
    else if(b.hp<B[b.id].hp*b.level){
      c.fillStyle='#19221d';c.fillRect(x-21,y-2,42,5)
      c.fillStyle='#add580';c.fillRect(x-20,y-1,40*b.hp/(B[b.id].hp*b.level),3)
    }
    if(!b.ok||b.off)label(c,x,y,b.off?'Ⅱ':'!','#fec48c')
    else if(B[b.id].input&&!b.plan){
      plan??=S.productionPlan()
      if(S.productionStatus(b,plan).startsWith('Needs'))ring(c,x,y,4,4,'#edbc62','#5e3d26',1.7)
    }
  }
  for(let m of g.monsters){
    const at=this.position(m)
    let [x,y]=this.ground(at.x,at.y,m.boss?1.85:m.kind===4?1.24:.76),w=m.boss?58:22
    if(x< -35||x>this.w+35||y<0||y>this.h)continue
    c.fillStyle='#271c1b';c.fillRect(x-w/2-1,y-1,w+2,5);c.fillStyle='#cf6255';c.fillRect(x-w/2,y,w*Math.max(0,m.hp)/m.max,3)
  }
  for(let shot of g.shots){
    if(shot.delay>0)continue
    const at=this.position(shot)
    let [x,y]=this.ground(at.x,at.y,.57),color=shot.enemy?'#ed6e7d':shot.magic?'#83edff':'#ffdf84'
    if(x< -20||x>this.w+20||y< -20||y>this.h+20)continue
    let a=Math.atan2(shot.ty-shot.y,shot.tx-shot.x)
    stroke(c,[[x,y],[x-14*Math.cos(a),y-14*Math.sin(a)]],color,2)
    if(shot.magic)haze(c,x,y,s*.22,color+'bf')
    ring(c,x,y,2,2,'#fff')
  }
  for(let f of S.fx){
    if(f.k==='upgrade'){
      const q=vs.picks.find(q=>q.data.b?.num===f.num)
      if(q)upgradeBurst(c,this,f,q.height,this.w>800||selected?.b!==q.o)
      continue
    }
    if(f.k==='delivery'){
      const [x,y]=this.ground(f.x,f.y,.5)
      c.globalAlpha=Math.min(1,f.ttl*2.6,(1.5-f.ttl)*6)
      c.font='600 16px "Source Sans 3"';c.textAlign='center'
      const text='+'+f.n+' '+names[f.id],py=y-20*(1.5-f.ttl)
      c.lineWidth=3;c.strokeStyle='#202719db';c.strokeText(text,x,py)
      c.fillStyle='#fff3c0';c.fillText(text,x,py)
      c.globalAlpha=1
      continue
    }
    let [x,y]=this.ground(f.x,f.y,.32),color=({ice:'#96deff',heal:'#7bfd82',build:'#ffdf79',fire:'#ff8a42',hurt:'#ff3c13'})[f.k]||'#ffdf8a'
    let r=({ice:4,heal:4,fire:3,build:.82})[f.k]||.53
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
  drawMini(this)
 }
}
