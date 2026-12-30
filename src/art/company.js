import * as T from 'three'

// All characters face +Z. The pose is baked into a single vertex-coloured mesh
// so a crowd of walkers at the same point in their stride can be instanced.
const tau = 2*Math.PI
const sides = [-1,1]
const {sin,cos,max,abs} = Math
const ink='#202031', boot='#402f2c', leather='#784632', oak='#98552c', end='#dc9b55'
const steel='#9aabb4', bright='#deded2', brass='#ce9542', flax='#e4c68e', skin='#bd7d57'
const blue='#23446c', navy='#132947', red='#943835', wine='#59304c', vine='#34523e'
const ash='#37273c', plum='#55364e', mauve='#875671', coal='#241f2e', ember='#ff8c55'
const horn='#d6be9a', tine='#957267', ruff='#ab7671', hide='#65515d'
const palette = new Map()

function sculpt() {
  const vertices=[], colors=[]
  let pose=null
  function tri(a,b,c,color) {
    let p=palette.get(color)
    if(!p){p=new T.Color(color);palette.set(color,p)}
    if(pose)vertices.push(...pose(...a),...pose(...b),...pose(...c))
    else vertices.push(...a,...b,...c)
    for(let i=0;i<3;i++)colors.push(p.r,p.g,p.b)
  }
  // Join two contour rings. The contour at a tapered end can be one point.
  function join(a,b,color) {
    let n=max(a.length,b.length)
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      if(a.length!==1)tri(a[i],b[i]||b[0],a[j],color)
      if(b.length!==1)tri(a[j]||a[0],b[i],b[j],color)
    }
  }
  function cap(a,color,top) {
    for(let i=2;i<a.length;i++){
      if(top)tri(a[0],a[i],a[i-1],color)
      else tri(a[0],a[i-1],a[i],color)
    }
  }
  // A section is [height, half-width, half-depth, centre X, centre Z].
  function shape(color,sections,n=6) {
    let previous
    for(const [y,w,d=w,x=0,z=0] of sections){
      const points=[]
      for(let j=0;j<(w? n:1);j++){
        const angle=tau*(j+.5)/n
        points.push([x+w*cos(angle),y,z+d*sin(angle)])
      }
      if(previous)join(previous,points,color)
      else cap(points,color,false)
      previous=points
    }
    cap(previous,color,true)
  }
  function block(color,x,y,z,w,h,d){
    shape(color,[[y-h/2,w/Math.SQRT2,d/Math.SQRT2,x,z],[y+h/2,w/Math.SQRT2,d/Math.SQRT2,x,z]],4)
  }
  // Arbitrarily angled limb, shaft or tapered horn.
  function rod(color,a,b,ra,rb=ra,n=4,cut=color) {
    const axis=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
    const x=new T.Vector3(abs(axis.x)<.91?1:0,0,abs(axis.x)<.91?0:1)
    const z=x.clone().cross(axis).normalize()
    x.copy(axis).cross(z)
    const ring=(p,r)=>{
      if(!r)return [p]
      const result=[]
      for(let i=0;i<n;i++){
        const ang=tau*(i+.5)/n, u=cos(ang)*r, v=sin(ang)*r
        result.push([p[0]+x.x*u+z.x*v,p[1]+x.y*u+z.y*v,p[2]+x.z*u+z.z*v])
      }
      return result
    }
    const lower=ring(a,ra),upper=ring(b,rb)
    join(lower,upper,color)
    cap(lower,cut,false);cap(upper,cut,true)
  }
  function finish(id,scale) {
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geometry.scale(scale,scale,scale)
    geometry.computeVertexNormals()
    const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,flatShading:true}))
    mesh.castShadow=mesh.receiveShadow=true
    const group=new T.Group()
    group.name=id
    group.add(mesh)
    return group
  }
  return {shape,rod,tri,block,finish,transform(fn){pose=fn}}
}

