import {W, index, inside, routes, tile} from './world.js'

// A single reverse shortest-path tree serves all portals. Breaching a wall
// costs a few extra strides, so a short opening is useful but a long maze
// cannot force an entire army to march back and forth.
export function attackField(sim, previous){
  if(previous?.revision===sim.revision)return previous
  const {ground,nodes}=sim.map
  const cost=new Float32Array(W*W).fill(1)
  for(const n of nodes)cost[index(n.x,n.y)]=n.k==='wood'?1.12:1.22
  for(let i=0;i<cost.length;i++)if(ground[i])cost[i]=4.5
  for(const key of Object.keys(sim.g.roads))cost[key]=.92
  for(const b of sim.g.builds){
    if(b.plan)continue
    const i=index(b.x,b.y)
    if(b.id==='wall')cost[i]+=2.8
    if(b.id==='gate')cost[i]+=1.9
  }
  // Placing a plan, recruiting a scholar or losing an ordinary structure
  // cannot change the terrain. Avoid solving the field again in those cases.
  if(previous&&cost.every((v,i)=>v===previous.cost[i])){
    previous.revision=sim.revision
    return previous
  }
  const next=routes(cost,[])
  const corner=new Uint8Array(W*W)
  for(let k=0;k<next.length;k++){
    const delta=next[k]-k
    if(next[k]<0||Math.abs(delta)===1||Math.abs(delta)===W)continue
    const vertical=Math.sign(delta)*W
    // No squeezing through the shared corner of two diagonal walls.
    const a=sim.at.get(k+vertical),b=sim.at.get(next[k]-vertical)
    if(isWall(a)&&isWall(b))corner[k]=1
  }
  return {revision:sim.revision,cost,next,corner,paths:new Map()}
}

function isWall(b){
  return b&&!b.plan&&(b.id==='wall'||b.id==='gate')
}

export function preview(field,p){
  if(!p||!inside(p.x,p.y))return []
  const start=index(Math.round(p.x),Math.round(p.y))
  if(!field.paths.has(start)){
    const path=[]
    for(let k=start;k>=0;k=field.next[k])path.push(tile(k))
    field.paths.set(start,path)
  }
  return field.paths.get(start)
}
