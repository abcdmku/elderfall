// The Corrupted Hunter (u5) and Corruption Shaman (u6). Both face +Z with
// their soles at y=0. The caller supplies sculpt() and finishes the mesh.
const tau=2*Math.PI, sides=[-1,1]
const {sin,cos,min,max,abs,hypot,sqrt}=Math
const pitchBlack='#1b1822',coal='#2a2631',char='#3b3543',slate='#574d5f',dusk='#6a5d6d'
const wine='#4c3349',plum='#62435c',aubergine='#7a5670',heather='#987487'
const bone='#d8c29b',ivory='#eddfbd',marrow='#a48768'
const rust='#8f3b2e',dried='#672b2b',clay='#ad5139'
const strap='#5d4038',tan='#8a6249',iron='#77727e',edge='#aaa4aa'
const flesh='#94727a',bruise='#6c4f5c',ember='#ff8436',glow='#ffc27a'

// World distance covered by one complete two-step cycle.
export const RAIDER_STRIDE={u5:.64,u6:.5}
const scales={u5:.605,u6:.612}

const clamp=v=>min(1,max(0,v))
const ease=v=>{v=clamp(v);return v*v*(3-2*v)}
const lerp=(a,b,k)=>a+(b-a)*k
const pulse=(t,at,width)=>ease(1-abs(t-at)/width)
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const sub=(a,b)=>add(a,b,-1)
const mix=(a,b,k)=>add(a,sub(b,a),k)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=v=>{const l=hypot(...v)||1;return [v[0]/l,v[1]/l,v[2]/l]}

// Rigid frame. Positive pitch leans towards +Z, positive yaw turns towards +X.
function frame([ox,oy,oz],pitch=0,yaw=0,roll=0) {
  const cp=cos(pitch),sp=sin(pitch),cy=cos(yaw),sy=sin(yaw),cr=cos(roll),sr=sin(roll)
  return ([x,y,z])=>{
    const rx=x*cr-y*sr,ry=x*sr+y*cr
    const py=ry*cp-z*sp,pz=ry*sp+z*cp
    return [ox+rx*cy+pz*sy,oy+py,oz+pz*cy-rx*sy]
  }
}
const inside=(outer,inner)=>p=>outer(inner(p))

// Middle joint of a two-bone limb, bent towards the pole direction.
function joint(a,b,upper,lower,pole) {
  const d=sub(b,a),l=min(hypot(...d),upper+lower-.001),u=unit(d)
  const along=(upper*upper-lower*lower+l*l)/(2*l)
  const out=sqrt(max(0,upper*upper-along*along))
  return add(add(a,u,along),unit(add(pole,u,-dot(pole,u))),out)
}

// Brushes add shared-contour surfaces with a colour chosen for each facet.
function brushes(model) {
  const place=f=>model.transform(f?(x,y,z)=>f([x,y,z]):null)
  const shade=paint=>typeof paint==='string'?()=>paint:paint
  // Contours run from +X towards +Z when the surface rises along +Y.
  function skin(paint,rings,caps='') {
    const colour=shade(paint)
    for(let r=1;r<rings.length;r++){
      const a=rings[r-1],b=rings[r],n=max(a.length,b.length)
      for(let i=0;i<n;i++){
        const j=(i+1)%n,c=colour(r-1,i)
        if(a.length>1)model.tri(a[i],b[i]||b[0],a[j],c)
        if(b.length>1)model.tri(a[j]||a[0],b[i],b[j],c)
      }
    }
    const first=rings[0],last=rings[rings.length-1]
    if(caps.includes('<'))for(let i=2;i<first.length;i++)
      model.tri(first[0],first[i-1],first[i],colour(0,i))
    if(caps.includes('>'))for(let i=2;i<last.length;i++)
      model.tri(last[0],last[i],last[i-1],colour(rings.length-2,i))
  }
  // Organic limb through a path. A radius may be [across, deep] or zero.
  function tube(paint,path,radii,n=5,caps='',hint=[1,0,0]) {
    skin(paint,path.map((p,i)=>{
      const r=radii[i]
      if(!r)return [p]
      const d=unit(sub(path[min(i+1,path.length-1)],path[max(i-1,0)]))
      const u=unit(add(hint,d,-dot(hint,d))),v=cross(u,d)
      const [ru,rv]=r.length?r:[r,r]
      return Array.from({length:n},(_,k)=>{
        const a=tau*(k+.5)/n
        return add(add(p,u,cos(a)*ru),v,sin(a)*rv)
      })
    }),caps)
  }
  // Horizontal body contours, [height, half-width, half-depth, centre Z, centre X].
  function body(paint,rows,n=8,caps='') {
    skin(paint,rows.map(([y,w,d,z=0,x=0])=>Array.from({length:n},(_,k)=>{
      const a=tau*(k+.5)/n
      return [x+w*cos(a),y,z+d*sin(a)]
    })),caps)
  }
  // Two-sided draped cloth. Rows rise and columns turn from +X towards +Z.
  function cloth(paint,lining,rows) {
    const front=shade(paint),back=shade(lining)
    for(let r=1;r<rows.length;r++)for(let c=1;c<rows[r].length;c++){
      const a=rows[r-1][c-1],b=rows[r][c-1],d=rows[r-1][c],e=rows[r][c]
      const f=front(r-1,c-1),g=back(r-1,c-1)
      model.tri(a,b,d,f);model.tri(d,b,e,f)
      model.tri(a,d,b,g);model.tri(d,e,b,g)
    }
  }
  // Ridged plate, feather or leaf with a creased back.
  function leaf(light,dark,root,tip,width,rise,up=[0,1,0],belly=dark) {
    const d=sub(tip,root),across=unit(cross(d,up)),out=unit(cross(across,d))
    const middle=add(root,d,.42)
    const l=add(middle,across,-width),r=add(middle,across,width),c=add(middle,out,rise)
    model.tri(root,c,l,light);model.tri(l,c,tip,light)
    model.tri(root,r,c,dark);model.tri(r,tip,c,dark)
    model.tri(root,l,r,belly);model.tri(l,tip,r,belly)
  }
  return {place,skin,tube,body,cloth,leaf,tri:model.tri}
}

