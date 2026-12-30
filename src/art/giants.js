// The three largest walkers. Everything faces +Z with the soles on y=0, and is
// authored at a comfortable size: giant() returns the scale to finish with.
const tau=2*Math.PI
const sides=[-1,1]
const {sin,cos,min,max,abs,hypot,round,floor,sqrt}=Math

// Distance travelled over one full cycle (two steps), in world units.
export const GIANT_STRIDE={u7:.66,u10:.92,golem:.58}

// Painted ramps run from the shadow side to the sunlit edge.
const flesh=['#2f1e2f','#482c41','#6b4152','#93605f','#bd8b77']
const belly=['#432a37','#633f4a','#8b5a5a','#b17e6c','#d3a588']
const pelt=['#17131d','#231c29','#322735','#493842','#6b5552']
const iron=['#1c1b25','#2c2933','#454047','#6b6263','#a39686']
const rust=['#42181f','#662724','#8f3a2b','#b8573a','#dc8558']
const bone=['#6a5149','#96755d','#c6a37b','#e5cca0','#f8ebc8']
const hide=['#291b1d','#412a26','#5e3f2f','#82593b','#ab7f4e']
const oak=['#3a2421','#5b3929','#835331','#a87140','#cf9a58']
const cut=['#8a5a35','#a87443','#c99657','#e2b673','#f2d292']
const basalt=['#16141e','#24202b','#38323e','#58505c','#8d8283']
const sinew=['#25162a','#39213a','#55314b','#74475c','#9b6a6e']
const coal=['#120e16','#17121b','#1e1721','#281d27','#33252c']
const glow=['#b83c24','#dc5a2b','#ff8542','#ffac5c','#ffce86']
const stone=['#4a494f','#67655f','#8c8674','#b2a98e','#d9cfab']
const slate=['#3b3d45','#535553','#726f62','#959079','#bbb193']
const moss=['#2b4330','#3d5935','#547437','#769542','#9fb757']
const flax=['#7d6244','#a08056','#c4a26e','#dfc38d','#f2dfb0']
const amber=['#f79a34','#fda63d','#ffb248','#ffbe57','#ffcb69']

const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const sub=(a,b)=>add(a,b,-1)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const l=hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l]}
const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k)
const ease=k=>{k=min(1,max(0,k));return k*k*(3-2*k)}
// The part of a direction that lies square to an axis.
const square=(a,axis)=>unit(add(a,axis,-dot(a,axis)))
const chip=(a,b)=>{const v=sin(a*127.1+b*311.7)*43758.5453;return (v-floor(v))*2-1}

// A space maps a local point into the model. Mirrored spaces flip winding.
function space(o,x,y,z){
  const map=p=>[o[0]+x[0]*p[0]+y[0]*p[1]+z[0]*p[2],
    o[1]+x[1]*p[0]+y[1]*p[1]+z[1]*p[2],o[2]+x[2]*p[0]+y[2]*p[1]+z[2]*p[2]]
  map.flip=dot(cross(x,y),z)<0
  return map
}
const ground=(x=0,y=0,z=0)=>space([x,y,z],[1,0,0],[0,1,0],[0,0,1])
function within(parent,map){
  const out=p=>parent(map(p))
  out.flip=!!parent.flip!==!!map.flip
  return out
}
// Rotation about a pivot, so a whole figure can share its rest coordinates.
// +pitch bows forward, +yaw turns towards +X and +roll raises the +X side.
function joint(parent,pivot,pitch=0,yaw=0,roll=0,shift=[0,0,0]){
  const a=cos(pitch),b=sin(pitch),c=cos(yaw),d=sin(yaw),e=cos(roll),f=sin(roll)
  const turn=([x,y,z])=>{
    [x,y]=[x*e-y*f,x*f+y*e];
    [y,z]=[y*a-z*b,y*b+z*a]
    return [x*c+z*d,y,z*c-x*d]
  }
  const out=p=>parent(add(add(pivot,shift),turn(sub(p,pivot))))
  out.flip=parent.flip
  return out
}
const offset=(parent,x,y,z,side=1,k=1)=>within(parent,space([x,y,z],[side*k,0,0],[0,k,0],[0,0,k]))
// Limb space: +X points away from the body, y runs 0..1 from a to b. Limbs swing
// fore and aft, so a sideways reference keeps them from ever twisting over.
// The renderer blends baked poses by vertex, which relies on that.
function limb(a,b,side){
  const axis=sub(b,a),y=unit(axis),x=square([side,0,0],y)
  return space(a,x,axis,cross(x,y).map(v=>v*-side))
}
// Two bone reach. The joint bends towards the pole.
function bend(a,b,la,lb,pole){
  const d=sub(b,a),l=min(hypot(...d),la+lb-.001),dir=unit(d)
  const along=(la*la-lb*lb+l*l)/(2*l)
  return add(add(a,dir,along),square(pole,dir),sqrt(max(0,la*la-along*along)))
}

