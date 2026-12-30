import { B, names, materials, tech, branches, biomes, heroes, jobs, weather } from './catalog.js'
import { contains, transfer, quests } from './game.js'
import { index } from './world.js'
import { miniature, structureIcon, portrait } from './miniatures.js'

const realmTabs = { realm:'Overview', map:'Map', inventory:'Storage', population:'Citizens', mana:'Mana Grid', freight:'Hauling' }
const questTabs = { quests:'Milestones', rifts:'Portals', history:'Chronicle' }
const gearCosts = [{ ironingots:8, wood:16 }, { steel:8, crystaldust:6 }, { artifactcomponents:1, divinesparks:1 }]
const gearNames = [
  ['Oak Staff','Starwood Staff','Runic Scepter','Staff of the First Dawn'],
  ['Shortsword','Iron Falchion','Frostbrand','Crown of Blades'],
  ['Yew Bow','Ironwood Bow','Wyrmbow','The Last Horizon']
]
const skills = [['Emberheart','Far Sight'],['Shield Breaker','Long Arm'],['Deadeye','Eagle Eye']]
const pageState = new WeakMap()
function state(sim) {
  if (!pageState.has(sim)) pageState.set(sim,{ branch:0, hero:0, material:null })
  return pageState.get(sim)
}

const heading = s => s.replace(/\b[a-z]/g, c=>c.toUpperCase())
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const clock = n => Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')
const fixed = n => Number(n.toFixed(1))
const item = (image,label) => `<span class="pd-item">${image}<span>${label}</span></span>`
const goods = (k,label=names[k]) => item(miniature(k),label)
const building = id => item(structureIcon(id),B[id].name)
const btn = (cmd,label,cls='',disabled=false) => `<button type="button" class="pd-button ${cls}" data-cmd="p:${cmd}" ${disabled?'disabled':''}>${label}</button>`
const link = (page,label) => btn('open:'+page,label,'pd-link')
const find = (o,label='Locate') => btn('find:'+o.x+':'+o.y,label,'pd-link')
const material = (k,label,cls='pd-link') => btn('material:'+k,goods(k,label),cls)
const tab = (cmd,label,active) => `<button type="button" class="pd-tab" data-cmd="p:${cmd}" aria-pressed="${active}">${label}</button>`
const navigation = tabs => `<nav class="pd-tabs">${tabs.join('')}</nav>`
const tabs = (items,page) => navigation(Object.entries(items).map(([id,label])=>tab('open:'+id,label,id===page)))
const title = (name,summary,nav) => `<header class="pd-head"><div class="pd-header"><h2>${name}</h2><span>${summary}</span></div>${nav}</header>`
const section = (label,meta='') => `<div class="pd-section"><h3>${label}</h3><span>${meta}</span></div>`
const row = (label,value,cls='') => `<div class="pd-row ${cls}"><span>${label}</span><span>${value}</span></div>`
const stats = entries => `<dl class="pd-stats">${entries.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`
const bar = (n,d) => `<div class="pd-bar"><i style="width:${Math.max(0,Math.min(100,n/Math.max(1,d)*100))}%"></i></div>`
const manifest = cargo => Object.entries(cargo).filter(([,n])=>n>0).map(([k,n])=>goods(k,n+' '+names[k])).join(' · ')
function cost(items,stock) {
  return `<span class="pd-cost">${Object.entries(items).map(([k,n])=>stock[k]<n
    ? material(k,stock[k]+'/'+n+' '+names[k],'pd-link pd-low')
    : goods(k,n+' '+names[k])).join('')}</span>`
}

// Give each study one representative building from the world. Field studies
// use the local resource the player will encounter when claiming that region.
const studyArt = {
  mining:'mine',trade:'store',wilds:'camp',war:'cannon',runes:'spire',death:'necro',legend:'phoenix',
  grid:'ley',ritual:'ritual',rift:'portal',world:'seed',work:'mill',automation:'golem',flight:'sky',
  settle:'watch',court:'citadel'
}