// During stance the planted boot travels backwards by the exact distance
// that the body advances. One cycle includes both steps.
const humanScale=.566
export const WALK_STRIDE=.58
function walkingLeg(model,side,t,rise,shift) {
  const {rod,block,transform}=model
  const step=((t/tau+(side<0?.5:0))%1+1)%1
  const swing=max(0,step*2-1)
  const reach=WALK_STRIDE/(humanScale*4)
  const z=reach*(step<=.5?1-4*step:-cos(Math.PI*swing))
  // Roll from heel to toe, then lift just enough to clear the ground.
  const heel=max(0,1-step*8)
  const toe=max(0,1-abs(step-.5)*8)
  const pitch=step<=.5?.31*toe-.13*heel:.31*cos(swing*Math.PI)+.18*swing
  const lift=.046*sin(Math.PI*swing)
  const pivot=pitch>0?.108:-.05
  const ankleY=.062*cos(pitch)+pivot*sin(pitch)+lift
  const ankleZ=z+pivot*(1-cos(pitch))+.062*sin(pitch)
  const x=side*.074
  const ankle=[x,ankleY,ankleZ]
  // Solve the two leg segments in the sagittal plane to let the knee
  // absorb the weight transfer without sliding the foot.
  const hip=[x+shift,.444+rise,side*.026*cos(t)]
  const dy=hip[1]-ankleY,dz=ankleZ-hip[2]
  const span=Math.hypot(dy,dz)
  const bend=Math.sqrt(max(0,.214**2-(span*.5)**2))/span
  const knee=[x+shift*.5,ankleY+dy*.5+dz*bend,hip[2]+dz*.5+dy*bend]
  rod('#403a3c',hip,knee,.088,.067,5)
  rod(boot,knee,ankle,.069,.058,5)
  transform((px,py,pz)=>[px+x,lift+py*cos(pitch)-(pz-pivot)*sin(pitch),
    z+pivot+py*sin(pitch)+(pz-pivot)*cos(pitch)])
  block(boot,0,.043,.029,.101,.086,.158)
  transform(null)
}

