import { B, biomes, heroes, names, tech } from './catalog.js'
import { contains } from './game.js'
import { index, inside } from './world.js'
import { workProgress } from './freight.js'
import { action as panelAction } from './panels.js'
import { symbol } from './symbols.js'

const two = n => Math.round(n * 100) / 100
const tiles = n => two(n)+(two(n)===1?' tile':' tiles')
const text = message => '<p>'+message+'</p>'
const warn = message => message ? '<p class="ix-warn">'+message+'</p>' : ''
const row = (label,value) => '<div class="ix-row"><span>'+label+'</span><strong>'+value+'</strong></div>'
const group = html => '<div class="ix-group">'+html+'</div>'
const attr = value => value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const button = (cmd,label,style='',locked=false,description='') =>
  '<button class="'+style+'" data-cmd="i:'+cmd+'"'+(locked?' disabled':'')+
  (description?' aria-label="'+attr(description)+'" title="'+attr(description)+'"':'')+'>'+label+'</button>'
const close = '<button class="ix-close" aria-label="Close inspector" data-cmd="i:close">×</button>'
let expanded = null
const details = () => '<button class="ix-details" data-cmd="i:details" aria-expanded="'+!!expanded+'">'+(expanded?'Less':'Details')+'</button>'
const head = (art,title,sub) =>
  '<header>'+symbol(art)+'<div><h3>'+title+'</h3><div class="ix-status">'+sub+'</div></div>'+
  (expanded?details():'')+close+'</header><div class="ix-body">'+(expanded?'':details())
const meter = (label,value,total,kind='') =>
  row(label,Math.ceil(value)+' / '+total)+'<div class="ix-meter '+kind+'"><div style="width:'+
    Math.max(0,Math.min(value/total*100,100))+'%"></div></div>'
const amountText = obj => Object.entries(obj).map(([k,n])=>n+' '+names[k]).join(', ')
const amount = obj => Object.keys(obj).filter(k=>obj[k]>0 && names[k]).map(k=>
  '<span class="ix-goods">'+symbol(k)+'<span>'+Number(obj[k])+' '+names[k]+'</span></span>').join(' ')
const maxHealth = b => B[b.id].hp*b.level
const repairCost = b => Math.ceil((maxHealth(b)-b.hp)/25)
const claimed = (sim,p) => sim.claim[index(p.x,p.y)]===1

let confirmation

function price(stock,cost){
  return '<span class="ix-price">'+Object.entries(cost).map(([k,n])=>
    '<span title="'+names[k]+'" aria-label="'+n+' '+names[k]+'" class="'+(stock[k]<n?'ix-warn':'')+'">'+
    symbol(k)+n+'</span>'
  ).join('')+'</span>'
}

// A target counts finished goods, not batches. One step always covers a full recipe.
function stockStep(sim,b,up){
  const size=B[b.id].qty, target=sim.target(b)
  const ceiling=Math.max(size,Math.min(96,Math.floor(sim.storage/size))*size)
  if(target===null)return up?null:ceiling
  if(up)return target>=ceiling?null:Math.min(ceiling,target*2)
  return Math.max(size,Math.floor(target/(2*size))*size)
}

function stockControl(sim,b,d){
  const target=sim.target(b)
  const value=target===null?'Unlimited':String(target)
  return '<div class="ix-stock"><span>Keep in stock</span>'+
    button('less','−','',target!==null&&target<=d.qty,'Lower stock target')+
    '<output aria-label="Stock target">'+value+'</output>'+
    button('more','+','',target===null,'Raise stock target')+'</div>'
}

function cycle(sim,b,d,level){
  const g=sim.g
  const rate=sim.efficiency*(g.tech.automation && d.input ? 1.25 : 1)*(b.id==='farm' && g.weather===1 ? 1.5 : 1)*(1+(level-1)*.6)
  return rate>0 ? two(d.sec/rate) : 0
}

