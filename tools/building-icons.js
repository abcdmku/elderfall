// node tools/building-icons.js
// Render the actual level-one models once, outside the game loop.
import {chromium} from 'playwright'
import {fileURLToPath} from 'node:url'
import {resolve,sep} from 'node:path'
import {writeFileSync} from 'node:fs'
import {B} from '../src/catalog.js'

const root=fileURLToPath(new URL('../',import.meta.url))
const browser=await chromium.launch({channel:'chromium'})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url())
    if(u.origin!=='http://local')return route.abort()
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:
      '<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script>'})
    const file=resolve(root,decodeURIComponent(u.pathname.slice(1)))
    if(!file.startsWith(resolve(root)+sep))return route.abort()
    return route.fulfill({path:file})
  })
  await page.goto('http://local/')
  const {data,width,height}=await page.evaluate(async ids=>{
    const T=await import('three')
    const {buildingModel}=await import('/src/valley.js')
    const size=128,columns=9
    const atlas=document.createElement('canvas')
    atlas.width=columns*size
    atlas.height=Math.ceil(ids.length/columns)*size
    const ctx=atlas.getContext('2d',{willReadFrequently:true})
    ctx.imageSmoothingQuality='high'
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(size*4,size*4)
    renderer.setClearColor(0,0)
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFSoftShadowMap
    const scene=new T.Scene()
    const sun=new T.DirectionalLight(0xffe8ba,2.95)
    sun.position.set(-3.9,6,3.2)
    sun.castShadow=true
    sun.shadow.mapSize.set(1024,1024)
    sun.shadow.normalBias=.004
    sun.shadow.bias=-.0003
    sun.shadow.intensity=.48
    const rim=new T.DirectionalLight(0xc5d7ff,1.94)
    rim.position.set(1.4,3,-2.6)
    scene.add(sun,rim,new T.HemisphereLight(0xe6f2ff,0xc1a284,1.63))

    // Roads in the game are paint on the terrain. Make a small section of
    // the same ochre track, with irregular stones, turf and a timber marker.
    function road(){
      const group=new T.Group()
      const block=new T.BoxGeometry()
      const stone=new T.DodecahedronGeometry()
      function add(geo,color,x,y,z,w,h,d,a=0){
        const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({color,flatShading:true}))
        mesh.scale.set(w,h,d)
        mesh.position.set(x,y,z)
        mesh.rotation.y=a
        group.add(mesh)
        return mesh
      }
      for(let i=0;i<9;i++){
        const z=(i-4)*.164,x=-.32*z+.075*Math.cos(4*z)
        const a=-.28-.24*Math.sin(4*z)
        add(block,0x987042,x,0,z,.73,.11,.212,a)
        for(let j=-1;j<=1;j++){
          const offset=j*.211+.027*Math.cos(7*i)
          add(block,[0xd1a669,0xc49559,0xe1bb81,0xc79f69][(i+4+j)&3],
            x+offset*Math.cos(a),.054,z-offset*Math.sin(a),.201,.045,.157,a)
        }
        for(const k of [-1,1]){
          const u=x+k*.376*Math.cos(a),v=z-k*.376*Math.sin(a)
          add(stone,i%3?0x929141:0x727936,u,.015,v,.087,.077,.125,a)
          if(i%2===0)add(stone,[0x8e7a62,0xc0a37c][(i>>1)%2],u,.067,v-.06,.061,.054,.083,a)
        }
      }
      add(block,0x70462a,-.29,.355,-.4,.074,.69,.081)
      add(block,0xaf7942,-.205,.61,-.335,.485,.129,.057)
      add(block,0xdbaf72,-.205,.675,-.335,.485,.016,.057)
      add(block,0x8b532e,-.325,.447,-.335,.345,.095,.044,-.16)
      for(const y of [.61,.447])add(stone,0x413129,-.29,y,-.299,.021,.021,.02)
      return group
    }

    const low=new Set(['spikes','fire','ice','poison','gravity','void','road','belt'])
    // Turn the working side toward the viewer. The roof alone won't tell
    // the different workshops apart at the smaller toolbar sizes.
    const turns={
      watch:1.08,wire:.44,ley:.14,stabilize:1.03,shard:.48,forge:.42,
      press:1.04,plate:1.13,potions:.87,enchant:1.26,artifact:.94,
      dust:1.13,spell:.37,cells:.39,rsteel:1.02
    }
    function draw(id,i){
      const model=id==='road'?road():buildingModel(id,1).clone()
      model.rotation.y+=turns[id]||0
      scene.add(model)
      const bounds=new T.Box3().setFromObject(model)
      model.position.sub(bounds.getCenter(new T.Vector3()))
      model.updateMatrixWorld(true)
      const camera=new T.OrthographicCamera(-1,1,1,-1,.1,100)
      camera.position.set(2.3,low.has(id)?6.1:3.8,8)
      camera.lookAt(0,0,0)
      camera.updateMatrixWorld()
      const projected=new T.Box3(),point=new T.Vector3()
      model.traverse(m=>{
        if(!m.isMesh)return
        m.castShadow=m.receiveShadow=true
        const p=m.geometry.attributes.position
        for(let j=0;j<p.count;j++){
          point.fromBufferAttribute(p,j).applyMatrix4(m.matrixWorld).project(camera)
          projected.expandByPoint(point)
        }
      })
      const origin=projected.getCenter(new T.Vector3()),extent=projected.getSize(new T.Vector3())
      const r=Math.max(extent.x,extent.y)*.534
      camera.left=origin.x-r;camera.right=origin.x+r
      camera.bottom=origin.y-r;camera.top=origin.y+r
      camera.updateProjectionMatrix()
      const span=bounds.getSize(new T.Vector3()).length()*.55
      Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,far:12})
      sun.shadow.camera.updateProjectionMatrix()
      renderer.render(scene,camera)
      const x=i%columns*size,y=Math.floor(i/columns)*size
      ctx.drawImage(renderer.domElement,x,y,size,size)
      scene.remove(model)
      const rgba=ctx.getImageData(x,y,size,size).data
      let coverage=0
      for(let row=0;row<size;row++)for(let col=0;col<size;col++){
        if(rgba[(row*size+col)*4+3]<12)continue
        if(Math.min(row,col,size-1-row,size-1-col)<2)throw Error(id+' exceeded its cell')
        coverage++
      }
      if(coverage<500)throw Error(id+' has no readable miniature')
    }
    ids.forEach(draw)
    if(renderer.getContext().getError())throw Error('WebGL error while rendering structures')
    renderer.dispose()
    return {data:atlas.toDataURL('image/webp',.97),width:atlas.width,height:atlas.height}
  },Object.keys(B))
  if(errors.length)throw Error(errors.join('\n'))
  if(!data.startsWith('data:image/webp;base64,'))throw Error('WebP encoding unavailable')
  const bytes=Buffer.from(data.split(',')[1],'base64')
  writeFileSync(resolve(root,'assets/structures.webp'),bytes)
  console.log(Object.keys(B).length,'buildings,',width+'×'+height,bytes.length,'bytes')
}finally{await browser.close()}
