import * as T from 'three'
import {company} from './company.js'

// Sample each motion only once. A single draw can then contain an entire
// pack with independent stride lengths, playback offsets and facing.
const clips=new Map(),pending=new Map()
const columns=256
export const frames=8
export function clip(id,action='walk'){
 const key=id+':'+action
 if(clips.has(key))return clips.get(key)
 const job=pending.get(key)||bake(id,action,key)
 let step=job.next()
 while(!step.done)step=job.next()
 return step.value
}

// Bake one pose per idle callback after first paint. If a unit appears
// earlier, clip() finishes the same job immediately.
export function warmMotion(){
 if(!globalThis.requestIdleCallback)return
 const queue=['villager','sack','builder','u0','ore','u11','golem','sky'].map(id=>[id,'walk'])
 for(const id of ['u2','u4','u5','u6','u1','u3','u7','u8','u9','u10']){
   for(const action of ['walk','attack','idle'])queue.push([id,action])
 }
 const run=()=>{
   const [id,action]=queue[0],key=id+':'+action
   if(!clips.has(key)){
     if(!pending.has(key))pending.set(key,bake(id,action,key))
     pending.get(key).next()
   }
   if(clips.has(key))queue.shift()
   if(queue.length)requestIdleCallback(run)
 }
 requestIdleCallback(run)
}

function* bake(id,action,key){
 const group=company(id,0,action)
 const mesh=group.children[0],geometry=mesh.geometry
 const count=geometry.attributes.position.count
 const rows=Math.ceil(count/columns)
 // Half floats preserve subpixel motion even at the closest camera distance.
 const data=new Uint16Array(columns*rows*4*frames)
 const base=geometry.attributes.color.array
 for(let f=0;f<frames;f++){
   if(f)yield
   const pose=f?company(id,f*2*Math.PI/frames,action).children[0]:mesh
   const attr=pose.geometry.attributes.position
   const color=pose.geometry.attributes.color.array
   if(attr.count!==count)throw Error('Pose topology changed for '+key+' at frame '+f)
   const start=f*columns*rows*4
   for(let i=0;i<count;i++){
     const j=start+i*4
     data[j]=T.DataUtils.toHalfFloat(attr.getX(i))
     data[j+1]=T.DataUtils.toHalfFloat(attr.getY(i))
     data[j+2]=T.DataUtils.toHalfFloat(attr.getZ(i))
     // Keep pose-specific painted light in the spare channel.
     const c=i*3
     const lum=(color[c]+color[c+1]+color[c+2]+.001)/(base[c]+base[c+1]+base[c+2]+.001)
     data[j+3]=T.DataUtils.toHalfFloat(lum)
   }
   if(f){pose.geometry.dispose();pose.material.dispose()}
 }
 const atlas=new T.DataTexture(data,columns,rows*frames,T.RGBAFormat,T.HalfFloatType)
 atlas.needsUpdate=true
 mesh.material.onBeforeCompile=shader=>{
   shader.uniforms.unitFrames={value:atlas}
   shader.vertexShader=`
     uniform highp sampler2D unitFrames;
     attribute float frame;
     vec4 poseAt(int f){
       int row=textureSize(unitFrames,0).y/${frames};
       return texelFetch(unitFrames,ivec2(gl_VertexID%${columns},gl_VertexID/${columns}+row*f),0);
     }
   `+shader.vertexShader.replace('#include <begin_vertex>',`
     int frameA=int(floor(frame))%${frames};
     vec4 pose=mix(poseAt(frameA),poseAt((frameA+1)%${frames}),fract(frame));
     vec3 transformed=pose.xyz;
     vColor.rgb*=pose.w;
   `)
 }
 mesh.material.customProgramCacheKey=()=>'elderfall-motion-1'
 mesh.userData.atlas=atlas
 group.updateMatrixWorld(true)
 clips.set(key,group)
 pending.delete(key)
 return group
}

export function frameBuffer(geometry,capacity){
 const previous=geometry.getAttribute('frame')
 if(previous&&previous.count>=capacity)return
 const frame=new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage)
 if(previous)frame.array.set(previous.array)
 geometry.setAttribute('frame',frame)
}