function sculptor(model){
  // Large planes catch the sun, undersides fall into shadow.
  function face(map,points,ramp,bias=0){
    const p=points.map(map)
    if(map.flip)p.reverse()
    const n=p.length===4?unit(cross(sub(p[2],p[0]),sub(p[3],p[1])))
      :unit(cross(sub(p[1],p[0]),sub(p[2],p[0])))
    const color=ramp[min(4,max(0,round(1.75+n[1]*1.65+n[2]*.35+bias)))]
    for(let i=2;i<p.length;i++)model.tri(p[0],p[i-1],p[i],color)
  }
  function skin(map,mat,rings,{bottom=true,top=true,bias=0}={}){
    const paint=(points,band,i,n)=>{
      const m=typeof mat==='function'?mat(band,i,n):mat
      if(Array.isArray(m[0]))face(map,points,m[0],bias+m[1])
      else face(map,points,m,bias)
    }
    for(let k=1;k<rings.length;k++){
      const a=rings[k-1],b=rings[k],n=max(a.length,b.length)
      for(let i=0;i<n;i++){
        const j=(i+1)%n
        if(a.length===1)paint([a[0],b[i],b[j]],k-1,i,n)
        else if(b.length===1)paint([a[i],b[0],a[j]],k-1,i,n)
        else paint([a[i],b[i],b[j],a[j]],k-1,i,n)
      }
    }
    const first=rings[0],last=rings[rings.length-1]
    if(bottom&&first.length>2)for(let i=2;i<first.length;i++)
      paint([first[0],first[i-1],first[i]],-1,i,first.length)
    if(top&&last.length>2)for(let i=2;i<last.length;i++)
      paint([last[0],last[i],last[i-1]],rings.length-1,i,last.length)
  }
  // Rings are [y, half-width, half-depth, centre x, centre z].
  function loft(map,mat,rings,{n=6,turn=.5,rough=0,seed=1,...rest}={}){
    skin(map,mat,rings.map(([y,w,d=w,x=0,z=0],k)=>{
      if(!w)return [[x,y,z]]
      return Array.from({length:n},(_,i)=>{
        const a=tau*(i+turn)/n,r=1+rough*chip(i+seed,k*1.7+seed)
        // Chipped stone still needs a level sole.
        return [x+w*r*cos(a),y&&y+rough*.35*w*chip(i*3+seed,k+seed),z+d*r*sin(a)]
      })
    }),rest)
  }
  // A symmetrical body section, listed from the breastbone round to the spine.
  // The material receives the facet counted from the front on either flank.
  function hull(map,mat,rings,{rough=0,seed=1,...rest}={}){
    const half=rings[0][1].length
    const pick=typeof mat==='function'?(b,i,n)=>mat(b,min(i,n-1-i),i<n/2?-1:1):mat
    skin(map,pick,rings.map(([y,pts],k)=>{
      const left=pts.map(([x,z])=>[-x,y,z]),right=pts.slice(1,half-1).reverse().map(([x,z])=>[x,y,z])
      return [...left,...right].map(([x,h,z],i)=>rough?
        [x*(1+rough*chip(i+seed,k+2)),h+rough*.24*chip(i+seed,k+5),z*(1+rough*chip(i+seed,k+9))]:[x,h,z])
    }),rest)
  }
  function tube(map,mat,path,radii,n=5,{hint=[0,0,1],flat=1,...rest}={}){
    let x
    skin(map,mat,path.map((p,i)=>{
      if(!radii[i])return [p]
      const y=unit(sub(path[min(i+1,path.length-1)],path[max(0,i-1)]))
      x=square(x||cross(y,hint),y)
      const z=cross(x,y)
      return Array.from({length:n},(_,j)=>{
        const a=tau*(j+.5)/n
        return add(add(p,x,radii[i]*cos(a)),z,radii[i]*flat*sin(a))
      })
    }),rest)
  }
  // A bevelled slab facing +Z. Its outline runs anticlockwise from the front.
  function plate(map,mat,outline,{edge=mat,z=0,t=.03,rim=.04,bevel=.24,curve=0,bias=0}={}){
    const c=outline.reduce((s,p)=>add(s,[...p,0],1/outline.length),[0,0,0])
    const at=([x,y],depth)=>[x,y,z+depth-curve*x*x]
    const inner=outline.map(p=>at([p[0]+(c[0]-p[0])*bevel,p[1]+(c[1]-p[1])*bevel],t))
    const outer=outline.map(p=>at(p,0))
    outline.forEach((p,i)=>{
      const j=(i+1)%outline.length
      if(rim)face(map,[at(p,-rim),at(outline[j],-rim),outer[j],outer[i]],edge,-.4)
      face(map,[outer[i],outer[j],inner[j],inner[i]],edge,.75)
    })
    face(map,inner,mat,bias)
  }
  // Rows of points, visible from both sides.
  function cloth(map,mat,rows){
    for(let k=1;k<rows.length;k++)for(let i=1;i<rows[k].length;i++){
      const q=[rows[k][i-1],rows[k][i],rows[k-1][i],rows[k-1][i-1]]
      const m=typeof mat==='function'?mat(k-1,i-1):mat
      face(map,q,m,.35);face(map,[...q].reverse(),m,-.7)
    }
  }
  return {face,skin,loft,hull,tube,plate,cloth}
}

