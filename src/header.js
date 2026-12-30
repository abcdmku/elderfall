import {B, biomes, heroes, spells, weather} from './catalog.js'
import {spawnInfo} from './game.js'
import {campaignStep} from './panels.js'
import {miniature} from './miniatures.js'

const banner=`<svg aria-hidden="true" viewBox="0 0 38 67">
  <path d="M1 0h36l-1 62-17-8-17 8Z" fill="#8f3e29"/>
  <path d="M4 0h30l-2 56-13-6-14 6Z" fill="#ad5132"/>
  <path d="M5 0h9L9 54l-4 2Zm22 0h5l-1 55-8-4Z" fill="#f3a857" opacity=".17"/>
  <path d="M4 0l1 57 14-6.4L33 57l1-57-2 55-13-6-13 6Z" fill="#ecc47f"/>
  <path fill="#ffdfa3" d="m19 10-1 5-3 6 2.1-.7-1.8 4.5L13 28l2.9-.8-2.3 5-3.2 4 4.1-1.3-1.8 4.6-4.5 4.7 4.2-1.3-.2 1.9 4.4-2 .7 1.1-.1 5.2h2.4l-.2-5.9 2.9 1.7.1-1.6 5.3 2.1-.3-2.1 3.6 1.3-4.7-5.1-2-4.6 3.4 1.3-3.4-4.9-1.5-3.6 2.8 1-3.4-5.2-1.2-4.3 2.3 1.4L20.1 14Z"/>
</svg>`
const beast=`<svg aria-hidden="true" viewBox="0 0 30 29" fill="currentColor">
  <path fill-rule="evenodd" d="M0 7l8 6 2-8 5 5 5-5 2 8 8-6-5 11-2 6-8 4-8-4-2-6Zm6 7 3 5 4 2-1-3Zm18 0-6 4-1 3 4-2Zm-9 9-3-1 3 4 3-4Z"/>
</svg>`
const labels={wood:'Wood',stone:'Stone',ironore:'Iron Ore',food:'Food',mana:'Mana',people:'Citizens'}
const $=id=>document.getElementById(id)
const counters=new Map()
const timer=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0')

// Don't round a nearly affordable purchase up. The tooltip, accessible name
// and resource panel always have the exact amounts.
function amount(n,compact){
 if(n<(compact?1000:10000))return String(n)
 const scale=n>=1e6?1e6:1000
 const precision=n<10*scale?10:1
 return Math.floor(n*precision/scale)/precision+(scale===1000?'k':'M')
}

function resources(sim,button,html,glyph){
 const g=sim.g
 const compact=innerWidth<1100
 if(!counters.size){
   html('resources',Object.entries(labels).map(([id,name])=>button(
     id==='people'?'population':id==='mana'?'mana':'inventory',
     (id==='mana'?'<span class="vial">'+miniature(id)+glyph.lightning+'</span>':miniature(id))+
     '<small>'+name+'</small><output></output>',name,'res-'+id)).join(''))
   for(const id of Object.keys(labels)){
     const counter=$('resources').querySelector('.res-'+id)
     counter.dataset.resource=id
     counters.set(id,counter)
   }
 }
 for(const [id,node] of counters){
   const value=id==='people'?g.people+'/'+sim.beds:id==='mana'?Math.floor(g.mana):g.stock[id]
   const display=id==='people'?amount(g.people,true)+'/'+amount(sim.beds,true):amount(value,compact)
   const sub=id==='people'?g.happy+'% happiness':id==='mana'?Math.round(sim.supply)+' supply / '+sim.demand+' draw':sim.storage+' capacity'
   const warning=id==='mana'&&sim.outage?sim.outage+' unpowered · Open Mana Grid':
     id==='food'&&value<=0?'Food shortage':''
   const name=labels[id]+' '+value+(warning?' · '+warning:'')
   const output=node.lastElementChild
   node.classList.toggle('shortage',!!warning)
   if(node.getAttribute('aria-label')!==name)node.setAttribute('aria-label',name)
   if(output.textContent!==display){
     output.textContent=display
     output.classList.toggle('compact',id!=='people'&&display.length>=4)
     output.classList.toggle('long',display.length>5)
   }
   const tip=name+' · '+sub
   if(node.dataset.tip!==tip)node.dataset.tip=tip
 }
}

function task(tool,step,button){
 if(!tool)return button('objective',step.text+'<i aria-hidden="true">›</i>','','step'+(step.text.length>21?' long':''))
 let text
 if(B[tool])text='Build '+B[tool].name
 else if(tool.startsWith('spell')){
   const [name,,mana]=spells[+tool.at(-1)]
   text=name+' · '+mana+' mana'
 }else text='Moving '+heroes[+tool.at(-1)].name
 return '<span class="step current'+(text.length>21?' long':'')+'">'+text+'</span>'
}

export function drawHeader(sim,ui,speed,button,html,glyph){
 const g=sim.g,step=campaignStep(sim)
 const crest=$('crest')
 if(!crest.querySelector('svg')){
   html('crest',banner)
   crest.setAttribute('aria-label','Center on the keep')
 }
 const progress=sim.count+'/'+g.rifts.length
 html('objective',
   button('quests','<b>Elderfall</b><small>'+progress+'<i> portals<span> sealed</span></i></small>','Reclaim Elderfall · '+progress+' portals sealed','campaign')+
   task(ui.tool,step,button))
 resources(sim,button,html,glyph)
 const clock=$('clock')
 if(clock.dataset.speed!==String(speed)){
   html('clock',button('pause',speed?glyph.pause:glyph.play,(speed?'Pause':'Resume')+' · Space',speed?'':'on')+
     [1,2,4].map(i=>button('speed:'+i,i+'×',i+'× speed',speed===i?'on':'')).join('')+
     button('settings',glyph.gear,'Game menu'))
   clock.dataset.speed=speed
   for(const control of clock.querySelectorAll('[data-cmd^="speed:"]')){
     control.setAttribute('aria-pressed',String(control.classList.contains('on')))
   }
 }
 const active=g.active,wave=g.wave+(active?0:1)
 const portal=sim.wavePortal
 const title=active||portal?'Wave '+wave:'At peace'
 const foes=g.monsters.length+g.spawn.length
 const remaining=active?amount(foes,true)+(foes===1?' foe':' foes'):portal?timer(Math.ceil(g.wait)):''
 const tip=active?'Locate attackers':portal?spawnInfo(wave)+' · '+biomes[portal.b][0]:'Portals'
 const [name,icon,detail]=weather[g.weather]
 html('waves',button('locate',(active||portal?beast:'')+'<b>'+title+'</b>'+(!speed?'<strong>Paused</strong>':'')+'<span></span>',tip,'threat'+
   (!speed?' paused':active?' active':portal&&g.wait<25?' urgent':''))+
   (g.weather?'<span class="weather" role="img" aria-label="'+name+' · '+detail+'" data-tip="'+name+' · '+detail+'">'+glyph[icon]+'<b>'+name+'</b></span>':''))
 const threat=$('waves').querySelector('.threat'),countdown=threat.querySelector('span')
 const label=(!speed?'Paused · ':'')+title+' '+(active&&foes>=1000?foes+' foes':remaining)+' · '+tip
 if(threat.getAttribute('aria-label')!==label){
   if(countdown.textContent!==remaining)countdown.textContent=remaining
   threat.setAttribute('aria-label',label)
   threat.classList.toggle('long',title.length+remaining.length>14)
   const interval=g.wave?Math.max(55,98-g.wave):150
   threat.style.setProperty('--remaining',active?1:Math.min(1,g.wait/interval))
 }
 return step
}