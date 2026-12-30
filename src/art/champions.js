// Aldren, Garrick and Sylva. Each hero is authored in metres on a small rig,
// facing +Z with +X on the hero's left, then posed into one painted mesh.
// Facets are coloured by their place in the garment, never by their position,
// so the brushwork stays put while the figure moves.
const {sin,cos,PI,max,min,abs,sqrt,hypot,floor,round}=Math
const tau=PI*2, sides=[-1,1]
export const CHAMPION_STRIDE=.83

// Painted ramps run from cool shadow to warm light.
const dye={
  royal:['#122048','#1a3468','#254f90','#3a70ae','#6c9fc8'],
  deep:['#0f193b','#172c5d','#214583','#31609f','#6591bd'],
  night:['#0c1230','#131d42','#1d2e5c','#2c4577'],
  linen:['#85745f','#b39c78','#d9c698','#f3e8c8'],
  slate:['#3a4256','#566178','#7d8a9c','#a9b3b8'],
  frost:['#8b93a6','#b7bbc3','#dddbd2','#fbf6e8'],
  elder:['#74402f','#a5634a','#cf906a','#ebba92'],
  fair:['#8e4c3b','#c27a59','#e5a981','#f8d0aa'],
  tan:['#7b4230','#ad694a','#d2926a','#edbb90'],
  steel:['#334057','#546a82','#7f96a8','#aebfc8','#e6e8df'],
  mail:['#272f3e','#3b4759','#56667a','#76889a'],
  brass:['#6a4020','#a2692b','#d29b45','#f0cd80'],
  hide:['#38211c','#5f3829','#895539','#b67f52'],
  tack:['#241a1d','#3b2826','#573b31','#75523f'],
  wood:['#38231f','#5f3a28','#8f5c36','#c08c52'],
  leaf:['#12302b','#1d4c37','#326f40','#56954a','#93bb62'],
  moss:['#14231f','#21382d','#32503a','#4a6d49'],
  copper:['#5c1d17','#93301b','#cc542a','#ee8f4b'],
  umber:['#1f1618','#372422','#533529','#725038'],
  crimson:['#531823','#8b2a2b','#bf453a','#e3744f'],
  void:['#080a16','#10132a','#191d38']
}
const inks=new Map()
function tone(name,value) {
  const step=max(0,min(16,round(value*16))), id=name+step
  let ink=inks.get(id)
  if(!ink){
    const ramp=dye[name], at=step/16*(ramp.length-1), i=min(ramp.length-2,floor(at)), q=at-i
    const part=k=>round(parseInt(ramp[i].slice(k,k+2),16)*(1-q)+parseInt(ramp[i+1].slice(k,k+2),16)*q)
    ink='#'+[1,3,5].map(k=>part(k).toString(16).padStart(2,'0')).join('')
    inks.set(id,ink)
  }
  return ink
}
const grain=(i,j,k)=>{const v=sin(i*127.1+j*311.7+k*74.7+19)*43758.5453;return v-floor(v)-.5}
// rise shades along the rows, fold alternates pleats and mark varies the brush.
const paint=(name,value,{rise=0,fold=0,mark=.12,seed=0,rows={}}={})=>(i,j,k=0)=>{
  if(rows[i])return rows[i](i,j,k)
  return tone(name,value+rise*i+(j%2?-fold:fold)+mark*grain(i+seed,j,k))
}

const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const sub=(a,b)=>add(a,b,-1)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const l=hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l]}
const mix=(a,b,q)=>typeof a==='number'?a+(b-a)*q:a.map((v,i)=>v+(b[i]-v)*q)
const square=(v,axis)=>unit(add(v,axis,-dot(v,axis)))
const ease=q=>{q=max(0,min(1,q));return q*q*(3-2*q)}
// Eight drawn keys around one cycle, joined by a periodic spline.
function key(t,keys) {
  const p=((t/tau*8)%8+8)%8, i=floor(p), q=p-i
  const [a,b,c,d]=[7,0,1,2].map(n=>keys[(i+n)%8])
  const f=(a,b,c,d)=>b+.5*q*(c-a+q*(2*a-5*b+4*c-d+q*(3*(b-c)+d-a)))
  return typeof b==='number'?f(a,b,c,d):b.map((_,n)=>f(a[n],b[n],c[n],d[n]))
}

// Frames: an origin and three axes, in yaw, pitch, roll order.
function frame(o,yaw=0,pitch=0,roll=0) {
  const a=cos(yaw),b=sin(yaw),c=cos(pitch),d=sin(pitch),e=cos(roll),f=sin(roll)
  const y=([x,y,z])=>[a*x+b*z,y,a*z-b*x]
  return {o,x:y([e,c*f,d*f]),y:y([-f,c*e,d*e]),z:y([0,-d,c])}
}
const at=(f,[x,y,z])=>[0,1,2].map(i=>f.o[i]+f.x[i]*x+f.y[i]*y+f.z[i]*z)
const lay=(f,[x,y,z])=>[0,1,2].map(i=>f.x[i]*x+f.y[i]*y+f.z[i]*z)
const nest=(f,o,yaw,pitch,roll)=>{
  const g=frame([0,0,0],yaw,pitch,roll)
  return {o:at(f,o),x:lay(f,g.x),y:lay(f,g.y),z:lay(f,g.z)}
}
// Point the frame's Y along a shaft while Z looks towards a chosen side.
const aim=(o,up,look)=>{const y=unit(up),z=square(look,y);return {o,x:cross(y,z),y,z}}
function bend(a,c,upper,lower,pole) {
  const line=sub(c,a), far=hypot(...line), d=unit(line), r=min(far,(upper+lower)*.998)
  const s=(upper*upper-lower*lower+r*r)/(2*r), h=sqrt(max(0,upper*upper-s*s))
  return [add(add(a,d,s),square(pole,d),h),add(a,d,r)]
}
// Turn a direction along with the shortest swing from one axis to another.
const swing=(v,from,to)=>{
  const s=add(from,to)
  return add(add(v,s,-dot(s,v)/(1+dot(from,to)+1e-6)),to,2*dot(from,v))
}
// Keep a point of cloth on the outside of the limbs beneath it.
function clear(p,limbs) {
  for(const [a,b,r] of limbs){
    const ab=sub(b,a), q=max(0,min(1,dot(sub(p,a),ab)/(dot(ab,ab)||1))), c=add(a,ab,q), away=sub(p,c)
    if(hypot(...away)<r)p=add(c,unit(away),r)
  }
  return p
}