// Ground contact for the walking cycle. The sole moves back at exactly the
// speed of travel for half of the cycle, then clears the ground.
function walkFoot(side,t,reach,height,width) {
  const step=((t/tau+(side<0?.5:0))%1+1)%1
  const swing=max(0,step*2-1)
  const z=reach*(step<=.5?1-4*step:-cos(Math.PI*swing))
  const heel=max(0,1-step*8),toe=max(0,1-abs(step-.5)*6)
  const roll=step<=.5?.42*toe-.2*heel:.42*cos(swing*Math.PI)*(1-swing)-.2*swing*swing+.24*sin(swing*Math.PI)
  return foot([side*width,height*sin(Math.PI*swing),z],roll,side*.09)
}
function foot([x,y,z],pitch=0,yaw=0) {
  const pivot=pitch>0?.158:-.06
  const pose=inside(frame([x,y,z],0,yaw),inside(frame([0,0,pivot],pitch),p=>[p[0],p[1],p[2]-pivot]))
  return {pose,ankle:pose([0,.082,0]),x,z}
}

// A gloved or clawed hand reaching from the wrist along a direction.
function hand(b,colour,dark,wrist,along,palm,size=1) {
  const d=unit(along),n=unit(add(palm,d,-dot(palm,d))),s=cross(n,d)
  const knuckle=add(add(wrist,d,.056*size),n,.004)
  b.tube((r,i)=>r?dark:i%2?colour:dark,[wrist,knuckle,add(add(knuckle,d,.034*size),n,.036*size)],
    [[.026*size,.021*size],[.037*size,.023*size],[.025*size,.015*size]],4,'>',s)
}

