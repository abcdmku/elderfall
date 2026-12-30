import {B,names,tech,biomes,heroes,spells,weather,foes,startingBuildings} from './catalog.js'
import {W,R,index,inside,dist,generate,clamp,hash} from './world.js'
import {lanes,access,speedAt,threshold,legacyDelivery,homeward,obstructed,upgradeSeconds} from './freight.js'
import {attackField,preview} from './approach.js'
import {advanceHero} from './hero-route.js'

export const blank=()=>Object.fromEntries(Object.keys(names).map(k=>[k,0]))
export const contains=(stock,cost)=>Object.entries(cost).every(([k,n])=>stock[k]>=n)
export const transfer=(stock,cost,factor=1)=>{for(let k in cost)stock[k]=(stock[k]||0)+cost[k]*factor}
const heroState=(id,legacy={})=>({id,x:-1.46+id*1.16,y:1.47,tx:-1.46+id*1.16,ty:1.47,cd:0,level:1,xp:0,path:[0,0],gear:0,...legacy})
export const quests=[
 ['A foothold','Build a Lumber Camp','lumber'],['Foundations','Build a Quarry','quarry'],['Hold the line','Build an Arrow Tower','arrow'],
 ['First blood','Survive a wave',g=>g.waves>=1],['Feed the realm','Build another Farm','farm'],['Iron age','Build an Iron Mine','mine'],['Metalwork','Deliver iron ingots',g=>g.made.ironingots>0],
 ['Beyond the border','Build a Claim Stone','claim'],['The guilds','Complete three studies',g=>Object.keys(g.tech).length>=3],['New arrivals','Reach 16 citizens',g=>g.people>=16],
 ['Industry','Deliver steel',g=>g.made.steel>0],['Magic ink','Deliver arcane ink',g=>g.made.arcaneink>0],['Into the wild','Build a Field Camp','camp'],
 ['Power of the runes','Deliver runic plates',g=>g.made.runicplates>0],['The veil','Complete Rift walking',g=>g.tech.rift],['First light','Seal one portal',g=>g.rifts.some(p=>p.sealed)],
 ['A lost art','Deliver an artifact component',g=>g.made.artifactcomponents>0],['Dawn of a world','Deliver a World Seed',g=>g.made.worldseed>0],
 ['Reclamation','Seal all eight portals',g=>g.rifts.every(p=>p.sealed)],['Elderfall','Restore the continent',g=>g.won]
]
export const spawnInfo=w=>w%50===0?'Catastrophe':w%25===0?'Regional titan':w%10===0?'Siege captain':'Invasion'
const scouts=[{time:4.4,x:3.55,y:0},{time:5.6,x:4,y:0}]
export class Game{
 constructor(save,seed=(Math.random()*2**30)|0,legacy={}){
  this.events=[]
  this.fx=[]
  this.map=generate(save?.seed??seed)
  this.g=save||{version:1,seed,time:0,stock:{...blank(),wood:240,stone:180,ironore:60,food:120,manashards:42,herbs:16},
    made:blank(),builds:[],roads:{},workers:[],orders:[],uid:1,tech:{},study:null,heroes:[heroState(0,legacy[0])],
    people:8,growth:0,foodClock:0,happy:88,mana:100,spell:[0,0,0],weather:0,weatherAt:150,
    wave:0,waves:0,wait:150,active:false,spawn:[],monsters:[],shots:[],kills:0,
    rifts:this.map.rifts,seen:[],done:[],stats:{},lost:false,won:false,log:[],hunt:0}
  this.legacy=legacy
  this.seen=new Uint8Array(W*W)
  for(let i of this.g.seen)this.seen[i]=1
  this.nodes=new Map(this.map.nodes.map(n=>[index(n.x,n.y),n]))
  for(const [i,t] of Object.entries(this.g.harvest||{})){
    const n=this.nodes.get(+i)
    if(n)n.available=t
  }
  if(!save){
    for(const [id,[x,y]] of Object.entries(startingBuildings)){
      let b=this.create(id,x,y);b.plan=false
      if(id==='farm')b.progress=5
    }
    for(let [x,y] of [[-10,1],[-9,2],[-8,2],[-7,2],[-6,2],[-5,2],[-4,1],[-3,1],[-3,0],[-2,1],[-1,2],[0,1],[0,2],[1,2],[2,2],[2,1],[3,0],[3,-1],[4,0],[5,-1],[5,-2],[6,-3]])this.g.roads[index(x,y)]=1
  }
  // Move only untouched legacy starting positions off the gatehouse stairs.
  if(save)for(const h of this.g.heroes){
    if(h.x===h.id-1&&h.y===1.3&&h.tx===h.x&&h.ty===h.y){
      const start=heroState(h.id)
      h.x=h.tx=start.x;h.y=h.ty=start.y
    }
  }
  this.rebuild()
  for(const w of this.g.workers)legacyDelivery(this,w)
 }
 get hub(){return this.g.builds[0]}
 get next(){return this.g.wave+1}
 get free(){return Math.max(0,this.g.people-this.required)}
 get live(){return this.g.builds.filter(b=>!b.plan&&!b.off)}
 get wavePortal(){let active=this.g.rifts.filter(p=>!p.sealed);return active[this.g.wave%Math.max(1,Math.min(active.length,1+Math.floor(this.g.wave/3)))]}
 get count(){return this.g.rifts.filter(p=>p.sealed).length}
 region(x,y){return this.map.regions[index(Math.round(x),Math.round(y))]||0}
 say(text,kind='notice'){
  this.events.push({text,kind})
  this.g.log.unshift({t:Math.floor(this.g.time),text}); this.g.log.length=Math.min(36,this.g.log.length)
 }
 save(){return JSON.stringify(this.g)}
 create(id,x,y){
  let d=B[id],b={id,x,y,num:this.g.uid++,level:1,hp:d.hp,plan:true,off:false,cd:0,progress:0,store:{},out:{},charge:0,ok:true}
  this.g.builds.push(b)
  return b
 }
 explore(x,y,r,claim=false){
  for(let a=Math.max(-R,Math.floor(x-r));a<=Math.min(R,x+r);a++)for(let b=Math.max(-R,Math.floor(y-r));b<=Math.min(R,y+r);b++){
    if((a-x)**2+(b-y)**2>r*r)continue
    const i=index(a,b)
    if(claim){this.claim[i]=1;this.regions.add(this.map.regions[i])}
    if(!this.seen[i]){this.seen[i]=1;this.g.seen.push(i)}
  }
 }
 rebuild(){
  let g=this.g
  this.byId=new Map(g.builds.map(b=>[b.num,b]))
  this.at=new Map(g.builds.map(b=>[index(b.x,b.y),b]))
  this.claim=new Uint8Array(W*W);this.regions=new Set()
  this.beds=this.storage=this.required=0
  this.claims=[]
  for(let b of this.live){
    const d=B[b.id]
    this.beds+=(d.beds||0)*b.level;this.storage+=(d.storage||0)*b.level
    if(d.job!=null)this.required++
    if(d.claim){
      this.explore(b.x,b.y,d.claim,true)
      this.explore(b.x,b.y,d.claim+6)
      this.claims.push(b)
    }
  }
  if(g.won){this.claim.fill(1);this.explore(0,0,80)}
  if(g.tech.trade)this.storage*=2
  this.grid()
  this.route=null;this.revision=(this.revision||0)+1
 }
 grid(dt=0){
  let g=this.g,live=this.live,relays=live.filter(b=>B[b.id].link)
  let parents=relays.map((_,i)=>i),root=i=>parents[i]===i?i:parents[i]=root(parents[i])
  this.links=[]
  const bins=new Map(),key=(x,y)=>Math.floor(x/9)+Math.floor(y/9)*100
  function nearby(b,fn){
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++){
     const list=bins.get(key(b.x+x*9,b.y+y*9))
     if(list)for(const i of list)fn(i)
    }
  }
  relays.forEach((b,i)=>{
    nearby(b,j=>{
      let a=relays[j]
      if(root(i)!==root(j)&&dist(b,a)<=Math.max(B[b.id].link,B[a.id].link)){
        parents[root(i)]=root(j);this.links.push([b,a])
      }
    })
    let k=key(b.x,b.y)
    if(!bins.has(k))bins.set(k,[])
    bins.get(k).push(i)
  })
  this.supply=0;this.demand=0;this.outage=0;this.networks=new Map()
  for(let b of live){
    const d=B[b.id]
    let prev=b.ok;b.ok=true
    if(!d.link&&!d.power)continue
    let best=Infinity,net=-1
    nearby(b,j=>{
     const a=relays[j],l=dist(a,b)
     if(l<best&&l<=B[a.id].link){best=l;net=root(j);b.relay=a.num}
    })
    if(net<0){b.ok=false;b.relay=null;this.outage++;this.demand+=d.power||0;if(prev)this.route=null;continue}
    if(!d.link)this.links.push([b,this.byId.get(b.relay)])
    if(!this.networks.has(net))this.networks.set(net,{in:0,out:0,stable:false,bats:[],users:[]})
    let n=this.networks.get(net)
    if(d.source)n.in+=d.source*b.level*(b.id==='well'&&g.tech.bio2?1.5:1)*(this.region(b.x,b.y)===7&&!g.tech.bio7?.6:1)
    if(d.power){n.out+=d.power;n.users.push(b);b.ok=prev}
    if(d.reserve)n.bats.push(b)
    if(b.id==='stabilize')n.stable=true
  }
  for(let n of this.networks.values()){
    if(g.weather===4&&!n.stable)n.in*=.55
    this.demand+=n.out;this.supply+=n.in
    let left=n.in
    for(let b of n.bats){
     let change=clamp((left-n.out)*dt,-b.charge,B[b.id].reserve-b.charge)
     b.charge+=change
     if(dt)left-=change/dt
     else left+=b.charge
    }
    for(let b of n.users){
     const prev=b.ok
     b.ok=left+.0001>=B[b.id].power
     if(prev!==b.ok)this.route=null
     if(b.ok)left-=B[b.id].power
     else this.outage++
    }
    if(left>0)g.mana=Math.min(100,g.mana+dt*left*.13)
  }
  this.crews=3+Math.floor(g.people/3)
  this.sky=this.golems=this.academies=0;this.cart=false
  this.roles=[0,0,0,0,0,0,0]
  this.auras=[]
  for(let b of live)if(b.ok){
    const d=B[b.id]
    if(d.job!=null)this.roles[d.job]++
    if(b.id==='academy')this.academies++
    if(b.id==='cart')this.cart=true
    if(b.id==='sky')this.sky+=3
    if(b.id==='golem')this.golems+=5
    if(d.aura)this.auras.push(b)
    this.crews+=d.crews||0
  }
  this.roles[6]=g.tech.court?Math.floor(this.free/3):0
  this.roles[0]+=this.free-this.roles[6]
 }
 issue(id,x,y,ignoreStock=false){
  const d=B[id],i=index(x,y),g=this.g
  if(!Object.hasOwn(B,id)||id==='nexus')return 'Choose a structure.'
  if(!Number.isInteger(x)||!Number.isInteger(y)||!inside(x,y))return 'Choose a tile on the map.'
  if(!this.claim[i])return d.claim?'Place just inside your border.':'Extend your border with a Claim Stone.'
  if(d.need&&!g.tech[d.need])return 'Research '+tech[d.need].name+' first.'
  if(this.at.has(i)||g.rifts.some(p=>p.x===x&&p.y===y)||Math.abs(x)<2&&Math.abs(y)<2)return 'Choose an empty tile.'
  if(x===-1&&y===2&&id!=='road')return 'Keep the gatehouse clear.'
  if(g.roads[i])return id==='road'?'Already paved.':'Road here. Build beside it.'
  if(!d.road&&this.map.ground[i])return 'Choose dry land.'
  if(d.river&&![[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>inside(x+a,y+b)&&this.map.ground[index(x+a,y+b)]))return 'Build next to the river.'
  if(d.node&&!this.nearDeposit(d.node,x,y))return 'Build within 2½ tiles of '+names[d.node]+'.'
  if(ignoreStock)return ''
  for(const k in d.cost){
    const missing=d.cost[k]-(g.stock[k]||0)
    if(missing>0)return 'Need '+missing+' more '+names[k]+'.'
  }
  return ''
 }
 nearDeposit(k,x,y){
  // Placement previews run every frame, even on a fully explored map.
  for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){
   if(dx*dx+dy*dy>2.6**2||!inside(x+dx,y+dy))continue
   if(this.nodes.get(index(x+dx,y+dy))?.k===k)return true
  }
  return false
 }
 place(id,x,y){
  let err=this.issue(id,x,y)
  if(err)return err
  let g=this.g;transfer(g.stock,B[id].cost,-1)
  const b=this.create(id,x,y)
  this.at.set(index(x,y),b);this.byId.set(b.num,b)
  g.orders.push({num:b.num,type:'build',cargo:B[id].cost})
  this.route=null
  this.revision++
  return ''
 }
 finish(b){
   const g=this.g
   if(!b.plan||!this.byId.has(b.num))return
   b.plan=false;g.stats[b.id]=(g.stats[b.id]||0)+1
   this.fx.push({...b,k:'build',ttl:.65})
   if(b.id==='road'){
     const i=index(b.x,b.y)
     g.roads[i]=1
     g.builds.splice(g.builds.indexOf(b),1)
     this.at.delete(i);this.byId.delete(b.num)
     this.route=null;this.revision++
     return
   }
   this.rebuild()
 }
 unpave(x,y){
   const i=index(x,y)
   if(!inside(x,y)||!this.g.roads[i])return 'No road here.'
   if(x===-1&&y===2)return 'The gatehouse needs this road.'
   delete this.g.roads[i]
   this.route=null;this.revision++
   return ''
 }
 remove(b,sell){
   if(!b||b===this.hub||this.byId.get(b.num)!==b)return
   const g=this.g
   // Queued materials have not left the Nexus. In-flight crews bring their own cargo back.
   for(let order of g.orders)if(order.num===b.num)this.unload(order.cargo,false)
   for(let w of g.workers)if(w.num===b.num&&!w.back){
     w.back=true;w.type='return'
     w.path=w.path.slice(0,w.step+1).reverse();w.step=1
   }
   if(sell&&!b.plan){
    const cargo={...b.store};transfer(cargo,b.out)
    for(const [k,n] of Object.entries(B[b.id].cost))cargo[k]=(cargo[k]||0)+Math.ceil(n*.6)
    g.orders.push({type:'salvage',x:b.x,y:b.y,cargo})
   }
   g.orders=g.orders.filter(o=>o.num!==b.num)
   g.builds.splice(g.builds.indexOf(b),1)
   this.rebuild()
 }
 upgradeCost(b){return {wood:18*b.level,stone:22*b.level,...(b.level>1?{ironingots:10*b.level}:{})}}
 upgrade(b){
   if(!b||b===this.hub||b.plan||this.byId.get(b.num)!==b||b.level>=3||b.upgrading||b.repairing)return
   let cost=this.upgradeCost(b)
   if(!contains(this.g.stock,cost))return
   b.upgrading=true;transfer(this.g.stock,cost,-1)
   this.g.orders.push({num:b.num,type:'upgrade',cargo:cost})
 }
 gather(n){
   if(!n)return 'Choose a deposit.'
   const g=this.g,i=index(n.x,n.y)
   if(!this.claim[i]||this.nodes.get(i)!==n)return 'Claim this land first.'
   g.harvest??={}
   if(g.harvest[i]>g.time||n.available>g.time)return 'Gatherers are already working here.'
   if(!['wood','stone','ironore','manashards','herbs','grain'].includes(n.k)&&!this.g.tech.wilds)return 'Requires Expeditions.'
   if(g.stock[n.k]>=this.storage)return 'Storage full. Build a Warehouse.'
   for(let k in g.harvest)if(g.harvest[k]<=g.time)delete g.harvest[k]
   n.available=g.harvest[i]=g.time+12
   g.orders.push({type:'gather',x:n.x,y:n.y,cargo:{[n.k]:6}})
   return ''
 }
 study(id){
  const d=tech[id],g=this.g
  if(!d||g.study||g.tech[id]||d.needs&&!g.tech[d.needs]||!contains(g.stock,d.cost)||d.branch===5&&!this.regions.has(+id.slice(3)))return
  transfer(g.stock,d.cost,-1);g.study={id,left:d.time}
 }
 get efficiency(){return (.28+.82*this.g.happy/100)*Math.min(1,this.g.people/Math.max(1,this.required))}
 get science(){return (1+.5*this.academies+(this.g.tech.settle?.25:0))*this.efficiency}
 output(b){return b.id==='camp'?biomes[this.region(b.x,b.y)][2]:B[b.id].out}
 target(b){
   const d=B[b.id]
   if(!d.input||b.target===null)return null
   return Math.min(this.storage,b.target??d.target)
 }
 setTarget(b,value){
   if(!b||this.byId.get(b.num)!==b||!B[b.id].input)return
   if(value===null)b.target=null
   else if(Number.isSafeInteger(value)&&value>0)b.target=Math.min(value,this.storage)
 }
 yieldOf(b){
   const tech=this.g.tech
   const bonus=tech.mining&&(b.id==='mine'||b.id==='quarry')||tech.bio1&&b.id==='lumber'||
     tech.bio3&&b.id==='smelt'||tech.bio0&&this.output(b)==='grain'
   return B[b.id].qty*(bonus?2:1)
 }
 // Account for what the kingdom already owns, including finished goods on
 // loading docks, returning cargo and complete recipes paid for but not yet
 // crafted. Only stock that has actually arrived at the Nexus can be spent.
 productionPlan(){
   const g=this.g,expected={...g.stock},incoming=new Map()
   for(const o of g.orders)if(o.type==='salvage'||o.type==='gather')transfer(expected,o.cargo)
   for(const w of g.workers){
     if(w.back||w.type==='salvage'||w.type==='gather')transfer(expected,w.cargo)
     else if(w.type==='haul')incoming.set(w.num,w.cargo)
   }
   for(const b of g.builds){
     if(b.plan||b.off||!b.ok)continue
     transfer(expected,b.out)
     const d=B[b.id]
     if(!d.input)continue
     const cargo=incoming.get(b.num)
     let batches=Infinity
     for(const k in d.input){
       const units=(b.store[k]||0)+(cargo?.[k]||0)
       batches=Math.min(batches,Math.floor(units/d.input[k]))
     }
     expected[d.out]+=batches*this.yieldOf(b)
   }
   return {expected,incoming}
 }
 productionStatus(b,plan){
   const d=B[b.id],g=this.g,k=this.output(b)
   if(!k)return ''
   if(b.plan)return 'Under construction'
   if(b.off)return 'Paused'
   if(!b.ok)return 'No power'
   if(g.stock[k]>=this.storage&&(!d.extra||g.stock[d.extra]>=this.storage))return 'Storage full'
   const full=b.out[k]>=this.yieldOf(b)*6&&(!d.extra||b.out[d.extra]>=(g.tech.bio0?36:18))
   if(full||d.input&&!contains(b.store,d.input)){
     const {expected,incoming}=plan??this.productionPlan()
     if(full)return incoming.has(b.num)?'Porter en route':'Waiting for pickup'
     if(Object.keys(incoming.get(b.num)||{}).length)return 'Supplies en route'
     if(g.stock[k]>=this.targetOrCapacity(b))return 'Target met'
     if(expected[k]>=this.targetOrCapacity(b))return b.out[k]?'Waiting for pickup':'Stock on the way'
     const short=Object.keys(d.input).filter(id=>g.stock[id]<d.input[id])
     return short.length?'Needs '+short.map(id=>names[id]).join(', '):'Waiting for porter'
   }
   if(this.required>g.people)return 'Short on workers'
   return (d.input?'Making ':'Gathering ')+names[k]
 }
 targetOrCapacity(b){return this.target(b)??this.storage}
 produce(dt){
   const g=this.g,work=dt*this.efficiency
   for(let b of g.builds){
     let d=B[b.id]
     if(b.plan||b.off||!b.ok||!d.out)continue
     let out=this.output(b)
     const qty=this.yieldOf(b),extra=g.tech.bio0?6:3
     // A full grain bin must not stop a farm harvesting food, or vice versa.
     if((b.out[out]||0)>=qty*6&&(!d.extra||b.out[d.extra]>=extra*6))continue
     // The target governs new orders. Always finish a paid batch, even if a
     // faster workshop filled our target in the meantime.
     if(d.input&&!contains(b.store,d.input))continue
     b.progress+=work*(g.tech.automation&&d.input?1.25:1)*(b.id==='farm'&&g.weather===1?1.5:1)*(1+(b.level-1)*.6)
     if(b.progress>=d.sec){
       b.progress-=d.sec
       if(d.input)transfer(b.store,d.input,-1)
       // A partial pickup can leave fewer than one batch of free space.
       // Preserve every crafted item, then hold the next batch for collection.
       if((b.out[out]||0)<qty*6)b.out[out]=(b.out[out]||0)+qty
       if(d.extra)b.out[d.extra]=Math.min(extra*6,(b.out[d.extra]||0)+extra)
     }
   }
 }
 unload(cargo,earned){
   const g=this.g
   for(let k in cargo){
     const n=cargo[k],accepted=Math.min(n,Math.max(0,this.storage-g.stock[k]))
     g.stock[k]+=accepted
     // A warehouse may have fallen while the porter was away. Hold overflow at
     // the Nexus docks so a full inventory never strands crews or loses a relic.
     if(n>accepted)this.hub.out[k]=(this.hub.out[k]||0)+n-accepted
     if(earned)g.made[k]+=n
   }
 }
 makeRoute(){
  const costs=new Float32Array(W*W).fill(1)
  for(let i=0;i<costs.length;i++){
    if(this.map.ground[i])costs[i]=3
    if(this.map.regions[i]===4&&!this.g.tech.bio4||this.map.regions[i]===5&&!this.g.tech.bio5)costs[i]*=1.7
    if(this.g.roads[i])costs[i]=this.cart?.33:.5
  }
  let gates=[]
  for(const b of this.live){
    if(b.id==='belt'&&b.ok)costs[index(b.x,b.y)]=.16
    if(b.id==='portal'&&b.ok)gates.push(b)
  }
  // Reuse the shared lane field while every worksite and connection stays put.
  const signature=gates.map(b=>b.num).join()+'|'+this.g.builds.map(b=>b.num+(b.id==='portal'&&b.plan?'p':'')).join()
  if(this.field&&signature===this.gateKey&&costs.every((v,i)=>v===this.costs[i])){
    this.route=this.field
    return
  }
  this.gateKey=signature;this.costs=costs;this.route=this.field=lanes(this,costs,gates)
 }
 pathTo(x,y,fly=false){
  if(!inside(x,y)||!Number.isInteger(x)||!Number.isInteger(y))return []
  if(!x&&!y)return [threshold]
  if(fly)return [{x:0,y:0},{x,y}]
  if(!this.route)this.makeRoute()
  return access(this.field,x,y).slice()
 }
 room(){
  const g=this.g,left={}
  for(let k in g.stock)left[k]=Math.max(0,this.storage-g.stock[k])
  for(let w of g.workers)if(w.back||w.type==='salvage'||w.type==='gather'){
    for(let k in w.cargo)left[k]=Math.max(0,left[k]-w.cargo[k])
  }
  return left
 }
 // Reserve capacity before dispatch. Only remove actual goods at pickup.
 loadOutput(b,space,cap,cargo){
  let loaded=0
  for(let k in b.out){
    let count=Math.min(b.out[k],cap-loaded,space[k])
    if(count>0){
      loaded+=count;space[k]-=count
      if(cargo){cargo[k]=count;b.out[k]-=count}
    }
  }
  return loaded
 }
 dispatch(){
  const g=this.g
  for(let k in this.hub.out){
    const n=Math.min(this.hub.out[k],Math.max(0,this.storage-g.stock[k]))
    g.stock[k]+=n
    if(!(this.hub.out[k]-=n))delete this.hub.out[k]
  }
  if(g.workers.length>=this.crews)return
  const busy=new Set(),space=this.room()
  let sky=this.sky,golems=this.golems
  for(let w of g.workers){
    if(w.mode==='sky')sky--
    if(w.mode==='golem')golems--
    if(w.back||!w.num)continue
    busy.add(w.num)
    let b=this.byId.get(w.num)
    if(b&&w.type==='haul')this.loadOutput(b,space,w.cap)
  }
  // Each workshop buys whole batches only until its own output goal is
  // covered. Multiple workshops share the forecast, so doubling capacity
  // speeds up a refill without doubling the materials spent.
  const {expected}=this.productionPlan()
  const available={...g.stock},requests={},list=[]
  for(const b of g.builds){
    if(b.plan||b.off||!b.ok||busy.has(b.num))continue
    const d=B[b.id]
    if(!d.out)continue
    const demand=d.input&&expected[d.out]<this.targetOrCapacity(b)&&
      Object.keys(d.input).every(k=>(b.store[k]||0)<d.input[k]*2)
    if(demand)for(const k in d.input)requests[k]=(requests[k]||0)+1
    if(demand||Object.keys(b.out).some(k=>b.out[k]&&space[k]))list.push({b,demand})
  }
  list.sort((a,b)=>(a.b.last||0)-(b.b.last||0))
  let cursor=0,remaining=g.orders.length
  while(g.workers.length<this.crews){
    let mode=sky>0?'sky':golems>0?'golem':this.cart?'cart':'walk'
    let cap=({sky:42,golem:36,cart:24,walk:12}[mode])*(g.tech.trade?2:1)
    let order=remaining-- > 0?g.orders.shift():null
    while(!order&&cursor<list.length){
      const {b,demand}=list[cursor++],d=B[b.id]
      if(mode!=='sky'&&!this.pathTo(b.x,b.y).length)continue
      const shortfall=demand?this.targetOrCapacity(b)-expected[d.out]:0
      let cargo={}
      if(shortfall>0&&contains(available,d.input)){
        const size=Object.values(d.input).reduce((a,n)=>a+n,0)
        const qty=this.yieldOf(b)
        const batches=shortfall>qty&&size*2<=cap&&Object.keys(d.input).every(k=>
          requests[k]===1&&available[k]>=2*d.input[k]&&!b.store[k])?2:1
        for(let k in d.input)cargo[k]=d.input[k]*batches
        transfer(g.stock,cargo,-1)
        transfer(available,cargo,-1)
        transfer(expected,cargo,-1)
        expected[d.out]+=qty*batches
      }else if(shortfall>0&&!contains(b.store,d.input)&&contains(expected,d.input)){
        // Let an older, larger order accumulate its last ingredient across
        // small deliveries. This only holds that ingredient for this pass
        // when the rest is already paid for and on the way.
        for(const k in d.input)if(available[k]<d.input[k])available[k]=0
      }
      const collect=this.loadOutput(b,space,cap)
      if(!Object.keys(cargo).length&&!collect)continue
      b.last=g.time;order={type:'haul',num:b.num,cargo}
    }
    if(!order)break
    const b=this.byId.get(order.num)||order
    if(!inside(b.x,b.y)||!Number.isInteger(b.x)||!Number.isInteger(b.y)){this.unload(order.cargo,false);continue}
    const path=this.pathTo(b.x,b.y,mode==='sky')
    if(!path.length){g.orders.push(order);continue}
    if(path.length===1){this.unload(order.cargo,true);continue}
    if(mode==='sky')sky--
    if(mode==='golem')golems--
    g.workers.push({...order,x:path[0].x,y:path[0].y,destination:{x:b.x,y:b.y},mode,cap,path,step:1,back:false,walked:0})
  }
 }
 freight(dt){
  const g=this.g
  if(!g.workers.length)return
  if(!this.route)this.makeRoute()
  let space
  g.workers=g.workers.filter(w=>{
   if(w.rest>0){w.rest-=dt;return true}
   if(w.stranded){
     const p=homeward(this.field,w)
     if(!p.length)return true
     if(!w.back)w.retry=true
     w.path=p;w.back=true;w.step=1;delete w.stranded
   }
   let remain=dt
   while(w.step<w.path.length){
     const a=w.path[w.step-1],dest=w.path[w.step]
     let leg=dist(w,dest)
     const speed=speedAt(this,w,a,dest)
     if(w.mode!=='sky'){
       const jump=leg>1.5&&(a.warp||dest.warp)
       const gate=jump?(a.warp?a:dest):null
       const portal=gate&&this.at.get(index(gate.x,gate.y))
       if(obstructed(this.field,dest)||jump&&(!portal||portal.id!=='portal'||portal.off||portal.plan||!portal.ok)){
         // A newly built wall or a disabled gate interrupted this trip.
         const path=homeward(this.field,w)
         if(!path.length){w.stranded=w.destination||{x:w.x,y:w.y};return true}
         if(!w.back)w.retry=true
         w.path=path;w.back=true;w.step=1
         return true
       }
       if(jump)leg=0
     }
     w.walked=(w.walked||0)+Math.min(leg,remain*speed)
     if(leg>remain*speed){
       w.x+=(dest.x-w.x)/leg*remain*speed;w.y+=(dest.y-w.y)/leg*remain*speed
       return true
     }
     remain-=leg/speed
     w.x=dest.x;w.y=dest.y;w.step++
   }
   if(w.back){
     if(w.retry&&w.type!=='return'&&(w.num==null||this.byId.has(w.num))){
       g.orders.unshift({type:w.type,num:w.num,...w.destination,cargo:w.cargo})
       return false
     }
     if(w.type!=='return'&&g.time>=(this.nextReceipt||0)){
       const id=Object.keys(w.cargo).find(k=>w.cargo[k]>0&&g.stock[k]<this.storage)
       if(id){
         this.fx.push({x:-.58,y:1.44,k:'delivery',id,n:Math.min(w.cargo[id],this.storage-g.stock[id]),ttl:1.5})
         this.nextReceipt=g.time+3
       }
     }
     this.unload(w.cargo,w.type!=='return');w.cargo={}
     return false
   }
   const b=this.byId.get(w.num)
   if(w.type==='upgrade'&&b){
     w.labor=(w.labor??upgradeSeconds)-dt
     if(w.labor>0)return true
   }
   if(w.type==='build'&&b){this.finish(b);w.cargo={}}
   if(w.type==='repair'&&b){
     b.hp=B[b.id].hp*b.level;b.repairing=false;w.cargo={}
   }
   if(w.type==='upgrade'&&b){
     b.level++;b.hp=B[b.id].hp*b.level;b.upgrading=false;this.rebuild()
     this.fx.push({x:b.x,y:b.y,id:b.id,num:b.num,level:b.level,k:'upgrade',ttl:2.4})
     w.cargo={}
   }
   if(w.type==='haul'&&b){
     transfer(b.store,w.cargo);w.cargo={}
     space??=this.room()
     this.loadOutput(b,space,w.cap,w.cargo)
   }
   if(w.path.length===1){this.unload(w.cargo,true);return false}
   w.back=true;w.path.reverse();w.step=1;w.rest=.65
   return true
  })
 }
 recruit(id){
   let g=this.g
   if(!heroes[id]||g.heroes.some(h=>h.id===id)||!contains(g.stock,heroes[id].cost))return
   transfer(g.stock,heroes[id].cost,-1)
   g.heroes.push(heroState(id,this.legacy[id]))
 }
 cast(id,x,y){
  const g=this.g,s=spells[id],point={x,y}
  if(!s||g.lost||g.won||g.spell[id]>0||g.mana<s[2]||!inside(Math.round(x),Math.round(y))||!this.seen[index(Math.round(x),Math.round(y))])return false
  g.mana-=s[2];g.spell[id]=s[3]*(g.tech.ritual?.5:1)
  if(id===0){
    // Keep a falling fireball in the save until it actually hits.
    g.fireball={x,y,at:g.time+.25,damage:160+5*g.wave}
  }else if(id===1){
    this.fx.push({x,y,k:'ice',duration:1.85,ttl:1.85})
    for(const m of g.monsters)if(dist(m,point)<=4)m.freeze=8
  }else{
    const targets=[]
    for(const b of g.builds)if(dist(b,point)<=4){
      const limit=B[b.id].hp*b.level
      if(b.hp<limit&&targets.length<10)targets.push({x:b.x,y:b.y,num:b.num})
      b.hp=Math.min(limit,b.hp+360)
    }
    this.fx.push({x,y,k:'heal',duration:2.25,ttl:2.25,targets})
  }
  return true
 }
 wave(){
   const g=this.g,p=this.wavePortal
   if(g.active||!p||g.lost||g.won)return
   g.wave++;g.active=true
   // Attack cooldowns elapse between invasions, even when combat is asleep.
   if(!g.monsters.length&&!g.shots.length){
     for(let b of g.builds)b.cd=0
     for(let h of g.heroes)h.cd=0
   }
   let w=g.wave,n=5+Math.floor(w*1.55)+Math.floor(w*w*.023),boss=w%10===0||w%25===0
   const open=g.rifts.filter(r=>!r.sealed),catastrophe=w%50===0
   if(catastrophe){
     g.weather=4;g.weatherAt=g.time+85
     this.grid()
   }
   for(let j=0;j<n+(boss?1:0);j++){
     const gate=catastrophe?open[j%open.length]:p
     let kind=j%4===0?[0,0,4,3,2,1,5,2][gate.b]:Math.floor(hash(j,w,g.seed)*Math.min(6,1+Math.floor(w/3)))
     g.spawn.push({b:gate.b,kind:j===n?6:kind,at:g.time+j*Math.min(.7,23/n),boss:j===n})
   }
   this.say(spawnInfo(w)+' · Wave '+w+(catastrophe?' · All open portals and a mana storm!':' from the '+biomes[p.b][0]),'attack')
 }
 spawn({kind,b,boss,hunt,patrol,entry}){
  const g=this.g,p=g.rifts[b],w=g.wave
  let hp=(34+w*5+w*w*.31)*[1,.85,1.2,3.4,.7,1.4,hunt?14:w%25===0?24:10][kind]
  let t=g.uid++,a=hash(t,23,g.seed)*6.28
  let x=p.x+.56*Math.cos(a),y=p.y+.55*Math.sin(a)
  if(entry){
    x=entry.x;y=entry.y
    this.fx.push({x,y,k:'emerge',ttl:.95})
  }else if(kind===5){
    const radius=3+hash(t,24,g.seed)*1.25
    x=Math.cos(a)*radius;y=Math.sin(a)*radius
    if(this.fx.length<160)this.fx.push({x,y,k:'burst',ttl:.24})
  }
  if(boss&&!hunt)this.say(spawnInfo(w)+' approaching from the '+biomes[b][0]+'!','attack')
  g.monsters.push({num:t,kind,b,x,y,hp,max:hp,cd:0,boss,hunt,patrol,
   speed:[.83,.78,.68,.57,1.24,.73,.51][kind]*(b===0?1.15:1)*(1+Math.min(.7,w*.01)),
   damage:(7+w*1.12)*[1,.8,.65,b===3?6:3,1,1.5,5][kind],slow:0,freeze:0})
 }
 canSeal(p){
   if(p.sealed)return 'Region purified'
   if(this.g.lost||this.g.won)return 'Campaign finished'
   if(!this.g.tech.rift)return 'Research Rift walking'
   if(!this.claim[index(p.x,p.y)])return 'Extend your border over the portal'
   if(this.g.active||this.g.monsters.some(m=>m.hunt))return 'Defeat the attackers first'
   if(this.g.mana<60)return 'Requires 60 mana'
   if(!contains(this.g.stock,{enchantedstone:4,spellcomponents:2}))return 'Needs 4 enchanted stone and 2 spell components'
   return ''
 }
 seal(p){
   if(this.canSeal(p))return
   transfer(this.g.stock,{enchantedstone:4,spellcomponents:2},-1)
   this.g.mana-=60;p.sealed=true;this.revision++
   this.say(biomes[p.b][0]+' reclaimed!','success')
 }
 hunt(p){
   if(this.g.lost||this.g.won||!this.g.tech.rift||this.g.hunt>0||!this.claim[index(p.x,p.y)])return
   this.g.hunt=75;this.spawn({kind:6,b:p.b,hunt:true,boss:true})
   this.say('A titan answers the challenge.','attack')
 }
 restore(){
   let g=this.g
   if(!g.lost&&!g.won&&g.stock.worldseed&&this.count===8&&g.tech.world&&!g.monsters.length&&!g.active&&!g.shots.some(s=>s.enemy)){
    g.stock.worldseed--;g.won=true;this.rebuild()
    // No further ticks run after restoration, so record the victory now.
    for(const [i,q] of quests.entries()){
     if(!g.done.includes(i)&&(typeof q[2]==='string'?g.stats[q[2]]:q[2](g)))g.done.push(i)
    }
    this.say('Elderfall is free.','victory')
   }
 }
 fire(source,stats,dt,isHero){
   const g=this.g
   source.cd-=dt
   if(source.cd>1e-6)return
   const radius=stats.range*(g.weather===3?.8:1)+(isHero?source.path[1]*.6:0)
   const hits=(stats.chain||1)+(isHero&&source.path[0]>=3?1:0)
   const slow=isHero&&source.path[1]>=3?Math.max(2,stats.slow||0):stats.slow
   const near=this.nearby(source,radius)
   if(!near.length)return
   // Keep only the best few targets. Account for projectiles already in flight
   // so that a line of archers won't all waste their arrows on one beast.
   const queue=[]
   for(let m of near){
     if(m.hp<=0||stats.trap&&m.kind===4||this.incoming.get(m.num)>=m.hp)continue
     let score=m.x*m.x+m.y*m.y
     if(stats.id==='sentinel')score=-m.hp
     else if(stats.blast)score-=Math.min(6,this.crowd.get(this.cell(m)).count)*2
     let pos=queue.length
     while(pos>0&&score<queue[pos-1].score)pos--
     if(pos<hits){
       queue.splice(pos,0,{m,score})
       if(queue.length>hits)queue.pop()
     }
   }
   if(!queue.length)return
   const dmg=stats.damage*(isHero?1+(source.level-1)*.14+source.path[0]*.22+source.gear*.38:source.level*(stats.id==='arrow'&&g.tech.runes?1.6:1)*(1+.04*this.roles[6]))
   // The release frame is shared by the animated pose and the projectile.
   const release=isHero?[.23,.20,.26][source.id]:0
   if(isHero){
     const target=queue[0].m
     source.swing={time:g.time,release,yaw:Math.atan2(target.x-source.x,target.y-source.y)}
   }
   let origin=source,delay=isHero?release+dt:0
   for(let {m} of queue){
     g.shots.push({x:origin.x,y:origin.y,tx:m.x,ty:m.y,num:m.num,dmg,hero:isHero?source.id:undefined,
       ox:origin.x,oy:origin.y,relay:origin!==source,victim:m.kind,level:source.level,
       slow,blast:stats.blast,kind:stats.id||'hero',magic:isHero?source.id===0:!!stats.power,delay})
     this.reserveDamage(m,stats.id,dmg)
     if(stats.chain&&!isHero){
       delay+=Math.max(.04,dist(origin,m)/26)
       origin=m
     }
   }
   source.cd=stats.delay
 }
 damageAfterArmor(m,kind,dmg){
   return dmg*(m.boss&&kind!=='sentinel'?.85:1)
 }
 reserveDamage(m,kind,dmg){
   this.incoming.set(m.num,(this.incoming.get(m.num)||0)+this.damageAfterArmor(m,kind,dmg))
 }
 nearby(p,r){
   let result=[]
   for(let x=Math.floor((p.x-r)/4);x<=Math.floor((p.x+r)/4);x++)for(let y=Math.floor((p.y-r)/4);y<=Math.floor((p.y+r)/4);y++){
     const list=this.bins.get(x+y*100)
     if(list)for(let m of list)if((p.x-m.x)**2+(p.y-m.y)**2<=r*r)result.push(m)
   }
   return result
 }
 // Half-tile cells separate crowds in constant work per enemy. Ground units
 // and flyers each have their own layer so flying over a mob doesn't scatter it.
 cell(m){
   return Math.floor(m.x*2)+Math.floor(m.y*2)*256+(m.kind===4?65536:0)
 }
 approach(p){
   this.assaultMap=attackField(this,this.assaultMap)
   return preview(this.assaultMap,p)
 }
 steer(m,k){
   // Commit to one waypoint, even when a wall is built or destroyed mid-step.
   // If repeatedly moving the opening would lure an enemy in a circle, it
   // switches to a direct siege after spending its detour allowance.
   if(m.steps==null){
     m.steps=Math.ceil(Math.hypot(m.x,m.y)*1.55)+5
     m.lane=(hash(m.num,97,this.g.seed)-.5)*.32
   }else if(m.steps<=0||m.waypoint<0)return
   else{
     const dx=m.x-(m.waypoint%W-R),dy=m.y-(Math.floor(m.waypoint/W)-R)
     if(dx*dx+dy*dy>.25*.25)return
     k=m.waypoint
   }
   m.waypoint=this.assaultMap.next[k]
   m.corner=this.assaultMap.corner[k]
   m.steps--
 }
 march(m,dt,slowed){
   let speed=m.speed*(slowed?.32:1)
   const cell=this.cell(m)
   let px=0,py=0
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
     const group=this.crowd.get(cell+i+j*256)
     if(!group)continue
     const dx=m.x-group.x/group.count,dy=m.y-group.y/group.count,d2=dx*dx+dy*dy
     if(d2<.25&&d2>1e-8){
       const force=.5/Math.sqrt(d2)-1
       px+=dx*force;py+=dy*force
     }
   }
   let dx=m.x,dy=m.y
   if(m.kind!==4){
     const k=index(Math.round(m.x),Math.round(m.y))
     if(this.map.ground[k]&&!this.g.roads[k])speed*=.42
     if(m.steps>0&&m.waypoint>=0){
       dx-=m.waypoint%W-R
       dy-=Math.floor(m.waypoint/W)-R
       // Vary the line through each tile slightly to leave the formation room.
       dx-=m.lane;dy+=m.lane
     }
   }
   const l=Math.max(.01,Math.hypot(dx,dy)),ux=dx/l,uy=dy/l
   const side=clamp((py*ux-px*uy)*2.7,-.85,.85)
   const forward=1-clamp((px*ux+py*uy)*1.6,0,.55)
   m.x-=speed*dt*(ux*forward+uy*side)
   m.y-=speed*dt*(uy*forward-ux*side)
 }
 hitBuilding(b,damage){
   if(!b||b.hp<=0)return
   const g=this.g
   b.hp=Math.max(0,b.hp-damage*(g.weather===5?1.4:1)*(g.tech.bio6?.75:1))
   if(this.fx.length<160)this.fx.push({x:b.x,y:b.y,k:'hurt',ttl:.25})
   if(b.hp===0&&b!==this.hub){
     this.say(B[b.id].name+' destroyed!','attack')
     this.remove(b,false)
   }
 }
 shotImpact(s){
   if(this.fx.length>=160)return
   const {tx:x,ty:y,kind,blast,magic,enemy,ox,oy,relay,level,victim,hero}=s
   this.fx.push({x,y,k:blast?'burst':'hit',ttl:magic?.45:.24,kind,blast,magic,enemy,ox,oy,relay,level,victim,hero})
 }
 resolveShot(s,dt,targets){
   if(s.delay>0&&(s.delay-=dt)>0)return true
   const m=s.enemy?null:targets.get(s.num)
   if(m){s.tx=m.x;s.ty=m.y}
   const dx=s.tx-s.x,dy=s.ty-s.y,l=Math.hypot(dx,dy)
   const speed=s.enemy?6:s.kind==='beam'||s.kind==='spire'||s.kind==='storm'?26:11
   if(l>dt*speed){s.x+=dt*speed*dx/l;s.y+=dt*speed*dy/l;return true}
   if(s.enemy){
     this.hitBuilding(this.byId.get(s.num),s.dmg)
     if(s.magic)this.shotImpact(s)
     return false
   }
   const victims=s.blast?this.nearby({x:s.tx,y:s.ty},s.blast):m?[m]:[]
   for(const v of victims){
     if(v.hp<=0||v.kind===4&&B[s.kind]?.trap)continue
     v.hp-=this.damageAfterArmor(v,s.kind,s.dmg)
     if(v.hp<=0&&s.hero!=null)v.slayer=s.hero
     if(s.slow)v.slow=Math.max(v.slow,s.slow)
     if(s.kind==='ice')v.freeze=Math.max(v.freeze,1)
     if((s.kind==='gravity'||s.kind==='tree')&&!(v.rootImmune>this.g.time)){
       v.root=v.boss?1:s.slow
       v.rootImmune=this.g.time+v.root+2
     }
     if(s.kind==='necro'&&this.hub.hp>0)this.hub.hp=Math.min(B.nexus.hp*this.hub.level,this.hub.hp+10)
   }
   if(victims.length)this.shotImpact(s)
   return false
 }
 defeat(m){
   const g=this.g
   g.kills++
   for(let h of g.heroes)if(dist(m,h)<9||m.slayer===h.id||m.boss){
     h.xp+=m.boss?45:5
     while(h.xp>=h.level*40){
       h.xp-=h.level*40;h.level++
       this.say(heroes[h.id].name+' reached level '+h.level,'success')
     }
   }
   if(m.boss){
     const cargo={divinesparks:m.hunt?2:3,ancientrelics:2}
     g.orders.unshift({type:'salvage',x:Math.round(m.x),y:Math.round(m.y),cargo})
     this.say((m.hunt||g.wave%25===0?'Titan':'Siege captain')+' slain. Porters will recover divine sparks.','success')
   }
 }
 battleMap(){
   if(this.battleRevision===this.revision)return
   this.battleRevision=this.revision
   this.blockers=new Map()
   this.slows=new Map()
   // Cache potential targets by tile. Structures in range rarely change
   // compared with the frequency at which the horde advances.
   for(const b of this.g.builds){
     const d=B[b.id]
     if(b.plan||d.trap||d.road)continue
     const radius=Math.max(3,Math.ceil(d.aura||0))
     for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){
       const k=index(b.x+x,b.y+y)
       if(x*x+y*y<=15){
         if(!this.blockers.has(k))this.blockers.set(k,[])
         this.blockers.get(k).push(b)
       }
       if(d.aura&&!b.off&&x*x+y*y<=(d.aura+.71)**2){
         if(!this.slows.has(k))this.slows.set(k,[])
         this.slows.get(k).push(b)
       }
     }
   }
 }
 act(m,dt){
   const g=this.g
   if(m.hp<=0){this.defeat(m);return false}
   m.cd-=dt;m.slow-=dt;m.freeze-=dt
   if(m.root>0)m.root-=dt
   if(m.freeze>0)return true
   if(m.kind===2&&!(m.nextHeal>g.time)){
     m.nextHeal=g.time+3.5
     // An ally can benefit from only one shaman per pulse.
     for(const v of this.nearby(m,3)){
       if(v.hp<=0||v.hp>=v.max||v.healedUntil>g.time)continue
       v.hp=Math.min(v.max,v.hp+v.max*.09)
       v.healedUntil=g.time+3.4
     }
   }
   const k=index(Math.round(m.x),Math.round(m.y))
   const ranged=m.kind===1||m.kind===2,reach=ranged?2.9:m.boss?1.18:.91
   let aim=null,best=reach*reach
   const structures=this.blockers.get(k)
   if(m.kind===4){
     if(m.x*m.x+m.y*m.y<=best)aim=this.hub
   }else{
     this.steer(m,k)
   }
   if(m.kind!==4&&structures){
     for(const b of structures){
       if(b.hp<=0)continue
       const d2=(m.x-b.x)**2+(m.y-b.y)**2
       // Melee troops can skirt a lone corner. Siege and ranged units still
       // engage on sight, and a closed wall always forces a breach.
       if(!ranged&&!m.boss&&m.kind!==3&&(b.id==='wall'||b.id==='gate')&&
          m.steps>0&&!m.corner&&d2>.52*.52&&index(b.x,b.y)!==m.waypoint)continue
       if(d2<=best){best=d2;aim=b}
     }
   }
   if(aim){
     if(m.cd<=0){
       m.cd=1.12
       const release=[.18,.26,.23,.35,.19,.17,.39][m.kind]
       m.swing={time:g.time,release,yaw:Math.atan2(aim.x-m.x,aim.y-m.y)}
       if(ranged){
         g.shots.push({x:m.x,y:m.y,ox:m.x,oy:m.y,tx:aim.x,ty:aim.y,num:aim.num,dmg:m.damage,
           kind:m.kind===1?'hunter':'shaman',enemy:true,magic:m.kind===2,delay:release})
       }else m.contact=aim.num
     }
     if(m.contact!=null&&g.time>=m.swing.time+m.swing.release){
       if(m.contact===aim.num){
         this.hitBuilding(aim,m.damage)
         if(m.boss){
           if(this.fx.length<160)this.fx.push({x:m.x,y:m.y,k:'burst',ttl:.24})
           for(const b of structures)if(b!==aim&&dist(m,b)<1.8)this.hitBuilding(b,m.damage*.35)
         }
       }
       m.contact=null
     }
   }else if(!(m.root>0)){
     m.contact=null
     const slowed=m.slow>0||this.slows.get(k)?.some(b=>b.hp>0&&b.ok&&dist(b,m)<B[b.id].aura)
     const x=m.x,y=m.y
     this.march(m,dt,slowed)
     m.walked=(m.walked||0)+Math.hypot(m.x-x,m.y-y)
     if(m.b===1)m.hp=Math.min(m.max,m.hp+dt*1.6)
   }
   return true
 }
 combat(dt){
   const g=this.g
   this.battleMap()
   this.assaultMap=attackField(this,this.assaultMap)
   this.bins=new Map()
   this.crowd=new Map()
   this.incoming=new Map()
   const targets=new Map()
   for(let m of g.monsters){
     const k=Math.floor(m.x/4)+100*Math.floor(m.y/4)
     if(!this.bins.has(k))this.bins.set(k,[])
     this.bins.get(k).push(m);targets.set(m.num,m)
     const cell=this.cell(m)
     if(!this.crowd.has(cell))this.crowd.set(cell,{count:0,x:0,y:0})
     const group=this.crowd.get(cell)
     group.count++;group.x+=m.x;group.y+=m.y
   }
   for(const s of g.shots){
     const m=targets.get(s.num)
     if(m&&!s.enemy)this.reserveDamage(m,s.kind,s.dmg)
   }
   for(let b of g.builds)if(B[b.id].damage&&b.ok&&!b.off&&!b.plan)this.fire(b,B[b.id],dt,false)
   for(let h of g.heroes)this.fire(h,heroes[h.id],dt,true)
   g.shots=g.shots.filter(s=>this.resolveShot(s,dt,targets))
   g.monsters=g.monsters.filter(m=>this.act(m,dt))
   if(this.hub.hp<=0){g.lost=true;this.say('The Nexus has fallen.','defeat')}
 }
 tick(dt){
   let g=this.g
   if(g.lost||g.won)return
   const old=g.time;g.time+=dt
   const second=Math.floor(g.time)!==Math.floor(old)
   if(g.time>=g.weatherAt){
    g.weather=(g.weather+1)%weather.length;g.weatherAt=g.time+85;this.say(weather[g.weather][0]+' · '+weather[g.weather][2])
   }
   if(second){
    this.grid(1)
    const hunger=g.stock.food<=0
    g.happy=clamp(g.happy+(hunger?-4:g.people>this.beds?-2:1),0,g.tech.court?100:90)
    g.foodClock+=g.people/42
    if(g.foodClock>=1){let eaten=Math.floor(g.foodClock);g.stock.food=Math.max(0,g.stock.food-eaten);g.foodClock-=eaten}
    if(g.people<this.beds&&g.stock.food>g.people*2&&++g.growth>=18){g.people++;g.growth=0}
    if(g.people>this.beds&&Math.floor(g.time)%15===0)g.people--
    if(g.time>200&&!g.active&&Math.floor(g.time)%60===0){
     const p=g.rifts.find(p=>!p.sealed&&this.seen[index(p.x,p.y)]&&!this.claim[index(p.x,p.y)])
     if(p)this.spawn({kind:0,b:p.b,patrol:true})
    }
    for(let [i,q] of quests.entries())if(!g.done.includes(i)&&(typeof q[2]==='string'?g.stats[q[2]]:q[2](g))){
      g.done.push(i);transfer(g.stock,{wood:15,stone:10});this.say(q[0]+' · +15 wood, +10 stone','success')
    }
   }
   if(g.study){
     g.study.left-=dt*this.science
     if(g.study.left<=0){
       g.tech[g.study.id]=true;this.say(tech[g.study.id].name+' researched','success')
       g.study=null;this.rebuild()
     }
   }
   this.produce(dt)
   if(Math.floor(old*4)!==Math.floor(g.time*4))this.dispatch()
   this.freight(dt)
   for(const h of g.heroes)if(h.x!==h.tx||h.y!==h.ty){
     const x=h.x,y=h.y
     advanceHero(this,h,dt)
     h.walked=(h.walked||0)+Math.hypot(h.x-x,h.y-y)
   }
   g.spell=g.spell.map(t=>Math.max(0,t-dt));g.hunt=Math.max(0,g.hunt-dt)
   if(!g.active&&this.wavePortal&&(g.wait-=dt)<=0)this.wave()
   // Two scouts slip through on the eastern road before the first full wave.
   // Crossing these times once also works when resuming a save between scouts.
   if(!g.wave&&old<scouts.at(-1).time&&!g.rifts[0].sealed){
     for(const scout of scouts)if(old<scout.time&&scout.time<=g.time&&g.monsters.every(m=>m.patrol)){
       const road=g.roads[index(3,0)]&&g.roads[index(4,0)]
       this.spawn({kind:0,b:0,patrol:true,entry:road?scout:null})
     }
   }
   while(g.spawn.length&&g.spawn[0].at<=g.time)this.spawn(g.spawn.shift())
   if(g.fireball&&g.time+1e-8>=g.fireball.at){
     const hit=g.fireball
     for(const m of g.monsters)if(dist(m,hit)<=3)m.hp-=hit.damage
     this.fx.push({x:hit.x,y:hit.y,k:'fire',duration:1.55,ttl:1.55+dt})
     delete g.fireball
   }
   if(g.monsters.length||g.shots.length)this.combat(dt)
   if(g.active&&!g.monsters.length&&!g.spawn.length&&!g.shots.some(s=>s.enemy)&&!g.lost){
     g.active=false;g.waves++;g.wait=Math.max(55,98-g.wave)
     this.hub.hp=Math.min(B.nexus.hp,this.hub.hp+125)
     this.say('Wave '+g.wave+' repelled · The Nexus recovers 125 health.','success')
   }
   this.fx=this.fx.filter(f=>(f.ttl-=dt)>0)
 }
}
