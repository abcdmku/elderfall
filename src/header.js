import {biomes, weather} from './catalog.js'
import {spawnInfo} from './game.js'
import {campaignStep} from './panels.js'
import {miniature} from './miniatures.js'

const banner=`<svg aria-hidden="true" viewBox="0 0 38 67">
  <path d="M1 0h36l-1 62-17-8-17 8Z" fill="#95452c"/>
  <path d="M4.4 0v57l14.6-6.4L33.6 57V0h-1.2v55.2L19 49.3 5.6 55.2V0Z" fill="#d59c65"/>
  <path fill="#ffdfa3" d="m19 10-1 5-3 6 2.1-.7-1.8 4.5L13 28l2.9-.8-2.3 5-3.2 4 4.1-1.3-1.8 4.6-4.5 4.7 4.2-1.3-.2 1.9 4.4-2 .7 1.1-.1 5.2h2.4l-.2-5.9 2.9 1.7.1-1.6 5.3 2.1-.3-2.1 3.6 1.3-4.7-5.1-2-4.6 3.4 1.3-3.4-4.9-1.5-3.6 2.8 1-3.4-5.2-1.2-4.3 2.3 1.4L20.1 14Z"/>
</svg>`
const beast=`<svg aria-hidden="true" viewBox="0 0 30 29" fill="currentColor">
  <path fill-rule="evenodd" d="M0 7l8 6 2-8 5 5 5-5 2 8 8-6-5 11-2 6-8 4-8-4-2-6Zm6 7 3 5 4 2-1-3Zm18 0-6 4-1 3 4-2Zm-9 9-3-1 3 4 3-4Z"/>
</svg>`
const labels={wood:'Wood',stone:'Stone',ironore:'Iron Ore',food:'Food',mana:'Mana',people:'Citizens'}
const $=id=>document.getElementById(id)
const counters=new Map()
const timer=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0')

function resources(sim,button,html,glyph){
 const g=sim.g
 if(!counters.size){
   html('resources',Object.entries(labels).map(([id,name])=>button(
     id==='people'?'population':id==='mana'?'mana':'inventory',
     (id==='mana'?'<span class="vial">'+miniature(id)+glyph.lightning+'</span>':miniature(id))+
     '<output></output>',name,'res-'+id)).join(''))
   for(const id of Object.keys(labels)){
     const counter=$('resources').querySelector('.res-'+id)
     counter.dataset.resource=id
     counters.set(id,counter)
   }
 }
 for(const [id,node] of counters){
   const value=id==='people'?g.people+'/'+sim.beds:id==='mana'?Math.floor(g.mana):g.stock[id]
   const sub=id==='people'?g.happy+'% happiness':id==='mana'?Math.round(sim.supply)+' supply / '+sim.demand+' draw':sim.storage+' capacity'
   const warning=id==='mana'&&sim.outage?sim.outage+' unpowered · Open Mana Grid':
     id==='food'&&value<=0?'Food shortage':''
   const name=labels[id]+' '+value+(warning?' · '+warning:'')
   const output=node.lastElementChild
   node.classList.toggle('shortage',!!warning)
   if(node.getAttribute('aria-label')!==name)node.setAttribute('aria-label',name)
   if(output.textContent!==String(value)){
     output.textContent=value
     output.classList.toggle('long',String(value).length>4)
   }
   node.dataset.tip=name+' · '+sub
 }
}

export function drawHeader(sim,ui,speed,button,html,glyph){
 const g=sim.g,step=campaignStep(sim)
 const crest=$('crest')
 if(!crest.querySelector('svg')){
   html('crest',banner)
   crest.setAttribute('aria-label','Center on the keep')
 }
 const progress=sim.count+' / '+g.rifts.length
 html('objective',
   button('quests','<b><i>Reclaim </i>Elderfall</b><small>'+progress+'<i> portals sealed</i></small>','Reclaim Elderfall · '+progress+' portals sealed','campaign')+
   button('objective',step.text+'<i aria-hidden="true">›</i>','','step'))
 $('objective').querySelector('.step').hidden=!!ui.tool
 resources(sim,button,html,glyph)
 html('clock',button('pause',speed?glyph.pause:glyph.play,(speed?'Pause':'Resume')+' · Space',speed?'':'on')+
   [1,2,4].map(i=>button('speed:'+i,i+'×',i+'× speed',speed===i?'on':'')).join('')+
   button('settings',glyph.gear,'Game menu'))
 const active=g.active,wave=g.wave+(active?0:1)
 const portal=sim.wavePortal
 const title=active||portal?'Wave '+wave:'At peace'
 const remaining=active?(g.monsters.length+g.spawn.length)+' foes':portal?timer(Math.ceil(g.wait)):''
 const tip=active?'Locate attackers':portal?spawnInfo(wave)+' · '+biomes[portal.b][0]:'Portals'
 const [name,icon,detail]=weather[g.weather]
 html('waves',button('locate',(active||portal?beast:'')+'<b>'+title+'</b><span></span>',tip,'threat'+
   (active||portal&&g.wait<25?' urgent':''))+
   (g.weather?'<span class="weather" data-tip="'+detail+'">'+glyph[icon]+'<b>'+name+'</b></span>':''))
 const countdown=$('waves').querySelector('.threat span')
 if(countdown.textContent!==remaining){
   countdown.textContent=remaining
   countdown.parentElement.setAttribute('aria-label',title+' '+remaining+' · '+tip)
   const interval=g.wave?Math.max(55,98-g.wave):150
   countdown.parentElement.style.setProperty('--remaining',active?'100%':Math.min(100,100*g.wait/interval)+'%')
 }
 return step
}
