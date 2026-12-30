import * as T from 'three'

// A shared family of stone courses, timber joints and folded sheet roofs.
// Each completed building is a single flat-shaded, vertex-coloured mesh.
const dark = 0x3c3029, wood = 0x795036, oak = 0xa77447, pale = 0xcb995d
const slate = 0x28535a, ridge = 0x497675, brick = 0x925039, cloth = 0x983932
const stone = 0xa69582, chalk = 0xdfc699, ash = 0x766d66, soot = 0x454041
const iron = 0x454e53, copper = 0xc48750, glass = 0xffd27a, light = 0xffedac
const water = 0x39bbc0, foam = 0x98ece0, pool = 0x167e85, moss = 0x69773c
const wall = [0xac9b85,0xb8a38b,0x958c82,0xc0ab93]
const cap = [0xd1b88d,0xe1cda6,0xc3b396,0xbca787]
const pine = [0x875537,0x815136,0x99633c,0x71462f,0x9e6c44]
const pi = Math.PI, tau = pi*2, {cos,sin} = Math
const vec = (x,y,z) => new T.Vector3(x,y,z)
const colors = new Map()
const material = new T.MeshLambertMaterial({vertexColors:true})

function kit(level){
  const positions = [], rgb = []
  function tri(a,b,c,paint,tone=1){
    let col = colors.get(paint)
    if(!col){col=new T.Color(paint);colors.set(paint,col)}
    for(const p of [a,b,c]){
      positions.push(...p)
      const gain=tone*(.78+.22*Math.min(1,Math.max(0,p[1]*4)))
      rgb.push(col.r*gain,col.g*gain,col.b*gain)
    }
  }
  function quad(a,b,c,d,paint,tone){
    tri(a,b,c,paint,tone);tri(a,c,d,paint,tone)
  }
  function solid(lower,upper,paint,lid=paint,shade=false){
    const n=lower.length
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      const tint=shade?1+.1*sin(i*8+lower[0][1]*73):1
      quad(lower[i],lower[j],upper[j],upper[i],paint,tint)
      if(i>0&&i<n-1){
        tri(upper[0],upper[i],upper[j],lid)
        tri(lower[0],lower[j],lower[i],paint,.8)
      }
    }
  }
  // timbers may run between arbitrary joints, including diagonal braces
  function beam(a,b,w,paint,d=w){
    const axis=vec(...b).sub(vec(...a)).normalize()
    const u=vec(0,0,1)
    if(Math.abs(axis.z)>.97)u.set(1,0,0)
    const v=vec(0,0,0).crossVectors(axis,u).normalize().multiplyScalar(w/2)
    u.crossVectors(v,axis).normalize().multiplyScalar(d/2)
    function end(p){
      return [[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>
        vec(...p).addScaledVector(u,i).addScaledVector(v,j).toArray())
    }
    solid(end(a),end(b),paint)
  }
  function box(x,y,z,w,h,d,paint,turn=0,topW=w,topD=d,lid=paint){
    const face=(a,b,Y)=>[[1,1],[1,-1],[-1,-1],[-1,1]].map(([u,v])=>
      [x+(u*a*cos(turn)+v*b*sin(turn))/2,Y,z+(v*b*cos(turn)-u*a*sin(turn))/2])
    solid(face(w,d,y-h/2),face(topW,topD,y+h/2),paint,lid)
  }
  function cyl(x,y,z,r,h,paint,top=r,n=8,lid=paint,turn=pi/n){
    const ring=(Y,R)=>Array.from({length:n},(_,i)=>{
      const a=turn+i*tau/n
      return [x+R*sin(a),Y,z+R*cos(a)]
    })
    solid(ring(y-h/2,r),ring(y+h/2,top),paint,lid,true)
  }
  // A single wedge of mortared stone, laid horizontally or standing in an arch.
  function wedge(x,y,z,r,t,a,b,depth,paint,upright=false){
    const arc=[[r,a],[r+t,a],[r+t,b]]
    if(r)arc.push([r,b])
    const section=h=>arc.map(([R,q])=>upright?
      [x+R*cos(q),y+R*sin(q),z+h]:[x+R*sin(q),y+h,z+R*cos(q)])
    solid(section(-depth/2),section(depth/2),paint)
  }
  function course(x,y,z,r,t,h,n,paints=wall,start=0,end=tau){
    const step=(end-start)/n
    for(let j=0;j<n;j++){
      let a=start+j*step
      wedge(x,y,z,r,t,a+.004,a+step-.004,h,paints[j%paints.length])
    }
  }
  function arch(x,y,z,r,t,h,d,paints=cap,n=9){
    for(let side of [-1,1]){
      const X=x+side*(r+t/2)
      box(X,y+h/2,z,t,h,d,paints[1])
      box(X,y+.05,z,t*1.32,.1,d+.045,paints[2])
      box(X,y+h-.024,z,t*1.28,.048,d+.04,paints[0])
    }
    for(let j=0;j<n;j++){
      const key=j===(n-1)/2
      wedge(x,y+h,z,r-(key?.025:0),t+(key?.05:0),pi*j/n,pi*(j+1)/n,d+(key?.04:0),paints[j%paints.length],true)
    }
  }
  function crown(x,y,z,r,h,tint,seed){
    const p=(j,R,H)=>{
      const a=(j+H*.39)*tau/5+seed
      return [x+R*r*cos(a),y+(H+.106*sin(a*4))*h,z+R*r*sin(a)]
    }
    for(let j=0;j<5;j++){
      const a=p(j,1.03,.2),b=p(j+1,1.03,.2),c=p(j,.75,.67),d=p(j+1,.75,.67)
      tri(a,b,[x,y-.64*h,z],tint,.65)
      tri(b,a,c,tint,1.08)
      tri(b,c,d,tint,.88)
      tri(c,[x+r*.135,y+h,z],d,tint,1.18)
    }
  }
  function plants(x,z,r=1,y=0){
    for(let i=0;i<5;i++){
      const a=i*2.41,dy=(.047+i*.018)*r
      const X=x+cos(a)*r*.08,Z=z+sin(a)*r*.08
      crown(X,y+dy*.56,Z,.075*r,dy,[moss,0x899747,0x929a48,0x526334][i%4],a)
    }
  }
  function barrel(x,z,y=0,h=.28){
    const r=h*.335
    cyl(x,y+h/2,z,r,h,oak,r,8,pale)
    for(let i of [.18,.8])cyl(x,y+h*i,z,r*1.07,h*.08,iron,r*1.07)
  }
  function steps(x,z,n=3,w=.4,h=.06,y=0){
    for(let i=0;i<n;i++)
      box(x,y+(i+1)*h/2,z-i*.082,w,(i+1)*h,.09,wall[i%4],0,w,.09,cap[i%4])
  }
  function pennant(x,y,z,w,h){
    box(x,y,z,w,.027,.036,pale)
    const a=[x-w*.43,y,z+.015],b=[x+w*.43,y,z+.015],c=[x+w*.43,y-h,z+.08],d=[x-w*.43,y-h,z+.08],e=[x,y-h*.82,z+.09]
    for(const p of [[a,d,e],[a,e,b],[b,e,c]]){
      tri(...p,cloth);tri(...p.reverse(),cloth)
    }
    for(let s of [-1,1])beam([x+s*w*.36,y-.02,z+.02],[x+s*w*.36,y-h*.9,z+.08],.009,0xe7b261)
  }
  function hip(x,y,z,r,h,paint=slate){
    const w=r*2
    box(x,y,z,w,.05,w,dark)
    box(x,y+.036,z,w+.03,.042,w+.03,ridge)
    const edge = q => r*(1-q)+q*.021
    for(let j=0;j<4;j++){
      const a=edge(j/4)+(j?.0125:0), b=edge((j+1)/4),lo=y+.06+h*j/4
      for(let s=0;s<4;s++){
        const u=sin(s*pi/2),v=cos(s*pi/2)
        const point=(r,q,H)=>[x+r*(u+q*v),H,z+r*(v-q*u)]
        const n=6-j
        for(let i=0;i<n;i++){
          const left=i*2/n-1,right=(i+1)*2/n-1
          const tile=j%2&&paint===slate?0x34636a:paint
          quad(point(a,left,lo),point(a,right,lo),point(b,right,lo+h/4),point(b,left,lo+h/4),tile,1+sin(i*17+s+j)*.119)
        }
        quad(point(a,-1,lo-.012),point(a,1,lo-.012),point(a,1,lo),point(a,-1,lo),slate)
      }
    }
    for(let a of [-1,1])for(let b of [-1,1])
      beam([x+a*r,y+.065,z+b*r],[x,y+h+.08,z],.026,ridge)
    box(x,y+h+.093,z,.068,.064,.068,pale)
  }
  function timberTower(tall){
    if(level>1){
      fortifiedTower({box,cyl,course,beam,arch,hip,pennant,steps,plants},tall,level)
      return
    }
    const y=tall?1.02:.875
    for(let s of [-1,1])for(let t of [-1,1]){
      const x=s*.28,z=t*.28
      box(x,.105,z,.19,.25,.19,ash,0,.16,.16,stone)
      box(x,.207,z,.165,.054,.165,stone)
      beam([x,.22,z],[s*.235,y+.14,t*.235],.088,wood)
      beam([x,.29,z],[s*.245,y-.035,-t*.245],.049,oak)
      beam([x,.29,z],[-s*.245,y-.035,t*.245],.049,oak)
      beam([s*.25,y-.31,t*.25],[s*.378,y,t*.378],.065,wood)
    }
    box(0,y,0,.86,.095,.86,wood)
    box(0,y+.056,0,.91,.04,.91,oak)
    for(let i of [-1,1]){
      for(let j=-3;j<=3;j++){
        box(i*.39,y+.15,j*.11,.06,.166,.102,pine[(j+3)%5])
        box(j*.11,y+.15,i*.39,.102,.166,.06,pine[(j+3)%5])
      }
      box(0,y+.232,i*.39,.87,.033,.09,pale)
      box(i*.39,y+.232,0,.09,.033,.74,pale)
      for(let j of [-1,1])box(i*.342,y+.345,j*.342,.061,.57,.061,wood)
    }
    // Lantern-lit shelter with a deep overhang, slatted rail and ladder.
    box(0,y+.34,0,.65,.52,.65,dark)
    for(let i of [-1,1]){
      box(0,y+.374,i*.34,.46,.263,.049,glass)
      box(i*.34,y+.374,0,.049,.263,.46,glass)
      box(0,y+.361,i*.366,.51,.018,.021,oak)
      box(i*.366,y+.361,0,.021,.018,.51,oak)
      box(i*.086,y+.375,.370,.024,.28,.02,wood)
      box(.37,y+.375,i*.086,.02,.28,.024,wood)
      beam([i*.088-.145,.032,.49],[i*.088-.145,y,.385],.03,oak)
    }
    for(let i=0;i<7;i++)box(-.145,.11+i*y/8,.49-i*.013,.192,.021,.03,pale)
    hip(0,y+.607,0,.465,.352)
    pennant(.198,y+.244,.451,.28,tall?.89:.62)
    if(tall){
      box(0,y+1.117,0,.036,.44,.036,wood)
      box(.16,y+1.256,0,.32,.126,.018,cloth)
    }
    plants(-.33,.38,.84)
  }
  function spring(){
    // The arches follow the back of the pool. A smaller, raised cistern
    // spills into it beneath the keystone of the central ruined arch.
    cyl(0,.04,.047,.616,.13,ash,.61,14)
    course(0,.114,.047,.457,.137,.109,14,wall,.2,tau+.2)
    course(0,.193,.047,.435,.166,.068,14,cap)
    cyl(0,.172,.047,.453,.027,pool,.453,14,water)
    cyl(0,.189,.09,.278,.009,0x35a9b0,.275,12)
    for(let j=0;j<5;j++)wedge(0,.196,.033,.108+j*.059,.011,.56+j*1.1,1.66+j*1.1,.009,foam)
    box(0,.303,-.314,.692,.268,.245,stone)
    box(0,.447,-.29,.746,.074,.32,chalk)
    arch(0,.47,-.327,.224,.112,.297,.194)
    for(let s of [-1,1]){
      box(s*.46,.267,-.176,.157,.28,.244,stone)
      box(s*.46,.43,-.176,.192,.069,.277,chalk)
      arch(s*.463,.462,-.207,.083,.055,.109,.136,wall,5)
      box(s*.46,.528,-.195,.135,.108,.057,ash)
    }
    box(0,.603,-.327,.46,.29,.176,stone)
    box(0,.563,-.24,.245,.161,.073,ash)
    box(0,.524,-.208,.151,.079,.038,pool)
    box(0,.497,-.157,.184,.032,.14,water)
    for(let i=-2;i<=2;i++){
      beam([i*.036,.497,-.098],[i*.042,.198,.036],.04,[foam,water,0x5ed7cd][(i+2)%3])
      cyl(i*.05,.204,.036,.038,.02,foam,.041,6)
    }
    steps(.013,.677,2,.36,.07)
    plants(-.557,.243,1.2,.07);plants(.39,-.265,.98,.403)
    plants(.539,.274,.93,.03);plants(-.229,-.278,.72,.46)
    for(let i=0;i<8;i++){
      const t=i*.57,a=pi*.62+t*.164
      crown(.336*cos(a),.767+.361*sin(a)-.11*Math.max(0,t-3),-.242,
        .072+.02*sin(i*5),.048+.026*sin(i),[0x43643a,0x78943d,moss][i%3],i)
    }
    for(let i=0;i<8;i++){
      const x=.057*cos(i*2.4),z=.07*sin(i*2.4)
      const h=.199+.079*cos(i*1.79)
      const a=[.449+x,.061,.401+z],b=[.47+x,.061,.39+z],c=[.469+x*1.6,h,.4+z*1.32]
      tri(a,b,c,0x91a742);tri(b,a,c,0x879a39)
    }
    if(level>1){
      // A pair of additional spouts draws from a vaulted catchment.
      for(let s of [-1,1]){
        const x=s*.414
        box(x,.554,-.277,.242,.658,.332,stone)
        box(x,.884,-.284,.282,.096,.366,chalk)
        arch(x,.458,-.085,.089,.037,.174,.088,cap,5)
        box(x,.562,-.077,.14,.198,.089,pool)
        box(x,.492,-.006,.154,.051,.146,water)
        for(let i=-1;i<=1;i++)
          beam([x+i*.042,.491,.051],[x*.713+i*.036,.192,.219],.043,i===1?foam:water)
        cyl(x*.713,.199,.222,.093,.022,foam,.083,7)
        cyl(x,.945,-.283,.138,.142,copper,.144,8,water)
      }
      if(level===3){
        // A high-level aqueduct supplies the final fall above the old pool.
        for(let s of [-1,1]){
          box(.43*s,1.186,-.289,.142,.5,.199,stone)
          box(.43*s,1.395,-.289,.198,.067,.254,chalk)
          arch(.23*s,1.032,-.289,.155,.071,.189,.176,cap,7)
        }
        box(0,1.212,-.288,.116,.483,.199,stone)
        box(0,1.482,-.288,1.144,.114,.319,ash)
        box(0,1.557,-.289,1.191,.12,.348,cap[0],0,1.204,.375,water)
        for(let i of [-1,1])box(0,1.641,-.288+i*.194,1.206,.095,.071,chalk)
        box(0,1.618,-.128,.259,.088,.24,water)
        for(let i=-2;i<=2;i++)
          beam([i*.049,1.646,-.026],[i*.059,.194,.174],.055,i%2?foam:water)
        for(let j=0;j<8;j++)cyl(.172*cos(j),.207,.189+.078*sin(j),.059,.053,foam,.045,5)
      }
    }
  }
  function palisade(gate){
    if(level>1){
      masonryWall({box,cyl,arch,hip,beam},gate,level)
      return
    }
    function post(x,r,h,i){
      cyl(x,h/2,0,r,h,pine[i%5],r,6)
      cyl(x,h+.053,0,r,.106,pale,.009,6)
    }
    if(gate){
      for(let s of [-1,1]){
        post(s*.423,.11,1.04,s+2)
        for(let j of [.17,.85])cyl(s*.423,j,0,.126,.064,iron,.126,6)
        for(let i=0;i<4;i++)box(s*(.043+i*.081),.394,0,.077,.792,.142,pine[i])
        beam([s*.294,.142,.102],[s*.048,.685,.102],.056,oak)
      }
      box(0,.8,0,1.063,.156,.275,wood)
      box(0,.915,0,1.087,.066,.326,oak)
    }else{
      for(let i=-3;i<=3;i++)post(i*.149,.081,.636+.041*sin(i*51),i+3)
    }
    for(let y of [.158,.56])box(0,y,.092,1.038,.064,.052,wood)
  }
  function finish(id,turn=0){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.rotateY(turn)
    g.computeVertexNormals()
    const root=new T.Group()
    root.name=id
    root.add(new T.Mesh(g,material))
    return root
  }
  return {box,beam,cyl,tri,quad,arch,course,wedge,plants,crown,barrel,steps,hip,pennant,timberTower,spring,palisade,finish}
}

