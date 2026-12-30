import {laneGrid} from './freight.js'
import {dist,inside,index} from './world.js'

const {key,point,offsets,clearLane}=laneGrid
const journeys=new WeakMap()
const pace=2.7

// A scout can start between lanes after a new order, a reload, or a build.
// Join the nearest open lane without snapping the hero onto the grid.
function entry(field,h,goal){
  const x=Math.round(h.x*2)/2,y=Math.round(h.y*2)/2
  let start=-1,best=Infinity
  for(let r=0;r<=2.5&&start===-1;r+=.5){
    const x0=r?x-r:Math.floor(h.x*2)/2,x1=r?x+r:Math.ceil(h.x*2)/2
    const y0=r?y-r:Math.floor(h.y*2)/2,y1=r?y+r:Math.ceil(h.y*2)/2
    for(let a=x0;a<=x1;a+=.5)for(let b=y0;b<=y1;b+=.5){
      if(!inside(a,b)||!field.cost[key(a,b)])continue
      const p={x:a,y:b},d=dist(h,p)
      // Prefer the forward endpoint of the current segment when resuming.
      const score=d+dist(p,goal)*.98
      if(score<best){best=score;start=key(a,b)}
    }
  }
  return start
}

function walk(sim,h,goal){
  const f=sim.field,start=entry(f,h,goal)
  if(start<0)return []
  // Prefer the middle of an arch to brushing past its stone posts.
  const posts=new Set()
  for(const b of sim.g.builds)if(b.id==='gate'){
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      if(inside(b.x+dx,b.y+dy)&&sim.at.get(index(b.x+dx,b.y+dy))?.id==='wall'){
        posts.add(key(b.x+dx/2,b.y+dy/2))
      }
    }
  }
  const end=key(goal.x,goal.y)
  const approach=f.cost[end]?end:entry(f,goal,goal)
  const limit=approach<0?0:dist(point(approach),goal)
  const cost=new Int32Array(f.cost.length).fill(0x7fffffff)
  const parent=new Int32Array(f.cost.length),closed=new Uint8Array(f.cost.length)
  // A* with integer half-step costs. The lower bound is eight for a
  // straight road step and eleven for a diagonal along the same road.
  const buckets=[]
  let first=0,count=0,nearest=start,closest=Infinity
  function offer(i,from,value,p){
    if(value>=cost[i])return
    parent[i]=from;cost[i]=value
    const dx=Math.abs(p.x-goal.x),dy=Math.abs(p.y-goal.y)
    const score=value+16*Math.max(dx,dy)+6*Math.min(dx,dy)
    buckets[score]??=[]
    buckets[score].push(i)
    if(!count||score<first)first=score
    count++
  }
  offer(start,-1,0,point(start))
  while(count){
    while(!buckets[first]?.length)first++
    const i=buckets[first].pop()
    count--
    if(closed[i])continue
    closed[i]=1
    const distance=dist(point(i),goal)
    if(distance<closest){nearest=i;closest=distance}
    if(distance<=limit)break
    for(let a=0;a<offsets.length;a++){
      const j=i+offsets[a]
      if(closed[j]||!clearLane(f,i,j))continue
      const p=point(j),road=f.cost[j]<=.51
      const brush=Number.isInteger(p.x)&&Number.isInteger(p.y)&&sim.nodes.has(index(p.x,p.y))
      const weight=posts.has(j)?2.2:road?.8:brush?1.6:f.cost[j]
      offer(j,i,cost[i]+Math.round((a<4?10:14)*weight),p)
    }
  }
  // A building or enclosed position is approached from the reachable side.
  const path=[]
  for(let i=nearest;i!==-1;i=parent[i])path.push(point(i))
  return path.reverse()
}

export function advanceHero(sim,h,dt){
  if(h.x===h.tx&&h.y===h.ty||dt<=0)return
  if(!sim.route)sim.makeRoute()
  let trip=journeys.get(h)
  if(!trip||trip.field!==sim.field||trip.x!==h.tx||trip.y!==h.ty){
    const goal={x:Math.round(h.tx*2)/2,y:Math.round(h.ty*2)/2}
    const path=inside(goal.x,goal.y)?walk(sim,h,goal):[]
    trip={field:sim.field,x:h.tx,y:h.ty,path,step:0}
    journeys.set(h,trip)
  }
  let left=pace*dt
  while(left>0&&trip.step<trip.path.length){
    const p=trip.path[trip.step],span=dist(h,p)
    if(span>left){
      h.x+=(p.x-h.x)*left/span;h.y+=(p.y-h.y)*left/span
      break
    }
    h.x=p.x;h.y=p.y
    left-=span;trip.step++
  }
  sim.explore(h.x,h.y,6)
  if(trip.step===trip.path.length){
    h.tx=h.x;h.ty=h.y
    journeys.delete(h)
  }
}
