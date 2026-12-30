// Corrupted wildlife: u4 beast, u8 flyer and u9 burrower.
// Everything faces +Z. A pose is a function of t (0..2pi) and the action, so
// eight evenly spaced phases loop. Attacks land at t = pi.
const tau=2*Math.PI, sides=[-1,1]
const {sin,cos,min,max,abs,hypot,sqrt}=Math

// World distance covered by one full cycle. Planted feet move back at exactly
// this rate, so drive the phase from distance: phase = walked/stride*8.
export const FAUNA_STRIDE={u4:.84,u8:1.08,u9:.56}

const coal='#2b2731', char='#3f3843', plum='#5a4454', mauve='#7d5a63', dusk='#957068'
const raw='#8d4438', rust='#a9563f', flesh='#b9705a'
const bone='#dcc6a0', worn='#a98c73', rim='#76605c', maw='#5a2029', ember='#ff8443'
const soil='#6f4d38', loam='#573c32', clay='#8a6244'

const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const sub=(a,b)=>add(a,b,-1)
const mix=(a,b,k)=>add(a,sub(b,a),k)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const l=hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l]}
const fract=q=>q-Math.floor(q)

// Eased interpolation between [phase, value] stops which wrap around.
function key(p,stops) {
  p=fract(p)
  let a=stops.at(-1),b=stops[0],from=a[0]-1,to=b[0]
  for(let i=0;i<stops.length;i++)if(stops[i][0]<=p){
    a=stops[i];b=stops[i+1]||stops[0]
    from=a[0];to=stops[i+1]?b[0]:b[0]+1
  }
  const k=(p-from)/(to-from||1)
  return a[1]+(b[1]-a[1])*k*k*(3-2*k)
}

// Positive pitch lowers the nose, positive yaw turns towards +X.
function frame([x,y,z],pitch=0,yaw=0,roll=0,size=1) {
  const cp=cos(pitch),sp=sin(pitch),cw=cos(yaw),sw=sin(yaw),cr=cos(roll),sr=sin(roll)
  return (a,b,c)=>{
    a*=size;b*=size;c*=size
    const u=a*cr-b*sr,v=a*sr+b*cr
    const w=v*cp-c*sp,d=c*cp+v*sp
    return [x+u*cw+d*sw,y+w,z+d*cw-u*sw]
  }
}
const within=(outer,inner)=>(x,y,z)=>outer(...inner(x,y,z))

// Rings are [x, y, z, half-width, rise, drop]. They stay square to the spine
// that runs through them, so a bending body keeps its volume.
function hoops(rings) {
  return rings.map((r,i)=>{
    const axis=unit(sub(rings[min(i+1,rings.length-1)],rings[max(i-1,0)]))
    const across=unit([1-axis[0]*axis[0],-axis[0]*axis[1],-axis[0]*axis[2]])
    return {r,across,up:cross(axis,across)}
  })
}
function around({r,across,up},a,grow=1) {
  const c=r[3]*cos(a)*grow,s=(sin(a)<0?r[5]??r[4]:r[4])*sin(a)*grow
  return [0,1,2].map(i=>r[i]+across[i]*c+up[i]*s)
}

function kit(model) {
  const {tri}=model
  // Wind a triangle so that it faces away from a point inside the form.
  function face(a,b,c,inside,color) {
    if(dot(cross(sub(b,a),sub(c,a)),sub(a,inside))<0)tri(a,c,b,color)
    else tri(a,b,c,color)
  }
  const both=(a,b,c,top,under=top)=>{tri(a,b,c,top);tri(a,c,b,under)}
  // Skin the rings. paint(segment, height) picks a colour for each quad,
  // where height runs from -1 on the belly to 1 on the back.
  function loft(rings,n,paint,open=false) {
    const loops=hoops(rings).map(h=>h.r[3]?Array.from({length:n},(_,j)=>around(h,tau*j/n)):[h.r.slice(0,3)])
    const pick=typeof paint==='string'?()=>paint:paint
    for(let i=1;i<loops.length;i++)for(let j=0;j<n;j++){
      const k=(j+1)%n,a=loops[i-1],b=loops[i]
      const color=pick(i-1,sin(tau*(j+.5)/n))
      if(a.length>1)tri(a[j],a[k],b[k]||b[0],color)
      if(b.length>1)tri(a[j]||a[0],b[k],b[j],color)
    }
    if(open)return
    const [a,b]=[loops[0],loops.at(-1)]
    for(let j=2;j<n;j++){
      if(a.length>1)tri(a[0],a[j],a[j-1],pick(0,0))
      if(b.length>1)tri(b[0],b[j-1],b[j],pick(loops.length-2,0))
    }
  }
  // A lock of fur or a scale: two lit planes meeting on a ridge.
  function tuft(root,tip,across,lift,color,under=coal) {
    const l=add(root,across,-1),r=add(root,across),ridge=add(root,lift)
    const inside=mix(root,tip,.3)
    face(l,ridge,tip,inside,color)
    face(ridge,r,tip,inside,color)
    face(l,r,tip,add(inside,lift,.4),under)
  }
  // Tooth, claw or horn tip with an open base.
  function spike(root,tip,radius,color) {
    const axis=unit(sub(tip,root))
    const u=unit(cross(axis,abs(axis[1])>.8?[0,0,1]:[0,1,0])),v=cross(axis,u)
    const ring=[0,1,2].map(i=>add(add(root,u,radius*cos(i*tau/3)),v,radius*sin(i*tau/3)))
    for(let i=0;i<3;i++)face(ring[i],ring[(i+1)%3],tip,root,color)
  }
  return {tri,face,both,loft,tuft,spike}
}

