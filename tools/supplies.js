// node tools/supplies.js
// Bake the original 3D commodities once. The live HUD only reads a single texture.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, sep } from 'node:path'
import { names } from '../src/catalog.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const ids = [...Object.keys(names), 'mana', 'people']

async function bake(keys) {
  const T = await import('/vendor/three.module.min.js')
  const {cos,sin,PI,sqrt,abs}=Math, tau=2*PI
  const V=(x,y,z)=>new T.Vector3(x,y,z)
  let seed=135
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
  const pick=colors=>colors[Math.floor(rnd()*colors.length)]
  const shade=(color,factor)=>new T.Color(color).multiplyScalar(factor)
  const mats=new Map()
  const brass=0xe6a04c, gold=0xffd27a, iron=0x3b3841, ivory=0xffe9ad, bark=0x673025
  function material(color) {
    const c=new T.Color(color)
    const key=c.getHex()
    if(!mats.has(key))mats.set(key,new T.MeshStandardMaterial({color:c,side:T.DoubleSide,flatShading:true,roughness:.81}))
    return mats.get(key)
  }
  function at(p,x=0,y=0,z=0,ry=0,rz=0,rx=0){
    const g=new T.Group()
    g.position.set(x,y,z)
    g.rotation.set(rx,ry,rz,'YXZ')
    p.add(g)
    return g
  }
  function piece(p,c,geo,x=0,y=0,z=0){
    const m=new T.Mesh(geo,material(c))
    m.castShadow=m.receiveShadow=true
    m.position.set(x,y,z)
    p.add(m)
    return m
  }
  function poly(p,c,pts){
    const verts=[]
    for(let j=1;j<pts.length-1;j++)verts.push(...pts[0],...pts[j],...pts[j+1])
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    geo.computeVertexNormals()
    return piece(p,c,geo)
  }
  function loft(p,rings,colors,variation=.14){
    poly(p,colors[0],[...rings[0]].reverse())
    for(let j=1;j<rings.length;j++){
      const a=rings[j-1],b=rings[j]
      for(let i=0;i<a.length;i++){
        const k=(i+1)%a.length
        poly(p,shade(colors[j-1],1+variation*(2*rnd()-1)),[a[i],b[i],b[k],a[k]])
      }
    }
    poly(p,colors.at(-1),rings.at(-1))
  }
  function pottery(p,spec,palette,n=12,angle=0){
    loft(p,spec.map(([y,w,d=w,x=0,z=0])=>Array.from({length:n},(_,i)=>{
      const a=tau*i/n+angle
      return [x+w*cos(a),y,z+d*sin(a)]
    })),palette)
  }
  function bar(p,c,a,b,r,t=r,n=8){
    const start=V(...a),axis=V(...b).sub(start)
    const m=piece(p,c,new T.CylinderGeometry(t,r,axis.length(),n))
    m.position.copy(start).addScaledVector(axis,.5)
    m.quaternion.setFromUnitVectors(V(0,1,0),axis.normalize())
    return m
  }
  function line(p,c,pts,r=.022,n=5){
    for(let j=1;j<pts.length;j++)bar(p,c,pts[j-1],pts[j],r,r,n)
  }
  function band(p,c,y,r,h,n=12){return bar(p,c,[0,y-h*.5,0],[0,y+h*.5,0],r,r,n)}
  function blob(p,c,x,y,z,w,h=w,d=w,f=0){
    const m=piece(p,c,new T.DodecahedronGeometry(1,f),x,y,z)
    m.scale.set(w,h,d)
    return m
  }
  function hoop(p,c,x,y,z,r,tube,n=20){
    return piece(p,c,new T.TorusGeometry(r,tube,6,n),x,y,z)
  }
  function box(p,c,x,y,z,w,h,d){
    return piece(p,c,new T.BoxGeometry(w,h,d),x,y,z)
  }
  // Clipped corners, tapered sides and separate lighter chamfers catch the key.
  function billet(p,c,x,y,z,w,h,d,bevel=.044,taper=0,noise=0){
    const group=at(p,x,y,z), hw=w/2,hd=d/2
    const cuts=Array.from({length:4},()=>bevel*(.8+rnd()*.8))
    const slice=(Y,trim)=>[[hw-cuts[0]-trim,hd-trim],[-hw+cuts[1]+trim,hd-trim],
      [-hw+trim,hd-cuts[1]-trim],[-hw+trim,-hd+cuts[2]+trim],
      [-hw+cuts[2]+trim,-hd+trim],[hw-cuts[3]-trim,-hd+trim],
      [hw-trim,-hd+cuts[3]+trim],[hw-trim,hd-cuts[0]-trim]].map(([a,b])=>[a+(rnd()-.5)*noise,Y+(rnd()-.5)*noise,b+(rnd()-.5)*noise])
    loft(group,[slice(-h/2,bevel),slice(-h/2+bevel,0),slice(h/2-bevel,taper),slice(h/2,taper+bevel)],
      [shade(c,.55),c,shade(c,1.25),shade(c,1.03)],.08)
    return group
  }

  function timber(p,x,y,z,w,depth,tilt){
    const g=at(p,x,y,z,tilt,0,PI/2),top=depth*.5,n=11
    const rad=Array.from({length:n},()=>w*(.93+rnd()*.12))
    const ring=(Y,R)=>rad.map((r,i)=>[r*R*cos(tau*i/n),Y,r*R*sin(tau*i/n)])
    const a=ring(-top,1),b=ring(top,1)
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      poly(g,pick([0x9a4b27,0x74371f,0xb4562a,0x65301d]),[a[i],b[i],b[j],a[j]])
      const k=tau*i/n
      line(g,pick([0xc97637,0x54251d,0xef9855]),[[a[i][0],-top*.9,a[i][2]],[a[i][0]*1.06,top*(rnd()-.15),a[i][2]*1.06]],.013,4)
    }
    poly(g,0x79371c,a)
    poly(g,0x59261a,b)
    for(const [i,r] of [.91,.68,.59,.37,.24].entries()){
      poly(g,[0xffca79,0xc47d3f,0xffdf91,0xdf944c,0xffe69c][i],ring(top+.005+i*.005,r))
    }
    line(g,0x844328,[[.07,top+.03,.025],[.19,top+.03,.017],[w*.9,top+.03,.089]],.018,4)
    line(g,0x69301a,[[-.128,top+.03,-.15],[-.21,top+.03,-.22]],.015,4)
    bar(g,0x7a3b22,[0,top*.26,-.25],[-.085,top*.22,-w*1.22],.086,.055)
  }
  function wood(p){
    const g=at(p,0,0,0,-.20)
    timber(g,-.36,.35,-.08,.365,1.87,.015)
    timber(g,.335,.35,.08,.35,1.71,-.026)
    timber(g,0,.934,.04,.374,1.8,.02)
  }
  function masonry(p){
    const g=at(p,0,0,0,-.22)
    for(const [x,y,z,w,h,d,a,c] of [
      [-.49,.295,-.18,1.14,.59,1.28,.076,0xaaa89a],
      [.57,.272,-.17,.93,.55,1.06,-.07,0xc9bd9f],
      [.18,.266,.664,1.07,.56,.72,.13,0x979b93],
      [-.125,.858,-.22,1.31,.656,1.03,.018,0xdad1bb]
    ]){
      const q=billet(g,c,x,y,z,w,h,d,.097,.01,.092)
      q.rotation.y=a
      poly(q,shade(c,.65),[[-.21,h*.5,d*.5+.02],[-.12,h*.16,d*.5+.02],[-.08,h*.37,d*.5+.02]])
    }
  }
  function chunk(p,x,y,z,r,angle){
    const g=at(p,x,y,z,angle)
    g.scale.setScalar(r)
    const n=8,angles=Array.from({length:n},(_,i)=>tau*i/n+.23*rnd())
    const rings=[[-.55,.71],[-.08,1],[.51,.78],[.84,.47]].map(([h,w])=>angles.map(a=>{
      const r=w*(.82+rnd()*.36)
      return [cos(a)*r,h+.22*rnd(),sin(a)*r]
    }))
    loft(g,rings,[0x3b3033,0x52464b,0x746065,0x8d7370],.55)
    for(let i=0;i<13;i++){
      const a=rnd()*tau,wa=.42+rnd()*.39,h=.95-wa*wa*.74
      const x=wa*cos(a),z=wa*sin(a)
      const m=blob(g,pick([0xe88a40,0xe27d36,0xa74721,0xf3b067,0xcd5727]),x,h,z,.25,.25,.138)
      m.rotation.set(a*.5,a*2,.6)
    }
    for(let i=0;i<3;i++){
      const a=tau*(i+.46)/3
      const pts=[[.72,-.19],[.87,.15],[.85,.42],[.55,.72],[.4,.86]].map(([r,h])=>[r*cos(a+h*.2),h,r*sin(a+h*.2)])
      line(g,0xe48137,pts,.094)
    }
  }
  function ore(p){
    chunk(p,-.42,.44,-.06,.94,-.22)
    chunk(p,.54,.33,-.09,.65,.66)
    chunk(p,.14,.215,.75,.44,1)
  }
  function leaf(p,a,b,width,colors=[0x5b9838,0x97c54b]){
    const beg=V(...a),end=V(...b),mid=beg.clone().lerp(end,.52)
    const cross=end.clone().sub(beg).cross(V(.34,.66,.93)).normalize().multiplyScalar(width)
    const bump=mid.clone().add(V(0,.56*width,.12*width))
    for(const side of [-1,1]){
      const q=mid.clone().addScaledVector(cross,side)
      const color=colors[(side+1)/2]
      poly(p,color,[a,q.toArray(),bump.toArray()])
      poly(p,shade(color,1.15),[b,q.toArray(),bump.toArray()])
    }
  }
  function herbs(p){
    for(let j=0;j<5;j++){
      const g=at(p,(j-2)*.07,.04,rnd()*.32,0,(j-2)*.28-.28)
      const h=1.18+rnd()*.52
      bar(g,0x93a14b,[0,0,0],[0,h,0],.031,.013)
      for(let i=0;i<5;i++){
        const y=h*(.4+.12*i)
        leaf(g,[0,y,0],[i%2?.35:-.37,y+.33,rnd()*.42],.153,
          i>2?[0x559238,0xbadd54]:[0x2f7136,0x7ab53e])
      }
      if(j===1||j===3)for(let k=0;k<4;k++){
        blob(g,pick([0xf5b7b0,0xd16483]),.11*cos(k*2),h+.26+.06*k,.1*sin(k*2),.112)
      }
    }
    bar(p,0xd8a456,[-.06,.36,.13],[.006,.56,.13],.31,.286)
    bar(p,0x794623,[-.04,.414,.13],[-.03,.45,.13],.313)
  }
  function grain(p){
    for(let j=-2;j<=2;j++){
      const g=at(p,.1*j,.08,rnd()*.26,0,-.37+j*.23)
      const h=1.6-.22*abs(j)
      bar(g,0xc48c34,[0,0,0],[0,h+.41,0],.041,.021)
      for(let k=0;k<6;k++){
        const m=blob(g,k%2?0xfbd979:0xdca243,(k%2?.092:-.092),h-.47+.147*k,0,.105,.191,.115)
        m.rotation.z=k%2?-.58:.58
      }
      blob(g,0xffdf8c,0,h+.4,0,.095,.219,.1)
      leaf(g,[0,.46,0],[j%2?.25:-.33,h+.1,.14],.058,[0xc78628,0xf7cb54])
    }
    bar(p,0xae532b,[-.02,.293,.12],[.06,.48,.12],.315,.277)
  }
  function loaf(p){
    // Swept elliptical sections with four deep, flour-dusted scores.
    const g=at(p,0,.06,0,1.354)
    g.scale.set(1.008,1.16,1.083)
    const profile=[[-1,.1],[-.93,.55],[-.8,.86],[-.67,.96],[-.59,.97],[-.55,.77],[-.445,.78],[-.4,1],[-.22,1.04],[-.16,1.04],[-.128,.79],[.015,.8],[.055,1.05],[.28,1.03],[.33,1.01],[.355,.76],[.478,.74],[.51,.99],[.69,.93],[.82,.80],[.93,.53],[1,.09]]
    const sections=profile.map(([x,r])=>{
      const shape=sqrt(1-x**4)
      return Array.from({length:18},(_,j)=>{
        const a=tau*j/18,u=cos(a),v=sin(a)
        const rise=u>.51?r:Math.max(shape,r)
        return [x+v*.19*shape,Math.max(.045,.34+(u>0?rise:shape)*u*.627),v*.66*shape]
      })
    })
    for(let i=1;i<sections.length;i++){
      const a=sections[i-1],b=sections[i]
      for(let j=0;j<a.length;j++){
        const k=(j+1)%a.length,h=(a[j][1]+b[k][1])*.5
        const cut=[5,6,7,10,11,12,15,16,17].includes(i)&&h>.574
        const c=cut?0xffdf92:h<.15?0x92401e:h<.34?0xc26a25:h<.58?0xffa13a:h<.77?0xf48323:0xde681a
        poly(g,shade(c,.94+rnd()*.12),[a[j],b[j],b[k],a[k]])
      }
    }
    for(let i=0;i<34;i++){
      const x=1.52*(rnd()-.5),z=.9*(rnd()-.5)
      const y=.34+.633*sqrt(Math.max(.01,1-(z/.687)**2-x**4))
      blob(g,ivory,x+.085*z,y,z,.033,.017,.018)
    }
  }
  function refined(p){
    for(let j=0;j<3;j++)for(let i=0;i<2;i++){
      const g=at(p,0,0,0,-.42)
      const m=billet(g,pick([0xe4a45a,0xeebb79,0xce8247]),0,.14+j*.264,.3-i*.61,2.21,.26,.61,.026)
      for(let k=0;k<3;k++)box(m,k===1?0xaf6734:0xffc580,.145*rnd(),-.057+k*.054,.306,1+rnd()*.88,.017,.003)
    }
    for(const x of [-.7,.7]){
      const g=at(p,0,0,0,-.42)
      for(const a of [0,.072])box(g,0x70432e,x+a,.41,0,.052,.825,1.268)
    }
  }
  function bottle(p,c,light,cap=brass){
    // Opaque painted reflection bands preserve the translucent read at 20px.
    pottery(p,[[.01,.4],[.105,.57],[.32,.733],[.645,.794],[.84,.765],[.974,.694],[1.188,.42],[1.25,.276],[1.56,.278]],
      [shade(c,.56),shade(c,.72),c,shade(c,1.26),light,shade(c,.6),shade(light,.7),shade(light,.53),light],12)
    band(p,cap,1.396,.335,.12)
    band(p,ivory,1.532,.35,.101)
    band(p,0x824830,1.648,.231,.176)
    band(p,0xd78643,1.741,.227,.046)
    poly(p,0xe2fff1,[[-.287,1.189,.334],[-.116,1.206,.402],[-.184,.956,.69],[-.433,.942,.591]])
    poly(p,0xeafffa,[[-.45,.814,.676],[-.299,.827,.735],[-.349,.52,.713],[-.435,.596,.69]])
    blob(p,0xd2fff5,.412,.482,.651,.062)
    blob(p,shade(light,1.65),.41,.688,.676,.118)
    line(p,shade(light,1.66),[[.57,.291,.476],[.659,.449,.424],[.729,.574,.336]],.024)
  }
  function mana(p){bottle(p,0x04b6c2,0x74ffee)}
  function person(p){
    p.rotation.y=.09
    const face=0xffb77d, hair=0x5b3224
    pottery(p,[[0,.23,.18],[.06,.56,.38],[.18,.801,.456],[.45,.73,.411],[.57,.4,.29],[.64,.2,.19]],[0x593327,0x9a4a2e,0xc36032,0xbc5424,0xd9834b,0xffffff])
    band(p,face,.65,.25,.42)
    for(const s of [-1,1]){
      line(p,0x693a24,[[s*.525,.52,.297],[s*.438,.474,.379],[s*.365,.125,.379]],.058)
      blob(p,brass,s*.41,.319,.397,.067)
      poly(p,0xffdeb0,[[0,.286,.456],[s*.365,.536,.336],[s*.23,.699,.22],[0,.52,.33]])
      blob(p,hair,s*.357,1.019,-.154,.27,.449,.33)
      blob(p,hair,s*.43,.863,-.046,.227,.254,.249)
      blob(p,0xd98354,s*.503,1.04,.043,.125,.166,.088)
    }
    pottery(p,[[.708,.11,.15,0,.1],[.785,.309,.325,0,.095],[.998,.504,.454],[1.29,.527,.465],[1.541,.42,.392],[1.675,.265,.261]],
      [0xb96342,face,shade(face,1.13),face,face,face],12,PI/12)
    for(const s of [-1,1]){
      const x=.212*s
      blob(p,hair,s*.454,1.254,.12,.117,.249,.227)
      blob(p,0x4b382e,x,1.139,.433,.038,.063,.024)
      bar(p,hair,[s*.124,1.237,.448],[s*.299,1.249,.372],.028,.022)
      blob(p,0xe57f55,.269*s,1.008,.395,.083,.039,.041)
    }
    blob(p,0xfbaf79,0,1.018,.463,.075,.084,.094)
    line(p,0x894426,[[-.11,.917,.446],[.02,.894,.438],[.126,.923,.443]],.015)
    const hat=at(p,0,1.438,0,0,-.055,-.14)
    pottery(hat,[[-.03,.848],[.04,.866],[.078,.554],[.233,.531],[.498,.392],[.539,.297]],
      [0xae5e27,0xffcb6e,0x6c3a22,0xe99a3b,0xffc05a,0xf6c063],16)
    band(hat,0x422b24,.159,.562,.087,16)
  }
  function ingots(p){
    const g=at(p,0,0,0,-.42)
    const top=0xc7b093,side=0x977e69
    for(const [x,y,z,c] of [[0,.216,.33,side],[.094,.216,-.34,top],[-.03,.633,0,top]]){
      billet(g,c,x,y,z,1.68,.422,.735,.044,.092)
    }
  }
  function steel(p){
    const g=at(p,0,0,0,-.36)
    for(let i=0;i<3;i++){
      const m=billet(g,[0x96adc4,0x7792a8,0xd1dfef][i],0,.128+i*.259,0,2.12,.257,.905,.043)
      m.rotation.y=(i-1)*.415
      for(const z of [-.15,.15])box(m,0x617484,-.83,.126,z,.085,.006,.185)
    }
  }
  function flakes(p){
    // Mana fragments are broken pieces of a thin, translucent cast tablet.
    for(const [x,y,z,w,a,b] of [
      [.52,.22,.25,.615,-.29,-.31],[-.407,.26,.236,.74,-.41,.14],[-.02,.561,-.39,.77,.60,.745]
    ]){
      const g=at(p,x,y,z,a,.11,b)
      g.scale.setScalar(w)
      const points=[[-1,-.29],[-.04,-.91],[.727,-.524],[.943,.613],[.103,.799],[-.5,.184]]
      const facet=(h,f)=>points.map(([u,v])=>[u*f,h,v*f])
      loft(g,[facet(-.22,.889),facet(-.04,1),facet(.24,.972),facet(.278,.791)],
        [0x135179,0x19a8bc,0xb8faff,0x51d9e6],.23)
      poly(g,0x9cfff9,[[-.68,.291,-.27],[.51,.291,-.31],[.227,.291,-.151]])
      poly(g,0x24b4ce,[[-.36,.285,.095],[.638,.285,.367],[.124,.285,.602]])
    }
  }
  function shards(p){
    const cs=[0x6d479b,0xb86dcc,0xecc2fe]
    for(let j=-1;j<=1;j++){
      const g=at(p,j*.367,.09,j===0?-.13:.176,.77*j,-j*.5-.14)
      const h=j===0?1.884:j===1?1.157:.985
      pottery(g,[[0,.12],[.29,.323],[h*.682,.329],[h,.01,.015,-.114,.02]],cs,5,j)
      poly(g,shade(cs[2],1.12),[[-.243,h*.64,.25],[-.026,h*.63,.326],[-.08,h*.17,.314]])
    }
  }
  function bowl(p){
    pottery(p,[[.01,.47],[.17,.488],[.367,.748],[.613,.87],[.681,.875]],
      [0x754226,0xa66632,0xc59238,0xffcf68,0xf0ae58])
    band(p,0x793f22,.592,.884,.067)
    for(let i=0;i<61;i++){
      const a=tau*rnd(),r=.706*sqrt(rnd()),y=1.011-r*.4
      const m=blob(p,pick([0xddc8ff,0xca7cfc,0x9e51ea,0xe0adf1,0xc786f9]),cos(a)*r,y,sin(a)*r,.114+rnd()*.083)
      m.rotation.y=a
    }
  }
  function ink(p){
    pottery(p,[[0,.506],[.135,.621],[.591,.676],[.756,.51],[.80,.309],[1,.311]],[0x201f46,0x3b386e,0x585896,0x292e62,0x613f3c,0x232033],8)
    band(p,gold,.955,.38,.135)
    band(p,0x19172f,1.037,.269,.073)
    band(p,brass,.185,.636,.081,8)
    const f=at(p,0,.876,0,.46,-.581)
    bar(f,gold,[0,0,0],[0,1.7,0],.035,.011)
    for(let i=0;i<10;i++){
      const y=.39+i*.128,r=.311*sin((i+1)/11*PI)**.58
      for(const s of [-1,1])poly(f,s===1?0xffe7bd:0xd1b183,[[0,y,0],[s*r,y+.249,0],[s*r*.98,y+.427,0],[0,y+.152,0]])
    }
    poly(f,ivory,[[0,1.41,0],[.097,1.65,0],[.061,1.91,0],[-.149,1.76,0]])
  }
  function glyph(p,c,z){
    const a=[[0,.43,z],[-.254,.012,z],[0,-.38,z],[.26,.012,z],[0,.43,z]]
    line(p,c,a,.046)
    line(p,c,[[-.456,.18,z],[0,-.074,z],[.456,.18,z]],.037)
    blob(p,c,0,.14,z,.075)
  }
  function enchanted(p){
    const g=billet(p,0x587689,0,.77,0,1.353,1.573,.855,.125,.066,.036)
    glyph(g,0x6cfff1,.418)
    line(g,0xc0fff0,[[0,.43,.42],[0,.66,.42]],.04)
  }
  function cells(p){
    for(let i=0;i<2;i++){
      const g=at(p,i?.315:-.315,.1,i?-.2:.225,0,i?-.11:.084)
      band(g,0x164f61,.633,.429,1.24,8)
      for(let j=0;j<4;j++)band(g,j===2?0xbcfff4:0x24e2de,.331+j*.21,.452,.138,8)
      for(const y of [.11,1.166]){
        band(g,0x744124,y,.498,.223,8)
        band(g,brass,y+.059,.504,.106,8)
      }
      for(const a of [0,PI*.5,PI,PI*1.5])bar(g,brass,[.461*cos(a),.2,.461*sin(a)],[.461*cos(a),1.19,.461*sin(a)],.046)
      band(g,gold,1.338,.221,.159)
    }
  }
  function spells(p){
    const g=at(p,0,.787,0,-.05,0,-.43)
    for(let i=0;i<2;i++){
      const r=at(g,i===0?-.22:.22,i===0?0:-.064,0,0,i?.08:-.047)
      band(r,i?0xecc37c:0xffdda2,0,.279,1.852)
      for(let j=0;j<4;j++)band(r,j%2?0xffdf9a:0xab5e32,.927+.003*j,.237-j*.043,.012)
      band(r,0xae3132,-.035,.306,.249)
    }
    bar(g,0x932931,[0,-.06,.286],[0,-.06,.398],.235,.231,9)
    bar(g,brass,[0,-.06,.395],[0,-.06,.411],.116,.121,6)
    for(let j=-1;j<2;j+=2)bar(g,0xd33339,[0,-.126,.299],[j*.301,-.521,.331],.082,.094,4)
  }
  function plates(p){
    const g=at(p,0,.45,0,-.07,0,.6)
    for(let j=0;j<3;j++){
      const m=billet(g,[0x63748c,0xa7b5cc,0x425166][j],0,j*.249,0,1.506,.246,1.51,.062)
      m.rotation.y=j*.101
      box(m,brass,0,-.03,.752,1.24,.044,.022)
      if(j===2)glyph(at(m,0,.128,0,0,0,-PI/2),gold,.016)
    }
  }
  function reagents(p){
    bottle(at(p,-.255,.046,0,0,.176),0x8fc823,0xe0fa91)
    const g=at(p,.565,.08,.43,0,-.19)
    g.scale.setScalar(.767)
    bottle(g,0xe64127,0xffab4a)
  }
  function sword(p,fire){
    const g=at(p,0,1.077,0,.46,-.62)
    const c=fire?0x75252b:0x557785,glow=fire?0xff702e:0x6effee
    for(const side of [-1,1]){
      poly(g,shade(c,side===1?.55:1.5),[[0,-.562,.14],[.279*side,-.502,0],[.221*side,.751,0],[0,1.475,.036]])
      poly(g,fire?0xf36a30:0xb9ebff,[[.279*side,-.502,0],[.326*side,-.516,0],[.286*side,.806,0],[0,1.475,.036],[.221*side,.751,0]])
      bar(g,brass,[0,-.571,0],[side*.465,-.379,0],.114,.057)
      if(fire)for(let j=0;j<3;j++){
        const y=.363*j-.244
        poly(g,glow,[[side*.26,y,.127],[side*(.55-.084*j),y+.331,.025],[side*.015,y-.159,.156]])
        poly(g,c,[[side*.26,y+.09,.149],[side*(.55-.084*j),y+.331,.025],[side*.015,y-.07,.166]])
      }
    }
    if(!fire)glyph(g,glow,.136)
    bar(g,bark,[0,-.57,0],[0,-1.06,0],.099)
    blob(g,gold,0,-1.073,0,.135)
    blob(g,glow,0,-.566,.14,.136)
  }
  function voidOrb(p){
    const g=at(p,0,.754,0,.37,.5)
    blob(g,0x382252,0,0,0,.71,.71,.71,1)
    for(let i=0;i<2;i++){
      const rim=hoop(g,i?0x995bdf:0xe6aeff,0,0,0,.89+i*.145,.055-i*.024)
      rim.rotation.x=1.395
    }
    const pts=[]
    for(let i=0;i<30;i++){
      const a=i*.286,r=.023*i
      pts.push([r*cos(a),r*sin(a),sqrt(.526-r*r)])
    }
    line(g,0xbb65ff,pts,.036)
  }
  function living(p){
    const g=at(p,0,.734,0,.388,-.545)
    timber(g,0,0,0,.405,1.54,.03)
    const shoot=at(p,0,.826,0,0,-.157)
    bar(shoot,0x975527,[0,0,0],[.227,.876,0],.132,.044)
    leaf(shoot,[.138,.606,0],[-.435,1.183,.076],.244)
    leaf(shoot,[.151,.604,0],[.815,.99,.085],.257,[0x83b832,0xd0ef5b])
    leaf(shoot,[.187,.596,0],[.215,1.333,-.26],.196)
  }
  function relic(p){
    pottery(p,[[0,.51],[.166,.522],[.294,.241],[.67,.139],[.85,.59],[1.22,.758],[1.45,.82]],
      [0xb68142,gold,brass,0xd68627,0x995427,0xffcf68,0x906026])
    band(p,0x2c8273,1.11,.744,.17)
    band(p,gold,1.465,.86,.082)
    band(p,0x633615,1.503,.693,.02)
    for(const x of [-.815,.815])hoop(p,brass,x,1.032,0,.328,.077)
    blob(p,0x39ab94,.248,1.079,.676,.149)
  }
  function artifact(p){
    for(let i=0;i<2;i++){
      const g=at(p,i?.515:-.187,i?.414:.793,i?.396:0,.05,i?.24:.01,-.41)
      if(i)g.scale.setScalar(.66)
      hoop(g,i?0xab5b35:brass,0,0,0,.586,.143,12)
      hoop(g,0xffde94,0,0,.11,.568,.048,12)
      for(let j=0;j<10;j++){
        const a=tau*j/10
        const t=at(g,0,0,0,0,a)
        box(t,i?0xc76f38:brass,0,.762,0,.221,.235,.226)
        if(j%2===0)box(t,brass,0,.37,0,.125,.429,.133)
      }
      hoop(g,0xc57c37,0,0,0,.208,.102,10)
      bar(g,iron,[0,0,.016],[0,0,.211],.152,.148,6)
    }
  }
  function core(p){
    const g=at(p,0,1,0,.36,.34)
    blob(g,0xfbb342,0,0,0,.511,.511,.511)
    blob(g,0xfff6b4,0,0,.147,.4,.4,.4)
    for(let i=0;i<3;i++){
      const m=hoop(g,[0xb16a3a,0xffdb7a,0xe99b32][i],0,0,0,.821+i*.104,.067,24)
      if(i<2)m.rotation[i?'x':'y']=1.307
    }
    for(let i=0;i<4;i++)blob(g,gold,cos(i*PI/2),sin(i*PI/2),0,.129)
  }
  function sprout(p){
    const g=at(p,0,0,0,.288)
    pottery(g,[[0,.22],[.245,.616],[.56,.607],[.794,.386],[.969,.057]],
      [0x7d4724,0xc7762c,0xf7b54d,0xffdc77,0xffc859],10)
    for(let i=0;i<5;i++){
      const a=tau*i/5
      const q=at(g,0,0,0,a)
      leaf(q,[0,.083,.246],[.083,.716,.698],.311,[0x395f39,0x76b13d])
    }
    line(g,0x729033,[[0,.84,0],[.112,1.26,0],[-.025,1.654,0]],.049)
    leaf(g,[.102,1.22,0],[-.739,1.503,0],.258)
    leaf(g,[.107,1.223,0],[.751,1.83,0],.274,[0x83b832,0xd0ef5b])
  }
  function sparks(p){
    for(const [x,y,z,r] of [[0,1,0,1],[.742,1.669,0,.409],[-.732,.569,.248,.359]]){
      const g=at(p,x,y,z,.461,0,-.43)
      for(let j=0;j<8;j++){
        const a=tau*j/8
        const m=at(g,0,0,0,0,a)
        const h=r*(j%2?.58:j%4?.846:1.12)
        poly(m,gold,[[-.183*r,.057*r,0],[0,h,0],[0,0,.162*r]])
        poly(m,0xe18631,[[.183*r,.057*r,0],[0,h,0],[0,0,.162*r]])
      }
      blob(g,0xfff5a5,0,0,.085*r,.272*r)
    }
  }
  function primordial(p){
    const g=at(p,0,0,0,0,-.167)
    pottery(g,[[0,.237],[.215,.465],[.859,.682],[1.124,.539],[1.321,.265],[1.558,.26],[1.642,.343]],
      [0x8e382a,0xbf4130,0xf18132,0x9d3928,0x5f3329,0xf5b650,0x77311f])
    for(const side of [-1,1]){
      const h=hoop(g,brass,.541*side,1.204,0,.314,.071)
      h.scale.y=1.168
    }
    band(g,gold,.38,.544,.084)
    band(g,0xffdd75,1.65,.238,.052)
    for(let i=0;i<3;i++)blob(g,i?0xffb526:0xffdd6b,-.095*i,1.79+i*.139,0,.168-i*.039,.265-i*.028,.141)
  }
  const models={
    wood,stone:masonry,ironore:ore,manashards:flakes,herbs,grain,food:loaf,
    ironingots:ingots,refinedlumber:refined,crystaldust:bowl,arcaneink:ink,enchantedstone:enchanted,
    steel,manabatteries:cells,spellcomponents:spells,runicplates:plates,alchemicalreagents:reagents,
    dragonsteel:p=>sword(p,true),soulcrystals:shards,voidessence:voidOrb,livingwood:living,ancientrelics:relic,
    runicsteel:p=>sword(p,false),artifactcomponents:artifact,celestialcore:core,worldseed:sprout,divinesparks:sparks,primordialessence:primordial,
    mana,people:person
  }

  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(384,384)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const world=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,45)
  world.add(new T.HemisphereLight(0xfff5ef,0xc7bded,1.04))
  const light=(c,n,x,y,z)=>{
    const lamp=new T.DirectionalLight(c,n)
    lamp.position.set(x,y,z)
    world.add(lamp)
    return lamp
  }
  const sun=light(0xfff1db,2.54,-4,6,3)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-2.1,right:2.1,top:2.9,bottom:-1.3,near:.2,far:23})
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias=.006
  sun.shadow.bias=-.00021
  light(0xc5e4ff,1.66,2,2.2,-3)
  const fill=light(0xffdcb9,.47,0,.05,3)
  const atlas=document.createElement('canvas'),ctx=atlas.getContext('2d')
  atlas.width=768;atlas.height=640
  ctx.imageSmoothingQuality='high'
  for(const [i,id] of keys.entries()){
    seed=151+i
    const p=at(world)
    models[id](p)
    fill.intensity=id==='people'?1.44:.54
    p.updateMatrixWorld(true)
    cam.position.set(5,id==='people'?2.1:id==='food'?6.73:5.13,9.6)
    cam.lookAt(0,0,0);cam.updateMatrixWorld()
    const bounds=new T.Box3()
    p.traverse(m=>{
      if(!m.isMesh)return
      const pos=m.geometry.attributes.position
      const mv=new T.Matrix4().multiplyMatrices(cam.matrixWorldInverse,m.matrixWorld)
      const pt=new T.Vector3()
      for(let j=0;j<pos.count;j++)bounds.expandByPoint(pt.fromBufferAttribute(pos,j).applyMatrix4(mv))
    })
    const midpoint=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
    const r=Math.max(size.x,size.y)/1.853
    Object.assign(cam,{left:midpoint.x-r,right:midpoint.x+r,top:midpoint.y+r+.031*r,bottom:midpoint.y-r+.031*r})
    cam.updateProjectionMatrix()
    renderer.render(world,cam)
    ctx.save()
    ctx.translate((i%6)*128,Math.floor(i/6)*128)
    if(id!=='divinesparks'){
      ctx.save()
      ctx.translate(64,60+size.y/r*30)
      ctx.scale(Math.min(58,size.x/r*31),11)
      const grad=ctx.createRadialGradient(0,0,0,0,0,1)
      grad.addColorStop(0,'#130d10a3');grad.addColorStop(.64,'#120a1348');grad.addColorStop(1,'#120d0f00')
      ctx.fillStyle=grad
      ctx.fillRect(-1,-1,2,2)
      ctx.restore()
    }
    ctx.drawImage(renderer.domElement,0,0,128,128)
    ctx.restore()
    p.traverse(m=>m.geometry?.dispose())
    world.remove(p)
  }
  return atlas.toDataURL('image/webp',.965).split(',')[1]
}

const browser=await chromium.launch({channel:'chromium'})
try{
  const page=await browser.newPage()
  page.on('pageerror',e=>console.error(e.message))
  await page.route('http://local/**',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Material atlas</title>'})
    const file=resolve(root,path.slice(1))
    if(!file.startsWith(resolve(root)+sep))return route.abort()
    return route.fulfill({path:file})
  })
  await page.goto('http://local/')
  const bytes=Buffer.from(await page.evaluate(bake,ids),'base64')
  if(bytes.toString('ascii',8,12)!=='WEBP')throw Error('WebP encoding failed')
  await mkdir(resolve(root,'assets/goods'),{recursive:true})
  await writeFile(resolve(root,'assets/goods/supplies.webp'),bytes)
  console.log(ids.length,'models,',bytes.length,'bytes')
}finally{
  await browser.close()
}
