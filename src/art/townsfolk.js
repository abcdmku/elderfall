// The working people of Elderfall. One villager is lofted from joints solved
// for each stride, so every duty keeps the same build, clothes and hat.
// Units are local: the figure is about 1.1 tall before SCALE is applied.
const tau=2*Math.PI
const {sin,cos,max,min,sqrt,hypot,round}=Math
const SCALE=.58
const STRIDE=.58 // tiles covered by both steps, matching WALK_STRIDE

const skin='#e2a27a', blush='#d58a66', face='#f3b78e', cheek='#eba37c', hair='#5a3524', dark='#2e2025'
const linen='#ecdcb8', jerkin='#b8652f', ochre='#cb8338', scarf='#9c3f2b'
const breeches='#66483a', leather='#7a4a2e', boot='#6b4129', cuff='#94602f', sole='#3a2826'
const straw='#ecc56c', reed='#d6a64e', shade='#a87838', ribbon='#8f4029'
const burlap='#d2ae76', seam='#a47c4c'
const bark='#7d5236', barkLight='#97663f', grain='#e6b873', heartwood='#cf9450'
const wicker='#b57d40', wickerDark='#8f5d30', stone='#8e8a8c', slate='#6f6c74', rust='#a8643f'
const iron='#8d989e', ironLight='#c3c9c6'

const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const l=hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l]}
const clamp=x=>min(1,max(0,x))
const ease=x=>x*x*(3-2*x)

// Middle joint of a two-bone limb, bending towards the pole.
function bend(from,to,upper,lower,pole){
  const line=add(to,from,-1),axis=unit(line)
  const d=min(hypot(...line),(upper+lower)*.9995)
  const along=(upper*upper-lower*lower+d*d)/(2*d)
  const out=unit(add(pole,axis,-dot(pole,axis)))
  return add(add(from,axis,along),out,sqrt(max(0,upper*upper-along*along)))
}

// Every facet is painted with skylight from above, a cool underside and the
// contact shade supplied by its part. The scene adds the directional sun.
function painter(model){
  let facet=0
  const rgb=new Map()
  return (a,b,c,color,ao=0)=>{
    const n=unit(cross(add(b,a,-1),add(c,a,-1)))
    let p=rgb.get(color)
    if(!p){const v=parseInt(color.slice(1),16);p=[v>>16,v>>8&255,v&255];rgb.set(color,p)}
    const sky=.5+.5*n[1]
    const brush=.035*sin(++facet*2.4)
    const light=(.8+.3*sky+brush)*(1-.52*ao)
    const warm=.075*(sky-.5)-.05*ao
    const q=(v,k)=>min(255,max(0,round(v*light*(1+k)/3)*3))
    model.tri(a,b,c,q(p[0],warm)<<16|q(p[1],warm*.3)<<8|q(p[2],-warm*1.2))
  }
}

function modeller(model){
  const tri=painter(model)
  const look=(paint,i,j,half)=>{
    const v=typeof paint==='function'?paint(i,j,half):paint
    return Array.isArray(v)?v:[v,0]
  }
  function cap(ring,paint,end){
    const [color,ao]=look(paint,0,0,0)
    for(let i=2;i<ring.length;i++){
      if(end)tri(ring[0],ring[i],ring[i-1],color,ao)
      else tri(ring[0],ring[i-1],ring[i],color,ao)
    }
  }
  // Skin consecutive rings. A ring of one point closes the form to a tip.
  // The diagonals mirror across a form unless a part chooses its own.
  function skinned(rings,paint,flip=(j,n)=>j*2>=n){
    for(let i=1;i<rings.length;i++){
      const a=rings[i-1],b=rings[i],n=max(a.length,b.length)
      for(let j=0;j<n;j++){
        const k=(j+1)%n
        if(b.length===1)tri(a[j],b[0],a[k],...look(paint,i-1,j,0))
        else if(a.length===1)tri(a[0],b[j],b[k],...look(paint,i-1,j,0))
        else if(!flip(j,n)){
          tri(a[j],b[j],a[k],...look(paint,i-1,j,0));tri(a[k],b[j],b[k],...look(paint,i-1,j,1))
        }else{
          tri(a[j],b[k],a[k],...look(paint,i-1,j,0));tri(a[j],b[j],b[k],...look(paint,i-1,j,1))
        }
      }
    }
  }
  // Rings perpendicular to a path. The second radius lies on the front of a
  // limb whose path climbs from its tip to its root.
  function along(path,radii,n,side=[1,0,0],turn=.5){
    return path.map((p,i)=>{
      const [ru,rv=ru]=[].concat(radii[i])
      if(!ru)return [p]
      const axis=unit(add(path[min(i+1,path.length-1)],path[max(i-1,0)],-1))
      const u=unit(add(side,axis,-dot(side,axis))),v=cross(u,axis)
      return Array.from({length:n},(_,j)=>{
        const a=tau*(j+turn)/n
        return add(add(p,u,ru*cos(a)),v,rv*sin(a))
      })
    })
  }
  return {tri,cap,skinned,along}
}

