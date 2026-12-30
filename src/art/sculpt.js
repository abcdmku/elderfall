import * as T from 'three'

// All characters face +Z. The pose is baked into a single vertex-coloured mesh
// so a crowd of walkers at the same point in their stride can be instanced.
const tau = 2*Math.PI
const {sin,cos,max,abs} = Math
const palette = new Map()

export function sculpt() {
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