// The sole travels back with the ground while planted, rolls off the toe, then
// swings through and slaps down heel first.
function tread(step,travel,duty,height){
  step=(step%1+1)%1
  const span=travel*duty
  if(step<duty){
    const u=step/duty
    const peel=max(0,(u-.72)/.28)
    return {z:span*(.5-u),lift:0,pitch:u<.14?-.24*(1-u/.14):.46*peel*peel}
  }
  const u=(step-duty)/(1-duty),e=ease(u)
  return {z:span*(e-.5)-travel*(1-duty)*(2*u**3-3*u*u+u),
    lift:height*sin(Math.PI*u**.85),pitch:.46*(1-e)-.24*e}
}
// Attack poses are keyed on the eighths of the cycle. Impact is the fifth row.
function keyed(t,rows){
  const u=((t/tau%1+1)%1)*rows.length,i=floor(u+1e-6)%rows.length
  return mix(rows[i],rows[(i+1)%rows.length],ease(max(0,u-floor(u+1e-6))))
}
// Shared skeleton: a pelvis over two planted feet, a chest and a steady head.
function rig(form,t,m){
  const pelvis=joint(ground(m.x,m.y,m.z),[0,form.hip[1],0],m.pitch,m.yaw,m.roll)
  const chest=joint(pelvis,form.waist,m.bow,m.twist,m.tilt,[0,m.breath||0,0])
  const head=joint(chest,form.neck,m.nod,m.look,m.cock)
  const torso=p=>mix(pelvis(p),chest(p),ease((p[1]-form.waist[1]+form.blend)/(2*form.blend)))
  torso.flip=false
  const legs=sides.map((side,i)=>{
    const f=m.feet[i],yaw=side*form.splay
    const base=joint(ground(side*form.stance,f.lift,f.z),[0,0,0],0,yaw)
    const foot=joint(base,[0,0,f.pitch>0?form.toe:-form.heel],f.pitch)
    const hip=pelvis([side*form.hip[0],form.hip[1],form.hip[2]])
    const ankle=foot([0,form.ankle,0])
    const front=[side*form.knock,0,1]
    const knee=bend(hip,ankle,form.thigh,form.shin,front)
    const mirrored=within(foot,space([0,0,0],[side,0,0],[0,1,0],[0,0,1]))
    return {side,hip,knee,ankle,foot:mirrored,
      thigh:limb(hip,knee,side),shin:limb(knee,ankle,side)}
  })
  return {pelvis,chest,head,torso,legs}
}
const stand=z=>sides.map(side=>({z:side*z,lift:0,pitch:0}))
function walk(form,t,stride,duty,lift){
  // The +X foot lands at t=0 and carries the weight until about t=4.
  const mid=duty*Math.PI
  return {feet:sides.map(side=>tread(t/tau+(side<0?.5:0),stride,duty,lift)),
    x:form.sway*cos(t-mid),y:-form.bob*(.35+cos(2*(t-.55))),z:.018*cos(2*(t-1.1)),
    pitch:.03+.02*cos(2*(t-.8)),yaw:-form.swivel*cos(t-.15),roll:form.sag*cos(t-mid+.25),
    bow:.035+.04*cos(2*(t-.95)),twist:form.swivel*1.85*cos(t-.4),tilt:-form.sag*1.9*cos(t-mid+.1),
    nod:-.03-.05*cos(2*(t-1.35)),look:-form.swivel*.8*cos(t-.45),cock:form.sag*.85*cos(t-mid)}
}
function rest(t,feet,sway){
  const b=sin(t-.5)
  return {feet:stand(feet),x:sway*sin(t),y:-.012+.008*b,z:0,pitch:.01,yaw:.02*sin(t),
    roll:-.012*sin(t),bow:-.018*b,twist:.03*sin(t-.5),tilt:.014*sin(t),breath:.013*b,
    nod:.035*sin(t-1.1),look:-.075*sin(t-.6),cock:0}
}

// Hands curl round a bar along local X, at y=.18 z=.07. Fists use the same grip.
function hand(s,map,mat,nail,{fingers=3,n=4,shut=0}={}){
  const grip=.05*shut
  s.loft(map,mat,[[-.02,.092,.082],[.07,.14,.1+grip*.6,0,-.015],[.2,.142,.078+grip,0,-.035+grip*.6]],{n:6,bottom:false})
  const gap=.27/fingers
  for(let i=0;i<fingers;i++){
    const x=(i-(fingers-1)/2)*gap,k=i===1?1.05:.97
    s.tube(map,b=>b===1?nail:mat,[[x,.165,-.035],[x,(.295-grip*.5)*k,.045],[x,.2-grip*1.7,.175-grip*.6]],[gap*.6,gap*.62,gap*(.46+shut*.1)],n,{hint:[1,0,0],bottom:false})
  }
  s.tube(map,mat,[[.11,.05,.03],[.1,.115-grip*.6,.15],[.02,.17-grip*1.7,.205-grip*.5]],[.058,.056,.038],n,{bottom:false})
}
// Seat a hand on a shaft, reaching in from its own side of the bar.
function seat(at,shaft,reach,side,k){
  const x=shaft,y=square(reach,x),z=cross(x,y).map(v=>v*-side)
  const o=add(add(at,y,-.18*k),z,-.07*k)
  return {wrist:o,map:space(o,x.map(v=>v*k),y.map(v=>v*k),z.map(v=>v*k))}
}
// A loose hand hangs with its palm turned in towards the thigh.
function fist(elbow,wrist,side,k,front=.4){
  const y=unit(sub(wrist,elbow)),z=square([-side,0,front],y),x=cross(y,z).map(v=>v*-side)
  return space(wrist,x.map(v=>v*k),y.map(v=>v*k),z.map(v=>v*k))
}

// A torso section: half-width, chest and back depth, centre z, breastbone groove.
const section=(y,w,f,b,z=0,groove=.08)=>[y,[[0,z+f*(1-groove)],[w*.44,z+f],[w*.84,z+f*.58],
  [w,z-.04],[w*.78,z-b*.68],[w*.34,z-b],[0,z-b*.9]]]
const flapRows=(top,z,w,len,cut,sway,n=3)=>Array.from({length:n+1},(_,k)=>{
  const u=k/n,y=top-len*u,at=w*(1-.18*u)
  return [-1,0,1].map(i=>[i*at+sway[0]*u*u,y+(k===n?cut[i+1]:0),z+sway[1]*u*u-abs(i)*.03])
})