function kit(model) {
  const {tri}=model
  // Closed contours wind themselves outwards from the volume they enclose.
  function solid(rings,ink,ends=3) {
    const faces=[], last=rings.length-1
    for(let i=1;i<=last;i++){
      const a=rings[i-1],b=rings[i],n=max(a.length,b.length)
      for(let j=0;j<n;j++){
        const k=(j+1)%n
        if(a.length>1)faces.push([a[j],b[j]||b[0],a[k],ink(i-1,j,0)])
        if(b.length>1)faces.push([a[k]||a[0],b[j],b[k],ink(i-1,j,1)])
      }
    }
    if(ends&1)for(let j=2;j<rings[0].length;j++)faces.push([rings[0][0],rings[0][j-1],rings[0][j],ink(0,j,2)])
    if(ends&2)for(let j=2;j<rings[last].length;j++)faces.push([rings[last][0],rings[last][j],rings[last][j-1],ink(last-1,j,2)])
    const mid=rings[last>>1][0]
    let volume=0
    for(const [a,b,c] of faces)volume+=dot(sub(a,mid),cross(sub(b,mid),sub(c,mid)))
    for(const [a,b,c,color] of faces)volume<0?tri(a,c,b,color):tri(a,b,c,color)
  }
  // Rows run down and columns run +X when a sheet faces the viewer.
  function sheet(grid,ink,flip=false,lining=null,depth=.014) {
    const lay=(g,color,flip)=>{
      for(let i=1;i<g.length;i++)for(let j=1;j<g[0].length;j++){
        const a=g[i-1][j-1],b=g[i][j-1],c=g[i-1][j],d=g[i][j]
        const faces=(i+j)%2?[[a,b,c],[c,b,d]]:[[a,b,d],[a,d,c]]
        faces.forEach(([p,q,r],k)=>{
          if(hypot(...sub(p,q))<1e-5||hypot(...sub(q,r))<1e-5||hypot(...sub(p,r))<1e-5)return
          if(flip)tri(p,r,q,color(i-1,j-1,k));else tri(p,q,r,color(i-1,j-1,k))
        })
      }
    }
    lay(grid,ink,flip)
    if(!lining)return
    const back=grid.map((row,i)=>row.map((p,j)=>{
      const across=sub(row[min(j+1,row.length-1)],row[max(0,j-1)])
      const down=sub(grid[min(i+1,grid.length-1)][j],grid[max(0,i-1)][j])
      return add(p,unit(cross(down,across)),flip?depth:-depth)
    }))
    lay(back,lining,!flip)
    // Turn the free edges over so the cloth has a real hem.
    const n=grid.length-1,m=grid[0].length-1
    lay([grid[n],back[n]],(i,j,k)=>ink(n-1,j,k),flip)
    lay(grid.map((row,i)=>[back[i][0],row[0]]),(i,j,k)=>ink(i,0,k),flip)
    lay(grid.map((row,i)=>[row[m],back[i][m]]),(i,j,k)=>ink(i,m-1,k),flip)
  }
  const oval=(f,y,w,front,back=front,n=8,x=0,z=0,turn=.5)=>Array.from({length:n},(_,j)=>{
    const a=tau*(j+turn)/n,s=sin(a)
    return at(f,[x+w*cos(a),y,z+s*(s>0?front:back)])
  })
  // One bent limb. Each section is [station, width, front, back]; stations
  // 0-1 follow the first bone and 1-2 follow the second.
  function limb(a,b,c,face,sections,n,ink,ends=0) {
    const u=unit(sub(b,a)),l=unit(sub(c,b))
    solid(sections.map(([s,w,front,back=front])=>{
      const d=s<.9?u:s>1.1?l:unit(add(u,l)), z=square(face,d), x=cross(d,z)
      return oval({o:s<1?mix(a,b,s):mix(b,c,s-1),x,y:d,z},0,w,front,back,n)
    }),ink,ends)
  }
  // Tapered path, for grown wood, hair and feathers.
  function vine(points,radii,look,n,ink,ends=3,flat=1) {
    solid(points.map((p,i)=>{
      const r=radii[i]
      if(!r)return [p]
      const d=unit(sub(points[min(i+1,points.length-1)],points[max(0,i-1)])),z=square(look,d)
      return oval({o:p,x:cross(d,z),y:d,z},0,r*flat,r,r,n)
    }),ink,ends)
  }
  const slab=(f,w,h,d,ink)=>solid([-h/2,h/2].map(y=>[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([x,z])=>at(f,[x,y,z]))),ink)
  function fist(f,name,value=.6,size=1) {
    const s=size, fingers=(i,j,k)=>tone(name,value+(i%2?-.13:.07)+.1*grain(i,j,k))
    solid([[-.054,.036,.036],[-.03,.05,.054],[.026,.05,.056],[.055,.035,.036]]
      .map(([y,w,d])=>oval(f,y*s,w*s,d*s,d*s,6)),fingers)
    vine([[.036,-.012,.034],[-.026,.024,.062]].map(p=>at(f,p.map(v=>v*s))),[.024*s,.017*s],f.y,4,()=>tone(name,value+.12),2)
  }
  function palm(f,name,value=.65) {
    const skin=paint(name,value,{mark:.1})
    solid([[-.03,.034,.024],[.03,.05,.026],[.066,.047,.02]].map(([y,w,d])=>oval(f,y,w,d,d,6)),skin)
    for(let i=0;i<4;i++){
      const x=-.036+i*.024,l=.062-.016*abs(i-1.6)
      vine([[x,.058,0],[x*1.25,.062+l*.6,.012],[x*1.4,.066+l,.032]].map(p=>at(f,p)),[.0145,.013,0],f.z,3,skin,0)
    }
    vine([[.036,-.008,.004],[.07,.03,.022],[.076,.062,.034]].map(p=>at(f,p)),[.02,.016,0],f.z,4,skin,0)
  }

  // A planar portrait. Half the head is drawn and mirrored about the nose.
  function face(f,{skin,brow,iris,lips,browTilt=0,nose=1,jaw=1,socket=.3}) {
    const v={
      a:[0,-.15,.05],b:[0,-.14,.098],c:[0,-.1,.102],d:[0,-.077,.114],e:[0,-.052,.112],
      n:[0,-.034,.114+.04*nose],m:[0,.022,.116],g:[0,.044,.122],h:[0,.098,.112],i:[0,.15,.07],
      p:[.036,-.134,.086],q:[.037,-.077,.1],r:[.027,-.043,.108],s:[.022,.01,.1],t:[.056,-.026,.099],
      u:[.077,.01,.076],w:[.024,.038,.119],x:[.083,.036,.087],y:[.092,-.03,.05],z:[.07*jaw,-.102,.056],
      j:[.086*jaw,-.078,0],k:[.098,.03,.03],l:[.1,-.01,-.02],o:[.066,.1,.085],f:[.094,.092,.03]
    }
    const plan=[['abp',.22],['apz',.2],['azj',.14],['bpc',.66],['pqc',.6],['pzq',.56],['zyq',.58],['qyt',.72],['qtr',.6],
      ['cqd','lip'],['dqe','lip2'],['qre',.52],['ern',.3],['nrs',.5],['nsm',.86],['rts',.56],['stu',socket+.16],['sux',socket],
      ['sxw',socket],['msw',.5],['mwg',.8],['tyu',.8],['yku',.6],['ukx',.5],['zjy',.4],['jly',.36],['ylk',.42],
      ['gwh',.82],['woh',.76],['wxo',.7],['xkf',.5],['xfo',.6],['hoi',.72]]
    for(const side of sides){
      const place=([x,y,z])=>at(f,[x*side,y,z])
      const draw=(a,b,c,color)=>side>0?tri(place(a),place(b),place(c),color):tri(place(a),place(c),place(b),color)
      for(const [[a,b,c],value] of plan){
        const color=value==='lip'?lips:value==='lip2'?tone(skin,.42):tone(skin,value)
        const p=v[a],q=v[b],r=v[c],n=cross(sub(q,p),sub(r,p))
        if(dot(n,sub(p,[0,-.01,-.06]))>0)draw(p,q,r,color);else draw(p,r,q,color)
      }
      const quad=(a,b,c,d,color)=>{draw(a,b,c,color);draw(a,c,d,color)}
      quad([.026,.002,.111],[.073,.006,.09],[.069,.025,.095],[.031,.026,.113],'#efe6d4')
      quad([.041,.001,.1095],[.06,.003,.1025],[.059,.026,.104],[.042,.0265,.111],iris)
      const lift=browTilt
      vine([[.014,.036-lift,.124],[.05,.047,.12],[.09,.041+lift*.4,.084]].map(place),[.011,.013,0],f.y,4,paint(brow,.62,{rise:-.1}),1)
    }
  }
  // Arched cloth or plate around the head, drawn from the shadowed inside,
  // over the rolled front edge and back to a gathered tip.
  function cowl(f,arcs,tip,columns,span,ink) {
    const grid=arcs.map(([z,rx,ry,cy=0,peak=0,lean=0])=>Array.from({length:columns+1},(_,j)=>{
      const a=(j/columns*2-1)*span
      return at(f,[rx*sin(a),cy+ry*cos(a)+peak*max(0,1-abs(a)/.72),z+lean*cos(a)])
    }))
    // The first point closes the lining behind the head.
    grid.unshift(Array(columns+1).fill(at(f,[0,.03,-.09])))
    grid.push(Array(columns+1).fill(at(f,tip)))
    sheet(grid,(i,j,k)=>i?ink(i-1,j,k):tone('void',.45),true)
  }
  // Soles bend at the ball of the foot instead of cutting into the ground.
  const tread=(f,...a)=>oval(f,...a).map(p=>[p[0],max(0,p[1]),p[2]])
  return {tri,solid,sheet,oval,tread,limb,vine,slab,fist,palm,face,cowl}
}

