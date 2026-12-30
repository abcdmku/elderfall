import { R, W, hash, index, river, tile } from './world.js'

const width = 504, height = 372
const sx = width / (R * 2), sy = height / (R * 2)
const X = x => (x + R) * sx, Y = y => (y + R) * sy
const charts = new WeakMap()
const sheet = (w = width, h = height) => Object.assign(document.createElement('canvas'), { width:w, height:h })
const ground = ['#c5bf70','#5b804d','#73aa8a','#b78347','#a29755','#c5cebc','#817466','#8e9679']

function spot(c,x,y,r,color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x,y,r,0,Math.PI*2)
  c.fill()
}

// Sparse washes merge at the borders between adjoining regions. The
// direction of the lighter strokes is the same as the light in the valley.
function paint(sim) {
  const paper = sheet(), c = paper.getContext('2d')
  const seed = sim.g.seed
  c.fillStyle = '#799365'
  c.fillRect(0,0,width,height)
  c.save()
  c.scale(sx,sy)
  c.translate(R,R)
  const wash = (x,y,r,tint) => {
    const g = c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,tint)
    g.addColorStop(.4,tint+'be')
    g.addColorStop(1,tint+'00')
    c.fillStyle = g
    c.fillRect(x-r,y-r,2*r,2*r)
  }
  for (let y=-R; y<=R; y+=4) for (let x=-R; x<=R; x+=4) {
    const v = hash(x,y,seed)
    wash(x+v*3-1.5,y+hash(y,x,seed)*3-1.5,8,ground[sim.region(x,y)])
    c.globalAlpha = .35
    wash(x,y,3+hash(x+21,y,seed)*4,v<.5?'#183929':'#edd081')
    c.globalAlpha = 1
  }
  // Make the woodland masses follow actual stands of timber. Keep
  // individual treetops legible only in the denser parts of the forest.
  const woods = sim.map.nodes.filter(n=>n.k==='wood')
  c.globalAlpha = .38
  for(const {x,y} of woods)wash(x,y,2.6,'#1a4636')
  c.globalAlpha = 1
  for(let j=0; j<5100; j++){
    const x = hash(j,603,seed)*R*2-R, y = hash(j,604,seed)*R*2-R
    c.fillStyle = j%3 ? '#ffe49b26' : '#03442e30'
    c.beginPath()
    c.ellipse(x,y,.15+hash(j,605,seed)*.89,.28,-.6,0,Math.PI*2)
    c.fill()
  }
  for(const {x,y} of woods){
    const a = hash(x,y,seed^388), b = hash(y,x,seed^63)
    const xx = x+a-.5, yy = y+b-.5, size=.55+.77*b
    // Broad irregular strokes for cast shade and a few leaf highlights.
    c.beginPath()
    c.moveTo(xx,yy-size*1.2)
    c.lineTo(xx-size,yy+.13)
    c.lineTo(xx-size*.4,yy+.07)
    c.lineTo(xx-size,yy+size*.88)
    c.lineTo(xx+size*.24,yy+size)
    c.lineTo(xx+size,yy+size*.54)
    c.lineTo(xx+size*.5,yy+.05)
    c.lineTo(xx+size,yy+.05)
    c.fillStyle=a>.64?'#285139bc':'#173c32b3'
    c.fill()
    c.fillStyle=a>.92?'#dfad4c97':a>.63?'#93ad5796':'#738f4e7d'
    c.beginPath()
    c.ellipse(xx-.19,yy-.32,size*.8,size*.37,-.7,0,Math.PI*2)
    c.fill()
  }
  // The river's course comes from the same function as the rendered banks.
  c.lineJoin = c.lineCap = 'round'
  c.beginPath()
  for(let i=-R*5; i<=R*5; i++)c.lineTo(river(i*.2,seed),i*.2)
  for(const [w,col] of [[3.8,'#1d493bbe'],[3.1,'#aeb079'],[2.48,'#57b8b1'],[1.5,'#368389']]){
    c.lineWidth=w
    c.strokeStyle=col
    c.stroke()
  }
  for(let i=0;i<115;i++){
    const z = hash(i,73,seed)*R*2-R
    c.fillStyle='#c6e7bf8a'
    c.fillRect(river(z,seed)+hash(i,74,seed)-.85,z,.65,.2)
  }
  c.restore()
  return { paper, terrain:sheet(), shade:sheet(W,W), revision:-1, seen:-1 }
}

function keep(c) {
  c.save()
  c.translate(width/2,height/2)
  c.beginPath()
  c.moveTo(-12,10)
  for(const [x,y] of [[-12,-2],[-8,-7],[-5,-2],[-4,-2],[-4,-9],[0,-15],[4,-9],[4,-2],[5,-2],[8,-7],[12,-2],[12,10],[3,10],[3,4],[0,1],[-3,4],[-3,10]])c.lineTo(x,y)
  c.closePath()
  c.lineWidth=4
  c.lineJoin='round'
  c.strokeStyle='#253524'
  c.stroke()
  c.fillStyle='#fff0c5'
  c.fill()
  c.fillStyle='#554a36'
  c.fillRect(-1.6,-7,3.2,4.4)
  c.restore()
}