// Siege Brute: a hunched ogre whose maul is the sawn head of a battering ram.
function brute(s,t,action){
  const scale=.53
  const form={hip:[.25,.8,-.03],waist:[0,1,0],blend:.22,neck:[0,1.5,.26],stance:.29,splay:.2,
    knock:.24,ankle:.15,toe:.33,heel:.15,thigh:.43,shin:.4,sway:.075,bob:.036,swivel:.15,sag:.055}
  const strike=action==='attack'
  let m,grip,shaft
  if(strike){
    // y z pitch bow twist nod | grip | angle of the haft above the horizon.
    // The arc is shared evenly between the eighths so the blend stays rigid.
    const k=keyed(t,[
      [-.03,0,.02,0,-.1,0, -.04,1.2,.68, 2.13],
      [-.03,-.05,-.04,-.1,-.1,.06, -.05,1.56,.68, 2.44],
      [.01,-.09,-.09,-.24,-.05,.18, -.04,1.98,.48, 2.34],
      [-.05,.05,.05,.14,0,-.08, 0,1.74,.96, 1.04],
      [-.2,.17,.2,.52,.04,-.5, 0,.78,1.02, -.27],
      [-.18,.16,.19,.49,.04,-.46, 0,.8,1.02, -.23],
      [-.12,.08,.11,.26,0,-.22, -.01,.98,.94, .7],
      [-.05,.02,.04,.07,-.07,-.03, -.03,1.12,.78, 1.6]])
    m={feet:[{z:-.2,lift:0,pitch:0},{z:.2,lift:0,pitch:0}],x:0,y:k[0],z:k[1],pitch:k[2],yaw:-.05,roll:0,
      bow:k[3],twist:k[4],tilt:0,nod:k[5],look:-k[4],cock:0}
    grip=k.slice(6,9);shaft=unit([-.06,sin(k[9]),cos(k[9])])
  }else m=action==='idle'?rest(t,.1,.022):walk(form,t,GIANT_STRIDE.u7/scale,.62,.17)
  const {pelvis,chest,head,torso,legs}=rig(form,t,m)
  if(!grip){
    // The ram rides the collar and jolts a beat behind each footfall.
    const jolt=action==='walk'?.03*cos(2*(t-1.2)):.008*sin(t-1)
    grip=chest([-.5,1.24+jolt,.56])
    shaft=unit(sub(chest([-.58,1.94+jolt*2.2,-.15]),grip))
  }

  // Trunk: a barrel gut under slab pectorals, with the spine risen into a hump.
  s.hull(torso,(b,i)=>b>3||i>3||b===3&&i===3?[pelt,b>3?-.35:0]:i<2?[belly,b===3?.4:0]:[flesh,b===2?-.6:0],[
    section(.72,.4,.27,.26,-.01),section(1.02,.46,.45,.32,.03,.02),
    section(1.26,.5,.4,.4,.07,.1),section(1.42,.64,.47,.47,.09,.2),section(1.66,.63,.36,.52,.06,.12),
    section(1.86,.42,.2,.4,-.02),section(1.96,.18,.09,.2,-.1)],{bottom:false})
  s.tube(chest,flesh,[[0,1.58,.2],[0,1.49,.5]],[.31,.21],6,{bottom:false,top:false})
  // A matted mantle: lapped locks fall forward over the collar and bristle back
  // along the spine. Each is [root, tip, half-width, shade].
  for(const [a,b,w,k] of [
    [[-.26,1.86,.12],[-.36,1.63,.52],.17,.5],[[.24,1.86,.12],[.34,1.62,.53],.17,-.1],
    [[-.46,1.76,.12],[-.66,1.52,.42],.15,-.2],[[.02,1.92,.02],[.02,1.79,.44],.19,1],
    [[-.22,1.88,-.16],[-.3,1.9,.24],.16,1],[[.22,1.88,-.16],[.3,1.89,.25],.16,.3],
    [[-.36,1.84,-.1],[-.68,1.8,-.18],.16,.6],[[0,1.84,-.08],[.02,2.1,-.44],.17,.9],
    [[-.2,1.74,-.22],[-.3,1.93,-.62],.17,.3],[[.2,1.74,-.22],[.27,1.9,-.64],.17,.7],[[0,1.7,-.4],[.02,1.68,-.78],.18,.4]])
    s.tube(chest,pelt,[a,b],[w,0],4,{flat:.62,bottom:false,hint:[1,0,0],bias:k})

  // Head: carried low, all jaw, under a hammered skullcap.
  const skull=offset(head,0,1.47,.56)
  const jaw=(y,w,f,b=.15)=>[y,[[0,f],[w*.62,f*.9],[w,f*.2],[w*.8,-b],[0,-b*1.1]]]
  s.hull(skull,(b,i)=>b===3&&i<2?[flesh,-1.7]:b<2?belly:flesh,[
    jaw(-.24,.13,.17,.06),jaw(-.15,.22,.28),jaw(-.04,.215,.255),jaw(.03,.175,.2),jaw(.12,.18,.185),
    jaw(.18,.205,.25),jaw(.24,.18,.19)],{top:false})
  s.loft(skull,b=>b===0?rust:iron,[[.175,.236,.262,0,.005],[.235,.23,.25,0,.005],[.355,.12,.13]],{n:8,bottom:false,bias:.2})
  s.tube(skull,flesh,[[0,.13,.21],[0,.02,.27]],[.03,.052],4,{bias:.5})
  for(const side of sides){
    const half=offset(skull,0,0,0,side)
    s.face(half,[[.036,.068,.225],[.135,.082,.172],[.13,.132,.18],[.04,.112,.228]],glow,.6)
    s.tube(half,bone,[[.115,-.11,.245],[.165,.03,.3],[.15,.18,.275]],[.05,.042,0],5,{bottom:false})
    s.tube(half,flesh,[[.16,.06,.01],[.4,.04,-.12]],[.075,0],4,{flat:.5,bottom:false,hint:[0,0,1]})
  }

  // Legs: short, bowed and wide-footed.
  for(const leg of legs){
    s.loft(leg.thigh,flesh,[[-.2,.16,.19],[.12,.225,.245,.01],[.55,.2,.22,.015],[1.1,.095,.1]],{n:6,bottom:false,bias:-.1})
    s.loft(leg.shin,b=>b===0?flesh:pelt,[[-.12,.085,.09],[.18,.172,.182,.01,-.01],[.68,.135,.14],[1.02,.115,.12]],{n:6,top:false})
    s.loft(leg.foot,flesh,[[0,.165,.2,0,.03],[.08,.17,.205,0,.03],[.21,.115,.12,0,-.02]],{n:6,top:false,bottom:false,bias:-.3})
    for(const x of [-.1,.02,.13])s.tube(leg.foot,b=>b?bone:flesh,[[x,.066,.15],[x*1.15,.056,.29-abs(x-.02)*.4],[x*1.2,.02,.36-abs(x-.02)*.4]],[.066,.058,0],4,{bottom:false})
  }

  // War belt, hide apron and a slung plate over each hip.
  const girth=(y,k)=>{const [h,p]=section(y,.44,.37,.32,.01,.02);return [h,p.map(([x,z])=>[x*k,z*k])]}
  s.hull(pelvis,hide,[girth(.83,1.06),girth(.95,1.09)],{bottom:false,bias:.3})
  s.plate(offset(pelvis,0,.89,.405),iron,[[-.12,.0],[-.075,-.1],[.075,-.1],[.12,0],[.075,.1],[-.075,.1]],{edge:rust,t:.05,rim:0})
  const sway=[.05*sin(t-.8),.05*cos(2*t-.9)]
  s.cloth(pelvis,b=>b===2?rust:hide,flapRows(.85,.36,.17,.44,[.05,-.05,.02],sway))
  s.cloth(pelvis,pelt,flapRows(.88,-.33,.27,.4,[.0,-.08,.05],[sway[0],-sway[1]-.02],2))
  for(const side of sides){
    const hip=joint(offset(pelvis,side*.47,.88,.03,side),[0,0,0],-.2,1.15)
    s.plate(hip,iron,[[-.18,-.16],[0,-.27],[.18,-.16],[.2,.05],[-.2,.05]],{edge:rust,z:.02,rim:.04,t:.03,curve:.7,bevel:.18})
  }

  // Arms: slab shoulders and long forearms that nearly brush the knees.
  const shaftAt=q=>add(grip,shaft,q)
  sides.forEach(side=>{
    const shoulder=chest([side*.62,1.56,.08])
    const swing=action==='walk'?-side*cos(t-.4):.18*sin(t-.7)
    const held=(side<0||strike)&&seat(shaftAt(side<0?.02:-.27),shaft,[-side,0,.12],side,1.02)
    const wrist=held?held.wrist:add(chest([side*.9,.74+.05*swing*swing,.2]),[0,0,.31*swing])
    const elbow=bend(shoulder,wrist,.49,.5,strike?[side,-.45,-.12]:[side*.75,-.2,-.8])
    const palm=held?held.map:fist(elbow,wrist,side,1.08)
    const upper=limb(shoulder,elbow,side),lower=limb(elbow,wrist,side)
    s.loft(upper,b=>!b&&side<0?[pelt,.4]:flesh,[[-.3,.16,.17,-.04],[.06,.25,.265,-.005],[.42,.225,.24,.01],[1.04,.135,.145]],{n:7,top:false,bottom:side<0})
    s.loft(lower,flesh,[[-.12,.135,.145],[.32,.2,.195,.01]],{n:6,bottom:false,top:false})
    s.loft(lower,b=>b===1?iron:rust,[[.3,.215,.208],[.39,.228,.222],[.95,.16,.156]],{n:6})
    hand(s,palm,flesh,[flesh,.5],{shut:held?0:1})
  })
  // Three lapped lames shield only the leading shoulder.
  const lames=joint(offset(chest,.66,1.64,.06),[0,0,0],0,0,-.72)
  const lame=(y,w,d,x,h=.17)=>s.loft(lames,b=>b===0?rust:iron,
    [[y,w,d,x],[y+.05,w*1.01,d*1.01,x],[y+h,w*.62,d*.66,x*.6]],{n:6,turn:.5,bottom:false,bias:.25})
  lame(-.2,.31,.35,.04);lame(-.07,.29,.335,.0);lame(.06,.25,.3,-.05,.15)
  for(const [x,z] of [[.02,.17],[.06,-.02],[.0,-.2]])
    s.tube(lames,bone,[[x,.1,z],[x+.05,.35,z*1.3]],[.062,0],4,{bottom:false})

  // The ram: an iron-shod trunk pegged across a stripped sapling.
  const wide=square([1,0,0],shaft),face=cross(wide,shaft)
  s.loft(space(grip,wide,shaft,face),oak,[[-.42,.05],[1.2,.055]],{n:5})
  const maul=space(shaftAt(1.06),wide,face,cross(wide,face))
  s.loft(maul,b=>b===0||b===6?rust:b===3?oak:iron,[
    [-.43,.135],[-.385,.195],[-.2,.202],[-.19,.166],[.19,.166],[.2,.202],[.385,.195],[.43,.135]],{n:8})
  s.loft(maul,iron,[[-.075,.182],[.075,.182]],{n:8,bias:.5,top:false,bottom:false})
  return scale
}