// Stance and swing of one foot. A planted sole travels backwards exactly as
// fast as the body advances, rolling from its heel over the ball of the foot.
function stride(t,side,reach) {
  const step=((t/tau+(side<0?.5:0))%1+1)%1, swing=max(0,step*2-1)
  if(step<=.5)return {z:reach*(1-4*step),lift:0,pitch:.46*max(0,(step-.36)/.14)-.24*max(0,1-step*8)}
  return {z:-reach*cos(PI*swing),lift:.1*sin(PI*swing),pitch:swing<.55?.46*(1-swing/.55):-.24*(swing-.55)/.45}
}
function sole(x,{z=0,lift=0,pitch=0,yaw=0}) {
  const pivot=pitch>0?.1:-.075, f=frame([0,0,0],yaw,pitch)
  f.o=add([x+pivot*sin(yaw),lift,z+pivot*cos(yaw)],f.z,-pivot)
  return f
}
// Rest height of each anchor, used to hang garments between moving joints.
const HIP=.95, WAIST=1.07, NECK=1.47
function stand({x=0,y=0,z=0,hips=[0,0,0],chest=[0,0,0],head=[0,0,0],feet,width=.1,thigh=.43,shin=.42,shoulder=.2,rise=0}) {
  const pelvis=frame([x,HIP+y,z],...hips)
  const torso=frame(at(pelvis,[0,WAIST-HIP,0]),...chest)
  torso.o=add(torso.o,[0,rise,0])
  const skull=frame(at(torso,[0,NECK-WAIST,.012]),...head)
  skull.o=at(skull,[0,.155,.018])
  const legs=sides.map((side,i)=>{
    const foot=feet[i],hip=at(pelvis,[side*width,-.03,0]),ankle=at(foot,[0,.095,-.012])
    const forward=unit([foot.z[0]+side*.2,0,foot.z[2]])
    const [knee,end]=bend(hip,ankle,thigh,shin,forward)
    return {side,foot,hip,knee,ankle:end,forward,short:hypot(...sub(ankle,end))}
  })
  return {pelvis,torso,skull,legs,shoulders:sides.map(s=>at(torso,[s*shoulder,.3,0]))}
}
const hang=(rig,p,q)=>mix(at(rig.torso,[p[0],p[1]-WAIST,p[2]]),at(rig.pelvis,[p[0],p[1]-HIP,p[2]]),q)
const legCaps=(rig,r)=>rig.legs.flatMap(l=>[[l.hip,l.knee,r],[l.knee,l.ankle,r]])

// A cloak hung from both shoulders. Rows are stations down its length.
function cape(rig,{rows,columns,top,hem,width,length,drag=0,sway=.02,t,tail=()=>1,limbs=[],back=-.15,pleat=.026}) {
  return rows.map(v=>Array.from({length:columns+1},(_,j)=>{
    const u=j/columns*2-1, spread=v**.72, drop=length*tail(u)
    const x=u*(width+(hem-width)*spread)
    const y=top-drop*v-.07*u*u*(1-v)
    let z=back-.055*sin(min(1,v*3)*PI/2)+.15*u*u*(1-.35*v)
    let p=hang(rig,[x,y,z],ease(v*1.4))
    p[2]+=(j%2?1:-1)*pleat*min(1,v*2)-drag*v*v+sway*v*sin(t-v*2.3+u*.7)
    p[0]+=sway*.7*v*cos(t-v*1.9)
    p=clear(p,limbs)
    p[1]=max(.035,p[1])
    return p
  }))
}
// Skirts take the outline of the legs inside them.
function skirt(rig,{from,to,columns,stations,waist,hem,top,bottom,pleat=.014,drag=0,room=.085}) {
  const caps=rig.legs
  const mid=mix(caps[0].ankle,caps[1].ankle,.5)
  return stations.map(v=>Array.from({length:columns+1},(_,j)=>{
    const a=from+(to-from)*j/columns, d=[cos(a),0,sin(a)], y=mix(rig.pelvis.o[1]+top,bottom,v)
    const middle=[mix(rig.pelvis.o[0],mid[0],v*.6),y,mix(rig.pelvis.o[2],mid[2],v*.6)]
    const w=mix(waist[0],hem[0],v**.8),depth=mix(waist[1],hem[1],v**.8)
    let r=1/hypot(d[0]/w,d[2]/depth)
    if(v>.15)for(const leg of caps){
      const low=y<leg.knee[1], a=low?leg.knee:leg.hip, b=low?leg.ankle:leg.knee
      const p=mix(a,b,max(0,min(1,(a[1]-y)/(a[1]-b[1]||1))))
      r=max(r,dot(sub(p,middle),d)+room)
    }
    r+=(j%2?1:-1)*pleat*v
    const p=add(middle,d,r)
    p[2]-=drag*v*v
    return p
  }))
}
const gait=t=>({x:.018*sin(t),y:-.052-.034*cos(2*t),hips:[-.13*cos(t),.03,.035*sin(t)]})

function boot(k,leg,name,value,{length=.15,width=.056,sole:base='tack'}={}) {
  const ink=paint(name,value,{rise:.05,rows:{0:paint(base,.2)}})
  k.solid([[0,width*.96,length,.076],[.028,width,length+.006,.08],[.082,width*.86,length*.62,.066],[.135,width*.8,.052,.058]]
    .map(([y,w,front,back])=>k.tread(leg.foot,y,w,front,back,7)),ink,1)
}

