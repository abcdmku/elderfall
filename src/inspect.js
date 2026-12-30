import { B, biomes, heroes, names, tech } from './catalog.js'
import { contains } from './game.js'
import { index, inside } from './world.js'
import { action as panelAction } from './panels.js'
import { symbol } from './symbols.js'

const two = n => Math.round(n * 100) / 100
const tiles = n => two(n)+(two(n)===1?' tile':' tiles')
const text = message => '<p>'+message+'</p>'
const warn = message => message ? '<p class="ix-warn">'+message+'</p>' : ''
const row = (label,value) => '<div class="ix-row"><span>'+label+'</span><strong>'+value+'</strong></div>'
const group = html => '<div class="ix-group">'+html+'</div>'
const button = (cmd,label,style='',locked=false,description='') =>
  '<button class="'+style+'" data-cmd="i:'+cmd+'"'+(locked?' disabled':'')+
  (description?' aria-label="'+description+'" title="'+description+'"':'')+'>'+label+'</button>'
const close = '<button class="ix-close" aria-label="Close inspector" data-cmd="i:close">×</button>'
const head = (art,title,sub) =>
  '<header>'+symbol(art)+'<div><h3>'+title+'</h3><small>'+sub+'</small></div>'+close+'</header>'
const meter = (label,value,total,kind='') =>
  row(label,Math.ceil(value)+' / '+total)+'<div class="ix-meter '+kind+'"><div style="width:'+
    Math.max(0,Math.min(value/total*100,100))+'%"></div></div>'
const amount = obj => Object.keys(obj).filter(k=>obj[k]>0 && names[k]).map(k=>Number(obj[k])+' '+names[k]).join(' · ')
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

function production(sim,b,d){
  const g=sim.g, key=sim.output(b)
  const output={[key]:sim.yieldOf(b)}
  if(d.extra)output[d.extra]=g.tech.bio0?6:3
  const rate=sim.efficiency*(g.tech.automation && d.input ? 1.25 : 1)*(b.id==='farm' && g.weather===1 ? 1.5 : 1)*(1+(b.level-1)*.6)
  let html=(d.input ? row('Uses',amount(d.input)) : '')+
    row(rate>0?'Every '+two(d.sec/rate)+'s':'Yield',amount(output))+
    '<div class="ix-meter ix-cyan"><div style="width:'+Math.min(100,100*b.progress/d.sec)+'%"></div></div>'
  if(d.input)html+=row('On site',amount(b.store)||'None')+row('In storage',g.stock[key]+' '+names[key])+stockControl(sim,b,d)
  html+=row('For pickup',amount(b.out)||'None')
  return html+(sim.required>g.people ? warn('Worker shortage slows production.'):'')
}

function battle(sim,b,d,hero=false){
  const g=sim.g
  const bonus=hero ? 1+(b.level-1)*.14+b.path[0]*.22+b.gear*.38 :
    b.level*(d.id==='arrow' && g.tech.runes ? 1.6 : 1)*(1+.04*sim.roles[6])
  const range=d.range*(g.weather===3?.8:1)+(hero?b.path[1]*.6:0)
  const count=(d.chain||1)+(hero&&b.path[0]>=3?1:0)
  const slow=Math.max(d.slow||0,hero&&b.path[1]>=3?2:0)
  return row('Attack',two(d.damage*bonus)+' every '+d.delay+'s')+
    row('Range',tiles(range))+
    (d.blast?row('Blast radius',tiles(d.blast)):'')+
    (count>1?row('Targets',count):'')+
    (slow?row('Slow',slow+'s'):'')
}

function nexus(sim){
  const g=sim.g
  const reason=g.won?'Elderfall is free.':!g.tech.world?'Research World shaping.':
    sim.count!==8?'Seal all eight portals first.':
    !g.stock.worldseed?'Deliver a World Seed from the World Garden.':
    g.monsters.length || g.active?'Defeat the remaining enemies.':''
  return row('Portals sealed',sim.count+' / 8')+row('World Seed',g.stock.worldseed+' / 1')+
    (amount(sim.hub.out)?warn('Waiting for storage · '+amount(sim.hub.out)):'')+
    group(button('realm','Kingdom')+button('rifts','Portals'))+
    warn(reason)+button('restore','Plant World Seed','primary',!!reason)
}