function research(sim,st) {
  const {g}=sim, studies=Object.values(tech), current=tech[g.study?.id]
  const menu=navigation(branches.map((label,i)=>tab('branch:'+i,heading(label),st.branch===i)))
  const status=current
    ? `${heading(current.name)} · ${Math.ceil(g.study.left/sim.science)}s left · Paused`
    : `${Object.keys(g.tech).length} of ${studies.length} learned · ${Math.round(sim.science*100)}% speed`
  const list=studies.filter(t=>t.branch===st.branch).map(t=>{
    const done=g.tech[t.id], underway=current===t, region=t.branch===5?Number(t.id.slice(3)):null
    const needs=t.needs&&!g.tech[t.needs]?tech[t.needs]:null
    const time=Math.ceil(t.time/sim.science)+'s'
    let control
    if(done) control='<span class="pd-good">Complete</span>'
    else if(underway) control='<span class="pd-good">In progress</span>'
    else if(needs) control=link('tech:'+needs.id,'Requires '+heading(needs.name))
    else if(region!==null&&!sim.regions.has(region)) control=find(g.rifts[region],'Claim required')
    else control=btn('study:'+t.id,'Research · '+time,'pd-main',!!current||!contains(g.stock,t.cost))
    const description=region===null?t.desc:biomes[region][0]+' · '+biomes[region][6]
    const illustration=region===null?structureIcon(studyArt[t.id]):miniature(biomes[region][2])
    return `<article id="study-${t.id}" class="pd-study ${st.focus===t.id?'pd-focus':''}">
      ${illustration}
      <div><h3>${heading(t.name)}</h3><p>${description}</p></div>
      <div class="pd-terms">${underway?bar(t.time-g.study.left,t.time):done?'':cost(t.cost,g.stock)}
      ${control}</div></article>`
  })
  return title('Research',status,menu)+list.join('')
}

export const talentPoints=h=>h?Math.max(0,h.level-1-h.path[0]-h.path[1]):0

function company(sim,st) {
  const {g}=sim, id=st.hero, def=heroes[id], h=g.heroes.find(v=>v.id===id)
  const menu=navigation(heroes.map((v,i)=>{
    const points=talentPoints(g.heroes.find(hero=>hero.id===i))
    return tab('hero:'+i,v.name+(points?' <sup class="pd-good">+</sup>':''),i===id)
  }))
  const damage=def.damage*(h?1+(h.level-1)*.14+h.path[0]*.22+h.gear*.38:1)
  const range=def.range*(g.weather===3?.8:1)+(h?h.path[1]*.6:0)
  const attack=['Arcane Burst','Slowing Strike','Twin Arrows'][id]
  const intro=title('Heroes',g.heroes.length+' of '+heroes.length+' recruited',menu)+
    `<div class="pd-hero">${portrait(def.art)}<div><h3>${def.name}</h3><p>${def.role} · ${attack}</p>
      ${h?btn('locateHero:'+id,'Locate on map','pd-link'):'<small>Available to recruit</small>'}</div></div>`+
    stats([['Damage',fixed(damage)],['Range',fixed(range)],['Interval',def.delay+'s'],['Targets',(def.chain||1)+(h?.path[0]>=3?1:0)]])
  if(!h) return intro+section('Recruitment')+row(cost(def.cost,g.stock),btn('recruit:'+id,'Recruit '+def.name,'pd-main',!contains(g.stock,def.cost)),'pd-recruit')
  const points=talentPoints(h), gear=gearCosts[h.gear]
  const talents=h.path.map((rank,i)=>{
    const bonus=i?'2s slow':'One extra target'
    return row(`<b>${skills[id][i]}</b> · Rank ${rank}
      <small>${i?'+0.6 range':'+22% base damage'} per rank</small>
      <small class="${rank>=3?'pd-good':''}">${bonus}${rank<3?' at rank 3':''}</small>`,
      btn('skill:'+id+':'+i,'Train',points?'pd-main':'',!points))
  })
  const equipment=gear
    ? row(`<b>${gearNames[id][h.gear+1]}</b><small>+38% base damage</small>${cost(gear,g.stock)}`,
        btn('gear:'+id,'Equip','pd-main',!contains(g.stock,gear)))
    : ''
  return intro+section('Level '+h.level,h.xp+' / '+h.level*40+' XP')+bar(h.xp,h.level*40)+
    section('Talents',points+' point'+(points===1?'':'s')+' available')+talents.join('')+
    section('Equipment')+row(gearNames[id][h.gear],h.gear?'+'+h.gear*38+'% base damage':'Equipped')+equipment
}

