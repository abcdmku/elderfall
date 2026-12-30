import {buildingScale} from '../catalog.js'

// Muzzle height, painted edge, emitted light and the hot filament.
const inks={
 hero:    [.77,0x284fbc,0x37d4ff,0xedffff],
 shaman:  [.84,0x6d143c,0xff3a60,0xffce83],
 mage:    [2.12,0x3f269b,0xa479ff,0xf4eaff],
 spire:   [2.07,0x3142bd,0x588aff,0xecffff],
 storm:   [2.27,0x174595,0x3dbdff,0xeaffff],
 beam:    [1.8,0x863194,0xfd74e3,0xfffff9],
 sentinel:[2.43,0xb96c2d,0xffb634,0xfffeda],
 frost:   [1.92,0x2475aa,0x77e1ff,0xebfffd],
 phoenix: [2.36,0xb12517,0xff6712,0xffef89],
 gravity: [.23,0x291546,0xb061f3,0xffcef7],
 necro:   [2.09,0x14363d,0x31e7ad,0xe3ff90],
 tree:    [2.17,0x376528,0x96da31,0xfffaca]
}
const {min,max,hypot,sin,cos}=Math
const electric=k=>k==='spire'||k==='storm'
const hitHeight=s=>s.enemy?1.05:s.victim===6?1.37:s.victim===4?1:s.victim===3?.71:.41
const muzzle=(s,h)=>s.relay ? .43 : h>1 ? (h+(s.level-1||0)*.27)*buildingScale(s.kind,s.ox,s.oy) : h

// A return stroke can outlive a short hop, which often resolves in one tick.
// Both layers follow the same moving elbows, anchored at the two contacts.
function discharge(fx,s,x,h,z,time,a){
 const [height,,rim,core]=inks[s.kind],ox=s.ox??x,oz=s.oy??z
 const dx=ox-x,dz=oz-z,length=hypot(dx,dz)
 if(length<.03)return
 const dh=fx.ground(ox,oz)+muzzle(s,height)-h,seed=ox*2.1-oz*1.7
 const bend=min(.21,length*.12),w=s.kind==='storm'?.04:.03
 let px=x,ph=h,pz=z
 for(let i=1;i<=9;i++){
   const u=i/9,k=seed+i*2.79,span=i===9?0:bend
   const deflect=span*(sin(k+time*14)+.45*sin(k*4-time*31))/length
   const qx=x+dx*u-dz*deflect,qz=z+dz*u+dx*deflect
   const qh=h+dh*u+span*(.48+.83*cos(k*3+time*18))
   fx.line(px,ph,pz,qx,qh,qz,w*4,rim,a*.66)
   fx.line(qx,qh,qz,px,ph,pz,w*1.7,core,a)
   if(i===3||i===6){
     const kick=span*(i===3?1.4:-1.4)/length
     const bx=qx+dz*kick,bh=qh+span*cos(k),bz=qz-dx*kick
     fx.line(qx,qh,qz,bx,bh,bz,w*1.5,rim,a*.9)
     fx.line(bx,bh,bz,bx+dx*.075,bh-.13,bz+dz*.075,w*.89,core,a*.72)
   }
   px=qx;ph=qh;pz=qz
 }
}

