const {sin,cos,min,max,exp,PI}=Math
const ease=x=>{const f=min(1,max(0,x));return f*f*(3-2*f)}
const noise=n=>.5+.5*sin(63.78*n+2.4)
const gold=0xffbd42,hot=0xffee96,flame=0xff650e,red=0xd62008,ash=0x482a27

// Flame sheets have two currents. The lower front pushes out, while the
// hotter gas empties into a faster, sinuous stream near the crown.
export const fireShader=`
vec4 fireBrush(vec2 p,float phase,vec4 ink) {
  float lift=.5+.5*p.y;
  vec2 uv=p*vec2(.116,.132)+vec2(phase,phase*.31);
  float a=texture2D(grain,uv+vec2(0.,-clock*.19)).x-.5;
  float b=texture2D(grain,uv*1.63+vec2(a*.25,-clock*.38)).x-.5;
  float c=texture2D(grain,uv*2.57+vec2(.15*b,-clock*.61+.12*a)).x-.5;
  vec2 q=p;
  q.x+=lift*(.56*a+.29*b+.18*sin(phase+clock*11.-p.y*4.));
  q.x*=.86+lift*lift;
  q.y+=.15;
  float body=1.-length(q);
  float gas=body+lift*(a*1.15+b*.86+c*.47)+.26*b;
  float alpha=ink.a*smoothstep(-.22,.23,gas)*(1.-smoothstep(.64,1.,dot(p,p)));
  float heat=clamp(gas-.34*lift+.21*ink.a,0.,1.);
  vec3 color=mix(vec3(.49,.055,.048),ink.rgb,smoothstep(.02,.36,heat));
  color=mix(color,vec3(1.,.64,.08),smoothstep(.34,.64,heat));
  color=mix(color,vec3(1.,.98,.64),smoothstep(.61,.98,heat));
  return vec4(color*alpha,alpha*(.94-.26*heat));
}
`

// The leading edge skims the grass, outrunning the slower, rolling fire.
// Individual scallops break into dust rather than joining into a hard ring.
function pressure(fx,x,z,t,seed){
  for(let i=0;i<19;i++){
    const a=seed+i*2.4,k=noise(i*7),dx=cos(a),dz=sin(a)
    const u=t/(.29+.19*k)
    if(u<=0||u>=1)continue
    const reach=(2.57+.37*noise(i))*(1-(1-u)**3)
    const px=x+dx*reach,pz=z+dz*reach,y=fx.ground(px,pz)+.065
    const w=(.27+.41*k)*sin(PI*u),pulse=sin(PI*u)**.77
    const slip=reach*(.24+.44*k),tx=px-slip*dx-.22*w*dz,tz=pz-slip*dz+.22*w*dx
    if(i%2)fx.puff(px,y+.07,pz,.65+.59*u,0x9d5e3e,.55*pulse)
    fx.glow(px,y+.04,pz,.85+w,0xff6609,.57*pulse)
    fx.line(tx,y+.08,tz,px,y,pz,.085+.19*w,0xff5d08,pulse*.38)
    fx.line(tx,y+.09,tz,px,y+.01,pz,.033,gold,pulse*.66)
  }
}