function masonryWall(k,gate,level){
  const {box,cyl,arch,hip,beam}=k
  const high=level===3
  if(gate){
    for(let s of [-1,1]){
      const x=.389*s,h=high?1.302:1.005
      cyl(x,h/2,0,.186,h,stone,.141,8)
      box(x,h-.229,.142,.046,.18,.029,dark)
      cyl(x,h-.018,0,.16,.078,chalk,.193,8)
      if(high)hip(x,h+.017,0,.17,.247)
      else for(let j=0;j<4;j++)box(x+.121*sin(j*pi/2),h+.072,.121*cos(j*pi/2),.091,.137,.091,cap[j])
    }
    arch(0,0,0,.257,.111,.516,.316,cap,11)
    box(0,.374,-.014,.51,.748,.112,dark)
    for(let j=-3;j<=3;j++){
      const h=.76-Math.abs(j)*.039
      box(j*.071,h/2,.062,.066,h,.062,high?iron:pine[(3+j)%5])
    }
    for(let y of [.136,.448])box(0,y,.126,.546,.052,.043,high?copper:iron)
    if(high){
      box(0,.99,0,.596,.315,.309,cap[0])
      for(let x of [-.147,0,.147])box(x,1.012,.157,.058,.158,.017,dark)
      box(0,1.177,0,.68,.089,.428,slate,0,.641,.088)
      box(0,.01,.383,.455,.069,.489,oak)
      for(let s of [-1,1])beam([s*.236,.547,.19],[s*.217,.064,.576],.023,iron)
    }
    return
  }
  const h=high?1.03:.755
  box(0,h/2-.01,0,1,h,.245,ash)
  for(let j=0;j<5;j++){
    const n=3+j%2
    for(let i=0;i<n;i++)box((i+.5)/n-.5,(j+.5)*h/5,0,1/n-.005,h/5-.004,.348-j*.02,wall[(j+i*3)%4])
  }
  box(0,h,0,1,.092,.367,chalk)
  for(let i=-1;i<=1;i++)box(i/3,h+.131,.088,.178,.179,.18,cap[i+1])
  if(high){
    for(let i of [-1,1]){
      box(i*.393,h+.249,-.033,.072,.51,.079,wood)
      beam([i*.393,h+.063,-.021],[i*.395,h+.422,.213],.058,wood)
      box(i*.315,.321,.135,.138,.722,.251,stone,0,.105,.113,chalk)
    }
    box(0,h+.448,0,1,.093,.548,dark)
    box(0,h+.595,0,1,.228,.563,slate,0,1,.052)
    box(0,h+.718,0,1,.05,.087,ridge)
  }
}