// The planted sole moves back exactly as far as the body moves forward. The
// heel lands, the boot rolls flat, and it leaves the ground over the ball.
const heelZ=-.055, ballZ=.066
function footing(side,t,builder){
  if(builder)return {
    place:([x,y,z])=>[side*(.083+.2*z)+x,y,z+(side>0?.105:-.115)]
  }
  const step=((t/tau+(side<0?.5:0))%1+1)%1
  const swing=max(0,step*2-1),reach=STRIDE/(SCALE*4)
  const z0=reach*(step<=.5?1-4*step:-cos(Math.PI*swing))
  const push=max(0,step*4-1)
  const pitch=step<=.5?-.24*max(0,1-step*8)+.62*push*push
    :.19+.43*cos(Math.PI*swing)+.27*sin(Math.PI*swing)
  const flex=step<=.5?max(0,pitch):max(0,.62*(1-3*swing))
  const lift=.058*sin(Math.PI*swing),pivot=pitch>0?ballZ:heelZ
  return {place:([x,y,z])=>{
    const a=z>pivot&&pitch>0?pitch-flex:pitch
    return [side*(.055+.13*z)+x,lift+y*cos(a)-(z-pivot)*sin(a),
      z0+pivot+y*sin(a)+(z-pivot)*cos(a)]
  }}
}