// Middle joint of a two-part limb. bend selects the side it folds towards.
function joint(a,b,la,lb,bend) {
  const line=sub(b,a),span=min(hypot(...line),(la+lb)*.999)
  const along=unit(line),k=(la*la-lb*lb+span*span)/(2*span)
  const side=unit(sub(bend,along.map(q=>q*dot(bend,along))))
  return add(add(a,along,k*hypot(...line)/span),side,sqrt(max(0,la*la-k*k)))
}

// Position of a paw relative to its hip. During stance it is locked to the
// ground; the swing leaves and rejoins the ground at that same speed.
function stride(p,duty,reach) {
  p=fract(p)
  if(p<duty)return {z:reach*(1-2*p/duty),lift:0}
  const q=(p-duty)/(1-duty),v=-2*reach/duty*(1-duty)
  const z=reach*(2*(3*q*q-2*q*q*q)-1)+v*(q*(1-q)*(1-q)-q*q*(1-q))
  return {z,lift:sin(Math.PI*q)**1.2}
}

// ---------------------------------------------------------------- u4 beast
// A dire canid in a rotary lope: the hind pair drives, the body stretches
// into flight, the forelegs catch it and the back coils to bring the hind
// feet through.
const beastScale=.5
function beast(model,t,action) {
  const {tri,loft,tuft,spike,face}=kit(model)
  const p=t/tau,walk=action==='walk',strike=action==='attack'
  const breath=sin(t)
  let hips,chest,arch,skull,nod,jaw,turn=0,tail
  if(walk){
    const reach=cos(tau*(p-.34))
    hips=[0,.665+.045*cos(tau*(p-.6)),-.37-.04*reach]
    chest=[0,.67+.042*cos(tau*(p-.13)),.28+.035*reach]
    arch=.03-.062*reach
    skull=[0,.765+.024*cos(tau*(p-.2)),.69+.035*reach]
    nod=.13-.06*cos(tau*(p-.2));jaw=.27+.08*reach
    tail=k=>-.02+.26*cos(tau*(p-.62)-k*.62)
  }else if(strike){
    const crouch=key(p,[[0,0],[.24,1],[.42,0],[.99,0]])
    const lunge=key(p,[[0,0],[.25,-.05],[.5,1],[.66,.5],[.9,0]])
    hips=[0,.655-.075*crouch-.055*lunge,-.38-.045*crouch+.055*lunge]
    chest=[0,.63-.135*crouch+.25*lunge,.27-.075*crouch+.12*lunge]
    arch=.02+.05*crouch-.03*lunge
    skull=[0,.67-.115*crouch+.34*lunge,.67-.105*crouch+.19*lunge]
    nod=.1-.12*crouch+.16*lunge
    jaw=key(p,[[0,.16],[.25,.34],[.4,.95],[.5,.8],[.64,.06],[.95,.16]])
    turn=.16*key(p,[[0,0],[.5,0],[.66,1],[.82,-.7],[1,0]])
    tail=k=>-.62+.45*crouch+.95*lunge-k*.06
  }else{
    // Planted, head slung below the shoulders. Only the ribs, jaw and tail stir.
    hips=[0,.655,-.38]
    chest=[0,.63+.006*breath,.27]
    arch=.03
    skull=[0,.64+.012*sin(t-.5),.68]
    nod=.16;jaw=.17+.04*breath;turn=.05*sin(t-.9)
    tail=k=>-.78+.1*k+.05*sin(t-k*.7)
  }
  const spine=(k,rise,w,u,d)=>{const q=mix(hips,chest,k);return [q[0],q[1]+rise,q[2],w,u,d]}
  const neck=(k,rise,w,u,d)=>{const q=mix(chest,skull,k);return [q[0],q[1]+rise,q[2],w,u,d]}
  const trunk=[
    spine(-.17,-.015,.09,.07,.085),spine(0,0,.178,.13,.145),
    spine(.34,arch,.138,.112,.105),spine(.68,arch*.6,.207,.145,.182),
    spine(1,.012,.252,.195,.225),neck(.42,.05,.212,.172,.195),neck(.84,.015,.145,.13,.135)]
  loft(trunk,8,(i,v)=>v>.6?(i<2?char:coal):v>0?(i===2?mauve:plum):v>-.6?(i>2?mauve:plum):raw)

  // Hackles follow the skin of the trunk and stream backwards.
  const hoop=hoops(trunk)
  function lock(s,a,length,flare,width,color) {
    const i=min(trunk.length-2,Math.floor(s)),f=s-i
    const at=(q,g)=>mix(around(hoop[i],q,g),around(hoop[i+1],q,g),f)
    const root=at(a,.93),out=unit(sub(at(a,1.2),root))
    const back=unit(sub(hoop[i].r,hoop[i+1].r))
    const across=unit(cross(out,back)).map(q=>q*width)
    tuft(root,add(add(root,back,length),out,flare),across,out.map(q=>q*width*.72),color)
  }
  const top=Math.PI/2
  const rouse=strike?.05*key(p,[[0,.3],[.4,1],[.7,.7],[1,.3]]):0
  for(const [s,l,f,color] of [[5.35,.23,.12,char],[4.75,.28,.16,plum],[4.05,.28,.155,char],[3.35,.24,.11,plum],[2.55,.19,.07,char]])
    lock(s,top,l,f+rouse,.062,color)
  for(const side of sides){
    const lean=a=>top-side*a
    for(const [s,a,l,f,w,color] of [[5.5,.75,.26,.1,.08,plum],[4.7,.72,.31,.1,.1,mauve],[3.8,.72,.28,.07,.095,plum],
      [5.45,1.6,.27,.1,.085,dusk],[4.6,1.45,.3,.06,.1,mauve],[5.2,2.4,.24,.055,.085,raw],[1.3,.85,.21,.05,.085,char]])
      lock(s,lean(a),l,f+rouse*.6,w,color)
  }

  // The tail trails the hips, each joint a little later than the last.
  const brush=[[...trunk[0].slice(0,3),.045,.045]]
  const girth=[.082,.106,.088,0]
  for(let k=0;k<4;k++){
    const from=brush[0],a=tail(k)
    const wag=walk?.05*sin(t-k*.7):.045*sin(t-k*.6)*(strike?.4:1)
    brush.unshift([from[0]+wag*(k+1)*.4,from[1]+.155*sin(a),from[2]-.155*cos(a),girth[k],girth[k]])
  }
  loft(brush,5,(i,v)=>i===0?raw:v>.2?char:plum)

  // Skull. Broad cheeks and a stop before the long muzzle keep it canine.
  model.transform(frame(skull,nod,turn,0,1.17))
  loft([[0,.005,-.1,.105,.095,.1],[0,.01,.02,.142,.112,.112],[0,.018,.1,.108,.09,.068],
    [0,-.004,.165,.066,.05,.036],[0,-.018,.305,.048,.034,.026],[0,-.026,.345,.03,.02,.018]],6,
    (i,v)=>i===4?coal:v<-.6?maw:i>1?(v>.6?mauve:worn):v>.6?char:i===1?mauve:plum)
  const hinge=[0,-.058,.045],drop=(y,z)=>[0,hinge[1]+y*cos(jaw)-z*sin(jaw),hinge[2]+z*cos(jaw)+y*sin(jaw)]
  loft([[...drop(0,0),.078,.028,.05],[...drop(0,.13),.055,.018,.04],[...drop(.005,.25),.03,.014,.026]],4,
    (i,v)=>v>0?maw:worn)
  for(const side of sides){
    // Tall pricked ears, pinned slightly in the attack.
    const pin=strike?.05:0,x=side*.088
    const tip=[side*(.145+pin*.4),.3-pin,-.075-pin],front=[x-side*.028,.075,.055]
    const outer=[x+side*.05,.055,-.005],rear=[x-side*.012,.08,-.07],core=[x,.09,-.01]
    face(front,outer,tip,core,raw);face(outer,rear,tip,core,char);face(rear,front,tip,core,coal)
    // Deep-set eye beneath a heavy brow.
    const eye=[[side*.044,.05,.166],[side*.102,.078,.108],[side*.1,.043,.121],[side*.056,.026,.17]]
    face(eye[0],eye[1],eye[2],[0,0,0],ember);face(eye[0],eye[2],eye[3],[0,0,0],ember)
    tuft([side*.112,-.012,.05],[side*.19,-.05,-.125],[0,.066,0],[side*.036,0,.01],dusk,plum)
    spike([side*.036,-.036,.282],[side*.038,-.125,.292],.019,bone)
    spike([side*.05,-.03,.2],[side*.052,-.082,.2],.017,bone)
    const lower=drop(.012,.225)
    spike([side*.024,lower[1],lower[2]],[side*.028,...drop(.085,.24).slice(1)],.015,bone)
  }
  model.transform(null)

  // [touchdown, side, front]
  for(const [start,side,front] of [[.88,-1,0],[.98,1,0],[.4,1,1],[.52,-1,1]]){
    const duty=.31,span=FAUNA_STRIDE.u4*duty/(2*beastScale)
    const hip=front?[side*.15,chest[1]-.07,chest[2]+.035]:[side*.125,hips[1]-.045,hips[2]-.01]
    let x=side*(front?.15:.155),z,lift=0,meta
    if(walk){
      const q=fract(p-start),step=stride(q,duty,span)
      z=step.z+(front?.36:-.27);lift=step.lift*(front?.185:.17)
      x-=side*.02*step.lift
      meta=front?key(q,[[0,-.3],[.12,.02],[.24,.3],[.34,.8],[.5,1.45],[.7,1.25],[.88,.1]])
        :key(q,[[0,-.5],[.14,-.32],[.25,.05],[.34,.55],[.48,.85],[.66,.1],[.83,-.75]])
    }else if(strike&&front){
      // Both forepaws leave the ground to rake across the target.
      const late=side*.035
      const rear=key(p+late,[[0,0],[.28,0],[.5,1],[.64,.45],[.8,0]])
      z=.37+.36*rear+side*.05;lift=(.44+side*.06)*rear
      meta=-.1-.75*rear;x+=side*.035*rear
    }else{
      z=front?.35+side*.055:-.41-side*.06;meta=front?-.02:-.3
      if(strike)meta+=.32*key(p,[[0,0],[.3,0],[.5,1],[.7,0]])
    }
    const curl=front&&strike?-1.1*lift:max(0,meta-.28)*.85
    const sole=.105*sin(max(0,curl))
    const paw=[x,lift+sole,z+.105*(1-cos(curl))]
    const bone1=front?.135:.215
    const ankle=add(paw,[0,.035+bone1*cos(meta),bone1*sin(meta)-.012])
    const knee=joint(hip,ankle,front?.24:.25,front?.285:.265,front?[side*.12,0,-1]:[side*.2,0,1])
    loft(front?[[...hip,.1,.115,.125],[...mix(hip,knee,.55),.093,.1,.104],[...knee,.068,.073,.078],
        [...mix(knee,ankle,.55),.056,.06,.06],[...ankle,.048,.05,.052],[...add(paw,[0,.045,0]),.054,.055,.045]]
      :[[...add(hip,[0,.03,0]),.095,.13,.14],[...mix(hip,knee,.6),.1,.124,.138],[...mix(knee,ankle,.25),.069,.072,.092],
        [...ankle,.046,.046,.058],[...add(paw,[0,.045,-.005]),.052,.054,.044]],5,
      (i,v)=>i<2?(v>.3?mauve:plum):i===2?(v>.3?(front?mauve:raw):plum):i===3&&front?(v>.3?raw:char):char)
    model.transform(frame(paw,curl))
    loft([[0,.044,-.05,.054,.034,.042],[0,.042,.04,.076,.036,.04],[0,.028,.105,.055,.02,.027]],5,coal)
    for(const c of [-.043,0,.043])spike([c,.03,.09],[c*1.25,.004,.16],.018,bone)
    model.transform(null)
  }
  return beastScale
}

