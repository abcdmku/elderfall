// node tools/loading-art.js
// Bake the founding valley from the road, using the same assets as gameplay.
// Only the finished WebP is loaded by the client.
import {chromium} from 'playwright'
import {fileURLToPath} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve,sep} from 'node:path'

const root=fileURLToPath(new URL('../',import.meta.url))
const browser=await chromium.launch({channel:'chromium'})
try{
  const page=await browser.newPage()
  page.on('pageerror',e=>console.error(e.stack))
  page.on('console',e=>{if(e.type()==='error')console.error(e.text())})
  await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(u.origin!=='http://valley')return route.abort()
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:
      '<!DOCTYPE html><script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script>'})
    const path=resolve(root,decodeURIComponent(u.pathname.slice(1)))
    return path.startsWith(resolve(root)+sep)?route.fulfill({path}):route.abort()
  })
  await page.goto('http://valley/')
  const result=await page.evaluate(arrival)
  const save=(path,url)=>writeFileSync(resolve(root,path),Buffer.from(url.split(',')[1],'base64'))
  mkdirSync(resolve(root,'tmp'),{recursive:true})
  save('assets/arrival.webp',result.image)
  save('tmp/loading-desktop.png',result.desktop)
  save('tmp/loading-mobile.png',result.mobile)
  console.log('Loading plate',Buffer.from(result.image.split(',')[1],'base64').length,'bytes at quality',result.quality)
}finally{await browser.close()}