function production(sim,b,d){
  const g=sim.g, key=sim.output(b)
  const output={[key]:sim.yieldOf(b)}
  if(d.extra)output[d.extra]=g.tech.bio0?6:3
  const seconds=cycle(sim,b,d,b.level)
  const interval=seconds?two(seconds)+'s':'Paused'
  const inputs=d.input?'<div>'+amount(d.input)+'</div>':''
  const recipe='<div class="ix-recipe">'+inputs+'<div class="ix-time">'+
    (d.input?'<span aria-hidden="true">→</span>'+interval:seconds?'Every '+interval:'Paused')+'</div><div>'+amount(output)+'</div></div>'
  const progress='<div class="ix-meter ix-cyan"><div style="width:'+Math.min(100,100*b.progress/d.sec)+'%"></div></div>'
  const material=(obj)=>Object.keys(obj).filter(k=>obj[k]>=0&&names[k]).map(k=>
    '<span title="'+names[k]+'" aria-label="'+obj[k]+' '+names[k]+'">'+symbol(k)+obj[k]+'</span>').join('')||'—'
  const total=(label,goods)=>'<span>'+label+'<b>'+material(goods)+'</b></span>'
  const status='<div class="ix-bins">'+(d.input?total('On site',b.store):'')+total('For pickup',b.out)+
    total('In storage',Object.fromEntries(Object.keys(output).map(k=>[k,g.stock[k]])))+'</div>'
  return recipe+progress+status+(d.input?stockControl(sim,b,d):'')+
    (sim.required>g.people?warn('Worker shortage slows production.'):'')
}

function damage(sim,b,d,level,hero=false){
  const bonus=hero ? 1+(b.level-1)*.14+b.path[0]*.22+b.gear*.38 :
    level*(d.id==='arrow' && sim.g.tech.runes ? 1.6 : 1)*(1+.04*sim.roles[6])
  return two(d.damage*bonus)
}

function battle(sim,b,d,hero=false){
  const g=sim.g
  const range=d.range*(g.weather===3?.8:1)+(hero?b.path[1]*.6:0)
  const count=(d.chain||1)+(hero&&b.path[0]>=3?1:0)
  const slow=Math.max(d.slow||0,hero&&b.path[1]>=3?2:0)
  return row('Attack',damage(sim,b,d,b.level,hero)+' every '+d.delay+'s')+
    row('Range',tiles(range))+
    (d.blast?row('Blast radius',tiles(d.blast)):'')+
    (count>1?row('Targets',count):'')+
    (slow?row('Slow',slow+'s'):'')
}

function delivery(g,b,type){
  const w=g.workers.find(w=>w.num===b.num && w.type===type && !w.back)
  const start='<div class="ix-delivery ix-main">'
  if(!w)return start+'Waiting for a porter</div>'
  if(w.stranded)return start+'Road blocked · Open a gate</div>'
  const pct=Math.min(99,Math.floor(100*workProgress(w)))
  const stage=w.labor>0?'Building level '+(b.level+1):'Delivering materials'
  return start+row(stage,pct+'%')+
    '<div class="ix-meter"><div style="width:'+pct+'%"></div></div></div>'
}

function upgrade(sim,b,d,primary){
  const g=sim.g,lv=b.level,next=lv+1,cost=sim.upgradeCost(b)
  let preview
  const compare=(label,stat)=>{
    const value=stat(next)
    preview=label+' '+value
    return '<span>'+label+' <em>'+value+'</em></span>'
  }
  let gains=compare('Health',level=>d.hp*level)
  if(d.out){
    if(cycle(sim,b,d,lv))gains+=compare('Cycle',level=>cycle(sim,b,d,level)+'s')
    else gains+=compare('Base speed',level=>100+60*(level-1)+'%')
  }
  if(d.damage)gains+=compare('Damage',level=>damage(sim,b,d,level))
  if(d.source)gains+=compare('Base mana',level=>d.source*level*(b.id==='well'&&g.tech.bio2?1.5:1))
  if(d.beds)gains+=compare('Housing',level=>d.beds*level)
  if(d.storage)gains+=compare('Storage',level=>d.storage*level*(g.tech.trade?2:1))
  const missing=Object.keys(cost).filter(k=>g.stock[k]<cost[k]).map(k=>(cost[k]-g.stock[k])+' '+names[k])
  const label='<span>Upgrade to '+next+'<small class="ix-preview">'+preview+'</small></span>'
  const control=b.upgrading ? delivery(g,b,'upgrade') :
    button('upgrade',label+price(g.stock,cost),'primary ix-upgrade'+(primary?' ix-main':''),!!missing.length,
      'Upgrade to level '+next+' for '+amountText(cost))+(missing.length?warn('Need '+missing.join(' · ')):'')
  return '<div class="ix-next"><div class="ix-gains">Level '+next+gains+'</div>'+control+'</div>'
}

