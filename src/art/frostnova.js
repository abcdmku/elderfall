const {sin,cos,min,max,PI}=Math
const wet=0x103c61,deep=0x085987,ice=0x37b8fa,sky=0x8ee6ff,rime=0xe7ffff
const clamp=x=>min(1,max(0,x))
const rise=x=>1-(1-clamp(x))**3
const arrival=d=>.055*d+.015*d*d

// A fissure has a dark bed visible even on pale ground. Its white seam
// runs hot only at the advancing front and extinguishes from the root.
function fissure(fx,a,b,width,age,opacity){
  const hot=clamp(1-3.8*age)
  const [left,center,right]=a,[l,c,r]=b
  fx.tri(left,right,l,deep,.4*opacity,false,wet,ice)
  fx.tri(right,l,r,wet,.4*opacity,false,ice,deep)
  fx.line(...center,...c,width*(.16+.08*hot),sky,opacity*(.47+.5*hot))
}

// A thin hooked lip shears away from the ground. Keep the side facing
// the player low so it doesn't swallow units caught just behind it.
function crest(fx,point,d,age,seed,front,side,size){
  if(age<=0)return
  const thaw=clamp((age-.39-.14*cos(seed*3.1))/.62)
  if(thaw>=1)return
  const sweep=rise(age*4.7),lift=rise((age-.035)*5.7)
  const reach=size*sweep*(1-.18*thaw)
  const h=(.32+.17*cos(4.3*seed))*size*lift*(1-thaw**2)*(1-.68*front)
  const w=(.14+.042*sin(seed*3.5))*size*sweep
  const alpha=clamp(age*10)*(1-thaw**2)*(1-.22*front)
  const bend=1.3+1.85*sin(seed*2.3)
  const p=(u,v,y)=>point(d+reach*u,side+w*(v+bend*u*u+.53*thaw),.028+h*y)
  const heel=p(-.19,-.44,0),toe=p(.09,.76,0),rib=p(.34,-.25,.19)
  const bevel=p(.66,-.37,.42),cut=p(.51,.29,.29),tip=p(1,.06,1)
  const top=p(.62+.19*cos(seed),2.32,.33+.31*sin(seed*2.45)),left=p(.71,-2.07,.44+.29*sin(seed))
  fx.line(...toe,...p(-.09,-1.57,0),.49*size,0x0a263c,.74*alpha,false)
  fx.tri(heel,toe,rib,wet,alpha,false,deep,sky)
  fx.tri(toe,rib,cut,deep,alpha,false,sky,ice)
  fx.tri(heel,rib,bevel,deep,.84*alpha,false,sky,ice)
  fx.tri(rib,cut,bevel,ice,alpha,false,deep,rime)
  fx.tri(cut,bevel,tip,ice,alpha,false,sky,rime)
  fx.tri(toe,p(.29,1.15,.17),top,wet,alpha,false,deep,sky)
  fx.tri(toe,top,cut,deep,alpha,false,rime,ice)
  fx.tri(heel,p(.31,-1.13,.14),left,wet,alpha,false,ice,rime)
  fx.tri(heel,left,rib,wet,.86*alpha,false,sky,deep)
  const light=clamp(1-(age-.13)*2.45)
  fx.line(...bevel,...tip,.052,rime,alpha*(.58+.42*light))
  fx.line(...cut,...top,.035,rime,.75*alpha)
  fx.line(...rib,...heel,.041,sky,.55*alpha)
  fx.puff(...p(.18,-.15,.18),1.29*size,0x52bbf9,.72*alpha)
  if(light>0)fx.glow(...rib,.88*size,ice,.76*light*alpha)
  const glint=clamp(1-11*Math.abs(age-.27-.11*sin(seed)))
  if(glint>0)fx.glow(...tip,.3,rime,glint)
}

// Spray leaves the ice in two stages. Coarse chips tumble under gravity
// while the powder drifts sideways in a slower, thinning plume.
function spray(fx,point,t,seed,front){
  const drift=clamp((t-.23-.14*cos(seed))/1.46)
  if(drift>0&&drift<1){
    const a=sin(PI*drift)*(1-.42*front)
    const at=point(1.95+1.4*rise(drift),.29*sin(seed+drift*3),.18+.68*drift)
    fx.puff(...at,.81+drift*1.54,0x8edaff,.62*a)
  }
  for(let j=0;j<6;j++){
    const k=seed*7.13+2.39*j
    const r=1.91+1.06*sin(k),flight=.7+.38*cos(k*2.12)**2
    const u=(t-arrival(r)-.09-.43*sin(k*3.59)**2)/flight
    if(u<=0||u>=1)continue
    const a=sin(PI*u)**.65
    const d=r+(3.98-r)*(.44+.43*cos(2.83*k))*rise(u)
    const b=.36*sin(k+2*u),y=.14+u*(1-u)*(3.7+1.87*sin(k*2.26))*(1-.37*front)
    const q=point(d,b,y),spin=k+u*8
    const l=.04+.082*(1-u)
    const tail=point(d-l*cos(spin),b-.04,y-l*sin(spin))
    if(j%2)fx.tri(q,tail,point(d+.04,b+.04,y-.05),rime,a,false,ice,sky)
    fx.line(...q,...tail,.036,rime,a)
    if(j===0)fx.glow(...q,.17,sky,a*.9)
  }
}