export function bolt(fx,s,x,z,time,detail){
 const k=s.kind,[height,ink,rim,core]=inks[k]||inks.hero
 // Old saves can contain an in-flight projectile without a recorded muzzle.
 const ox=s.ox??x,oz=s.oy??z,dx=ox-x,dz=oz-z
 const run=hypot(dx,dz),span=max(.001,run+hypot(s.tx-x,s.ty-z))
 const u=run/span,high=fx.ground(ox,oz)+muzzle(s,height)
 const drop=fx.ground(s.tx,s.ty)+hitHeight(s)-high
 const straight=electric(k)||k==='beam'||k==='sentinel'
 const lift=straight?0:min(.94,span*(k==='phoenix'?.23:.09))
 const h=high+drop*u+4*lift*u*(1-u)
 const r=k==='phoenix'?.19:k==='beam'?.078:.12
 fx.glow(x,h,z,r*5,rim,.72)
 fx.glow(x,h,z,r*2.1,core,1)
 if(run<.006)return
 if(!detail){
   const back=min(1,.46/max(run,.001))
   fx.line(x,h,z,x+dx*back,h+(high-h)*back,z+dz*back,.055,rim,.9)
   return
 }
 if(electric(k)){discharge(fx,s,x,h,z,time,1);return}
 if(straight){
   const width=k==='sentinel'?.072:.04
   fx.line(x,h,z,ox,high,oz,width*3.5,ink,.69,false)
   fx.line(x,h,z,ox,high,oz,width*3,rim,.78)
   fx.line(x,h,z,ox,high,oz,width,core,1)
   fx.line(ox,high,oz,x,h,z,width,core,1)
   fx.glow(ox,high,oz,.42,rim,.88)
   return
 }
 // Sample the same parabola behind the head. A much thinner ribbon corkscrews
 // around it, falling away into motes as it loses energy.
 const tail=min(run,k==='phoenix'?2:1.52),inv=1/run
 let px=x,ph=h,pz=z,ax=x,ah=h,az=z
 for(let i=1;i<=5;i++){
   const f=i/5,v=u-tail*f/span,fade=1-f*.84
   const qx=x+dx*tail*f*inv,qz=z+dz*tail*f*inv,qh=high+drop*v+4*lift*v*(1-v)
   const twist=time*13+i*1.06+ox,spread=r*(.26+f)
   const d=spread*sin(twist)*inv,bx=qx-dz*d,bz=qz+dx*d,bh=qh+spread*cos(twist)
   // Overlap strokes beyond each joint so the taper never breaks the trail.
   const ext=i===5?0:.81
   const X=qx+(qx-px)*ext,H=qh+(qh-ph)*ext,Z=qz+(qz-pz)*ext
   fx.line(px,ph,pz,X,H,Z,r*2*fade,ink,.50*fade,false)
   fx.line(px,ph,pz,X,H,Z,r*1.35*fade,i<3?core:rim,.98*fade)
   fx.line(qx,qh,qz,px,ph,pz,r*.83*fade,rim,.77*fade)
   fx.line(ax,ah,az,bx,bh,bz,.061*fade,rim,fade)
   fx.glow(bx,bh,bz,.16,rim,fade)
   px=qx;ph=qh;pz=qz;ax=bx;ah=bh;az=bz
 }
 fx.flare(x,h,z,r,r*3.4,-time*4,core,.92)
}

export function impact(fx,e,t,detail){
 if(t<0||t>=.45)return
 const {x,y:z,kind:k}=e,[,ink,rim,core]=inks[k]||inks.hero
 const h=fx.ground(x,z)+hitHeight(e),p=t/.45,a=1-p
 const size=e.blast?min(1.6,.86+e.blast*.23):.78
 fx.glow(x,h,z,size*(1+p),rim,.86*a*a)
 fx.glow(x,h,z,size*.55,core,a*a)
 if(!detail)return
 const arc=electric(k)
 if(arc&&t<.13)discharge(fx,e,x,h,z,t,(1-t/.13)**2)
 const seed=x*1.7-z*2.1
 const flash=max(0,1-p*3)
 if(flash&&!arc){
   fx.flare(x,h,z,.13,size*1.38,seed,core,flash)
   fx.flare(x,h,z,.08,size*.92,seed+1.57,rim,flash)
 }
 if(!arc)fx.puff(x,h+p*.24,z,size*(.4+p*.54),ink,.46*a)
 // Sparks decelerate sideways before dropping. A gravitational strike
 // pulls them back into the core while a frost hit fractures into slivers.
 const n=arc?4:e.blast?11:6,scale=k==='gravity'?4*p*a:1-a*a
 for(let i=0;i<n;i++){
   const angle=seed+i*2.4+p*(k==='gravity'?3:.18)
   const radius=size*(.42+.27*cos(seed+i*3.8)),dx=radius*cos(angle),dz=radius*sin(angle)
   const up=size*(.45+.64*sin(i*7.9)),dy=p*(up-.83*p)
   const sx=x+dx*scale,sh=h+dy,sz=z+dz*scale
   const stretch=(k==='frost'?.63:.4)*a*(k==='gravity'?a-p:1)
   fx.line(sx,sh,sz,sx-dx*stretch,sh-.16*(up-1.66*p)*a,sz-dz*stretch,k==='frost'?.082:.041,i%2?rim:core,a)
   if(!arc&&i%3===0)fx.glow(sx,sh,sz,.17*a,rim,a)
 }
}