function fortifiedTower(k,tall,level){
  const {box,cyl,beam,course,hip,pennant,steps,plants,arch}=k
  const high=level===3,h=(tall?.19:0)+(high?1.458:1.185)
  parapet(k,h,.459,.373,0xba9d7e,chalk)
  arch(0,.103,.444,.126,.065,.337,.086,cap,7)
  box(0,.29,.435,.252,.399,.052,wood)
  steps(0,.573,2,.322,.067)
  plants(.367,.29,.85)
  for(let j=0;j<8;j++){
    const a=(j+.5)*tau/8
    beam([.362*sin(a),h-.351,.362*cos(a)],[.56*sin(a),h+.112,.56*cos(a)],.092,high?stone:wood)
    if(high)box(.425*sin(a),.58,.425*cos(a),.09,.715,.168,0xcab08a,a,.079,.109,chalk)
  }
  if(high){
    // A full second fighting level, with openings above a masonry breastwork.
    cyl(0,h+.194,0,.492,.393,stone,.47,8)
    for(let j=0;j<8;j++){
      const a=j*tau/8
      box(.448*sin(a),h+.212,.448*cos(a),.1,.187,.05,dark,a)
    }
    course(0,h+.405,0,.401,.123,.088,12,cap)
    for(let i of [-1,1]){
      cyl(i*.436,h*.42,.166,.163,h*.92,stone,.129,8)
      cyl(i*.436,h*.91,.166,.176,.103,chalk,.167,8)
      cyl(i*.436,h*.91+.233,.166,.195,.376,slate,.017,8)
    }
  }
  const y=h+(high?.464:.077)
  cyl(0,y,0,.622,.086,high?chalk:oak,.625,8)
  for(let j=0;j<8;j++){
    const a=(j+.5)*tau/8
    box(.479*sin(a),y+.237,.479*cos(a),.069,.45,.083,wood,a)
    box(.345*sin(a),y+.216,.345*cos(a),.185,.211,.067,glass,a-pi/8)
  }
  cyl(0,y+.22,0,.342,.439,dark,.342,8)
  course(0,y+.136,0,.474,.091,.153,12,high?cap:pine)
  if(high){
    cyl(0,y+.46,0,.619,.088,dark,.631,8)
    for(let i=0;i<4;i++)cyl(0,y+.573+.138*i,0,.653-i*.149,.151,i%2?0x3f7373:slate,.46-.142*i,8)
  }else {
    for(let j=0;j<8;j++){
      const a=j*tau/8
      box(.505*sin(a),y+.522,.505*cos(a),.215,.331,.137,cap[j%4],a)
    }
    cyl(0,y+.419,0,.544,.12,stone,.541,8)
    course(0,y+.48,0,.408,.177,.044,8,cap)
    box(-.061,y+.48,-.104,.302,.049,.225,wood)
    for(let j of [-1,1])box(-.061,y+.506,-.104+j*.064,.3,.025,.029,iron)
  }
  pennant(.21,y+.138,.531,.238,high?.759:.63)
  if(tall){
    const H=y+(high?1.04:.45)
    box(0,H+.224,0,.034,.494,.034,wood)
    box(.191,H+.4,0,.381,.133,.034,cloth)
  }
}

function parapet(k,height,base,top,body,trim){
  const {cyl,box,course}=k
  cyl(0,.102,0,base+.065,.234,ash,base+.041,10)
  cyl(0,.18,0,base+.066,.068,trim,base+.066,10)
  cyl(0,height/2,0,base,height,body,top,10)
  for(let j=0;j<10;j++){
    const a=j*tau/10,s=sin(a),c=cos(a)
    box((top-.004)*s,height-.237,(top-.004)*c,.058,.183,.045,dark,a)
    if(j%2)beamPier(s,c,a)
  }
  function beamPier(s,c,a){
    const r=(base+top)/2-.01
    box(r*s,height*.34,r*c,.112,height*.7,.194,body,a,.09,.095,trim)
  }
  cyl(0,height-.057,0,top,.11,body,top+.095,10)
  course(0,height+.03,0,top-.038,.138,.071,10,[trim,body,trim,trim])
  cyl(0,height,0,top+.02,.048,ash,top+.02,10)
}