function overview(sim) {
  const {g}=sim
  const alerts=[]
  if(sim.outage) alerts.push(link('mana',sim.outage+' unpowered'))
  if(g.stock.food<=g.people*2) alerts.push(link('population',goods('food','Low food')))
  if(sim.required>g.people) alerts.push(link('population',sim.required-g.people+' workers needed'))
  if(g.orders.length>sim.crews) alerts.push(link('freight',g.orders.length+' queued orders'))
  if(Object.values(sim.hub.out).some(n=>n>0)) alerts.push(link('inventory','Storage full'))
  const production=g.builds.filter(b=>B[b.id].out&&!b.plan&&!b.off)
  const conditions=weather[g.weather]
  const plan=sim.productionPlan()
  const rows=production.map(b=>{
    const status=sim.productionStatus(b,plan)
    const needed=Object.keys(B[b.id].input||{}).filter(k=>g.stock[k]<B[b.id].input[k])
    const output=sim.output(b)
    const message=status.startsWith('Needs ')?'Needs '+needed.map(k=>material(k,names[k],'pd-link pd-low')).join(', '):goods(output,esc(status))
    const target=sim.target(b)
    const detail=target?` · ${g.stock[output]}/${target} stored`:''
    return `<div class="pd-line">${building(b.id)}<span>${message}${detail}</span>${find(b)}</div>`
  })
  return (alerts.length?`<div class="pd-alert">${alerts.join('')}</div>`:'')+
    stats([['Nexus health',Math.ceil(sim.hub.hp)+' / '+B.nexus.hp*sim.hub.level],['Productivity',Math.round(sim.efficiency*100)+'%'],['Power used',fixed(sim.demand)+' / '+fixed(sim.supply)],['Crews busy',g.workers.length+' / '+sim.crews]])+
    row('<b>'+(g.weather?conditions[0]:'Clear skies')+'</b>'+(g.weather?'<small>'+conditions[2]+'</small>':''),Math.ceil(g.weatherAt-g.time)+'s left')+
    section('Production',production.length+' site'+(production.length===1?'':'s'))+
    (rows.join('')||'<p>No active production sites.</p>')
}

function recipe(sim,k) {
  const {g}=sim, buildings=Object.values(B)
  const sources=buildings.filter(d=>d.out===k||d.extra===k)
  const products=buildings.filter(d=>d.input?.[k])
  const region=biomes.findIndex(b=>b[2]===k)
  if(region>=0)sources.push(B.camp)
  const rows=sources.map(d=>{
    const where=d.id==='camp'?find(g.rifts[region],biomes[region][0]):d.node?'Near '+goods(d.node):d.river?'Riverbank':'Open ground'
    const components=d.input?Object.entries(d.input).map(([id,n])=>material(id,n+' '+names[id])).join(' + '):where
    const amount=d.id==='camp'?sim.yieldOf({...g.rifts[region],id:'camp'}):k===d.extra?(g.tech.bio0?6:3):sim.yieldOf(d)
    const unlock=d.need&&!g.tech[d.need]?link('tech:'+d.need,'Requires '+heading(tech[d.need].name)):''
    return row(`<b>${building(d.id)}</b> · ${amount} per batch<small>${components}</small>`,unlock)
  })
  if(k==='divinesparks') rows.push(row('Titan hunts and wave bosses',g.tech.rift?link('rifts','Portals'):link('tech:rift','Rift Walking')))
  if(products.length) rows.push(`<p>Used for · ${products.map(d=>material(d.out)).join(' · ')}</p>`)
  if(sim.hub.out[k]) rows.push(`<p class="pd-low">${sim.hub.out[k]} held at the Nexus · Storage full</p>`)
  return `<div class="pd-detail">${section(goods(k),g.stock[k]+' / '+sim.storage)}${rows.join('')}</div>`
}

function inventory(sim,st) {
  const {g}=sim
  return materials.map((tier,i)=>{
    const keys=tier.map(n=>n.toLowerCase().replaceAll(' ',''))
    const items=keys.map(k=>btn('material:'+k,`${miniature(k)}<span>${names[k]}<b>${g.stock[k]}</b></span>`,st.material===k?'pd-on':sim.hub.out[k]?'pd-low':g.stock[k]?'':'pd-empty'))
    return section('Tier '+['I','II','III','IV','V'][i])+`<div class="pd-store">${items.join('')}</div>`+
      (keys.includes(st.material)?recipe(sim,st.material):'')
  }).join('')
}