// ---------------------------------------------------------------- u8 flyer
// A lean wyvern. Its whole wing is one planform bent through an arc, with the
// fingertips lagging the shoulder and the arm folding on the recovery stroke.
const flyerScale=.63
function flyer(model,t,action) {
  const {both,loft,tuft,spike,face}=kit(model)
  const p=t/tau,strike=action==='attack',hover=!strike&&action!=='walk'
  let height,pitch,root,tip,fold,sweep,billow,neck,nod,jaw,legs,ahead=0
  if(strike){
    // Climb on raised wings, then drop feet first with the wings thrown open.
    const wind=key(p,[[0,0],[.27,1],[.48,0],[1,0]])
    const hit=key(p,[[0,0],[.28,0],[.5,1],[.66,.7],[.92,0]])
    height=.64+.17*wind-.05*hit;ahead=-.07*wind+.17*hit
    pitch=-.28-.22*wind-.34*hit
    root=key(p,[[0,.25],[.27,1.02],[.5,.42],[.72,-.62],[.88,-.1]])
    tip=key(p,[[0,.3],[.3,1.15],[.5,.86],[.76,-.72],[.92,0]])
    fold=key(p,[[0,.12],[.26,.42],[.5,0],[.72,.05],[.88,.55]])
    sweep=.1-.15*wind+.42*hit;billow=.07*hit+.02
    neck=.3+.5*wind+.22*hit;nod=.34+.1*wind+.55*hit
    jaw=key(p,[[0,.1],[.25,.25],[.42,.8],[.5,.72],[.68,.12]])
    legs=hit
  }else{
    const size=hover?.82:1
    height=.64-.05*cos(t-.35)*size
    pitch=(hover?-.5:-.06)+.045*sin(t-.3)
    root=(hover?.2:.13)+.62*size*cos(t)
    tip=.12+.86*size*cos(t-.72)
    fold=.03+.62*max(0,-sin(t-.3))**1.3
    sweep=.05+(hover?.3:.17)*sin(t-.2)
    billow=.075*sin(t-.25)
    neck=hover?.62:.16;nod=(hover?.46:.16)+.05*cos(t-.6)
    jaw=.12+.05*sin(t-.4);legs=hover?.28:0
  }
  const body=frame([0,height,ahead],pitch)
  const crane=(k,w,u)=>[0,.015+k*.38*sin(neck)+.02*sin(k*Math.PI),.3+k*.38*cos(neck),w,u]
  const trunk=[[0,-.005,-.38,.07,.064,.066],[0,0,-.2,.12,.09,.115],[0,.005,.0,.17,.118,.185],
    [0,.02,.17,.188,.138,.195],[0,.015,.3,.12,.108,.135],crane(.36,.084,.08),crane(.7,.068,.068),crane(1,.06,.06)]
  model.transform(body)
  loft(trunk,8,(i,v)=>v>.6?coal:v>0?(i%2?char:plum):v>-.6?mauve:i>2?flesh:rust)
  for(const [y,z,l,c] of [[.12,.2,.13,plum],[.125,.08,.17,char],[.1,-.06,.16,plum],[.075,-.2,.13,char],[.05,-.32,.11,plum]])
    tuft([0,y-.02,z],[0,y+l*.62,z-l],[.034,0,0],[0,.03,.05],c)
  // A long balancing tail ending in a flat rudder.
  const chain=[[0,-.005,-.34,.058,.055]]
  for(let k=0;k<5;k++){
    const from=chain[0],drag=.17*sin(t-1-k*.62)*(strike?.4:1)-(hover||strike?.05:0)-legs*.12
    chain.unshift([.04*sin(t*1-k*.8)*k*.3,from[1]+.15*sin(drag),from[2]-.15*cos(drag),[.048,.038,.029,.021,.013][k],[.048,.038,.029,.021,.013][k]])
  }
  loft(chain,5,(i,v)=>v>.2?coal:v>-.4?plum:raw)
  const end=chain[0],before=chain[1],vane=add(end,unit(sub(end,before)),.17)
  for(const side of sides){
    const wide=add(mix(before,end,.75),[side*.115,.012,0])
    both(before,wide,vane,raw,maw)
    both(wide,add(wide,[side*.02,.01,-.105]),mix(end,vane,.35),rust,maw)
  }

  // Head: a narrow raptorial wedge, hooked at the end, horns swept into the nape.
  const skull=trunk.at(-1)
  model.transform(within(body,frame(skull.slice(0,3),nod+neck*.2,0,0,1.24)))
  loft([[0,0,-.05,.052,.05,.05],[0,.012,.035,.083,.07,.058],[0,.008,.115,.066,.052,.034],
    [0,-.002,.215,.041,.034,.02],[0,-.02,.295,.023,.02,.018],[0,-.07,.322,0,0]],6,
    (i,v)=>i>2?(i===4?bone:worn):v<-.6?maw:v>.6?char:i>1?mauve:plum)
  const under=(y,z)=>[0,-.04+y*cos(jaw)-z*sin(jaw),.025+z*cos(jaw)+y*sin(jaw)]
  loft([[...under(0,0),.052,.018,.032],[...under(0,.11),.036,.012,.026],[...under(.01,.225),.012,.01,.012]],4,(i,v)=>v>0?maw:worn)
  for(const side of sides){
    const bend=[side*.095,.092,-.085]
    loft([[side*.112,.085,-.205,0,0],[...bend,.023,.023],[side*.052,.045,.0,.034,.036]],4,i=>i?char:worn,true)
    tuft([side*.068,-.012,.01],[side*.165,-.03,-.13],[0,.045,0],[side*.025,0,0],raw,maw)
    const eye=[[side*.04,.036,.14],[side*.07,.053,.075],[side*.074,.022,.088]]
    face(...eye,[0,0,0],ember)
    spike([side*.03,-.018,.225],[side*.031,-.072,.228],.013,bone)
  }
  model.transform(body)

  for(const side of sides){
    // Planform in the plane of the wing: outward distance, then chord.
    const go=([s,c],l,a)=>[s+l*cos(a),c-l*sin(a)]
    const shoulder=[0,0]
    const elbow=go(shoulder,.27,.42+.5*fold-sweep)
    const wrist=go(elbow,.36,-.5-.55*fold-sweep)
    const fingers=[[.66,.08,.95],[.68,.47,.92],[.63,.88,.7],[.56,1.28,.45]].map(([l,a,f])=>{
      const angle=a+f*fold-sweep
      return [go(wrist,l*.5,angle-.07),go(wrist,l,angle+.03)]
    })
    const curve=(tip-root)/1.2
    const place=([s,c],swell=0)=>{
      const a=root+curve*s,flat=abs(curve)<1e-4
      const x=flat?s*cos(root):(sin(a)-sin(root))/curve
      const y=flat?s*sin(root):(cos(root)-cos(a))/curve
      return [side*(.115+x-swell*sin(a)),.075+y+swell*cos(a)+c*billow*1.6,.185+c]
    }
    const web=(a,b,c,upper,lower)=>side>0?both(a,c,b,upper,lower):both(a,b,c,upper,lower)
    const S=place(shoulder),E=place(elbow),W=place(wrist)
    const mids=fingers.map(f=>place(f[0],billow*.25)),tips=fingers.map(f=>place(f[1]))
    const hip=[side*.075,.0,-.34]
    // Skin fills with air between the fingers and scallops at the edge.
    const cup=(a,b,k)=>place([a[0]*(1-k)*.5+b[0]*(1-k)*.5+wrist[0]*k,a[1]*(1-k)*.5+b[1]*(1-k)*.5+wrist[1]*k],billow)
    for(let i=0;i<3;i++){
      const edge=cup(fingers[i][1],fingers[i+1][1],.23)
      const near=['#7a3b40','#6d343e','#61303b'][i],far=['#b55a44','#a84f40','#99473d'][i]
      web(W,mids[i],mids[i+1],near,'#6d3037')
      web(mids[i],tips[i],edge,far,'#8f4038')
      web(mids[i],edge,mids[i+1],['#994a42','#8b413f','#7e3b3d'][i],'#7d3838')
      web(mids[i+1],edge,tips[i+1],far,'#8f4038')
    }
    const last=tips[3],slack=add(mix(last,hip,.46),mix(W,[0,0,0],1),0)
    const inner=mix(slack,E,.3)
    web(E,W,mids[3],'#5b2e3b','#64303a')
    web(E,mids[3],inner,'#6a333d','#703539')
    web(mids[3],last,inner,'#82403d','#823b38')
    web(E,inner,hip,'#5b2e3b','#64303a')
    web(S,E,hip,'#4d2b39','#5b2e3b')
    web(S,W,E,plum,'#5b2e3b')
    loft([[...S,.052,.055],[...mix(S,E,.55),.056,.05],[...E,.036,.036]],5,(i,v)=>char)
    loft([[...E,.036,.036],[...mix(E,W,.4),.038,.036],[...W,.028,.028]],5,(i,v)=>coal)
    fingers.forEach((_,i)=>loft([[...W,.024-.002*i,.022],[...mids[i],.015,.015],[...tips[i],0,0]],3,i?char:coal,true))
    spike(W,add(W,[side*.045,.055,.11]),.024,bone)

    // Talons trail behind in level flight and swing under the body to seize.
    const thigh=[side*.085,-.055,-.17]
    const knee=mix([side*.13,-.14,-.27],[side*.15,-.13,.02],legs)
    const heel=mix([side*.11,-.13,-.46],[side*.15,-.33,.09],legs)
    const toe=unit(mix([0,-.35,-1],[0,-.42,1],legs))
    loft([[...thigh,.058,.07],[...mix(thigh,knee,.6),.052,.06],[...knee,.032,.034]],5,plum)
    loft([[...knee,.03,.032],[...heel,.022,.022]],4,raw)
    for(const c of [-1,0,1]){
      const base=add(heel,toe,.075),spread=[c*.042,-.004*abs(c),0]
      loft([[...heel,.017,.017],[...add(base,spread),.017,.017]],3,raw,true)
      spike(add(base,spread),add(add(base,spread),[c*.014,-.062,legs*.03+.012]),.018,bone)
    }
    spike(heel,add(heel,[0,-.05,-.055*(legs*2-1)]),.018,bone)
  }
  model.transform(null)
  return flyerScale
}

