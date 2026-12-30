import { B, biomes, heroes, names, tech } from './catalog.js'
import { contains, transfer } from './game.js'
import { index, inside } from './world.js'
import { workProgress } from './freight.js'
import { action as panelAction, talentPoints } from './panels.js'
import { symbol } from './symbols.js'

const two = n => Math.round(n * 100) / 100
const tiles = n => two(n)+(two(n)===1?' tile':' tiles')
const text = message => '<p>'+message+'</p>'
const warn = message => message ? '<p class="ix-warn">'+message+'</p>' : ''
const row = (label,value) => '<div class="ix-row"><span>'+label+'</span><strong>'+value+'</strong></div>'
const attr = value => value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const button = (cmd,label,style='',locked=false,description='') =>
  '<button class="'+style+'" data-cmd="i:'+cmd+'"'+(locked?' disabled':'')+
  (description?' aria-label="'+attr(description)+'" title="'+attr(description)+'"':'')+'>'+label+'</button>'
const close = '<button class="ix-close" aria-label="Close inspector" data-cmd="i:close">×</button>'
let expanded = null
const details = () => '<button class="ix-details" data-cmd="i:details" aria-expanded="'+!!expanded+'">'+(expanded?'Less':'Details')+'</button>'
const meter = (label,value,total,kind='') =>
  row(label,Math.ceil(value)+' / '+total)+'<div class="ix-meter '+kind+'"><div style="width:'+
    Math.max(0,Math.min(value/total*100,100))+'%"></div></div>'
const amountText = obj => Object.entries(obj).map(([k,n])=>n+' '+resourceName(k)).join(', ')
const amount = obj => Object.keys(obj).filter(k=>obj[k]>0 && names[k]).map(k=>
  '<span class="ix-goods">'+symbol(k)+'<span>'+Number(obj[k])+' '+resourceName(k)+'</span></span>').join(' ')
const maxHealth = b => B[b.id].hp*b.level
const repairCost = b => Math.ceil((maxHealth(b)-b.hp)/25)
const claimed = (sim,p) => sim.claim[index(p.x,p.y)]===1

let confirmation

const resourceName=k=>k==='mana'?'Mana':names[k]
function price(stock,cost){
  return '<span class="ix-price">'+Object.entries(cost).map(([k,n])=>
    '<span title="'+resourceName(k)+'" aria-label="'+n+' '+resourceName(k)+'" class="'+(stock[k]<n?'ix-warn':'')+'">'+
    symbol(k)+n+'</span>'
  ).join('')+'</span>'
}

// One ordered set of actions for both views. The dock exposes the first
// action and the expanded inspector keeps it pinned below the details.
function choice(cmd,label,opts={}){
  return {cmd,label,...opts}
}

function render(sim,art,title,status,info,actions,{confirming=false,stockControl=''}={}){
  const full=!!expanded
  const control=(item,main)=>{
    if(item.status)return '<div class="ix-main ix-delivery">'+item.status+'</div>'
    const {cmd,label,cost,disabled,sub,danger}=item
    const style=(main?'ix-main ':'')+(danger?'ix-danger ':'')+'ix-'+cmd+(item.resume?' ix-resume':'')
    const caption='<span>'+label+(sub&&main?'<small>'+sub+'</small>':'')+'</span>'
    const stock=cost?.mana?{...sim.g.stock,mana:sim.g.mana}:sim.g.stock
    const priceTag=cost?price(stock,cost):''
    const description=cost?(item.description||label)+' for '+amountText(cost)+(sub?', '+sub:''):''
    return button(cmd,caption+priceTag,style,disabled,description)
  }
  const work=full&&actions[0].delivery
  const extra=full?actions.slice(1).map(a=>control(a,false)).join(''):''
  const shortcut=!full&&actions[1]?.shortcut?button(actions[1].cmd,actions[1].shortcut,'ix-shortcut'):''
  const picture=art==='rift'?'<span class="ix-rift" aria-hidden="true"></span>':symbol(art)
  const header='<header>'+picture+'<div><h3>'+title+'</h3><div class="ix-status">'+status+'</div></div>'+
    (full&&!confirming?details():'')+close+'</header>'
  return '<div class="ix '+(full?'ix-expanded':'ix-dock')+(confirming?' ix-confirming':'')+(work?' ix-working':'')+'">'+header+
    (work?control(actions[0],true):'')+
    (full?'<div class="ix-info">'+info+'</div>':'')+
    '<footer>'+(full?stockControl:'')+(extra?'<div class="ix-actions">'+extra+'</div>':'')+
    (work?'':control(actions[0],true))+shortcut+(full?'':details())+'</footer></div>'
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
  const status='<div class="ix-bins'+(d.input&&!b.ok?' ix-offline':'')+'">'+(d.input?total('On site',b.store):'')+total('For pickup',b.out)+
    total('In storage',Object.fromEntries(Object.keys(output).map(k=>[k,g.stock[k]])))+'</div>'
  return (b.upgrading||b.repairing?'':recipe+(b.ok?progress:''))+status+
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
  return row('Attack',Number(damage(sim,b,d,b.level,hero).toFixed(1))+' every '+d.delay+'s')+
    row('Range',tiles(range))+
    (d.blast?row('Blast radius',tiles(d.blast)):'')+
    (count>1?row('Targets',count):'')+
    (slow?row('Slow',slow+'s'):'')
}