function human(model,id,t) {
  const {shape,rod,block,tri}=model
  const porter=['u0','ore','sack'].includes(id)
  const builder=id==='builder'
  const walking=porter||builder||id==='villager'
  const swing=builder?.5+.5*cos(t):0
  const knight=id==='u1', mage=id==='u2', ranger=id==='u3', hunter=id==='u5', shaman=id==='u6'
  const foe=hunter||shaman
  const robe=mage||shaman
  const cloth=mage?blue:knight?navy:ranger?vine:foe?plum:'#b4773c'
  const sleeve=walking?'#e5d3af':knight?steel:cloth
  const glove=knight?steel:foe?'#8b6266':walking?skin:boot
  const s=sin(t), turn=walking?0:.012*s
  const h=builder?-.048*swing:walking?-(porter?.011:.017)*cos(2*t-.38):(hunter?.027:.011)*cos(2*t)
  const lean=builder?.042+.084*swing:porter?.037:hunter?.105:shaman?.045:.014
  const feet=robe?.095:.165
  if(walking){
    const shift=builder?0:.022*sin(t+.1)
    for(const side of sides)walkingLeg(model,side,builder?Math.PI*.5:t,h,shift)
    const yaw=(porter?.036:.084)*cos(t-.19),roll=(porter?.014:.025)*sin(t-.21)
    model.transform((x,y,z)=>{
      // Counter-rotate shoulders against the hips. The hands share the
      // transform of the load so their grip remains steady.
      const upper=Math.min(1,max(0,(y-.44)*4.5))
      const head=Math.min(1,max(0,(y-.79)*6))
      const weight=1-.66*head
      const theta=weight*(upper*yaw-(1-upper)*.098*cos(t))
      return [x*cos(theta)+z*sin(theta)+shift*weight,
        y+roll*x*upper-.35*h*head,z*cos(theta)-x*sin(theta)]
    })
  }else for(const side of sides){
    const x=side*.09,z=side*feet*s,lift=.085*max(side*cos(t),0)
    const knee=[x,.235+h+lift*.52,z*.5+lift]
    const ankle=[x,.064+lift,z]
    rod(foe?ash:'#403a3c',[x,.45+h,0],knee,.09,.069)
    rod(knight?steel:boot,knee,ankle,.079,.061)
    block(boot,x,.049+lift,z+.026,.11,.098,.16)
  }
  if(!walking){
    const wave=(foe?.066:.026)*sin(t+.8)
    shape(shaman?'#723d5c':hunter?hide:knight?blue:mage?'#1b365c':'#203b37',[
      [h+(ranger||hunter?.29:.12),.272,.074,wave,foe?-.316+wave:-.245+wave],
      [.48+h,.218,.072,turn,-.151],[.765+h,.185,.071,0,-.057]],7)
    if(foe)for(let side of sides){
      rod(shaman?mauve:ash,[side*.137,.61+h,-.116],[side*.303+wave,(shaman?.075:.208)+h,-.42+wave],.086,0)
    }
  }
  shape(cloth,[[h+(robe?.065:.36),robe?.245:.194,robe?.204:.145,turn,-.014],
    [.523+h,.153,.12,0,lean*.52],[.71+h,.222,.142,0,lean],
    [.779+h,.132,.094,0,lean]],7)
  shape(boot,[[.489+h,.18,.134,0,lean*.5],[.548+h,.18,.134,0,lean*.5]])
  block(brass,.005,.518+h,lean*.5+.136,.071,.056,.02)
  if(walking)block(leather,-.157,.46+h,.063,.079,.122,.084)
  if(robe||ranger||knight){
    shape(shaman?mauve:ranger?'#598052':knight?steel:'#356691',
      [[.667+h,.276,.18,0,lean],[.755+h,.22,.152,0,lean],[.8+h,.129,.115,0,lean]])
  }
  const head=.858+h
  const faceZ=.032+lean
  function eyes(z){
    for(const side of sides){
      const a=[side*.022,head+.021,z], b=[side*.077,head+.024,z-.025]
      const c=[side*.027,head,z],d=[side*.069,head+.003,z-.017]
      if(side===1){tri(a,c,b,boot);tri(b,c,d,boot)}
      else {tri(a,b,c,boot);tri(b,d,c,boot)}
    }
  }
  if(foe||mage||ranger){
    const hood=mage?'#255182':ranger?'#3e6549':ash
    shape(hood,[[head-.109,.17,.157,0,lean],[head+.016,.176,.181,0,lean],
      [head+.133,.111,.126,0,lean-.042],[head+.178,0,0,0,lean-.18]],7)
    shape(foe?coal:skin,[[head-.078,.083,.061,0,faceZ+.096],
      [head+.065,.13,.082,0,faceZ+.088]],6)
    if(!foe)eyes(faceZ+.166)
    if(mage){
      shape(bright,[[head-.203,0,0,.015,faceZ+.175],[head-.056,.108,.051,0,faceZ+.138],
        [head-.022,.092,.043,0,faceZ+.135]])
      rod(brass,[0,.677+h,lean+.171],[0,.709+h,lean+.171],.043,.044,6)
    }
    if(ranger)for(let side of sides)
      rod('#a64626',[side*.115,head+.044,faceZ+.085],[side*.14,head-.193,faceZ+.112],.053,.012,5)
    if(shaman)shape(horn,[[head-.12,0,0,0,faceZ+.219],[head-.017,.095,.044,0,faceZ+.165],
      [head+.082,.053,.024,0,faceZ+.156]],5)
    if(foe)for(let side of sides){
      block(ember,side*.068,head+.012,faceZ+.159,.057,.034,.031)
      if(shaman){
        // Broken tines, swept back to leave the staff readable from above.
        const fork=[side*.281,head+.158,-.067]
        rod(tine,[side*.103,head+.051,.074],fork,.06,.041)
        rod(horn,fork,[side*.35,head+.317,-.193],.042,0)
        rod(horn,fork,[side*.205,head+.307,-.106],.034,0)
        rod('#ad8c79',[side*.203,head+.106,.008],[side*.236,head+.242,.089],.029,0)
        rod(ruff,[side*.139,.75+h,lean],[side*.289,.571+h,lean-.058],.103,0)
      }else{
        rod('#84524f',[side*.142,.706+h,.098],[side*.311,.558+h,.037],.12,0)
      }
    }
  }else if(knight){
    shape(steel,[[head-.095,.138,.139,0,faceZ],[head+.08,.167,.157,0,faceZ],
      [head+.162,.069,.069,0,faceZ]],8)
    block(ink,0,head+.02,faceZ+.149,.21,.053,.025)
    block(bright,0,head+.01,faceZ+.166,.033,.139,.021)
    rod(red,[0,head+.128,faceZ],[0,head+.187,-.076],.046,.071)
    rod(red,[0,head+.187,-.076],[0,head+.09,-.204],.071,.012)
  }else{
    shape(skin,[[head-.081,.092,.092,0,faceZ+.018],[head+.064,.13,.126,0,faceZ+.014]])
    shape(boot,[[head-.038,.117,.093,0,lean-.022],[head+.064,.128,.113,0,lean-.009]])
    shape('#d9a558',[[head+.023,.255,.25,0,faceZ],[head+.049,.235,.231,0,faceZ]],9)
    shape('#e1b869',[[head+.025,.154,.17,0,faceZ],[head+.109,.119,.115,0,lean],
      [head+.143,.055,.06,0,lean-.005]],7)
    eyes(faceZ+.139)
  }
  // Arms are posed around the handles and loads, with a free arm counter-
  // swinging the stride whenever possible.
  for(const side of sides){
    const shoulder=[side*.186,.698+h,lean]
    const elbow=[side*.242,.549+h,lean-.075*side*s]
    let grip=[side*.241,.42+h,lean+.074-.142*side*s]
    if(builder){
      if(side===1){
        // Draw the hammer back, then drive it through the work plane.
        const a=swing*2.18-.38
        elbow[1]=.722-swing*.19;elbow[2]=lean+.085
        grip=[.239,.87-swing*.38,lean+.202+swing*.116]
        const shaft=q=>[grip[0],grip[1]+q*cos(a),grip[2]+q*sin(a)]
        rod(oak,shaft(-.081),shaft(.392),.032,.028,6)
        const [x,y,z]=shaft(.348)
        const head=q=>[x,y-q*sin(a),z+q*cos(a)]
        rod(steel,head(-.116),head(.104),.061,.071,5)
        rod(bright,head(.104),head(.127),.071,.075,5)
      }else{
        elbow[2]=.035
        grip=[-.177,.456+h,.283]
      }
    }else if(id==='villager'){
      const swing=-side*cos(t-.24)
      elbow[0]=side*.21
      elbow[1]=.536+h+.018*swing*swing
      elbow[2]=lean-.03+.053*swing
      grip=[side*.216,.399+h+.024*swing*swing+.012*swing,lean+.031+.113*swing]
    }else if(id==='u0'){
      elbow[1]=.573+h
      elbow[2]=.135-.014*side*s
      grip=[side*.254,.699+h,.342]
    }else if(porter){
      elbow[1]=.546+h
      elbow[2]=.152-.009*side*s
      grip=[side*.161,.56+h,.311]
    }else if(robe&&side===1){
      grip=shaman?[.399,.598+h,.193+.064*sin(t)]:[.317,.598+h,.167]
    }else if(knight){
      grip=[side*.28,(side<0?.55:.48)+h,.22-.05*side*s]
    }else if(ranger&&side===1){
      grip=[.323,.59+h,.176]
    }else if(hunter)grip=[side*.124,.599+h,.33+side*.09]
    rod(sleeve,shoulder,elbow,.092,.069)
    rod(walking?skin:knight?steel:cloth,elbow,grip,.063,.051)
    block(glove,...grip,.094,.101,.093)
    const [x,y,z]=grip
    if(knight&&side===-1){
      const base=[x-.049,y+.083,z+.02]
      rod(boot,[x+.029,y-.046,z-.01],base,.03)
      rod(brass,[x-.139,y+.036,z+.02],[x+.051,y+.13,z+.02],.032)
      rod(bright,base,[x-.27,y+.488,z+.1],.068,.041)
      rod(steel,[x-.27,y+.488,z+.1],[x-.331,y+.602,z+.12],.041,0)
    }else if(knight){
      const shield=(material,size,offset)=>shape(material,[
        [y-.277*size,0,0,x,z+offset],[y-.071*size,.219*size,.046,x,z+offset],
        [y+.204*size,.219*size,.046,x,z+offset],[y+.241*size,.159*size,.042,x,z+offset]])
      shield(brass,1,.079);shield(blue,.86,.098)
      block(flax,x,y+.028,z+.144,.047,.297,.024)
    }
    if(robe&&side===1){
      const top=[x-.039,y+.57,z-.041]
      rod(shaman?coal:oak,[x+.036,.036,z+.01],top,.029,.023,5)
      rod(shaman?ash:oak,top,[x+.059,y+.656,z-.035],.031,.016)
      rod(shaman?ash:oak,[x-.031,y+.49,z-.04],[x-.123,y+.633,z-.103],.027,.008)
      rod(shaman?mauve:brass,[x-.032,y+.48,z-.036],[x-.039,y+.543,z-.04],.039,.039,5)
    }
    if(ranger&&side===1){
      for(const dir of sides){
        const mid=[x+.03,y+dir*.27,z-.04],tip=[x-.048,y+dir*.455,z-.249]
        rod(oak,grip,mid,.026,.021)
        rod(end,mid,tip,.021,.009)
      }
      rod(flax,[x-.048,y-.455,z-.249],[x-.048,y+.455,z-.249],.006,.006,3)
      rod(leather,[-.032,.456+h,-.207],[-.245,.905+h,-.175],.084,.093,6)
      for(let i=-1;i<=1;i++)
        rod(end,[-.24+i*.038,.87+h,-.18],[-.317+i*.042,1.028+h,-.17],.017)
    }
  }
  if(id==='u0'){
    // The crosswise timber clears the chest and the walking feet.
    block(oak,0,.716+h,.262,1.137,.147,.128)
    block('#c37b39',0,.773+h,.262,1.137,.045,.132)
    for(const side of sides)block(end,side*.572,.716+h,.262,.01,.147,.128)
  }else if(id==='sack'){
    shape(flax,[[.443+h,.131,.119,0,.289],[.57+h,.192,.185,0,.299],
      [.716+h,.135,.126,0,.3],[.778+h,.041,.047,0,.303],[.848+h,.078,.08,0,.307]],7)
  }else if(id==='ore'){
    shape(oak,[[.426+h,.169,.123,0,.311],[.651+h,.223,.161,0,.304]])
    shape(boot,[[.612+h,.226,.165,0,.304],[.649+h,.231,.174,0,.304]])
    for(let i=-1;i<=1;i++)shape(i?'#554b54':'#9e6a4d',[
      [.639+h,.099,.104,i*.108,.298],[.724+h-(i?.019:0),.045,.064,i*.111,.276]],5)
  }else if(hunter){
    rod(leather,[-.117,.601+h,.168],[.157,.61+h,.56],.054,.034)
    for(const side of sides){
      const limb=[.07+side*.314,.647+h,.421-side*.193]
      rod(tine,[.105,.64+h,.501],limb,.041,.013)
      rod(flax,limb,[-.047,.647+h,.284],.006,.006,3)
    }
    rod('#c89766',[-.047,.662+h,.284],[.197,.662+h,.61],.014)
    rod(steel,[.182,.662+h,.585],[.24,.662+h,.67],.043,0)
    rod(boot,[-.051,.496+h,-.189],[-.234,.854+h,-.143],.093,.108,6)
    for(let j=0;j<3;j++){
      const x=-.263+j*.056
      rod(tine,[x,.834+h,-.143],[x-.094,1.012+h,-.138],.012,.013,3)
      rod(ruff,[x-.066,.964+h,-.138],[x-.134,1.065+h,-.138],.011,.035,3)
    }
  }
  return walking?humanScale:foe?.643:.732
}