// Titan: a horned colossus in lapped basalt, its furnace caged by its own ribs.
function titan(s,t,action){
  const scale=1
  const form={hip:[.235,.92,-.02],waist:[0,1.08,0],blend:.16,neck:[0,1.64,.1],stance:.29,splay:.17,
    knock:.2,ankle:.16,toe:.36,heel:.18,thigh:.44,shin:.42,sway:.068,bob:.03,swivel:.11,sag:.045}
  const strike=action==='attack'
  let m,orbit
  if(strike){
    // y z pitch bow nod | gap between the wrists, reach and angle from the shoulder
    const k=keyed(t,[
      [-.02,0,.01,.01,0, .78,.74,-1.04],
      [-.05,-.04,-.01,-.08,.07, .6,.74,.27],
      [.01,-.07,-.07,-.17,.14, .38,.78,1.58],
      [-.08,.05,.07,.22,-.12, .29,.8,.3],
      [-.23,.12,.24,.72,-.58, .25,.86,-1.06],
      [-.21,.11,.23,.68,-.54, .26,.86,-1.06],
      [-.14,.05,.12,.3,-.22, .52,.78,-1.12],
      [-.05,.01,.04,.08,-.04, .72,.75,-1.08]])
    m={feet:[{z:-.12,lift:0,pitch:0},{z:.12,lift:0,pitch:0}],x:0,y:k[0],z:k[1],pitch:k[2],yaw:-.03,roll:0,
      bow:k[3],twist:0,tilt:0,nod:k[4],look:0,cock:0}
    orbit=k.slice(5)
  }else m=action==='idle'?rest(t,.07,.016):walk(form,t,GIANT_STRIDE.u10/scale,.64,.13)
  const {pelvis,chest,head,torso,legs}=rig(form,t,m)
  const shoulders=sides.map(side=>chest([side*.62,1.54,.02]))
  const wrists=sides.map((side,i)=>{
    if(strike){
      const [,y,z]=shoulders[i],[gap,reach,a]=orbit
      return [side*gap,y+reach*sin(a),z+reach*cos(a)]
    }
    const swing=action==='walk'?-side*cos(t-.45):.12*sin(t-.7)
    return add(chest([side*.85,.83+.04*swing*swing,.16]),[0,0,.22*swing])
  })

  // The chest is split open: only the innermost facets hold the fire.
  s.hull(torso,(b,i)=>b>1&&b<5&&!i?[b===3?glow:rust,b===3?0:-.7]:b<3?sinew:i>3?[basalt,.3]:basalt,[
    section(.76,.27,.2,.2,-.01),section(.92,.34,.25,.25,0),section(1.07,.27,.22,.23,.01,.12),
    section(1.2,.34,.29,.29,.03,.45),section(1.4,.49,.36,.37,.04,.5),section(1.56,.57,.34,.4,.02,.3),
    section(1.7,.44,.25,.33,-.02),section(1.79,.22,.16,.2,.0)],{bottom:false})
  for(const side of sides){
    const half=offset(chest,0,0,0,side)
    for(const [y,w,z] of [[1.16,.31,.325],[1.285,.4,.385],[1.41,.48,.415]])
      s.tube(half,[bone,.25],[[.055,y-.055,z+.02],[w*.52,y,z+.02],[w*.95,y+.05,z-.17],[w*1.02,y+.08,z-.36]],[.012,.04,.034,.014],4,{top:false})
    // Breast plates lap over the topmost rib and under the collar.
    s.plate(joint(offset(half,.235,1.57,.375),[0,0,0],-.24,.3,0),basalt,
      [[-.2,-.1],[.02,-.15],[.24,-.08],[.24,.09],[.04,.15],[-.19,.12]],{edge:iron,t:.045,rim:.09,bevel:.2,bias:.3})
  }
  s.loft(chest,b=>b===1?rust:basalt,[[1.66,.33,.31,0,.03],[1.74,.29,.28,0,.06],[1.79,.27,.265,0,.07]],{n:8,bottom:false,bias:.3})

  // Skull mask and forward-hooked horns.
  const skull=offset(head,0,1.75,.23)
  const mask=(y,w,f,b=.14)=>[y,[[0,f],[w*.52,f*.92],[w,f*.15],[w*.75,-b],[0,-b*1.1]]]
  s.hull(skull,(b,i)=>i>1?basalt:b===2?[coal,0]:[bone,b<2?-.3:.3],[
    mask(-.24,.055,.2,.02),mask(-.13,.095,.25,.08),mask(-.005,.115,.215),mask(.065,.16,.185),
    mask(.135,.165,.215),mask(.215,.12,.1,.12),mask(.25,.05,.02,.06)],{bottom:true})
  s.face(skull,[[0,-.075,.247],[.034,-.15,.252],[0,-.13,.258],[-.034,-.15,.252]],coal)
  for(const side of sides){
    const half=offset(skull,0,0,0,side)
    s.face(half,[[.028,-.002,.226],[.118,.022,.168],[.12,.07,.172],[.036,.044,.222]],glow,.9)
    s.tube(half,bone,[[.045,-.18,.21],[.062,-.29,.25]],[.026,0],4,{bottom:false})
    s.tube(half,(b,i)=>b===0?iron:b===4?coal:[bone,b%2?-.55:.25],
      [[.1,.13,.0],[.19,.165,-.02],[.36,.19,-.05],[.53,.25,.02],[.6,.36,.15],[.53,.5,.27]],[.1,.102,.088,.073,.05,0],6,{bottom:false})
  }

  // A mantle of lapped plates, broken off on the sword side.
  for(const side of sides){
    const mantle=joint(offset(chest,side*.6,1.6,-.01,side),[0,0,0],0,0,-.52)
    const tier=(y,w,d,x,h,trim)=>s.loft(mantle,b=>b===0?trim:basalt,
      [[y,w,d,x],[y+.045,w*1.02,d*1.02,x],[y+h,w*.66,d*.68,x*.4]],{n:7,turn:.25,rough:.05,seed:y*30+side,bottom:false,bias:.35})
    tier(-.19,.29,.31,.07,.17,iron);tier(-.06,.3,.33,.02,.18,rust)
    if(side>0)tier(.08,.27,.31,-.05,.13,iron)
    const crag=side>0?[[.08,.17,.24,.11],[.03,-.05,.33,.14],[-.02,-.25,.22,.1]]:[[-.02,-.02,.14,.21]]
    for(const [x,z,h,r] of crag)s.loft(joint(mantle,[x,.1,z],z*-.7,0,-.12),basalt,
      [[.06,r,r*.8,x,z],[.12+h*.55,r*.8,r*.66,x+.02,z],[.12+h,r*.36,r*.28,x+.05,z]],{n:5,rough:.12,seed:h*40,bottom:false,bias:.35})
  }
  // The back is ridged like a mountain spur.
  for(const [y,z,h,r] of [[1.66,-.3,.3,.13],[1.46,-.36,.28,.14],[1.24,-.27,.2,.11]])
    s.loft(joint(chest,[0,y,z],-1.05),basalt,[[y-.06,r,r*.75,0,z],[y+h*.5,r*.68,r*.5,0,z],[y+h,0,0,0,z+.03]],{n:5,turn:.75,bottom:false,bias:.5})

  // Arms end in furnace-black gauntlets, heavy enough to drag the shoulders.
  sides.forEach((side,i)=>{
    const shoulder=shoulders[i],wrist=wrists[i]
    const elbow=bend(shoulder,wrist,.44,.46,strike?[side,-.15,-.1]:[side*.8,0,-.7])
    const upper=limb(shoulder,elbow,side),lower=limb(elbow,wrist,side)
    s.loft(upper,sinew,[[-.1,.17,.18],[.25,.2,.205],[.6,.165,.18],[1.05,.125,.13]],{n:6,bottom:false,top:false})
    s.loft(lower,b=>b===0||b===3?iron:basalt,[[-.02,.14,.15],[.08,.235,.235,.02],[.2,.25,.245,.02],[.82,.18,.175],[.95,.186,.18]],{n:7,bias:.1})
    const cuff=joint(within(lower,space([.225,.5,0],[0,0,-1],[0,-1/.46,0],[1,0,0])),[0,0,0],.12)
    s.plate(cuff,rust,[[-.13,-.15],[.0,-.24],[.13,-.15],[.15,.13],[0,.21],[-.15,.13]],{edge:iron,t:.04,rim:.05,curve:1.4})
    const palm=fist(elbow,wrist,side,1.2,strike?.1:.4)
    hand(s,palm,basalt,[iron,.4],{shut:1})
  })

  // Pillar legs with bell greaves over splayed talons.
  for(const leg of legs){
    s.loft(leg.thigh,sinew,[[-.12,.17,.18],[.2,.205,.215],[.6,.175,.19],[1,.14,.15]],{n:6,bottom:false,top:false})
    s.loft(leg.shin,b=>b===2?iron:basalt,[[-.02,.15,.165],[.35,.165,.175],[.65,.205,.21,0,.01],[.75,.204,.196,0,.025]],{n:7,bias:.15})
    s.plate(joint(offset(leg.shin,0,.02,.175),[0,0,0],0,0,Math.PI),basalt,
      [[-.12,-.2],[.0,-.42],[.12,-.2],[.13,.22],[0,.46],[-.13,.22]],{edge:iron,t:.05,rim:.05,curve:1.7})
    s.loft(leg.foot,basalt,[[0,.18,.21,0,.02],[.09,.185,.215,0,.02],[.2,.13,.14,0,-.02]],{n:6,top:false,bottom:false})
    for(const x of [-.13,.015,.15])s.tube(leg.foot,b=>b?[iron,.6]:basalt,
      [[x*.8,.08,.14],[x,.075,.27-abs(x)*.35],[x*1.1,.015,.38-abs(x)*.35]],[.08,.064,0],4,{bottom:false})
    // Two hip plates ride on each thigh.
    const hip=joint(offset(pelvis,leg.side*.31,.93,.02,leg.side),[0,0,0],-.2,1.0)
    for(const [y,k] of [[-.17,.9],[-.01,1]])s.plate(hip,basalt,[[-.17*k,y-.12],[0,y-.19],[.17*k,y-.12],[.19*k,y+.06],[-.19*k,y+.06]],
      {edge:y<-.1?rust:iron,z:y<-.1?0:.04,rim:.03,t:.03,curve:.8,bevel:.18})
  }
  const girth=(y,k)=>{const [h,p]=section(y,.34,.27,.26,0,.02);return [h,p.map(([x,z])=>[x*k,z*k])]}
  s.hull(pelvis,iron,[girth(.92,1.06),girth(1.01,1.02)],{bottom:false,bias:.2})
  s.plate(offset(pelvis,0,.95,.3),bone,[[0,-.12],[.09,0],[.07,.08],[-.07,.08],[-.09,0]],{t:.04})
  // A deep crouch gathers the tabard instead of driving it underground.
  const drift=[.055*sin(t-1),.045*cos(2*t-1)],fold=.75*min(0,m.y+.06)
  s.cloth(pelvis,b=>b===2?hide:rust,flapRows(.92,.29,.16,.6+fold,[.09,-.04,.03],drift))
  s.cloth(pelvis,b=>b===2?hide:rust,flapRows(.92,-.27,.24,.66+fold,[-.02,.08,-.06],[drift[0],-.1-drift[1]]))
  return scale
}