function delivery(sim,b,type){
  const {g}=sim
  const w=g.workers.find(w=>w.num===b.num && w.type===type && !w.back)
  if(!w){
    const i=g.orders.findIndex(o=>o.num===b.num&&o.type===type)
    const label=i>0?'Order '+(i+1)+' in queue':g.workers.length>=sim.crews?'All crews busy':'Waiting for a porter'
    const pending=i>=0?'<div class="ix-pending">Pending '+price(g.orders[i].cargo,g.orders[i].cargo)+'</div>':''
    return {delivery:true,status:'<span>'+label+'</span>'+pending}
  }
  if(w.stranded)return {delivery:true,status:warn('Road blocked · Open a gate')}
  const pct=Math.min(99,Math.floor(100*workProgress(w)))
  const stage=w.labor>0?'Building level '+(b.level+1):'Delivering materials'
  return {delivery:true,status:row(stage,pct+'%')+'<div class="ix-meter"><div style="width:'+pct+'%"></div></div>'}
}

function upgrade(sim,b,d){
  const g=sim.g,next=b.level+1,cost=sim.upgradeCost(b)
  const stats=['Health '+d.hp*next]
  let compact=maxHealth(b)+' → '+d.hp*next
  if(d.out){
    const sec=cycle(sim,b,d,next)
    if(sec)compact=cycle(sim,b,d,b.level)+'s → '+sec+'s'
    stats.push(sec?'Cycle '+sec+'s':'Base speed '+(100+60*(next-1))+'%')
  }
  if(d.damage){
    stats.push('Damage '+damage(sim,b,d,next))
    const current=damage(sim,b,d,b.level),after=damage(sim,b,d,next)
    compact='Damage '+(next===2&&String(current).length+String(after).length<=6?current+' ':'')+'→ '+after
  }
  if(d.source)stats.push('Base mana '+d.source*next*(b.id==='well'&&g.tech.bio2?1.5:1))
  if(d.beds)stats.push('Housing '+d.beds*next)
  if(d.storage)stats.push('Storage '+d.storage*next*(g.tech.trade?2:1))
  const missing=Object.keys(cost).filter(k=>g.stock[k]<cost[k])
  const need=k=>cost[k]-g.stock[k]
  const first=missing[0]
  const short=first?'Need '+need(first)+' '+(first==='ironingots'?'ingots':names[first].toLowerCase()):''
  const detail=stats.join(' · ')
  const control=choice('upgrade','Upgrade to '+next,{
    cost,description:'Upgrade to level '+next,
    sub:short||(expanded?detail:d.source||d.storage||d.beds?stats.at(-1):compact),disabled:!!missing.length
  })
  const preview=row('Level '+next,'<span class="ix-better">'+detail+'</span>')
  return {control,preview,shortage:missing.length?warn('Short by '+missing.map(k=>need(k)+' '+names[k]).join(' · ')):''}
}

function powerFix(b){
  if(b.plan||b.off||b.ok||!B[b.id].power)return ''
  return b.relay?'well':'wire'
}