function buildingStatus(sim,b,d){
  if(b.plan)return 'Under construction'
  if(b===sim.hub)return 'Capital'
  if(!b.upgrading && sim.fx.some(f=>f.k==='upgrade' && f.num===b.num)){
    return '<strong class="ix-level ix-finished">Level '+b.level+'</strong> Upgrade complete'
  }
  const state=b.upgrading?'Upgrading to '+(b.level+1):b.repairing?'Repairing':
    b.off?'Paused':!b.ok?'No power':d.out?sim.productionStatus(b):''
  return '<strong class="ix-level">Level '+b.level+(b.level===3?' · Max':'')+'</strong>'+state
}

function nexus(sim,primary){
  const g=sim.g
  const reason=g.won?'Elderfall is free.':!g.tech.world?'Research World shaping.':
    sim.count!==8?'Seal all eight portals first.':
    !g.stock.worldseed?'Deliver a World Seed from the World Garden.':
    g.monsters.length || g.active?'Defeat the remaining enemies.':''
  return row('Portals sealed',sim.count+' / 8')+row('World Seed',g.stock.worldseed+' / 1')+
    (amount(sim.hub.out)?warn('Waiting for storage · '+amount(sim.hub.out)):'')+
    button('rifts','View portals',primary&&reason?'ix-main':'')+
    warn(reason)+button('restore','Plant World Seed',primary&&!reason?'primary ix-main':'primary',!!reason)
}

function structure(sim,b){
  if(sim.byId.get(b.num)!==b){
    if(sim.g.roads[index(b.x,b.y)])return terrain(sim,b)
    return head('m2','Ruins','Structure lost')+text('Rebuild here to restore the settlement.')
  }
  const d=B[b.id],g=sim.g,hub=b===sim.hub
  let html=head(d.id,d.name,buildingStatus(sim,b,d))
  if(b.plan){
    return html+delivery(g,b,'build')+
      row('Materials',amount(d.cost))+button('salvage','Cancel construction','ix-danger')
  }
  const hp=maxHealth(b)
  const repair=b.hp<hp&&!b.repairing&&!b.upgrading
  const toggle=d.out||d.power||d.source||d.damage||d.link
  const primary=repair?'repair':b.upgrading||b.repairing?'delivery':hub?'nexus':
    b.id==='store'?'freight':toggle&&(b.off||b.level===3)?'toggle':b.level<3?'upgrade':'vitals'
  const power=d.power?'<span>'+symbol('mana')+d.power+' mana</span>':''
  html+='<div class="ix-vitals'+(primary==='vitals'?' ix-main':'')+'"><span>Health <b>'+Math.ceil(b.hp)+' / '+hp+'</b></span>'+power+'</div>'
  if(b.hp<hp)html+='<div class="ix-meter '+(b.hp<hp/3?'ix-low':'')+'"><div style="width:'+Math.max(0,100*b.hp/hp)+'%"></div></div>'
  if(repair){
    const cost={stone:repairCost(b)}
    const health='<small class="ix-preview">'+Math.ceil(b.hp)+' / '+hp+' HP</small>'
    html+=button('repair','<span>Repair'+health+'</span>'+price(g.stock,cost),'ix-main',!contains(g.stock,cost))
  }
  if(hub)return html+nexus(sim,primary==='nexus')
  if(!b.ok && !b.off)html+=warn(b.relay?'Grid overloaded. Add a Mana Well.':'No grid connection. Build a Mana Conduit.')
  if(d.out)html+=production(sim,b,d)
  else if(d.damage)html+=battle(sim,b,d)
  else if(!d.storage && !d.beds && !d.claim)html+=text(d.desc)
  if(d.storage)html+=row('Storage',d.storage*b.level*(g.tech.trade?2:1)+' per material')
  if(d.beds)html+=row('Housing',d.beds*b.level+' citizens')
  if(d.claim)html+=row('Claim radius',tiles(d.claim))
  if(d.crews)html+=row('Porter crews','+'+d.crews)
  if(b.id==='store')html+=button('freight','View deliveries',primary==='freight'?'ix-main':'')
  if(d.link)html+=row('Grid reach',tiles(d.link))
  if(d.source)html+=row('Base generation','+'+d.source*b.level*(b.id==='well' && g.tech.bio2?1.5:1)+' mana')
  if(d.reserve)html+=meter('Charge',b.charge,d.reserve,'ix-cyan')
  if(b.repairing)html+=delivery(g,b,'repair')
  else if(b.level<3)html+=upgrade(sim,b,d,primary==='upgrade')
  if(confirmation===b){
    html+=warn('Recover stock and 60% of base materials?')+
      group(button('keep','Keep')+button('confirm','Dismantle','ix-danger'))
  }else{
    html+=group((toggle?button('toggle',b.off?'Resume':'Pause',primary==='toggle'?'ix-main':''):'')+
      button('salvage','Salvage','ix-danger',!!(b.upgrading||b.repairing)))
  }
  return html
}