function population(sim){
  const {g}=sim
  const growth=sim.beds<=g.people?'No vacant beds':g.stock.food<=2*g.people?'Requires '+goods('food',(2*g.people+1)+' Food'):Math.ceil(18-g.growth)+'s'
  return stats([['Housing',g.people+' / '+sim.beds],['Happiness',g.happy+'%'],['Jobs',sim.required],['Available',sim.free]])+
    `<div class="pd-columns"><div>${section('Workforce')}${jobs.map((job,i)=>row(job,sim.roles[i])).join('')}</div><div>
    ${section('Growth')}${row('Next arrival',growth)}
    ${row(material('food'),'−'+fixed(g.people*60/42)+' / min')}
    ${row('Productivity',Math.round(sim.efficiency*100)+'%')}
    ${sim.required>g.people?'<p class="pd-low">Labor shortage · Production and research reduced</p>':''}
    ${!g.stock.food?'<p class="pd-low">Hunger is lowering happiness.</p>':''}
    ${g.tech.court?row('Knight bonus','+'+sim.roles[6]*4+'% damage'):link('tech:court','Royal Council')}
    </div></div>`
}

function mana(sim){
  const {g}=sim, without=sim.live.filter(b=>!b.ok)
  const failures=without.map(b=>row(building(b.id)+' · '+(b.relay?'Supply deficit':'Disconnected'),btn('site:'+b.num,'Locate','pd-link'),'pd-low'))
  const grids=[...sim.networks.values()].map((n,i)=>{
    const charge=n.bats.reduce((a,b)=>a+b.charge,0)
    const reserve=n.bats.length?' · '+fixed(charge)+' / '+n.bats.length*120+' reserve':''
    const storm=n.stable?' · Storm shield':''
    return row(`<b>Grid ${i+1}</b> · ${fixed(n.out)} / ${fixed(n.in)} power
      <small>${n.users.length} connected${reserve}${storm}</small>`,
      n.users.length?find(n.users[0]):'',n.in<n.out?'pd-low':'')
  })
  return stats([['Generated',fixed(sim.supply)],['Demand',fixed(sim.demand)],['Unpowered',sim.outage],['Spell mana',Math.floor(g.mana)+' / 100']])+
    (without.length?section('Outages','Conduit reach · '+B.wire.link+' tiles')+failures.join(''):'')+
    section('Local Grids')+grids.join('')
}

function freight(sim){
  const {g}=sim
  const modes={walk:'Porter',golem:'Golem',cart:'Cart',sky:'Skyship'}
  const types={haul:'Pickup',build:'Construction',upgrade:'Upgrade',salvage:'Salvage',gather:'Gather',repair:'Repairs',return:'Returning'}
  const waiting=sim.live.filter(b=>b!==sim.hub&&Object.values(b.out).some(v=>v>0))
  const active=g.workers.map(w=>row(`<b>${modes[w.mode]}</b> · ${w.back?'Returning':types[w.type]||'Delivery'}<small>${manifest(w.cargo)||'Empty'}</small>`,find(w)))
  const queue=waiting.map(b=>row(`<b>${building(b.id)}</b><small>${manifest(b.out)}</small>`,find(b)))
  const upgrade=['work','automation','flight'].find(id=>!g.tech[id])
  return stats([['Crews busy',g.workers.length+' / '+sim.crews],['Queued orders',g.orders.length],['Golems',sim.golems],['Skyships',sim.sky]])+
    section('In Transit',upgrade?link('tech:'+upgrade,heading(tech[upgrade].name)):'')+
    (active.join('')||'<p>All crews at the Nexus</p>')+
    (queue.length?section('Awaiting Pickup')+queue.join(''):'')
}

const supplies={6:'ironingots',10:'steel',11:'arcaneink',13:'runicplates',16:'artifactcomponents',17:'worldseed'}

