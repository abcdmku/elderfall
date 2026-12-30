import {B,names,materials,biomes,tech,jobs} from './catalog.js'
import {miniature,structureIcon} from './miniatures.js'
import {bar,btn,find,fixed,goods,heading,link,manifest,material,row,section,title} from './panel-kit.js'

const sites=Object.values(B)
const locate=b=>btn('site:'+b.num,'Locate','pd-link')
const place=id=>btn('build:'+id,'Build '+B[id].name,'pd-link sp-place')
const note=text=>`<small>${text}</small>`
const warning=text=>`<span class="sp-alert">${text}</span>`
const ratio=(n,max)=>`${n} <span>/ ${max}</span>`
const metric=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`
const summary=(art,label,n,max,details)=>`<div class="sp-summary">${art}<dl>
  <div class="sp-lead"><dt>${label}</dt><dd>${ratio(n,max)}${bar(n,max)}</dd></div>
  ${details}</dl></div>`
const line=(art,label,description,action='')=>`<div class="sp-line">${art}<div><b>${label}</b>${description&&note(description)}</div>${action}</div>`

// Gather and salvage orders record their cargo before a crew reaches the site.
// Outbound construction costs have already been paid and won't refill storage.
const collecting=o=>o.type==='gather'||o.type==='salvage'
function movement(sim,k){
  const {g}=sim
  let ready=0,inbound=0
  for(const b of g.builds)if(b!==sim.hub)ready+=b.out[k]||0
  for(const o of g.orders)if(collecting(o))ready+=o.cargo[k]||0
  for(const w of g.workers){
    if(w.back&&!w.retry)inbound+=w.cargo[k]||0
    else if(collecting(w))ready+=w.cargo[k]||0
  }
  return {ready,inbound}
}

function stockStatus(sim,k){
  const {g}=sim,{ready,inbound}=movement(sim,k)
  if(sim.hub.out[k])return metric('Nexus overflow',warning(sim.hub.out[k]+' held'))
  if(g.stock[k]>=sim.storage)return metric('Storage',warning('Full'))
  if(ready||inbound){
    const amount=n=>n?`<span class="sp-ready">${n}</span>`:'0'
    return metric('For pickup',amount(ready))+metric('To Nexus',amount(inbound))
  }
  const producers=g.builds.filter(b=>sim.output(b)===k)
  if(!producers.length){
    const source=sites.find(d=>d.out===k||d.extra===k)
    const action=source&&(!source.need||g.tech[source.need])?place(source.id):btn('material:'+k,'View sources','pd-link')
    return metric('No production',action)
  }
  const running=producers.find(b=>!b.plan&&!b.off&&b.ok)||producers[0]
  const status=sim.productionStatus(running)
  if(!status.startsWith('Gathering '))return metric(B[running.id].name,status)
  const rate=producers.reduce((sum,b)=>{
    const d=B[b.id]
    if(b.plan||b.off||!b.ok||d.input||b.out[k]>=sim.yieldOf(b)*6)return sum
    const rain=b.id==='farm'&&g.weather===1?1.5:1
    return sum+sim.yieldOf(b)*(1+(b.level-1)*.6)*rain*sim.efficiency/d.sec
  },0)
  return metric(k==='food'?'Harvest / min':'Output / min','+'+fixed(rate*60))+
    (k==='food'?metric('Eaten / min','−'+fixed(g.people*60/42)):'')
}

function citizens(sim,brief=false){
  const {g}=sim
  const shortage=sim.required-g.people
  const homes=g.people>sim.beds?warning('Overcrowded'):g.people===sim.beds?warning('Housing full'):'Housing'
  return summary(miniature('people'),brief?homes:'Beds used',g.people,sim.beds,
    (shortage>0?metric('Jobs open',warning(shortage)):metric('Free workers',sim.free))+
    metric('Happiness',g.happy+'%'))
}

function power(sim){
  return summary(miniature('mana'),'Spell mana',Math.floor(sim.g.mana),100,
    metric('Supply',fixed(sim.supply))+metric('Demand',fixed(sim.demand))+
    metric('Offline',sim.outage?warning(sim.outage):0))
}

export function counter(sim,k){
  const details=btn('more','Details','pd-link')
  if(k==='people')return title('Citizens',(sim.g.people>=sim.beds?place('house'):'')+details)+citizens(sim,true)
  if(k==='mana'){
    const outage=sim.outage&&sim.live.find(b=>!b.ok)
    return title('Mana Grid',(outage?btn('site:'+outage.num,'Locate','pd-link sp-fault'):'')+details)+power(sim)
  }
  return title(names[k],link('freight','Deliveries')+btn('more','All stock','pd-link'))+
    summary(miniature(k),'In storage',sim.g.stock[k],sim.storage,stockStatus(sim,k))
}

export function recipe(sim,k){
  const {g}=sim,region=biomes.findIndex(b=>b[2]===k)
  const sources=sites.filter(d=>d.out===k||d.extra===k)
  if(region>=0)sources.push(B.camp)
  const rows=sources.map(d=>{
    const camp=d.id==='camp'
    const source=camp?{...g.rifts[region],id:'camp'}:d
    const qty=k===d.extra?(g.tech.bio0?6:3):sim.yieldOf(source)
    const existing=g.builds.find(b=>b.id===d.id&&(!camp||sim.output(b)===k))
    const where=camp?find(g.rifts[region],biomes[region][0]):d.node?'Near '+goods(d.node):d.river?'Riverbank':'Open ground'
    const cost=d.input?Object.entries(d.input).map(([id,n])=>{
      const short=g.stock[id]<n
      return material(id,(short?g.stock[id]+'/':'')+n+' '+names[id],short?'pd-link pd-low':'pd-link')
    }).join(''):where
    const unlocked=!d.need||g.tech[d.need]
    const action=existing?locate(existing):unlocked?btn('build:'+d.id,'Build','pd-link sp-place'):
      btn('open:tech:'+d.need,'Research '+heading(tech[d.need].name),'pd-link sp-place sp-study')
    return `<div class="sp-source">${line(structureIcon(d.id),d.name,qty+' per batch',action)}
      <div class="sp-inputs">${cost}</div></div>`
  })
  if(k==='divinesparks')rows.push(row('Titan hunts and wave bosses',g.tech.rift?link('rifts','Portals'):link('tech:rift','Rift Walking')))
  const products=sites.filter(d=>d.input?.[k]).map(d=>material(d.out))
  const {ready,inbound}=movement(sim,k)
  const transit=[ready&&ready+' for pickup',inbound&&inbound+' to Nexus',sim.hub.out[k]&&warning(sim.hub.out[k]+' held at Nexus')].filter(Boolean)
  return `<div class="pd-detail sp-detail">
    ${section(goods(k),ratio(g.stock[k],sim.storage))}
    ${transit.length?row(transit.join(' · '),link('freight','Deliveries')):''}
    ${rows.join('')}
    ${products.length?'<div class="sp-uses"><small>Used in</small>'+products.join('')+'</div>':''}
    </div>`
}

const tiers=materials.map(tier=>tier.map(n=>n.toLowerCase().replaceAll(' ','')))
export function inventory(sim,st){
  return tiers.map((keys,i)=>{
    const items=keys.map(k=>{
      const n=sim.g.stock[k],full=n>=sim.storage
      const cls=st.material===k?'pd-on':full?'pd-low':n?'':'pd-empty'
      const value=full?warning(n+' · Full'):n
      return btn('material:'+k,`${miniature(k)}<span>${names[k]}<b>${value}</b></span>`,cls)
    })
    // Show the selected recipe directly below its pair instead of the entire tier.
    const selected=keys.indexOf(st.material)
    const grid=parts=>parts.length?`<div class="pd-store sp-store">${parts.join('')}</div>`:''
    const tier=section('Tier '+(i+1)+' of '+tiers.length,'Stock &amp; recipes')
    if(selected<0)return tier+grid(items)
    const split=selected-selected%2+2
    return tier+grid(items.slice(0,split))+recipe(sim,st.material)+grid(items.slice(split))
  }).join('')
}

export function population(sim){
  const {g}=sim,missing=g.people*2+1-g.stock.food
  const homes=sim.beds<=g.people
  const growth=homes?g.people>sim.beds?warning('Overcrowded'):'Housing full':missing>0?'Waiting for food':'Next arrival in '+Math.ceil(18-g.growth)+'s'
  const reason=homes?'Room for '+B.house.beds+' per Cottage':missing>0?missing+' more Food needed':'Room for '+(sim.beds-g.people)+' more'
  return line(structureIcon(homes?'house':'farm'),growth,reason,homes?place('house'):'')+
    citizens(sim)+
    line(miniature('food'),g.stock.food+' Food',g.stock.food?fixed(g.people*60/42)+' consumed per minute':warning('Hunger is lowering happiness'),btn('material:food','Sources','pd-link'))+
    section('Workforce',Math.round(sim.efficiency*100)+'% productivity')+
    (sim.required>g.people?note(warning('Labor shortage slows production and research.')):'')+
    row('Jobs required',sim.required)+jobs.map((job,i)=>sim.roles[i]?row(job+(i===0&&sim.free?' · '+(sim.free-sim.roles[6])+' unassigned':''),sim.roles[i]):'').join('')+
    (g.tech.court?row('Knight bonus','+'+sim.roles[6]*4+'% tower damage'):row('Unlock knights',link('tech:court','Royal Council')))
}

export function mana(sim){
  const without=sim.live.filter(b=>!b.ok)
  const outages=without.map(b=>line(structureIcon(b.id),B[b.id].name,
    b.relay?warning('Local supply too low'):warning('Disconnected')+' · Conduit reach '+B.wire.link+' tiles',locate(b)))
  const fixes=[without.some(b=>!b.relay)&&place('wire'),without.some(b=>b.relay)&&place('well')].filter(Boolean)
  const grids=[...sim.networks.values()].map((n,i)=>{
    const charge=n.bats.reduce((sum,b)=>sum+b.charge,0)
    const reserve=n.bats.length?fixed(charge)+' / '+n.bats.length*B.battery.reserve+' reserve':''
    const status=n.in<n.out?(n.users.every(b=>b.ok)?'Drawing on reserves':warning('Overloaded')):''
    const storm=n.stable?'Storm shield':sim.g.weather===4?warning('Storm −45%'):''
    const detail=[n.users.length+' connected consumer'+(n.users.length===1?'':'s'),status,reserve,storm].filter(Boolean).join(' · ')
    return row(`<b>Grid ${i+1}</b> · ${fixed(n.in)} supply · ${fixed(n.out)} demand${note(detail)}`,n.users.length?find(n.users[0]):'')
  })
  return (outages.length?outages[0]+'<div class="sp-fixes">'+fixes.join('')+'</div>':'')+
    power(sim)+outages.slice(1).join('')+section('Local grids')+grids.join('')
}

const modes={walk:'Porter',golem:'Golem',cart:'Cart',sky:'Skyship'}
const tasks={build:'Construction',upgrade:'Upgrade',salvage:'Salvage',gather:'Gathering',repair:'Repairs',haul:'Pickup'}
function trip(sim,w){
  const b=sim.byId.get(w.num),cargo=manifest(w.cargo)
  const task=w.type==='haul'&&cargo?'Delivery':tasks[w.type]
  const status=w.stranded?warning('Route blocked'):w.retry?'Returning to retry':w.back?'Returning to Nexus':task
  const source=b?B[b.id].name:modes[w.mode]||task
  const art=b?structureIcon(b.id):miniature(Object.keys(w.cargo)[0])||structureIcon('cart')
  const action=w.mode?find(w):b?locate(b):find(w)
  const detail=[w.mode&&b&&modes[w.mode],status!==source&&status].filter(Boolean)
  const pickup=b&&w.type==='haul'&&!w.back&&manifest(b.out)
  const load=cargo||pickup
  if(!w.mode&&b)return line(art,source+' · '+task,load,action)
  return line(art,source,detail.join(' · ')+(load?'<span class="sp-cargo">'+load+'</span>':''),action)
}

export function freight(sim){
  const {g}=sim,assigned=new Set(g.workers.filter(w=>!w.back&&w.type==='haul').map(w=>w.num))
  const room=sim.room()
  const waiting=sim.live.filter(b=>b!==sim.hub&&!assigned.has(b.num)&&Object.values(b.out).some(v=>v>0))
  const pickup=waiting.map(b=>{
    const blocked=!b.ok?'No power':!Object.keys(b.out).some(k=>b.out[k]&&room[k])?'Storage full':''
    return line(structureIcon(b.id),B[b.id].name,manifest(b.out)+(blocked?' · '+warning(blocked):''),locate(b))
  })
  const upgrade=['work','automation','flight'].find(id=>!g.tech[id])
  const fleet=[sim.golems&&sim.golems+' golems',sim.sky&&sim.sky+' skyships'].filter(Boolean)
  const first=g.orders[0],target=first&&(sim.byId.get(first.num)||first)
  const idle=!g.workers.length&&target?(sim.sky||sim.pathTo(target.x,target.y).length?'Awaiting dispatch':warning('Route blocked')):''
  return '<div class="sp-freight">'+summary(structureIcon('cart'),'Crews busy',g.workers.length,sim.crews,metric('Queued',g.orders.length)+metric('Pickup sites',waiting.length))+
    (g.workers.length?section('Active crews')+g.workers.map(w=>trip(sim,w)).join(''):'')+
    (g.orders.length?section('Queued orders',idle)+g.orders.map(o=>trip(sim,o)).join(''):'')+
    (pickup.length?section('Awaiting pickup')+pickup.join(''):'')+
    (!g.workers.length&&!g.orders.length&&!pickup.length?'<p>No pending deliveries</p>':'')+
    (fleet.length?row('Fleet',fleet.join(' · ')):'')+
    (upgrade?row('Unlock '+({work:'carts',automation:'golems',flight:'skyships'})[upgrade],link('tech:'+upgrade,heading(tech[upgrade].name))):'')+'</div>'
}
