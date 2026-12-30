import * as T from 'three'
import {walkingY} from '../land.js'
import {fireShader} from './fireball.js'

// The live camera is orthographic. Draw all strokes into the same depth-tested
// buffer, in authored order. With premultiplied color, zero coverage emits
// light and positive coverage paints smoke, ice, and leaves over the scene.
const stride=12,capacity=24576
const vertexShader=`
attribute vec4 ink;
attribute vec4 shape;
attribute float cover;
varying vec4 tint;
varying vec4 brush;
varying float mask;
void main(){
  tint=ink; brush=shape; mask=cover;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const fragmentShader=`
varying vec4 tint;
varying vec4 brush;
varying float mask;
uniform sampler2D grain;
uniform float clock;
${fireShader}
void main(){
  vec2 p=brush.xy;
  float alpha=tint.w;
  if(brush.z>4.5){
    gl_FragColor=fireBrush(p,brush.w,tint);
    return;
  }else if(brush.z>3.5){
    alpha*=1.-smoothstep(.35,1.,abs(p.y));
    alpha*=1.-smoothstep(.58,1.,p.x);
  }else if(brush.z>2.5){
    vec2 q=vec2(p.x,p.y*.91+.06);
    q.x+=.14*sin(q.y*4.+brush.w+clock*7.)*(q.y+.95);
    q.x*=1.25+q.y*.65;
    float r=dot(q,q);
    alpha*=max(0.,1.-r)*(.45+.63*exp(-5.*r));
  }else if(brush.z>1.5){
    vec2 uv=p*.22+brush.w+vec2(.02,-.08)*clock;
    float f=texture2D(grain,uv).x*.63+texture2D(grain,uv*2.7).x*.37;
    alpha*=(.22+f)*(1.-smoothstep(.04,.82,dot(p,p)+(.48-f)*.69));
  }else if(brush.z>.5){
    float r=dot(p,p);
    alpha*=max(0.,1.-r)*(.55*exp(-2.6*r)+.5*exp(-20.*r));
  }
  gl_FragColor=vec4(tint.rgb*alpha,mask*min(1.,alpha));
}`

function cloud(){
 const pixels=new Uint8Array(128*128)
 let seed=4831
 for(let i=0;i<pixels.length;i++){
   seed=Math.imul(seed,1664525)+1013904223|0
   pixels[i]=seed>>>24
 }
 const raw=pixels.slice()
 const blend=(a,b,u)=>a+(b-a)*u*u*(3-2*u)
 const sample=(x,y)=>(raw[(x&127)+128*(y&127)]-127.5)
 for(let j=0;j<128;j++)for(let i=0;i<128;i++){
   let f=128
   for(let k=8;k>=1;k/=2){
     const x=i-i%k,y=j-j%k
     const a=blend(sample(x,y),sample(x+k,y),(i-x)/k)
     const b=blend(sample(x,y+k),sample(x+k,y+k),(i-x)/k)
     f+=blend(a,b,(j-y)/k)*k/12
   }
   pixels[i+j*128]=Math.min(255,Math.max(0,f))
 }
 const texture=new T.DataTexture(pixels,128,128,T.RedFormat)
 texture.minFilter=texture.magFilter=T.LinearFilter
 texture.wrapS=texture.wrapT=T.RepeatWrapping
 texture.needsUpdate=true
 return texture
}

export class Brush{
 constructor(scene){
   this.buf=new T.InterleavedBuffer(new Float32Array(capacity*stride),stride).setUsage(T.DynamicDrawUsage)
   this.idx=new T.BufferAttribute(new Uint16Array(capacity*1.5),1).setUsage(T.DynamicDrawUsage)
   const geo=new T.BufferGeometry()
   for(const [name,n,start] of [['position',3,0],['ink',4,3],['shape',4,7],['cover',1,11]]){
     geo.setAttribute(name,new T.InterleavedBufferAttribute(this.buf,n,start))
   }
   geo.setIndex(this.idx)
   const material=new T.ShaderMaterial({vertexShader,fragmentShader,
     uniforms:{grain:{value:cloud()},clock:{value:0}},
     transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,
     blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor})
   material.forceSinglePass=true
   this.mesh=new T.Mesh(geo,material)
   this.mesh.frustumCulled=false
   this.mesh.layers.set(1)
   this.mesh.renderOrder=5
   this.mesh.visible=false
   scene.add(this.mesh)
 }
 begin(view,time){
   this.seed=view.sim.g.seed
   this.up=view.rise
   this.back=-view.pitch
   this.n=this.i=0
   this.mesh.material.uniforms.clock.value=time
 }
 end(){
   this.mesh.visible=this.i>0
   if(!this.i)return
   this.mesh.geometry.setDrawRange(0,this.i)
   this.buf.clearUpdateRanges();this.buf.addUpdateRange(0,this.n*stride);this.buf.needsUpdate=true
   this.idx.clearUpdateRanges();this.idx.addUpdateRange(0,this.i);this.idx.needsUpdate=true
 }
 ground(x,z){return walkingY(x,z,this.seed)}
 vertex(x,h,z,c,a,u,v,kind,p,mask){
   let b=this.buf.array,j=this.n++*stride
   b[j++]=x;b[j++]=h;b[j++]=z
   b[j++]=(c>>16&255)/255;b[j++]=(c>>8&255)/255;b[j++]=(c&255)/255;b[j++]=a
   b[j++]=u;b[j++]=v;b[j++]=kind;b[j++]=p;b[j]=mask
 }
 quad(){
   const i=this.idx.array,j=this.n-4
   i[this.i++]=j;i[this.i++]=j+1;i[this.i++]=j+2
   i[this.i++]=j+1;i[this.i++]=j+3;i[this.i++]=j+2
 }
 tri(a,b,c,color,opacity,additive=false,second=color,third=color){
   if(opacity<.004||this.n+3>capacity)return
   const m=additive?0:1,i=this.idx.array
   i[this.i++]=this.n;i[this.i++]=this.n+1;i[this.i++]=this.n+2
   this.vertex(a[0],a[1],a[2],color,opacity,0,0,0,0,m)
   this.vertex(b[0],b[1],b[2],second,opacity,0,0,0,0,m)
   this.vertex(c[0],c[1],c[2],third,opacity,0,0,0,0,m)
 }
 line(x,h,z,X,H,Z,w,c,a,add=true){
   if(a<.004||w<=0||this.n+4>capacity)return
   const dx=X-x,dy=(H-h)*this.up+(Z-z)*this.back
   const k=.5*w/(Math.sqrt(dx*dx+dy*dy)||1)
   const rx=-dy*k,ry=dx*k*this.up,rz=dx*k*this.back,q=.19,m=add?0:1
   this.vertex(x-rx,h-ry,z-rz,c,a,0,-1,4,0,m)
   this.vertex(x+rx,h+ry,z+rz,c,a,0,1,4,0,m)
   this.vertex(X-rx*q,H-ry*q,Z-rz*q,c,a,1,-1,4,0,m)
   this.vertex(X+rx*q,H+ry*q,Z+rz*q,c,a,1,1,4,0,m)
   this.quad()
 }
 glow(x,h,z,d,c,a){this.sprite(x,h,z,d,d,0,c,a,1)}
 puff(x,h,z,d,c,a){this.sprite(x,h,z,d,d,0,c,a,2)}
 flare(x,h,z,w,t,angle,c,a){this.sprite(x,h,z,w,t,angle,c,a,3)}
 sprite(x,h,z,w,t,angle,c,a,kind,phase=x*.21+z*.15){
   if(a<.004||w<=0||t<=0||this.n+4>capacity)return
   const co=.5*Math.cos(angle),si=.5*Math.sin(angle),m=kind===2?1:0
   // Compress low-lying brushstrokes toward the ground plane. The lower
   // edge can spread out on the grass without clipping through the slope.
   const lift=Math.min(1,Math.max(0,(h-this.ground(x,z))/
     (this.up*(Math.abs(t*co)+Math.abs(w*si))+.001)))
   const up=this.up*lift,back=(1-this.up*up)/this.back
   for(let i=0;i<4;i++){
     const u=(i&1)*2-1,v=(i&2)-1,k=w*si*u+t*co*v
     this.vertex(x+w*co*u-t*si*v,h+up*k,z+back*k,c,a,u,v,kind,phase,m)
   }
   this.quad()
 }
}