// Golem: mossy field boulders lashed to a carrier's frame.
function porter(s,t,action){
  const scale=.52
  const form={hip:[.23,.62,0],waist:[0,.7,0],blend:.2,neck:[0,1.36,.1],stance:.27,splay:.14,
    knock:.12,ankle:.16,toe:.28,heel:.17,thigh:.31,shin:.3,sway:.085,bob:.026,swivel:.12,sag:.075}
  const still=action==='idle'
  const m=still?rest(t,.05,.028):walk(form,t,GIANT_STRIDE.golem/scale,.62,.09)
  const {chest,head,torso,legs}=rig(form,t,m)
  // The load settles just after the body does.
  const load=joint(chest,[0,.8,-.4],still?.008*sin(t-1):.03*cos(2*(t-1.35)),0,still?0:.035*cos(t-2.6))

  const waist=(y,w,f,b,z=0)=>[y,[[0,z+f*.96],[w*.52,z+f*.94],[w*.93,z+f*.42],[w*.95,z-b*.4],[w*.5,z-b],[0,z-b]]]
  s.hull(torso,(b,i,side)=>b>3||b===3&&(i>1||side>0&&i)||b===2&&(i===3||side<0&&i===4)?[moss,b<4?-.1:0]:b<2?[slate,.35]:stone,[
    waist(.44,.27,.23,.22),waist(.6,.44,.35,.32),waist(.86,.54,.44,.38,.02),waist(1.14,.6,.43,.4,.02),
    waist(1.33,.48,.33,.34),waist(1.42,.26,.19,.2)],{rough:.055,seed:4})
  // One broad keystone sits across the chest.
  s.plate(joint(offset(chest,0,1.05,.455),[0,0,0],-.05),stone,[[-.23,-.1],[-.1,-.19],[.12,-.18],[.25,-.06],[.2,.12],[-.19,.13]],{t:.045,rim:.05,bevel:.17,bias:.25})

  // A patient face under a heavy brow and a mop of moss.
  const skull=offset(head,0,1.46,.3)
  const block=(y,w,f,b)=>[y,[[0,f],[w*.66,f*.95],[w,f*.2],[w*.8,-b],[0,-b]]]
  s.hull(skull,(b,i)=>b===2&&i<2?[slate,-1.4]:stone,[
    block(-.2,.17,.17,.12),block(-.12,.25,.25,.17),block(-.01,.255,.235,.19),block(.09,.24,.195,.19),block(.2,.2,.19,.16)],{rough:.035,seed:9})
  s.loft(joint(skull,[0,.1,.2],.12),stone,[[.08,.215,.07,0,.185],[.15,.21,.07,0,.17]],{n:6,turn:0,rough:.07,seed:3,bias:.1})
  s.loft(skull,stone,[[-.05,.052,.05,0,.255],[.07,.032,.03,0,.23]],{n:4,bottom:false,bias:.4})
  for(const side of sides){
    const eye=offset(skull,side*.115,.035,.232,side)
    s.face(eye,[[-.052,-.014,.014],[-.016,-.05,.018],[.034,-.044,.004],[.06,-.004,-.012],[.036,.038,-.004],[-.03,.038,.01]],amber,1)
  }
  // Moss hangs in uneven tongues, longest down the nape.
  const fringe=[.1,.0,.13,.03,.16,.19,.12,.2,.04]
  s.skin(skull,(b,i)=>[moss,b?.3:i%2?.1:.35],[fringe.map((y,i)=>{
    const a=tau*(i+2.7)/9
    return [.262*cos(a),y-.04*(1-sin(a)),.235*sin(a)-.02]
  }),...[[.235,.225,.2],[.3,.11,.1]].map(([y,w,d])=>fringe.map((_,i)=>{
    const a=tau*(i+2.7)/9,k=1+.09*chip(i,y*50)
    return [w*k*cos(a),y+.02*chip(i+3,y*20),d*k*sin(a)-.03]
  }))],{bottom:false})

  // Two river stones to a leg and a flat slab to stand on.
  for(const leg of legs){
    s.loft(leg.thigh,slate,[[-.1,.15,.16],[.35,.2,.21],[.95,.15,.16]],{n:6,rough:.05,seed:3+leg.side,bottom:false,top:false})
    s.loft(leg.shin,stone,[[-.02,.14,.15],[.3,.195,.2],[.75,.18,.185],[1.02,.13,.14]],{n:6,rough:.06,seed:7+leg.side,top:false})
    s.loft(leg.foot,stone,[[0,.19,.24,.01,.04],[.1,.185,.235,.01,.04],[.19,.12,.14,0,-.01]],{n:7,rough:.05,seed:2,bottom:false,bias:.1})
  }

  sides.forEach(side=>{
    const shoulder=chest([side*.62,1.17,.02])
    const swing=still?.14*sin(t-.8):-side*cos(t-.35)
    let wrist=add(chest([side*.84,.52+.04*swing*swing,.12]),[0,0,.24*swing]),palm
    if(side<0){
      // One hand always keeps the shoulder strap from slipping.
      const strap=chest([-.36,1.04,.55])
      const held=seat(strap,unit(sub(chest([-.36,1.3,.45]),chest([-.36,.9,.52]))),sub(strap,chest([-.8,.72,.35])),side,1.02)
      wrist=held.wrist;palm=held.map
    }
    const pole=side<0?[-.9,-.7,-.3]:[.5,0,-.9]
    const elbow=bend(shoulder,wrist,.36,.37,pole)
    if(!palm)palm=fist(elbow,wrist,side,1.25,.7)
    const boulder=joint(offset(chest,side*.64,1.2,.01,side),[0,0,0],0,0,-.3)
    s.loft(boulder,(b,i)=>b>1||b===1&&(i*3+(side>0?1:0))%5<2?[moss,.15]:stone,[[-.24,.16,.17],[-.08,.255,.27],[.1,.25,.265],[.23,.13,.15]],{n:7,rough:.07,seed:12+side,bottom:false})
    s.loft(limb(shoulder,elbow,side),slate,[[.2,.14,.15],[.55,.165,.175],[1.02,.13,.14]],{n:6,rough:.05,seed:5+side,bottom:false,top:false})
    s.loft(limb(elbow,wrist,side),stone,[[-.1,.14,.145],[.2,.215,.21],[.68,.205,.2],[1,.135,.13]],{n:7,rough:.06,seed:8+side,top:false})
    hand(s,palm,stone,[stone,.3],{fingers:2,shut:side>0?.9:0})
  })

  // Ash pack frame, leather harness, sawn trunks and a meal sack.
  for(const side of sides){
    const half=offset(load,0,0,0,side)
    s.tube(half,oak,[[.3,.56,-.41],[.33,1.7,-.4]],[.047,.042],4,{bias:.3})
    s.tube(chest,[hide,.7],[[side*.33,1.36,-.38],[side*.34,1.475,-.08],[side*.355,1.33,.32],[side*.36,1.04,.485],[side*.42,.74,.4]],[.066,.07,.07,.066,.06],4,{flat:.4,hint:[side,0,0],bottom:false,top:false})
  }
  s.tube(load,oak,[[-.42,.64,-.46],[.42,.64,-.46]],[.048,.048],4,{bias:.3})
  s.loft(load,flax,[[.67,.27,.16,0,-.58],[.83,.31,.2,0,-.61],[1.02,.25,.17,0,-.58],[1.09,.1,.08,0,-.55]],{n:7,rough:.05,seed:5})
  for(const [y,z,r,x] of [[1.26,-.56,.135,.02],[1.26,-.82,.125,-.05],[1.48,-.68,.13,.04]])
    s.tube(load,b=>b===-1||b===1?cut:oak,[[x-.6,y,z],[x+.6,y,z]],[r,r*.96],7,{bias:.3,hint:[0,1,0]})
  for(const side of sides)s.tube(load,hide,[[side*.33,1.12,-.42],[side*.33,1.35,-.97],[side*.33,1.61,-.76],[side*.33,1.59,-.42]],[.032,.032,.032,.032],3,{bias:.5,hint:[1,0,0],bottom:false,top:false})
  return scale
}

// Pose t runs 0..2pi through 'walk', 'idle' or 'attack' (impact at pi; the
// golem has no attack). Walks advance GIANT_STRIDE[id] per cycle.
export function giant(model,id,t,action='walk'){
  const s=sculptor(model)
  return (id==='u10'?titan:id==='golem'?porter:brute)(s,t,action)
}