function tower(k,id,level){
  const {box,beam,cyl,arch,course,wedge,hip,pennant,plants}=k
  const legendary=['sentinel','storm','phoenix'].includes(id)
  const cold=id==='frost'||id==='storm', night=id==='necro'
  const body=night?0x4c4353:cold?0x829ca2:legendary?0xdfc795:stone
  const trim=night?0x827386:cold?0xe0edf0:chalk
  const height=(id==='cannon'?.79:legendary?1.26:1.05)+(level-1)*.281
  const radius=id==='cannon'?.42:legendary?.402:.324
  parapet(k,height,radius+.055,radius,body,trim)
  if(level>1){
    // Shore up the firing platform from below and enclose the stairs.
    const h=height-.586
    cyl(0,h,0,.481,.136,body,.56,10)
    course(0,h+.116,0,.359,.201,.112,10,[body,trim,stone])
    for(let j=0;j<8;j++){
      const a=j*pi/4+.3927
      box(.503*sin(a),h+.234,.503*cos(a),.201,.177,.141,trim,a)
      if(level===3){
        beam([.394*sin(a),h+.2,.394*cos(a)],[.529*sin(a),height,.529*cos(a)],.11,body)
        box(.449*sin(a),h*.5,.449*cos(a),.148,h,.263,body,a,.105,.151,trim)
      }
    }
    if(level===3){
      for(let s of [-1,1]){
        const x=.471*s
        cyl(x,height*.474,.075,.168,height*.955,body,.14,8)
        cyl(x,height-.038,.075,.176,.131,trim,.195,8)
        cyl(x,height+.172,.075,.199,.313,night?0x44374a:cold?ridge:slate,.012,8)
        box(x,height-.295,.211,.045,.166,.035,dark)
      }
      course(0,height-.091,0,radius-.004,.183,.128,10,[trim,body])
    }
  }
  const y=height+.06
  box(0,.282,radius+.039,.191,.375,.042,wood)
  arch(0,.119,radius+.059,.102,.045,.246,.051,[body,trim,body],5)
  plants(-.27,.338,.9)
  if(id==='mage'||night){
    const roof=night?0x473750:slate
    cyl(0,y+.159,0,.291,.35,body,.303,8)
    for(let j=0;j<8;j++){
      const a=tau*j/8
      box(.279*sin(a),y+.185,.279*cos(a),.096,.195,.036,night?0xec8b78:glass,a)
    }
    cyl(0,y+.33,0,.393,.06,dark,.412,8)
    cyl(0,y+.42,0,.426,.155,roof,.282,8)
    cyl(0,y+.764,0,.296,.541,roof,.025,8)
    if(level>1){
      for(let s of [-1,1]){
        const z=night?.229:.12
        cyl(s*.252,y+.31,z,.14,.593,body,.117,7)
        cyl(s*.252,y+.73,z,.154,.34,roof,.018,7)
        box(s*.252,y+.351,z+.109,.047,.169,.042,glass)
      }
    }
    if(night){
      for(let i of [-1,1]){
        cyl(i*.314,y+.244,0,.109,.435,body,.098,6)
        cyl(i*.314,y+.638,0,.14,.391,roof,.014,6)
      }
    }else{
      pennant(.032,y+.07,.436,.18,.37)
      cyl(0,y+1.048,0,.041,.083,copper,.008,6)
    }
  }else if(id==='cannon'){
    for(let j=2;j<9;j++){
      const a=j*tau/10
      box(.456*sin(a),y+.069,.456*cos(a),.155,.147,.136,stone,a)
    }
    for(let s of [-1,1]){
      box(s*.152,y+.084,0,.06,.219,.438,oak)
      box(s*.152,y+.136,0,.087,.113,.112,iron)
    }
    // An elevated cast-iron barrel with a recessed muzzle.
    for(let n=0;n<level;n++)for(let [z,d,r,color] of [[.12,.704,.134,iron],[-.203,.072,.159,copper],[.181,.033,.139,ash],[.436,.112,.165,soot],[.484,.038,.158,iron],[.51,.018,.107,0x171a21]]){
      const x=level===1||n===2?0:n===0?-.143:.143,h=y+.215+z*.18+(n===2?.227:0)
      if(level>1){r*=.88;z*=1.231;d*=1.231}
      for(let j=0;j<9;j++){
        const a=j*tau/9,b=a+tau/9
        const p=(v,t)=>[x+r*cos(v),h+r*sin(v)+t*.18,z+t]
        k.quad(p(a,-d/2),p(b,-d/2),p(b,d/2),p(a,d/2),color)
        k.tri([x,h+d*.09,z+d/2],p(a,d/2),p(b,d/2),color)
        k.tri([x,h-d*.09,z-d/2],p(b,-d/2),p(a,-d/2),color)
      }
    }
  }else if(id==='spire'||id==='storm'){
    // Steep copper-clad aerial and guy rods.
    cyl(0,y+.211,0,.251,.445,iron,.121,8)
    cyl(0,y+.657,0,.103,.69,copper,.016,8)
    for(let i=0;i<4;i++)cyl(0,y+.295+i*.103,0,.238-i*.028,.038,ridge,.225-i*.028,8)
    const count=(id==='spire'?3:6)+(level-1)*2
    for(let i=0;i<count;i++){
      const a=(i+.5)*tau/count,r=radius*(.88+(level-1)*.125)
      const x=sin(a)*r,z=cos(a)*r
      cyl(x,y+.177,z,.074,.38,body,.065,6)
      const extra=(level-1)*.109
      cyl(x,y+.468+extra,z,.044,.297+extra*2,copper,.014,6)
      beam([x,y+.386,z],[0,y+.53,0],.027,iron)
    }
    if(level>1){
      course(0,y+.656,0,radius-.069,.085,.047,10,[copper,iron])
      if(level===3)course(0,y+.853,0,radius-.123,.062,.061,10,[ridge,copper])
    }
    if(legendary)course(0,y+.04,0,radius*.69,.102,.083,10,[ridge,slate])
  }else if(id==='frost'){
    box(0,y+.398,0,.342,.834,.311,body,.09,.218,.218)
    box(0,y+.829,0,.233,.076,.233,trim,.09,.163,.163)
    for(let i of [-1,1]){
      box(i*.22,y+.203,0,.139,.44,.171,body,.09,.119,.119)
      box(i*.22,y+.426,0,.157,.063,.187,trim,.09)
      box(i*.05,y+.413,.148,.037,.715,.034,0xbaf7fa)
    }
    for(let i=0;i<6;i++)cyl(.35*sin(i),y+.023,.35*cos(i),.108,.075,trim,.062,5)
    if(level>1)for(let s of [-1,1]){
      box(0,y+.34,s*.234,.186,.658,.139,body,0,.166,.093,trim)
      box(0,y+.658,s*.234,.201,.069,.151,trim)
    }
  }else if(id==='phoenix'){
    cyl(0,y+.229,0,.266,.458,brick,.196,10)
    cyl(0,y+.51,0,.218,.196,iron,.438,10)
    cyl(0,y+.612,0,.453,.046,copper,.454,10,0xff853e)
    for(let i=0;i<10;i++){
      const a=2.4*i,h=.552-i*.036,r=.032*i
      cyl(sin(a)*r,y+.585+h/2,cos(a)*r,.138,h,i%2?0xff9e30:0xffda58,.008,5)
    }
    if(level>1)for(let s of [-1,1]){
      beam([0,y+.125,0],[s*.45,y+.516,0],.094,copper)
      cyl(s*.444,y+.506,0,.088,.116,iron,.175,8,glass)
      cyl(s*.444,y+.697,0,.138,.278,0xffaa39,.014,6)
    }
  }else{
    // An open arcaded lantern with a sunlit slit rather than a floating orb.
    const tall=id==='sentinel',r=tall?.296:.229
    for(let s of [-1,1]){
      arch(0,y,s*.165,r,.065,.44,.094,tall?cap:wall,7)
      box(s*r,y+.231,0,.077,.454,.272,iron)
    }
    cyl(0,y+.375,0,.127,.556,light,.089,8)
    for(let j of [.113,.56])cyl(0,y+j,0,.182,.053,copper,.18,8)
    if(level>1){
      for(let side of [-1,1]){
        const x=side*(r+.107)
        cyl(x,y+.305,0,.073,.62,body,.07,8)
        cyl(x,y+.628,0,.127,.11,copper,.077,8,glass)
      }
    }
    if(tall){
      hip(0,y+.754,0,.383,.29)
      pennant(0,y+.019,.516,.217,.462)
    }
  }
}

function trap(k,id,level){
  const {box,cyl,course,wedge}=k
  if(id==='spikes'){
    if(level>1){
      for(let s of [-1,1]){
        box(0,.063,s*.361,.961,.164,.104,iron)
        for(let i=-2;i<=2;i++)
          cyl(i*.183,.231,s*.361,.077,.331,level===3?copper:stone,.006,5)
      }
      if(level===3)for(let j=-1;j<=1;j++)
        for(let i=-1;i<=1;i++)cyl(i*.332,.268,j*.237,.092,.506,iron,.008,5)
    }
    for(let j=-1;j<=1;j++){
      box(0,.025,j*.237,.89,.086,.152,dark)
      for(let q=-2;q<=2;q++){
        cyl(q*.17,.123,j*.237,.074,.142,wood,.059,5)
        cyl(q*.17,.251,j*.237,.059,.114,chalk,.003,5)
      }
    }
    return
  }
  const tint={void:0xac5279,ice:0xaee3f1,fire:0xf87637,poison:0xabc754,gravity:0x886e99}[id]
  if(level>1){
    course(0,.076,0,.396,.125,.139,10,[iron,stone])
    for(let j=0;j<(level===3?8:4);j++){
      const a=j*tau/(level===3?8:4)+pi/8,x=sin(a)*.462,z=cos(a)*.462
      cyl(x,.174,z,.079,.123,soot,.086,6)
      cyl(x,.251,z,.072,level===3?.16:.048,tint,.037,6)
      if(level===3)box(.541*sin(a),.091,.541*cos(a),.147,.208,.112,copper,a,.068,.078)
    }
    if(level===3)course(0,.141,0,.331,.041,.08,10,[tint])
  }
  course(0,.045,0,.325,.083,.111,10,wall)
  cyl(0,.038,0,.338,.093,soot,.338,10,id==='ice'?tint:dark)
  if(id==='gravity'){
    for(let j=0;j<3;j++)course(0,.09,0,.081*j+.072,.022,.032,10,[tint])
  }else if(id==='void'){
    for(let i=0;i<6;i++)wedge(0,.101,0,.046,.23,i*pi/3,i*pi/3+.479,.028,tint)
    cyl(0,.126,0,.096,.088,iron,.054,8)
  }else if(id==='poison'){
    for(let i=-2;i<=2;i++){
      const d=.5-.053*i*i
      box(i*.118,.091,0,.063,.049,d,tint)
      for(let v of [-1,1])box(i*.118,.114,v*d*.23,.093,.033,.06,iron)
    }
  }else for(let i=0;i<6;i++){
    const a=i*tau/6
    box(.151*sin(a),.099,.151*cos(a),.043,.023,.259,id==='ice'?light:tint,a)
    if(id==='fire')cyl(.25*sin(a),.129,.25*cos(a),.044,.125,glass,.006,5)
  }
}

