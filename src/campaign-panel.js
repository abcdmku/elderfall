import { B, tech, biomes, heroes, weather } from './catalog.js'
import { quests } from './game.js'
import { index } from './world.js'
import { miniature, structureIcon, portrait } from './miniatures.js'
import { waveSource } from './minimap.js'
import { heading, esc, clock, item, goods, btn, link, tabs, title, row, bar, cost } from './panel-kit.js'

const questTabs = { quests:'Milestones', rifts:'Portals', history:'Chronicle' }
const supplies={6:'ironingots',10:'steel',11:'arcaneink',13:'runicplates',16:'artifactcomponents',17:'worldseed'}

export function campaignStep(sim){
  const {g}=sim
  if(g.lost||g.won)return {text:g.won?'Continent restored':'Kingdom fallen',cmd:'end'}
  // Restoration can be reached without completing every optional milestone.
  // Match Game.restore(), including the last enemy projectile in flight.
  const sealed=sim.count===g.rifts.length
  if(g.active||sealed&&g.monsters.length)return {text:'Defend the Nexus',cmd:'locate',defending:true}
  if(sealed){
    if(!g.tech.world)return {text:'Research World Shaping',cmd:'p:open:tech:world',final:'Research'}
    if(!g.stock.worldseed)return {text:'Deliver a World Seed',cmd:'p:material:worldseed',final:'Recipe',goal:17}
    if(g.shots.some(s=>s.enemy))return {text:'Defend the Nexus',cmd:'site:'+sim.hub.num,final:'Nexus'}
    return {text:'Plant World Seed',cmd:'site:'+sim.hub.num,final:'Nexus',goal:19}
  }
  if(g.stock.worldseed)return {text:'Seal remaining portals',cmd:'rifts',final:'Portals',goal:18}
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

const stages=[['Foundations',0,7],['Expansion',7,14],['Restoration',14,quests.length]]
const symbols={3:portrait('u4'),8:structureIcon('academy'),9:miniature('people'),14:structureIcon('portal'),
  15:structureIcon('claim'),18:structureIcon('portal'),19:structureIcon('nexus')}
function art(i){
  const id=quests[i][2]
  return typeof id==='string'?structureIcon(id):symbols[i]||miniature(supplies[i])
}

function destination(sim,i,current){
  const {g}=sim, id=quests[i][2], style=current?'pd-main':'pd-link'
  const target=(cmd,label)=>btn(cmd,label,style)
  if(supplies[i])return target('material:'+supplies[i],'Recipe')
  if(typeof id==='string'){
    const build=g.builds.find(b=>b.id===id&&b.plan)
    if(build)return target('site:'+build.num,'Locate')
    const unlock=B[id].need
    if(unlock&&!g.tech[unlock])return target('open:tech:'+unlock,current?'Research':heading(tech[unlock].name))
    return current?target('build:'+id,'Place'):''
  }
  const route={
    3:['open:rifts','Portals'],8:['open:research','Research'],9:['open:population','Citizens'],
    14:['open:tech:rift','Research'],15:['open:rifts','Portals'],18:['open:rifts','Portals'],
    19:['site:'+sim.hub.num,'Nexus']
  }
  return route[i]?target(...route[i]):''
}

function objectives(sim){
  const {g}=sim,step=campaignStep(sim)
  const pending=quests.map((_,i)=>i).filter(i=>!g.done.includes(i))
  const ended=g.won||g.lost,defending=step.defending
  const current=ended||defending?null:step.final?step.goal:pending[0]
  const target=g.monsters[0]||g.rifts[g.spawn[0]?.b]
  const focus=defending&&target?portrait('u'+(4+(target.kind||0))):g.won||step.goal===19?miniature('worldseed'):
    current!=null?art(current):structureIcon('nexus')
  const action=step.final?btn(step.cmd==='rifts'?'open:rifts':step.cmd.replace(/^p:/,''),step.final,'pd-main'):
    defending&&target?btn('find:'+target.x+':'+target.y,'Locate','pd-main'):
    current!=null?destination(sim,current,true):''
  const subtitle=g.won?'Victory':g.lost?'Defeat':g.active?'Wave '+g.wave:step.final?'Restoration':current!=null?'Next · '+quests[current][0]:'Campaign'
  let content=`<section class="cp-focus">${focus}<div><small>${subtitle}</small><h3>${step.text}</h3></div>${action}</section>`
  if(!g.won&&!g.lost)content+=`<div class="cp-reward">Per milestone ${goods('wood','+15 Wood')} ${goods('stone','+10 Stone')}</div>`
  for(const [name,start,end] of stages){
    const open=pending.filter(i=>i>=start&&i<end)
    const complete=end-start-open.length
    content+=`<div class="cp-stage"><h3>${name}</h3>${bar(complete,end-start)}<span>${open.length?complete+' / '+(end-start):'Complete'}</span></div>`
    if(ended)continue
    for(const i of open){
      if(i===current)continue
      content+=row(item(art(i),quests[i][1]),destination(sim,i,false),'pd-goal')
    }
  }
  return content
}

const directions=['East','Southeast','South','Southwest','West','Northwest','North','Northeast']
function portals(sim){
  const {g}=sim
  const endgame=sim.count===g.rifts.length
  const source=waveSource(sim)
  const focus=source||sim.hub
  const name=source?biomes[source.b][0]:'Nexus'
  const label=source?(g.active?'Wave '+g.wave:'Next wave'):'Home'
  const map=`<div class="cp-map">
    <canvas id="mini" aria-label="Map of Elderfall. Select a location to move the view."></canvas>
    <div class="cp-map-info">
      <small>${source?'<span class="cp-number cp-next">'+(source.b+1)+'</span>':''}${label}</small><b>${name}</b>
      ${btn('find:'+focus.x+':'+focus.y,'Locate','pd-main')}
      <div class="cp-key"><span>Open</span><span>Sealed</span><span>View</span></div>
    </div>
  </div>`
  const requirement=endgame
    ?row(campaignStep(sim).text,btn('site:'+sim.hub.num,'Nexus','pd-link'))
    :!g.tech.rift?row('Seal portals and hunt titans',link('tech:rift','Rift Walking'))
    :`<div class="cp-seal">Per seal ${goods('mana','60 Mana')}${cost({enchantedstone:4,spellcomponents:2},g.stock)}</div>`
  const regions=g.rifts.map(p=>{
    const b=biomes[p.b], held=sim.claim[index(p.x,p.y)], seen=sim.seen[index(p.x,p.y)]
    const bearing=directions[(Math.round(Math.atan2(p.y,p.x)*4/Math.PI)+8)%8]
    const status=p.sealed?'Sealed':held?'Claimed':seen?'Discovered':'Unexplored'
    return btn('find:'+p.x+':'+p.y,`<span class="cp-number">${p.b+1}</span>
      <span><b>${b[0]}</b><small>${goods(b[2])}</small></span>
      <span class="cp-bearing">${status}<small>${bearing}</small></span><span aria-hidden="true">›</span>`,
      'cp-region'+(p.sealed?' cp-sealed':p===source?' cp-next':''))
  })
  return map+requirement+`<div class="pd-regions">${regions.join('')}</div>`
}

function eventArt(text){
  const i=quests.findIndex(([name])=>name===text)
  if(i>=0)return art(i)
  const hero=heroes.find(h=>text.startsWith(h.name+' '))
  if(hero)return portrait(hero.art)
  if(/titan/i.test(text))return portrait('u10')
  if(/siege captain/i.test(text))return portrait('u7')
  if(/invasion|catastrophe/i.test(text))return portrait('u4')
  if(/research/i.test(text))return structureIcon('academy')
  if(/reclaimed/i.test(text))return structureIcon('portal')
  if(/citizen/i.test(text))return miniature('people')
  const sky=weather.findIndex(([name])=>name===text)
  if(sky>=0)return structureIcon(['nexus','farm','cart','arrow','well','mage'][sky])
  const building=Object.values(B).find(b=>text===b.name+' destroyed!')
  return structureIcon(building?.id||'nexus')
}

function history(sim){
  const {g}=sim
  const entries=g.log.length?g.log:[{t:0,text:'Aldren claimed the Nexus · The Grasslands'}]
  return entries.map(entry=>{
    const [event,...detail]=entry.text.split(' · ')
    const danger=/invasion|catastrophe|approaching|destroyed|has fallen|answers the challenge/i.test(event)
    return `<div class="pd-log${danger?' cp-danger':''}">${eventArt(event)}
      <span><b>${esc(event)}</b>${detail.length?'<small>'+esc(detail.join(' · '))+'</small>':''}</span>
      <time>${clock(entry.t)}</time></div>`
  }).join('')
}

const journal={quests:objectives,rifts:portals,history}
export function campaign(page,sim){
  const {g}=sim
  const status=page==='rifts'?sim.count+' / '+g.rifts.length+' sealed':
    page==='quests'?g.done.length+' / '+quests.length+' complete':clock(g.time)+' elapsed'
  return title('Campaign',status,tabs(questTabs,page))+`<div class="cp">${journal[page](sim)}</div>`
}
