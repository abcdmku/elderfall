import * as T from 'three'

// The castle grew around an octagonal great keep: a gatehouse and hall in
// front of it, a taller solar behind, and terraced gardens held up by the
// curtain wall. Everything is one static, vertex-painted triangle list.
//
// Walls are laid stone by stone and roofs slate by slate, so the surface has
// a real grain at every zoom. `bake` then adds weathering and soft occlusion.

const tau=Math.PI*2
const TURN=-.44
const VIEW=[0,.63,.777]
const mix=(a,b,t)=>a+(b-a)*t
const clamp=v=>Math.min(1,Math.max(0,v))
const ease=(a,b,v)=>(v=clamp((v-a)/(b-a)),v*v*(3-2*v))
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const minus=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const push=(p,n,d)=>[p[0]+n[0]*d,p[1]+n[1]*d,p[2]+n[2]*d,p[3]??1]
const unit=v=>{const l=Math.hypot(...v)||1;return [v[0]/l,v[1]/l,v[2]/l]}

const PLAIN=0,STONE=1,SLATE=2,WOOD=3,LEAF=4,GLOW=5,SHRUB=6,ROCK=7,PAVING=8

const limestone=[0xe2cca4,0xdac097,0xe7d3ad,0xd6bf9d,0xddcdae,0xe3c491]
const dressed=[0xe9d5ae,0xe2cca3,0xecdab8,0xdfcaa5]
const rubble=[0xb19c7e,0xbaa587,0xa49176,0xb6a184,0xaa967e]
const slate=[0x3a5e5d,0x426764,0x355756,0x4a706b,0x3f615a,0x43666b]
const oldSlate=[0x5b7872,0x646a54,0x506860]
const lead=0x5c6d65,timber=0x5d4230,oak=0x7a5a3d,pitch=0x3d3028,iron=0x35322f
const madder=0x9a3a2b
const plaster=[0xd5c19d,0xcfb993,0xdac8a8]

const laurel=[0x2a473a,0x4e6f43,0x9fa75c]
const box=[0x2d4c33,0x5c7f3e,0xafb65b]
const sage=[0x3f5544,0x76895a,0xb8b977]
const cypressTone=[0x213f34,0x436844,0x929f56]
const ivyTone=[0x294a33,0x527642,0x9aa856]
const russet=[0x5a4a2a,0x9a7a38,0xc79d4a]
const mauve=[0x7d5a86,0xa2759f,0xc79bb4]
const rose=[0x9c4f58,0xc07a78,0xdba694]
const cream=[0xb9a67c,0xd9c99d,0xeadfc0]

let geometry

export function keep(){
  geometry??=build()
  const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true}))
  mesh.castShadow=mesh.receiveShadow=true
  const residence=new T.Group()
  residence.add(mesh)
  return residence
}

function hash(x,y,z){
  let h=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(z,1274126177)
  h=Math.imul(h^h>>>13,1103515245)
  return ((h^h>>>16)>>>0)/4294967296
}
function noise(x,y,z){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
  let u=x-i,v=y-j,w=z-k
  u*=u*(3-2*u);v*=v*(3-2*v);w*=w*(3-2*w)
  const row=(b,c)=>mix(hash(i,b,c),hash(i+1,b,c),u)
  return mix(mix(row(j,k),row(j+1,k),v),mix(row(j,k+1),row(j+1,k+1),v),w)
}