function aldren(model,t,action,S) {
  const k=kit(model), walk=action==='walk', cast=action==='attack', reach=CHAMPION_STRIDE/(4*S)
  const breath=sin(t)
  let o,staff,free,face=[0,0,0],drag=.03,palmUp=[0,1,.2],palmLook=[0,0,1]
  if(walk){
    const g=gait(t)
    // The staff falls with the opposite foot and carries weight like a stick.
    const tip=stride(t,-1,reach)
    o={...g,chest:[.13*cos(t),.1,-.02*sin(t)],head:[-.02*cos(t),.02,0],
      feet:sides.map(s=>sole(s*.09,stride(t,s,reach)))}
    const foot=[.37,tip.lift*.9,.17+tip.z], hand=[.36,1.13,.22+.32*tip.z]
    staff={axis:unit(sub(hand,foot)),hand}
    free=[-.33,.92+.03*cos(2*t),.1+.2*cos(t)]
    drag=.1
  }else if(cast){
    o={z:key(t,[0,-.03,-.06,-.06,.08,.09,.05,.01]),y:key(t,[-.03,-.05,-.02,-.02,-.09,-.09,-.06,-.03]),
      hips:[key(t,[0,.12,.18,.14,-.14,-.14,-.08,0]),0,0],
      chest:[key(t,[0,.2,.34,.3,-.3,-.3,-.16,0]),key(t,[.04,-.02,-.14,-.17,.2,.2,.12,.05]),0],
      head:[key(t,[0,.04,.06,.04,-.05,-.05,0,0]),key(t,[.02,0,-.14,-.12,.05,.06,.04,.02]),0],
      feet:[sole(-.13,{z:-.17,yaw:-.45,pitch:key(t,[0,0,0,0,.3,.28,.12,0])}),sole(.12,{z:.17,yaw:.1})]}
    staff={hand:key(t,[[.34,1.14,.24],[.36,1.24,.12],[.36,1.5,.06],[.34,1.55,.08],[.24,1.3,.5],[.24,1.28,.5],[.3,1.18,.38],[.34,1.14,.28]]),
      axis:key(t,[[0,1,.02],[.1,1,-.16],[.12,1,-.32],[.08,1,-.3],[-.06,.8,.62],[-.06,.8,.6],[0,.95,.28],[0,1,.06]])}
    free=key(t,[[-.32,1.02,.22],[-.3,1,.2],[-.26,1.16,.22],[-.2,1.26,.18],[-.13,1.38,.58],[-.14,1.36,.57],[-.24,1.18,.42],[-.31,1.05,.27]])
    palmUp=key(t,[[0,.6,.8],[0,.7,.6],[.2,1,.2],[.2,1,.1],[0,1,.15],[0,1,.2],[0,.7,.7],[0,.6,.8]])
    palmLook=key(t,[[.2,-.6,.6],[.3,-.4,.8],[.2,-.2,1],[0,-.1,1],[0,-.1,1],[0,-.1,1],[.1,-.5,.8],[.2,-.6,.6]])
    drag=key(t,[.03,.01,-.02,.02,.2,.15,.08,.04])
  }else{
    o={y:-.03+.004*breath,chest:[-.04,.07+.012*breath,0],rise:.006*breath,head:[.05*sin(t-.6),.04-.012*breath,0],
      feet:[sole(-.12,{z:-.05,yaw:-.28}),sole(.12,{z:.07,yaw:.22})]}
    staff={hand:[.35,1.16+.005*breath,.21],axis:[-.02,1,.03]}
    free=[-.27,1+.01*breath,.27]
    palmUp=[.35,-.5,.75];palmLook=[.2,-1,-.4]
  }
  const rig=stand({...o,shoulder:.19}), {torso,skull,pelvis,legs,shoulders}=rig
  const [elbowR,wristR]=bend(shoulders[0],free,.29,.27,[-.55,-.75,-.5])
  const [elbowL,wristL]=bend(shoulders[1],staff.hand,.29,.3,[.65,-.7,-.4])
  const armCaps=[[shoulders[0],elbowR,.088],[shoulders[1],elbowL,.088]]

  for(const leg of legs)boot(k,leg,'hide',.5,{length:.16,width:.062})
  // Pale under-robe seen through the split travelling coat.
  k.sheet(skirt(rig,{from:PI*.8,to:PI*.2,columns:4,stations:[0,.35,.7,.93,1],waist:[.145,.12],hem:[.24,.2],top:.09,bottom:.075,pleat:.01,drag:drag*.35}),
    paint('slate',.74,{rise:-.07,fold:.07,rows:{3:paint('linen',.5)}}))
  k.sheet(skirt(rig,{from:PI*.655,to:PI*2.345,columns:13,stations:[0,.24,.5,.76,.93,1],waist:[.165,.14],hem:[.325,.28],top:.1,bottom:.05,pleat:.02,drag,room:.115}),
    paint('deep',.6,{rise:-.045,fold:.11,rows:{4:paint('linen',.62,{fold:.08})}}),true,()=>tone('night',.3))

  k.solid([[pelvis,.02,.158,.128],[pelvis,.12,.15,.125],[torso,.1,.17,.14],[torso,.24,.2,.15],[torso,.34,.16,.12],[torso,.42,.09,.08]]
    .map(([f,y,w,d])=>k.oval(f,y,w,d,d,8)),paint('deep',.46,{rise:.03}),0)
  // Broad belt, buckle and the field book that he actually works from.
  k.solid([[.075,.17,.14],[.084,.18,.15],[.132,.177,.148],[.14,.165,.136]].map(([y,w,d])=>k.oval(pelvis,y,w,d,d,10)),paint('hide',.42,{mark:.16}),0)
  k.slab(nest(pelvis,[0,.107,.152],0,-.05,0),.062,.06,.02,paint('brass',.7,{mark:.25}))
  const book=nest(pelvis,[-.215,-.06,.1],-1.05,.05,.1)
  k.slab(book,.15,.2,.06,paint('hide',.62,{mark:.2}))
  k.slab(nest(book,[.008,0,0]),.146,.184,.044,()=>tone('linen',.72))
  k.slab(nest(book,[-.01,0,0]),.03,.206,.066,()=>tone('brass',.45))
  k.vine([at(pelvis,[-.15,.11,.08]),at(book,[0,.1,0])],[.02,.016],[0,0,1],4,()=>tone('hide',.3),0)

  const folds=cape(rig,{rows:[0,.12,.34,.62,.94,1],columns:8,top:1.45,width:.18,hem:.41,length:1.12,drag:drag+.09,sway:walk?.035:.014,t,
    tail:u=>1-.1*u*u,back:-.15,limbs:legCaps(rig,.21),pleat:.034})
  k.sheet(folds,paint('deep',.66,{rise:-.05,fold:.15,seed:4,rows:{4:paint('linen',.7,{fold:.08})}}),true,paint('night',.45,{fold:.1}))

  // Draped sleeves with a turned pale cuff and a dark interior.
  for(const [side,shoulder,elbow,wrist,pole] of [[-1,shoulders[0],elbowR,wristR,[.55,.75,.5]],[1,shoulders[1],elbowL,wristL,[-.65,.7,.4]]]){
    // Cloth hangs deepest below a level forearm and gathers along a lowered one.
    const slack=.35+.65*(1-abs(unit(sub(wrist,elbow))[1]))
    k.limb(shoulder,elbow,wrist,pole,[[-.06,.07,.07],[.18,.09,.085],[1,.088,.07,.1],[1.38,.095,.062,.085+.07*slack],[1.66,.106,.066,.095+.12*slack],[1.74,.11,.068,.1+.127*slack],[1.7,.084,.05,.07+.1*slack],[1.3,.04,.03,.04]],7,
      paint('deep',.72,{rise:-.022,fold:.07,seed:side,rows:{4:paint('linen',.66),5:paint('night',.2),6:()=>tone('void',.5)}}))
  }
  if(walk)k.palm(aim(wristR,[-.1,-1,.35],[1,0,.2]),'elder')
  else k.palm(aim(wristR,palmUp,palmLook),'elder')

  // Short mantle over the shoulders. Its points spill between the pleats.
  const mantle=[[.445,.085,.085,.09],[.41,.14,.12,.13],[.345,.225,.158,.165],[.235,.268,.192,.2],[.165,.285,.206,.215],[.135,.288,.208,.218]].map(([y,w,front,back],i)=>
    Array.from({length:14},(_,j)=>{
      const a=tau*(j+.5)/14,s=sin(a),point=i>3?(j%2?-.035:.02):0
      return clear(at(torso,[w*cos(a),y+point,s*(s>0?front:back)]),armCaps.map(([p,q,r])=>[p,q,r+(i<3?.012:.02)]))
    }))
  k.solid(mantle,paint('deep',.9,{rise:-.075,fold:.08,seed:7,rows:{4:paint('linen',.72,{fold:.08})}}),0)

  k.face(skull,{skin:'elder',brow:'frost',iris:'#2c5f86',lips:'#96543f',browTilt:.012,nose:1.35,jaw:.95,socket:.26})
  const hood=paint('deep',.78,{seed:11,mark:.16,fold:.05,rows:{0:()=>tone('void',.5),1:paint('linen',.76),2:paint('linen',.55),7:paint('deep',.42)}})
  k.cowl(skull,[[-.02,.11,.13,.01],[.13,.125,.165,-.005,.02,.022],[.15,.147,.192,-.005,.026,.03],[.118,.162,.208,-.004,.028,.024],[.04,.178,.21,0,.03,0],[-.06,.172,.2,.004,.026,-.02],[-.15,.12,.142,.02,.03,-.03],[-.225,.055,.07,.05,.02,-.03]],
    [.012,.03,-.335],10,2.35,hood)
  // Beard: a full mass at the jaw that separates into three heavy locks.
  const chin=(x,y,z)=>mix(at(skull,[x,y,z]),at(torso,[x,y+.555,z+.035]),ease((-y-.12)/.3))
  const wool=paint('frost',.66,{rise:.05,mark:.24})
  k.solid([[-.052,.088,.092,.104],[-.095,.102,.128,.09],[-.17,.108,.144,.07],[-.27,.082,.138,.05],[-.335,.036,.118,.03]].map(([y,w,front,back],i)=>
    Array.from({length:8},(_,j)=>{const a=tau*(j+.5)/8,s=sin(a);return chin(w*cos(a),y+(s<0&&i<2?.05:0),s>0?.03+(front-.03)*s+(j%2?.01:0):.03-s*-.03*back)})),wool,2)
  for(const [x,y,l,r] of [[-.052,-.14,.255,.047],[.052,-.13,.29,.049],[.004,-.2,.33,.056]]){
    const wave=.014*sin(t-.8+x*9)
    k.vine([chin(x,y,.098),chin(x*1.04+wave*.4,y-l*.4,.13),chin(x*.72+wave,y-l*.75,.122),chin(x*.22+wave*1.6,y-l,.1)],[r*.7,r,r*.62,0],[0,0,1],5,paint('frost',.84,{rise:-.1,mark:.2,seed:x*50}),0)
  }
  for(const side of sides)k.vine([[0,-.052,.128],[side*.045,-.066,.13],[side*.088,-.112,.108],[side*.1,-.165,.094]].map(p=>at(skull,p)),[.019,.026,.02,0],[0,0,1],5,paint('frost',.95,{rise:-.08,mark:.1}),1)

  // Storm-felled wood, bent into a crook and lashed below the burr.
  const grip=aim(wristL,staff.axis,[-.35,0,1]), stem=y=>y-1.13
  const grown=[[0,0,0,.026],[.004,.05,0,.036],[-.004,.13,0,.021],[.012,.44,.008,.024],[-.01,.78,-.006,.022],[.008,1.12,.004,.024],[-.006,1.38,0,.028],[-.004,1.47,0,.05],[.055,1.55,0,.044],[.108,1.65,0,.036],[.1,1.77,0,.032],[.03,1.86,0,.029],[-.06,1.855,0,.024],[-.112,1.79,0,.016],[-.1,1.735,0,0]]
  k.vine(grown.map(([x,y,z])=>at(grip,[x,stem(y),z])),grown.map(p=>p[3]),grip.z,6,paint('wood',.58,{mark:.4,seed:3}),0)
  k.vine([[-.02,1.46,0],[-.075,1.53,.01],[-.088,1.61,.012]].map(([x,y,z])=>at(grip,[x,stem(y),z])),[.03,.018,0],grip.z,5,paint('wood',.7,{mark:.3}),0)
  for(const y of [1.31,1.365])k.solid([y-.016,y+.016].map(v=>k.oval(grip,stem(v),.037,.037,.037,6)),paint('brass',.6,{mark:.3}))
  k.fist(grip,'elder',.68)
  return rig
}

