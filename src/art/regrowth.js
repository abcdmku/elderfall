// Regrowth • light races along the ground, then the tips unfurl into the wind.
const {cos,sin,PI,min,max,hypot}=Math
const clamp=x=>min(1,max(0,x))
const open=x=>1-(1-clamp(x))**3
const pulse=x=>sin(PI*clamp(x))
const teal=0x086650,jade=0x20dc83,fern=0x80ff84,dew=0xe1ffad,gold=0xffce58

// Both blades share a lifted midrib. The underside picks up the cool green
// of the stem and the upper fold catches the warm light at the tip.
function leaf(fx,[x,h,z],turn,size,age,alpha){
  if(age<=0||age>=1||alpha<=0)return
  const spread=open(age*3),lift=age*age*size
  const dx=cos(turn),dz=sin(turn),run=size*spread
  const width=run*.29*(.76+.24*sin(turn+age*9))
  const root=[x+lift*.5,h+lift,z]
  const rib=[root[0]+run*dx*.45,root[1]+run*.57,z+run*dz*.45]
  const tip=[root[0]+run*dx,root[1]+run*(1.14-.7*spread+.14*sin(age*8+turn)),z+run*dz]
  for(let side=-1;side<=1;side+=2){
    const edge=[rib[0]-side*width*dz,rib[1]-width*(.64+side*.44),rib[2]+side*width*dx]
    const shade=side<0?0x26bb66:0x92e63d
    const a=alpha*clamp(age*10)*clamp((1-age)*4)
    fx.tri(root,edge,rib,teal,a,false,shade,dew)
    fx.tri(rib,edge,tip,dew,a,false,shade,age>.62?gold:0xe9fc76)
  }
}

function tendril(fx,e,t,i){
  const seed=i*3.67,age=t-.04-.13*cos(seed)**2
  if(age<=0||age>=1.95)return
  const tip=open(age*1.16),fade=clamp((1.95-age)*1.8)
  const bearing=i*.898+.07*sin(i*5),reach=3.61+.27*sin(seed+.4)
  const curl=.81+.15*cos(seed+1),wind=clamp(age-.56)
  let previous,hem,crease
  for(let j=0;j<=12;j++){
    const u=min(j/12,tip),r=reach*(1-(1-u)**1.45)
    const a=bearing+curl*(u+.22*sin(5.6*u+seed))
    const x=e.x+r*cos(a)+wind*wind*.26,z=e.y+r*sin(a)
    const bloom=age-u*.54
    const height=.09+.17*sin(u*8+seed)**2+u**4*(.31+.36*sin(seed)**2)
    const h=fx.ground(x,z)+height+wind*(.48+.21*cos(u*8+3*t))
    const p=[x,h,z]
    const w=(.04+.26*sin(PI*u)**2)*(.74+.26*sin(seed+u*12+age*8))
    const edge=[x-.027*sin(a),h+.016-.017*cos(a),z+.027*cos(a)]
    const side=[x-w*sin(a),h+w*(.27-.63*cos(a)),z+w*cos(a)]
    if(j){
      const a=clamp((1.23-bloom)*1.8)*fade
      if(a>0){
        fx.tri(previous,p,hem,jade,.61*a,false,fern,teal)
        fx.tri(hem,p,side,teal,.56*a,false,fern,teal)
        // A continuous seam catches a travelling highlight.
        const glint=a*(.67+.14*cos(14*u-8*t+seed))
        fx.tri(previous,p,crease,dew,glint,true,gold,jade)
        fx.tri(crease,p,edge,jade,glint,true,gold,jade)
      }
    }
    if(u===tip){
      const a=fade*clamp((1.32-age)*2)
      fx.glow(...p,.8,fern,.62*a)
      fx.flare(...p,.15,.45,.22,gold,a)
      break
    }
    if(j%3===1){
      const turn=a+(j%2?1:-1)*(1.04+.25*sin(seed+j))
      leaf(fx,p,turn,.39+.23*sin(seed+j)**2,(bloom-.03)*.76,fade)
      fx.glow(...p,1.04,jade,.49*pulse(bloom*.96))
    }
    previous=p;hem=side;crease=edge
  }
}

// A repaired roof gathers its own climbing strand. Depth testing hides
// its far side, letting the glint reappear just above the ridge.
function mend(fx,e,b,t){
  const age=t-.075*hypot(b.x-e.x,b.y-e.y)
  if(age>=1.75)return
  const high=max(.5,b.height),base=fx.ground(b.x,b.y)
  // A cast landing under a tall roof still gets an immediate visible answer.
  if(t<.32){
    const flash=(1-t/.32)**2
    fx.glow(b.x,base+high+.04,b.y,1.65,gold,.72*flash)
    fx.flare(b.x,base+high+.1,b.y,.25,.92,.18,dew,flash)
  }
  if(age<=0)return
  const up=open(age*.82),a=pulse(age/1.75),width=min(1.55,.48+.31*high)
  let last,fold
  for(let i=0;i<=8;i++){
    const u=up*i/8,angle=4.9*u+age*2.3+b.x
    const r=width*(1-u*u)
    const p=[b.x+r*cos(angle),base+.12+u*(high+.31),b.y+r*sin(angle)]
    const w=(.01+.12*sin(PI*i/8))*(.66+.34*sin(angle*2-u))
    const edge=[p[0]+w*cos(angle),p[1]-w*.98,p[2]+w*sin(angle)]
    if(i){
      fx.tri(last,p,fold,0x72ff93,.79*a,true,dew,0x015a37)
      fx.tri(fold,p,edge,0x015a37,.79*a,true,dew,0x015a37)
    }
    last=p;fold=edge
  }
  fx.glow(...last,1.65,jade,.62*a)
  fx.glow(...last,.46,gold,.9*a)
  fx.flare(...last,.14,1.12,.16,dew,.91*a)
  fx.flare(...last,.08,.56,1.73,gold,.91*a)
}

export function regrowth(fx,e,t){
  if(t<0||t>=2.25)return
  const h=fx.ground(e.x,e.y)
  const flash=clamp(1-t*.72)**2
  fx.glow(e.x,h+.23,e.y,2.6,jade,.82*flash)
  fx.glow(e.x,h+.25,e.y,1.05,gold,flash)
  fx.flare(e.x,h+.43,e.y,.37,1.75,.12,dew,flash)
  for(let i=0;i<6;i++)leaf(fx,[e.x,h+.07,e.y],i*1.05+t*.24,.6+.19*sin(i*4),t*.92,1)
  for(let i=0;i<7;i++)tendril(fx,e,t,i)
  for(const target of e.targets||[])mend(fx,e,target,t)

  // Backlit pollen drifts in the same breeze after the stems dissolve.
  for(let i=0;i<48;i++){
    const turn=i*2.4,r=.44+3.13*((i*17)%48)/48
    const u=(t-r*.105-.4*sin(i*7)**2)/1.46
    if(u<=0||u>=1)continue
    const x=e.x+r*cos(turn)+u*.55+.16*sin(u*6+i),z=e.y+r*sin(turn)+.21*cos(u*5+i)
    const y=fx.ground(x,z)+.13+u*(1.05+.83*cos(i*4)**2)
    const light=pulse(u)*(.7+.3*sin(u*11+turn))
    fx.glow(x,y,z,.13+light*.09,i%3?gold:dew,light)
    if(i%4===0)fx.flare(x,y,z,.065,.35,.12,gold,light)
  }
}
