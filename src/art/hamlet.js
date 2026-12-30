import * as T from 'three'

// All timber buildings share the same bay spacing, plaster and slate. Small
// changes in pitch, framing and yard equipment identify their trades at a distance.
const beam=0x694129, oak=0x945f36, plank=0xb6804f, end=0xdfac6d, shade=0x422c25
const wall=0xe8c998, stone=0xa69582, sill=0xd2b892, brick=0xac5941
const iron=0x393a39, glass=0xffd27a, red=0x983932, flax=0xffe4b1
const slate=[0x244851,0x396c72,0x518286,0x4a6c70,0x56817a], moss=[0x2d4e43,0x456654,0x5d7861,0x465b46,0x627754]
const green=[0x405831,0x668236,0xabb545]
const millYaw=-.23, millX=-.293, millZ=-.378
const unitBox=new T.BoxGeometry(1,1,1).toNonIndexed()
const pebble=new T.IcosahedronGeometry(1), bud=new T.OctahedronGeometry(1)
const up=new T.Vector3(0,1,0), pi=Math.PI
const cylinders=new Map()
function drum(top,bottom,height,n,open){
  const key=[top,bottom,height,n,open].join('/')
  if(!cylinders.has(key))cylinders.set(key,new T.CylinderGeometry(top,bottom,height,n,1,open).toNonIndexed())
  return cylinders.get(key)
}

// Emit a single non-indexed vertex-coloured mesh, keeping the rotor independent.
function builder(seed){
  const xyz=[],rgb=[],point=new T.Vector3(),color=new T.Color()
  let transform=new T.Matrix4()
  function rand(){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296
  }
  function place(x,y,z,rot,scale,fn){
    const old=transform
    transform=old.clone().multiply(new T.Matrix4().makeTranslation(x,y,z))
      .multiply(new T.Matrix4().makeRotationY(rot)).scale(new T.Vector3(scale,scale,scale))
    fn()
    transform=old
  }
  function vertex(x,y,z,m,gain=1){
    point.set(x,y,z).applyMatrix4(m)
    xyz.push(point.x,point.y,point.z)
    rgb.push(color.r*gain,color.g*gain,color.b*gain)
  }
  function tri(c,a,b,d,tone=1){
    color.set(c).multiplyScalar(tone)
    for(const p of [a,b,d])vertex(...p,transform)
  }
  function quad(c,a,b,d,e,tone=1){
    tri(c,a,b,d,tone);tri(c,a,d,e,tone)
  }
  // A wash across a surface without a second material or transparent decal.
  function wash(c,a,b,d,e,low,high){
    color.set(c)
    vertex(...a,transform,low);vertex(...b,transform,low);vertex(...d,transform,high)
    vertex(...a,transform,low);vertex(...d,transform,high);vertex(...e,transform,high)
  }
  function shape(geo,c,x,y,z,w=1,h=1,d=1,q=new T.Quaternion(),variation=0){
    const p=geo.attributes.position
    const m=transform.clone().multiply(new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d)))
    color.set(c)
    for(let i=0;i<p.count;i++){
      if(variation&&i%3===0)color.set(c).multiplyScalar(1+(rand()-.5)*variation)
      vertex(p.getX(i),p.getY(i),p.getZ(i),m)
    }
  }
  function box(c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    shape(unitBox,c,x,y,z,w,h,d,new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)))
  }
  function post(c,x,y,z,r,h,top=r,n=8,open=false){
    shape(drum(top,r,h,n,open),c,x,y,z)
  }
  function rock(c,x,y,z,w,h,d,small=false){
    shape(small?bud:pebble,c,x,y,z,w,h,d,new T.Quaternion().setFromEuler(new T.Euler(rand()*.3,rand()*pi,rand()*.45)),.28)
  }
  function stick(c,a,b,t,d=t){
    const v=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]), length=v.length()
    shape(unitBox,c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,t,length,d,
      new T.Quaternion().setFromUnitVectors(up,v.normalize()))
  }
  function finish(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    geo.computeVertexNormals()
    return new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,flatShading:true}))
  }
  return {rand,place,tri,quad,wash,shape,box,post,rock,stick,finish}
}

