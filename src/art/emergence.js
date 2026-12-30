const {sin,cos,min,max}=Math
const sat=x=>min(1,max(0,x))
// Distance along the fracture, displacement, and width at full opening.
const fault=[[-.69,-.32,0],[-.4,-.07,.12],[-.16,-.15,.23],[.12,.09,.275],[.34,.03,.145],[.65,.34,0]]

export function emerge(fx,e,t){
  if(t<0||t>=.95)return
  const x=e.x,z=e.y,h=fx.ground(x,z),seed=x*7+z*11
  const split=1-sat(1-t/.14)**3,close=sat((.81-t)/.43)
  const heat=split*sat((.56-t)/.38),width=split*close
  // The two banks part quickly. The seam cools before the ground closes.
  if(width>0){
    let a,b,core
    for(const [u,v,w] of fault){
      const px=x+u*(.35+.65*split),pz=z+v*split
      const edge=d=>[px,fx.ground(px,pz+d)+.019,pz+d]
      const l=edge(-w*width),r=edge(w*width),c=edge(0)
      if(a){
        if(a[2]!==b[2])fx.tri(a,b,l,0x21142f,.96*width,false,0x5b3456,0x100f20)
        if(w)fx.tri(l,b,r,0x100f20,.96*width,false,0x5b3456,0x2c173c)
        if(heat)fx.line(core[0],core[1]+.01,core[2],px,c[1]+.01,pz,.084*heat,0xff652a,heat)
      }
      a=l;b=r;core=c
    }
    fx.glow(x,h+.08,z,.88*split,0xff5026,.78*heat)
    fx.glow(x+.11,h+.095,z-.09,.49*split,0xffdc89,heat)
  }
  // Lift the plume behind the beast's silhouette, keeping its face clear.
  for(let i=0;i<4;i++){
    const p=sat((t-i*.045)/(.8-i*.025)),alpha=sin(p*Math.PI)**.7
    if(!alpha)continue
    const side=i%2?1:-1,px=x+side*(.15+.26*p+.08*sin(6*p+i+seed))
    const py=h+.08+p*(i<2?.52:.28),pz=z-.22-.18*p
    fx.puff(px,py,pz,.29+.53*p,i<2?0x36203f:0x784679,.86*alpha)
    if(i<3)fx.flare(px,py+.035,pz,.18+.13*p,.41+.39*p,-side*(.56-p),0xcb83ff,.66*alpha*(1-p))
  }
  // Chunks of turf tumble back into the cut. Lighter sparks drift upwards.
  for(let i=0;i<7;i++){
    const angle=seed+2.4*i,dx=cos(angle),dz=sin(angle)
    const p=sat((t-.03-.009*i)/(.42+.19*dx*dx))
    if(i<6&&p>0&&p<1){
      const r=.17+.54*p,px=x+r*dx,pz=z+r*dz
      const py=fx.ground(px,pz)+p*(1-p)*(1.33+.67*dz*dz)
      const a=angle+p*6,s=.042+.017*dx
      const tip=[px+sin(a)*s,py+cos(a)*s,pz+s],base=[px-sin(a)*s,py-cos(a)*s,pz-s]
      const fade=sat((1-p)*5)
      fx.tri(tip,base,[px+s,py,pz-s],0x39213a,fade,false,0x221728,0x633746)
      fx.tri(tip,base,[px-s,py+s*.4,pz],0xb45640,fade,false,0x471d36,0x814452)
    }
    const q=(t-.045-.026*i)/.74
    if(q<=0||q>=1)continue
    const r=.17+.45*q,px=x+dx*r+.064*sin(9*q+i),pz=z+dz*r
    const py=h+.06+q*(1.12-.43*q+.22*dx),fade=sat(q*12)*sat((1-q)*3)
    fx.line(px,py,pz,px-.042*dx,py-.13*(1-q),pz-.046*dz,.033,0xffc274,fade)
    if(i<3)fx.glow(px,py,pz,.18,0xff6529,.76*fade)
  }
}
