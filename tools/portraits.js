// node tools/portraits.js
// Bake portraits at four samples per axis. The game only needs the atlas.
import {chromium} from 'playwright'
import {fileURLToPath} from 'node:url'
import {resolve,sep} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'

const root=fileURLToPath(new URL('../',import.meta.url))
const ids=[...Array.from({length:11},(_,i)=>'u'+i),'villager','sack','ore','builder','golem']
const browser=await chromium.launch({channel:'chromium'})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
  await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(u.origin!=='http://local')return route.abort()
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:
      '<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script>'})
    const file=resolve(root,decodeURIComponent(u.pathname.slice(1)))
    if(!file.startsWith(resolve(root)+sep))return route.abort()
    return route.fulfill({path:file})
  })
  await page.goto('http://local/')
  const {data,preview}=await page.evaluate(async ids=>{
    const T=await import('three')
    const {company}=await import('/src/art/company.js')
    const size=160,cols=4
    const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
    const sheet=canvas(cols*size,Math.ceil(ids.length/cols)*size)
    const ctx=sheet.getContext('2d',{willReadFrequently:true})
    ctx.imageSmoothingQuality='high'
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(size*4,size*4)
    renderer.setClearColor(0,0)
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFSoftShadowMap
    const scene=new T.Scene()
    const sun=new T.DirectionalLight(0xffe9c4,2.88)
    sun.position.set(-3.8,5.4,4.3)
    sun.castShadow=true
    sun.shadow.mapSize.set(1024,1024)
    sun.shadow.normalBias=.001
    sun.shadow.bias=-.0001
    sun.shadow.intensity=.42
    const rim=new T.DirectionalLight(0xc5d7ff,2.1)
    rim.position.set(2.3,2.5,-2.6)
    scene.add(sun,rim,new T.HemisphereLight(0xe6f2ff,0xc1a284,1.7))

    // Turn each figure toward the viewer without hiding the face behind a
    // shield or staff. Use a higher viewpoint for the four-legged creatures.
    const yaw={u0:-.66,u1:-.51,u2:-.54,u3:.42,u4:-.72,u5:-.21,u6:-.27,u7:-.55,
      u8:.83,u9:-.66,u10:-.38,villager:-.46,sack:-.51,ore:-.54,builder:-.45,golem:-.49}
    const elevation={u0:.09,u1:.04,u2:.025,u3:.04,u4:.28,u8:.2,u9:.34,u10:.05,ore:.075,
      villager:.02,sack:.03,builder:.06}
    const phases={u0:.32,u4:1.1,u5:.92,u8:.37,u9:.68,villager:2.74,sack:.25,ore:2.9,builder:2.4}
    function draw(id,i){
      const hero=i>=1&&i<=3
      const model=company(id,phases[id]??0,hero||id==='u8'?'idle':'walk')
      scene.add(model)
      const bounds=new T.Box3().setFromObject(model)
      const extent=bounds.getSize(new T.Vector3())
      const center=bounds.getCenter(new T.Vector3())
      model.position.sub(center)
      model.updateMatrixWorld(true)
      const camera=new T.OrthographicCamera(-1,1,1,-1,.1,100)
      camera.position.set(Math.sin(yaw[id]),elevation[id]??.22,Math.cos(yaw[id])).multiplyScalar(8)
      camera.lookAt(0,0,0)
      camera.updateMatrixWorld()
      const projected=new T.Box3(),head=new T.Box3(),v=new T.Vector3()
      model.traverse(m=>{
        if(!m.isMesh)return
        m.castShadow=m.receiveShadow=true
        const p=m.geometry.attributes.position
        for(let j=0;j<p.count;j++){
          v.fromBufferAttribute(p,j).applyMatrix4(m.matrixWorld)
          const nearHead=hero&&v.y>extent.y*.08&&Math.abs(v.x+center.x)<extent.y*.18
          v.project(camera)
          projected.expandByPoint(v)
          if(nearHead)head.expandByPoint(v)
        }
      })
      const origin=projected.getCenter(new T.Vector3()),span=projected.getSize(new T.Vector3())
      const r=hero?extent.y*(id==='u2'?.258:.268):Math.max(span.x,span.y)*.535
      if(hero){
        // Center the head, not the full equipment span. Leave room above
        // the hood while allowing the arms and waist to run off the crop.
        origin.x=new T.Vector3(-center.x,.27*extent.y,-center.z).project(camera).x
        origin.y=head.max.y-r*.90
      }
      camera.left=origin.x-r;camera.right=origin.x+r
      camera.bottom=origin.y-r;camera.top=origin.y+r
      camera.updateProjectionMatrix()
      const s=extent.length()*.55
      Object.assign(sun.shadow.camera,{left:-s,right:s,top:s,bottom:-s,far:12})
      sun.shadow.camera.updateProjectionMatrix()
      renderer.render(scene,camera)
      const x=i%cols*size,y=Math.floor(i/cols)*size
      const pad=hero?3:0
      ctx.drawImage(renderer.domElement,x+pad,y+pad,size-2*pad,size-2*pad)
      scene.remove(model)
    }
    ids.forEach(draw)
    if(renderer.getContext().getError())throw Error('WebGL error while rendering portraits')
    renderer.dispose()
    const data=sheet.toDataURL('image/webp',.98)
    const image=new Image()
    image.src=data
    await image.decode()
    ctx.clearRect(0,0,sheet.width,sheet.height)
    ctx.drawImage(image,0,0)
    const preview=canvas(4*252,4*198),c=preview.getContext('2d')
    c.imageSmoothingQuality='high'
    c.fillStyle='#18231e'
    c.fillRect(0,0,preview.width,preview.height)
    ids.forEach((id,i)=>{
      const x=i%cols*size,y=Math.floor(i/cols)*size
      const rgba=ctx.getImageData(x,y,size,size).data
      let area=0
      for(let row=0;row<size;row++)for(let col=0;col<size;col++){
        if(rgba[(row*size+col)*4+3]<12)continue
        if(Math.min(row,col,size-1-row,size-1-col)<2)throw Error(id+' exceeded its cell')
        area++
      }
      if(area<640)throw Error(id+' has no readable portrait')
      const left=i%cols*252,top=Math.floor(i/cols)*198
      c.drawImage(image,x,y,size,size,left+8,top+6,160,160)
      c.drawImage(image,x,y,size,size,left+175,top+54,64,64)
      c.fillStyle='#ebe4ce';c.font='15px Georgia';c.textAlign='center'
      c.fillText(id,left+88,top+184)
    })
    return {data,preview:preview.toDataURL()}
  },ids)
  if(errors.length)throw Error(errors.join('\n'))
  if(!data.startsWith('data:image/webp;base64,'))throw Error('WebP encoding unavailable')
  const bytes=Buffer.from(data.split(',')[1],'base64')
  writeFileSync(resolve(root,'assets/company.webp'),bytes)
  mkdirSync(resolve(root,'tmp'),{recursive:true})
  writeFileSync(resolve(root,'tmp/structure-portraits.png'),Buffer.from(preview.split(',')[1],'base64'))
  console.log(ids.length,'portraits,',bytes.length,'bytes')
}finally{await browser.close()}