async function arrival(){
  const [T,{Game},{Valley,buildingModel},{company},{elevation,walkingY},{hash,index,river}]=await Promise.all([
    import('three'),import('/src/game.js'),import('/src/valley.js'),import('/src/art/company.js'),
    import('/src/land.js'),import('/src/world.js')])
  const width=1728,height=1080,seed=566
  const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
  const v=new Valley(canvas(1,1)),sim=new Game(null,seed)
  const {scene,render,sun,fixed}=v
  v.init(sim);render.setSize(width*2,height*2,false)
  const camera=new T.PerspectiveCamera(33,width/height,.32,103)
  camera.position.set(-2.8,3.6,15.25)
  camera.lookAt(0,1.83,0);camera.layers.enable(1);camera.updateMatrixWorld()
  const rand=(i,j)=>hash(i,j,seed)
  const ground=(x,z)=>elevation(x,z,seed)
  const put=(id,x,z,scale=1,angle=0,kind=0,tint=0xffffff,lift=0)=>
    fixed.put(id,x,ground(x,z)+lift,z,angle,scale,tint,kind)
  for(const [x,z] of [[0,3],[0,4],[-1,5],[-1,6],[-1,7],[0,8],[0,9],[0,10]])
    sim.g.roads[index(x,z)]=1
  sim.g.rifts=[]
  sim.region=()=>0
  v.land.visit(0,0,11,11)
  v.water.userData.update(3.9)
  put('nexus',0,0)
  put('house',-3.25,-1,1.18,.2)
  put('store',3,-2,1.06,-.3)
  put('farm',3.72,2.8,.96,-.34)
  const rotor=v.extras
  const blades=buildingModel('farm').getObjectByName('sails').clone()
  blades.rotation.z=.6;rotor.add(blades);rotor.position.set(3.72,ground(3.72,2.8),2.8)
  rotor.rotation.y=-.34;rotor.scale.setScalar(.96)
  put('well',-2.7,3.2,.87)
  put('bridge',river(2,seed),2,1,0,0,0xffffff,-ground(river(2,seed),2))
  const walkers=[
    ['u2',-1.08,1.94,.70,.82,.1],['sack',.89,2.05,.67,-1.09,3.12],['villager',-3.58,1.31,.75,1.43,.74],
    ['u0',1.99,1.65,.72,-.96,3.7],['u3',-.38,4.28,.66,2.91,.74]
  ]
  for(const [id,x,z,k,rot,t] of walkers){
    const worker=company(id,t,id==='u2'?'idle':'walk')
    worker.position.set(x,walkingY(x,z,seed),z)
    worker.scale.setScalar(k);worker.rotation.y=rot;scene.add(worker)
  }
  // Soft sweeping treelines behind the town, fading into the pass.
  for(let j=0;j<6;j++){
    const z=-5.4-j*3.4
    for(let i=-26;i<26;i++){
      const x=i*.89+rand(i,j),d=x+z*.14
      const y=Math.max(0,Math.abs(d)*.029-.31)+Math.sin(x*.44+j*.7)*.24
      const k=(.7+Math.max(0,Math.abs(d)*.05)+.075*j)*(.56+.66*rand(i+12,j+7))
      fixed.put(rand(i,j+4)>.94?'gold':'fir',x,y-.5,z+rand(i,j+1)*1.95,rand(i,j)*6,k,0xffffff,(i+30)%4+4)
    }
  }
  for(const side of [-1,1])for(let i=0;i<42;i++){
    const z=-4+rand(i,4)*10,x=side*(5.4+rand(i,3)*5.25)
    if(Math.abs(x-river(z,seed))<1.12||Math.abs(z-2)<1.2)continue
    put(rand(45+i,6)<.15?'gold':'fir',x,z,1+rand(i,12),i,(i+1)%4)
  }
  for(const [id,x,z,k] of [
    ['fir',-5.25,.24,1.35],['gold',-4.51,3.76,.58],['fir',-6,5.44,1.12],
    ['oak',-3.8,7,.65],['fir',-4.95,8.4,1.45],['fir',4,5,1.04],['gold',2.91,6.28,.97],
    ['fir',2.38,8.1,1.27],['fir',5.62,.37,1.25],['oak',-3.8,-1.65,1.23],
    ['rock',-1.89,4.6,.75],['berries',1.36,3.17,1],['rock',1.7,4.22,1.06]
  ])put(id,x,z,k,z,Math.floor(z*3)&3)
  for(let i=0;i<1800;i++){
    const x=rand(i,9)*13-6.4,z=rand(i+3,17)*11-2
    if(sim.g.roads[index(Math.round(x),Math.round(z))]||Math.abs(x-river(z,seed))<1.01)continue
    if(i<65)put(i%12?'brush':'berries',x,z,.52+rand(i,1)*.4,i,i%4)
    put('grass',x,z,.27+rand(i,2)**2*.78,i)
  }
  fixed.apply()
  sun.position.set(-26,14.5,8);sun.color.setHex(0xffd995);sun.intensity=3.72
  const sky=scene.children.find(o=>o.isHemisphereLight)
  sky.intensity=1.42;sky.color.setHex(0xc1dafa);sky.groundColor.setHex(0x9b7692)
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(4096,4096);sun.shadow.normalBias=.005;sun.shadow.bias=-.00005
  render.shadowMap.needsUpdate=true
  // The alpine pass. A painted far plane sits beyond the last rows of physical pines.
  const pass=canvas(width*2,height*2),p=pass.getContext('2d')
  p.scale(pass.width/1440,pass.height/900)
  const skyColor=p.createLinearGradient(0,0,0,460)
  for(const [offset,color] of [[0,'#75a9b9'],[.27,'#e6e9da'],[.6,'#fff3ce'],[1,'#fed9a8']])skyColor.addColorStop(offset,color)
  p.fillStyle=skyColor;p.fillRect(0,0,1440,900)
  const oval=(c,x,y,w,h,color,angle=0)=>{
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,angle,0,Math.PI*2);c.fill()
  }
  for(let i=0;i<25;i++){
    const cx=rand(i,8)*1650-120,cy=rand(i,19)*200
    for(let j=0;j<75;j++){
      const s=rand(i+101,j)-.5,h=rand(j,100+i)
      oval(p,cx+s*300,cy+s*16-48*h*(.5-Math.abs(s)),15+60*rand(j,5),.5+rand(i+13,j)*7,'#fffbdf14',.04)
    }
  }
  const profile=(a,k,color,shade,bright,snow)=>{
    const path=(points,fill)=>{
      p.fillStyle=fill;p.beginPath()
      for(const [x,y] of points)p.lineTo(x,y)
      p.closePath();p.fill()
    }
    const ripple=(x,y,u,v,rough,depth)=>{
      if(depth===0)return [[x,y]]
      const a=(x+u)/2,b=(y+v)/2+(rand(Math.round(a*5),k)-.5)*rough
      return ripple(x,y,a,b,rough*.56,depth-1).concat(ripple(a,b,u,v,rough*.56,depth-1))
    }
    let pts=[]
    for(let i=1;i<a.length;i++){
      const [x,y]=a[i-1],[u,v]=a[i]
      pts=pts.concat(ripple(x,y,u,v,44,5))
    }
    pts.push(a.at(-1))
    path([...pts,[1440,600],[0,600]],color)
    for(let i=1;i<pts.length;i++){
      const [x,y]=pts[i-1],[u,v]=pts[i],light=v<y
      const d=rand(i,k+1),z=rand(i,k+15)
      const w=x+Math.sin(x*.024+k)*44,move=y+20+d*65
      if(z>.27)path([[x,y],[u,v],[u-5+10*d,v+9],[w-20*d,move],[w+14*d,move-9],[x-17*d,y+16]],light?bright:shade)
      if(d>.52)path([[x,y],[u,v],[x-4+z*6,v+22],[w-16,move-.03],[x-14,y+14]],light?bright:shade)
      if(snow&&y<209){
        const span=Math.min(90,209-y)*(.32+d*.42)
        path([[x,y],[u,v],[u-4+z*10,v+span*.66],[x-d*8,y+span],[x-4*d,y+span*.45]],light?'#ffecd2dd':'#f8e0c279')
      }
    }
  }
  profile([[-1,130],[101,44],[165,112],[211,91],[290,190],[366,106],[456,189],[562,119],[706,222],[867,166],[930,209],[1070,70],[1156,132],[1210,106],[1264,152],[1374,65],[1441,124]],7,'#99aebc','#48688536','#fcead187',true)
  profile([[-1,197],[123,132],[252,186],[301,143],[391,250],[543,281],[679,241],[773,284],[904,217],[950,243],[1068,175],[1136,198],[1228,96],[1353,202],[1441,133]],11,'#7991a3','#43597966','#d4d4c780',true)
  profile([[-1,176],[155,223],[262,203],[524,294],[729,330],[822,304],[974,305],[1152,214],[1378,129],[1441,142]],19,'#586b84','#2f465b41','#a5afa144',false)
  for(let k=0;k<3;k++){
    const coast=['#69818a','#587379','#49666d'][k]
    for(let x=-1;x<1441;x++){
      const y=338+47*k-Math.abs(x-720)*.17+32*Math.sin(x*.009+k*23)+6*Math.sin(x*.028+k)
      const h=3+rand(x*7,k)**4*(12+k*13)
      p.fillStyle=coast;p.fillRect(x,y,2,600-y)
      p.beginPath();p.moveTo(x,y-h);p.lineTo(x-h*.18,y+4);p.lineTo(x+h*.18,y+4);p.fill()
    }
  }
  const haze=p.createLinearGradient(0,15,0,500)
  haze.addColorStop(0,'#ffeed300');haze.addColorStop(.51,'#ffe8be6f');haze.addColorStop(1,'#7aa1a3')
  p.fillStyle=haze;p.fillRect(0,0,1440,505)
  // A handful of rooks, silhouetted against the mist.
  for(const [x,y,s,tilt] of [[498,223,7,-.18],[518,208,8,.3],[540,209,5,.1],[1039,216,5,-.25],[1054,219,4,.61]]){
    p.save();p.translate(x,y);p.rotate(tilt);p.scale(s,s)
    p.beginPath();p.moveTo(-1,-.36);p.quadraticCurveTo(-.41,-.49,0,-.02)
    p.quadraticCurveTo(.4,-.38,1,-.25);p.quadraticCurveTo(.43,-.26,0,.26);p.quadraticCurveTo(-.53,-.32,-1,-.36)
    p.fillStyle='#394859bd';p.fill();p.restore()
  }
  const bg=new T.CanvasTexture(pass);bg.colorSpace=T.SRGBColorSpace
  scene.background=bg
  scene.fog=new T.Fog(0x92afb4,14.8,37)
  render.render(scene,camera)
  const plate=canvas(width,height),ctx=plate.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(render.domElement,0,0,width,height)
  // Broken brush marks preserve crisp silhouettes without leaving every
  // shaded facet perfectly flat. Pick up pigment from the local surface.
  const source=ctx.getImageData(0,0,width,height).data
  for(let i=0;i<230000;i++){
    const x=Math.floor(rand(i,65)*width),y=Math.floor(rand(i,16)*height)
    const k=4*(y*width+x),m=rand(i,233),w=1+rand(i,121)**2*6.1
    const r=source[k],g=source[k+1],b=source[k+2],light=(m-.5)*56
    oval(ctx,x,y,w,w*(.24+.27*rand(i,11)),`rgba(${r+light},${g+light},${b+light},.17)`,-.48+.39*Math.sin(x*.054+y*.024))
  }
  ctx.save();ctx.scale(width/1440,height/900)
  // Draw fine smoke in the same wind as the keep's banners.
  for(const [x,y,size] of [[831,372,1.1],[752,408,.75],[953,473,.65]]){
    for(let j=0;j<200;j++){
      const t=j/200,r=size*(1+13*t),u=(rand(j,y)-.5)*r
      const cx=x+size*(53*t*t+10*t*Math.sin(14*t)+2*t)+u,cy=y-97*t*size
      const alpha=.037*(1-t)
      oval(ctx,cx,cy,r*.7,r*.9,`rgba(253,241,221,${alpha})`,-.2)
    }
  }
  const halo=(x,y,size,stops)=>{
    let brush=ctx.createRadialGradient(x,y,0,x,y,size)
    for(let i=0;i<stops.length;i++)brush.addColorStop(...stops[i])
    ctx.fillStyle=brush;ctx.fillRect(0,0,1440,900)
  }
  ctx.globalCompositeOperation='screen'
  halo(344,122,621,[[0,'#ffffedfc'],[.095,'#ffda9ac0'],[.4,'#ffb3524a'],[1,'#ffa47100']])
  halo(356,137,159,[[0,'#fffef3ff'],[.3,'#ffefa77b'],[1,'#ffac4300']])
  // Thin shafts of morning light between the tree canopies.
  for(let i=0;i<36;i++){
    const a=.74+rand(i,6)*.84,w=4+rand(i,9)**2*29
    const x=Math.cos(a),y=Math.sin(a),u=356,v=137
    const beam=ctx.createLinearGradient(u+x*105,v+y*105,u+x*772,v+y*772)
    beam.addColorStop(0,'#ffdeb012');beam.addColorStop(.32,'#ffd3850c');beam.addColorStop(1,'#ffc98600')
    ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(u,v)
    ctx.lineTo(u+x*807-w*y,v+y*807+w*x)
    ctx.lineTo(u+x*807+w*y,v+y*807-w*x)
    ctx.fill()
  }
  for(let i=0;i<145;i++){
    const x=rand(i,111)*1440,y=310+rand(i,112)*526
    const k=.4+rand(i,113)**3*1.8
    if(x>534&&x<903&&y<639)continue
    oval(ctx,x,y,k,k*.44,'#fff8b6aa',-.64)
    halo(x,y,k*5,[[0,'#ffbb3257'],[1,'#ffb95700']])
  }
  ctx.globalCompositeOperation='source-over'
  halo(718,370,873,[[0,'#0a161600'],[.47,'#09172300'],[1,'#061c2d96']])
  const fade=ctx.createLinearGradient(0,710,0,900)
  fade.addColorStop(0,'#06131900');fade.addColorStop(1,'#061e24e5')
  ctx.fillStyle=fade;ctx.fillRect(0,695,1440,205)
  ctx.restore()
  let image,quality=84
  do{
    image=plate.toDataURL('image/webp',quality/100)
    if(image.length<=185*1024*4/3||quality<=55)break
    quality-=2
  }while(true)
  const picture=new Image();picture.src=image;await picture.decode()
  const preview=(w,h)=>{
    const panel=canvas(w,h),c=panel.getContext('2d'),d=Math.max(w/width,h/height)
    c.imageSmoothingQuality='high'
    c.drawImage(picture,(w-width*d)/2,(h-height*d)/2,width*d,height*d)
    return panel.toDataURL()
  }
  return {image,quality,desktop:preview(1280,800),mobile:preview(390,844)}
}