export function townsfolk(model,id,t) {
  const {tri,cap,skinned,along}=modeller(model)
  const builder=id==='builder',ore=id==='ore'
  const shouldered=id==='u0'||id==='sack'
  const loaded=ore||shouldered

  // The hammer is lifted steadily and dropped fast. It lands at phase zero.
  const raise=builder?.5-.5*cos(t-.3*(1-cos(t))):0
  const blow=1-raise
  // Weight sinks after each heel strike and passes over the standing leg.
  const drop=builder?-.016-.008*blow
    :-(loaded?.012:0)-(loaded?.019:.015)*cos(2*t-.63)
  const sway=builder?.006:.02*sin(t-.69)
  const hipYaw=builder?-.2:.2*cos(t)
  const chestYaw=builder?-.24+.5*blow:-(ore?.05:shouldered?.09:.17)*cos(t-.2)
  const lean=builder?-.02+.24*blow:ore?-.15:shouldered?.13:.075
  const tilt=shouldered?-.14:builder?.05*raise:0
  const roll=shouldered?.05:builder?-.12*raise:.05*sin(t-.5)
  const hips=builder?-.012:ore?.012:0

  const body=([x,y,z])=>{
    const k=ease(clamp((y-.5)/.27)),up=max(0,y-.5),a=hipYaw+(chestYaw-hipYaw)*k
    return [x*cos(a)-z*sin(a)+sway*(1-.35*k)+tilt*up,y+drop+roll*x*k-.4*lean*lean*up,
      x*sin(a)+z*cos(a)+lean*up+hips]
  }

  // Legs: breeches gathered into folded work boots.
  const thighs=[]
  for(const side of [-1,1]){
    const {place}=footing(side,t,builder)
    const ankle=place([0,.08,-.012])
    const hip=body([side*.056,.5,0])
    const knee=bend(hip,ankle,.232,.226,[side*.12,0,1])
    thighs[side]={hip,knee}
    const shin=k=>mix(ankle,knee,k)
    // An inward facet receives the shade of the other leg.
    const inner=j=>(side>0?j===2||j===3:j===0||j===5)?.3:0
    skinned(along([shin(.5),shin(.77),knee,mix(knee,hip,.5),hip],
      [.036,[.05,.056],[.049,.054],[.056,.061],[.05,.062]],6,[1,0,0],0),
      (i,j)=>[breeches,inner(j)+[.45,.08,.05,.42][i]])
    skinned(along([place([0,.05,-.014]),shin(.4),shin(.41),shin(.64)],
      [[.033,.043],[.042,.048],[.054,.06],[.058,.064]],6,[1,0,0],0),
      (i,j)=>[i?cuff:boot,inner(j)*.7+[.18,.5,0][i]])
    const top=along([shin(.4),shin(.64)],[.05,[.058,.064]],6,[1,0,0],0)[1]
    cap(top,[leather,.55],true)
    // Heel, waist, ball and toe of the boot, with a dark welted sole.
    const foot=[[heelZ,.026,.052],[-.028,.034,.088],[.024,.035,.082],[ballZ,.044,.05],[.108,.031,.034]]
      .map(([z,w,h])=>[[w*.9,0],[w,.017],[w*.56,h],[-w*.56,h],[-w,.017],[-w*.9,0]]
        .map(([x,y])=>place([x,y,z])))
    // Rings advance along +Z here, so walk their outline clockwise.
    const outline=foot.map(r=>r.slice().reverse())
    skinned(outline,(i,j)=>j===2?[boot,i>1?0:.15]:j===1||j===3?[boot,.16]:[sole,.12])
    cap(outline[0],[boot,.3],false);cap(outline[4],[boot,.05],true)
  }

  // Jerkin over a linen shirt, belted, with a skirt that follows the thighs.
  const circle=(y,rx,rz,z=0)=>Array.from({length:10},(_,j)=>{
    const a=tau*j/10
    return body([rx*cos(a),y,z+rz*sin(a)])
  })
  const drape=(ring,room)=>ring.map((p,j)=>{
    const across=cos(tau*j/10),front=sin(tau*j/10)
    if(Math.abs(front)<.1)return p
    const leg=thighs[across>0?1:-1],k=clamp((leg.hip[1]-p[1])/(leg.hip[1]-leg.knee[1]))
    const z=leg.hip[2]+(leg.knee[2]-leg.hip[2])*k+room*Math.sign(front)
    return [p[0],p[1],front>0?max(p[2],z):min(p[2],z)]
  })
  const hem=drape(circle(.398,.138,.1),.084).map((p,j)=>[p[0],p[1]+.012*sin(j*2.3),p[2]])
  const under=j=>j===0||j===9||j===4||j===5
  skinned([hem,drape(circle(.5,.128,.097),.08),circle(.55,.113,.091),circle(.586,.111,.09),
    circle(.593,.1,.08),circle(.69,.129,.095,.004),circle(.776,.137,.077),
    circle(.822,.072,.059,.004),circle(.845,.039,.041,.004),circle(.892,.036,.038,.008)],
    (i,j,half)=>{
      const front=j===2,beside=j===1||j===3
      if(i<2)return [front?ochre:jerkin,i?.2:(under(j)?.16:.03)]
      if(i===2)return [leather,0]
      if(i===3)return [leather,.4]
      if(i===4)return [front?linen:beside?ochre:jerkin,(under(j)?.34:.1)]
      if(i===5)return [front||beside&&half?linen:beside?ochre:jerkin,under(j)?.2:0]
      if(i===6)return [scarf,.02]
      return i===7?[scarf,.3]:[face,.3]
    },j=>j>2&&j<7)
  cap(hem,[breeches,.7],false)
  // The scarf is tied at the throat.
  const knot=body([0,.806,.062])
  skinned([[body([.028,.822,.052]),body([-.028,.822,.052]),body([0,.79,.07])],[body([.012,.735,.112])]],[scarf,.06])
  tri(knot,body([-.034,.752,.1]),body([.004,.765,.103]),scarf,.1)

  // Head coordinates start at the base of the skull and keep a level gaze.
  const neck=body([0,.858,.006])
  const gaze=builder?.14+.1*blow:ore?.1:.02
  const faceYaw=chestYaw*(builder?.45:.25),cock=shouldered?-.07:0
  const head=([x,y,z])=>{
    const y1=y*cos(gaze)-z*sin(gaze),z1=z*cos(gaze)+y*sin(gaze)
    const x1=x+cock*y
    return [neck[0]+x1*cos(faceYaw)-z1*sin(faceYaw),neck[1]+y1-cock*x,neck[2]+z1*cos(faceYaw)+x1*sin(faceYaw)]
  }
  // The first point of each contour is the profile. Hair stands off the
  // skull behind the ears and falls ragged at the nape.
  const skull=[[.016,.034,.067,.042],[.052,.061,.08,.07],[.093,.073,.082,.088],[.134,.074,.087,.092],[.168,.064,.072,.078]]
    .map(([y,w,f,b],i)=>Array.from({length:10},(_,j)=>{
      const a=tau*(j/10+.25),back=sin(a)<-.1
      return head([w*cos(a)*(back&&i?1.1:1),y+(back&&i===1?.009*cos(j*3.1):0),sin(a)*(back?b:f)])
    }))
  cap(skull[0],[face,.35],false)
  skinned(skull,(i,j,half)=>{
    const back=j>2&&j<7,side=j===2||j===7
    if(back)return i?[hair,i===3?.35:.05]:[face,.3]
    if(side&&(i>1||i===1&&half))return [hair,.12]
    if(i===3)return [hair,.3]
    if(i===1&&(j===1||j===8))return [cheek,0]
    return [face,i===0?.08:0]
  })
  for(const s of [-1,1]){
    const flat=(p,q,r,color,ao=0)=>s>0?tri(head(p),head(q),head(r),color,ao):tri(head(p),head(r),head(q),color,ao)
    const at=(x,y,out=.002)=>[s*x,y,.0855-x*.37+out]
    // Eyes sit just proud of the two planes of the face.
    flat(at(.018,.101),at(.036,.102),at(.035,.115),dark);flat(at(.018,.101),at(.035,.115),at(.019,.114),dark)
    flat(at(.012,.123),at(.044,.122,.003),at(.034,.134,.003),hair);flat(at(.012,.123),at(.034,.134,.003),at(.012,.13),hair)
    flat([0,.12,.087],[0,.079,.112],[s*.017,.077,.08],s>0?face:cheek)
    flat([0,.079,.112],[0,.071,.084],[s*.017,.077,.08],blush,.12)
    flat([0,.05,.0815],[s*.022,.054,.0735],[0,.056,.0835],'#8d4a3d')
    const ear=[[s*.072,.076,.004],[s*.07,.112,.012],[s*.072,.106,-.018]]
    if(s>0)ear.reverse()
    const tip=head([s*.093,.104,-.012]),rim=ear.map(head)
    for(let i=0;i<3;i++)tri(rim[i],tip,rim[(i+1)%3],blush,.08)
  }

  // Plaited straw hat, pushed back to leave the face open to a high camera.
  const slope=.29,set=.05
  const hat=(r,y,wave=0,deep=1)=>Array.from({length:12},(_,j)=>{
    const a=tau*(j+.5)/12,x=r*cos(a),z=r*deep*sin(a)
    const h=y+wave*(cos(2*a)*-.011+sin(3*a+.6)*.006)
    return head([x-set*h,.142+h*cos(slope)+z*sin(slope)+set*x,z*cos(slope)-h*sin(slope)-.004])
  })
  skinned([hat(.066,-.004),hat(.172,-.008,1,1.02),hat(.128,.009,.5,1.02),hat(.084,.015),
    hat(.082,.041),hat(.067,.09,0,1.08),[head([0,.142+.107,-.036])]],
    (i,j,half)=>{
      if(i===0)return [shade,.32]
      if(i===3)return [ribbon,.1]
      // Alternate halves of each facet run around the hat as plaited straw.
      if(i===2)return [half?reed:shade,.04]
      return [half?straw:reed,0]
    },()=>false)

  // Bare forearms emerge from rolled sleeves. Hands taper from the knuckles.
  function arm(side,wrist,reach,pole,thumb){
    const shoulder=body([side*.126,.762,0])
    const elbow=bend(shoulder,wrist,.15,.148,pole)
    const fore=k=>mix(wrist,elbow,k)
    const palm=unit(reach)
    skinned(along([add(wrist,palm,.07),add(wrist,palm,.04),wrist,fore(.45),fore(.74)],
      [[.02,.012],[.031,.02],[.02,.019],[.03,.029],.03],5,thumb),
      (i)=>[skin,[.12,0,0,.28][i]])
    cap(along([add(wrist,palm,.07),add(wrist,palm,.04)],[[.02,.012],.02],5,thumb)[0],[blush,.1],false)
    skinned(along([add(wrist,palm,.012),add(add(wrist,palm,.046),unit(thumb),.034)],[.014,0],3,palm),[blush,0])
    const collar=body([side*.07,.79,0])
    const sleeve=along([fore(.62),mix(elbow,fore(.9),.6),mix(elbow,shoulder,.45),shoulder,collar],
      [.041,.046,.047,.05,.03],6)
    skinned(sleeve,(i,j)=>[linen,[.12,.06,0,0][i]+(side>0?j===2||j===3:j===0||j===5)*.22])
    cap(sleeve[0],[linen,.6],false)
  }
  // Counter-swing opposite the leg, the elbow folding on the way forward.
  function swinging(side,size=1){
    const f=-side*cos(t-.3)*size,s=body([side*.126,.762,0])
    arm(side,add(s,[side*(.048+.012*f),-.276+.026*f,.044+.09*f]),[-side*.12,-1,.32+.25*f],[side*.42,0,-1],[-side*.45,0,1])
  }

  if(id==='villager'){
    swinging(-1);swinging(1)
  }else if(ore){
    // A full basket rides against the belt, balanced by leaning back.
    const c=add(body([0,.6,0]),[0,-.012,.185])
    const oval=(y,w,d)=>Array.from({length:8},(_,j)=>{
      const a=tau*(j+.5)/8
      return add(c,[w*cos(a),y,d*sin(a)])
    })
    const base=oval(-.085,.105,.07)
    skinned([base,oval(-.01,.148,.098),oval(.052,.16,.108),oval(.05,.132,.082)],
      (i,j,half)=>i===2?[wicker,0]:[(j+i+half)%2?wicker:wickerDark,i?0:.24])
    cap(base,[wickerDark,.6],false)
    const heap=[[-.072,.012,.052,stone],[.07,.004,.055,rust],[-.004,-.032,.05,slate],[.008,.046,.045,stone]]
    heap.forEach(([x,z,r,color],k)=>{
      const lump=(y,s,twist)=>Array.from({length:5},(_,j)=>{
        const a=tau*(j+twist)/5,q=r*s*(1+.17*sin(j*2.6+k))
        return add(c,[x+q*cos(a),y+.007*sin(j*3+k),z+q*sin(a)])
      })
      const crest=lump(.098+.011*(k%3),.52,.3+k*.2)
      skinned([lump(.035,1.05,k*.2),crest],[color,.08]);cap(crest,[color,0],true)
    })
    for(const side of [-1,1])
      arm(side,add(c,[side*.158,-.03,-.03]),[-side*.42,-.3,1],[side*.75,-.2,-1],[-side*.2,1,.2])
  }else if(shouldered){
    // The load rests on the left shoulder. The spine leans under it while
    // the other arm still swings with the stride.
    const rest=body([.15,.79,0]),yaw=chestYaw*.6
    const load=([x,y,z])=>add(rest,[x*cos(yaw)-z*sin(yaw),y,z*cos(yaw)+x*sin(yaw)])
    if(id==='u0'){
      const nose=.045
      const log=(x,y,r,a,b,color)=>{
        const rings=along([a,(a+b)*.45,b].map((z,i)=>load([x+(i===1?.007:0),y+z*nose+(i===1?-.004:0),z])),
          [r*1.06,r*.97,r*.92],6,[1,0,0],x*9)
        skinned(rings,(i,j,half)=>[(j*2+i+half)%3?color:barkLight,0])
        cap(rings[0],[heartwood,.1],false);cap(rings[2],[grain,0],true)
      }
      log(.02,.052,.041,-.5,.47,bark);log(.103,.05,.04,-.45,.51,'#8a5a39');log(.064,.118,.038,-.47,.45,bark)
      arm(1,load([.062,-.014,.186]),[.05,1,.3],[.75,-1,.1],[-1,.25,0])
    }else{
      const sack=along([[.08,.004,-.232],[.078,.044,-.17],[.074,.088,-.05],[.06,.082,.06],[.036,.05,.124],[.026,.056,.172]].map(load),
        [[.104,.024],[.121,.08],[.112,.085],[.083,.064],[.022,.021],[.049,.032]],8)
      skinned(sack,(i,j,half)=>i===3?[seam,.12]:i===4?[burlap,.1]:[(j===5||j===1)&&half?seam:burlap,j>4?0:.14])
      cap(sack[0],[seam,.2],false);cap(sack[5],[seam,.35],true)
      arm(1,load([.05,.008,.128]),[-.35,.75,.5],[.8,-1,.25],[-.6,.3,-.6])
    }
    swinging(-1,.8)
  }else if(builder){
    // Drive a stake: the free hand steadies it and the hammer falls on top.
    const top=[-.012,.462,.292]
    const stake=along([[.004,.006,.318],[0,.03,.314],[-.004,.43,.294],top],[.022,.03,.033,.028],6)
    skinned(stake,(i,j)=>[j%2?barkLight:heartwood,i?0:.35]);cap(stake[3],[grain,0],true)
    const a=2.28*raise
    const swung=q=>unit([.3*(1-q),.03+sin(2.28*q),cos(2.28*q)])
    // The striking face stays square to the shaft in the plane of the swing.
    const facing=h=>unit(cross(cross(h,[0,-cos(a),sin(a)]),h))
    const haft=swung(raise),strike=facing(haft),reach=.238,face=.044
    // At impact the face meets the end grain exactly.
    const landed=add(add(top,[0,1,0],face),swung(0),-reach)
    const grip=mix(landed,[-.235,.885,.02],raise)
    grip[2]+=.07*sin(Math.PI*raise);grip[0]-=.02*sin(Math.PI*raise)
    const along0=q=>add(grip,haft,q)
    const shaft=along([along0(-.045),along0(.262)],[.0135,.0125],5,strike)
    skinned(shaft,[heartwood,0]);cap(shaft[0],[grain,.1],false)
    const centre=along0(reach)
    const lump=along([-.066,-.052,.032,face].map(q=>add(centre,strike,q)),[.03,.041,.041,.036],6,haft)
    skinned(lump,(i)=>[i===1?iron:ironLight,0]);cap(lump[0],[iron,.1],false);cap(lump[3],[ironLight,0],true)
    const palm=unit(add(strike,haft,.35))
    arm(-1,add(grip,palm,-.034),palm,[-.8,-.35,-.6],haft)
    arm(1,add([-.004,.336,.299],[.052,.012,-.03]),[-.72,-.1,.45],[.9,-.1,-.5],[-.1,1,.2])
  }
  return SCALE
}