// ------------------------------------------------------------- u9 burrower
// A mole-like digger hauling a banded shell out of its own furrow. Clods are
// fixed to the ground: they slide aft by one stride per cycle and sink.
const burrowerScale=.68
function burrower(model,t,action) {
  const {tri,face,loft,spike}=kit(model)
  const p=t/tau,walk=action==='walk',strike=action==='attack'
  const span=FAUNA_STRIDE.u9/burrowerScale
  const travel=walk?p:0
  const rear=strike?key(p,[[0,0],[.34,1],[.5,.12],[.62,-.05],[.9,0]]):0
  const slam=strike?key(p,[[0,0],[.36,0],[.5,1],[.68,.6],[.92,0]]):0
  const surge=walk?.022*sin(2*t-.6):0
  const pitch=-.05-.52*rear+.1*slam+(walk?.03*cos(2*t):.012*sin(t))
  const yaw=walk?.075*sin(t):0,roll=walk?-.07*cos(t):0
  const lead=frame([0,-.01,-.46+surge+.16*slam],pitch,yaw,roll)
  const world=(x,y,z)=>lead(x,y,z+.46)
  model.transform(world)
  const trunk=[[0,-.04,-.66,.15,.12,.1],[0,.075,-.48,.245,.19,.18],[0,.165,-.24,.315,.235,.24],
    [0,.215,.0,.345,.26,.25],[0,.225,.2,.31,.235,.235],[0,.215,.36,.2,.165,.17]]
  loft(trunk.map(([x,y,z,w,u,d])=>[x,y,z,w*.93,u*.95,d]),8,(i,v)=>v>-.1?(i===4?mauve:raw):i>3?flesh:raw)

  // Overlapping scutes. Each has a worn rim and lifts clear of the next.
  const hoop=hoops(trunk)
  const arc=(s,grow,k)=>{
    const i=min(trunk.length-2,Math.floor(s)),a=.08+(Math.PI-.16)*k/6
    return mix(around(hoop[i],a,grow),around(hoop[i+1],a,grow),s-i)
  }
  const bands=[[1.55,.45],[2.3,1.25],[3.05,2.0],[3.8,2.72],[4.55,3.45]]
  bands.forEach(([front,back],b)=>{
    const flex=.02*sin(2*t-b*.9)*(walk?1:.3)+.05*rear
    for(let k=0;k<6;k++){
      const keel=q=>q===3?.045:q===2||q===4?.012:0
      const row=(s,g)=>[arc(s,g+keel(k),k),arc(s,g+keel(k+1),k+1)]
      const [a,b1]=row(front,1.02),[c,d]=row(back+.17,1.12+flex),[e,f]=row(back,1.15+flex),[g,h]=row(back+.05,1.0)
      const shade=k===2||k===3?char:k===1||k===4?coal:plum
      tri(b1,a,c,shade);tri(b1,c,d,shade)
      const edge=k===2||k===3?'#8f7566':rim
      tri(d,c,e,edge);tri(d,e,f,edge)
      tri(f,e,g,maw);tri(f,g,h,maw)
    }
  })

  // A shovel-browed head with chisel incisors.
  const sniff=walk?.05*sin(t):strike?0:.09*sin(t)
  const gape=strike?key(p,[[0,.12],[.36,.8],[.5,.85],[.66,.1]]):.14+.05*sin(walk?2*t:t)
  const head=within(world,frame([0,.2,.36],.12-.3*rear+.16*slam+(strike||walk?0:.05*sin(t-.7)),sniff))
  model.transform(head)
  loft([[0,.01,-.05,.185,.155,.15],[0,.01,.1,.172,.14,.12],[0,-.012,.23,.115,.085,.075],
    [0,-.03,.33,.07,.05,.045],[0,-.03,.385,.074,.056,.05],[0,-.032,.4,.042,.03,.03]],8,
    (i,v)=>i>2?(i===3?flesh:maw):v>.6?char:v>0?plum:v>-.6?mauve:raw)
  // The bony brow plate that parts the soil.
  const ridge=[[0,.17,-.04],[0,.165,.12],[0,.085,.27]],wing=[[.15,.13,-.06],[.15,.11,.11],[.055,.052,.265]]
  for(const side of sides){
    const w=wing.map(([x,y,z])=>[side*x,y,z])
    for(let i=0;i<2;i++){
      face(ridge[i],ridge[i+1],w[i+1],[0,0,.1],i?bone:worn)
      face(ridge[i],w[i+1],w[i],[0,0,.1],worn)
    }
    const eye=[[side*.108,.05,.212],[side*.152,.066,.142],[side*.14,.026,.166]]
    face(...eye,[0,0,0],ember)
    // Broad upper chisels, one facet lit and one in shade.
    const x=side*.027,q=[[x-.024,-.062,.35],[x+.024,-.062,.35],[x,-.055,.315]],cut=[x,-.185,.372]
    for(let i=0;i<3;i++)face(q[i],q[(i+1)%3],cut,[x,-.09,.34],bone)
  }
  // Rotate the whole jaw to keep the tooth bases aligned through the bite.
  model.transform(within(head,frame([0,-.085,.08],gape)))
  loft([[0,0,0,.1,.02,.05],[0,0,.12,.075,.016,.045],[0,.01,.22,.04,.014,.026]],4,(i,v)=>v>0?maw:raw)
  for(const side of sides)spike([side*.02,.01,.2],[side*.014,.11,.235],.021,bone)
  model.transform(null)

  // Forelimbs scull in turn: reach past the snout, bite in, haul back and out.
  for(const side of sides){
    const start=world(side*.25,.23,.2)
    let hand,dip,splay
    if(walk){
      const q=fract(p+(side<0?.5:0)),duty=.56,step=stride(q,duty,span*duty/2)
      const drawn=.5-step.z/(span*duty)
      hand=[side*(.36+.13*min(1,max(0,drawn))-.02*step.lift),.052+.17*step.lift,.5+step.z]
      dip=key(q,[[0,.42],[.2,.55],[.5,.28],[.62,.0],[.8,-.35],[.92,.1]])
      splay=.18+.5*min(1,max(0,drawn))
    }else if(strike){
      hand=add(add([side*.45,.05,.52],[side*.1,.62,-.13],max(0,rear)),[-side*.09,.01,.3],slam)
      dip=.3-1.15*rear+.34*slam;splay=.4+.25*rear-.25*slam
    }else{
      hand=[side*.45,.052,.5];dip=.32;splay=.42
    }
    const elbow=joint(start,hand,.27,.3,[side*1,.55,-.45])
    loft([[...start,.125,.14],[...mix(start,elbow,.55),.13,.13],[...elbow,.092,.095],[...mix(elbow,hand,.55),.088,.088],[...hand,.068,.062]],6,
      (i,v)=>i<2?(v>0?plum:char):i===2?mauve:raw)
    model.transform(frame(hand,dip,side*splay))
    loft([[0,.0,-.06,.066,.045,.045],[0,.0,.045,.125,.048,.04],[0,-.006,.115,.112,.03,.026]],6,(i,v)=>v>0?flesh:raw)
    for(let c=0;c<4;c++){
      const k=c-1.5,x=k*.066
      loft([[x*1.42,-.062,.33-abs(k)*.022,0,0],[x*1.28,.012,.225-abs(k)*.012,.021,.021],[x,.004,.095,.028,.027]],3,bone,true)
    }
    model.transform(null)
  }

  // The furrow. Heights are sampled in ground space so its lumps stay put
  // while the animal moves over them.
  const grain=(q,seed)=>.5+.5*sin(tau*(q/span)+seed)*cos(tau*2*(q/span)+seed*1.7)
  const heave=[-1.0,-.82,-.62,-.42,-.2,.03,.24]
  const crown=[.015,.07,.12,.15,.12,.085,.0],reach=[.16,.27,.35,.43,.46,.45,.36]
  const rows=heave.map((z,i)=>[-1,-.62,-.25,.25,.62,1].map((k,j)=>{
    const r=grain(z+travel*span,j*2.1),w=reach[i]*(.86+.32*r)
    return [k*w,abs(k)===1?-.012:crown[i]*(abs(k)<.5?1:.78)*(.55+.9*r),z+.1*(r-.5)]
  }))
  for(let i=1;i<rows.length;i++)for(let j=1;j<6;j++){
    const a=rows[i-1][j-1],b=rows[i-1][j],c=rows[i][j-1],d=rows[i][j]
    const color=(i*2+j)%5<2?soil:loam
    tri(a,c,b,color);tri(b,c,d,color)
  }
  const burst=strike?key(p,[[0,0],[.4,0],[.54,1],[.82,0]]):0
  // Three overlapping runs of four clods per flank. Each moves at ground
  // speed for six poses, then resets between two fully buried poses.
  for(const side of sides)for(let run=0;run<3;run++)for(let k=0;k<4;k++){
    const seed=(k+4*run)*1.9+(side>0?2.7:0)
    const q=fract(travel+(k*2+run+(side>0?1:0))/8)
    const age=min(1,max(0,.2+.3*run+span*(q-3.5/8)/1.5))
    const z=.5-1.5*age,s=max(.025,min(1,age*8)*(1-age)**.4*(.125+.05*sin(seed*3)))
    const x=side*(.45-.3*age**1.6+.075*sin(seed*5)),front=max(0,1-age*2.4)
    const lift=(walk?.035*front*sin(Math.PI*min(1,age*4)):0)+burst*front*(.3+.13*sin(seed*7))
    const y=q<.0625||q>.8125?-s-.04:lift
    const ring=[0,1,2,3,4].map(j=>{
      const a=tau*j/5+seed,r=s*(.9+.22*sin(seed*2+j*2.4))
      return [x+(burst*front*.12*side)+r*cos(a),y+s*.18*sin(j*2+seed),z+r*sin(a)]
    })
    const high=[x+side*burst*front*.12+s*.2*sin(seed),y+s*.95,z+s*.2*cos(seed)]
    for(let j=0;j<5;j++)tri(ring[j],high,ring[(j+1)%5],j%2?soil:k%2?clay:loam)
    for(let j=2;j<5;j++)tri(ring[0],ring[j-1],ring[j],loam)
  }
  return burrowerScale
}

export function fauna(model,id,t,action='walk') {
  if(id==='u4')return beast(model,t,action)
  if(id==='u8')return flyer(model,t,action)
  if(id==='u9')return burrower(model,t,action)
  throw new Error('No fauna for '+id)
}