function build(){
  const pos=[],nor=[],col=[],skin=[]
  const inks=new Map()
  let seed=6116,coat=STONE
  let frame=new T.Matrix4().makeRotationY(TURN)

  const rand=(a=0,b=1)=>{
    seed=Math.imul(1664525,seed)+1013904223>>>0
    return a+(b-a)*seed/4294967296
  }
  const pick=a=>a[Math.floor(rand()*a.length)]
  function ink(c){
    if(Array.isArray(c))return c
    if(!inks.has(c))inks.set(c,new T.Color(c).toArray())
    return inks.get(c)
  }
  // Shade, body and sunlit pigment of a plant, blended by t.
  function tone(ramp,t){
    t=clamp(t)*2
    const a=ink(ramp[t<1?0:1]),b=ink(ramp[t<1?1:2]),k=t<1?t:t-1
    return [mix(a[0],b[0],k),mix(a[1],b[1],k),mix(a[2],b[2],k)]
  }
  function at(x,y,z,angle,draw){
    const saved=frame
    frame=saved.clone().multiply(new T.Matrix4().makeRotationY(angle).setPosition(x,y,z))
    draw()
    frame=saved
  }
  function as(kind,draw){
    const saved=coat
    coat=kind
    draw()
    coat=saved
  }
  const turned=n=>{
    const e=frame.elements
    return [e[0]*n[0]+e[8]*n[2],n[1],e[2]*n[0]+e[10]*n[2]]
  }
  // The camera never orbits, so surfaces turned away from it stay simple.
  const seen=(n,margin=-.12)=>dot(turned(n),VIEW)>margin

  function face(c,pts,gain=1,soft){
    const rgb=ink(c),e=frame.elements
    const w=pts.map(([x,y,z])=>[e[0]*x+e[8]*z+e[12],y+e[13],e[2]*x+e[10]*z+e[14]])
    const shared=soft&&turned(soft)
    for(let j=1;j<w.length-1;j++){
      const raw=cross(minus(w[j],w[0]),minus(w[j+1],w[0]))
      if(Math.hypot(...raw)<1e-8)continue
      const n=shared||unit(raw)
      for(const i of [0,j,j+1]){
        const s=gain*(pts[i][3]??1)
        pos.push(...w[i])
        nor.push(...n)
        col.push(rgb[0]*s,rgb[1]*s,rgb[2]*s)
        skin.push(coat)
      }
    }
  }
  function block(x,y,z,w,h,d,c,taper=1,gain=1){
    const ring=(k,t,s)=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([a,b])=>[x+a*w/2*k,y+t,z+b*d/2*k,s])
    const low=ring(1,0,.88),top=ring(taper,h,1.03)
    for(let i=0;i<4;i++){
      const n=(i+1)%4
      face(c,[low[i],low[n],top[n],top[i]],gain*rand(.95,1.05))
    }
    face(c,top,gain)
    face(c,low.reverse(),gain*.8)
  }
  function beam(a,b,w,h,c,gain=1){
    const d=unit(minus(b,a))
    const s=unit(cross(d,Math.abs(d[1])>.98?[0,0,1]:[0,1,0])),t=cross(s,d)
    const ring=(p,l)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[...push(push(p,s,i*w/2),t,j*h/2).slice(0,3),j<0?l*.9:l])
    const A=ring(a,1),B=ring(b,1)
    for(let i=0;i<4;i++){
      const n=(i+1)%4
      face(c,[A[n],A[i],B[i],B[n]],gain*rand(.94,1.06))
    }
    face(c,A,gain)
    face(c,B.reverse(),gain)
  }
  // Turned or faceted stem, used for poles, pots and caps.
  function stem(n,y,r,t,upper,c,gain=1){
    const p=(i,y,r,s)=>[Math.sin((i-.5)*tau/n)*r,y,Math.cos((i-.5)*tau/n)*r,s]
    for(let i=0;i<n;i++){
      face(c,[p(i,y,r,.9),p(i+1,y,r,.9),p(i+1,t,upper),p(i,t,upper)],gain)
      if(upper>.004)face(c,[[0,t,0],p(i,t,upper),p(i+1,t,upper)],gain)
    }
  }

  // ---- Masonry ------------------------------------------------------------

  // Half width of a pointed opening at height y. Jambs run up to the spring.
  function span(o,y,grow=0){
    const half=o.w/2+grow
    const d=y-(o.y+o.h-o.rise)
    if(!o.rise||d<=0)return half
    const rise=o.rise+grow*1.25,R=(rise*rise+half*half)/(2*half)
    return d>=rise?0:Math.max(0,Math.sqrt(R*R-d*d)-R+half)
  }
  function outline(o,z,grow=0){
    const spring=o.y+o.h-o.rise,ys=[],bow=o.bow??3
    const jambs=Math.max(1,Math.round((spring-o.y)/.1))
    for(let i=0;i<jambs;i++)ys.push(mix(o.y,spring,i/jambs))
    if(o.rise)for(let i=0;i<bow;i++)ys.push(spring+(o.rise+grow*1.25)*(i/bow)**.92)
    else ys.push(o.y+o.h+grow)
    const left=ys.map(y=>[o.x-span(o,Math.min(y,o.rise?y:o.y),grow),y,z])
    const right=left.map(([x,y])=>[2*o.x-x,y,z]).reverse()
    return o.rise?[...left,[o.x,spring+o.rise+grow*1.25,z],...right]:[...left,...right]
  }
  function lancet(x,y,w,h,more={}){
    return {x,y,w,h,rise:Math.min(w*.95,h*.6),...more}
  }
  const slit=(x,y,h=.17)=>({x,y,w:.034,h,rise:0,trim:.018,deep:.035,fill:'dark',plain:true})

  // A panel of coursed stone facing +z. Openings are cut through the courses
  // and lined with a reveal, so windows sit inside the wall thickness.
  function wall({half,out=0,from,to,holes=[],breaks=[],course=.068,length=.15,stone=limestone,gain=1}){
    const wide=typeof half==='number'?()=>half:half
    const deep=typeof out==='number'?()=>out:out
    const levels=[...new Set([from,to,...breaks,...holes.flatMap(o=>[o.y,o.y+o.h])])]
      .filter(y=>y>=from&&y<=to).sort((a,b)=>a-b)
    if(!seen([0,0,1])){
      const rows=[from,...breaks,to]
      for(let i=1;i<rows.length;i++){
        const a=rows[i-1],b=rows[i]
        face(stone[0],[[-wide(a),a,deep(a)],[wide(a),a,deep(a)],[wide(b),b,deep(b)],[-wide(b),b,deep(b)]],gain*.9)
      }
      return
    }
    for(let l=1;l<levels.length;l++){
      const low=levels[l-1],high=levels[l],rows=Math.max(1,Math.round((high-low)/course))
      for(let r=0;r<rows;r++){
        const a=mix(low,high,r/rows),b=mix(low,high,(r+1)/rows),y=(a+b)/2
        const edges=[[-wide(a),-wide(b)]]
        for(const o of holes.filter(o=>y>o.y&&y<o.y+o.h).sort((a,b)=>a.x-b.x)){
          const g=(o.trim??.024)*.55,s=span(o,a,g),t=span(o,b,g)
          edges.push([o.x-s,o.x-t],[o.x+s,o.x+t])
        }
        edges.push([wide(a),wide(b)])
        for(let e=0;e<edges.length;e+=2)lay(edges[e],edges[e+1],a,b,deep,length,stone,gain)
      }
    }
    for(const o of holes)opening(o,deep(o.y+o.h*.5))
  }
  function lay(left,right,a,b,deep,length,stone,gain){
    const width=(right[0]+right[1]-left[0]-left[1])/2
    if(width<.004)return
    const n=Math.max(1,Math.round(width/(length*rand(.72,1.3))))
    let u=0
    for(let i=0;i<n;i++){
      const v=i===n-1?1:(i+1+rand(-.28,.28))/n
      const p=(t,y,l,s)=>[mix(left[l],right[l],t),y,deep(y),s]
      const accent=rand()<.09?rand(-.17,.12):0
      const g=gain*(1+rand(-.055,.055)+accent),c=pick(stone)
      const quad=[p(u,a,0,.89),p(v,a,0,.91),p(v,b,1,1.04),p(u,b,1,1.02)]
      face(c,quad,g)
      // The odd stone stands proud and catches the raking light.
      if(rand()<.055&&width*(v-u)>.075&&i&&i<n-1)boss(quad,c,g*1.06)
      u=v
    }
  }
  function boss(quad,c,gain){
    const [a,b,d,e]=quad.map((p,i)=>[p[0]+(i===0||i===3?.007:-.007),p[1]+(i<2?.007:-.007),p[2]+.011,p[3]])
    face(c,[a,b,d,e],gain)
    face(c,[quad[0],quad[1],b,a],gain*.74)
    face(c,[quad[1],quad[2],d,b],gain*.86)
    face(c,[quad[2],quad[3],e,d],gain*1.08)
    face(c,[quad[3],quad[0],a,e],gain)
  }

  function opening(o,z){
    const trim=o.trim??.024,deep=o.deep??.05,lip=.013
    const a=outline(o,z+lip),b=outline(o,z-deep),c=outline(o,z+lip,trim),d=outline(o,z-.008,trim)
    for(let i=0;i<a.length-1;i++){
      const g=rand(.9,1.07),s=pick(dressed)
      face(s,[c[i],a[i],a[i+1],c[i+1]],g)
      face(s,[d[i],c[i],c[i+1],d[i+1]],g*.9)
      face(s,[a[i],[...b[i],.5],[...b[i+1],.5],a[i+1]],g*.86)
    }
    const end=a.length-1
    face(dressed[1],[a[0],a[end],[...b[end],.6],[...b[0],.6]],.95)
    if(!o.plain)block(o.x,o.y-.03,z+.014,o.w+trim*2+.022,.03,.058,pick(dressed),.94)
    if(o.fill==='portal')return portal(o,z)
    const lit=o.fill!=='dark'&&(o.lit??rand()<.72)
    const pane=outline(o,z-deep).reverse().map(p=>[...p,mix(1.18,.66,(p[1]-o.y)/o.h)])
    if(o.fill==='dark')as(PLAIN,()=>face(0x2f2a28,pane))
    else if(lit)as(GLOW,()=>face(pick([0xd08d45,0xdba058,0xc27e3e]),pane,1.62))
    else as(PLAIN,()=>face(0x46524f,pane))
    if(o.fill==='dark')return
    as(PLAIN,()=>{
      const f=z-deep+.006
      if(o.w>.085)block(o.x,o.y,f,.009,o.h*.95,.01,pitch)
      const bars=Math.max(1,Math.round((o.h-o.rise*.5)/.075))
      for(let i=1;i<=bars;i++){
        const y=o.y+(o.h-o.rise*.35)*i/(bars+.4)
        block(o.x,y,f,span(o,y)*1.96,.006,.008,pitch)
      }
    })
  }

  // Recessed orders, a raised portcullis and a pair of planked doors.
  function portal(o,z){
    const steps=[[0,-.05],[-.026,-.05],[-.026,-.1],[-.05,-.1],[-.05,-.21]]
    for(let k=1;k<steps.length;k++){
      const a=outline(o,z+steps[k-1][1],steps[k-1][0]),b=outline(o,z+steps[k][1],steps[k][0])
      for(let i=0;i<a.length-1;i++)face(pick(dressed),[a[i],b[i],b[i+1],a[i+1]],rand(.88,1.04)*(k%2?1:.8))
    }
    const inner={...o,w:o.w-.1,h:o.h-.06,rise:o.rise-.06}
    const back=z-.21,half=inner.w/2
    as(GLOW,()=>{
      const glow=outline(inner,back+.001).reverse().map(p=>[...p,mix(1.85,.34,clamp((p[1]-o.y)/o.h*1.12))])
      face(0xa8622c,glow)
      // The lit passage narrows to the inner court door.
      face(0x54301d,outline({...inner,w:half*.8,h:inner.h*.62,rise:inner.rise*.55},back+.004).reverse())
      face(0xb98a55,[[o.x-o.w*.52,o.y+.003,z+.012,.8],[o.x+o.w*.52,o.y+.003,z+.012,.8],[o.x+o.w*.52,o.y+.003,back,1.15],[o.x-o.w*.52,o.y+.003,back,1.15]],.8)
    })
    as(WOOD,()=>{
      for(const side of [-1,1])at(o.x+side*half,0,z-.115,side*1.02,()=>{
        const leaf=half*.94,top=o.y+inner.h-inner.rise*.52
        for(let i=0;i<4;i++){
          const x=-side*leaf*(i+.5)/4,crest=top+inner.rise*.45*(i+.5)/4
          block(x,o.y+.006,0,leaf/4*.94,crest-o.y,.018,pick([oak,timber,0x6b4c34]))
        }
        for(const t of [.16,.66])block(-side*leaf*.46,mix(o.y,top,t),.012,leaf*.86,.02,.01,iron)
      })
      const sill=o.y+o.h*.7
      for(let i=-3;i<=3;i++){
        const x=o.x+i*o.w*.118,y=o.y+o.h-.02-Math.abs(i)*.052
        if(y<=sill)continue
        block(x,sill,z-.078,.014,y-sill,.014,pitch)
        beam([x,sill+.002,z-.078],[x,sill-.034,z-.078],.009,.009,iron)
      }
      for(const t of [.05,.13])block(o.x,sill+t,z-.072,span(o,sill+t,-.03)*2,.013,.012,pitch)
    })
  }

  // Alternating long and short corner stones.
  function quoins(x,z,sx,sz,from,to){
    if(!seen([sx,0,0])&&!seen([0,0,sz]))return
    const n=Math.round((to-from)/.078),h=(to-from)/n
    for(let i=0;i<n;i++){
      const w=i%2?.115:.068,d=i%2?.068:.115
      block(x-sx*(w/2-.012),from+i*h,z-sz*(d/2-.012),w,h*.97,d,pick(dressed),1,rand(.93,1.05))
    }
  }
  // A stepped buttress against a wall whose face lies at z.
  function buttress(x,z,from,height,w=.1,d=.12){
    at(x,0,0,0,()=>{
      let y=from
      for(const [part,k,next] of [[.5,1,.6],[.36,.6,0]]){
        const top=y+height*part,front=z+d*k,rest=z+d*next,crest=top+(k-next)*d*1.05
        wall({half:w/2,out:front,from:y,to:top,length:.085,stone:dressed,gain:.97})
        for(const s of [-1,1]){
          const rows=Math.max(2,Math.round((top-y)/.085))
          for(let i=0;i<rows;i++){
            const a=mix(y,top,i/rows),b=mix(y,top,(i+1)/rows)
            const side=[[s*w/2,a,front,.9],[s*w/2,a,z,.9],[s*w/2,b,z],[s*w/2,b,front]]
            face(pick(limestone),s>0?side:side.reverse(),rand(.94,1.04))
          }
          const cheek=[[s*w/2,top,front-.004],[s*w/2,top,z],[s*w/2,crest-.012,z],[s*w/2,crest-.012,rest-.004]]
          face(dressed[0],s>0?cheek:cheek.reverse(),.95)
        }
        const g=w/2+.01
        const my=mix(top-.012,crest,.52),mz=mix(front+.012,rest,.52)
        face(pick(dressed),[[-g,top-.012,front+.012],[g,top-.012,front+.012],[g,my+.004,mz+.004,.86],[-g,my+.004,mz+.004,.86]],.98)
        face(pick(dressed),[[-g,my,mz+.009,1.02],[g,my,mz+.009,1.02],[g,crest,rest,.86],[-g,crest,rest,.86]],.95)
        face(dressed[1],[[-g,top-.034,front+.012],[g,top-.034,front+.012],[g,top-.012,front+.012],[-g,top-.012,front+.012]],.88)
        y=top
      }
    })
  }
  // String courses and copings on faceted towers.
  function ring(n,r,y,h,lip,stone=dressed,gain=1){
    const c=Math.cos(Math.PI/n),s=Math.sin(Math.PI/n)
    for(let i=0;i<n;i++)at(0,0,0,i*tau/n,()=>{
      const R=r+lip,k=Math.max(1,Math.round(2*R*s/.13))
      for(let j=0;j<k;j++){
        const p=(t,q,y,l)=>[mix(-q*s,q*s,t),y,q*c,l],a=j/k,b=(j+1)/k,g=gain*rand(.93,1.06),w=pick(stone)
        face(w,[p(a,R,y,.88),p(b,R,y,.88),p(b,R,y+h),p(a,R,y+h)],g)
        face(w,[p(a,R,y+h),p(b,R,y+h),p(b,r-.02,y+h+.008),p(a,r-.02,y+h+.008)],g*1.03)
        face(w,[p(b,R,y),p(a,R,y),p(a,r-.02,y-.014),p(b,r-.02,y-.014)],g*.72)
      }
    })
  }
  function drum({n,r,from,to,batter=0,rise=.4,holes=()=>[],course,length,stone,gain}){
    const c=Math.cos(Math.PI/n),s=Math.sin(Math.PI/n)
    const R=y=>r*(1+batter*Math.max(0,1-(y-from)/rise)**2)
    for(let i=0;i<n;i++)at(0,0,0,i*tau/n,()=>wall({
      half:y=>R(y)*s,out:y=>R(y)*c,from,to,holes:holes(i)||[],course,length,stone,gain
    }))
  }

  // ---- Roofs --------------------------------------------------------------

  // Lays overlapping slates on surface(u,v): u runs along the eaves, v rises
  // to the ridge. Each has a thick lower edge and its own slight tilt.
  function slates(surface,{width,rows,size=.088}){
    const n=unit(cross(minus(surface(.9,.35),surface(.1,.35)),minus(surface(.5,.6),surface(.5,.1))))
    const visible=seen(n)
    const beds=visible?Math.ceil(rows/2):3
    as(SLATE,()=>{
      for(let i=0;i<beds;i++){
        const a=i/beds,b=(i+1)/beds
        face(0x213f40,[surface(0,a),surface(1,a),surface(1,b),surface(0,b)].map(p=>push(p,n,-.007)))
      }
      if(!visible)return
      for(let r=0;r<rows;r++){
        const v=r/rows,top=Math.min(1,(r+1.22)/rows)
        const count=Math.max(1,Math.round(width(v+.4/rows)/size)),shift=r%2*.5
        let u=0
        for(let i=0;i<=count&&u<1;i++){
          const next=clamp(i>=count-(shift?0:1)?1:(i+1-shift+rand(-.16,.16))/count)
          if(next-u<.004)continue
          const drop=rand()<.05?.34:rand(0,.16)
          const low=v-drop/rows*(r?1:.35),l=rand(.008,.017),m=rand(.008,.017)
          const p=surface(u,low),q=surface(next,low),gain=rand(.9,1.09)
          const c=rand()<.05?pick(oldSlate):pick(slate)
          const a=[...push(p,n,l).slice(0,3),1.12],b=[...push(q,n,m).slice(0,3),1.08]
          face(c,[a,b,[...surface(next,top),.8],[...surface(u,top),.8]],gain)
          face(c,[p,q,b,a],gain*.6)
          u=next
        }
      }
    })
  }
  const fall=(a,b)=>Math.hypot(...minus(a,b))

  // Steep faceted roof with a bell-cast kick at the eaves.
  function spire({n,r,y,h,flare=.26,size,cap=.05}){
    const c=Math.cos(Math.PI/n),s=Math.sin(Math.PI/n)
    const R=t=>r*((1-flare)*(1-t)+flare*(1-t)**5)
    const rows=Math.round(h/.078)
    for(let i=0;i<n;i++){
      at(0,0,0,i*tau/n,()=>{
        slates((u,v)=>[(2*u-1)*R(v)*s,y+h*v,R(v)*c],{width:v=>2*R(v)*s,rows,size})
        as(WOOD,()=>{
          face(pitch,[[-r*s,y-.012,r*c],[0,y+.02,0],[r*s,y-.012,r*c]])
          face(timber,[[-r*s,y-.03,r*c],[r*s,y-.03,r*c],[r*s,y+.012,r*c],[-r*s,y+.012,r*c]])
        })
      })
      at(0,0,0,(i+.5)*tau/n,()=>as(SLATE,()=>{
        for(let k=0;k<9;k++){
          const a=k/9,b=(k+1)/9,w=mix(.026,.012,a),g=rand(.92,1.1),c=k%4?lead:0x687259
          const p=(x,t,d)=>[x,y+h*t-(t===a?.006:0),R(t)+d]
          face(c,[p(-w,a,.004),p(0,a,.031),p(0,b,.023),p(-w*.94,b,.002)],g)
          face(c,[p(0,a,.031),p(w,a,.004),p(w*.94,b,.002),p(0,b,.023)],g*.94)
        }
      }))
    }
    as(PLAIN,()=>stem(6,y+h*(1-cap*1.7),r*cap*1.5,y+h*1.035,.008,lead))
  }

  // Pitched roof with its ridge along z. The old timbers sag a little.
  function gabled({half,eave,ridge,length,over=.1,size,rafters=true,verge=1}){
    const slope=(ridge-eave)/half,reach=half+over,L=length/2
    const lift=.035
    const drop=t=>.02*(1-(2*t-1)**2)
    for(const side of [-1,1]){
      const surface=(u,v)=>[side*reach*(1-v),ridge+lift-slope*reach*(1-v)+.05*(1-v)**3-drop(u)*(.4+.6*v),side*L*(1-2*u)]
      slates(surface,{width:()=>length,rows:Math.round(fall(surface(0,0),surface(0,1))/.078),size})
      as(WOOD,()=>{
        const under=v=>[0,1].map(u=>push(surface(u,v),[0,-1,0],.04))
        const [a,b]=under(0),[c,d]=under(1)
        face(pitch,[b,a,c,d])
        const [e,f]=[surface(0,0),surface(1,0)]
        face(timber,[a,b,f,e],.95)
        if(rafters&&seen([side,.2,0])){
          const count=Math.round(length/.115)
          for(let i=1;i<count;i++){
            const [x,y,z]=surface(i/count,.02)
            beam([x-side*.012,y-.058,z],[side*(half-.01),y-.03+over*slope*.7,z],.026,.034,timber)
          }
        }
        for(const end of [0,1]){
          const front=side*L*(1-2*end)
          if(!seen([0,0,Math.sign(front)]))continue
          const z=front+Math.sign(front)*.008
          let last
          for(const v of [0,.2,.5,1]){
            const p=surface(end,v),q=[p[0],p[1]-.026,z]
            if(last)beam(last,q,.034,.072*verge,oak,rand(.92,1.05))
            last=q
          }
        }
      })
    }
    as(SLATE,()=>{
      const n=Math.round(length/.12)
      for(let i=0;i<n;i++){
        const a=i/n,b=(i+1)/n,y=t=>ridge+lift-drop(t)+.012
        for(const s of [-1,1]){
          const strip=[[0,y(a)+.016,L*(2*a-1)],[s*.036,y(a)-.026,L*(2*a-1),.86],[s*.036,y(b)-.026,L*(2*b-1),.86],[0,y(b)+.01,L*(2*b-1)]]
          face(i%4?lead:0x7c8468,s<0?strip:strip.reverse(),rand(.88,1.1))
        }
      }
    })
  }

  // Masonry building under a gabled roof, ridge along local z.
  function range({w,d,base,eave,ridge,front,back,left,right,over,end=.09,stone,size,corners=true,rafters,verge}){
    const half=w/2,gable=y=>y<=eave?half:half*Math.max(0,(ridge-y)/(ridge-eave))
    const batter=y=>.026*Math.max(0,1-(y-base)/.16)
    for(const [angle,holes,out] of [[0,front,d/2],[Math.PI,back,d/2]]){
      at(0,0,0,angle,()=>wall({half:gable,out:y=>out+batter(y),from:base,to:ridge,breaks:[eave],holes,stone}))
    }
    for(const [side,holes] of [[-1,left],[1,right]]){
      at(0,0,0,side*Math.PI/2,()=>wall({half:d/2,out:y=>half+batter(y),from:base,to:eave,holes,stone}))
    }
    if(corners)for(const sx of [-1,1])for(const sz of [-1,1])quoins(sx*half,sz*d/2,sx,sz,base+.02,eave-.015)
    gabled({half,eave,ridge,length:d+2*end,over,size,rafters,verge})
  }
  function chimney(x,y,z,h,w=.15,d=.2){
    at(x,0,z,0,()=>{
      for(let i=0;i<4;i++)at(0,0,0,i*tau/4,()=>wall({half:(i%2?d:w)/2,out:(i%2?w:d)/2,from:y,to:y+h,course:.052,length:.08,stone:rubble,gain:1.06}))
      block(0,y+h-.075,0,w+.03,.028,d+.03,dressed[1])
      block(0,y+h,0,w+.045,.035,d+.045,dressed[0],.92)
      as(PLAIN,()=>{
        for(const s of [-1,1])at(0,0,s*d*.23,0,()=>{
          stem(7,y+h+.03,.034,y+h+.115,.027,0x9a6448)
          stem(7,y+h+.108,.034,y+h+.126,.034,0x86543d)
          stem(7,y+h+.125,.022,y+h+.128,.021,0x2b2320)
        })
      })
    })
  }

  // Tapering pennant, both faces, on an iron-shod pole.
  function pennant(y,height,len,drop=.11){
    as(PLAIN,()=>{
      stem(5,y,.012,y+height,.007,pitch)
      const point=(t,k)=>{
        const w=drop*(1-t*.82),sway=Math.sin(t*6.6+.4)
        return [t*len,y+height-.03-.05*t+.022*sway*t-w*k,.05*sway*(.25+t),1+.16*Math.cos(t*6.6+.4)]
      }
      for(let i=0;i<9;i++)for(let k=0;k<2;k++){
        const q=[point(i/9,(k+1)/2),point((i+1)/9,(k+1)/2),point((i+1)/9,k/2),point(i/9,k/2)]
        face(madder,q,k?.88:1.03)
        face(madder,q.slice().reverse(),k?.74:.86)
      }
    })
  }

  // ---- Planting -----------------------------------------------------------

  const ball=new T.IcosahedronGeometry(1,0).getAttribute('position')
  const crag=new T.IcosahedronGeometry(1,1).getAttribute('position')
  const sunward=unit([-.55,.78,.42])
  const lightOn=n=>.5+.5*dot(turned(n),sunward)

  function leaf(p,n,size,c,gain=1){
    const f=unit([n[0]+rand(-.55,.55),n[1]+rand(-.35,.6),n[2]+rand(-.55,.55)])
    const t=unit(cross(f,[rand(-1,1),rand(-.4,.4),rand(-1,1)])),b=cross(f,t)
    const soft=unit([n[0]*.7+f[0]*.3,n[1]*.7+f[1]*.3+.1,n[2]*.7+f[2]*.3])
    face(c,[[...push(p,t,size).slice(0,3),1.12],push(p,b,size*.56),[...push(p,t,-size).slice(0,3),.82],push(p,b,-size*.56)],gain,soft)
  }
  function direction(low=-.3){
    const y=rand(low,1),a=rand(0,tau),r=Math.sqrt(Math.max(0,1-y*y))
    return [Math.sin(a)*r,y,Math.cos(a)*r]
  }
  // Overlapping leafy domes. Only the crowns that catch the sun may flower.
  function shrub(x,y,z,r,ramp=box,{lumps=4,tall=.92,bloom,leaves=43}={}){
    const turn=rand(0,tau)
    for(let l=0;l<lumps;l++){
      const a=turn+l*tau/Math.max(1,lumps-1),off=l?r*rand(.5,.68):0,R=r*(l?rand(.48,.64):.7)
      const cx=x+Math.sin(a)*off,cz=z+Math.cos(a)*off,cy=y+R*tall*(l?.52:.82),hue=rand(-.09,.09)
      as(SHRUB,()=>{
        for(let i=0;i<ball.count;i+=3){
          const v=[0,1,2].map(j=>[ball.getX(i+j),ball.getY(i+j),ball.getZ(i+j)])
          const n=unit([v[0][0]+v[1][0]+v[2][0],v[0][1]+v[1][1]+v[2][1],v[0][2]+v[1][2]+v[2][2]])
          face(tone(ramp,lightOn(n)**2*.55),v.map(p=>[cx+p[0]*R*.9,cy+p[1]*R*.9*tall,cz+p[2]*R*.9]),1,n)
        }
      })
      as(LEAF,()=>{
        const n=Math.round(leaves*(R/.075)**1.15)
        for(let i=0;i<n;i++){
          const d=direction()
          if(!seen(d,-.25))continue
          const q=R*rand(.86,1.07),p=[cx+d[0]*q,cy+d[1]*q*tall,cz+d[2]*q]
          const t=lightOn(d)
          if(bloom&&d[1]>.05&&rand()<.62*t)leaf(p,d,rand(.014,.022),tone(bloom,t*.85+rand(-.25,.25)))
          else leaf(p,d,rand(.018,.031),tone(ramp,t*t+hue+rand(-.15,.12)))
        }
      })
    }
  }
  function cypress(x,y,z,h,r=h*.125){
    const lean=[rand(-.03,.03),rand(-.03,.03)]
    const R=t=>r*(t<.26?mix(.72,1,t/.26):Math.max(0,1-((t-.26)/.74)**1.7))
    const p=(t,a,k=1,s=1)=>[x+lean[0]*t+Math.sin(a)*R(t)*k,y+h*t,z+lean[1]*t+Math.cos(a)*R(t)*k,s]
    const shade=(n,j=0)=>tone(cypressTone,lightOn(n)**1.8*.92+j)
    as(SHRUB,()=>{
      for(let k=0;k<6;k++)for(let i=0;i<8;i++){
        const a=i*tau/8,b=(i+1)*tau/8,n=unit([Math.sin((a+b)/2),.25,Math.cos((a+b)/2)])
        face(shade(n,-.1),[p(k/6,a),p(k/6,b),p((k+1)/6,b),p((k+1)/6,a)],1,n)
      }
    })
    // Short upswept sprays, pressed close to the column.
    as(LEAF,()=>{
      const count=Math.round(330*h)
      for(let i=0;i<count;i++){
        const t=rand(-.02,.9),a=rand(0,tau),n=unit([Math.sin(a),.3,Math.cos(a)])
        if(!seen(n,-.12))continue
        const w=rand(.16,.34),up=rand(.05,.1)/h,j=rand(-.17,.15)
        const q=p(Math.max(0,t),a-w,1.01,.86),r=p(Math.max(0,t),a+w,1.01,.86),tip=p(Math.min(1,t+up),a+rand(-.1,.1),rand(1.06,1.17),1.14)
        face(shade(n,j),[q,r,tip],1,n)
      }
    })
  }
  // Ivy on a wall facing +z. Stems wander up from (x,y), or fall when h is
  // negative; each node carries dark leaves beneath and lit ones on top.
  function ivy(x,y,z,w,h,stems){
    as(LEAF,()=>{
      for(let k=0;k<stems;k++){
        const root=stems>1?mix(-w/2,w/2,k/(stems-1)):0,reach=Math.abs(h)*(k%2?rand(.4,.72):rand(.78,1)),phase=rand(0,tau)
        const nodes=Math.max(2,Math.round(reach/.047))
        for(let i=0;i<nodes;i++){
          const t=i/nodes,cx=x+root*(1-.25*t)+.032*Math.sin(t*5+phase)*(1+t),cy=y+Math.sign(h)*reach*t
          const spread=mix(.044,.018,t),count=Math.round(mix(7,3,t))
          for(let j=0;j<count;j++){
            const under=j<count*.4,q=rand(-1,1)*spread,v=rand(-1,1)*.032
            const n=unit([q/spread*.5,.4,1])
            leaf([cx+q,cy+v,z+(under?.008:rand(.018,.034))],n,under?rand(.026,.034):rand(.016,.026),
              tone(ivyTone,under?rand(.04,.26):lightOn(n)*.78+v*4+rand(-.2,.16)))
          }
        }
      }
    })
  }
  function grass(x,y,z,r,count,ramp=box){
    as(LEAF,()=>{
      for(let i=0;i<count;i++){
        const a=rand(0,tau),d=r*Math.sqrt(rand()),px=x+Math.sin(a)*d,pz=z+Math.cos(a)*d
        const l=rand(.04,.1),w=rand(.006,.012)
        face(tone(ramp,rand(.3,.95)),[[px-w,y-.004,pz,.62],[px+w,y-.004,pz,.62],[px+rand(-.03,.03),y+l,pz+rand(-.02,.02),1.12]],1,[0,.95,.3])
      }
    })
  }
  // Boulders are balls planed off by a few random cuts, half sunk in earth.
  function boulder(x,y,z,r,h=.8){
    const cuts=Array.from({length:9},()=>[direction(-.2),rand(.54,.8)]),a=rand(0,tau),stretch=rand(.78,1.15)
    const shape=i=>{
      let v=[crag.getX(i),crag.getY(i),crag.getZ(i)]
      for(const [n,d] of cuts){
        const over=dot(v,n)-d
        if(over>0)v=push(v,n,-over).slice(0,3)
      }
      const u=v[0]*stretch,w=v[2]/stretch
      return [x+r*(u*Math.cos(a)+w*Math.sin(a)),y+r*h*v[1],z+r*(w*Math.cos(a)-u*Math.sin(a)),.84+.2*v[1]]
    }
    const c=pick([0xa1988b,0x938c82,0xaca08e,0x9a938b])
    as(ROCK,()=>{
      for(let i=0;i<crag.count;i+=3)face(c,[shape(i),shape(i+1),shape(i+2)],rand(.94,1.06))
    })
  }

  // ---- Curtain wall and terraces -------------------------------------------

  // Points run left to right as seen from outside the wall.
  function rampart(points,{base=0,top,thick=.1,batter=.06,holes=()=>[],stone,crenels=false}){
    for(let i=0;i<points.length-1;i++){
      const [x,z]=points[i],[u,v]=points[i+1],len=Math.hypot(u-x,v-z)
      at((x+u)/2,0,(z+v)/2,Math.atan2(z-v,u-x),()=>{
        const out=y=>thick/2+batter*Math.max(0,1-(y-base)/.45)**2,half=y=>len/2+out(y)*.17,plinth=base?base:.17
        const cut=holes(i)||[]
        if(!base&&!cut.some(o=>o.y<plinth)){
          wall({half,out:y=>out(y)+.014,from:-.03,to:plinth,stone:rubble,course:.075,length:.17,gain:1.08})
          face(dressed[1],[[-half(plinth),plinth,out(plinth)+.014],[half(plinth),plinth,out(plinth)+.014],[half(plinth),plinth+.018,out(plinth)-.004],[-half(plinth),plinth+.018,out(plinth)-.004]],1.03)
          wall({half,out,from:plinth,to:top,holes:cut,stone})
        }else wall({half,out,from:base,to:top,holes:cut,stone})
        at(0,0,0,Math.PI,()=>wall({half:len/2,out:thick/2,from:Math.max(base,top-.3),to:top,stone}))
        if(!seen([0,0,1],-.5))return block(0,top,0,len+.02,.045,thick+.045,dressed[0])
        const n=Math.max(1,Math.round(len/.15))
        for(let j=0;j<n;j++){
          block(mix(-len/2,len/2,(j+.5)/n),top+rand(-.003,.004),rand(-.003,.003),len/n*.985+.005,.044,thick+.05,pick(dressed),.965,rand(.94,1.06))
        }
        if(crenels)for(let j=i*n%2;j<n;j+=2){
          merlon(mix(-len/2,len/2,(j+.5)/n),top+.04,0,.12,.105,thick*.88)
        }
      })
    }
  }
  function merlon(x,y,z,w,h,d,loop){
    block(x,y,z,w,h*.55,d,pick(limestone),1,rand(.95,1.05))
    block(x,y+h*.55,z,w*.985,h*.45,d,pick(limestone),1,rand(.95,1.05))
    block(x,y+h,z,w+.022,.028,d+.026,pick(dressed),.8,1.02)
    if(loop)as(PLAIN,()=>face(0x3a3431,[[x-.009,y+.03,z+d/2+.002],[x+.009,y+.03,z+d/2+.002],[x+.009,y+h*.86,z+d/2+.002],[x-.009,y+h*.86,z+d/2+.002]]))
  }
  function post(x,y,z,w,h,angle=0,flat=false){
    at(x,0,z,angle,()=>{
      for(let i=0;i<4;i++)at(0,0,0,i*tau/4,()=>wall({half:t=>w/2+.022*Math.max(0,1-(t-y)/.18),out:t=>w/2+.022*Math.max(0,1-(t-y)/.18),from:y,to:y+h,length:.1,course:.075}))
      block(0,y+h,0,w+.045,.032,w+.045,pick(dressed))
      if(!flat)block(0,y+h+.032,0,w+.018,.05,w+.018,pick(dressed),.34)
    })
  }
  function stairs(x,z,low,high,w,run,count){
    as(PAVING,()=>{
      for(let i=0;i<count;i++){
        const y=mix(low,high,(i+1)/count),front=z-run*i/count,deep=run/count
        for(let k=0;k<3;k++){
          // The middle of each tread is worn pale.
          const worn=k===1?1.05:.98
          block(x+(k-1)*w/3,low-.02,front-deep*.5,w/3*.992,y-low+.02+rand(-.003,.003),deep*1.02,pick(dressed),1,worn*rand(.95,1.04))
        }
        block(x,y-.012,front-deep*.42,w+.012,.016,deep*1.04,pick(dressed),1,1.05)
      }
    })
  }
  // Uneven turf and beds between a building and the parapet.
  function turf(outer,inner,y,ramp=[0x4a5a30,0x6d7d3c,0x91984c]){
    const point=(i,t)=>{
      const x=mix(inner[i][0],outer[i][0],t),z=mix(inner[i][1],outer[i][1],t)
      return [x,y+.02*noise(x*7,3,z*7),z,.84+.36*noise(x*5+9,1,z*5)]
    }
    as(PLAIN,()=>{
      for(let i=0;i<outer.length-1;i++)for(let k=0;k<4;k++){
        const p=point(i,k/4),q=point(i,(k+1)/4),r=point(i+1,(k+1)/4),s=point(i+1,k/4)
        face(tone(ramp,noise(p[0]*4,5,p[2]*4)),[p,q,r,s])
      }
    })
  }

  const curve=(a,k=1)=>[1.56*k*Math.sin(a),1.22*k*Math.cos(a)]
  const arc=(from,to,n,k)=>Array.from({length:n+1},(_,i)=>curve(mix(from,to,i/n),k))

  // Lower bailey, right of the steps and round to the far side.
  const east=arc(.3,1.42,7),west=arc(-1.86,-.44,8)
  const arcade=lancet(0,.03,.165,.42,{rise:.17,deep:.11,fill:'dark',trim:.032,plain:true})
  rampart(east,{top:.6,crenels:true,holes:i=>i===2||i===4?[slit(0,.27)]:[]})
  rampart(west,{top:.58,holes:i=>[3,5,6].includes(i)?[{...arcade,h:i===6?.42:.37}]:[]})
  rampart(arc(1.47,Math.PI*2-1.86,11),{top:.64})
  turf(arc(.3,1.62,8,.98),arc(.3,1.62,8,.2),.38)
  turf(arc(-1.86,-.4,8,.98),arc(-1.86,-.4,8,.2),.42)
  for(const [a,h,w] of [[.3,.74,.15],[.82,.74,.135],[-.44,.74,.15],[-1.32,.72,.14],[-1.86,.9,.15]]){
    const [x,z]=curve(a)
    post(x,-.02,z,w,h,a)
  }

  // Upper garden, wrapped around the foot of the west tower.
  const terrace=[[-1.52,-.34],[-1.44,-.08],[-1.29,.15],[-1.09,.32],[-.93,.4]]
  rampart(terrace,{base:.36,top:.92,thick:.09,batter:.045,holes:i=>i===2?[slit(0,.6,.14)]:[]})
  rampart([[-.7,.42],[-.5,.42]],{base:.36,top:.92,thick:.09,batter:.045})
  turf(terrace.map(([x,z])=>[x*.99,z*.99]),terrace.map(()=>[-.6,-.3]),.8)
  stairs(-.815,.86,.42,.81,.19,.46,6)
  for(const x of [-.935,-.695]){
    for(let i=0;i<4;i++){
      const a=i/4,b=(i+1)/4
      beam([x,mix(.5,.92,a),mix(.88,.42,a)],[x,mix(.5,.92,b),mix(.88,.42,b)],.05,.05,pick(dressed),rand(.94,1.05))
      face(pick(limestone),[[x+.018,.4,mix(.88,.42,a)],[x+.018,.4,mix(.88,.42,b)],[x+.018,mix(.5,.92,b),mix(.88,.42,b)],[x+.018,mix(.5,.92,a),mix(.88,.42,a)]],rand(.92,1.05))
    }
  }
  post(-.935,.4,.42,.09,.6)

  // ---- Buildings ------------------------------------------------------------

  // Great keep: battered foot, corbelled wall walk, low roof behind merlons.
  at(.1,0,-.52,.12,()=>{
    const n=8,r=.5,c=Math.cos(Math.PI/n),s=Math.sin(Math.PI/n),top=2.56
    drum({n,r,from:.3,to:top,batter:.1,rise:.7,holes:i=>i%2
      ?[slit(0,2.12,.2)]
      :[lancet(0,2.04,.105,.32,{lit:true})]})
    ring(n,r,1.93,.032,.02)
    ring(n,r,top-.012,.03,.018)
    for(let i=0;i<n;i++)at(0,0,0,i*tau/n,()=>{
      if(seen([0,0,1]))for(let j=0;j<5;j++){
        const x=(j-2)*.078,z=r*c
        block(x,top-.055,z+.012,.034,.05,.045,pick(dressed),1,.92)
        block(x,top-.012,z+.026,.038,.046,.082,pick(dressed))
      }
      const R=r+.062,q=R-.095
      wall({half:R*s,out:R*c,from:top+.032,to:top+.17,course:.069,stone:limestone})
      at(0,0,0,Math.PI,()=>wall({half:q*s,out:-q*c,from:top+.05,to:top+.17,course:.06}))
      face(rubble[1],[[-R*s,top+.032,R*c],[0,top+.032,0],[R*s,top+.032,R*c]],.7)
      face(rubble[1],[[-q*s,top+.055,q*c],[q*s,top+.055,q*c],[0,top+.055,0]],.92)
      for(let j=0;j<3;j++)block((j-1)*R*s*.655,top+.17,(R-.048)*c,R*s*.65,.026,.122,pick(dressed),.97,rand(.95,1.05))
      for(const x of [-1,1])merlon(x*R*s*.5,top+.192,(R-.048)*c,.128,.135,.094,seen([0,0,1],.2)&&x>0)
    })
    spire({n,r:.4,y:top+.13,h:.5,flare:.08,size:.082,cap:.1})
    at(0,0,0,.34,()=>pennant(top+.6,.56,.56,.13))
  })

  // West tower: square, with an oak fighting gallery under a tall roof.
  at(-.985,0,-.25,.05,()=>{
    const half=.255,top=1.75
    const holes=[[lancet(0,1.12,.125,.36,{lit:true})],[lancet(0,1.16,.11,.34)],[],[slit(0,1.3)]]
    for(let i=0;i<4;i++)at(0,0,0,i*tau/4,()=>wall({
      half:y=>half+.05*Math.max(0,1-(y-.7)/.4)**2,out:y=>half+.05*Math.max(0,1-(y-.7)/.4)**2,from:.7,to:top,holes:holes[i]
    }))
    for(const sx of [-1,1])for(const sz of [-1,1])quoins(sx*half,sz*half,sx,sz,1.02,top-.03)
    const g=half+.046,floor=top,head=top+.27
    for(let i=0;i<4;i++)at(0,0,0,i*tau/4,()=>{
      block(0,1.02,half+.006,half*2+.03,.028,.03,dressed[2])
      as(WOOD,()=>{
        face(pitch,[[-g,floor,g],[0,floor,0],[g,floor,g]])
        if(!seen([0,0,1]))return face(timber,[[-g,floor,g],[g,floor,g],[g,head,g],[-g,head,g]])
        const boards=13
        for(let k=0;k<boards;k++){
          const a=mix(-g,g,k/boards),b=mix(-g,g,(k+1)/boards)-.004,z=g+rand(0,.005)
          face(pick([oak,timber,0x6d4f37,0x80624a]),[[a,floor-.012,z,.84],[b,floor-.012,z,.84],[b,floor+.13,z],[a,floor+.13,z]],rand(.88,1.08))
        }
        face(0x2a2320,[[-g,floor-.01,g-.012],[g,floor-.01,g-.012],[g,floor+.12,g-.012],[-g,floor+.12,g-.012]])
        face(0x2a2320,[[-g,floor+.12,g-.035],[g,floor+.12,g-.035],[g,head,g-.035],[-g,head,g-.035]])
        for(let k=0;k<=5;k++)block(mix(-g+.015,g-.015,k/5),floor+.12,g-.008,.03,.16,.03,oak)
        block(0,floor+.122,g+.004,2*g+.03,.026,.03,oak,1,1.08)
        block(0,floor-.022,g-.004,2*g+.04,.034,.04,timber)
        for(const x of [-.19,-.064,.064,.19])beam([x,floor-.15,half-.004],[x,floor-.02,g+.004],.03,.034,timber)
      })
    })
    spire({n:4,r:(g+.07)*Math.SQRT2,y:head,h:1.12,flare:.3,size:.09})
    at(0,0,0,.42,()=>pennant(head+1.08,.42,.44,.1))
  })

  // Solar wing, standing taller behind the hall.
  at(.93,0,-.56,0,()=>range({w:.58,d:.74,base:.3,eave:1.76,ridge:2.3,over:.085,end:.085,
    front:[lancet(0,1.8,.1,.24,{lit:true})],
    right:[lancet(-.18,1.1,.115,.38),lancet(.1,1.1,.115,.38),slit(-.04,.72)]}))
  chimney(1.03,1.95,-.72,.52)

  // Stair turret, tucked between the keep and the solar.
  at(.655,0,-.36,.1,()=>{
    drum({n:6,r:.165,from:1.3,to:2.5,course:.064,length:.1,holes:i=>i%2?[]:[slit(0,2.2,.16)]})
    ring(6,.165,2.08,.026,.016)
    ring(6,.165,2.46,.03,.022)
    spire({n:6,r:.262,y:2.5,h:.86,flare:.28,size:.075})
  })

  // Great hall. Its long south wall looks over the lower garden.
  at(.4,0,.02,Math.PI/2,()=>range({w:.74,d:1.42,base:.3,eave:1.3,ridge:1.9,over:.09,
    left:[.09,.33,.56].map(x=>lancet(x,.68,.12,.42,{lit:x!==.33})),
    front:[lancet(.05,.72,.19,.52,{bow:4}),slit(.05,1.42,.14)]}))
  for(const x of [.61,.845])buttress(x,.39,.34,.78,.085,.11)
  // Two timber dormers break its south slope.
  for(const [x,w] of [[.62,.2],[.94,.18]])at(x,0,.175,0,()=>{
    range({w,d:.3,base:1.36,eave:1.6,ridge:1.77,over:.045,end:.05,stone:plaster,corners:false,rafters:false,verge:.66,size:.07,
      front:[{x:0,y:1.485,w:w*.5,h:.115,rise:0,trim:.012,deep:.02,plain:true,lit:true}]})
    as(WOOD,()=>{
      for(const s of [-1,1])block(s*(w/2-.008),1.4,.152,.022,.21,.022,oak)
      block(0,1.608,.155,w+.02,.022,.024,oak)
      block(0,1.44,.158,w+.03,.022,.034,oak)
    })
  })
  chimney(.33,1.62,-.13,.52,.16,.22)

  // Gatehouse, with an open truss carrying the gable overhang.
  at(-.1,0,.55,0,()=>{
    const gate={x:0,y:.345,w:.37,h:.6,rise:.3,bow:5,trim:.046,plain:true,fill:'portal'}
    range({w:.84,d:.84,base:.3,eave:1.42,ridge:2.12,over:.115,end:.15,
      front:[gate,slit(-.275,1.13),slit(.275,1.13),lancet(0,1.52,.105,.25,{lit:true})],
      right:[lancet(-.17,.98,.105,.3),slit(-.17,.62)]})
    for(const s of [-1,1])buttress(s*.345,.42,.3,.86,.115,.115)
    block(0,.995,.432,.8,.03,.04,dressed[1])
    as(WOOD,()=>{
      const z=.535,rail=1.53
      for(const s of [-1,1]){
        beam([s*.37,1.16,.425],[s*.37,1.37,z],.04,.045,oak)
        beam([s*.37,1.375,.4],[s*.37,1.375,z+.03],.045,.05,timber)
        beam([s*.2,rail,z],[s*.045,1.86,z],.03,.036,timber)
      }
      beam([-.37,rail,z],[.37,rail,z],.042,.05,oak)
      beam([0,rail,z+.004],[0,2.06,z+.004],.04,.042,oak)
    })
    // Household cloth on an iron rail, sun-faded towards the hem.
    as(PLAIN,()=>{
      const y=1.44,h=.37,z=.47,w=.225,fold=t=>.012*Math.sin(t*15+1)
      beam([-w*.62,y,z],[w*.62,y,z],.013,.013,iron)
      for(const s of [-1,1])beam([s*w*.5,y,z],[s*w*.5,y+.004,.41],.01,.01,iron)
      for(let i=0;i<6;i++)for(let k=0;k<4;k++){
        const p=(a,b)=>{
          const t=a/6,v=b/4,tail=b===4?.075*(1-Math.abs(2*t-1)):0
          return [(t-.5)*w,y-h*v+tail,z+fold(t)*(.35+v),1.02+.2*Math.cos(t*15+1)+.1*v]
        }
        face(i===0||i===5||k===3?0x87372a:madder,[p(i,k+1),p(i+1,k+1),p(i+1,k),p(i,k)])
      }
    })
  })

  // East tower, anchoring the curtain wall.
  at(1.44,0,.14,.14,()=>{
    const r=.205,top=1.44
    drum({n:8,r,from:-.02,to:top,batter:.2,rise:.5,length:.1,holes:i=>i%2?[slit(0,1.1,.16)]:[lancet(0,1.06,.075,.21)]})
    ring(8,r,.94,.03,.016)
    ring(8,r,top-.03,.036,.02)
    as(WOOD,()=>{
      for(let i=0;i<16;i++)at(0,0,0,i*tau/16,()=>{
        if(seen([0,0,1]))beam([0,top-.1,r*.92],[0,top+.02,r+.075],.024,.028,timber)
      })
    })
    spire({n:8,r:.318,y:top+.02,h:.94,flare:.3,size:.075})
    at(0,0,0,.38,()=>pennant(top+.94,.4,.4,.09))
  })

  // ---- Entrance steps --------------------------------------------------------

  at(-.1,0,0,0,()=>{
    block(0,-.02,1.07,.78,.362,.22,rubble[1])
    as(PAVING,()=>{
      for(let i=0;i<4;i++)for(let k=0;k<2;k++)block((i-1.5)*.16+(k?.02:0),.335,1.02+k*.09,.156,.014,.086,pick(dressed),1,rand(.92,1.05))
    })
    stairs(0,1.73,0,.34,.56,.58,8)
    for(const s of [-1,1]){
      const x=s*.345
      for(let i=0;i<5;i++){
        const a=i/5,b=(i+1)/5,z=t=>mix(1.1,1.7,t),y=t=>mix(.5,.15,t)
        for(const f of [-1,1])for(let k=0;k<2;k++){
          const p=(t,q)=>[x+f*.05,mix(-.03,y(t),q),z(t),.86+.18*q]
          const quad=[p(b,k/2),p(a,k/2),p(a,(k+1)/2),p(b,(k+1)/2)]
          face(pick(limestone),f>0?quad:quad.reverse(),rand(.92,1.06))
        }
        beam([x,y(a)+.012,z(a)],[x,y(b)+.012,z(b)-.006],.135,.044,pick(dressed),rand(.95,1.06))
      }
      post(x,-.03,1.672,.115,.25)
      post(x,-.02,1.07,.13,.68,0,true)
      as(PLAIN,()=>{
        block(x,.692,1.07,.062,.012,.062,iron)
        as(GLOW,()=>block(x,.702,1.07,.044,.062,.044,0xdfa557,1,1.5))
        for(const a of [-1,1])for(const b of [-1,1])block(x+a*.025,.702,1.07+b*.025,.008,.066,.008,iron)
        block(x,.766,1.07,.074,.036,.074,iron,.25)
      })
    }
  })

  // ---- Grounds ---------------------------------------------------------------

  // Fallen stone and planting tie the wall foot into the meadow.
  for(const [a,k,r,h] of [[.62,1.05,.17,.9],[.74,1.1,.11,.8],[.98,1.04,.2,1.05],[1.12,1.09,.13,.8],[1.26,1.05,.16,1],
    [1.5,1.06,.18,1],[1.74,1.05,.14,.9],[-.7,1.08,.09,.7],[-1.42,1.05,.17,1.05],[-1.58,1.08,.12,.8],[-1.75,1.04,.17,1],[-2,1.03,.18,1]]){
    const [x,z]=curve(a,k)
    boulder(x,r*h*.36,z,r,h)
  }
  for(let i=0;i<26;i++){
    const a=rand(-2.1,1.9)
    if(Math.abs(a+.08)<.4)continue
    const [x,z]=curve(a,rand(1.06,1.15))
    boulder(x,.006,z,rand(.02,.045),.8)
  }
  cypress(.38,0,1.27,.72)
  cypress(.98,0,1.1,.62)
  cypress(.86,0,1.17,.44)
  cypress(.55,.37,.78,.72)
  cypress(1.02,.37,.62,.56)
  cypress(-1.24,.8,-.12,.86)
  cypress(-1.38,.8,-.3,.66)
  cypress(-.62,.8,.22,.56)
  cypress(-1.6,0,.4,.72)
  cypress(-1.2,.41,.58,.42)
  cypress(1.6,0,-.3,.86)

  const planting=[
    // Lower bailey beds, high enough to crest the parapet.
    [.4,.38,.62,.13,laurel],[.67,.5,.93,.16,box,mauve],[.84,.38,.55,.11,sage],[1.2,.52,.55,.16,laurel,mauve],
    [.48,.5,1.03,.12,sage,rose],[1.24,.42,.3,.12,box],[.98,.51,.78,.14,box,cream],[.82,.52,.9,.09,sage,rose],
    // West terraces.
    [-1.13,.82,.13,.15,box,mauve],[-1.3,.82,-.02,.13,laurel,mauve],[-.95,.82,.26,.11,sage,rose],[-.7,.82,.24,.11,laurel],
    [-1.06,.43,.62,.14,laurel],[-1.29,.43,.4,.14,box,cream],[-.98,.42,.8,.1,sage,mauve],[-.62,.41,.84,.09,box,rose],[-1.42,.43,.12,.12,laurel],
    // Outside the walls.
    [.5,0,1.24,.13,box],[.69,0,1.2,.1,sage,rose],[1.16,0,1.03,.17,laurel],[1.0,0,1.19,.09,box,cream],[1.36,0,.83,.13,box,mauve],
    [1.52,0,.58,.15,russet],[1.66,0,.36,.13,box],[1.7,0,.04,.14,laurel],
    [-.6,0,1.25,.12,box,rose],[-.77,0,1.16,.1,sage],[-1.34,0,.8,.15,laurel],[-1.5,0,.58,.13,box,mauve],[-1.68,0,.16,.14,sage],[-1.68,0,-.12,.14,laurel]
  ]
  for(const [x,y,z,r,ramp,bloom] of planting)shrub(x,y,z,r,ramp,{bloom})

  // Ivy keeps to the damp corners.
  at(.1,0,-.52,.12-tau/8,()=>ivy(.1,1.7,.462,.12,.78,3))
  at(-.985,0,-.25,.05,()=>ivy(-.15,.82,.268,.17,.72,4))
  at(-.1,0,.55,Math.PI/2,()=>ivy(0,.37,.424,.17,.72,4))
  for(const [a,w,h,n] of [[.52,.2,.34,4],[1.12,.24,.4,5],[-.6,.14,.22,3],[-1.18,.2,.3,4],[-1.64,.2,.36,4]]){
    const [x,z]=curve(a)
    at(x,0,z,Math.atan2(Math.sin(a)*1.22,Math.cos(a)*1.56),()=>{
      ivy(0,.655,.075,w,-h,n)
      as(LEAF,()=>{for(let i=0;i<16;i++)leaf([rand(-.55,.55)*w,.662,rand(-.05,.07)],[0,1,.35],rand(.018,.028),tone(ivyTone,rand(.3,.95)))})
    })
  }
  for(let i=0;i<62;i++){
    const a=rand(-2.05,1.85)
    if(Math.abs(a+.08)<.34)continue
    const [x,z]=curve(a,rand(1.05,1.14))
    grass(x,0,z,.07,9,pick([box,sage,box]))
  }
  for(let i=0;i<26;i++){
    const side=i%2,a=side?rand(.4,1.4):rand(-1.6,-.6),[x,z]=curve(a,rand(.68,.92))
    grass(x,side?.38:.42,z,.07,8,box)
  }

  return bake({pos,nor,col,skin})
}