function settlement(cache,sim) {
  const { g } = sim, c = cache.terrain.getContext('2d')
  c.drawImage(cache.paper,0,0)
  for(let p of g.rifts){
    if(p.sealed)continue
    const a=X(p.x), b=Y(p.y)
    const shade = c.createRadialGradient(a,b,0,a,b,38)
    shade.addColorStop(0,'#411b33')
    shade.addColorStop(.4,'#673548bf')
    shade.addColorStop(1,'#73273900')
    c.fillStyle=shade
    c.fillRect(a-38,b-38,76,76)
    for(let i=0; i<15; i++){
      const r=hash(i,p.b,g.seed)*22
      spot(c,a+r*Math.cos(i*4),b+r*Math.sin(i*4),r*.31,'#572d4160')
    }
  }
  for(let i of Object.keys(g.roads)){
    const {x,y}=tile(Number(i))
    c.fillStyle='#e4bc77'
    c.fillRect(X(x)-sx*.54,Y(y)-sy*.54,sx*1.08,sy*1.08)
  }
  for(let b of g.builds){
    if(b.id==='nexus')continue
    const x=X(b.x), y=Y(b.y)
    c.fillStyle=b.plan?'#ddcca0':'#67482d'
    c.fillRect(x-3,y-3,6,6)
    c.fillStyle=b.ok?'#f7d18c':'#ee744d'
    c.fillRect(x-2,y-2,4,4)
  }
  cache.revision=sim.revision
}

// Keep the painted landscape static during scouting. This low-resolution
// wash only changes when a new tile is revealed.
function shade(cache,sim) {
  const c = cache.shade.getContext('2d')
  const mask = c.createImageData(W,W)
  for(let i=0; i<W*W; i++){
    const k=i*4
    mask.data[k]=14
    mask.data[k+1]=39
    mask.data[k+2]=43
    mask.data[k+3]=sim.seen[i]?0:73
  }
  c.putImageData(mask,0,0)
  cache.seen=sim.g.seen.length
}

export function waveSource(sim){
  const {g}=sim
  if(g.won||g.lost)return
  return g.active?g.rifts[g.monsters[0]?.b??g.spawn[0]?.b]:sim.wavePortal
}

export function drawMap(view,mini,travel) {
  const {sim}=view, g=sim.g
  // Numbered markers share their colours and numbers with the region list.
  // Keep the map in its original coordinates and supersample the lettering.
  const density=2, pixel=width/(mini.clientWidth||width)
  const source=waveSource(sim)
  let radius=Math.min(30,Math.max(14,12.25*pixel))
  // Some seeds bring a second marker close to the founding valley. Leave
  // a narrow strip of terrain between them even on the smallest drawer.
  for(const p of g.rifts)for(const q of g.rifts){
    if(p.b<q.b)radius=Math.min(radius,.45*Math.hypot((p.x-q.x)*sx,(p.y-q.y)*sy))
  }
  mini.onclick=e=>{
    const box=mini.getBoundingClientRect()
    const x=(e.clientX-box.left)/box.width*width,y=(e.clientY-box.top)/box.height*height
    const target=g.rifts.find(p=>Math.hypot(X(p.x)-x,Y(p.y)-y)<=radius*1.1)
    if(target)travel(target.x,target.y)
    else travel(x/sx-R,y/sy-R)
  }
  if(mini.width!==width*density || mini.height!==height*density){
    mini.width=width*density
    mini.height=height*density
  }
  if(!charts.has(sim))charts.set(sim,paint(sim))
  const cache=charts.get(sim)
  if(cache.revision!==sim.revision)settlement(cache,sim)
  if(cache.seen!==g.seen.length)shade(cache,sim)
  const c=mini.getContext('2d')
  c.setTransform(density,0,0,density,0,0)
  c.drawImage(cache.terrain,0,0)
  c.drawImage(cache.shade,-sx*.5,-sy*.5,W*sx,W*sy)
  const w=view.w/view.size*sx,h=view.h/view.dy*sy
  const x=X(view.x)-w/2,y=Y(view.y)-h/2
  c.strokeStyle='#102618b0'
  c.lineWidth=4.5
  c.strokeRect(x,y,w,h)
  c.strokeStyle='#f7eab7'
  c.lineWidth=2
  c.strokeRect(x,y,w,h)
  keep(c)
  c.font='700 '+(radius*1.39)+'px "Source Sans 3",sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  for(const p of g.rifts){
    const mx=X(p.x),my=Y(p.y)
    const next=p===source
    spot(c,mx,my,radius*1.08,'#10201fd4')
    spot(c,mx,my,radius,next?'#fff3cf':p.sealed?'#a9dcbd':'#ffba98')
    spot(c,mx,my,radius*.86,next?'#f0c47e':p.sealed?'#1c5142':'#702236')
    c.fillStyle=next?'#251a13':'#fff3d6'
    c.fillText(String(p.b+1),mx,my+.04*radius)
  }
  for(const hero of g.heroes)if(Math.abs(hero.x)>2.4||Math.abs(hero.y)>2.9){
    spot(c,X(hero.x),Y(hero.y),6,'#213949')
    spot(c,X(hero.x),Y(hero.y),4,'#a6edfa')
  }
  // Merge crowds into one mark per occupied tile, even for late waves.
  if(!g.monsters.length)return
  const seen = cache.crowd ??= new Set()
  seen.clear()
  for(const m of g.monsters){
    const key=index(Math.round(m.x),Math.round(m.y))
    if(seen.has(key)&&!m.boss)continue
    seen.add(key)
    spot(c,X(m.x),Y(m.y),m.boss?8:5,'#6d281f')
    spot(c,X(m.x),Y(m.y),m.boss?6:3.5,'#ff6344')
  }
}