export function hamlet(id,level=1){
  const group=new T.Group()
  const kit=builder([...id].reduce((s,k)=>s*5+k.charCodeAt(0),1))
  const {rand,place,tri,quad,wash,shape,box,post,rock,stick}=kit
  const smallBarn=id==='farm'
  const expanded=level>=2, master=level>=3
  const clay=[0x753b32,0xb45b3e,0xd48a5c,0x91402e,0xbe634b]
  // Gabled roof along Z, flared courses of slate with irregular offsets.
  function roof(w,d,y,h,tiles=slate,front=wall,over=.075){
    const x=w/2,z=d/2,span=x+over,len=z+over,rise=h+over*.83
    const ridge=y+h+.032
    tri(front,[-x,y,z],[x,y,z],[0,y+h,z])
    tri(front,[x,y,-z],[-x,y,-z],[0,y+h,-z])
    box(beam,0,y,z,w+.035,.047,.046)
    box(beam,0,y+h*.46,z,.041,h*.94,.043)
    const rows=Math.max(3,Math.ceil(span/(smallBarn?.121:.1))), cols=Math.ceil(len/(smallBarn?.096:.075))
    const level=t=>ridge-rise*t-.045*Math.sin(pi*t)
    for(const a of [-1,1]){
      const e=span*a
      box(shade,e,level(1)-.013,0,.036,.043,2*len)
      box(oak,e*1.012,level(1)-.024,0,.037,.018,2*len+.019)
      for(let row=0;row<rows;row++){
        const s=row/rows,t=(row+1)/rows,lo=level(t),hi=level(s)
        const edge=k=>a*len*((2*k+((row%2&&k>0&&k<cols) ? .75 : 0))/cols-1)
        // Recessed felt below the joints. Thin lit lips break the silhouette.
        quad(tiles[0],[s*e,hi,-a*len],[s*e,hi,a*len],[t*e,lo,a*len],[t*e,lo,-a*len],.68)
        for(let j=0;j<cols;j++){
          const l=edge(j),r=edge(j+1)-a*.005
          const tint=.83+rand()*.35+(1-t)*.115
          const patina=rand(), pigment=patina<.062?tiles[4]:patina<.3?tiles[3]:tiles[1]
          const dr=.004+rand()*.011
          const lip=.012+rand()*.009, ledge=t*e+a*dr
          const left=[ledge,lo+lip-dr,l],right=[ledge,lo+lip-dr,r]
          wash(pigment,[s*e,hi+.002,l],[s*e,hi+.002,r],right,left,.71*tint,1.1*tint)
          quad(tiles[0],left,right,[ledge,lo-dr-.003,r],[ledge,lo-dr-.003,l])
          if(!smallBarn&&rand()<.33){
            const y1=lo+lip-dr+.004,y2=hi+.008
            const pt=(u,v)=>[ledge+(s*e-ledge)*v,y1+(y2-y1)*v,l+(r-l)*u]
            const c=rand()<.13?0x97875a:tiles[2]
            // Mineral streaks following the fall of the roof.
            quad(c,pt(.12,.41),pt(.19,.51),pt(.31,.09),pt(.13,.076),.91)
            tri(c,pt(.51,.23),pt(.79,.03),pt(.44,.026),.94)
          }
        }
        for(const side of [-1,1]){
          stick(oak,[s*e,hi-.011,side*len],[t*e,lo-.011,side*len],.044,.043)
        }
        if(row>0&&row<rows-1&&w>.49){
          const frontX=a*x*(row/rows),high=level(s)
          stick(beam,[frontX,y,z+.014],[frontX,high-.029,z+.014],.023)
        }
      }
      // The underside is visible at the open gables.
      const u=a*len
      quad(shade,[0,ridge-.066,u],[0,ridge-.066,-u],[e,level(1)-.028,-u],[e,level(1)-.028,u])
    }
    const pieces=Math.ceil(len/.119)
    for(let i=0;i<pieces;i++){
      const z0=(2*i/pieces-1)*len-.018,z1=(2*(i+1)/pieces-1)*len+.018
      const tone=.84+rand()*.24
      for(const side of [-1,1]){
        const a=[0,ridge+.05,z0*side],b=[0,ridge+.042,z1*side]
        quad(tiles[2],a,b,[side*.062,ridge-.002,z1*side],[side*.062,ridge+.008,z0*side],tone)
      }
    }
    box(tiles[0],0,ridge-.009,0,.067,.044,len*2+.036)
  }
  function windowPane(x,y,z,w=.134,h=.17,lit=true,shutters=false){
    box(shade,x,y,z,w+.035,h+.04,.032)
    const a=x-w*.5,b=x+w*.5,lo=y-h*.5,hi=y+h*.5
    wash(lit?glass:0x52717a,[a,lo,z+.022],[b,lo,z+.022],[b,hi,z+.022],[a,hi,z+.022],lit?1.93:1.24,.72)
    box(beam,x,y,z+.03,.013,h,.012)
    box(beam,x,y+.016,z+.031,w,.013,.012)
    box(oak,x,y-h/2-.018,z+.025,w+.057,.027,.066)
    if(shutters){
      box(plank,x,hi+.022,z+.021,w+.069,.021,.057)
      for(const side of [-1,1]){
        const angle=-side*(.36+rand()*.29)
        place(x+(w*.5+.021)*side,y,z+.018,angle,1,()=>{
          const center=w*side*.249
          box(shade,center,0,0,w*.5,h+.014,.019)
          box(0x98623b,center,0,.009,w*.453,h*.95,.018)
          for(const t of [-1,1])box(beam,center,h*t*.32,.021,w*.46,.016,.009)
        })
      }
    }
  }
  function door(x,z,w=.196,h=.32){
    box(shade,x,h/2+.04,z,w+.057,h+.04,.042)
    box(oak,x,h/2+.04,z+.024,w,h,.02)
    const planks=Math.ceil(w/.061)
    for(let i=0;i<planks;i++){
      const l=x+w*(i/planks-.5),r=l+w/planks-.006
      wash(i%3===2?plank:oak,[l,.045,z+.035],[r,.045,z+.035],[r,h+.031,z+.035],[l,h+.031,z+.035],.51,.97)
    }
    for(const a of [-1,1])box(beam,x,h/2+.04+a*h*.33,z+.04,w,.023,.017)
    box(shade,x+w*.29,h*.51+.04,z+.044,.024,.029,.018)
    box(beam,x,h+.06,z,w+.095,.05,.075)
    box(sill,x,.041,z+.064,w+.084,.086,.152)
    if(!smallBarn){
      for(let j=0;j<4;j++){
        const px=x+(.5-j%2)*w*.33
        rock(j%2?stone:sill,px,.015,z+.129+j*.042,w*.45,.043,.068)
      }
    }
  }
  function stack(x,z,y,w=.125){
    box(brick,x,y-.245,z,w,.54,w)
    for(let j=0;j<7;j++){
      const lo=y-.043-j*.048
      for(let side of [0,1]){
        place(x,lo,z,side*pi/2,1,()=>{
          const c=j%2?.63:.32
          for(let k of [0,1]){
            const l=(k?c:0)*w-w*.5,r=(k?1:c)*w-w*.5-.003
            quad([0xcd7955,0xd38665,0xa94e32,0xb96345][j+side+k&3],[l,-.041,.504*w],[r,-.041,.504*w],[r,0,.504*w],[l,0,.504*w])
          }
        })
      }
    }
    box(0x774332,x,y,z,w+.039,.047,w+.037)
    box(0xcc7e57,x,y+.04,z,w+.011,.039,w+.011)
    box(shade,x,y+.061,z,w*.68,.005,w*.68)
  }
  function stonework(x,z,width,angle,y,mat){
    place(x,0,z,angle,1,()=>{
      const count=Math.ceil(width/.154)
      for(let k=0;k<2;k++){
        const edge=j=>width*((j===0||j===count?j:j+k*.36)/count-.5)
        for(let i=0;i<count;i++){
          const l=edge(i)+.003,r=edge(i+1)-.002,lo=.002+k*.062
          const stratum=[0xbfaf9d,0xd6b78e,0xbda07f,0xa69686][Math.floor(rand()*4)]
          const lip=.023+rand()*.009
          wash(stratum,[l,lo,lip],[r,lo,lip],[r,lo+.058,lip],[l,lo+.058,lip],.65,1.13)
          quad(sill,[l,lo+.058,lip],[r,lo+.058,lip],[r,lo+.06,.013],[l,lo+.06,.013])
        }
      }
      if(!smallBarn){
        const a=width*.473
        wash(mat,[-a,.14,.001],[a,.14,.001],[a,y-.024,.001],[-a,y-.024,.001],1.19,.8)
        for(let j=0;j<8;j++){
          const l=rand()*(width-.138)-a,b=.163+rand()*(y-.25)
          const r=l+.064+rand()*.06,t=b+.021+rand()*.014
          quad(mat,[l,b,.003],[r,b+.005,.003],[r-.008,t,.003],[l,t,.003],.81+rand()*.44)
        }
      }
    })
  }
  function cottage(w,d,y,h,tiles=slate,material=wall,dormer=false){
    const x=w*.5,z=d*.5
    const loft=master&&['house','store','mill','bake'].includes(id)
    if(loft)y+=.324
    box(stone,0,.04,0,w+.035,.18,d+.032)
    box(material,0,y*.5+.056,0,w,y-.106,d)
    box(beam,0,.142,0,w+.038,.029,d+.039)
    box(beam,0,y-.017,0,w+.041,.055,d+.042)
    stonework(0,z,w,0,y,material)
    for(let side of [-1,1]){
      if(!smallBarn)stonework(x*side,0,d,side*pi/2,y,material)
      for(let k of [-1,1])box(beam,side*x,y*.5+.064,k*z,.044,y-.107,.046)
      stick(oak,[side*(x-.017),y-.22,z+.015],[side*(x-.16),y-.032,z+.015],.035)
      box(beam,side*x,y*.5+.065,0,.046,y-.11,.04)
      place(side*x,0,0,side*pi/2,1,()=>{
        for(const k of [-1,1])windowPane(k*z*.51,.318,0,.136,.147,k>0||side>0,!smallBarn&&d>.67)
        if(y>.59)box(oak,0,.489,0,d,.033,.042)
        if(!smallBarn)for(let k=0;k<5;k++)box(beam,(k-2)*d*.2,y-.072,.035,.026,.043,.085,.091)
      })
    }
    if(loft){
      // The original foundation carries a jettied floor; only the roof moves up.
      const floor=y-.307
      box(oak,0,floor,0,w+.124,.061,d+.109)
      box(0xf3ddb1,0,floor+.151,0,w+.058,.261,d+.057)
      for(let k of [-1,1]){
        box(beam,k*x,floor+.151,z+.038,.061,.282,.056)
        for(const a of [-1,1]){
          const u=k*(x-.064),v=a*(z-.037)
          stick(beam,[u,floor-.109,v-.12*a],[u,floor-.022,v+.078*a],.035)
          place(k*x,0,0,k*pi/2,1,()=>windowPane(z*.54*a,floor+.14,.034,.12,.14))
        }
        windowPane(k*(x*.496),floor+.148,z+.035,.129,.146,true,true)
      }
      box(beam,0,floor+.15,z+.043,.04,.29,.041)
    }
    roof(w,d,y,h,tiles,material)
    if(h>.32)windowPane(0,y+h*.31,z+.014,.109,.141,true,w>.62)
    if(dormer)place(x*.783,0,-z*.056,pi/2,1,()=>{
      box(material,0,y+.08,0,.255,.18,.254)
      roof(.255,.268,y+.16,.13,tiles,material,.034)
      windowPane(0,y+.082,.135,.148,.114)
      for(const a of [-1,1])box(beam,a*.116,y+.074,.133,.029,.18,.028)
    })
  }
  function canopy(x,y,z,width,depth,cloth=false){
    const n=cloth?5:7, drop=depth*.32
    for(let j=0;j<n;j++){
      const c=cloth?(j%2?0xcb6e51:red):j%3?oak:plank
      const l=x+width*(j/n-.5),r=l+width/n
      if(cloth){
        const pt=(x,t)=>[x,y-drop*t-.031*Math.sin(t*pi),z+depth*t]
        for(let k=0;k<4;k++)wash(c,pt(l,k*.25),pt(l,(k+1)*.25),pt(r,(k+1)*.25),pt(r,k*.25),.82,1.19)
        const lo=y-drop-.05, dz=z+depth+.012
        wash(c,[l,lo,dz],[r,lo,dz],pt(r,1),pt(l,1),.74,.99)
        tri(c,[l,lo,dz],[(l+r)*.5,lo-.018,dz],[r,lo,dz],.74)
      }else box(c,(l+r)*.5,y-drop/2,z+depth/2,width/n-.001,.032,depth*1.054,.309)
    }
    box(beam,x,y-drop-.022,z+depth-.026,width,.038,.049)
    for(const a of [-1,1]){
      const px=x+a*(width*.5-.036)
      box(beam,px,(y-drop)/2,z+depth-.044,.038,y-drop,.04)
    }
  }
  function fence(x,z,length,angle,count=3){
    place(x,0,z,angle,1,()=>{
      for(let j=0;j<=count;j++){
        let h=.211+rand()*.045
        box(plank,length*(j/count-.5),h/2-.01,0,.044,h+.025,.046,0,0,(rand()-.5)*.08)
      }
      for(let k=0;k<2;k++)box(oak,0,.067+.088*k,-.019,length,.031,.028)
    })
  }
  function cask(x,z,r=.083){
    const h=r*2.78
    post(0xb1733d,x,h*.25,z,r*.9,h*.5,r,9)
    post(0xba7e49,x,h*.75,z,r,h*.5,r*.9,9)
    for(const y of [.165,.522,.845])post(iron,x,h*y,z,r*(y===.522?1.03:.98),.015,r*(y===.522?1.03:.98),9,true)
    box(beam,x,h+.002,z,r*1.71,.005,.014)
  }
  function crate(x,z,y=0){
    box(plank,x,y+.097,z,.21,.194,.2)
    for(const s of [-1,1]){
      box(beam,x,y+.097+s*.08,z,.22,.024,.211)
      stick(oak,[x-s*.09,y+.02,z+.105],[x+s*.09,y+.175,z+.105],.024)
      box(oak,x+s*.091,y+.194,z,.025,.024,.211)
      box(beam,x+s*.036,y+.195,z,.006,.003,.191)
    }
  }
  function garden(x,z,count,kind){
    for(let k=0;k<count;k++){
      const a=x+(rand()-.5)*.226,b=z+(rand()-.5)*.232,ht=.083+rand()*.078
      for(let j=0;j<7;j++){
        const angle=j*2.399+k, dx=Math.cos(angle),dz=Math.sin(angle)
        const w=.027+rand()*.018,r=rand()*.136+.049
        const p=[a,0,b], left=[a+dx*r*.45+w*dz,ht*.85,b+dz*r*.45-w*dx]
        const right=[a+dx*r*.45-w*dz,ht*.74,b+dz*r*.45+w*dx]
        const tip=[a+dx*r,ht*(1.13+rand()*.31),b+dz*r]
        tri(green[0],p,right,left)
        tri(green[1+j%2],left,right,tip)
      }
      if(k%3===0)rock(kind,a,ht,b,.028,.029,.027,true)
    }
  }
  function logs(x,z,l=.52){
    for(let j=0;j<5;j++){
      const y=j<3?.085:.218,px=x+(j<3?j-1:j-3.5)*.15
      const dz=z+(rand()-.5)*.052
      const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),pi/2)
      shape(drum(.077,.077,l,8,false),j%2?beam:oak,px,y,dz,1,1,1,q)
      shape(drum(.062,0,.008,8,false),end,px,y,dz+l*.5,1,1,1,q)
      shape(drum(.042,0,.006,8,false),plank,px+.006,y,dz+l*.5+.005,1,1,1,q)
      shape(drum(.031,0,.005,8,false),end,px+.006,y,dz+l*.5+.009,1,1,1,q)
      if(j>=3){
        box(plank,px,y+.073,dz,l*.06,.015,l*.79)
        box(beam,px-.036,y+.059,dz-.012,l*.041,.015,l*.87)
      }
    }
  }
  function herbs(x,z,n=4,c=0xda8f7d){
    for(let j=0;j<n;j++){
      const a=x+rand()*.17-.085,b=z+rand()*.136-.07
      rock(green[j%3],a,.071,b,.1,.065+rand()*.09,.076)
      if(j%2===0)rock(c,a,.185,b,.036,.049,.036,true)
    }
  }
  function waterWheel(){
    place(.417,.314,.037,pi/2,1,()=>{
      post(beam,0,.01,0,.058,.058)
      const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),pi/2)
      shape(drum(.066,.066,.329,8,false),iron,0,0,0,1,1,1,q)
      for(let j=0;j<12;j++){
        const a=j*pi/6,co=Math.cos(a),si=Math.sin(a)
        box(plank,co*.32,si*.32,0,.088,.026,.232,0,0,a)
        for(const s of [-1,1])box(beam,co*.279,si*.279,s*.085,.045,.158,.042,0,0,a)
        if(j%2===0)box(oak,co*.145,si*.145,.074,.286,.033,.04,0,0,a)
      }
      box(beam,0,-.175,.133,.071,.335,.057)
    })
  }
  function crane(x,z,y){
    box(beam,x,y/2,z,.093,y+.134,.09)
    const boom=[x+.409,y+.036,z+.275]
    stick(oak,[x-.184,y-.053,z-.129],boom,.086)
    stick(plank,[x,y*.554,z],[x+.321,y+.018,z+.203],.052)
    stick(shade,boom,[x+.409,.575,z+.275],.019)
    for(const a of [-1,1]){
      stick(iron,[x+.409,.591,z+.275],[x+.409+a*.154,.349,z+.275],.016)
      stick(oak,[x,.471,z],[x+a*.187,.017,z],.054)
    }
    box(sill,x+.409,.447,z+.275,.284,.152,.209)
    box(beam,x+.409,.359,z+.275,.321,.029,.212)
    box(iron,x,y-.052,z,.118,.054,.128)
  }
  function windmill(){
    // The narrow upper drum is half timbered. The sails ride clear of the eaves.
    post(stone,0,.176,0,.357,.428,.315,12)
    post(0xf2d5a4,0,.795,0,.317,.856,.253,12)
    for(let j=0;j<3;j++){
      const y=.085+j*.124
      for(let k=0;k<6;k++){
        const a=(k+(j%2)*.5-2.5)*pi/6
        const r=.339-y*.097
        box(k%2?sill:0xb9a895,r*Math.sin(a),y,r*Math.cos(a),.15,.102,.027,0,a)
      }
    }
    post(beam,0,.405,0,.332,.061,.325,12)
    for(let k=0;k<8;k++){
      const a=k*pi/4
      const stem=(r,y)=>[r*Math.sin(a),y,r*Math.cos(a)]
      stick(oak,stem(.312,.4),stem(.252,1.195),.04)
      if(k%2===0)stick(oak,stem(.314,.4),[(.28)*Math.sin(a+pi/4),.976,.28*Math.cos(a+pi/4)],.031)
    }
    door(0,.347,.15,.25)
    windowPane(0,.852,.278,.078,.117)
    post(beam,0,1.168,0,.337,.075,.335,12)
    post(oak,0,1.207,0,.389,.045,.39,12)
    const rings=[[.4,1.216],[.297,1.291],[.218,1.374],[.155,1.463],[.084,1.57],[.012,1.704]]
    for(let i=0;i<5;i++){
      const [r,y]=rings[i],[r1,y1]=rings[i+1]
      post(slate[0],0,(y+y1)*.5,0,r,y1-y,r1,12,true)
      for(let j=0;j<12;j++){
        const p=(k,r,y)=>[r*Math.sin(k*pi/6),y,r*Math.cos(k*pi/6)]
        const m=r+.019
        wash(slate[rand()<.34?3:1],p(j,m,y),p(j+1,m,y),p(j+1,r1,y1+.007),p(j,r1,y1+.007),1.04+rand()*.296,.76)
        quad(slate[0],p(j,r,y-.015),p(j+1,r,y-.015),p(j+1,m,y),p(j,m,y))
      }
    }
    const sails=builder(7)
    for(let i=0;i<4;i++){
      const phase=i*pi/2, v=Math.cos(phase), u=Math.sin(phase)
      function pt(distance,offset=0,z=0){return [v*distance-u*offset,u*distance+v*offset,z]}
      sails.stick(beam,pt(.041),pt(.856),.035)
      sails.stick(oak,pt(.183,.073,.018),pt(.823,.174,.062),.018)
      // Slight belly in each strip of linen between the wooden sail bars.
      function cloth(t,q){
        const depth=.011+q*(.018+t*.04)+.025*Math.sin(q*pi)
        return pt(.183+t*.64,q*(.073+t*.101),depth)
      }
      for(let j=0;j<4;j++)for(let k=0;k<3;k++){
        const s=j/4,t=(j+1)/4,a=k/3,b=(k+1)/3
        sails.wash(j%3===2?0xf0cd9b:flax,cloth(s,a),cloth(t,a),cloth(t,b),cloth(s,b),1.31,1.09)
      }
      for(let j=0;j<5;j++){
        const t=.183+j*.16
        sails.stick(oak,pt(t,0,.019),pt(t,.089+j*.026,.038+j*.01),.014)
      }
    }
    const rotor=sails.finish()
    rotor.name='sails'
    rotor.position.set(0,1.028,.416).applyAxisAngle(up,millYaw)
      .add(new T.Vector3(millX,0,millZ))
    rotor.rotation.set(0,millYaw,.655,'YXZ')
    group.add(rotor)
    const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),pi/2)
    shape(drum(.076,.093,.21,8,false),beam,0,1.028,.365,1,1,1,q)
    shape(drum(.038,0,.039,8,false),iron,0,1.028,.463,1,1,1,q)
  }
  function wheat(){
    box(0x915728,0,.025,0,1.58,.081,.643)
    const gold=[0xeeb543,0xfbd15e,0xd8902f,0xffdc80]
    for(let k=0;k<6;k++){
      const z=(k-2.5)*.103
      box(k%2?0xc7832a:0xc9913f,0,.093,z,1.55,.077,.094)
      for(let j=0;j<48;j++){
        const a=(rand()-.5)*.045+(j-23.5)*.032,b=z+(rand()-.5)*.113
        const drift=Math.sin(a*7+z*5)+Math.cos(b*29)
        const h=.213+rand()*.092+drift*.039
        const cx=a-.024+drift*.023+(rand()-.5)*.04
        const dy=(rand()-.5)*.064
        const tip=[cx-.042+rand()*.062,h+.034+rand()*.055,b+.038-rand()*.079]
        const left=[cx-.024,h,b-.018],right=[cx+.021,h-.006,b+.011]
        const ridge=[cx-.018,h+.019,b+.024],back=[cx,h-.015,b-.047]
        const l=[a-.027,.074,b-dy],r=[a+.03,.075,b+dy]
        wash(gold[(j+2*k)%4],l,r,right,ridge,.5,1.07)
        tri(0xe3a141,l,ridge,left)
        tri(0xffe780,ridge,right,tip)
        tri(0xffcf66,left,ridge,tip)
        tri(0xf3b84c,tip,right,back)
        tri(0xffdf69,left,tip,back,.82+rand()*.37)
        tri(0xd9a23c,r,[a+.074,h-.039,b+.014],right)
      }
    }
    fence(0,.375,1.65,0,5)
    for(const a of [-1,1])fence(.834*a,0,.75,pi/2,2)
    fence(.4,-.376,.8,0,3)
  }

  // Freight buildings show their trade on the open side of the yard. The
  // transport crews themselves are separate moving units.
  function axle(x,y,z,length,r0,r1,c,alongX=false){
    const axis=alongX?new T.Vector3(0,0,-1):new T.Vector3(1,0,0)
    shape(drum(r1,r0,length,10,false),c,x,y,z,1,1,1,new T.Quaternion().setFromAxisAngle(axis,pi/2))
  }
  function wheel(x,y,z,r){
    for(let j=0;j<12;j++){
      const a=pi*j/6,c=Math.cos(a),s=Math.sin(a)
      box(j%2?oak:beam,x+c*r,y+s*r,z,r*.182,r*.555,r*.284,0,0,a)
      if(j<4)box(plank,x,y,z,1.9*r,r*.132,r*.125,0,0,j*pi/4+.256)
    }
    axle(x,y,z,r*.461,r*.267,r*.267,iron)
    axle(x,y,z+r*.227,r*.073,r*.153,r*.153,end)
  }
  function cartwright(){
    place(-.133,0,-.217,-.299,1,()=>{
      roof(.81,.519,.601,.317,slate,wall)
      box(shade,0,.292,-.238,.81,.6,.045)
      box(0x96704d,0,.052,0,.847,.114,.573)
      windowPane(0,.706,.267,.12,.113)
      for(const s of [-1,1]){
        box(beam,s*.376,.569,0,.076,.069,.66)
        for(const k of [-1,1]){
          box(oak,s*.366,.31,k*.219,.071,.615,.064)
          stick(beam,[s*.376,.39,k*.214],[s*.22,.59,k*.214],.05)
        }
        box(beam,s*.366,.196,0,.049,.041,.5)
      }
      box(plank,0,.267,-.022,.748,.059,.245)
      for(let k=0;k<3;k++)box(oak,-.084,.319+k*.044,-.02,.457,.038,.138)
      wheel(-.197,.242,.312,.217)
      wheel(.159,.172,.274,.147)
    })
    place(.298,0,.27,.407,1,()=>{
      // A light two-wheel handcart, left on its shafts.
      box(beam,0,.18,0,.422,.046,.262)
      axle(.038,.133,0,.458,.026,.026,iron)
      for(const s of [-1,1]){
        stick(oak,[-.436,.018,s*.084],[.156,.204,s*.114],.031)
        for(let k=0;k<2;k++)box(k===0?oak:plank,0,.236+.061*k,.134*s,.444,.055,.026)
        box(plank,s*.199,.261,0,.026,.124,.249)
        wheel(.038,.133,s*.187,.121)
      }
      for(let k=0;k<3;k++)box(k===0?beam:end,-.045,.331+k*.032,0,.522,.023,.157)
    })
    cask(.477,-.285)
    cask(.499,-.084,.069)
    garden(-.511,.213,9,flax)
    garden(.494,-.458,6,0xe1a147)
  }
  function liftingFrame(){
    // The stone body sits on trestles. Separate shoulder plates and the
    // suspended head make the assembly process visible at a distance.
    const granite=0x868474,plate=0xa59d83,joint=0x535352
    box(stone,0,.022,0,.967,.122,.614)
    for(let j=0;j<8;j++)box(j%2?oak:plank,0,.241,j*.069-.212,.864,.064,.064)
    for(const s of [-1,1]){
      for(const k of [-1,1])box(beam,s*.364,.127,k*.173,.083,.197,.085)
      stick(beam,[.361*s,.062,.193],[.137*s,.199,.193],.047)
      box(beam,s*.456,.581,-.115,.087,1.22,.099)
      box(iron,s*.456,1.07,-.117,.099,.061,.117)
      for(let k of [-1,1])stick(oak,[s*.454,.607,-.111],[s*.46,.048,-.115+.329*k],.061)
      stick(plank,[s*.462,.908,-.12],[s*.237,1.147,-.12],.062)
      post(joint,s*.102,.331,.049,.094,.119,.071,6)
      box(plate,s*.102,.327,.132,.147,.096,.184)
      rock(granite,s*.242,.54,.06,.111,.118,.128)
      post(plate,s*.242,.615,.066,.125,.102,.079,6)
      rock(plate,s*.284,.366,.173,.113,.103,.1)
    }
    post(joint,0,.426,.044,.124,.145,.151,7)
    post(granite,0,.544,.042,.143,.217,.226,7)
    post(plate,0,.679,.042,.219,.095,.131,7)
    box(joint,0,.573,.219,.207,.092,.067)
    box(0x6da4a2,0,.576,.257,.122,.024,.012)
    post(granite,0,.857,.046,.117,.173,.106,7)
    box(iron,0,.85,.146,.191,.053,.057)
    box(0x78b6af,0,.85,.177,.139,.02,.014)
    box(plate,0,.901,.134,.222,.051,.092)
    box(oak,0,1.15,-.115,1.204,.104,.132)
    box(beam,0,1.152,.026,.083,.071,.461)
    axle(0,1.135,.139,.087,.072,.072,iron)
    for(const s of [-1,1]){
      stick(shade,[s*.053,1.131,.171],[s*.105,.84,.105],.015)
      stick(shade,[s*.108,.839,.102],[s*.109,.872,-.014],.019)
    }
    // Windlass mounted on the right buttress.
    axle(.499,.638,-.11,.239,.091,.091,plank,true)
    place(.618,.638,-.11,pi/2,1,()=>wheel(0,0,0,.132))
    stick(shade,[.513,.639,-.17],[.509,1.192,-.176],.014)
    stick(shade,[.509,1.192,-.176],[.028,1.19,.122],.015)
    box(beam,0,.069,.397,.742,.091,.198)
    box(plank,0,.033,.526,.773,.089,.073)
    crate(-.491,.321)
    for(let j=0;j<7;j++)rock(j%2?plate:granite,.418+rand()*.175,.066,.27+rand()*.229,.09,.09,.096)
    garden(-.507,-.328,6,flax)
  }
  function mooring(){
    // Raised loading quay and mast, with a short gangway to the freight barge.
    post(stone,-.416,.148,.095,.243,.342,.211,8)
    post(sill,-.416,.339,.095,.226,.083,.238,8)
    for(let j=0;j<7;j++)box(j%3?oak:plank,-.316,.47,j*.079-.143,.676,.05,.075)
    for(const s of [-1,1]){
      box(beam,-.316,.429,.097+s*.178,.729,.059,.074)
      stick(beam,[-.147,.146,.096+s*.067],[-.033,.446,.097+s*.185],.044)
      box(beam,-.598,.783,.11+.126*s,.064,.726,.074)
      stick(oak,[-.585,1.135,.11+.126*s],[-.599,1.471,.113],.048)
      box(beam,-.598,1.149,.11,.05,.04,.328)
      for(let i=0;i<3;i++)box(oak,-.593,.615+i*.186,.114,.042,.034,.317)
    }
    post(iron,-.598,1.456,.115,.053,.116,.044,7)
    for(let j=0;j<5;j++)box(j%2?oak:plank,-.313,.091+j*.084,.574-j*.055,.278,.068,.076)
    for(let j=0;j<5;j++)box(j%2?oak:plank,.082+j*.081,.468,-.021,.078,.039,.222)
    crate(-.367,.19,.493)
    crate(.199,.324)
    cask(.456,.326)
    garden(-.531,.425,6,flax)

    const y=1.087,z=-.121
    const sections=[[-.435,.029],[-.334,.155],[-.204,.213],[-.094,.246],[.215,.242],[.374,.211],[.473,.151],[.614,.021]]
    const fabric=[red,flax,0xd9b77f,flax,0xf4d298,red,flax]
    // Banding and tie-downs follow the sewn canvas ribs.
    for(let j=1;j<sections.length;j++){
      const [x0,r0]=sections[j-1],[x1,r1]=sections[j]
      axle((x0+x1)*.5,y,z,x1-x0,r0,r1,fabric[j-1],true)
      if(j===3||j===4){
        axle(x1,y,z,.026,r1+.007,r1+.007,beam,true)
        for(const s of [-1,1])stick(shade,[x1,y,z+s*r1],[x1,.616,z+s*.103],.013)
      }
    }
    box(slate[0],.528,y+.093,z,.189,.246,.027,0,0,.134)
    box(slate[1],.518,y-.025,z,.124,.029,.491)
    box(beam,.067,.584,z,.429,.115,.203)
    box(plank,.067,.641,z,.49,.064,.218)
    for(let k=0;k<5;k++)box(oak,-.114+k*.092,.597,z+.11,.039,.144,.022)
    axle(-.441,y,z,.051,.066,.052,iron,true)
    stick(shade,[-.605,1.34,.093],[-.456,y,z],.021)
    stick(shade,[-.581,.842,.126],[-.456,y,z],.022)
    stick(shade,[.278,.594,z+.09],[.515,.014,.122],.016)
    post(beam,.514,.133,.124,.035,.274,.035,7)
    for(let k=0;k<2;k++)post(iron,.514,.18+k*.044,.124,.042,.027,.042,7)
  }

  // Upgraded work yards use the same pitched construction, but lighter knee
  // braces than a house. Keep the posts and collisions inside the existing lot.
  function bay(x,z,w,d,y,h,option={}){
    place(x,0,z,option.angle||0,1,()=>{
      const bottom=option.bottom||0,mid=(y+bottom)/2
      if(option.closed){
        box(option.closed,0,mid,0,w-.017,y-bottom,d-.017)
        if(bottom===0)box(stone,0,.092,0,w+.023,.213,d+.019)
        else box(beam,0,bottom,0,w+.053,.044,d+.061)
        const wh=Math.min(.187,(y-bottom)*.47)
        windowPane(0,y-wh*.88,d*.5,.132,wh)
        for(let j=0;j<3;j++)box(beam,(j-1)*w*.231,mid,-d*.5,.025,y-bottom,.025)
      }
      for(const a of [-1,1]){
        for(const b of [-1,1])box(beam,a*w*.5,mid,b*d*.5,.049,y-bottom,.05)
        box(oak,a*w*.5,y-.028,0,.036,.061,d+.076)
        stick(oak,[a*w*.5,y-.192,d*.5],[a*w*.17,y,d*.5],.032)
      }
      roof(w,d,y,h,option.tiles||clay,option.closed||plank,.043)
    })
  }
  function hoist(x,z,y,span){
    place(x,0,z,0,1,()=>{
      const side=span>0?1:-1
      box(beam,0,y/2,0,.074,y,.085)
      box(oak,span*.37,y-.024,0,Math.abs(span)*1.37,.077,.084)
      stick(plank,[0,y-.346,0],[span*.785,y-.056,0],.043)
      box(iron,0,y-.193,0,.093,.044,.095)
      const mid=y-.34
      wheel(0,mid,.071,.107)
      stick(iron,[span,y-.03,0],[span,mid,0],.015)
      for(const s of [-1,1])stick(beam,[span,mid,0],[span+s*.092,mid-.147,0],.012)
      box(plank,span,mid-.167,0,.222,.034,.173)
      box(iron,span,y-.046,0,.056,.093,.092)
      box(stone,side*-.079,y-.142,0,.108,.174,.109)
    })
  }
  function loft(x,z,top,tiles){
    place(x,0,z,0,1,()=>{
      for(const s of [-1,1]){
        for(const k of [-1,1])box(beam,s*.154,top/2,k*.136,.055,top,.055)
        stick(oak,[s*.154,.132,.137],[-s*.154,top-.375,.137],.03)
      }
      box(oak,0,top-.324,0,.529,.065,.451)
      box(plank,0,top-.249,0,.503,.102,.417)
      bay(0,0,.387,.354,top,.242,{bottom:top-.31,tiles})
      post(iron,0,top-.174,.1,.062,.081)
      box(glass,0,top-.144,.122,.076,.066,.062)
      for(let i=0;i<6;i++)box(plank,.198,.116+i*.153,0,.038,.03,.257)
    })
  }
  function kiln(x,z,y){
    place(x,0,z,0,1,()=>{
      post(0x976553,0,.263,0,.24,.549,.203,8)
      post(0xb56841,0,.625,0,.232,.209,.133,8)
      box(shade,0,.218,.201,.282,.24,.056)
      box(0xce5724,0,.173,.232,.209,.149,.019)
      box(glass,0,.151,.245,.158,.081,.012)
      stack(0,0,y,.173)
      box(brick,0,.821,0,.172,.309,.172)
      box(sill,0,.776,0,.201,.039,.201)
    })
  }
  function grainStore(){
    // The windshaft feeds the round grain bin via an enclosed auger.
    const x=.951,z=-.258
    post(stone,x,.474,z,.289,1.033,.267,10)
    post(sill,x,.793,z,.28,.496,.269,10)
    for(let k=0;k<10;k++){
      const a=k*pi/5
      box(oak,x+.278*Math.sin(a),.785,z+.278*Math.cos(a),.024,.513,.027,0,a)
    }
    for(let h of [.532,.963])post(beam,x,h,z,.29,.053,.29,10,true)
    post(clay[0],x,1.057,z,.355,.079,.301,10)
    post(clay[1],x,1.224,z,.323,.288,.054,10)
    post(clay[2],x,1.359,z,.073,.049,.032,10)
    if(!master)return
    stick(plank,[.19,1.093,.047],[x,.802,z+.063],.132)
    stick(beam,[.19,1.165,.047],[x,.87,z+.063],.051,.158)
    // Leave the front of the maintenance walk open for the turning sails.
    for(let j=1;j<10;j++){
      const a=j*pi/5
      const p=(r,y,theta=a)=>[Math.sin(theta)*r,y,Math.cos(theta)*r]
      box(plank,...p(.357,.627),.296,.042,.159,0,a)
      stick(beam,p(.309,.404),p(.426,.618),.032)
      stick(beam,p(.416,.633),p(.416,.812),.028)
      if(j<9)stick(oak,p(.416,.811),p(.416,.811,a+pi/5),.034)
    }
    for(let j=0;j<3;j++){
      const dx=-.494-j*.101,dz=-.036+j*.126
      post(0xcb8534,dx,.171,dz,.137,.371,.106,8)
      post(0xfad471,dx,.439,dz,.147,.196,.025,8)
      post(beam,dx,.249,dz,.131,.024,.128,8,true)
    }
  }
  function rack(x,z,dry){
    place(x,0,z,.07,1,()=>{
      for(let k of [-1,1])box(beam,.225*k,.35,0,.048,.755,.041)
      for(let h of [.42,.689]){
        box(oak,0,h,0,.531,.039,.039)
        for(let k=0;k<5;k++){
          const a=(k-2)*.08
          post(dry?0xce9873:green[k%2],a,h-.091,0,.049,.156,.014,5)
          rock(dry?0xbd7661:0xb274a3,a,h-.148,0,.041,.062,.038,true)
        }
      }
    })
  }
  function freightUpgrade(){
    if(id==='cart'){
      place(.444,0,-.231,.286,1,()=>{
        bay(0,0,.282,.441,.861,.241,{closed:0xc69156})
        wheel(.032,.417,.292,.198)
      })
      if(master){
        // Covered wagon canvas stretched over bent hoops.
        place(.298,0,.27,.407,1,()=>{
          for(let j=0;j<6;j++){
            const p=(k,x)=>[x,.403+Math.sin(k*pi/6)*.206,Math.cos(k*pi/6)*.164]
            quad(j%2===0?0xffdeae:0xf0c58e,p(j,-.231),p(j,.231),p(j+1,.231),p(j+1,-.231))
            for(let k of [-1,0,1])stick(oak,p(j,k*.229),p(j+1,k*.229),.017)
          }
        })
        hoist(-.552,.013,1.228,.346)
      }
    }else if(id==='golem'){
      kiln(-.478,-.286,1.363)
      if(master){
        // Tall gantry to lower heavy sections straight onto the assembly bench.
        for(const s of [-1,1]){
          box(iron,s*.418,1.251,-.07,.067,.606,.078)
          stick(iron,[s*.42,1.206,-.065],[s*.234,1.518,-.065],.041)
        }
        box(oak,0,1.474,-.063,1.163,.112,.117)
        box(iron,0,1.532,-.064,1.19,.039,.133)
        wheel(.343,1.357,.015,.194)
        stick(shade,[.199,1.44,.093],[.024,1.175,.152],.018)
        bay(.447,-.193,.233,.343,.88,.16,{closed:0xcd955a,tiles:slate})
      }
    }else{
      bay(.316,.297,.442,.382,.554,.222,{angle:-.13})
      if(master){
        loft(-.412,-.36,1.635,moss)
        for(let s of [-1,1]){
          box(beam,-.405,.82,-.14+s*.182,.052,.881,.061)
          stick(beam,[-.48,1.345,-.22+s*.112],[.109,1.651,-.17+s*.101],.043)
        }
        box(oak,.084,1.654,-.156,.188,.073,.342)
        for(const a of [-1,1])stick(beam,[.114,1.635,-.151+a*.142],[.128,1.165,-.105+a*.221],.017)
      }
    }
  }

  switch(id){
    case 'cart':place(0,0,.05,0,.925,cartwright);break
    case 'golem':place(0,0,-.008,-.328,.96,liftingFrame);break
    case 'sky':place(-.025,0,0,.264,1,mooring);break
    case 'farm':
      place(millX,0,millZ,millYaw,1,()=>{
        windmill()
        place(.452,0,.816,0,1,wheat)
        place(.88,0,expanded?.213:.073,0,expanded?.61:.68,()=>{
          cottage(.756,.599,.414,.314)
          door(.04,.3,.29)
        })
        cask(.54,.27)
        herbs(-.374,.324,3,flax)
        garden(-.329,.693,7,flax)
        garden(1.32,1.139,7,0xe48c67)
        garden(.09,1.199,5,flax)
        if(expanded)grainStore()
      })
      break
    case 'house':
      place(-.046,0,-.065,-.52,1,()=>{
        cottage(.784,.764,.623,.47,slate,wall,true)
        door(.069,.389)
        windowPane(-.218,.326,.39)
        canopy(.067,.463,.404,.336,.171)
        stack(-.185,-.16,master?1.492:1.168)
        box(beam,-.252,.095,.456,.292,.127,.13)
        place(-.265,.096,.459,0,.879,()=>herbs(0,0,7,0xe5827d))
        cask(.511,.166)
        herbs(.417,-.29,4,flax)
        garden(-.415,.429,7,0xe68273)
        garden(.574,-.131,7,flax)
        for(let i=0;i<4;i++){
          rock(green[i%3],.411,.143+i*.092,.335+i*.006,.085,.114,.068)
        }
        for(let i=0;i<5;i++){
          box(i%2?sill:0xb19d88,.397,.078,(i-2)*.128,.024,.071,.112)
        }
        if(expanded){
          bay(.542,-.039,.374,.524,.594,.249,{closed:0xe1c091})
          box(beam,.539,.23,.249,.346,.091,.126)
          herbs(.554,.257,4,0xe98b7d)
        }
        if(master){
          box(plank,0,.574,.493,.762,.053,.206)
          for(let j=-3;j<=3;j++)box(beam,j*.113,.661,.581,.022,.171,.024)
          box(oak,0,.748,.581,.746,.03,.029)
          for(let side of [-1,1])stick(beam,[side*.268,.394,.411],[side*.268,.577,.549],.031)
        }
      })
      break
    case 'lumber':
      place(-.053,0,-.117,-.42,1,()=>{
        roof(.735,.67,.548,.388,slate,plank)
        box(beam,0,.29,-.294,.706,.541,.067)
        for(const s of [-1,1]){
          for(const k of [-1,1]){
            box(oak,s*.335,.276,k*.31,.071,.56,.073)
            stick(beam,[s*.335,.317,k*.31],[s*.143,.546,k*.31],.054)
          }
          box(beam,s*.332,.514,0,.07,.06,.853)
        }
        windowPane(0,.667,.337,.123,.093)
        logs(.044,.036,.48)
        logs(.591,.059,.601)
        canopy(-.032,.482,.321,.729,.153)
        for(let i=0;i<3;i++)box(i%2?oak:end,-.19,.061+.042*i,.472,.432,.038,.148)
        post(oak,.258,.095,.556,.081,.196)
        post(end,.258,.195,.556,.073,.012)
        fence(-.491,0,.589,pi/2,2)
        garden(-.496,.338,8,flax)
        garden(.677,-.318,8,flax)
        stick(oak,[.276,.208,.54],[.438,.386,.49],.023)
        box(iron,.249,.233,.545,.104,.083,.035,0,.2,.254)
        for(let j=0;j<19;j++){
          const a=.25+(rand()-.5)*.49,b=.533+(rand()-.5)*.27
          box(j%2?end:plank,a,.011,b,.03+rand()*.071,.015,.021,0,rand()*pi)
        }
        if(expanded){
          hoist(-.53,.267,1.153,.441)
          logs(-.568,-.079,.381)
        }
        if(master){
          bay(.536,-.041,.32,.514,.819,.232)
          wheel(.536,.529,.245,.19)
          for(let i=0;i<6;i++)box(i%2?plank:end,.561,.326+i*.045,.019,.229,.04,.609)
          stick(iron,[.542,.653,.225],[.542,.349,.235],.031)
        }
      })
      break
    case 'store':
      place(-.045,0,-.129,.31,1,()=>{
        cottage(.924,.745,.626,.396,slate,0xc7a172)
        door(-.032,.376,.368,.422)
        windowPane(.313,.303,.38,.109,.127,true,true)
        canopy(-.109,.554,.384,.612,.234,true)
        crate(.376,.543);cask(-.543,.33);cask(-.534,.112)
        crate(-.517,.589)
        for(let j=0;j<5;j++)box(oak,-.032,.11+j*.067,.415,.36,.011,.012)
        box(beam,-.032,.267,.421,.021,.39,.012)
        herbs(.511,.156)
        garden(.475,.341,7,0xe6896a)
        garden(-.612,-.108,9,flax)
        box(oak,-.132,.168,.602,.357,.183,.185)
        box(plank,-.132,.254,.602,.392,.039,.219)
        for(let i=0;i<12;i++)rock(i%3?0xc65327:0xdc942d,-.265+i%6*.052,.287,.568+Math.floor(i/6)*.066,.033,.037,.032)
        for(const k of [-1,1])box(oak,-.132,.27,.602+k*.102,.392,.049,.021)
        for(let k=0;k<5;k++)box(k%2?plank:oak,-.27+k*.069,.155,.697,.064,.154,.019)
        place(.174,.01,.525,.14,.63,()=>cask(0,0))
        stack(.267,-.179,master?1.404:1.08,.109)
        if(expanded){
          bay(-.551,-.044,.368,.629,.679,.224,{closed:0xbe945e})
          crate(-.56,.402,.191)
          crate(-.552,.404,.387)
        }
        if(master){
          place(.474,0,.36,-.84,1,()=>hoist(0,0,1.117,.336))
          box(beam,0,.569,.427,.961,.054,.096)
        }
      })
      break
    case 'quarry':
    case 'mine':{
      const quarry=id==='quarry'
      place(0,0,0,quarry?.39:.35,1,()=>{
        for(let i=0;i<13;i++){
          const x=(i%7-3)*.178,z=-.106-(i>6?.228:0)
          const h=.525+rand()*.289-Math.abs(x)*.58+(quarry?-.061:0)
          rock(quarry?[0xc5b6a1,0x9f988c,0xb8b1a5][i%3]:[0x625b54,0x5c5c60,0x88766c][i%3],x,.02,z,.244,h,.252)
        }
        if(quarry){
          crane(.118,.101,1.096)
          for(let i=0;i<5;i++)box(i%2?sill:stone,-.475+i%3*.244,.086+(i>2?.171:0),.207,.237,.17,.25)
          box(sill,-.275,.047,.487,.57,.11,.143)
          for(let i=0;i<6;i++)rock(i%2?stone:sill,.16+rand()*.31,.06,.124+rand()*.23,.14,.122,.111)
          cask(.188,.481,.06)
        }else{
          box(0x211c1d,0,.198,.197,.462,.434,.056)
          for(const k of [-1,1]){
            box(oak,k*.25,.218,.212,.075,.5,.092)
            stick(plank,[k*.246,.27,.25],[k*.101,.426,.25],.042)
            box(iron,k*.128,.055,.444,.029,.062,.492)
          }
          for(let j=0;j<4;j++)box(beam,0,.03,.316+j*.103,.371,.048,.067)
          box(plank,0,.459,.194,.665,.092,.198)
          box(beam,.032,.154,.53,.263,.15,.223)
          for(let k=0;k<6;k++)rock(k%2?0x944830:0x593b34,rand()*.171-.062,.225,.507+(rand()-.5)*.14,.075,.082,.061,true)
          for(const k of [-1,1])box(iron,.035,.155,.53+k*.099,.29,.04,.053)
          box(glass,.234,.348,.323,.066,.094,.065)
          cask(.466,.252)
        }
        herbs(-.547,.198,3,flax)
        if(expanded&&quarry){
          bay(-.366,.021,.461,.481,.701,.23,{tiles:slate})
          wheel(-.379,.471,.28,.179)
          for(let i=0;i<5;i++)box(i%2?sill:stone,-.266+i%2*.217,.178+Math.floor(i/2)*.131,.427,.209,.123,.159)
        }
        if(expanded&&!quarry){
          bay(.399,-.029,.338,.407,.74,.247,{closed:plank})
          wheel(.431,.437,.229,.193)
          place(-.35,0,.296,.1,.663,()=>crate(0,0))
        }
        if(master){
          const dx=quarry?-.174:-.216
          place(dx,.064,-.2,quarry?-.736:-.176,1,()=>{
            for(let s of [-1,1]){
              stick(beam,[s*.31,.177,-.153],[s*.135,1.238,0],.086)
              stick(beam,[s*.31,.177,.26],[s*.135,1.238,0],.067)
              box(oak,0,.84,s*.061,.499,.057,.076)
              stick(shade,[.2*s,.941,.14],[.086*s,1.293,.172],.019)
            }
            box(beam,0,1.18,0,.485,.097,.135)
            wheel(0,1.233,.124,.256)
            stick(iron,[.191,1.393,.155],[.192,.452,.172],.021)
            post(iron,.19,.462,.17,.079,.146,.107,6)
          })
        }
      })
      break
    }
    case 'herb':
      place(-.108,0,-.156,-.357,1,()=>{
        cottage(.616,.625,.58,.541,moss)
        door(-.126,.324)
        windowPane(.138,.313,.32)
        stack(-.162,-.103,1.178,.092)
        for(let k=0;k<2;k++){
          const z=.476+k*.176
          box(beam,.172,.066,z,.785,.116,.172)
          for(let j=0;j<8;j++){
            const x=j*.094-.16
            rock(green[(j+k)%3],x,.146,z,.077,.1,.08,true)
            for(const dx of [-1,1])rock(k?0xc78a9e:0xa28bc2,x+dx*.019,.225+rand()*.079,z,.03,.083,.029,true)
          }
        }
        cask(.428,.125);herbs(-.379,.316)
        if(expanded)rack(.452,.332,false)
        if(master){
          // Glazed propagation house. Narrow bright rafters divide the panes.
          place(.469,0,-.111,0,1,()=>{
            bay(0,0,.426,.519,.792,.262,{closed:0x86b8a0,tiles:[0x4a7064,0x93bfb3,0xcad6b3,0x85b4b2,0x76b1a6]})
            for(let i=-2;i<=2;i++){
              box(sill,.218,.468,i*.098,.026,.621,.021)
              stick(sill,[0,1.094,i*.098],[.259,.77,i*.098],.019)
            }
            box(oak,.219,.293,0,.027,.042,.521)
          })
        }
      })
      break
    case 'hunt':
      place(.048,0,-.054,.39,1,()=>{
        cottage(.736,.827,.466,.437,moss,plank)
        door(0,.417)
        stack(.235,-.18,1.07,.133)
        for(let i=0;i<5;i++)box(i%2?beam:oak,-.365,.16+i*.064,0,.067,.047,.894)
        logs(.55,-.005,.565)
        for(const side of [-1,1])box(beam,-.407+side*.189,.239,.536,.035,.49,.041)
        box(plank,-.407,.44,.533,.477,.031,.045)
        quad(0xbb7545,[-.5,.138,.575],[-.302,.128,.566],[-.284,.455,.542],[-.529,.455,.542])
        if(expanded)kiln(-.486,-.069,1.148)
        if(master)loft(.489,-.188,1.294,moss)
      })
      break
    case 'orchard':
      place(.17,0,-.157,.38,.75,()=>{
        cottage(.674,.649,.434,.328,moss)
        door(.012,.328,.338)
      })
      for(const [x,z,s] of [[-.386,-.17,1],[-.27,.266,.798],[.459,.218,.841]]){
        place(x,0,z,0,s,()=>{
          post(beam,0,.282,0,.064,.573,.039,6)
          for(let j=0;j<7;j++){
            const a=j*pi*2/7, x=Math.sin(a)*.137,z=Math.cos(a)*.137,y=.56+rand()*.236
            rock(green[j%3],x,y,z,.212,.208,.218)
            for(let k of [-1,1]){
              const angle=a+.31*k
              rock(k<0?0xc43322:0xf67e34,x+Math.sin(angle)*.178,y+k*.05,z+Math.cos(angle)*.178,.047,.051,.047,true)
            }
          }
          rock(green[1],0,.802,0,.225,.205,.223)
        })
      }
      fence(-.028,.514,1.11,.04,4)
      crate(.129,.312)
      if(expanded){
        canopy(.024,.632,.291,.611,.397,true)
        box(beam,.013,.243,.546,.451,.075,.204)
        for(let i=0;i<11;i++)rock(i%2?0xcd4736:0xdd9939,(i%6-2.5)*.078,.321,.51+.068*Math.floor(i/6),.043,.048,.051,true)
      }
      if(master){
        bay(.183,-.274,.554,.457,1.083,.309,{closed:0xc19165,angle:.381})
        wheel(.26,.781,.068,.186)
        cask(.52,-.127);cask(.573,-.348)
      }
      break
    case 'fish':
      place(-.059,0,-.097,-.436,1,()=>{
        for(let i=0;i<13;i++)box(i%2?oak:plank,(i-6)*.088,.132,0,.085,.05,.866)
        for(const a of [-1,1])for(const b of [-1,1])post(beam,.522*a,.06,.372*b,.046,.404,.045,6)
        place(-.043,.151,-.087,0,.752,()=>{
          cottage(.749,.623,.487,.349)
          door(.072,.332)
          windowPane(-.178,.31,.319)
        })
        cask(.437,.324)
        stick(beam,[-.487,.153,.331],[-.39,.916,.261],.031)
        stick(plank,[-.39,.916,.261],[-.595,.705,.513],.021)
        stick(shade,[-.595,.705,.513],[-.59,.002,.511],.008)
        for(const s of [-1,1]){
          stick(oak,[-.44,.11,.59],[-.13,.112,.59+s*.122],.042,.093)
          stick(oak,[-.13,.112,.59+s*.122],[.243,.132,.59+s*.108],.042,.093)
        }
        box(beam,.221,.119,.591,.034,.074,.229)
        box(plank,-.018,.096,.588,.105,.065,.25)
        if(expanded){
          box(beam,-.069,.538,.587,.024,1.033,.027)
          tri(flax,[-.047,.281,.598],[.269,.34,.62],[-.048,.979,.598])
          tri(red,[-.367,.442,.588],[-.091,.298,.592],[-.086,.816,.592])
          stick(shade,[-.06,.976,.582],[.219,.123,.607],.008)
          cask(.469,-.111,.062)
        }
        if(master){
          rack(.481,.14,true)
          kiln(-.364,-.211,1.239)
          fence(.067,-.416,.943,0,4)
        }
      })
      break
    case 'camp':
      place(-.108,0,-.082,-.392,1,()=>{
        for(const s of [-1,1]){
          quad(flax,[0,.719,-.408*s],[0,.719,.408*s],[s*.444,.027,.408*s],[s*.444,.027,-.408*s])
          const a=[s*.429,.024,.409],b=[0,.716,.409],c=[s*.132,.036,.409]
          if(s===1)tri(0xe6bc8c,a,b,c)
          else tri(0xe6bc8c,c,b,a)
          stick(beam,[s*.45,0,.411],[0,.731,.411],.043)
          stick(oak,[0,.719,.343],[s*.602,.017,.5],.015)
        }
        box(beam,0,.718,0,.047,.044,.942)
        tri(0x40342b,[-.426,.024,-.404],[.426,.024,-.404],[0,.718,-.404])
        for(const s of [-1,1])stick(oak,[s*.45,0,-.401],[0,.726,-.401],.036)
        crate(.521,.031)
        cask(.518,-.238)
        box(0xa47b57,.024,.034,.016,.549,.037,.785)
        logs(-.486,-.282,.273)
        post(iron,.28,.131,.57,.086,.141,.096,8)
        for(let i=0;i<5;i++)rock(stone,.28+Math.sin(i*1.25)*.147,.044,.576+Math.cos(i*1.25)*.111,.067,.067,.062,true)
        if(expanded){
          canopy(.442,.689,-.107,.426,.528,true)
          box(beam,.541,.102,.298,.263,.18,.171)
          box(flax,.541,.204,.298,.201,.028,.113)
        }
        if(master){
          loft(-.411,-.124,1.114,slate)
          fence(-.617,.149,.583,pi/2,2)
        }
      })
      break
    case 'bake':
      place(.144,0,-.097,.387,1,()=>{
        cottage(.664,.651,.561,.422)
        door(.141,.326)
        windowPane(-.144,.324,.337)
        canopy(0,.489,.34,.632,.291,true)
        box(beam,-.145,.148,.556,.327,.158,.196)
        for(let k=0;k<4;k++)rock(0xe3a445,-.274+k*.08,.247,.572,.041,.042,.082)
        box(stone,-.492,.197,.06,.342,.432,.442)
        rock(brick,-.503,.373,.056,.256,.227,.247)
        box(shade,-.502,.257,.293,.259,.177,.036)
        box(0xd85c22,-.502,.23,.317,.188,.111,.026)
        box(glass,-.502,.219,.339,.132,.067,.019)
        stack(-.477,-.04,.927,.16)
        if(expanded){
          box(brick,-.535,.415,-.189,.196,.597,.192)
          stack(-.535,-.189,1.186,.191)
          canopy(-.476,.589,.219,.421,.353)
          for(let k=0;k<3;k++)box(k%2?oak:end,-.496,.051+.054*k,.399,.271,.045,.149)
        }
        if(master){
          bay(.433,-.019,.291,.502,.834,.241,{closed:0xd19c61})
          for(let i=0;i<3;i++)rock(flax,.443,.117,.356+i*.096,.098,.148,.086)
        }
      })
      break
    case 'mill':
      place(-.135,0,-.069,-.502,1,()=>{
        cottage(.664,.704,.58,.406)
        door(-.005,.356,.276)
        waterWheel()
        for(let k=0;k<5;k++)box(k%2?oak:plank,-.034,.04+k*.038,.512,.607,.034,.141)
        cask(-.437,-.17)
        if(expanded){
          bay(-.469,.021,.348,.596,.676,.212)
          logs(-.486,.206,.379)
          box(beam,-.475,.452,.091,.28,.043,.4)
        }
        if(master){
          wheel(.475,.885,.293,.167)
          for(let s of [-1,1])stick(shade,[.505+s*.134,.885,.283],[.505+s*.221,.304,.301],.018)
          box(beam,.444,.883,.285,.275,.056,.048)
          box(beam,.472,.915,.248,.068,.16,.148)
          stack(-.167,-.163,1.361)
        }
      })
      break
    default:throw new Error('Unknown hamlet structure '+id)
  }
  if(expanded&&['cart','sky','golem'].includes(id))freightUpgrade()
  const mesh=kit.finish()
  mesh.name=id
  group.add(mesh)
  return group
}