function buildingStatus(sim,b,d){
  if(b.plan)return 'Under construction'
  if(b===sim.hub)return (expanded?'':Math.ceil(b.hp)+' HP · ')+sim.count+'/8 portals sealed'
  const fix=powerFix(b)
  const level='<strong class="ix-level">'+(b.level===3?'Max level':'Level '+b.level)+'</strong>'
  if(fix)return level+'<span class="ix-warn">'+(fix==='wire'?'No grid connection':'Grid overloaded')+'</span>'
  if(!b.upgrading&&sim.fx.some(f=>f.k==='upgrade'&&f.num===b.num)){
    return '<strong class="ix-level ix-finished">Level '+b.level+'</strong> Upgrade complete'
  }
  if(b.upgrading)return level+'Upgrading to '+(b.level+1)
  if(b.repairing)return level+'Repairing'
  if(b.off)return level+'Paused'
  if(!expanded&&b.hp<maxHealth(b))return level+'<span class="ix-warn">'+Math.ceil(b.hp)+' / '+maxHealth(b)+' HP</span>'
  if(d.out){
    const status=sim.productionStatus(b)
    if(!expanded&&(b.level===3||status.length>20)){
      if(status.startsWith('Needs '))return level+'Needs supplies'
      if(status.startsWith('Making ')||status.startsWith('Gathering ')){
        return level+sim.yieldOf(b)+' '+symbol(sim.output(b))+' / '+cycle(sim,b,d,b.level)+'s'
      }
    }
    return level+status
  }
  if(expanded)return level
  if(d.damage)return level+damage(sim,b,d,b.level)+' damage'
  if(d.storage)return level+d.storage*b.level*(sim.g.tech.trade?2:1)+' capacity'
  if(d.beds)return level+d.beds*b.level+' beds'
  return level+(d.claim?'Radius '+tiles(d.claim):'')
}

function nexus(sim,actions){
  const g=sim.g
  const reason=g.won?'Elderfall is free.':!g.tech.world?'Research World shaping.':
    sim.count!==8?'Seal all eight portals first.':
    !g.stock.worldseed?'Deliver a World Seed from the World Garden.':
    g.monsters.length||g.active||g.shots.some(s=>s.enemy)?'Defeat the remaining enemies.':''
  const portals=choice('rifts','View portals')
  const restore=choice('restore','Plant World Seed',{disabled:!!reason,sub:'Restore the continent'})
  actions.push(...(reason?[portals,restore]:[restore,portals]))
  if(!g.tech.world)actions.push(choice('world','Research World Shaping'))
  return row('World Seed',symbol('worldseed')+' '+g.stock.worldseed+' / 1')+
    (amount(sim.hub.out)?warn('Waiting for storage · '+amount(sim.hub.out)):'')+text(g.tech.world?reason:'')
}

function salvage(sim,b){
  const cargo={...b.store}
  transfer(cargo,b.out)
  for(const [k,n] of Object.entries(B[b.id].cost))cargo[k]=(cargo[k]||0)+Math.ceil(n*.6)
  const info=text('Porters recover the stock on site and 60% of the original materials.')+
    '<div class="ix-recovered">'+amount(cargo)+'</div>'
  return render(sim,b.id,'Dismantle '+B[b.id].name+'?','Level '+b.level,info,
    [choice('keep','Keep building'),choice('confirm','Dismantle',{danger:true})],{confirming:true})
}

function structure(sim,b){
  if(sim.byId.get(b.num)!==b)return terrain(sim,b)
  const d=B[b.id],g=sim.g,hub=b===sim.hub
  let status=buildingStatus(sim,b,d)
  if(!expanded&&!b.plan&&b.hp<maxHealth(b))status+='<span class="ix-meter ix-hp"><span style="width:'+Math.max(0,b.hp*100/maxHealth(b))+'%"></span></span>'
  if(b.plan)return render(sim,d.id,d.name,status,g.orders.some(o=>o.num===b.num&&o.type==='build')?'':row('Materials',amount(d.cost)),
    [delivery(sim,b,'build'),choice('salvage','Cancel construction',{danger:true})])

  const actions=[],hp=maxHealth(b)
  const power=d.power?'<span>'+symbol('mana')+d.power+' mana</span>':''
  let info='<div class="ix-vitals"><span>Health <b>'+Math.ceil(b.hp)+' / '+hp+'</b></span>'+power+'</div>'
  const busy=b.upgrading||b.repairing
  if(busy)actions.push(delivery(sim,b,b.upgrading?'upgrade':'repair'))
  const fix=powerFix(b)
  if(fix)actions.push(choice(fix,'Build '+B[fix].name,{cost:B[fix].cost,disabled:!contains(g.stock,B[fix].cost)}))
  if(b.hp<hp&&!busy){
    const cost={stone:repairCost(b)}
    actions.push(choice('repair','Repair',{cost,disabled:!contains(g.stock,cost)}))
  }
  if(hub){
    info+=nexus(sim,actions)
    return render(sim,actions[0].cmd==='restore'?'worldseed':d.id,d.name,status,info,actions)
  }

  const toggle=d.out||d.power||d.source||d.damage||d.link
  if(b.off&&toggle)actions.push(choice('toggle','Resume',{resume:true}))
  if(d.out)info+=production(sim,b,d)
  else if(d.damage)info+=battle(sim,b,d)
  else if(!d.storage&&!d.beds&&!d.claim)info+=text(d.desc)
  if(d.storage)info+=row('Storage',d.storage*b.level*(g.tech.trade?2:1)+' per material')
  if(d.beds)info+=row('Housing',d.beds*b.level+' citizens')
  if(d.claim)info+=row('Claim radius',tiles(d.claim))
  if(d.crews)info+=row('Porter crews','+'+d.crews)
  if(b.id==='store')actions.push(choice('freight','View deliveries'))
  if(d.link)info+=row('Grid reach',tiles(d.link))
  if(d.source)info+=row('Base generation','+'+d.source*b.level*(b.id==='well'&&g.tech.bio2?1.5:1)+' mana')
  if(d.reserve)info+=meter('Charge',b.charge,d.reserve,'ix-cyan')
  if(!b.repairing&&b.level<3){
    const {control,preview,shortage}=upgrade(sim,b,d)
    if(actions.length||control.disabled)info+=preview
    if(!b.upgrading){
      info+=shortage
      actions.push(control)
    }
  }
  if(toggle&&!b.off)actions.push(choice('toggle',busy&&d.out?'Pause production':'Pause'))
  if(!actions.length)actions.push({status:row('Health',Math.ceil(b.hp)+' / '+hp)})
  if(!busy)actions.push(choice('salvage','Salvage',{danger:true}))
  return render(sim,d.id,d.name,status,info,actions,{stockControl:expanded&&d.input?stockControl(sim,b,d):''})
}