function wolf({shape,rod,block},t) {
  const h=.037*cos(t*2), shift=.034*sin(t)
  const head=.654+h+.032*cos(t)
  shape(hide,[[.326+h,.135,.277,0,-.006],[.526+h,.226,.475,0,0],
    [.741+h,.159,.305,0,.104],[.801+h,.062,.114,0,.187]],7)
  shape(ash,[[.471+h,.145,.313],[.661+h,.228,.43,shift,-.046],
    [.758+h,.106,.35,shift,0]],6)
  rod('#99746d',[0,.39+h,.261],[0,head-.125,.517],.146,.116,6)
  rod(plum,[0,.649+h,.152],[0,head,.546],.265,.169,7)
  for(let i=0;i<3;i++){
    let z=.434-.19*i
    rod(i?hide:mauve,[0,.745+h,z],[shift,.928+h-.035*i,z-.213],.117,0)
  }
  shape('#493147',[[head-.171,.119,.116,0,.588],[head+.061,.19,.186,0,.558],
    [head+.14,.112,.1,0,.556]])
  rod('#b2897b',[0,head-.122,.61],[0,head-.19,.815],.091,.063,5)
  rod(ash,[0,head-.026,.614],[0,head-.108,.846],.125,.079,5)
  rod(coal,[0,head-.089,.811],[0,head-.112,.877],.077,.057,5)
  for(const side of sides){
    rod(ash,[side*.107,head+.055,.57],[side*.174,head+.284,.478],.108,0)
    rod(mauve,[side*.102,head+.099,.624],[side*.17,head+.241,.517],.046,0)
    rod(ruff,[side*.097,head-.06,.611],[side*.207,head-.176,.439],.098,0)
    rod(plum,[side*.136,head-.012,.435],[side*.305,head-.152,.205],.138,0)
    rod('#82555b',[side*.049,head+.068,.703],[side*.151,head+.064,.621],.043,.05)
    rod(ember,[side*.064,head+.016,.712],[side*.138,head+.051,.675],.024,.019)
    rod(horn,[side*.067,head-.137,.765],[side*.067,head-.233,.789],.023,0)
    for(const front of sides){
      const gait=t+(front<0?.34:0),swing=side*front*sin(gait)
      const lift=.158*max(0,side*front*cos(gait))
      const knee=[side*.154,.312+lift*.57,.21*front+.082*swing]
      const hock=[side*.15,.175+lift,.319*front+.18*swing-.081]
      const paw=[side*.15,.049+lift,.345*front+.23*swing]
      rod(hide,[side*.126,.568+h,.301*front],knee,.132,.075,5)
      rod(ash,knee,hock,.071,.059)
      rod('#825e60',hock,paw,.059,.041)
      rod(coal,paw,[paw[0],paw[1]-.004,paw[2]+.107],.068,.059)
    }
  }
  const tail=[.12*sin(t-.45),.429+h,-.628],tip=[.194*sin(t-1),.363+.097*cos(t),-.832]
  rod(hide,[shift,.629+h,-.273],tail,.1,.136,5)
  rod(ash,tail,tip,.136,.084,5)
  rod(ruff,tip,[.203*sin(t-1.47),.408+.1*cos(t-.46),-.979],.084,0,5)
  return .51
}