function garrick(model,t,action,S) {
  const k=kit(model), walk=action==='walk', strike=action==='attack', reach=CHAMPION_STRIDE/(4*S)
  const breath=sin(t)
  let o,sword,guard,drag=.04
  if(walk){
    const g=gait(t)
    o={...g,chest:[.11*cos(t),.07,-.025*sin(t)],head:[-.03*cos(t),0,0],feet:sides.map(s=>sole(s*.115,stride(t,s,reach)))}
    sword={hand:[-.4,.9+.02*cos(2*t),.08+.15*cos(t)],axis:[-.28,-.32+.1*cos(t),.9],edge:[.9,.5,0]}
    guard={hand:[.37,1.1+.012*cos(2*t),.23-.05*cos(t)],face:[.5,.05,.86],up:[.06,1,.02]}
    drag=.14
  }else if(strike){
    o={z:key(t,[0,-.04,-.08,-.07,.14,.16,.1,.03]),y:key(t,[-.05,-.07,-.06,-.05,-.13,-.14,-.1,-.06]),
      hips:[key(t,[-.1,-.26,-.36,-.3,.2,.26,.1,-.05]),0,0],
      chest:[key(t,[-.16,-.44,-.62,-.5,.4,.52,.24,-.04]),key(t,[.05,.02,-.08,-.06,.22,.27,.16,.07]),0],
      head:[key(t,[0,-.04,-.08,-.04,.06,.1,.04,0]),key(t,[.02,.02,0,0,.1,.12,.06,.02]),0],
      feet:[sole(-.17,{z:-.25,yaw:-.5,pitch:key(t,[0,0,0,0,.42,.44,.24,.05])}),sole(.14,{z:.22,yaw:.12})]}
    sword={hand:key(t,[[-.36,1.2,.2],[-.42,1.4,-.02],[-.34,1.7,-.06],[-.24,1.76,.06],[-.1,1.2,.68],[.06,.88,.58],[-.16,.92,.48],[-.32,1.08,.32]]),
      axis:key(t,[[-.1,.9,.35],[-.15,.9,-.35],[.02,.5,-.86],[.02,.6,-.8],[.06,.16,.98],[.42,-.42,.75],[.1,.1,.9],[-.06,.65,.62]]),edge:[.12,-.3,1]}
    guard={hand:key(t,[[.28,1.16,.36],[.24,1.18,.38],[.24,1.2,.34],[.28,1.18,.34],[.44,1.08,.12],[.46,1.06,.08],[.4,1.1,.2],[.32,1.14,.32]]),
      face:key(t,[[.25,0,1],[.12,0,1],[.1,.05,1],[.2,.05,1],[.85,.05,.5],[.95,.05,.4],[.7,0,.7],[.4,0,.9]]),up:[0,1,0]}
    drag=key(t,[.04,.02,.0,.03,.24,.18,.1,.05])
  }else{
    o={y:-.035+.003*breath,chest:[-.06,.02+.01*breath,0],rise:.006*breath,head:[.05*sin(t-.7),.01,0],
      feet:[sole(-.155,{z:-.06,yaw:-.34}),sole(.15,{z:.07,yaw:.26})]}
    sword={hand:[-.41,.93+.006*breath,.14],axis:[-.34,-.46,.82],edge:[.85,.5,0]}
    guard={hand:[.37,1.08+.006*breath,.25],face:[.5,.06,.86],up:[.05,1,0]}
  }
  const rig=stand({...o,width:.115,shoulder:.232}), {torso,skull,pelvis,legs,shoulders}=rig
  const [elbowR,wristR]=bend(shoulders[0],sword.hand,.29,.3,[-.75,-.5,-.55])
  const [elbowL,wristL]=bend(shoulders[1],guard.hand,.29,.3,[.8,-.7,-.3])

  // Cuisse, winged knee, fluted greave and a lamed sabaton.
  const plate=(value,o)=>paint('steel',value,{mark:.16,...o})
  for(const leg of legs){
    k.limb(leg.hip,leg.knee,leg.ankle,leg.forward,[[.2,.096,.102],[.8,.076,.084],[.84,.09,.1,.082],[1,.095,.12,.078],[1.15,.08,.09,.075],[1.14,.068,.074,.07],[1.36,.082,.076,.098],[1.9,.056,.06,.062]],6,
      plate(.6,{fold:.06,seed:leg.side,rows:{1:()=>tone('mail',.4),2:plate(.84),3:plate(.68),4:()=>tone('mail',.35)}}))
    k.solid([[0,.062,.165,.078],[.034,.067,.172,.082],[.064,.06,.128,.078],[.062,.052,.1,.072],[.14,.05,.05,.06]].map(([y,w,f,b])=>k.tread(leg.foot,y,w,f,b,6)),
      plate(.64,{rise:.04,rows:{0:()=>tone('tack',.3),2:()=>tone('mail',.4)}}),1)
  }
  // Leather arming skirt, steel fauld, belt and a keeled breastplate.
  k.sheet(skirt(rig,{from:PI*2.5,to:PI*.5,columns:12,stations:[0,.5,1],waist:[.17,.14],hem:[.215,.185],top:0,bottom:.68+(o.y||0),pleat:.008,room:.115}),
    paint('hide',.52,{rise:-.1,fold:.12}))
  const keel=(f,y,w,front,back,ridge=0)=>Array.from({length:10},(_,j)=>{
    const a=tau*(j+.5)/10,s=sin(a);return at(f,[w*cos(a),y,s*(s>0?front:back)+(j===2?ridge:0)])
  })
  k.solid([keel(pelvis,-.08,.2,.163,.16),keel(pelvis,0,.18,.146,.144),keel(pelvis,-.006,.166,.134,.133),keel(pelvis,.068,.166,.134,.132),
    keel(pelvis,.07,.18,.148,.142),keel(pelvis,.12,.178,.146,.14),keel(torso,.035,.166,.133,.126),keel(torso,.15,.21,.172,.152,.034),
    keel(torso,.26,.226,.166,.158,.03),keel(torso,.35,.19,.126,.128,.008)],
    plate(.6,{rows:{0:plate(.62),1:()=>tone('mail',.25),2:plate(.48),3:()=>tone('tack',.4),4:paint('hide',.62,{mark:.2}),5:()=>tone('mail',.35),6:plate(.52,{fold:.06}),7:plate(.68,{fold:.06}),8:plate(.8)}}),0)
  k.slab(nest(pelvis,[0,.095,.152]),.07,.066,.022,paint('brass',.72,{mark:.25}))
  // The long tabard falls over the thighs and parts around each step.
  const front=Math.max(...legs.map(l=>l.knee[2]))
  k.sheet([0,.3,.66,.92,1].map(v=>[-1,-.36,.36,1].map((u,j)=>{
    const p=at(pelvis,[u*(.086+.05*v),.066-.5*v+(v>.9?-.05*(1-abs(u)):0),.146+.012*(j%3?1:-1)])
    p[2]=max(p[2]+.02*v,mix(p[2],front+.115,ease(v*1.35)))+(walk?.02*v*sin(t*2-.6):0)
    return p
  })),paint('royal',.66,{rise:-.05,fold:.09,rows:{3:paint('linen',.66)}}),false,()=>tone('night',.3))
  // Tassets strapped over the outside of each thigh.
  for(const leg of legs){
    const side=leg.side, d=unit(sub(leg.knee,leg.hip)), out=square([side,0,.35],d)
    const f=aim(add(at(pelvis,[side*.165,-.035,.05]),out,.022),mix(d,[0,-1,0],.35).map(v=>-v),out)
    k.solid([[0,.062,.016],[-.075,.085,.026],[-.17,.07,.022],[-.225,0,0]].map(([y,w,z])=>w?[[-w,-.012],[0,z-.03],[w,-.012],[w*.8,.004],[0,z+.012],[-w*.8,.004]].map(([x,q])=>at(f,[x,y,q])):[at(f,[0,y,0])]),plate(.66,{fold:.08,seed:side}))
  }
  const folds=cape(rig,{rows:[0,.13,.36,.66,.94,1],columns:8,top:1.455,width:.205,hem:.43,length:1.215,drag,sway:walk?.05:.016,t,tail:u=>1-.07*u*u,back:-.16,limbs:legCaps(rig,.15),pleat:.036})
  k.sheet(folds,paint('royal',.62,{rise:-.045,fold:.14,seed:2,rows:{4:paint('linen',.62,{fold:.08})}}),true,paint('crimson',.3,{fold:.1}))

  for(const [side,shoulder,elbow,wrist] of [[-1,shoulders[0],elbowR,wristR],[1,shoulders[1],elbowL,wristL]]){
    const ahead=side<0?[.75,.5,.55]:[-.8,.7,.3]
    k.limb(shoulder,elbow,wrist,ahead,[[.2,.07,.07],[.84,.06,.06],[.83,.074,.074,.084],[1,.08,.076,.1],[1.16,.058,.056,.062],[1.5,.063,.062],[1.49,.08,.08],[1.84,.052,.052]],6,
      plate(.62,{fold:.06,seed:side,rows:{0:paint('mail',.6),1:()=>tone('mail',.2),2:plate(.8),3:plate(.66),5:paint('brass',.6),6:plate(.78,{fold:.08})}}))
    // Three overlapping shoulder lames; the shield arm wears the heavier set.
    const big=side>0?1.12:1, arm=unit(sub(elbow,shoulder)), base=unit(lay(torso,[side*.9,-.42,0])), axis=unit(add(base,arm,.7))
    const f=aim(add(shoulder,torso.y,.012),axis,swing(lay(torso,[side*.42,.9,0]),base,axis))
    const lames=[[-.07,.082],[-.03,.124],[.03,.136],[.026,.12],[.084,.122],[.079,.106],[.142,.102]]
    k.solid(lames.map(([y,r])=>k.oval(f,y*big,r*big*1.05,r*big,r*big*.72,6,0,0,0)),
      plate(.72,{fold:.05,seed:side*3,rows:{0:plate(.72),1:plate(.84),2:()=>tone('mail',.3),3:plate(.72),4:()=>tone('mail',.3),5:plate(.6)}}),2)
  }
  // Neck cloth, twisted twice beneath the helm.
  k.solid([[.355,.165,.14,.15],[.415,.178,.165,.148],[.458,.15,.142,.126],[.49,.136,.126,.118],[.515,.1,.092,.09]].map(([y,w,front,back],i)=>
    Array.from({length:9},(_,j)=>{const a=tau*(j+i*.35)/9,s=sin(a);return at(torso,[w*cos(a),y-.03*max(0,s),s*(s>0?front:back)])})),paint('crimson',.66,{fold:.1,mark:.2,rows:{2:paint('crimson',.36)}}),0)

  k.face(skull,{skin:'tan',brow:'umber',iris:'#33506a',lips:'#8f4a3a',browTilt:.007,nose:1.05,jaw:1.12,socket:.3})
  // Dark hair pressed forward by the lining and stubble along the jaw.
  for(const [x,l] of [[-.07,.05],[-.03,.072],[.018,.058],[.062,.066]])
    k.vine([[x,.13,.1],[x*1.08-.008,.092,.128],[x*1.1-.02,.13-l*1.15,.121]].map(p=>at(skull,p)),[.026,.021,0],[0,0,1],4,paint('umber',.66,{rise:-.1}),0)
  const helm=[[-.03,.108,.13,.01],[.075,.118,.15,.012,0,.03],[.082,.137,.172,.012,.012,.034],[.03,.15,.186,.01,.026,.01],[-.05,.15,.186,.008,.034,-.01],[-.135,.108,.134,.012,.032,-.02]]
  k.cowl(skull,helm,[0,-.01,-.19],8,2.3,plate(.72,{fold:.06,mark:.2,rows:{0:()=>tone('void',.6),1:paint('brass',.62),2:plate(.82),5:plate(.46)}}))
  // The pointed visor is thrown back above the brow so his face stays open.
  const visor=nest(skull,[0,.035,.012],0,-1.02,0)
  k.sheet([[.062,.93],[.022,1.04],[.006,1.03],[-.055,.94]].map(([y,r],i)=>Array.from({length:7},(_,j)=>{
    const u=j/3-1,a=u*1.42
    return at(visor,[.166*r*sin(a),y-.03*(1-abs(u))*(i>1?1:-.3),.15*r*cos(a)+.062*max(0,1-abs(u)*1.4)*(i&&i<3?1:.55)])
  })),plate(.76,{fold:.06,rows:{1:(i,j)=>j===2||j===3?tone('steel',.6):tone('void',.5)}}),false,()=>tone('mail',.35))
  for(const side of sides)k.solid([[0,.027],[.022,.016]].map(([x,r])=>k.oval({o:at(skull,[side*(.146+x),.035,.012]),x:skull.y,y:skull.x,z:skull.z},0,r,r,r,5)),()=>tone('brass',.62),2)
  // Horsehair crest anchored along the comb of the helm.
  const lash=walk?.03:strike?.05:.01, whip=a=>lash*sin(t*(walk?2:1)-a)
  k.vine([[0,.19,.04],[0,.262,.0],[whip(.3),.285,-.085],[whip(.7),.245,-.175],[whip(1.1),.15,-.25],[whip(1.7)*1.5,-.05,-.268]].map(p=>at(skull,p)),[.024,.044,.056,.06,.052,0],[0,1,0],5,paint('crimson',.76,{rise:-.06,fold:.12,mark:.2}),1,.62)

  // Broad field sword: hollow-ground blade, straight guard and wrapped grip.
  const hilt=aim(wristR,sword.axis,sword.edge)
  const blade=[[.098,.044,.017],[.2,.041,.015],[.7,.034,.012],[.83,.026,.009],[.93,0,0]]
  k.solid(blade.map(([y,w,d])=>w?[[-d,-w*.36],[0,-w],[d,-w*.36],[d*.55,0],[d,w*.36],[0,w],[-d,w*.36],[-d*.55,0]].map(([x,z])=>at(hilt,[x,y,z])):[at(hilt,[0,y,0])]),
    (i,j,k)=>tone('steel',j===2||j===3||j===6||j===7?.42+.1*grain(i,j,1):j%2?.98:.8),1)
  k.vine([[0,.112,-.135],[0,.086,-.1],[0,.082,0],[0,.086,.1],[0,.112,.135]].map(p=>at(hilt,p)),[.017,.021,.03,.021,.017],hilt.y,5,paint('brass',.62,{mark:.3}))
  k.solid([[-.13,.019],[-.075,.022],[.06,.023]].map(([y,r])=>k.oval(hilt,y,r,r,r,5)),paint('tack',.5,{mark:.3}))
  k.solid([[-.178,.016],[-.158,.035],[-.128,.022]].map(([y,r])=>k.oval(hilt,y,r,r,r,6)),paint('brass',.66,{mark:.3}))
  k.fist(hilt,'steel',.6,1.12)

  // Curved heater, bound in iron, quartered in his two house colours.
  const wall=aim(add(wristL,unit(guard.face),.055),guard.up,guard.face)
  const outline=[[.33,.94],[.3,1],[.05,1],[-.13,.84],[-.29,.46],[-.39,.05]]
  const skin=outline.map(([y,w],i)=>[-1,-.86,-.42,0,.42,.86,1].map(u=>at(wall,[u*.255*w,y+(i===0?.03*(1-abs(u))+.018*abs(u):0),.07*(1-(u*w)**2)-.008+(abs(u)<.1?.014:0)])))
  k.sheet(skin,(i,j,q)=>j===0||j===5||i===0?tone('steel',.62+.2*grain(i,j,q)):(i<2)===(j<3)?tone('royal',.66-.05*i+.12*grain(i,j,q)):tone('linen',.74-.06*i+.14*grain(i,j,q)))
  const planks=[0,2,5].map(i=>[0,3,6].map(j=>add(skin[i][j],wall.z,-.022)))
  k.sheet(planks,paint('wood',.42,{fold:.1,mark:.3}),true)
  const rim=[...skin[0],...skin.slice(1).map(r=>r[6]),...skin[5].slice(1,6).reverse(),...skin.slice(1).map(r=>r[0]).reverse()]
  k.sheet([[...rim,rim[0]].map(p=>add(p,wall.z,-.022)),[...rim,rim[0]]],()=>tone('steel',.42))
  k.solid([[.056,.05],[.082,.044],[.104,.016]].map(([z,r])=>k.oval({o:at(wall,[0,.045,z]),x:wall.x,y:wall.z,z:wall.y},0,r,r,r,6)),plate(.76,{mark:.3}),2)
  k.fist(aim(wristL,[-.2,.1,-1],[0,1,0]),'steel',.5)
  return rig
}