export function campaignStep(sim){
  const {g}=sim
  if(g.lost||g.won)return {text:g.won?'Continent restored':'Kingdom fallen',cmd:'end'}
  if(g.active)return {text:'Defend the Nexus',cmd:'locate'}
  const i=quests.findIndex((_,n)=>!g.done.includes(n))
  const [,text,id]=quests[i]||[]
  if(typeof id==='string'){
    const plan=g.builds.find(b=>b.id===id&&b.plan)
    if(plan)return {text:'Building '+B[id].name,cmd:'site:'+plan.num}
    return {text,cmd:'pick:'+id,build:id}
  }
  if(supplies[i])return {text,cmd:'p:material:'+supplies[i]}
  const route={3:'locate',8:'research',9:'population',14:'p:open:tech:rift',15:'rifts',18:'rifts',19:'site:'+sim.hub.num}
  return {text:text||'Campaign',cmd:route[i]||'quests'}
}

function objectives(sim){
  const {g}=sim
  const step=campaignStep(sim)
  const icons={3:portrait('u4'),8:structureIcon('academy'),9:miniature('people'),14:structureIcon('portal'),15:structureIcon('claim'),18:structureIcon('portal'),19:structureIcon('nexus')}
  const route={
    8:link('research','Research'),9:link('population','Citizens'),
    14:link('tech:rift','Arcane'),15:link('rifts','Portals'),18:link('rifts','Portals'),
    19:find(sim.hub,'Nexus')
  }
  const stages=['Foundations','Expansion','Restoration']
  const pending=quests.map((_,i)=>i).filter(i=>!g.done.includes(i))
  let content=section('Reclaim Elderfall',g.done.length+' / '+quests.length)+bar(g.done.length,quests.length)
  if(g.won)content+=row('Continent restored','Complete','pd-good')
  if(pending.length)content+=`<div class="pd-reward">Per milestone ${goods('wood','15 Wood')} ${goods('stone','10 Stone')}</div>`
  const ranges=[[0,7],[7,14],[14,quests.length]]
  for(const [part,[start,end]] of ranges.entries()){
    const open=pending.filter(i=>i>=start&&i<end)
    const remaining=open.length
    content+=section(stages[part],remaining?(end-start-remaining)+' / '+(end-start):'Complete')
    for(const i of open){
      const [,goal,id]=quests[i]
      const unlock=B[id]?.need
      const destination=supplies[i]?material(supplies[i],'Recipe'):unlock&&!g.tech[unlock]
        ?link('tech:'+unlock,heading(tech[unlock].name)):i===pending[0]&&step.build
        ?btn('build:'+step.build,'Place','pd-main'):route[i]||''
      const art=B[id]?structureIcon(id):supplies[i]?miniature(supplies[i]):icons[i]
      content+=row(art?item(art,goal):goal,destination,'pd-goal')
    }
  }
  return content
}

function portals(sim){
  const {g}=sim
  const summary=section('Regions',sim.count+' / '+g.rifts.length+' purified')+bar(sim.count,g.rifts.length)
  const endgame=sim.count===g.rifts.length
  const requirement=endgame
    ?row(g.won?'The continent is free':g.stock.worldseed?'Restore the continent':material('worldseed','World Seed required'),find(sim.hub,'Nexus'))
    :!g.tech.rift?row('Seal portals and hunt titans',link('tech:rift','Rift Walking'))
    :row('Sealing cost · '+goods('mana','60 mana'),cost({enchantedstone:4,spellcomponents:2},g.stock))
  const regions=g.rifts.map(p=>{
    const b=biomes[p.b], held=sim.claim[index(p.x,p.y)], seen=sim.seen[index(p.x,p.y)]
    const bearing=['East','Southeast','South','Southwest','West','Northwest','North','Northeast'][(Math.round(Math.atan2(p.y,p.x)*4/Math.PI)+8)%8]
    const status=p.sealed?'Purified':held?'Claimed':seen?'Discovered':bearing
    return `<div class="pd-line"><span><b>${b[0]}</b><small>${goods(b[2])}</small></span>
      <span class="${held||p.sealed?'pd-good':''}">${status}</span>${find(p)}</div>`
  })
  return summary+requirement+regions.join('')
}

function history(sim){
  const {g}=sim
  return section('Recent Events',clock(g.time)+' elapsed')+
    (g.log.map(entry=>`<div class="pd-log"><time>${clock(entry.t)}</time><span>${esc(entry.text)}</span></div>`).join('')||'<p>No events recorded.</p>')
}