function harvester(n){
  return Object.values(B).find(d=>d.node===n.k&&d.out===n.k)||(n.k==='grain'?B.farm:B.camp)
}

function claimAction(g){
  return choice('claim','Build Claim Stone',{cost:B.claim.cost,disabled:!contains(g.stock,B.claim.cost)})
}

function resource(sim,n,notice){
  const g=sim.g,held=claimed(sim,n),d=harvester(n),region=biomes[sim.region(n.x,n.y)][0]
  const actions=[]
  const status=notice||(!held?'Unclaimed · '+region:expanded?region:region+' · '+g.stock[n.k]+' stored')
  let info=row('In storage',g.stock[n.k]+' / '+sim.storage)
  if(!held){
    info+=text('Extend your border to harvest this deposit.')
    actions.push(claimAction(g))
  }else if(d.need&&!g.tech[d.need]){
    info+=row(d.name,amount(d.cost))
    actions.push(choice('research','Research '+tech[d.need].name))
  }else{
    const short=!contains(g.stock,d.cost)
    const tip=d.node?'Place within 2½ tiles of this deposit.':d.id==='farm'?'Farms produce food and grain.':'Place on open land in the '+region+'.'
    info+=text(tip)
    if(short){
      const remaining=Math.max(0,Math.ceil(n.available-g.time))
      const shortage=Object.keys(d.cost).filter(k=>g.stock[k]<d.cost[k]).map(k=>(d.cost[k]-g.stock[k])+' '+names[k])
      info+=warn('Short by '+shortage.join(' · '))
      const label=remaining?'Porter ready in '+remaining+'s':g.stock[n.k]>=sim.storage?'Storage full':'Gather 6 '+names[n.k]
      actions.push(choice('gather',label,{disabled:remaining>0||g.stock[n.k]>=sim.storage}))
    }
    actions.push(choice('build','Build '+d.name,{cost:d.cost,disabled:short}))
  }
  if(g.roads[index(n.x,n.y)])actions.push(choice('unpave','Remove road',{danger:true}))
  return render(sim,n.k,names[n.k],status,info,actions)
}

function portal(sim,p){
  const g=sim.g,reason=sim.canSeal(p),biome=biomes[p.b],held=claimed(sim,p)
  const actions=[],cost={mana:60,enchantedstone:4,spellcomponents:2}
  let info=row('Native enemy',biome[3])+row('Portals sealed',sim.count+' / 8')
  if(!g.tech.rift)actions.push(choice('research','Research Rift Walking'))
  else if(!held)actions.push(claimAction(g))
  if(!p.sealed){
    if(!g.tech.rift||!held)info+=row('Sealing cost',price({...g.stock,mana:g.mana},cost))
    if(g.tech.rift){
      if(reason)info+=warn(reason)
      actions.push(choice('seal','Seal portal',{cost,disabled:!!reason}))
    }
  }
  if(g.tech.rift&&held){
    info+=text('Hunt a titan for Divine Sparks.')
    actions.push(choice('hunt',g.hunt>0?'Hunt ready in '+Math.ceil(g.hunt)+'s':'Begin titan hunt',{disabled:g.hunt>0}))
  }else if(p.sealed)info+=text('Claim this gate to launch a titan hunt.')
  actions.push(choice('rifts','All portals'))
  return render(sim,p.sealed?'portal':'rift',p.sealed?'Purified Gate':'Corruption Portal',
    biome[0]+' · '+(held?'Claimed':'Unclaimed'),info,actions)
}