function sylva(model,t,action,S) {
  const k=kit(model), walk=action==='walk', shoot=action==='attack', reach=CHAMPION_STRIDE/(4*S)
  const breath=sin(t)
  let o,bow,free,pull=0,arrow=false,drag=.04,grab=[0,1,0]
  if(walk){
    const g=gait(t)
    o={...g,hips:[-.17*cos(t),.03,.045*sin(t)],chest:[.15*cos(t),.09,-.03*sin(t)],head:[-.03*cos(t),-.02,0],feet:sides.map(s=>sole(s*.068,stride(t,s,reach)))}
    bow={hand:[.33,.92+.015*cos(2*t),.12-.13*cos(t)],axis:[.12,.66,-.74],face:[.25,.74,.62]}
    free=[-.29,.93+.03*cos(2*t),.08+.23*cos(t)];grab=[.2,-.9,.4]
    drag=.13
  }else if(shoot){
    pull=key(t,[0,.06,.55,1,0,0,0,0]);if(t>PI-.02)pull=0
    arrow=t>.7&&t<PI-.02
    const hold=q=>key(t,q)
    o={z:hold([0,0,-.02,-.03,-.01,0,0,0]),y:-.055,
      hips:[hold([-.62,-.72,-.8,-.82,-.8,-.76,-.68,-.62]),0,0],
      chest:[hold([-.62,-.8,-1.06,-1.14,-1.18,-1.1,-.76,-.56]),hold([.04,.04,0,-.01,-.03,0,.03,.05]),hold([0,0,.02,.03,.04,.02,0,0])],
      head:[hold([-.18,-.12,-.08,-.06,-.06,-.08,-.14,-.2]),hold([.08,.06,.01,0,-.02,0,.05,.08]),0],
      feet:[sole(-.12,{z:-.2,yaw:-1.05}),sole(.06,{z:.22,yaw:-.3})]}
    bow={hand:hold([[.2,1.08,.46],[.12,1.24,.58],[.05,1.38,.66],[.04,1.4,.66],[.03,1.39,.69],[.04,1.36,.67],[.12,1.2,.58],[.18,1.1,.5]]),
      axis:hold([[-.3,.8,.35],[-.24,.95,.14],[-.1,1,.02],[-.08,1,0],[-.12,1,.1],[-.14,1,.16],[-.22,.9,.3],[-.3,.8,.38]]),face:[.02,0,1]}
    free=hold([[-.12,1.5,-.2],[.04,1.24,.38],[-.02,1.39,.1],[-.05,1.42,-.06],[-.16,1.43,-.27],[-.2,1.38,-.28],[-.22,1.44,-.24],[-.17,1.54,-.24]])
    drag=hold([.03,.03,.02,.01,.08,.07,.05,.04])
  }else{
    o={x:-.015,y:-.03+.004*breath,hips:[-.08,0,.03],chest:[-.02,.02+.012*breath,-.03],rise:.006*breath,head:[.12+.06*sin(t-.5),-.01,.02],
      feet:[sole(-.1,{z:-.04,yaw:-.3}),sole(.11,{z:.08,yaw:.28})]}
    bow={hand:[.33,1.02+.005*breath,.23],axis:[.16,.94,-.14],face:[.55,.15,.8]}
    free=[-.245,1.01+.004*breath,.07];grab=[.5,-.5,.6]
  }
  const rig=stand({...o,width:.088,shoulder:.172}), {torso,skull,pelvis,legs,shoulders}=rig
  const [elbowL,wristL]=bend(shoulders[1],bow.hand,.28,.29,shoot?[.5,-.8,0]:[.6,-.6,-.6])
  // Her string hand follows the nock while the bow is drawn.
  const stave=aim(wristL,bow.axis,bow.face)
  const nock=at(stave,[0,.0,-.2-.44*pull])
  const string=arrow?nock:free
  const [elbowR,wristR]=bend(shoulders[0],string,.28,.29,shoot?[-.75,.12,-.6]:[-.7,-.3,-.7])

  // Fitted trousers, folded cuffs and soft-soled boots laced to the knee.
  for(const leg of legs){
    k.limb(leg.hip,leg.knee,leg.ankle,leg.forward,[[-.04,.088,.09,.1],[.25,.086,.088,.092],[.66,.066,.07],[1.08,.059,.064,.058]],7,paint('moss',.7,{rise:-.05,fold:.06,seed:leg.side}))
    k.limb(leg.hip,leg.knee,leg.ankle,leg.forward,[[1.02,.064,.07,.066],[1.03,.083,.088,.084],[1.17,.074,.076,.078],[1.16,.062,.064,.066],[1.42,.067,.063,.08],[1.94,.05,.053,.057]],7,
      paint('hide',.6,{seed:leg.side,rows:{0:()=>tone('hide',.3),1:paint('hide',.92),2:()=>tone('tack',.3),4:paint('hide',.48)}}))
    boot(k,leg,'hide',.52,{length:.145,width:.051})
    for(const s of [1.34,1.6])k.limb(leg.hip,leg.knee,leg.ankle,leg.forward,[[s-.03,.071-.03*(s-1.34),.069-.03*(s-1.34),.084-.05*(s-1.34)],[s+.03,.069-.03*(s-1.34),.066-.03*(s-1.34),.082-.05*(s-1.34)]],6,()=>tone('tack',.55))
  }
  k.solid([[pelvis,-.09,.13,.115,.125],[pelvis,-.01,.148,.12,.135],[pelvis,.09,.118,.098,.1],[torso,.06,.118,.1,.098],[torso,.17,.152,.142,.115],[torso,.23,.158,.15,.12],[torso,.32,.152,.108,.11],[torso,.385,.085,.075,.08],[torso,.45,.05,.052,.054]]
    .map(([f,y,w,front,back])=>k.oval(f,y,w,front,back,8)),paint('leaf',.62,{mark:.12,rows:{0:paint('moss',.5),2:paint('hide',.6),3:paint('hide',.7),7:paint('fair',.4)}}),0)
  // Leather leaves over the hips, long outside and cut high for running.
  for(const [a,l,w] of [[.62,.24,.075],[1.12,.17,.062],[2.02,.17,.062],[2.52,.24,.075],[3.2,.25,.08],[6.22,.25,.08]]){
    const d=[cos(a),0,sin(a)]
    const near=legs[d[0]<0?0:1], swing=dot(sub(near.knee,near.hip),d)
    const p=(x,y,out)=>{
      const q=at(pelvis,[d[0]*(.142+out)-d[2]*x,y,d[2]*(.13+out)+d[0]*x]), depth=max(0,(-.0-y)/.4)
      return clear(add(q,d,max(0,swing)*depth*1.1),legCaps(rig,.098))
    }
    k.sheet([[.045,.55,.004],[-.04,.95,.018],[-l*.72,1,.045],[-l,.12,.052]].map(([y,s,out])=>[1,0,-1].map(u=>p(u*w*s,y,out+(u?0:.013)))),paint('hide',.74,{rise:-.1,fold:.14,seed:a*7}))
  }
  for(const [y,w] of [[.052,.137],[.118,.127]])k.solid([[y-.021,w],[y+.021,w-.006]].map(([y,w])=>k.oval(pelvis,y,w,w*.86,w*.88,10)),paint('tack',.62,{mark:.2}),0)
  for(const [x,y] of [[.018,.052],[-.02,.118]])k.slab(nest(pelvis,[x,y,.118]),.042,.05,.016,()=>tone('steel',.82))
  // The quiver strap crosses her chest and carries the load for real.
  k.sheet([[.05,.27,.12],[-.02,.19,.146],[-.085,.09,.113],[-.118,.0,.062]].map(([x,y,z])=>[-1,1].map(u=>at(torso,[x+u*.02,y+u*.013,z+.008]))),paint('hide',.42))

  const folds=cape(rig,{rows:[0,.16,.5,.92,1],columns:8,top:1.43,width:.155,hem:.31,length:.84,drag,sway:walk?.045:.014,t,tail:u=>1+.12*sin(u*2.6+.7)-.1*u*u,back:-.12,limbs:legCaps(rig,.13),pleat:.028})
  for(let j=0;j<folds[0].length;j++)folds[4][j][1]+=j%2?.045:-.03
  k.sheet(folds,paint('leaf',.56,{rise:-.045,fold:.13,seed:5,rows:{3:paint('leaf',.86,{fold:.08})}}),true,paint('moss',.35,{fold:.1}))

  for(const [side,shoulder,elbow,wrist] of [[-1,shoulders[0],elbowR,wristR],[1,shoulders[1],elbowL,wristL]]){
    const ahead=side<0?(shoot?[.4,-.9,.3]:[.7,.3,.7]):shoot?[-.5,.8,0]:[-.6,.6,.6]
    k.limb(shoulder,elbow,wrist,ahead,[[-.08,.058,.058],[.12,.067,.066],[.5,.056,.056],[1,.047,.046],[1.2,.05,.05],[1.22,.062,.062],[1.5,.056,.056],[1.78,.044,.044],[1.8,.036,.036]],7,
      paint('moss',.76,{fold:.05,seed:side,rows:{4:()=>tone('hide',.3),5:paint('hide',.76),6:paint('hide',.62,{fold:.1}),7:()=>tone('tack',.3)}}))
  }
  // A layered guard protects the shoulder nearest the bow.
  {
    const arm=unit(sub(elbowL,shoulders[1])), base=unit(lay(torso,[.9,-.42,0])), axis=unit(add(base,arm,.7))
    const f=aim(shoulders[1],axis,swing(lay(torso,[.42,.9,0]),base,axis))
    k.sheet([[-.05,.06],[-.015,.094],[.045,.104],[.038,.088],[.105,.086],[.1,.072]].map(([y,r])=>Array.from({length:6},(_,j)=>{const a=(j/5*2-1)*1.8;return at(f,[r*1.05*sin(a),y,r*cos(a)])})),
      paint('steel',.62,{fold:.07,rows:{2:()=>tone('tack',.5),4:()=>tone('tack',.4),3:paint('steel',.52)}}),true)
  }
  // Leather capelet meets the hood; its front edge is laced shut.
  const arms=[[shoulders[0],elbowR,.07],[shoulders[1],elbowL,.078]]
  k.solid([[.46,.07,.072,.08],[.425,.118,.108,.12],[.355,.186,.142,.14],[.27,.208,.162,.156],[.235,.212,.166,.16]].map(([y,w,front,back],i)=>Array.from({length:12},(_,j)=>{
    const a=tau*(j+.5)/12,s=sin(a),point=i>2?-.05*max(0,s)**3-(j%2?.02:0):0
    return clear(at(torso,[w*cos(a),y+point,s*(s>0?front:back)]),arms)
  })),paint('leaf',.76,{rise:-.05,fold:.07,seed:9,rows:{3:paint('leaf',.98)}}),0)

  k.face(skull,{skin:'fair',brow:'copper',iris:'#2f7a4b',lips:'#c96a58',browTilt:-.002,nose:.7,jaw:.86,socket:.44})
  k.cowl(skull,[[-.02,.106,.128,.01],[.112,.116,.156,0,.016,.028],[.13,.137,.18,0,.026,.034],[.098,.15,.194,0,.032,.026],[.02,.163,.198,.002,.04,0],[-.075,.156,.184,0,.036,-.02],[-.155,.112,.138,-.005,.024,-.03]],
    [0,-.02,-.235],10,2.3,paint('leaf',.72,{seed:21,mark:.15,fold:.05,rows:{0:()=>tone('void',.7),1:paint('leaf',.98),2:paint('leaf',.84),6:paint('leaf',.42)}}))
  // Swept copper fringe, long ears through the hood and a heavy side braid.
  for(const [x,y,x2,y2,r] of [[.012,.135,-.075,.05,.034],[.02,.135,.06,.064,.032],[-.05,.12,-.104,-.03,.026],[.07,.115,.106,-.05,.028]])
    k.vine([[x,y,.098],[(x+x2)/2,(y+y2)/2+.014,.126],[x2,y2,abs(x2)>.09?.085:.116]].map(p=>at(skull,p)),[r*.8,r,0],[0,0,1],4,paint('copper',.8,{rise:-.12,seed:x*99}),0)
  for(const side of sides){
    const root=[side*.128,-.005,.045], ear=[[side*.146,.046,.028],[side*.265,.092,-.052],[side*.15,-.045,.03]].map(p=>at(skull,p)), r=at(skull,root), inner=at(skull,[side*.168,.012,.052])
    const face=(a,b,c,v)=>side>0?k.tri(a,b,c,tone('fair',v)):k.tri(a,c,b,tone('fair',v))
    face(ear[0],inner,ear[1],.8);face(inner,ear[2],ear[1],.55);face(ear[0],r,inner,.6);face(r,ear[2],inner,.45);face(ear[0],ear[1],ear[2],.4)
  }
  const tress=(p,q)=>mix(at(skull,p),at(torso,[p[0],p[1]+.555,p[2]+.03]),q), wag=.012*sin(t-.8)
  for(let i=0;i<5;i++){
    const y=-.085-.068*i, x=.092+.012*i, z=.092+.022*min(i,2), s=i%2?1:-1, q=ease(i/3), r=.038-.0035*i
    k.vine([[x-s*.017,y+.026,z],[x+s*.012+wag*i*.3,y-.012,z+.017],[x+s*.004+wag*i*.4,y-.062,z+.004]].map(p=>tress(p,q)),[r*.62,r,r*.3],[0,0,1],5,paint('copper',.86,{rise:-.2,seed:i}),1)
  }
  k.vine([[.142+wag,-.405,.138],[.145+wag*1.4,-.44,.14],[.138+wag*2,-.51,.128]].map(p=>tress(p,1)),[.019,.027,0],[0,0,1],5,paint('copper',.7,{rows:{0:()=>tone('tack',.4)}}),1)

  // Deep quiver on the drawing side with goose-feather shafts.
  const quiver=nest(torso,[-.115,.19,-.225],.1,-.08,.42)
  k.solid([[-.27,.042],[-.24,.056],[.12,.072],[.15,.082],[.19,.08],[.17,.062]].map(([y,r])=>k.oval(quiver,y,r,r*.86,r*.86,7)),paint('hide',.58,{mark:.2,rows:{2:paint('hide',.34),3:paint('hide',.86),4:()=>tone('tack',.1)}}))
  for(const [x,z,h] of [[-.032,.01,.36],[.004,-.026,.4],[.036,.012,.345],[.0,.03,.375]]){
    const p=y=>at(quiver,[x*(1+y*.8),y,z])
    k.vine([p(.12),p(h)],[.009,.008],quiver.z,3,()=>tone('wood',.85),2)
    for(const [dx,dz] of [[.028,0],[-.014,.026]]){
      const a=p(h-.012),b=p(h-.115),c=at(quiver,[x*1.25+dx,h+.012,z+dz]),d=at(quiver,[x*1.2+dx,h-.085,z+dz])
      const c1=tone('linen',.95),c2=tone('crimson',.62)
      k.tri(a,b,c,c1);k.tri(b,d,c,c2);k.tri(a,c,b,c1);k.tri(b,c,d,c2)
    }
  }

  // Self bow with whipped limbs. Drawing it pulls the tips in and back.
  const flex=pull*.1, curve=[[0,0,.027],[.1,.012,.024],[.27,-.008,.023],[.45,-.07-flex*.35,.019],[.61,-.15-flex*.8,.015],[.7,-.185-flex,.012],[.765,-.15-flex,.006]]
  const tips=[]
  for(const side of sides){
    const line=curve.map(([y,z])=>at(stave,[0,side*(y-(y>.4?flex*.5*(y-.3):0)),z]))
    k.vine(line,curve.map(p=>p[2]),stave.x,5,paint('wood',.74,{mark:.28,seed:side,rows:{0:paint('hide',.5),2:paint('wood',.9)}}),2)
    k.vine([mix(line[2],line[3],.35),mix(line[2],line[3],.62)],[.027,.026],stave.x,5,()=>tone('crimson',.5))
    tips.push(line[5])
  }
  const rest=mix(tips[0],tips[1],.5), pin=arrow?wristR:rest
  for(const tip of tips)k.vine([tip,pin],[.005,.005],stave.x,3,()=>tone('linen',.85),0)
  if(shoot){
    // Keep the arrow vertices in the grip after release, so the bow and
    // hands retain their vertex indices throughout the attack.
    const d=arrow?unit(sub(add(stave.o,stave.x,-.012),pin)):stave.z
    const size=arrow?1:.14
    const end=q=>add(arrow?pin:stave.o,d,arrow?q:(q-.37)*.045)
    k.vine([end(-.015),end(.68)],[.0085*size,.0085*size],stave.y,4,()=>tone('wood',.95),1)
    k.vine([end(.66),end(.69),end(.77)],[.01*size,.022*size,0],stave.y,4,paint('steel',.86))
    for(const s of sides){
      const tip=add(end(.0),stave.y,s*.032*size),far=end(.12)
      k.tri(end(0),far,tip,tone('linen',.95));k.tri(end(0),tip,far,tone('linen',.95))
    }
  }
  k.fist(stave,'hide',.56,.88)
  const direction=unit(sub(wristR,elbowR))
  k.fist(shoot?aim(wristR,[0,1,.1],direction):aim(wristR,cross(direction,grab),direction),'hide',.6,.82)
  return rig
}

const cast={
  u1:{make:garrick,scale:.5},
  u2:{make:aldren,scale:.5},
  u3:{make:sylva,scale:.492}
}
export function champion(model,id,t,action='walk') {
  const hero=cast[id]
  if(!hero)throw new Error('Unknown champion '+id)
  hero.make(model,((t%tau)+tau)%tau,action,hero.scale)
  return hero.scale
}