function heavy({shape,rod,block},id,t) {
  const titan=id==='u10',golem=id==='golem',brute=id==='u7'
  const rock=titan?'#443842':golem?'#868474':'#684352'
  const shade=titan?'#29212d':golem?'#535352':ash
  const plate=titan?'#67515b':golem?'#a59d83':'#51454e'
  const seam=titan?'#df6134':golem?'#6da4a2':'#a94c3c'
  const h=(brute?.046:.027)*cos(2*t),s=sin(t),scale=titan?1.435:golem?.78:.81
  const sway=sin(t-.35)*.034
  shape(shade,[[.351+h,.228,.186],[.7+h,.352,.219],[.9+h,.315,.223]])
  shape(rock,[[.576+h,.241,.201],[.872+h,.434,.316],[1.051+h,.357,.233]],7)
  shape(plate,[[.861+h,.395,.322],[.976+h,.45,.301],[1.139+h,.175,.202]],7)
  shape(shade,[[.847+h,.164,.163,0,.233],[1.078+h,.219,.207,0,.258],
    [1.193+h,.092,.127,0,.258]],6)
  block(rock,0,.949+h,.377,.301,.157,.143)
  if(!brute)block(seam,0,1.055+h,.448,.21,.048,.041)
  block(plate,0,1.12+h,.401,.371,.084,.123)
  if(titan){
    // The dark basalt shell has split along the spine and above the heart.
    shape(seam,[[.683+h,0,0,0,.266],[.864+h,.29,.077,0,.262],
      [.916+h,.161,.038,0,.263]],4)
    shape(rock,[[.678+h,0,0,0,.291],[.837+h,.173,.072,0,.299],
      [.929+h,.112,.049,0,.261]],4)
  }
  if(brute){
    shape('#86524c',[[.854+h,.118,.084,0,.433],[.987+h,.179,.095,0,.423],
      [1.025+h,.117,.068,0,.405]],5)
    rod(leather,[-.288,.99+h,.228],[.204,.601+h,.216],.072,.054)
  }
  for(const side of sides){
    const lift=.141*max(0,side*cos(t))
    const knee=[side*.204,.257+lift*.61,.078+side*s*.092]
    const foot=[side*.223,.092+lift,.071+side*s*.186]
    rod(shade,[side*.166,.427+h,0],knee,.149,.122,5)
    rod(rock,knee,foot,.142,.096,5)
    shape(shade,[[lift,.154,.185,foot[0],foot[2]],[lift+.156,.141,.147,foot[0],foot[2]-.017]],6)
    const elbow=[side*.573+sway,.655+h,.034-side*s*.096]
    const fist=[side*.615+sway,.39+h+(brute&&side<0?.068*s:0),.177-side*s*.196]
    rod(shade,[side*.367,.935+h,0],elbow,.201,.135,5)
    rod(seam,elbow,fist,.138,.167,5)
    rod(rock,[elbow[0],elbow[1]-.046,elbow[2]],fist,.178,.203,6)
    shape(plate,[[.768+h,.167,.192,side*.432,.013],[.979+h,.259,.255,side*.427,.005],
      [1.142+h,.161,.181,side*.394,-.033]],5)
    shape(shade,[[fist[1]-.144,.103,.133,fist[0],fist[2]+.024],
      [fist[1]-.03,.18,.169,fist[0],fist[2]],[fist[1]+.074,.134,.152,fist[0],fist[2]-.04]],5)
    if(titan){
      const fracture=[side*.433,1.331+h+side*.054,-.177]
      rod(rock,[side*.24,1.013+h,-.075],fracture,.182,.112,5,plate)
      rod(plate,[side*.447,1.059+h,0],[side*.644,1.244+h,-.066],.142,.076)
      rod(seam,[side*.242,1.063+h,.104],[side*.478,1.199+h,-.016],.047,.013)
      rod(plate,[side*.428,.936+h,.166],[side*.672,1.112+h,.183],.119,.054)
      rod(rock,[fist[0],fist[1]-.016,fist[2]+.097],[fist[0]+side*.081,fist[1]-.175,fist[2]+.151],.096,.059,3)
    }
    if(brute){
      block(ember,side*.086,1.054+h,.456,.081,.047,.035)
      const bend=[side*.307,1.188+h,.133]
      rod(tine,[side*.143,1.086+h,.214],bend,.088,.052,5)
      rod(horn,bend,[side*.356,1.241+h,.002],.056,0)
      rod(horn,[side*.108,.908+h,.452],[side*.157,1.047+h,.518],.046,0)
      rod('#714451',[side*.412,1.071+h,-.073],[side*.642,1.067+h,-.245],.154,0)
      if(side===-1){
        const [x,y,z]=fist
        rod(leather,[x,y-.117,z-.111],[x-.16,y+.567,z+.26],.061,.074)
        block(plate,x-.172,y+.599,z+.311,.331,.28,.46)
        block(steel,x-.172,y+.599,z+.32,.355,.311,.134)
      }
    }
  }
  if(golem){
    block(leather,0,.884+h,-.336,.637,.51,.358)
    for(const side of sides)block(oak,side*.209,.884+h,-.336,.06,.566,.402)
    for(let side of sides)rod(end,[-.362,1.15+h,-.34+side*.084],[.362,1.15+h,-.34+side*.084],.108)
  }
  return scale
}