function utility(k,id,level){
  const {box,beam,cyl,arch,course,pennant,steps,plants}=k
  const high=level===3
  if(id==='claim'){
    box(0,.147,0,.402,.31,.357,ash,0,.282,.283,stone)
    box(0,.348,0,.32,.119,.329,chalk)
    box(0,.889,0,.045,1.017,.045,wood)
    pennant(.165,1.299,0,.404,.714)
    beam([0,1.043,0],[.315,1.294,0],.021,wood)
    plants(-.174,.072,1.12)
    if(level>1){
      cyl(0,.211,0,.374,.45,stone,.311,8)
      course(0,.463,0,.185,.179,.071,8,cap)
      steps(0,.481,3,.25,.095)
      for(let j=0;j<6;j++){
        const a=.96+j*.871
        box(.291*sin(a),.562,.291*cos(a),.133,.146,.15,stone,a)
      }
      if(high){
        for(let s of [-1,1]){
          cyl(s*.289,.731,0,.094,.744,stone,.081,7)
          cyl(s*.289,1.117,0,.125,.112,chalk,.125,7)
        }
        arch(0,1.141,-.035,.226,.103,.18,.169,cap)
        pennant(-.148,1.288,.075,.314,.625)
      }
    }
  }else if(id==='wire'||id==='transform'){
    const big=id==='transform'
    if(big){
      box(0,.18,0,.858,.396,.58,stone)
      box(0,.388,0,.924,.089,.647,chalk)
      box(0,.621,0,.513,.388,.309,iron)
    }
    for(const x of big?[-.264,.264]:[0]){
      let y=big?.415:0
      cyl(x,y+.219,0,.161,.45,ash,.105)
      for(let j=0;j<4;j++)cyl(x,y+.391+j*.077,0,.143,.051,copper,.155)
      cyl(x,y+.644,0,.069,.154,water,.071)
      cyl(x,y+.727,0,.109,.05,ridge,.048)
    }
    if(big)box(0,.92,0,.68,.036,.058,copper)
    if(level>1){
      const h=big?.94:.56,w=big?.452:.226
      for(let s of [-1,1]){
        box(s*w,h*.5,0,.093,h,.104,wood)
        cyl(s*w,h+.042,0,.095,.119,iron,.092,7,foam)
        box(s*w,.161,0,.182,.356,.192,stone,0,.162,.136,chalk)
        if(high){
          box(s*w,h+.194,0,.061,.408,.071,wood)
          for(let j=0;j<3;j++)cyl(s*w,h+.133+j*.078,0,.083,.049,copper,.106,7)
        }
      }
      box(0,h-.077,.018,2*w+.088,.069,.049,copper)
      if(high){
        box(0,h+.381,0,2*w+.105,.058,.145,slate)
        beam([-w,h+.391,0],[0,h+.634,0],.06,copper)
        beam([w,h+.391,0],[0,h+.634,0],.06,copper)
      }
    }
  }else if(id==='portal'||id==='ritual'){
    const gate=id==='portal'
    cyl(0,.09,0,.573,.192,ash,.521,10)
    course(0,.218,0,.338,.192,.084,10,cap)
    steps(0,.643,3,.54)
    if(gate){
      arch(0,.218,0,.321,.198,.524,.34,wall,13)
      box(0,.524,0,.651,.594,.067,pool)
      for(let i=0;i<9;i++)k.wedge(0,.794,0,0,.31,pi*i/9,pi*(i+1)/9,.076,water,true)
      arch(0,.226,.162,.292,.047,.564,.052,[water,foam,pool],11)
    }else{
      for(let j=0;j<5;j++){
        const a=.96+j*1.05,x=.415*sin(a),z=.415*cos(a),h=.56+j*.044
        box(x,.217+h/2,z,.163,h,.172,stone,a,.144,.152,chalk)
        box(x,.248+h,z,.2,.062,.22,chalk,a)
      }
      cyl(0,.23,0,.298,.069,water,.3,10)
    }
    plants(-.443,.297,.84)
    if(level>1){
      const Y=gate?1.153:.842
      for(let s of [-1,1]){
        const X=s*.422
        cyl(X,.142+Y/2,-.199,.153,Y,stone,.106,8)
        cyl(X,Y+.141,-.199,.157,.118,chalk,.168,8)
        cyl(X,Y+.26,-.199,.153,.145,slate,.069,8,foam)
        if(high)beam([X,Y+.224,-.199],[0,Y+.497,-.199],.115,stone)
      }
      if(gate)arch(0,.213,-.261,.301,.129,.711,.14,cap)
      else arch(0,.221,-.211,.329,.112,.454,.167,cap)
      if(high){
        box(0,Y+.319,-.193,1.037,.132,.376,chalk)
        box(0,Y+.526,-.193,1.172,.317,.557,slate,0,.901,.057)
        for(let x of [-.414,.414])box(x,Y*.543,.235,.133,Y,.158,stone)
        for(let x of [-.414,.414])beam([x,Y,.222],[x,Y+.304,-.148],.141,stone)
      }
    }
  }else if(id==='battery'||id==='reactor'){
    const large=id==='reactor'
    box(0,.119,0,1.02,.28,.72,ash,0,.916,.647,stone)
    for(let x of large?[-.335,0,.335]:[-.216,.216]){
      const r=large?.168:.206,h=large?(x===0?.98:.637):.414
      cyl(x,.23+h/2,0,r,h,large?slate:ridge,r,9)
      for(let i of [.18,.84])cyl(x,.23+i*h,0,r+.016,.048,copper,r+.016,9)
      cyl(x,.292+h,0,r,.141,large?copper:iron,r*.45,9)
      cyl(x,.388+h,0,r*.43,.067,dark,r*.51,9,large?light:foam)
    }
    box(0,.502,-.224,.865,.087,.067,copper)
    plants(-.345,.285)
    if(level>1){
      const height=large?1.379:1.024
      for(let s of [-1,1]){
        const x=.224*s
        cyl(x,height/2,-.308,.186,height,iron,.174,8)
        cyl(x,height,-.308,.184,.147,copper,.121,8)
        cyl(x,height+.083,-.308,.12,.04,iron,.107,8,large?glass:foam)
        beam([x,height-.131,-.311],[x,height-.422,-.056],.062,copper)
        if(high){
          box(s*.483,.602,.28,.086,1.027,.092,wood)
          box(s*.483,.602,-.28,.086,1.027,.092,wood)
          cyl(s*.483,1.153,0,.087,.436,slate,.061,6)
          box(s*.483,1.115,0,.105,.075,.726,copper)
          box(s*.483,1.388,0,.174,.077,.187,iron)
          beam([x,height,-.311],[s*.486,1.333,0],.091,copper)
        }
      }
      if(high){
        box(0,.366,.327,1.053,.218,.106,slate)
        box(0,.477,.346,1.047,.065,.125,copper)
        for(let i=-1;i<=1;i++)box(i*.291,.365,.38,.115,.089,.033,large?glass:foam)
        box(0,1.456,-.307,.612,.105,.177,iron)
        for(let x of [-.223,.223])cyl(x,1.347,-.304,.098,large?.109:.667,slate,.088,8)
      }
    }
  }else{
    const array=id==='crystal',height=id==='stabilize'?.83:.493
    cyl(0,.059,0,.54,.152,ash,.536,10,water)
    course(0,.152,0,.434,.104,.093,10,cap)
    if(array){
      for(let i=0;i<5;i++){
        const x=.155*(i-2),y=.206-.037*Math.abs(i-2)
        box(x,.193,0,.098,.153,.496,slate)
        box(x,.299,0,.055,.081+y,.362,water)
        box(x,.342+y/2,0,.065,.03,.373,copper)
      }
    }else{
      for(let x of [-.279,.279]){
        box(x,.177+height/2,-.043,.161,height,.25,stone)
        box(x,.169+height,-.043,.221,.079,.29,chalk)
      }
      for(let i=0;i<(id==='ley'?2:4);i++)
        box(0,.31+i*.153,-.041,.526,.084,.116,i%2?copper:pool)
      for(let i of [-.21,0,.21])beam([i,.289,.028],[i,.135,.228],.066,foam)
    }
    plants(.298,.31,.818)
    if(level>1){
      const top=id==='stabilize'?1.225:.964
      for(let i of [-1,1]){
        box(i*.364,.36,-.3,.144,.624,.181,stone)
        beam([i*.364,.33,-.31],[i*.252,top,-.324],.119,stone)
        cyl(i*.273,top,-.308,.114,.164,copper,.105,8,foam)
      }
      box(0,top-.167,-.301,.563,.158,.088,slate)
      for(let j of [-1,0,1])box(j*.154,top-.166,-.231,.068,.118,.079,water)
      if(high){
        arch(0,top-.174,-.285,.265,.122,.204,.211,cap,9)
        for(let s of [-1,1]){
          beam([s*.411,.224,.184],[s*.293,top+.053,-.309],.078,copper)
          cyl(s*.408,.266,.201,.114,.277,slate,.096,8,foam)
        }
        box(0,top+.028,-.331,.319,.203,.124,pool)
      }
    }
  }
}

