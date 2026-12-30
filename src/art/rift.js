import * as T from 'three'
import {hash} from '../world.js'

// A fallen viaduct split apart by roots. The open sky between its piers
// frames a dark, receding cleft. All eight sites share a single mesh.
export function rift(){
  const pos=[],rgb=[]
  let seed=0
  const random=()=>hash(seed++,211)
  const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
  const tone=(paint,gain)=>new T.Color(paint).multiplyScalar(gain)
  function face(a,b,c,col,edge=col,tip=col){
    pos.push(...a,...b,...c);rgb.push(...col.toArray(),...edge.toArray(),...tip.toArray())
  }
  function quad(a,b,c,d,lo,hi=lo){
    face(a,b,d,lo,lo,hi);face(b,c,d,lo,hi,hi)
  }
  const stones=[0x6c5e61,0x524659,0x83736e,0x605361,0x8d7572,0x75676a]
  const rock=()=>stones[Math.floor(random()*stones.length)]
  // Broken voussoirs, each with a chipped outer edge and a stained base.
  function block(point,h,pigment){
    const foot=[],rim=[],top=[]
    const corners=[[-1,-.79],[-.74,-1],[.83,-1],[1,-.7],[1,.81],[.72,1],[-.86,1],[-1,.78]]
    for(const [x,z] of corners){
      const y=h*(.94+random()*.12)
      foot.push(point(x,0,z))
      rim.push(point(x,y*.85,z))
      top.push(point(x*(.75+random()*.14),y,z*.85))
    }
    for(let j=0;j<8;j++){
      const k=(j+1)%8
      const mid=tone(pigment,.68+random()*.28),high=tone(pigment,1+random()*.33)
      quad(foot[j],foot[k],rim[k],rim[j],tone(pigment,.46),mid)
      quad(rim[j],rim[k],top[k],top[j],mid,high)
      face(top[j],top[k],point(0,h,0),high,high,tone(pigment,1.3))
    }
  }
  for(const side of [-1,1]){
    for(let j=0;j<5;j++){
      const r=j===4?.242:j===0?.27:.205
      block((x,y,z)=>[side*(.84-.04*j)+x*r,-.09+y+j*.184,z*r-.26+.04*j],.179,rock())
    }
    const parts=side===-1?5:3
    for(let j=0;j<parts;j++){
      block((x,y,z)=>{
        const a=(j+(x+1)*.475)*.243
        const rad=.52+y
        return [side*(Math.cos(a)*rad-.013*j),.844+Math.sin(a)*rad,z*.194-.104+.039*j]
      },j===0?.448:.372+random()*.086,rock())
    }
  }
  for(let i=0;i<34;i++){
    const angle=i*2.4,rad=.81+random()*.42,x=Math.sin(angle)*rad,z=Math.cos(angle)*rad*.73
    const s=.055+random()**2*.23
    block((a,b,c)=>[x+(a+.24*c)*s,b-.071+.06*a,z+(c-.2*a)*s],s*(1.18-.57*z)+.045,rock())
  }
  // The mouth gets colder and darker with depth. Paint the reflected light
  // directly onto the ragged edges, leaving the center almost black.
  const profile=[]
  for(let i=0;i<31;i++){
    const a=i*Math.PI*2/31,dx=Math.cos(a),dy=Math.sin(a)
    profile.push([[.05,.75,-.04],[dx*.41,.75+dy*.53,.01],[dx*.54,.75+dy*.64,.08],
      [dx*(.59+random()*.055),.75+dy*.728,.084]])
  }
  const ramp=[0x120f20,0x251b38,0x653b6a,0xab6783]
  for(let i=0;i<profile.length;i++){
    const p=profile[i],q=profile[(i+1)%profile.length]
    for(let j=0;j<3;j++)quad(p[j],q[j],q[j+1],p[j+1],tone(ramp[j],.9),tone(ramp[j+1],.72+random()*.45))
  }
  function root(a,b,size,paint){
    const p=new T.Vector3(...a),q=new T.Vector3(...b)
    const dir=q.clone().sub(p).normalize()
    const u=dir.clone().cross(new T.Vector3(.12,.36,1)).normalize(),v=u.clone().cross(dir)
    const limb=(pt,r,k)=>pt.clone().addScaledVector(u,r*Math.cos(k*1.257)).addScaledVector(v,r*Math.sin(k*1.257)).toArray()
    for(let i=0;i<5;i++){
      const shade=tone(paint,.7+i*.13)
      quad(limb(p,size,i),limb(p,size,i+1),limb(q,size*.63,i+1),limb(q,size*.63,i),shade,tone(paint,1.08))
    }
  }
  for(let side of [-1,1])for(let i=0;i<6;i++){
    const a=[side*(.3+random()*.45),i<4?1.29+random()*.29:.47,.19+random()*.08]
    const b=[side*(.86+random()*.31),.23,.12+random()*.27]
    const c=[side*(.62+random()*.89),.025,.39+random()*.65]
    let prev=a
    for(let k=1;k<=9;k++){
      const u=k/9
      const p=lerp(lerp(a,b,u),lerp(b,c,u),u)
      p[0]+=Math.sin(i*3+k)*.094;p[2]+=Math.sin(i+k*1.9)*.058
      root(prev,p,.016+.062*Math.sin(Math.PI*u),i%2?0x423039:0x553b43)
      if(k===3||k===6)root(p,[p[0]+side*.16,p[1]+.16,p[2]+.04],.022,0x51313c)
      prev=p
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.computeVertexNormals()
  return new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true}))
}
