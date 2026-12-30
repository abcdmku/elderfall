import * as T from 'three'
import {hash} from './world.js'

// A tile of layered dry brush marks. Map the paint in projected world space,
// so a brush stroke stays on its surface as the camera translates and zooms.
function paint(){
  const c=document.createElement('canvas')
  c.width=c.height=512
  let p=c.getContext('2d')
  p.fillStyle='#808080';p.fillRect(0,0,512,512)
  for(let i=0;i<40000;i++){
    let r=i<1000?22:i<11000?6:2.5
    let x=hash(i,23)*512,y=hash(i,54)*512
    let v=Math.floor(40+hash(i,15)*176)
    p.fillStyle='rgba('+v+','+v+','+v+',.46)'
    const l=(.3+hash(i,74))*r
    p.beginPath();p.ellipse(x,y,l,l*.32,-.59+hash(i,855)*.8,0,6.29);p.fill()
  }
  const t=new T.CanvasTexture(c)
  t.wrapS=t.wrapT=T.RepeatWrapping
  return t
}
const vertexShader=`
varying vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`
const fragmentShader=`
varying vec2 st;
uniform sampler2D base;
uniform sampler2D depth;
uniform sampler2D paint;
uniform vec2 extent;
uniform vec2 center;
uniform vec2 stepUV;
float Z(vec2 p){return texture2D(depth,p).x*179.9;}
void main(){
  float z=Z(st);
  vec2 world=st*extent+center;
  float brush=texture2D(paint,world*.212).r-.50;
  float fine=texture2D(paint,world*.61).r-.50;
  vec3 col=texture2D(base,st+stepUV*vec2(brush*.94,fine*.81)).rgb;
  // Approximate the horizon of the surrounding geometry on each side.
  // Opposite samples cancel planar slopes, retaining contact in concavities.
  float occlusion=0.;
  vec2 dir=vec2(.84,.54);
  for(int i=0;i<8;i++){
    float r=.042+float(i)*.057;
    vec2 d=dir*r/extent;
    float a=z-Z(st+d);
    float b=z-Z(st-d);
    float v1=clamp(a/r,-1.,1.)*(1.-smoothstep(.36,1.4,abs(a)));
    float v2=clamp(b/r,-1.,1.)*(1.-smoothstep(.36,1.4,abs(b)));
    occlusion+=clamp(v1+v2-.11,0.,1.);
    dir=mat2(.39,.92,-.92,.39)*dir;
  }
  col*=1.-min(occlusion*.092,.52);
  col*=max(.58,1.+brush*.35+fine*.19);
  // Deep cool half-tones, warm highlights and airborne light on distant land.
  float y=dot(col,vec3(.25,.62,.13));
  col=mix(vec3(y),col,1.08);
  col=col*vec3(1.044,1.01,.945)+vec3(-.014,.002,.016)*(1.-smoothstep(.0,.34,y));
  col=mix(col,vec3(.68,.73,.78),.072*smoothstep(.74,1.,st.y));
  col+=vec3(.026,.017,.008)*pow(max(0.,st.y-st.x*.52),3.);
  col*=1.04-.26*dot(st-.5,st-.5);
  gl_FragColor=vec4(max(col,vec3(.0)),1.);
  #include <colorspace_fragment>
}`

// Landscape shading is cached while the camera is stationary. Reuse its
// depth on the live pass so people disappear naturally behind roofs and trees.
export class Surface {
 constructor(renderer){
  this.renderer=renderer
  this.camera=new T.Camera()
  const quad=new T.PlaneGeometry(2,2)
  this.src=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:renderer.capabilities.maxSamples>=2?2:0})
  this.src.texture.colorSpace=T.SRGBColorSpace
  this.result=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  this.result.texture.colorSpace=T.SRGBColorSpace
  this.uniforms={base:{value:this.src.texture},depth:{value:this.src.depthTexture},paint:{value:paint()},extent:{value:new T.Vector2()},center:{value:new T.Vector2()},stepUV:{value:new T.Vector2()}}
  this.material=new T.ShaderMaterial({uniforms:this.uniforms,vertexShader,fragmentShader})
  this.pass=new T.Mesh(quad,this.material)
  this.offset=new T.Vector3()
  this.ratio=new T.Vector2()
  this.copy=new T.Mesh(quad,new T.ShaderMaterial({uniforms:{color:{value:this.result.texture},depth:this.uniforms.depth,offset:{value:this.offset},ratio:{value:this.ratio}},
    vertexShader,fragmentShader:`varying vec2 st;
      uniform sampler2D depth;
      uniform sampler2D color;
      uniform vec3 offset;
      uniform vec2 ratio;
      void main(){
        vec2 uv=(st-.5)*ratio+.5+offset.xy;
        gl_FragColor=texture2D(color,uv);
        gl_FragDepth=clamp(texture2D(depth,uv).x+offset.z,0.,1.);
        #include <colorspace_fragment>
      }`}))
  this.pass.frustumCulled=this.copy.frustumCulled=false
 }
 bake(scene,cam,x,z,overscan){
   const r=this.renderer
   // Allocate a margin around the viewport once. On a pan the camera can
   // sample another region of the same orthographic color and depth buffers.
   const {width,height}=r.domElement
   const scale=Math.min(overscan,Math.sqrt(4800000/(width*height)))
   const w=Math.ceil(width*scale),h=Math.ceil(height*scale)
   this.src.setSize(w,h);this.result.setSize(w,h)
   this.uniforms.extent.value.set(cam.right*2,cam.top*2)
   this.uniforms.center.value.set(x-cam.right,-z*.63-cam.top)
   this.uniforms.stepUV.value.set(1/w,1/h)
   r.setRenderTarget(this.src);r.render(scene,cam)
   r.setRenderTarget(this.result);r.render(this.pass,this.camera)
   r.setRenderTarget(null)
 }
 scroll(cam,dx,dz,pitch,rise){
   const extent=this.uniforms.extent.value
   this.offset.set(dx/extent.x,-dz*pitch/extent.y,dz*rise/(cam.far-cam.near))
   this.ratio.set(2*cam.right/extent.x,2*cam.top/extent.y)
 }
 show(scene,cam){
   const r=this.renderer
   r.render(this.copy,this.camera)
   r.autoClear=false;r.render(scene,cam);r.autoClear=true
 }
}