function wyvern({tri,rod,shape,block},t){
  const flap=.53*sin(t),h=-.075*sin(t),tip=.52*sin(t-.47)
  const curl=.143*max(0,cos(t))
  shape(plum,[[.299+h,.079,.192],[.451+h,.199,.433],[.596+h,.121,.33]],6)
  rod('#a05e57',[0,.343+h,.103],[0,.513+h,.509],.112,.088,5)
  rod(ash,[0,.492+h,.146],[0,.629+h,.491],.172,.131,6)
  rod(ruff,[0,.561+h,.474],[0,.507+h,.77],.096,.061,5)
  rod(plum,[0,.659+h,.443],[0,.593+h,.792],.176,.075,6,coal)
  const tail=[.106*sin(t),.346+h,-.638],end=[.217*sin(t-.78),.42+.086*sin(t-.7),-.935]
  rod(ash,[0,.434+h,-.291],tail,.123,.075,5)
  rod(plum,tail,end,.076,.04,5)
  rod(mauve,end,[.338*sin(t-1.36),.5+.163*sin(t-.97),-1.184],.074,0,5)
  for(let i=0;i<5;i++){
    const y=.76+h-i*.053,z=.422-.213*i
    rod(i%2?mauve:plum,[0,y-.137,z],[0,y+.119-i*.022,z-.166],.079,0)
  }
  for(const side of sides){
    const root=[side*.146,.505+h,.166]
    const wrist=[side*(.542-curl*.56),.739+.54*flap,.364+curl]
    const base=[side*.093,.464+h,-.223]
    const wing=[
      [1.261-.187*abs(tip)-curl,.64+tip,.076-curl],
      [1.008-curl,.565+tip,-.026-curl],
      [1.003-curl,.514+tip,-.48-curl],
      [.71-curl,.479+.68*tip,-.329],
      [.617-curl,.412+.62*tip,-.598],
      [.399,.445+.28*flap,-.413],base
    ].map(v=>v===base?v:[v[0]*side,v[1],v[2]])
    rod(coal,root,wrist,.071,.046)
    rod(tine,wrist,[wrist[0]+side*.079,wrist[1]+.072,wrist[2]+.101],.046,0)
    rod(coal,wrist,wing[0],.038,.009)
    const sail=(a,b,c,color)=>{tri(a,b,c,color);tri(a,c,b,color)}
    sail(root,wrist,base,plum)
    for(let i=1;i<wing.length;i++){
      const a=wing[i-1],b=wing[i]
      const fold=[wrist[0]*.4+a[0]*.3+b[0]*.3,wrist[1]*.4+a[1]*.3+b[1]*.3+.041,wrist[2]*.4+a[2]*.3+b[2]*.3]
      sail(wrist,a,fold,i%2?'#a54d54':'#8c4055')
      sail(wrist,fold,b,i%2?'#8d4255':'#743a52')
      sail(a,b,fold,i%2?'#6c324a':'#652c49')
      if(!(i%2))rod(ash,wrist,wing[i],.023,.007,3)
    }
    rod(tine,[side*.101,.675+h,.513],[side*.223,.793+h,.216],.068,0)
    rod(ash,[side*.1,.638+h,.492],[side*.279,.72+h,.35],.073,0)
    rod(ember,[side*.067,.691+h,.666],[side*.13,.724+h,.565],.027,.016)
    rod(horn,[side*.091,.584+h,.67],[side*.109,.474+h,.709],.028,0)
    rod(ash,[side*.112,.411+h,-.085],[side*.234,.171+h,-.399],.074,.043)
    rod(coal,[side*.234,.171+h,-.399],[side*.245,.153+h,-.232],.044,0)
  }
  return .66
}