function structure(sim,b){
  if(sim.byId.get(b.num)!==b){
    if(sim.g.roads[index(b.x,b.y)])return terrain(sim,b)
    return head('m2','Ruins','Structure lost')+text('Rebuild here to restore the settlement.')
  }
  const d=B[b.id],g=sim.g,hub=b===sim.hub
  const state=b.plan?'Under construction':b.upgrading?'Upgrading':b.repairing?'Repairing':
    b.off?'Paused':!b.ok?'No power':d.out?sim.productionStatus(b):''
  let html=head(d.id,d.name,(hub?'Capital':'Level '+b.level)+(state?' · '+state:''))
  if(b.plan){
    const inTransit=g.workers.some(w=>w.num===b.num && !w.back)
    return html+text(inTransit?'Supplies en route.':'Waiting for a porter.')+
      row('Materials',amount(d.cost))+button('salvage','Cancel construction','ix-danger')
  }
  html+=meter('Health',b.hp,maxHealth(b),b.hp<maxHealth(b)/3?'ix-low':'')
  if(b.hp<maxHealth(b) && !b.repairing && !b.upgrading){
    const cost={stone:repairCost(b)}
    html+=button('repair','Repair'+price(g.stock,cost),'',!contains(g.stock,cost))
  }
  if(hub)return html+nexus(sim)
  if(!b.ok && !b.off)html+=warn(b.relay?'Grid overloaded. Add a Mana Well.':'No grid connection. Build a Mana Conduit.')
  if(d.out)html+=production(sim,b,d)
  else if(d.damage)html+=battle(sim,b,d)
  else if(!d.storage && !d.beds && !d.claim)html+=text(d.desc)
  if(d.storage)html+=row('Storage',d.storage*b.level*(g.tech.trade?2:1)+' per material')
  if(d.beds)html+=row('Housing',d.beds*b.level+' citizens')
  if(d.claim)html+=row('Claim radius',tiles(d.claim))
  if(d.crews)html+=row('Porter crews','+'+d.crews)
  if(d.link)html+=row('Grid reach',tiles(d.link))
  if(d.source)html+=row('Base generation','+'+d.source*b.level*(b.id==='well' && g.tech.bio2?1.5:1)+' mana')
  if(d.power)html+=row('Power needed',d.power+' mana')
  if(d.reserve)html+=meter('Charge',b.charge,d.reserve,'ix-cyan')
  if(b.level<3 && !b.upgrading && !b.repairing){
    const cost=sim.upgradeCost(b)
    const effect=d.out?'production':d.damage?'damage':d.beds?'housing':d.storage?'storage':d.source?'mana output':''
    const short=!contains(g.stock,cost)
    html+=button('upgrade','Upgrade'+price(g.stock,cost),'primary',short,
      'Increase health'+(effect?' and '+effect:'')+' for '+amount(cost))
  }
  if(confirmation===b){
    html+=warn('Recover stock and 60% of base materials?')+
      group(button('keep','Keep')+button('confirm','Dismantle','ix-danger'))
  }else{
    const toggle=d.out||d.power||d.source||d.damage||d.link
    html+=group((toggle?button('toggle',b.off?'Resume':'Pause'):'')+
      button('salvage','Salvage','ix-danger',!!(b.upgrading||b.repairing)))
  }
  return html
}

function harvester(n){
  return Object.values(B).find(d=>d.node===n.k && d.out===n.k) || (n.k==='grain'?B.farm:B.camp)
}

function resource(sim,n){
  const g=sim.g,held=claimed(sim,n),d=harvester(n),region=biomes[sim.region(n.x,n.y)][0]
  const locked=d.need&&!g.tech[d.need],short=!contains(g.stock,d.cost)
  const tip=d.node?'Place within 2½ tiles of this deposit.':d.id==='farm'?'Farms produce food and grain.':'Place on open land in the '+region+'.'
  let html=head(n.k,names[n.k],held?region:'Unclaimed · '+region)+
    row('In storage',g.stock[n.k]+' / '+sim.storage)+
    row(d.name,amount(d.cost))
  if(!held){
    html+=text('Extend your border from claimed land.')+
      button('claim','Build Claim Stone'+price(g.stock,B.claim.cost),'primary',!contains(g.stock,B.claim.cost))
  }else if(locked){
    html+=button('research','Research '+tech[d.need].name,'primary')
  }else{
    html+=text(tip)+button('build','Build '+d.name,'primary',short)
    if(short){
      const remaining=Math.max(0,Math.ceil(n.available-g.time))
      const shortage=Object.keys(d.cost).filter(k=>g.stock[k]<d.cost[k]).map(k=>(d.cost[k]-g.stock[k])+' '+names[k])
      html+=warn('Short by '+shortage.join(' · '))+
        button('gather',remaining?'Porter ready in '+remaining+'s':'Gather 6 '+names[n.k],'',remaining>0||g.stock[n.k]>=sim.storage)
    }
  }
  return html+(g.roads[index(n.x,n.y)]?button('unpave','Remove road','ix-danger'):'')
}