export function frostnova(fx,e,t){
  if(t<0||t>=1.85)return
  const burst=clamp(1-t/.36)**2
  if(burst>0){
    const h=fx.ground(e.x,e.y)+.28
    fx.glow(e.x,h,e.y,2.9,ice,burst)
    fx.glow(e.x,h,e.y,.98,rime,burst)
    fx.flare(e.x,h+.32,e.y,.48,1.8,.17,sky,burst)
  }
  const turn=.38*sin(e.x*2.74+e.y*1.93)
  for(let i=0;i<11;i++){
    const seed=i*2.43+.83
    const angle=i*2*PI/11+turn+.18*sin(2.2*seed),u=cos(angle),v=sin(angle)
    const front=max(0,v),extent=3.79+.21*cos(seed*4.51)
    const point=(d,b,h=.04)=>{
      const x=e.x+u*d-v*b,z=e.y+v*d+u*b
      return [x,fx.ground(x,z)+h,z]
    }
    const time=t-.033*sin(seed)**2
    const run=clamp(time/arrival(extent))
    if(run>0&&run<1){
      const head=extent*run*(1.34-.34*run)
      const a=sin(PI*run)**.7
      fx.glow(...point(head,0,.16),1.42,ice,a*.8)
      fx.puff(...point(head,-.04,.23),.47+run*.81,sky,a*.74)
      fx.puff(...point(head*.81,.2,.16+.37*a),.37+run*.93,0x459aea,a*.48)
    }
    // Successive breaks share a torn edge. Their connected facets read
    // as ice under the grass even when seen nearly edge-on.
    const bend=j=>.24*sin(2.9*(seed+j*1.44))+.21*sin(2*seed)
    let last,offset=.09*cos(seed)
    for(let j=1;j<=6;j++){
      const d=extent*(j-1)/6,next=extent*j/6,age=time-arrival(d)
      if(age<=0)break
      const k=seed+j*1.44
      const step=clamp(age/(arrival(next)-arrival(d)))
      const r=d+(next-d)*step,b=offset+(bend(j)-offset)*step*(j===6?.36:1)
      const width=(.14+.074*sin(2.7*k))*(j===6?.09:1)
      const end=[point(r-.14,b-width),point(r,b),point(r-.22,b+width*.89)]
      const a=clamp((1.15+.15*sin(k)-age)*1.53)*(j===6?.68:1)
      if(a>0){
        if(!last)last=[point(.1,offset-.05),point(.11,offset),point(.04,offset+.07)]
        fissure(fx,last,end,.23+.09*sin(2.7*k),age,a)
        if(j%2===0){
          const drift=(.45+.16*cos(k))*step*(j===4?-1:1)
          const tip=point(d+.53*step,offset+drift,.075)
          if(j===6){
            const toe=point(d+.19*step,offset+drift*.24,.053)
            fx.tri(last[1],toe,tip,deep,a,false,ice,sky)
            fx.line(...toe,...tip,.034,sky,.77*a)
          }else{
            fx.line(...last[1],...tip,.087,deep,.47*a,false)
            fx.line(...last[1],...tip,.032,sky,.69*a)
          }
        }
      }
      offset=b
      last=end
    }
    // Keep the deeply buried lines behind the much brighter leading fins.
    for(const j of [2,4]){
      const d=extent*j/6-.1-.18*sin(seed*j)**2
      const size=j===2?.98+.29*sin(seed):1.13+.15*cos(seed)
      crest(fx,point,d,time-arrival(d)-.026,seed+(j+1)*1.44,front,bend(j),size)
    }
    spray(fx,point,time,seed,front)
  }
  const heart=clamp(1-t/1.08)
  if(heart>0){
    const y=fx.ground(e.x,e.y)
    fx.puff(e.x,y+.16,e.y,2.9,0x1b89c6,.79*heart)
    fx.glow(e.x,y+.2,e.y,1.69,sky,.78*heart)
  }
}