function hero(sim,h){
  const d=heroes[h.id],points=talentPoints(h)
  const info=meter('Experience',h.xp,h.level*40,'ix-cyan')+battle(sim,h,d,true)
  const status=d.role+' · Level '+h.level+(points?' · '+points+(points===1?' point':' points'):'')
  return render(sim,d.art,d.name,status,info,[choice('move','Move '+d.name),choice('heroes','Skills and equipment',{shortcut:points?'Skills':''})])
}

function terrain(sim,{x,y}){
  const i=index(x,y),g=sim.g
  if(!inside(x,y)||!sim.seen[i]){
    const scout=g.heroes[0],d=heroes[scout.id]
    return render(sim,d.art,'Uncharted land','Beyond sight',text('Move a hero into the fog to reveal the land.'),
      [choice('scout','Scout with '+d.name),choice('heroes','Heroes')])
  }
  const b=sim.region(x,y),[title,,k,foe,hazard,research,benefit]=biomes[b],road=g.roads[i]
  const actions=[],held=claimed(sim,{x,y})
  let status=held?'Claimed':'Wilderness',info=''
  if(road){
    status=title+' · '+(sim.cart?'Carts +76%':'Porters +30%')
    if(x===-1&&y===2)actions.push({status:'Gatehouse road · Keep clear for deliveries'})
    else actions.push(choice('unpave','Remove road',{danger:true}))
  }else if(sim.map.ground[i])info+=text('River · Build a Fishery on the bank.')
  info+=row('Local resource',symbol(k)+' '+names[k])+row('Enemy',foe)+text(hazard+'.')
  if(g.tech['bio'+b]){
    const complete=research+' complete'
    if(road)info+=text(complete)
    else actions.push({status:complete})
  }else actions.push(choice('research','Research '+research,{sub:benefit}))
  return render(sim,road?'road':k,road?'Road':title,status,info,actions)
}

function canDismantle(sim,b){
  return b&&sim.byId.get(b.num)===b&&b!==sim.hub&&!b.plan&&!b.repairing&&!b.upgrading
}

export function inspect({sim,selected},notice){
  if(expanded!==selected)expanded=null
  if(confirmation!==selected||!canDismantle(sim,selected?.b))confirmation=null
  if(!selected)return ''
  const {kind,b,n,p,h}=selected
  if(confirmation)return salvage(sim,b)
  return kind==='building'?structure(sim,b):kind==='node'?resource(sim,n,notice):
    kind==='rift'?portal(sim,p):kind==='hero'?hero(sim,h):terrain(sim,selected)
}

export function action(cmd,ctx){
  const {sim,selected:s}=ctx,g=sim.g
  if(!s)return
  const {b,n,p,h}=s,key=cmd.slice(2)
  if(key==='close'){confirmation=expanded=null;ctx.close();return}
  if(key==='details'){confirmation=null;expanded=expanded===s?null:s;return}
  if(confirmation===s){
    confirmation=null
    if(key==='confirm'&&canDismantle(sim,b)&&!g.lost&&!g.won){
      sim.remove(b,true)
      ctx.close()
    }
    return
  }
  if(key==='world'){panelAction('p:open:tech:world',ctx);return}
  if(key==='heroes' && h){panelAction('p:hero:'+h.id,ctx);return}
  if(key==='research'){
    const target=p?'rift':n?harvester(n).need:'bio'+sim.region(s.x,s.y)
    panelAction('p:open:tech:'+target,ctx)
    return
  }
  if(['heroes','freight','rifts'].includes(key)){ctx.open(key);return}
  if(g.lost||g.won)return
  if(key==='scout'){ctx.close();ctx.orderHero(g.heroes[0].id,s);return}
  if(key==='move' && h){ctx.close();ctx.orderHero(h.id);return}
  if(key==='build' && n){ctx.build(harvester(n).id);return}
  if(key==='claim'&&(n||p)){ctx.build('claim');return}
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
  if((key==='wire'||key==='well')&&key===powerFix(b)&&contains(g.stock,B[key].cost)){
    ctx.build(key)
    return
  }
  if(key==='salvage'&&b!==sim.hub){
    if(b.plan){sim.remove(b,true);ctx.close()}
    else if(canDismantle(sim,b)){confirmation=s;expanded=s}
    return
  }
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
}