function hunter(b,model,t,action) {
  const {place,tube,body,cloth,leaf,skin}=b
  const walk=action==='walk',attack=action==='attack'
  const breath=walk?0:sin(t)
  // Raise by three quarters of pi, loose at pi, then settle to reload.
  const aim=attack?1-ease((abs(t-Math.PI)/Math.PI-.25)/.75):0
  const kick=attack&&t>=Math.PI-.01?clamp(1-(t-Math.PI)/1.75):0
  const loaded=!attack||t<Math.PI-.01
  const drawn=loaded||t>5.2
  const reach=RAIDER_STRIDE.u5/(4*scales.u5)

  const sway=walk?.02*sin(t):.008*breath
  const hipY=(walk?.655-.016*cos(2*t):.676+.004*breath)-.032*aim
  const hips=[sway,hipY,walk?0:.012-.02*kick]
  const hipYaw=walk?-.13*cos(t):lerp(-.12,-.38,aim)
  const pelvis=frame(hips,0,hipYaw,walk?.035*sin(t):0)
  const feet=sides.map(side=>walk?walkFoot(side,t,reach,.085,.079):
    foot([side*lerp(.105,.122,aim),0,side*lerp(.075,.16,aim)],0,side*.24-.12*aim))

  // Legs: bound calves, a wedge boot with a turned cuff, and bent knees.
  sides.forEach((side,i)=>{
    const {pose,ankle}=feet[i]
    const hip=pelvis([side*.082,.015,-.004])
    const knee=joint(hip,ankle,.33,.315,[side*.17,0,1])
    const calf=add(mix(knee,ankle,.36),[0,0,-.016])
    tube((r,k)=>r<2?(k%2?char:coal):k%2?strap:'#493438',
      [hip,add(mix(hip,knee,.5),[side*.008,0,.012]),knee,calf,ankle],
      [.092,[.081,.086],[.057,.062],[.061,.066],.041],6)
    const cuff=mix(knee,ankle,.17)
    tube(tan,[mix(knee,ankle,.34),cuff],[.063,[.078,.082]],6,'>')
    leaf(marrow,'#7c6558',add(knee,[0,-.075,.052]),add(knee,[0,.066,.062]),.046,.026,[0,0,1])
    place(pose)
    skin((r,k)=>k===3||k===4?pitchBlack:r===2?strap:r?'#4a3839':char,[[[0,.012,.172]],
      [[.045,.008,.112],[.026,.05,.112],[-.026,.05,.112],[-.045,.008,.112],[0,0,.112]],
      [[.047,.012,.05],[.036,.092,.03],[-.036,.092,.03],[-.047,.012,.05],[0,0,.05]],
      [[.034,.012,-.058],[.03,.088,-.05],[-.03,.088,-.05],[-.034,.012,-.058],[0,0,-.058]]],'>')
    place(null)
  })

  const lean=walk?.17:lerp(.1,.13,aim)-.09*kick
  const yaw=walk?.12*cos(t-.2):lerp(-.1,-.5,aim)
  const chest=frame(add(hips,[0,.02,0]),lean,yaw,walk?-.025*sin(t):0)
  const lift=.006*breath

  // Split coat, with deep pleats that follow the legs and a ragged hem.
  const drag=walk?.018*sin(2*t-.6):.006*breath
  const columns=9,rows=[.33,.52,.7]
  const kneeZ=side=>feet[side<0?0:1].z
  cloth((r,c)=>r?(c%2?slate:char):c%2?'#4a4152':'#312b38',(r,c)=>c%2?dried:'#54282b',rows.map((y,r)=>
    Array.from({length:columns},(_,c)=>{
      const a=(152+236*c/(columns-1))*tau/360,low=(2-r)/2
      const fold=1+(c%2?-.085:.075)*(.5+low)
      const x=cos(a),z=sin(a)
      const leg=lerp(kneeZ(-1),kneeZ(1),ease((x+1)/2))
      const p=pelvis([x*lerp(.137,.226,low)*fold,0,z*lerp(.105,.18,low)*fold])
      const follow=low*(z>-.2?leg*.36:min(.02,leg)*.55)
      const tatter=r?0:[.05,-.03,.012,-.06,.022,-.05,.014,-.035,.045][c]
      return [p[0],y+hipY-.665+tatter,p[2]+follow-low*(.03+drag)]
    })))
  // The narrow rust sash falls between the legs with the forward knee.
  const front=max(...feet.map(f=>f.z))
  cloth((r,c)=>c?rust:clay,dried,[.3,.5,.69].map((y,r)=>[1,0,-1].map((x,c)=>{
    const low=(2-r)/2,p=pelvis([x*lerp(.052,.062,low),0,.112+(c===1?.022:0)])
    return [p[0],y+hipY-.665-(r?0:c===1?.075:0),p[2]+low*(.02+max(0,front)*.42)+drag*low]
  })))

  // A quilted leather jerkin, cut close at the waist and broad at the shoulder.
  place(chest)
  body((r,k)=>{
    if(k===1)return r<2?tan:strap
    if(k===0||k===2)return r===2?aubergine:r===1?plum:wine
    return r===2?slate:k%2?char:coal
  },[[-.035,.134,.1],[.105,.114,.088,.004],[.265,.162,.116,.014],
    [.372+lift,.186,.106,.002],[.43+lift,.112,.082,-.006]])
  body((r,k)=>k===1?bone:strap,[[.012,.138,.107],[.064,.129,.1]])
  leaf(tan,strap,[-.118,.015,.066],[-.15,-.115,.05],.047,.036,[-1,0,.4])
  // Baldric crossing the chest up to the quiver.
  tube(tan,[[.13,.075,.082],[.02,.235,.142],[-.108,.392,.094]],[[.019,.011],[.021,.011],[.019,.011]],4,'',[0,1,0])

  // Quiver tilted behind the firing shoulder, with uneven bone fletching.
  tube((r,k)=>r===2?marrow:k%2?strap:'#4a3335',[[.075,.05,-.155],[-.088,.35,-.185],[-.102,.375,-.187],[-.12,.408,-.19]],
    [.045,.062,.069,.069],6,'<>')
  for(let i=0;i<3;i++){
    const root=[-.098-.034*i,.385+.012*(i%2),-.166-.026*(i%2)],tip=add(root,[-.068-.018*i,.15-.018*i,-.012])
    tube(marrow,[root,tip],[.008,.006],3)
    leaf(i===1?clay:ivory,i===1?rust:marrow,mix(root,tip,.45),add(tip,[-.012,.026,0]),.027,.008,[0,0,-1])
  }
  place(null)

  // Two long tails of the torn mantle lift behind each step.
  const flow=walk?.13+.022*sin(2*t-.8):.03+.012*breath+.05*aim+.06*kick
  const mantle=[0,1,2,3].map(r=>Array.from({length:8},(_,c)=>{
    const a=(196+148*c/7)*tau/360,low=(3-r)/3
    const fold=1+(c%2?-.09:.07)*low
    const p=chest([cos(a)*lerp(.17,.285,low)*fold,.425-low*.4,sin(a)*lerp(.105,.2,low)*fold-.012])
    const tear=r?0:[.045,-.1,-.035,.095,.12,-.02,-.125,.03][c]
    const wave=walk?.028*sin(t-c*.7-low*2):.01*sin(t-c*.6)
    return [p[0]+wave*low,p[1]-tear*-1+(low>.9?-.02:0),p[2]-low*low*flow]
  }))
  cloth((r,c)=>r===0&&c%3===0?wine:r===2?(c%2?aubergine:heather):c%2?plum:aubergine,
    (r,c)=>c%2?dried:'#582b2f',mantle)

  // Hood: a deep brow, pale bound edge and heavy folded tail.
  const look=walk?-.7*yaw:lerp(.05,.42,aim)
  const head=inside(chest,frame([-.022*aim,.485+lift,.022],-lean*.72+.03*breath*(walk?0:1)+.05*aim,look,.13*aim))
  place(inside(chest,frame([0,lift,0])))
  // A wound rust scarf keeps the dark hood distinct from the dark shoulders.
  body((r,k)=>r?(k%3?rust:clay):k%2?dried:rust,[[.362,.15,.128,.012],[.428,.168,.137,.014],[.49,.098,.095,.014]])
  body(pitchBlack,[[.47,.105,.1,.014],[.545,.07,.07,.006]],6,'>')
  place(head)
  const hood=(w,h,low,z,beak,y=0,n=8)=>Array.from({length:n},(_,k)=>{
    const a=k*tau/n,s=sin(a)
    // The ridge at the crown remains sharp.
    return [w*cos(a)*(s>.5?.86:s<-.5?.78:1),y+.105+(s>0?h:low)*s,z+beak*max(0,s)-.022*max(0,-s)]
  })
  const lip=hood(.069,.088,.08,.1,.012)
  const rim=hood(.091,.112,.102,.104,.026)
  skin((r,k)=>{
    if(r===0)return k<4?heather:aubergine
    const left=k<2||k>5
    const crown=k===1||k===2
    if(r===1)return crown?dusk:left?slate:char
    if(r===2)return crown?slate:left?char:coal
    return k===1?slate:left?char:coal
  },[lip,rim,hood(.119,.168,.142,.012,-.004),hood(.11,.14,.15,-.085,-.024),
    hood(.06,.066,.078,-.158,-.022,-.012),[[0,.03,-.236]]])
  const recess=hood(.069,.088,.08,.052,.006)
  skin(pitchBlack,[recess,lip],'<')
  // A carved bone war mask covers the ashen jaw.
  skin((r,k)=>k<2?ivory:bone,[
    [[0,.052,.15]],
    [[.054,.08,.082],[0,.114,.128],[-.054,.08,.082],[-.038,.012,.09],[0,-.022,.112],[.038,.012,.09]]])
  for(const side of sides){
    const inner=[side*.012,.121,.105],outer=[side*.058,.142,.09],under=[side*.047,.112,.098]
    side>0?b.tri(inner,under,outer,ember):b.tri(inner,outer,under,ember)
  }
  place(null)

  // Crossbow in the world: held across the hip while stalking, then level.
  const bob=walk?.014*cos(2*t-.5):.004*breath
  const rest=walk?[-.035+sway,hipY+.18+bob,.262]:[-.045+sway,hipY+.135+bob,.225]
  const sight=chest([-.112,.43,.0])
  const seat=mix(rest,[-.082,sight[1]-.004,.245-.055*kick],aim)
  const bow=frame(seat,lerp(walk?.3:.52,-.015-.16*kick,aim),lerp(walk?.62+.05*sin(t):.72,0,aim),lerp(-.24,0,aim))
  place(bow)
  tube((r,k)=>k===2||r===3?tan:k===0?'#4b3436':strap,
    [[0,-.032,-.182],[0,-.006,-.045],[0,0,.08],[0,0,.27],[0,-.004,.355]],
    [[.025,.06],[.025,.034],[.034,.044],[.031,.035],[.022,.026]],4,'<>')
  // Broad horn limbs recall sickles and remain visible at game distance.
  const flex=drawn?.052:-.012
  for(const side of sides){
    const limb=[[side*.012,.004,.3],[side*.15,.018,.352],[side*.29,.026,.292-flex*.5],[side*.372,.03,.17-flex],[side*.352,.03,.1-flex]]
    tube((r,k)=>r===3?ivory:r===2?bone:r===1?(k%2?marrow:'#7f6256'):k%2?char:slate,
      limb,[[.03,.02],[.035,.023],[.029,.019],[.018,.013],0],4,'',[0,1,0])
    tube(bone,[[side*.352,.036,.176-flex],[0,.042,drawn?.055:.215]],[.0055,.0055],3)
  }
  leaf(iron,edge,[0,-.012,.33],[0,-.03,.452],.036,.02)
  // Stow the spent bolt inside the stock. Keep the same vertices, with
  // enough thickness to survive half-float quantization in the pose atlas.
  if(!loaded)place(([x,y,z])=>bow([x*.2,y*.2-.016,z*.2-.065]))
  tube(marrow,[[0,.05,.06],[0,.05,.37]],[.0085,.0085],3)
  leaf(edge,iron,[0,.05,.35],[0,.05,.45],.024,.013)
  leaf(clay,rust,[0,.052,.15],[0,.056,.055],.026,.01)
  place(null)

  // The elbows remain bent under the load. The left hand supports the stock.
  for(const side of sides){
    const shoulder=chest([side*.18,.36+lift,.0])
    const wrist=bow(side<0?[-.042,-.064,-.062]:[.05,-.058,.148])
    const elbow=joint(shoulder,wrist,.235,.235,side<0?[-1,-.72+.5*aim,-.35]:[.75,-1,-.1])
    const mid=mix(shoulder,elbow,.52)
    tube((r,k)=>r===0?(k%2?plum:aubergine):r===1?(k%2?wine:plum):r===2?strap:k%2?tan:strap,
      [chest([side*.12,.385+lift,-.004]),mid,elbow,mix(elbow,wrist,.24),wrist],[[.07,.075],[.071,.069],.051,.055,.034],5,'',[0,0,1])
    hand(b,strap,'#49343a',wrist,side<0?sub(bow([.012,-.012,-.018]),wrist):sub(bow([-.012,-.03,.19]),wrist),
      side<0?[1,.4,.2]:[-.5,1,0],1.08)
  }
  // Layered horn plates protect the leading shoulder only.
  place(chest)
  for(let i=0;i<3;i++)leaf(i===2?ivory:bone,i===2?bone:marrow,[.095+.026*i,.452-.034*i+lift,-.008],
    [.268+.022*i,.41-.092*i+lift,-.03+.006*i],.092-.008*i,.036,[.35,1,0],wine)
  leaf(slate,coal,[-.092,.445+lift,-.004],[-.262,.345+lift,-.026],.085,.036,[-.4,1,0],coal)
  place(null)
}