function burrower({rod,shape,block},t){
  const h=.018*cos(2*t)
  shape(coal,[[.114+h,.191,.337],[.259+h,.292,.474],[.399+h,.229,.363]],8)
  // The plated tail curls in successive arcs, counterbalancing the pincers.
  let joint=[0,.276+h,-.307]
  for(let i=0;i<5;i++){
    const a=(i+1)*.644, wobble=.066*sin(t-.4*i)
    const next=[wobble,.277+h+.25*(1-cos(a)),-.349-.317*sin(a)]
    rod(i%2?hide:plum,joint,next,.114-i*.009,.086-i*.009,6)
    rod(tine,joint,[joint[0],joint[1]+.021,joint[2]-.041],.094-i*.009,.089-i*.009,5)
    joint=next
  }
  rod(ruff,joint,[joint[0]*1.3,.689+h,-.147],.079,.043,5)
  rod(horn,[joint[0]*1.3,.689+h,-.147],[joint[0]*1.2,.566+h,-.109],.048,0)
  for(let i=-1;i<=1;i++){
    const z=i*.24-.065, y=.481+h-abs(i)*.083
    shape(i===0?'#755267':'#523543',[[.221+h,.338,.199,0,z],[y,.282,.155,0,z],[y+.068,.123,.09,0,z]],6)
    rod(ash,[0,y+.04,z],[0,y+.155,z-.106],.077,0)
    for(let side of sides){
      const offset=t+(side===1?Math.PI:0)+Math.PI*i
      const knee=[side*.403,.238+h,z+.061*sin(offset)]
      rod(ash,[side*.216,.221+h,z],knee,.072,.049)
      rod(coal,knee,[side*.472,.086*max(0,cos(offset)),z+.119*sin(offset)],.061,.016)
    }
  }
  rod(ash,[0,.262+h,.214],[0,.196+h,.543],.224,.112,6)
  for(let side of sides){
    block(ember,side*.106,.299+h,.465,.059,.033,.071)
    const jaw=[side*(.241+.043*sin(t)),.152+h,.566]
    rod(hide,[side*.119,.179+h,.371],jaw,.094,.138,6)
    rod(tine,jaw,[side*.233,.178+h,.698],.136,.069,5)
    rod(horn,[side*.233,.178+h,.698],[side*.084,.196+h,.825],.071,0)
    rod(horn,[side*.173,.168+h,.552],[side*.112,.219+h,.709],.058,0)
  }
  return .75
}