// Weathering and occlusion depend on where a surface sits in the finished
// castle, so both are painted in once every piece is in place.
function bake({pos,nor,col,skin}){
  const cell=.05,size=[82,80,82],origin=[-2.05,-.1,-2.05]
  const solid=new Uint8Array(size[0]*size[1]*size[2])
  const slot=(x,y,z)=>{
    const i=Math.floor((x-origin[0])/cell),j=Math.floor((y-origin[1])/cell),k=Math.floor((z-origin[2])/cell)
    return i<0||j<0||k<0||i>=size[0]||j>=size[1]||k>=size[2]?-1:i+size[0]*(j+size[1]*k)
  }
  for(let t=0;t<skin.length;t+=3){
    if(skin[t]===LEAF)continue
    const p=pos.slice(t*3,t*3+9)
    const long=Math.max(Math.hypot(p[3]-p[0],p[4]-p[1],p[5]-p[2]),Math.hypot(p[6]-p[0],p[7]-p[1],p[8]-p[2]),Math.hypot(p[6]-p[3],p[7]-p[4],p[8]-p[5]))
    const n=Math.max(1,Math.ceil(long/.04))
    for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++){
      const u=i/n,v=j/n,w=1-u-v
      const s=slot(p[0]*w+p[3]*u+p[6]*v,p[1]*w+p[4]*u+p[7]*v,p[2]*w+p[5]*u+p[8]*v)
      if(s>=0&&solid[s]!==1)solid[s]=skin[t]===SHRUB?2:1
    }
  }
  const rays=Array.from({length:30},(_,i)=>{
    const y=1-2*(i+.5)/30,r=Math.sqrt(1-y*y),a=i*2.39996
    return [Math.cos(a)*r,y,Math.sin(a)*r]
  })
  const reach=[.06,.12,.19,.28,.39,.52]
  function open(i){
    const x=pos[i],y=pos[i+1],z=pos[i+2],n=[nor[i],nor[i+1],nor[i+2]]
    const start=.05,plant=skin[i/3]===LEAF||skin[i/3]===SHRUB
    let total=0,shut=0
    for(const d of rays){
      const w=dot(d,n)
      if(w<.12)continue
      total+=w
      for(const s of reach){
        const q=y+n[1]*start+d[1]*s
        const s0=q<0?0:slot(x+n[0]*start+d[0]*s,q,z+n[2]*start+d[2]*s)
        if(q<0||s0>=0&&solid[s0]&&!(plant&&solid[s0]===2)){shut+=w*(1-s/.62)*(q<0?.55:1);break}
      }
    }
    return total?1-shut/total:1
  }
  const moss=new T.Color(0x646c3a).toArray(),lichen=new T.Color(0x7f9389).toArray()
  const position=new Float32Array(pos),normal=new Float32Array(nor),color=new Float32Array(col)
  for(let i=0;i<pos.length;i+=3){
    const kind=skin[i/3]
    if(kind===GLOW)continue
    const x=pos[i],y=pos[i+1],z=pos[i+2],up=nor[i+1]
    let r=col[i],g=col[i+1],b=col[i+2]
    if(kind===STONE||kind===ROCK){
      const broad=noise(x*1.9+4,y*1.7,z*1.9),fine=noise(x*5.7,y*5.1+9,z*5.7),warm=noise(x*2.9+31,y*2.6,z*2.9)
      let k=(1+(broad-.5)*.36+(fine-.5)*.2)*(kind===STONE&&up<.4?1.17:1)
      // Rain draws long, faint runs down from every ledge.
      if(up<.4)k*=1-.2*ease(.52,.86,noise((x+z)*10.5,y*1.15,(x-z)*10.5))
      r*=k*(1+(warm-.5)*.12);g*=k;b*=k*(1-(warm-.5)*.34)
      const damp=ease(.5,-.04,y+(fine-.5)*.34)*.62
      r*=mix(1,.7,damp);g*=mix(1,.73,damp);b*=mix(1,.6,damp)
      const growth=(kind===ROCK?ease(.45,.85,up)*ease(.3,.6,fine)*.85:ease(.5,.9,up)*ease(.56,.78,fine)*.5)+damp*ease(.55,.8,broad)*.4
      r=mix(r,moss[0]*k,growth);g=mix(g,moss[1]*k,growth);b=mix(b,moss[2]*k,growth)
    }else if(kind===PAVING){
      const k=1+.2*noise(x*5.3,y*4,z*5.3)
      r*=k;g*=k*.985;b*=k*.93
    }else if(kind===SLATE){
      const broad=noise(x*2.1,y*2.4+3,z*2.1),fine=noise(x*4.6+17,y*4.2,z*4.6)
      const k=1+(broad-.5)*.42
      r*=k;g*=k;b*=k
      const growth=ease(.6,.84,fine)*.55,pale=ease(.62,.9,noise(x*3.1+50,y*3.3,z*3.1))*.35
      r=mix(mix(r,lichen[0],pale),moss[0]*k,growth)
      g=mix(mix(g,lichen[1],pale),moss[1]*k,growth)
      b=mix(mix(b,lichen[2],pale),moss[2]*k,growth)
    }else if(kind===WOOD){
      const k=.88+.3*noise(x*7,y*3,z*7)
      r*=k;g*=k;b*=k
    }
    // Shade keeps a little violet from the sky rather than falling to black.
    const light=open(i)**(kind===LEAF||kind===SHRUB?.7:1.15)
    color[i]=r*mix(.54,1,light);color[i+1]=g*mix(.5,1,light);color[i+2]=b*mix(.56,1,light)
  }
  const result=new T.BufferGeometry()
  result.setAttribute('position',new T.BufferAttribute(position,3))
  result.setAttribute('normal',new T.BufferAttribute(normal,3))
  result.setAttribute('color',new T.BufferAttribute(color,3))
  return result
}