// Frame and shingle a gable with the ridge along Z. The eaves dip just below
// the lintel and the last course casts a thin shadow on the boards below.
function house(k,x,z,w,d,h,rise,paint=slate,plaster=chalk){
  const {box,tri,quad,beam}=k
  const front=z+d/2,back=z-d/2,span=w/2+.075,base=h+rise
  box(x,.091,z,w+.064,.212,d+.065,ash)
  box(x,h/2+.069,z,w,h-.138,d,plaster)
  box(x,h,z,w+.048,.059,d+.049,dark)
  box(x,.21,z,w+.038,.056,d+.028,wood)
  tri([x-w/2,h,front],[x+w/2,h,front],[x,base,front],plaster)
  tri([x+w/2,h,back],[x-w/2,h,back],[x,base,back],plaster)
  for(let i of [-1,1]){
    for(let s of [-1,1]){
      box(x+w*i/2,h/2,z+d*s/2,.048,h,.053,wood)
      beam([x+i*w/2,.177,z+d*s/2],[x+i*w*.22,h,z+d*s/2],.035,oak)
    }
    box(x+i*w*.5,h*.613,z,.054,h*.794,.048,wood)
    const len=d/2+.08,rows=4
    for(let r=0;r<rows;r++){
      const top=r/rows,bottom=(r+1)/rows
      const height=t=>base+.021-(rise+.073)*t-.04*sin(pi*t)
      for(let q=0;q<5;q++){
        const corner=(t,j)=>[x+i*t*span,height(t),z+i*(j*.4-1)*len]
        quad(corner(top,q),corner(top,q+1),corner(bottom,q+1),corner(bottom,q),paint,
          1+sin(r*51+q*11)*.166)
      }
      if(r)box(x+i*span*top,height(top),z,.014,.023,len*2,paint===slate?0x1d424b:dark)
      for(let s of [-1,1])
        beam([x+span*i*top,height(top)-.012,z+s*len],[x+span*i*bottom,height(bottom)-.012,z+s*len],.043,oak)
    }
    box(x+i*span,h-.062,z,.048,.054,d+.152,wood)
  }
  box(x,base+.025,z,.061,.046,d+.191,paint===slate?ridge:oak)
  box(x,h+rise*.32,front,.145,rise*.38,.033,dark)
  box(x,h+rise*.32,front+.016,.107,rise*.28,.018,glass)
  box(x,h+rise*.32,front+.022,.016,rise*.28,.018,wood)
  box(x,.326,front,.194,.383,.032,dark)
  for(let i=-1;i<=1;i++)box(x+i*.053,.32,front+.024,.047,.345,.033,i?wood:oak)
  box(x,.163,front+.055,.255,.059,.129,stone)
  for(let i of [-1,1]){
    const X=x+w*.5*i,Z=z+.217*d,Y=h*.641
    box(X,Y,Z,.022,.192,.128,dark)
    box(X+i*.013,Y,Z,.016,.154,.085,glass)
    box(X+i*.034,Y-.091,Z,.061,.025,.142,wood)
  }
}

function foundry(k,id,level){
  const {box,beam,cyl,arch,barrel,plants}=k
  const hot=['smelt','forge','plate','rsteel','cells'].includes(id)
  const fine=['artifact','enchant','spell','press'].includes(id)
  const tall=id==='plate'||id==='rsteel'||id==='artifact'
  const high=level===3,x=.159,Y=(tall?.742:.643)+(level-1)*.227
  house(k,x,-.046,.644,.672,Y,tall?.539:.421,id==='smelt'?0x8f4c34:slate,high?0xc3ab8b:hot?0xb79974:chalk)
  function chimney(X,Z,h,w,paint){
    box(X,h*.5,Z,w*1.18,h,w*1.18,paint,0,w,w)
    box(X,h-.126,Z,w+.037,.052,w+.037,paint===brick?0xc6764f:stone)
    box(X,h-.014,Z,w+.031,.049,w+.031,ash,0,w+.031,w+.031,soot)
    box(X,h+.011,Z,w*.766,.008,w*.766,0x241f1c)
  }
  function kiln(X,Z){
    const color=id==='rsteel'?0xffba68:0xf88637
    box(X,.259,Z,.433,.544,.451,ash,0,.362,.424)
    arch(X,.028,Z+.229,.114,.063,.161,.093,wall,7)
    box(X,.132,Z+.212,.208,.211,.039,color)
    box(X,.092,Z+.245,.212,.083,.058,glass)
    box(X,.059,Z+.359,.319,.074,.21,soot)
    for(let i=0;i<4;i++)box(X-.09+.065*i,.104,Z+.326,.04,.03,.179,i%2?color:glass)
  }
  function clamp(X,Z){
    box(X,.101,Z,.346,.235,.344,stone)
    for(let s of [-1,1])box(X+.142*s,.453,Z,.059,.631,.212,wood)
    box(X,.774,Z,.407,.087,.232,oak)
    cyl(X,.534,Z,.051,.533,iron,.051,6)
    box(X,.416,Z,.239,.075,.208,iron)
    box(X,.852,Z,.401,.043,.042,pale,.52)
    box(X,.266,Z,.323,.066,.384,id==='press'?0x483342:iron)
  }
  if(hot){
    if(id==='plate')clamp(-.36,.136)
    else kiln(-.353,.087)
    chimney(-.349,-.212,tall?1.419:id==='smelt'?1.351:1.075,.249,id==='smelt'?brick:stone)
    if(id==='smelt'||id==='rsteel'){
      chimney(-.077,-.265,id==='smelt'?1.095:1.229,.129,ash)
      for(let i of [0,1,2])box(.416,.071+.064*i,.404,.148,.063,.299,i===2&&tall?glass:iron)
    }else if(id==='cells'){
      for(let i of [-1,1])cyl(.427,.168,.352+i*.084,.082,.366,slate,.081,6,copper)
    }else{
      cyl(.416,.127,.436,.117,.25,wood,.109,6)
      box(.416,.263,.436,.095,.095,.103,iron)
      box(.416,.339,.436,.236,.086,.121,iron)
    }
  }else if(id==='dust'||id==='shard'){
    // The lifting derrick's rope falls directly into the shaft.
    box(-.355,.074,.184,.444,.173,.494,ash,0,.431,.442,dark)
    box(-.365,.519,-.111,.083,1.012,.077,wood)
    box(-.365,1.019,.055,.073,.088,.636,oak)
    beam([-.365,.563,-.111],[-.365,.981,.285],.043,oak)
    box(-.365,.704,.315,.012,.604,.016,dark)
    cyl(-.365,.329,.315,.092,.182,iron,.103,7,pool)
    if(id==='dust'){
      for(let i=0;i<3;i++)cyl(.41,.062+i*.106,.423,.167,.106,wall[i],.16,9)
    }else for(let i=0;i<9;i++){
      const a=2.39*i
      cyl(.366+.117*cos(a),.048+(i%3)*.051,.429+.112*sin(a),.104,.129,i%3?ash:pool,.045,5)
    }
  }else if(fine){
    if(id==='press')clamp(-.356,.218)
    else if(id==='spell'){
      box(-.362,.331,0,.363,.659,.58,0xe8c998)
      k.hip(-.362,.655,0,.304,.245)
      box(-.362,.366,.298,.207,.31,.028,wood)
      box(-.362,.396,.318,.154,.216,.022,glass)
    }else{
      cyl(-.356,.453,-.043,.233,.94,stone,.232,8)
      for(let i=0;i<7;i++){
        const a=i*tau/7
        box(-.356+sin(a)*.227,.673,-.043+cos(a)*.227,.065,.184,.028,tall?glass:foam,a)
      }
      cyl(-.356,.993,-.043,.298,.153,tall?copper:ridge,.205,8)
      cyl(-.356,1.147,-.043,.21,.169,tall?copper:ridge,.048,8)
    }
    box(.38,.209,.435,.344,.047,.168,oak)
    for(let s of [-1,1])box(.38+s*.119,.111,.435,.039,.222,.142,wood)
    for(let j=0;j<3;j++)box(.378,.246+j*.035,.435,.186,.035,.109,j===1?cloth:chalk,.27*j)
  }else{
    chimney(-.029,-.281,1.229,.138,brick)
    for(let i=0;i<3;i++){
      const x=-.352+(i%2)*.104,z=-.249+.31*i,h=.524-.088*i
      cyl(x,h*.5,z,.147,h,wood,.171,9)
      cyl(x,h,z,.179,.05,copper,.177,9,i%2?0x93ac4d:water)
    }
    barrel(.42,.403,0,.24)
  }
  plants(.445,-.316,1.01)
  if(level>1){
    // A service loft keeps the original workyard intact.
    box(x,Y-.294,.317,.747,.062,.121,wood)
    for(let s of [-1,1]){
      box(x+s*.149,Y-.163,.307,.174,.178,.037,dark)
      box(x+s*.149,Y-.164,.33,.135,.139,.028,glass)
      box(x+s*.149,Y-.164,.35,.021,.147,.017,wood)
    }
    if(hot){
      chimney(.359,-.272,Y+.639,.196,brick)
      box(-.343,.691,.156,.409,.084,.403,iron)
      beam([-.35,.773,.161],[-.346,.983,-.218],.201,brick)
      if(high){
        chimney(.118,-.24,Y+.823,.183,ash)
        chimney(-.368,-.217,Y+.566,.216,brick)
        for(let s of [-1,1]){
          box(x+s*.295,.402,.475,.078,.842,.092,iron)
          beam([x+s*.294,.74,.477],[x+s*.294,.927,.263],.079,copper)
        }
        box(.165,.793,.482,.774,.113,.127,copper)
        box(.154,.889,.389,.823,.202,.374,slate,0,.75,.042)
      }
    }else if(fine){
      cyl(-.344,.734,-.263,.153,1.246,stone,.141,8)
      cyl(-.344,1.526,-.263,.191,.432,slate,.014,8)
      if(high){
        cyl(.462,.738,-.071,.139,1.504,stone,.128,8)
        cyl(.462,1.727,-.071,.198,.526,tall?copper:slate,.012,8)
        for(let i=-2;i<=2;i++){
          const X=x+i*.129
          beam([X,.779,.315],[X,.671,.581],.129,i%2?cloth:0xb5523f,.049)
        }
        for(let s of [-1,1])box(x+s*.277,.35,.56,.044,.706,.045,wood)
      }
    }else if(id==='potions'){
      cyl(-.379,.57,-.281,.136,1.032,copper,.16,8)
      cyl(-.379,1.194,-.281,.182,.266,copper,.063,8)
      beam([-.379,1.289,-.281],[-.353,.665,.311],.057,iron)
      if(high){
        cyl(.391,.928,-.291,.096,1.859,slate,.111,8)
        for(let j=0;j<3;j++)cyl(.391,1.561+j*.111,-.291,.153,.058,copper,.151,8)
        beam([-.379,1.36,-.281],[.391,1.779,-.291],.091,copper)
      }
    }else{
      for(let s of [-1,1]){
        const X=-.357+s*.156
        box(X,.731,-.096,.069,1.465,.083,wood)
        beam([X,.321,.367],[X,1.36,-.096],.062,oak)
      }
      box(-.359,1.462,-.096,.443,.121,.195,oak)
      box(-.359,1.26,.338,.044,.581,.042,iron)
      beam([-.359,1.472,-.096],[-.359,1.557,.346],.09,wood)
      if(high){
        box(-.355,1.304,-.102,.426,.27,.365,wood)
        k.hip(-.355,1.473,-.092,.27,.237)
        box(-.357,1.322,.089,.274,.123,.022,glass)
        box(-.355,1.547,.219,.093,.084,.413,iron)
      }
    }
  }
}