function billows(fx,x,z,t,seed){
  for(let i=17;i>=0;i--){
    const mass=noise(2.5*i),a=seed+2.4*i,dx=cos(a),dz=sin(a)
    const radius=i<4?.16+.35*mass:i<10?.72+.65*mass:1.42+.96*mass
    const age=t-.042*radius
    if(age<=0)continue
    const rise=1-exp(-10*age),u=age/(.73+.37*noise(i*7+.5))
    const heat=ease(age*22)*(1-ease((u-.28)/.72))
    const drift=ease((age-.19)/1.22),run=radius*rise
    const curl=sin(11*age+a*3)
    const px=x+dx*run+.24*drift,pz=z+dz*run
    const ground=fx.ground(px,pz)
    const smoke=ease(age*6)*(1-ease((t-.46)/1.09))
    const y=ground+.055
    // The soot cap turns back over the hot base and separates into the wind.
    const roll=age*5+mass*2
    const out=.22*rise+.13*sin(roll)
    const size=.44+.3*mass+.54*rise+.27*drift
    const h=y+rise*(.6+.26*mass-.11*radius)+.65*drift
    fx.puff(px,y,pz,size*1.18,0x29161b,.48*smoke)
    fx.puff(px+dx*out+.28*drift,h,pz+dz*out,size,ash,.52*smoke)
    fx.puff(px+dx*out+.12*curl+.29*drift,h+.21+.17*cos(roll),pz+dz*out,size*.73,0x89644a,.32*smoke)
    if(heat<=0)continue
    const w=(.64+.59*mass)*(.55+.45*rise)*(.41+.59*heat)
    const tall=(1.35+.58*noise(i*5)-.21*radius)*rise*(.83+.21*curl)*(.35+.65*heat)
    const lean=.17*curl+.49*dx*(1.5-u)
    const base=y+drift*.48
    fx.sprite(px,base+.38*tall,pz,w,1.32*tall,-lean,0xfa3606,.92*heat,5,a)
    fx.sprite(px-w*.27,base+.33*tall,pz,w*.55,tall*1.1,-lean+.38,0xff5408,.87*heat,5,a+.7)
    fx.sprite(px+w*.3,base+.24*tall,pz,w*.73,tall*.82,-lean-.53,0xfa3606,.76*heat,5,a+1.31)
    fx.glow(px,base+.15,pz,w*2.28,0xff5408,.53*heat)
  }
}

// Follow each ember back along its parabola. Hot fragments leave small
// glowing seams in the cooling earth after the sparks have settled.
function ejecta(fx,x,z,t,seed){
  for(let i=0;i<42;i++){
    const a=seed+2.4*i,dx=cos(a),dz=sin(a),mass=noise(i*3+.6)
    const range=.62+2.36*noise(i*5+.8)
    const age=t-.22*noise(i+8)**3,flight=.42+.53*mass
    if(age<=0)continue
    const u=min(1,age/flight),reach=range*u*(1.61-.61*u)
    const px=x+reach*dx,pz=z+reach*dz
    const height=1.36+4.94*mass
    const y=fx.ground(px,pz)+.05+height*u*(1-u)
    const width=.026+.036*noise(i*1.8)
    if(u<1){
      const v=max(0,u-.09),back=range*v*(1.61-.61*v)
      const heat=.55+.44*(1-u)
      fx.line(px,y,pz,x+dx*back,y+height*(v-u)*(1-v-u),z+dz*back,width,gold,heat)
      fx.line(px,y,pz,px-.03*dx,y+.035,pz-.03*dz,width,hot,1)
      fx.glow(px,y,pz,width*5.3,flame,heat*.9)
    }else{
      const heat=(1-ease((age-flight)/.52))*(1-ease((t-1.1)/.45))
      if(heat<=0)continue
      fx.line(px,y,pz,px-dx*.14,y-.01,pz-dz*.14,width,flame,heat)
      fx.glow(px,y,pz,.35,red,.78*heat)
    }
  }
}

export function fireball(fx,e,t){
  if(t<0||t>=1.55)return
  const x=e.x,z=e.y,seed=x*4.12+z*2.31
  const y=fx.ground(x,z)+.22,flash=1-ease(t/.23)
  if(flash>0){
    fx.glow(x,y,z,3.2+5*t,flame,flash)
    fx.glow(x,y,z,1.85+3*t,hot,flash)
    fx.flare(x,y+.16,z,1.1,2.6,-.18,0xfff7da,flash)
    for(let i=0;i<11;i++){
      const a=seed+i*2.4,r=(.5+noise(i*2))*(.56+6*t)
      fx.line(x,y,z,x+cos(a)*r,y+.62*r*noise(i),z+sin(a)*r,.23*flash,hot,flash)
    }
  }
  if(t<.48)pressure(fx,x,z,t,seed)
  billows(fx,x,z,t,seed)
  ejecta(fx,x,z,t,seed)
}