function map(sim){
  return section('Elderfall',sim.count+' / '+sim.g.rifts.length+' portals sealed')+
    '<canvas id="mini" aria-label="World map. Select a location to move there."></canvas>'
}
const realm = { realm:overview, map, inventory, population, mana, freight }
const journal = { quests:objectives, rifts:portals, history }
export function panel(page,ctx){
  const {sim}=ctx, st=state(sim)
  const selection=ctx.selected
  if(selection!==st.selection){
    if(selection?.kind==='hero') st.hero=selection.h.id
    if(selection?.kind==='rift') st.branch=tech.rift.branch
    st.selection=selection
  }
  st.page=page
  let content=''
  if(Object.hasOwn(realm,page)){
    const label=page==='inventory'?sim.storage+' capacity per material':sim.live.length+' active structures'
    content=title('The Realm',label,tabs(realmTabs,page))+realm[page](sim,st)
  } else if(Object.hasOwn(journal,page)){
    content=title('Campaign',sim.g.waves+(sim.g.waves===1?' wave':' waves')+' repelled',tabs(questTabs,page))+journal[page](sim)
  } else if(page==='research') content=research(sim,st)
  else if(page==='heroes') content=company(sim,st)
  else return ''
  return '<div class="pd">'+content+'</div>'
}

function reveal(selector){
  if(typeof document!=='undefined')queueMicrotask(()=>document.querySelector(selector)?.scrollIntoView({block:'nearest'}))
}

function switchTab(ctx,page){
  ctx.open(page)
  // A tab shares its dialog with the previous page, but the player should
  // always see the first item when switching research branches or heroes.
  if(typeof document!=='undefined')document.getElementById('dialog')?.scrollTo(0,0)
}

export function action(cmd,ctx){
  const {sim}=ctx, {g}=sim, st=state(sim)
  const [,verb,arg,opt] = cmd.split(':')
  const id=Number(arg), h=g.heroes.find(v=>v.id===id)
  if((g.lost||g.won)&&['study','recruit','skill','gear'].includes(verb))return
  switch(verb){
    case 'locateHero':
      if(h){
        ctx.close()
        ctx.center(h.x,h.y,{kind:'hero',h})
      }
      return
    case 'open':
      if(arg==='tech'&&Object.hasOwn(tech,opt)){
        st.branch=tech[opt].branch
        st.focus=opt
        st.selection=ctx.selected
        ctx.open('research')
        reveal('#study-'+opt)
      }else ctx.open(arg)
      return
    case 'find':
      ctx.close()
      ctx.center(id,Number(opt))
      return
    case 'site':{
      const b=sim.byId.get(id)
      if(b){
        ctx.close()
        ctx.center(b.x,b.y,{kind:'building',b})
      }
      return
    }
    case 'build':
      if(arg===campaignStep(sim).build&&B[arg]){
        ctx.close()
        ctx.build(arg)
      }
      return
    case 'material':
      if(!Object.hasOwn(names,arg))return
      st.material=st.material===arg&&st.page==='inventory'?null:arg
      ctx.open('inventory')
      if(st.material)reveal('.pd-detail')
      return
    case 'branch':
      if(!branches[id])return
      st.branch=id
      st.focus=null
      switchTab(ctx,'research')
      return
    case 'study':
      st.focus=null
      sim.study(arg)
      if(g.study?.id===arg)ctx.save()
      ctx.open('research')
      return
    case 'hero':
      if(!heroes[id])return
      st.hero=id
      st.selection=ctx.selected
      switchTab(ctx,'heroes')
      return
    case 'recruit':
      if(!h&&heroes[id]&&contains(g.stock,heroes[id].cost)){
        sim.recruit(id)
        ctx.save()
      }
      break
    case 'skill':
      if(talentPoints(h)&&[0,1].includes(+opt)){
        h.path[+opt]++
        ctx.save()
      }
      break
    case 'gear':
      if(h&&gearCosts[h.gear]&&contains(g.stock,gearCosts[h.gear])){
        transfer(g.stock,gearCosts[h.gear],-1)
        h.gear++
        ctx.save()
      }
      break
    default:return
  }
  ctx.open('heroes')
}