function hall(k,id,level){
  if(level>1){
    const outpost=id==='outpost'
    const y=outpost?1.264:1.437
    for(const s of [-1,1]){
      const x=s*.398,z=-.263
      k.cyl(x,y/2,z,.181,y,stone,.161,8)
      k.cyl(x,y-.019,z,.196,.099,chalk,.201,8)
      if(outpost){
        for(let j=0;j<5;j++)k.box(x+.136*sin(j*tau/5),y+.092,z+.136*cos(j*tau/5),.104,.138,.106,cap[j%4])
      }else k.cyl(x,y+.216,z,.214,.491,slate,.008,8)
    }
    if(level===3){
      k.box(0,.839,-.246,.633,1.713,.561,chalk)
      for(let s of [-1,0,1]){
        k.box(s*.188,1.462,.043,.108,.246,.031,dark)
        k.box(s*.188,1.469,.058,.069,.213,.022,glass)
      }
      k.hip(0,1.709,-.247,.346,.381)
      k.box(0,2.222,-.243,.031,.302,.027,wood)
      k.box(.148,2.313,-.241,.311,.116,.028,cloth)
    }
  }
  if(id==='outpost'){
    house(k,0,-.01,.812,.671,.654,.402)
    for(let i of [-1,1]){
      k.box(i*.433,.407,.184,.213,.834,.231,stone)
      k.hip(i*.433,.793,.184,.174,.293)
      k.pennant(i*.433,.763,.309,.144,.307)
    }
    k.steps(0,.56,3,.354,.047)
  }else{
    house(k,.093,-.043,.838,.759,.796,.505)
    k.cyl(-.364,.527,-.015,.214,1.106,stone,.214,8)
    k.cyl(-.364,1.104,-.015,.261,.101,chalk,.262,8)
    k.cyl(-.364,1.382,-.015,.307,.489,slate,.024,8)
    for(let j=0;j<8;j++){
      const a=j*tau/8
      k.box(-.364+.194*sin(a),.856,-.015+.194*cos(a),.075,.206,.026,glass,a)
    }
    k.arch(.093,.136,.414,.122,.068,.339,.127)
    k.steps(.093,.639,3,.383,.056)
    k.pennant(.384,.784,.374,.176,.364)
    k.plants(-.374,.236,1.164)
  }
}

function sacred(k,id,level){
  const {cyl,course,beam,box,plants,arch}=k
  if(id==='core'){
    cyl(0,.126,0,.557,.269,ash,.557,12,stone)
    course(0,.267,0,.416,.161,.074,12,cap)
    for(let i=0;i<6;i++){
      const a=i*pi/3,x=.453*sin(a),z=.453*cos(a)
      cyl(x,.543,z,.068,.604,chalk,.068,8)
      cyl(x,.85,z,.082,.086,stone,.103,8)
    }
    cyl(0,.931,0,.645,.104,stone,.646,12)
    cyl(0,1.073,0,.649,.179,slate,.525,12)
    cyl(0,1.244,0,.525,.163,ridge,.297,12)
    cyl(0,1.367,0,.301,.085,copper,.15,12)
    k.steps(0,.713,3,.41,.078)
    if(level>1){
      cyl(0,1.427,0,.237,.531,stone,.247,10)
      for(let i=0;i<8;i++)box(.233*sin(i*pi/4),1.527,.233*cos(i*pi/4),.084,.189,.029,glass,i*pi/4)
      cyl(0,1.819,0,.309,.316,copper,.122,10)
      if(level===3)for(let i=0;i<5;i++){
        const a=(i+.5)*tau/5,X=.518*sin(a),Z=.518*cos(a)
        cyl(X,.754,Z,.146,1.404,chalk,.112,8)
        cyl(X,1.651,Z,.168,.459,slate,.019,8)
      }
    }
  }else{
    const tree=id==='tree'
    cyl(0,.08,0,.563,.2,stone,.563,12,moss)
    course(0,.188,0,.475,.101,.074,12,cap)
    if(!tree){
      arch(0,.21,-.285,.226,.129,.425,.175)
      for(let j=0;j<3;j++){
        const a=j*2.19,x=.32*sin(a),z=.32*cos(a)
        plants(x,z,1.431,.173)
        for(let s of [-1,1])box(x+s*.061,.398,z,.072,.061,.078,j%2?cloth:light)
      }
    }
    const m=tree?1:.57+(level-1)*.124
    if(level>1){
      for(let j=0;j<7;j++){
        const a=j*tau/7,x=.418*sin(a),z=.418*cos(a)
        beam([x,.193,z],[0,.842*m,0],.094*m,wood)
        plants(x,z,.887,.194)
      }
      for(let i=0;i<11;i++){
        const a=2.397*i,h=m*(1.822+.046*i),X=.563*m*sin(a),Z=.539*m*cos(a)
        beam([0,1.264*m,0],[X,h,Z],.071*m,oak)
        k.crown(X,h,Z,.283*m,.289*m,level===3?0xca7728:0xa7b653,a)
        k.crown(X*.927,h+.117*m,Z*.927,.224*m,.252*m,level===3?0xeaa533:0xc9be59,a+.4)
      }
      if(level===3)for(let i=0;i<8;i++){
        const a=tau*i/8,X=.438*m*cos(a),Z=.414*m*sin(a)
        k.crown(X,1.731*m,Z,.389*m,.337*m,0xcf8726,a)
        k.crown(X*.5,2.449*m,Z*.5,.331*m,.369*m,0xffcd58,a)
        if(!tree)box(.524*cos(a),.4,.524*sin(a),.059,.56,.064,chalk)
      }
    }
    cyl(0,.2+m*.453,0,.192*m,.961*m,wood,.119*m,8)
    for(let i=0;i<9;i++){
      const a=i*2.39,x=sin(a)*m,z=cos(a)*m
      const r=.604-i*.049,h=.2+m*(.979+i*.091)
      beam([0,.2+m*.81,0],[x*r,h,z*r],m*.114,wood)
      beam([x*r,h,z*r],[x*r*1.184,h+m*.22,z*r*1.184],m*.079,oak)
      const color=[0x607838,0x8c9c39,0x87a847,0x799a4f][i%4]
      k.crown(x*r,h+.161*m,z*r,.354*m,.316*m,color,a)
      k.crown(x*r+.145*m,h+.214*m,z*r-.184*m,.24*m,.213*m,0x69893d,a+1)
      k.crown(x*r-.114*m,h+.329*m,z*r+.069*m,.182*m,.114*m,0xa5b759,a-1.5)
    }
  }
}