function shaman(b,model,t,action) {
  const {place,tube,body,cloth,leaf,skin}=b
  const walk=action==='walk',attack=action==='attack'
  const breath=walk?0:sin(t)
  const cast=attack?ease((1-cos(t))/2):0
  const gather=attack?pulse(t,Math.PI*.5,Math.PI*.5):0
  const burst=attack?pulse(t,Math.PI,Math.PI*.55):0
  const reach=RAIDER_STRIDE.u6/(4*scales.u6)

  const sway=walk?.027*sin(t):.01*breath
  const hipY=(walk?.6-.013*cos(2*t):.605+.005*breath)-.035*gather+.036*burst
  const hips=[sway,hipY,-.025+.035*burst]
  const feet=sides.map(side=>walk?walkFoot(side,t,reach,.06,.09):
    foot([side*.115,0,side*(-.055-.05*cast)],0,side*.27))
  const pelvis=frame(hips,0,walk?-.1*cos(t):0,walk?.045*sin(t):0)

  // Bare, clawed feet emerge from bound shins beneath the robe.
  sides.forEach((side,i)=>{
    const {pose,ankle}=feet[i]
    tube((r,k)=>k%2?strap:'#493438',[ankle,add(mix(ankle,hips,.42),[side*.045,0,.03])],[.044,.062],5)
    place(pose)
    skin((r,k)=>k===3||k===4?coal:k===1?flesh:bruise,[
      [[.05,.01,.068],[.032,.056,.056],[-.032,.056,.056],[-.05,.01,.068],[0,0,.066]],
      [[.033,.012,-.055],[.026,.09,-.04],[-.026,.09,-.04],[-.033,.012,-.055],[0,0,-.055]]],'<>')
    for(let q=-1;q<=1;q++)tube(marrow,[[q*.03,.026,.052],[q*.041,.004,.137-.018*abs(q)]],[.022,0],3)
    place(null)
  })

  // Full robe. The cloth is pushed by each leg and gathers in deep pleats.
  const turn=14,rows=[.075,.27,.47,.655]
  const legZ=side=>feet[side<0?0:1].z
  const robe=rows.map((y,r)=>Array.from({length:turn},(_,k)=>{
    const a=tau*(k+.5)/turn,x=cos(a),z=sin(a),low=(3-r)/3
    const fold=1+(k%2?-.1:.08)*(low*.8+.12)
    const leg=lerp(legZ(-1),legZ(1),ease((x+1)/2))
    const push=z>0?max(0,leg):min(0,leg)
    const wave=(walk?.02:.007)*sin(t-k*.9)*low
    const p=pelvis([x*lerp(.137,.245,low**.8)*fold,0,z*lerp(.112,.195,low**.8)*fold])
    const hem=r?0:[.02,-.035,.035,-.015,.03,-.04,.025,-.025,.045,-.03,.015,-.045,.035,-.02][k]
    return [p[0]+wave,y+(hipY-.6)*(1-low)+hem,p[2]+push*low*.85-low*(walk?.022:.008)]
  }))
  skin((r,k)=>[['#5f4157','#452e42'],['#694960','#4d344a'],['#66465e','#4a3247']][r][k%2],robe)
  skin(pitchBlack,[robe[1],robe[0]])

  // The hunched spine is rotated with the shoulders, not simply shifted.
  const lean=lerp(walk?.43:.38,.2,burst)+.1*gather
  const chest=frame(add(hips,[0,.03,0]),lean,walk?.1*cos(t-.2):-.12*gather+.1*burst,walk?-.035*sin(t):0)
  const rise=.008*breath
  place(chest)
  body((r,k)=>k<3?(r===1?aubergine:plum):k%2?char:wine,[[-.045,.142,.116],[.1,.137,.117,.004],
    [.265+rise,.182,.143,-.02],[.385+rise,.16,.125,-.032],[.485+rise,.085,.082,.024]],8,'>')
  body((r,k)=>k%2?strap:'#6f4d3d',[[-.005,.149,.124,.002],[.05,.147,.124,.002]])
  place(null)

  // Two bone-weighted prayer strips fall from the collar across the belt.
  const drape=y=>{
    const r=y<rows[1]?0:y<rows[2]?1:2,k=(y-rows[r])/(rows[r+1]-rows[r])
    return max(...[2,3,4].map(c=>lerp(robe[r][c][2],robe[r+1][c][2],k)))
  }
  for(const side of sides){
    const strip=[.17,.27,.62].map((y,r)=>{
      const low=(.62-y)/.45
      return [1,-1].map(c=>{
        return [side*lerp(.047,.067,low)+c*.032+sway*(1-low),y+(hipY-.6)*(1-low)-(r?0:c*side*.025),
          drape(y)+.012]
      })
    })
    strip.push([1,-1].map(c=>chest([side*.066+c*.029,.29+rise,.122])))
    cloth((r,c)=>r===0?marrow:r===1?rust:clay,dried,strip)
  }

  // Overlapping crow feathers make a broad, broken shoulder line.
  place(chest)
  for(const tier of [0,1]){
    const count=tier?8:11
    for(let i=0;i<count;i++){
      const a=(tier?-26:-38)+(tier?232:256)*i/(count-1),q=-a*tau/360
      const x=cos(q),z=sin(q),back=max(0,-z)
      const lift=(walk?.016*sin(t*2-i*.8):.008*sin(t-i*.6))+.055*burst
      const root=[x*(tier?.085:.13),(tier?.475:.41)+rise,z*(tier?.08:.115)-.012]
      const length=(tier?.17:.225)+(i%3===1?.045:0)+back*.045
      const tip=[x*(root[0]?(tier?.1:.13)+length*.84:0),root[1]-length*(tier?.42:.72)+lift,z*((tier?.09:.125)+length*.68)-.018]
      const pale=tier&&i%3===1
      leaf(pale?heather:tier?aubergine:i%2?dusk:slate,pale?aubergine:tier?plum:i%2?slate:char,
        root,tip,tier?.058:.064,.024,[x*.5,1,z*.5],coal)
    }
  }

  // A draped cowl, open around an old stag skull.
  const nod=walk?.035*cos(2*t-.4):.03*breath+.12*gather-.3*burst
  const head=inside(chest,frame([0,.475+rise,.075],-lean*.62+nod,walk?-.08*cos(t):.05*sin(t)*(attack?0:1)))
  place(head)
  const cowl=(w,h,low,z,y=0)=>Array.from({length:7},(_,k)=>{
    const a=tau*(k/7+.25/7)+.0,s=sin(a)
    return [w*cos(a),y+.095+(s>0?h:low)*s,z+.028*s]
  })
  skin((r,k)=>r===0?heather:(k<2||k>5)?(r===1?plum:wine):r===1?wine:coal,[
    cowl(.074,.088,.08,.045),cowl(.102,.12,.115,.04),cowl(.122,.142,.14,-.035),cowl(.08,.095,.1,-.125,-.012),[[0,.052,-.182]]])
  skin(pitchBlack,[cowl(.074,.088,.08,-.004),cowl(.074,.088,.08,.045)],'<')
  place(inside(head,frame([0,0,-.03])))
  // Skull contours follow the nasal bone; the brow is wider than the muzzle.
  const skull=[[.026,.026,.018,.24],[.037,.044,.03,.214],[.045,.074,.038,.148],[.081,.116,.047,.09],[.077,.112,.054,.05]]
  skin((r,k)=>k<2?(r?ivory:'#6d544a'):k===2||k===5?(r===2?marrow:bone):'#80685a',
    skull.map(([w,y,h,z])=>Array.from({length:6},(_,k)=>{
      const a=tau*(k+.5)/6
      return [w*cos(a),y+h*sin(a),z]
    })),'<>')
  for(const side of sides){
    // Dark sockets, with only a narrow ember in each.
    const o=[[.034,.144,.108],[.069,.133,.098],[.066,.101,.112],[.043,.099,.14]].map(([x,y,z])=>[side*(x+.004),y+.004,z+.007])
    const face=(p,q,r,c)=>side>0?b.tri(p,r,q,c):b.tri(p,q,r,c)
    face(o[0],o[1],o[2],pitchBlack);face(o[0],o[2],o[3],pitchBlack)
    const e=o.map(p=>add(p,[side*.004,0,.004]))
    face(mix(e[0],e[3],.35),mix(e[1],e[2],.42),mix(e[2],e[3],.4),burst>.3?glow:ember)
    // Splayed antlers rise and sweep back. One is broken from an old fight.
    const root=[side*.05,.148,.068]
    const whole=side<0
    const beam=[root,[side*.128,.222,.026],[side*.232,.29,.002],[side*.276,.41,.034]]
    if(whole)beam.push([side*.232,.535,.092])
    tube((r,k)=>r===3?ivory:r===2?bone:k%2?marrow:'#806658',beam,
      whole?[.025,.022,.019,.014,0]:[.025,.022,.019,.0145],4,whole?'':'>')
    const tine=(at,mid,tip)=>tube((r)=>r?ivory:bone,[at,mid,tip],[.016,.011,0],3)
    tine(beam[1],[side*.13,.288,.088],[side*.108,.358,.112])
    tine(beam[2],[side*.302,.322,-.052],[side*.36,.395,-.074])
    if(whole)tine(beam[3],[side*.332,.462,.012],[side*.356,.542,.016])
  }
  place(null)

  // Crooked root staff. Its free ember cage hangs like a pendulum.
  const plant=walk?.04*max(0,-sin(t))+.012*cos(t)**2:0
  const grip=[-.29-.018*burst+sway*.5,.64+plant+.012*breath+.02*gather+.13*burst,
    .19+(walk?.05*cos(t):0)-.07*gather+.115*burst]
  const staff=frame(grip,(walk?-.17*cos(t):.02*breath)-.2*gather+.3*burst,0,.035-.05*burst)
  place(staff)
  const shaft=[[.012,-.61,-.012],[-.012,-.31,.008],[.004,0,0],[-.014,.27,-.012],[.012,.475,-.012],
    [-.045,.625,-.03],[-.018,.735,.02],[.055,.745,.095],[.085,.665,.13]]
  tube((r,k)=>r===2?(k%2?rust:dried):r>5?(k%2?tan:marrow):k%2?strap:k===2?tan:'#493438',shaft,
    [.014,.021,.023,.027,.033,.034,.029,.02,0],5)
  // Split roots brace the crook and hold a few bound feathers.
  tube((r)=>r?marrow:strap,[shaft[4],[.085,.565,-.05],[.108,.675,-.058]],[.024,.017,0],4)
  tube((r)=>r?marrow:strap,[shaft[5],[-.118,.715,-.075],[-.105,.8,-.058]],[.024,.015,0],4)
  leaf(clay,rust,[-.012,.42,.018],[-.066,.255,.055],.031,.012,[0,0,1])
  leaf(ivory,marrow,[.006,.42,.018],[.034,.225,.046],.027,.012,[0,0,1])
  place(null)
  const hook=staff([.074,.69,.122])
  const swing=(walk?.24*sin(t-.65):.07*sin(t-.5))+.32*gather-.5*burst
  place(frame(hook,swing,0,walk?.09*cos(t):0))
  tube(iron,[[0,-.075,0],[0,.012,0]],[.0065,.0065],3)
  const hot=1+.28*burst
  body((r,k)=>r===1?(k%2?ember:glow):r===0?iron:edge,[[-.202,.018,.018],[-.166,.045,.045],
    [-.112,.043*hot,.043*hot],[-.066,.016,.016]],6,'<>')
  for(let i=0;i<3;i++){
    const a=tau*(i+.5)/3,x=cos(a),z=sin(a)
    tube(coal,[[x*.05,-.176,z*.05],[x*.054*hot,-.137,z*.054*hot],[x*.045,-.098,z*.045]],[.0085,.0085,.0085],3)
  }
  place(null)

  // Wide sleeves frame thin forearms. The free hand opens at the peak.
  const free=walk?[.262+sway,.545+.018*cos(2*t),.13-.085*cos(t)]:
    mix(mix([.262,.55+.008*breath,.15],[.235,.62,.2],gather),[.31,1.1,.33],burst)
  for(const side of sides){
    const shoulder=chest([side*.158,.34+rise,-.012])
    const wrist=side<0?staff([-.024,-.012,-.055]):free
    const elbow=joint(shoulder,wrist,.23,.235,[side*.85,-.65,-.55])
    const mouth=mix(elbow,wrist,.6),droop=add(mouth,[0,-.032,-.012])
    tube((r,k)=>r===0?(k%2?wine:plum):k%2?plum:r===1?aubergine:heather,
      [chest([side*.1,.36+rise,-.015]),mix(shoulder,elbow,.5),elbow,droop],[[.076,.08],[.069,.072],[.061,.066],[.084,.102]],6,'',[0,0,1])
    tube('#35222f',[droop,elbow],[[.088,.1],.045],6,'',[0,0,1])
    tube((r,k)=>r?bruise:flesh,[elbow,mix(elbow,wrist,.62),wrist],[.034,.034,.022],5,'',[0,0,1])
    const fore=unit(sub(wrist,elbow))
    const along=side<0?[.55,.05,.85]:mix(fore,[0,.92,.4],burst*.8)
    const palm=side<0?[1,0,-.45]:mix([-.7,-.35,.1],[-.1,-.2,1],burst)
    const d=unit(along),n=unit(add(palm,d,-dot(palm,d))),s=cross(n,d)
    const base=add(wrist,d,.045)
    tube((r,k)=>k%2?flesh:bruise,[wrist,base],[[.022,.018],[.037,.019]],4,'>',s)
    const open=side<0?0:lerp(.35,1,burst)
    for(let q=-1;q<=1;q++){
      const from=add(base,s,q*.025),knuckle=add(add(from,add(d,s,q*.38*open),.045),n,.012*(1-open))
      tube((r)=>r?ivory:flesh,[from,knuckle,add(add(knuckle,add(d,s,q*.25*open),.018+.034*open),n,.044*(1-open*.55))],[.0145,.0125,0],3)
    }
    const thumb=add(add(wrist,s,.024*(side<0?-1:-1)),d,.018)
    tube(ivory,[thumb,add(add(add(thumb,s,-.04*(.4+open)),d,.024),n,.028)],[.015,0],3)
  }
}

export function raider(model,id,t,action='walk') {
  const phase=((t%tau)+tau)%tau
  const b=brushes(model)
  if(id==='u5')hunter(b,model,phase,action)
  else shaman(b,model,phase,action)
  model.transform(null)
  return scales[id]
}