function portal(sim,p){
  const g=sim.g,reason=sim.canSeal(p),biome=biomes[p.b]
  let html=head(p.sealed?'m10':'b11',p.sealed?'Purified Gate':'Corruption Portal',biome[0])+
    row('Native enemy',biome[3])+row('Portals sealed',sim.count+' / 8')
  if(!p.sealed){
    html+=text('60 mana · 4 Enchanted Stone · 2 Spell Components')+
      (g.tech.rift?warn(reason)+button('seal','Seal portal','primary',!!reason):'')
  }
  if(!g.tech.rift)html+=button('research','Research Rift walking','primary')
  else if(claimed(sim,p)){
    html+=text('Hunt a titan for Divine Sparks.')+
      button('hunt',g.hunt>0?'Hunt ready in '+Math.ceil(g.hunt)+'s':'Begin titan hunt','',g.hunt>0)
  }else if(p.sealed)html+=text('Claim this gate to launch a titan hunt.')
  return html+button('rifts','All portals')
}

function hero(sim,h){
  const d=heroes[h.id]
  return head(d.portrait,d.name,d.role+' · Level '+h.level)+
    meter('Experience',h.xp,h.level*40,'ix-cyan')+battle(sim,h,d,true)+
    button('move','Move '+d.name,'primary')+button('heroes','Skills and equipment')
}

function terrain(sim,{x,y}){
  const i=index(x,y),g=sim.g
  if(!inside(x,y)||!sim.seen[i])return head('i6','Uncharted land','Beyond sight')+text('Send a hero to explore this area.')+button('heroes','Heroes')
  const b=sim.region(x,y),[title,,k,foe,hazard,research]=biomes[b],road=g.roads[i],river=sim.map.ground[i]
  const art=road?'e6':['b7','n3','n6','n5','n7','e0','n10','n9'][b]
  let html=head(art,title,(claimed(sim,{x,y})?'Claimed':'Wilderness')+' · '+x+', '+y)
  if(road)html+=text('Road · '+(sim.cart?'Triple':'Double')+' porter speed.')+button('unpave','Remove road','ix-danger')
  if(river)html+=text('River · Build a Fishery on the bank.')
  return html+row('Local resource',names[k])+row('Enemy',foe)+text(hazard+'.')+
    row('Field study',research)+(g.tech['bio'+b]?text('Study complete.'):button('research','Research'))
}

export function inspect({sim,selected}){
  if(!selected)return ''
  if(confirmation!==selected.b)confirmation=null
  const {kind,b,n,p,h}=selected
  const body=kind==='building'?structure(sim,b):kind==='node'?resource(sim,n):
    kind==='rift'?portal(sim,p):kind==='hero'?hero(sim,h):terrain(sim,selected)
  return '<div class="ix">'+body+'</div>'
}

export function action(cmd,ctx){
  const {sim,selected:s}=ctx,g=sim.g
  if(!s)return
  const {b,n,p,h}=s,key=cmd.slice(2)
  if(key==='close'){confirmation=null;ctx.close();return}
  if(key==='heroes' && h){panelAction('p:hero:'+h.id,ctx);return}
  if(key==='research'){
    const target=p?'rift':n?harvester(n).need:'bio'+sim.region(s.x,s.y)
    panelAction('p:open:tech:'+target,ctx)
    return
  }
  if(['heroes','realm','rifts'].includes(key)){ctx.open(key);return}
  if(g.lost||g.won)return
  if(key==='move' && h){ctx.close();ctx.orderHero(h.id);return}
  if(key==='build' && n){ctx.build(harvester(n).id);return}
  if(key==='claim' && n){ctx.build('claim');return}
  if(key==='gather' && n && !contains(g.stock,harvester(n).cost)){
    ctx.toast(sim.gather(n)||'Porter requested for '+names[n.k]+'.');return
  }
  if(key==='unpave'){
    const {x,y}=b||n||s
    const error=sim.unpave(x,y)
    if(error)ctx.toast(error)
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
      ctx.toast('Repair crew requested.')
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
    if(key==='salvage' && !b.plan){confirmation=b;return}
    if(key==='confirm' && confirmation!==b)return
    confirmation=null
    sim.remove(b,true)
    ctx.close()
  }
}