// The frontier fort has a compact, defended courtyard. The two curtain walls
// flank a sunken entrance, so the main hall can still fire over the gate.
function citadel(k,level){
  const {box,cyl,arch,quad,course,wedge,steps,plants,crown}=k
  const blocks=[0xc9b18c,0xc2a987,0xd0ba96,0xbda58a,0xc7b699,0xcbae86]
  const dressed=[0xd8c29c,0xd1ba95,0xdcc8a6,0xcdb794]
  const tiles=[0x2f5b5c,0x386866,0x2a5252,0x41706c,0x345f58,0x3a686e]
  const pigment=(i,paints)=>paints[Math.abs(Math.floor(sin(i*91.82)*2437))%paints.length]
  cyl(0,.064,0,.712,.213,0x93846f,.655,16,0x92836c)
  for(let s of [-1,1]){
    const start=s===1?.286:pi,end=s===1?pi:tau-.286
    course(0,.254,0,.521,.157,.228,8,blocks,start,end)
    course(0,.435,0,.519,.142,.143,9,blocks,start,end)
    course(0,.529,0,.504,.187,.059,9,dressed,start,end)
    for(let j=0;j<7;j++){
      const a=start+j*.439
      wedge(0,.615,0,.537,.136,a,a+.208,.13,blocks[j%6])
      wedge(0,.688,0,.528,.152,a-.012,a+.22,.029,dressed[j%4])
    }
    for(let i=0;i<3;i++){
      const a=s*(.692+i*.465)
      box(.66*sin(a),.388,.66*cos(a),.038,.132,.025,dark,a)
    }
    plants(s*.448,.469,1.036,.045)
    for(let j=0;j<5;j++){
      const a=s*(.461+.05*cos(j*.9))
      crown(.683*sin(a),.122+j*.047,.683*cos(a),.042,.066,[0x3d6338,0x748944,0x47693a][j%3],j)
    }
    for(let j=0;j<6;j++){
      const a=s*(1.66+.133*cos(j*1.88))+.188
      crown(.667*sin(a),.077+j*.087,.667*cos(a),.073,.092,[0x486939,0x718448,0x52743b][j%3],j)
    }
  }
  // Blockwork with alternating joints on all four elevations.
  box(0,.792,-.079,.609,1.373,.6,0x988368)
  for(let f=0;f<4;f++){
    const a=f*pi/2,u=sin(a),v=cos(a)
    const face=(x,y,r)=>[x*v+r*u,y,-.079+r*v-x*u]
    for(let j=0;j<12;j++){
      const n=4+j%2,h=.49+j*.083
      for(let i=0;i<n;i++){
        const x=-.309+.618*i/n,X=x+.618/n-.002
        quad(face(x,h,.313),face(X,h,.313),face(X,h+.081,.313),face(x,h+.081,.313),pigment(i+j*7+f,blocks),j===0||j===11?.78:1)
      }
    }
    for(let i of [-1,0,1]){
      const x=i*.179
      box(...face(x,1.236,.322),.083,.224,.031,dark,a)
      box(...face(x,1.245,.338),.055,.176,.012,0xffc269,a)
      box(...face(x,1.129,.329),.111,.032,.056,dressed[0],a)
      box(...face(x,1.247,.346),.059,.014,.009,wood,a)
      box(...face(x,1.459,.343),.079,.108,.093,blocks[1],a)
    }
    for(let i of [-1,1])box(...face(i*.309,1.019,.309),.067,.884,.062,dressed[2],a)
  }
  box(0,.977,-.079,.682,.048,.681,dressed[1])
  box(0,1.523,-.079,.761,.076,.757,dressed[0])
  const extra=(level-1)*.216
  if(level>1){
    box(0,1.536+extra/2,-.079,.677,extra+.047,.661,blocks[0])
    for(let j=-1;j<=1;j++){
      box(j*.182,1.545+extra/2,.261,.083,extra*.782,.031,dark)
      box(j*.182,1.545+extra/2,.272,.058,extra*.656,.023,glass)
    }
    for(let s of [-1,1]){
      const X=s*.418,H=level===3?1.268:.924
      cyl(X,H/2,.393,.151,H,blocks[0],.135,8)
      cyl(X,H,.393,.186,.071,dressed[0],.196,8)
      box(X,H-.178,.529,.048,.197,.02,dark)
      if(level===3)cyl(X,H+.25,.393,.192,.469,slate,.011,8)
      else for(let i=0;i<4;i++)box(X+.129*sin(i*pi/2),H+.088,.393+.129*cos(i*pi/2),.099,.124,.103,chalk)
    }
    if(level===3){
      k.hip(0,.746,.472,.209,.197)
      for(let s of [-1,1]){
        cyl(.41*s,.935,-.334,.144,1.875,stone,.123,8)
        cyl(.41*s,1.871,-.334,.168,.091,chalk,.178,8)
        cyl(.41*s,2.148,-.334,.202,.506,slate,.02,8)
      }
    }
  }
  k.hip(0,1.576+extra,-.079,.393,.417)
  // Flanking stair turrets rise to different levels above the parapet.
  for(let s of [-1,1]){
    const x=s*.441,z=s===1?-.184:-.066,y=s===1?1.254:1.032
    cyl(x,y/2,z,.182,y,blocks[1],.163,9)
    cyl(x,y-.038,z,.173,.081,dressed[2],.206,9)
    for(let i=-2;i<=2;i++){
      let a=i*tau/9
      box(x+.159*sin(a),y-.231,z+.159*cos(a),.04,.125,.023,dark,a)
    }
    for(let j=0;j<4;j++)
      cyl(x,y+.058+.116*j,z,.228-.055*j,.118,tiles[j],.161-.05*j,9)
  }
  box(0,.347,.508,.379,.61,.242,blocks[1])
  arch(0,.121,.621,.102,.063,.228,.105,dressed,7)
  box(0,.251,.636,.192,.273,.04,dark)
  for(let j=-2;j<=2;j++)box(j*.037,.239,.665,.031,.249,.023,pine[j+2])
  for(let h of [.153,.289])box(0,h,.681,.192,.019,.012,soot)
  box(0,.641,.501,.467,.067,.348,dressed[2])
  for(let j of [-1,1])box(.139*j,.726,.587,.111,.129,.139,blocks[0])
  k.pennant(0,1.023,.347,.2,.339)
  steps(0,.709,2,.279,.071)
  box(0,2.164+extra,-.079,.023,.344,.023,dark)
  for(let j=0;j<6;j++){
    const point=(i,b)=>[i*.068,2.321+extra-b*.123+.019*sin(i*1.13)-i*.006,-.08+.044*sin(i*1.31)]
    const a=point(j,0),b=point(j,1),c=point(j+1,1),d=point(j+1,0)
    quad(a,b,c,d,0x9a3a2b);quad(d,c,b,a,0x9a3a2b)
  }
}

export function workshop(id,level=1){
  const k=kit(level)
  let turn=-.31
  if(id==='citadel'){citadel(k,level);turn=-.408}
  else if(id==='arrow'||id==='watch')k.timberTower(id==='watch')
  else if(id==='well'){k.spring();turn=.24}
  else if(id==='wall'||id==='gate'){k.palisade(id==='gate');turn=0}
  else if(['mage','cannon','spire','frost','beam','necro','storm','phoenix','sentinel'].includes(id)){
    tower(k,id,level);turn=id==='cannon'?.741:-.263
  }
  else if(['spikes','fire','ice','poison','gravity','void'].includes(id)){trap(k,id,level);turn=0}
  else if(['claim','wire','ley','crystal','battery','transform','ritual','stabilize','reactor','portal'].includes(id))utility(k,id,level)
  else if(['shard','smelt','press','forge','dust','enchant','potions','spell','cells','plate','rsteel','artifact'].includes(id)){
    foundry(k,id,level);turn=id==='forge'||id==='shard'||id==='smelt'?.394:-.387
  }
  else if(['academy','outpost'].includes(id))hall(k,id,level)
  else if(['tree','seed','core'].includes(id))sacred(k,id,level)
  else if(id==='belt'){
    turn=0
    k.box(0,.037,0,1,.106,.518,dark)
    for(let s of [-1,1])k.box(0,.093,s*.274,1,.119,.068,wood)
    for(let i=0;i<8;i++)k.box(-.438+i*.125,.112,0,.097,.073,.464,i%4?slate:water)
    if(level>1)for(let s of [-1,1]){
      k.box(0,.138,s*.339,1,.161,.093,iron)
      k.box(0,.232,s*.339,1,.036,.09,copper)
      if(level===3)for(let i=-1;i<=1;i++){
        k.box(i*.368,.267,s*.334,.121,.342,.112,slate)
        k.box(i*.368,.464,s*.334,.12,.063,.128,foam)
        k.beam([i*.368,.452,s*.334],[i*.368,.504,0],.059,copper)
      }
    }
  }
  else throw new Error('Unknown workshop: '+id)
  return k.finish(id,turn)
}
