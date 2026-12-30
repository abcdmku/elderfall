import {Brush} from './brush.js'
import {fireball} from './fireball.js'
import {frostnova} from './frostnova.js'
import {regrowth} from './regrowth.js'
import {emerge} from './emergence.js'
import {bolt,impact} from './bolts.js'

const spells={fire:fireball,ice:frostnova,heal:regrowth,emerge}

// The impact tick and the falling head share the same world destination.
function meteor(fx,hit,time){
 const u=Math.max(0,(hit.at-time)*4)
 const x=hit.x-u*1.76,z=hit.y-u*.8,h=fx.ground(hit.x,hit.y)+.24+u*3.3
 fx.glow(hit.x,fx.ground(hit.x,hit.y)+.08,hit.y,1.25+.9*u,0xff9321,.95-u*.66)
 for(let i=12;i>=0;i--){
   const q=i/12, fade=1-q, width=.64*fade+.18
   const a=x-q*1.53,y=h+q*2.87,b=z-q*.69
   fx.puff(a,y,b,width*1.35,0x762c23,.6*fade)
   fx.sprite(a,y,b,width,width*1.75,.48,0xff4b06,fade,5,i*.23)
   fx.glow(a,y,b,width*1.72,0xff6008,.48*fade)
   const d=Math.sin(i*39.7)*.39
   fx.line(a+d,y,b,a+d-.17,y+.34,b-.1,.048,0xffca51,fade)
 }
 fx.glow(x,h,z,.56,0xffefb5,1.4)
 fx.flare(x,h,z,.22,1,.48,0xffde77,1)
}

function rime(fx,m,time){
 const x=m.x,z=m.y,y=fx.ground(x,z)+(m.kind===4?.78:.03)
 const fade=Math.min(1,m.freeze*2)
 const size=m.kind===6?1.7:m.kind===3?1.24:.79
 fx.puff(x,y+.16,z,size,0x81caf7,.57*fade)
 for(let j=0;j<4;j++){
   const angle=m.num*2.7+j*1.57
   const px=x+size*.36*Math.sin(angle),pz=z+size*.33*Math.cos(angle)
   const h=size*(.29+.1*Math.cos(angle*4.6))
   fx.tri([px-.08,y,pz],[px+.08,y,pz],[px+.14*Math.sin(angle),y+h,pz+.08],0x3979c7,.84*fade,false,0x7cdeff,0xedffff)
   fx.glow(px,y+h,pz,.15,0xc8efff,fade*(.5+.5*Math.sin(angle+time*3)))
 }
}
export class Magic extends Brush {
 draw(view,time,rx,rz,picks){
   const sim=view.sim,g=sim.g,subframe=time-g.time
   this.begin(view,time)
   let detailed=0
   if(g.fireball)meteor(this,g.fireball,time)
   for(const e of sim.fx){
     if(Math.abs(e.x-view.x)>rx+4||Math.abs(e.y-view.y)>rz+4)continue
     const cast=spells[e.k]
     if(!cast)continue
     if(e.k==='heal'&&e.targets&&!e.measured){
       for(const target of e.targets)target.height??=picks.find(p=>p.data.b?.num===target.num)?.height??1
       e.measured=true
     }
     const age=(e.duration??.95)-e.ttl+subframe
     if(age>=0&&age<(e.duration??.95))cast(this,e,age)
   }
   let frozen=0
   for(const m of g.monsters){
     if(m.freeze>0&&Math.abs(m.x-view.x)<rx&&Math.abs(m.y-view.y)<rz){
       rime(this,m,time)
       if(++frozen===44)break
     }
   }
   for(const s of g.shots){
     if(!s.magic||s.delay>0||Math.abs(s.x-view.x)>rx||Math.abs(s.y-view.y)>rz)continue
     const p=view.position(s)
     bolt(this,s,p.x,p.y,time,detailed++<48)
   }
   for(const e of sim.fx){
     if(!e.magic||Math.abs(e.x-view.x)>rx||Math.abs(e.y-view.y)>rz)continue
     const age=.45-e.ttl+subframe
     if(age<.45)impact(this,e,age,detailed++<80)
   }
   this.end()
 }
}