function harvester(n){
  return Object.values(B).find(d=>d.node===n.k && d.out===n.k) || (n.k==='grain'?B.farm:B.camp)
}

function resource(sim,n,notice){
  const g=sim.g,held=claimed(sim,n),d=harvester(n),region=biomes[sim.region(n.x,n.y)][0]
  const locked=d.need&&!g.tech[d.need],short=!contains(g.stock,d.cost)
  const tip=d.node?'Place within 2½ tiles of this deposit.':d.id==='farm'?'Farms produce food and grain.':'Place on open land in the '+region+'.'
  let html=head(n.k,names[n.k],notice||(held?region:'Unclaimed · '+region))+
    row('In storage',g.stock[n.k]+' / '+sim.storage)+
    row(d.name,amount(d.cost))
  if(!held){
    html+=text('Extend your border from claimed land.')+
      button('claim','Build Claim Stone'+price(g.stock,B.claim.cost),'primary ix-main',!contains(g.stock,B.claim.cost))
  }else if(locked){
    html+=button('research','Research '+tech[d.need].name,'primary ix-main')
  }else{
    const compactCost='<span class="ix-preview">'+price(g.stock,d.cost)+'</span>'
    html+=text(tip)+button('build','Build '+d.name+compactCost,short?'primary':'primary ix-main',short)
    if(short){
      const remaining=Math.max(0,Math.ceil(n.available-g.time))
      const shortage=Object.keys(d.cost).filter(k=>g.stock[k]<d.cost[k]).map(k=>(d.cost[k]-g.stock[k])+' '+names[k])
      html+=warn('Short by '+shortage.join(' · '))+
        button('gather',remaining?'Porter ready in '+remaining+'s':'Gather 6 '+names[n.k],'ix-main',remaining>0||g.stock[n.k]>=sim.storage)
    }
  }
  return html+(g.roads[index(n.x,n.y)]?button('unpave','Remove road','ix-danger'):'')
}

function portal(sim,p){
  const g=sim.g,reason=sim.canSeal(p),biome=biomes[p.b]
  let html=head(p.sealed?'m10':'portal',p.sealed?'Purified Gate':'Corruption Portal',biome[0])+
    row('Native enemy',biome[3])+row('Portals sealed',sim.count+' / 8')
  if(!p.sealed){
    html+=text('60 mana · 4 Enchanted Stone · 2 Spell Components')+
      (g.tech.rift?warn(reason)+button('seal','Seal portal','primary ix-main',!!reason):'')
  }
  if(!g.tech.rift)html+=button('research','Research Rift walking','primary ix-main')
  else if(claimed(sim,p)){
    html+=text('Hunt a titan for Divine Sparks.')+
      button('hunt',g.hunt>0?'Hunt ready in '+Math.ceil(g.hunt)+'s':'Begin titan hunt',p.sealed?'ix-main':'',g.hunt>0)
  }else if(p.sealed)html+=text('Claim this gate to launch a titan hunt.')
  return html+button('rifts','All portals',g.tech.rift&&p.sealed&&!claimed(sim,p)?'ix-main':'')
}

function hero(sim,h){
  const d=heroes[h.id]
  return head(d.art,d.name,d.role+' · Level '+h.level)+
    meter('Experience',h.xp,h.level*40,'ix-cyan')+battle(sim,h,d,true)+
    button('move','Move '+d.name,'primary ix-main')+button('heroes','Skills and equipment')
}