function cart({rod,block},t){
  block(boot,0,.355,-.113,.75,.093,1.09)
  for(const side of sides){
    block(oak,side*.355,.498,-.113,.061,.196,1.108)
    block(end,side*.355,.601,-.113,.061,.036,1.108)
    rod(boot,[side*.316,.33,.124],[side*.249,.449,1.064],.05)
    const x=side*.428
    rod(boot,[x-.047,.283,-.099],[x+.047,.283,-.099],.288,.288,10)
    rod(oak,[x,.283,-.099],[x+side*.053,.283,-.099],.242,.242,10)
    for(let i=0;i<3;i++){
      const a=t+i*Math.PI/3
      const point=s=>[x+side*.055,.283+s*.236*cos(a),-.099+s*.236*sin(a)]
      rod(end,point(-1),point(1),.021)
    }
    rod(steel,[x,.283,-.099],[x+side*.099,.283,-.099],.081,.081,6)
  }
  for(let i=-1;i<=1;i++)rod(oak,[i*.21,.544,-.741],[i*.21,.544,.481],.113,.114,6,end)
  for(let side of sides)rod(leather,[side*.113,.703,-.66],[side*.113,.703,.381],.119,.1,6,end)
  return .53
}

function airship({rod,block,shape},t){
  // A suspended freight barge with a gas bag of sewn canvas panels.
  const sections=[[-.811,.058],[-.541,.313],[-.213,.376],[.254,.369],[.57,.301],[.733,.139],[.771,.019]]
  for(let i=1;i<sections.length;i++){
    const [z0,r0]=sections[i-1], [z1,r1]=sections[i]
    rod([blue,red,flax,'#e9d8a8',flax,red,oak][i],[0,.821,z0],[0,.821,z1],r0,r1,10)
  }
  shape(oak,[[0,.097,.199],[.112,.187,.416],[.242,.201,.432]],8)
  shape(boot,[[.186,.204,.433],[.235,.208,.44]],8)
  block(end,0,.285,.02,.222,.131,.469)
  for(let i of [2,3]){
    const [z,r]=sections[i]
    rod(leather,[0,.821,z-.018],[0,.821,z+.018],r+.01,r+.01,10)
    for(const side of sides)
      rod(boot,[side*.161,.217,z],[side*r,.832,z],.014,.014,3)
  }
  block(blue,0,.882,-.705,.034,.393,.231)
  block(blue,0,.768,-.684,.742,.038,.147)
  rod(boot,[0,.142,-.309],[0,.142,-.489],.036)
  rod(oak,[-.173*cos(t),.142-.173*sin(t),-.469],[.173*cos(t),.142+.173*sin(t),-.469],.032)
  return .906
}

export function company(id,phase=0) {
  const model=sculpt()
  let scale
  switch(id){
    case 'u4':scale=wolf(model,phase);break
    case 'u7':case 'u10':case 'golem':scale=heavy(model,id,phase);break
    case 'u8':scale=wyvern(model,phase);break
    case 'u9':scale=burrower(model,phase);break
    case 'u11':scale=cart(model,phase);break
    case 'sky':scale=airship(model,phase);break
    default:scale=human(model,id,phase)
  }
  return model.finish(id,scale)
}