function terrain(sim,{x,y}){
  const i=index(x,y),g=sim.g
  if(!inside(x,y)||!sim.seen[i])return head('i6','Uncharted land','Beyond sight')+text('Send a hero to explore this area.')+button('heroes','Heroes','ix-main')
  const b=sim.region(x,y),[title,,k,foe,hazard,research]=biomes[b],road=g.roads[i],river=sim.map.ground[i]
  const art=road?'e6':['b7','n3','n6','n5','n7','e0','n10','n9'][b]
  let html=head(art,title,(claimed(sim,{x,y})?'Claimed':'Wilderness')+' · '+x+', '+y)
  if(road&&x===-1&&y===2)html+='<p class="ix-main">Gatehouse road · Keep clear for deliveries.</p>'
  else if(road)html+=text(sim.cart?'Road · Carts move 76% faster.':'Road · Porters walk 30% faster.')+button('unpave','Remove road','ix-danger ix-main')
  if(river)html+=text('River · Build a Fishery on the bank.')
  return html+row('Local resource',names[k])+row('Enemy',foe)+text(hazard+'.')+
    row('Field study',research)+(g.tech['bio'+b]?'<p class="'+(road?'':'ix-main')+'">Study complete.</p>':button('research','Research',road?'':'ix-main'))
}

export function inspect({sim,selected},notice){
  if(!selected)return ''
  if(expanded!==selected)expanded=null
  if(confirmation!==selected.b)confirmation=null
  const {kind,b,n,p,h}=selected
  const body=kind==='building'?structure(sim,b):kind==='node'?resource(sim,n,notice):
    kind==='rift'?portal(sim,p):kind==='hero'?hero(sim,h):terrain(sim,selected)
  return '<div class="ix '+(expanded?'ix-expanded':'ix-dock')+'">'+body+'</div></div>'
}

export function action(cmd,ctx){
  const {sim,selected:s}=ctx,g=sim.g
  if(!s)return
  const {b,n,p,h}=s,key=cmd.slice(2)
  if(key==='close'){confirmation=expanded=null;ctx.close();return}
  if(key==='details'){expanded=expanded?null:s;return}
  if(key==='heroes' && h){panelAction('p:hero:'+h.id,ctx);return}
  if(key==='research'){
    const target=p?'rift':n?harvester(n).need:'bio'+sim.region(s.x,s.y)
    panelAction('p:open:tech:'+target,ctx)
    return
  }
  if(['heroes','freight','rifts'].includes(key)){ctx.open(key);return}
  if(g.lost||g.won)return
  if(key==='move' && h){ctx.close();ctx.orderHero(h.id);return}
  if(key==='build' && n){ctx.build(harvester(n).id);return}
  if(key==='claim' && n){ctx.build('claim');return}
  if(key==='gather' && n && !contains(g.stock,harvester(n).cost)){
    const error=sim.gather(n)
    if(error)ctx.notify(error)
    return
  }
  if(key==='unpave'){
    const {x,y}=b||n||s
    const error=sim.unpave(x,y)
    if(error)ctx.notify(error)
    else ctx.close()
    return
  }
  if(key==='seal' && p){sim.seal(p);return}
  if(key==='hunt' && p){sim.hunt(p);return}
  if(!b || sim.byId.get(b.num)!==b)return
  if(key==='restore' && b===sim.hub){sim.restore();return}
  if(key==='repair' && !b.plan && !b.repairing && !b.upgrading){
    const cost=repairCost(b)
    if(cost<=0 || g.stock.stone<cost)return
    g.stock.stone-=cost
    if(b===sim.hub)b.hp=maxHealth(b)
    else {
      b.repairing=true
      g.orders.push({num:b.num,type:'repair',cargo:{stone:cost}})
    }
    return
  }
  if(b===sim.hub)return
  if((key==='less'||key==='more') && B[b.id].input && !b.plan){
    sim.setTarget(b,stockStep(sim,b,key==='more'))
    return
  }
  if(key==='toggle' && !b.plan){b.off=!b.off;sim.rebuild()}
  if(key==='upgrade' && !b.plan && !b.repairing)sim.upgrade(b)
  if(key==='keep')confirmation=null
  if((key==='salvage' || key==='confirm') && !b.repairing && !b.upgrading){
    if(key==='salvage' && !b.plan){confirmation=b;expanded=s;return}
    if(key==='confirm' && confirmation!==b)return
    confirmation=null
    sim.remove(b,true)
    ctx.close()
  }
}
