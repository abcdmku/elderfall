import {portrait} from './miniatures.js'

// The game is paused while one of these views is open. Slot data comes from
// browser storage, so display only numeric fields and fixed labels.
const number=value=>Number.isSafeInteger(value)&&value>=0?value:0
function elapsed(time){
 const seconds=number(Math.floor(time))
 const pad=n=>String(n).padStart(2,'0')
 const minutes=Math.floor(seconds/60)
 return (minutes<60?minutes:Math.floor(minutes/60)+':'+pad(minutes%60))+':'+pad(seconds%60)
}
const progress=s=>s.won?'Restored':s.lost?'Fallen':s.wave?'Wave '+number(s.wave):'Before wave 1'
const summary=s=>progress(s)+' · '+elapsed(s.time)
const scene='<div class="menu-scene" aria-hidden="true"></div>'
const status='<span id="slotStatus" role="status"></span>'
const action=(cmd,text,style='',extra='')=>
 `<button type="button" data-cmd="${cmd}" class="${style}" ${extra}>${text}</button>`
const toggle=(cmd,label,on)=>action(cmd,label+'<b>'+(on?'On':'Off')+'</b>','menu-toggle',
 `aria-pressed="${on}" aria-label="${label}"`)

function slotRow(i,s){
 const actions=s?
   action('settings','Replace','menu-replace',`data-resource="overwrite:${i}" aria-label="Replace slot ${i}"`)+
   action('load:'+i,'Load','menu-slot-action',`aria-label="Load slot ${i}"`):
   action('save:'+i,'Save','menu-slot-action',`aria-label="Save to slot ${i}"`)
 return `<div class="menu-slot${s?' filled':''}">
   <span>${i}</span>
   <div>${s?progress(s)+'<small>'+elapsed(s.time)+'</small>':'Empty slot'}</div>
   ${actions}
 </div>`
}

function confirmMenu(g,slot,previous,resource){
 const replace=!!previous
 const title=replace?'Replace slot '+slot+'?':'Start a new kingdom?'
 const risk=replace?'The previous save will be lost.':'This replaces your autosave.'
 const detail=replace?
   `<dl class="menu-comparison"><dt>Slot ${slot}</dt><dd>${summary(previous)}</dd>
     <dt>Current game</dt><dd>${summary(g)}</dd></dl>`:
   '<p>Your manual saves and your heroes’ experience, skills and equipment carry over.</p>'
 const back=resource==='end'?'end':'settings'
 return `<div class="menu menu-confirm">${scene}
   <div class="menu-copy">
     <h2 id="menuTitle">${title}</h2>
     <p class="menu-warning">${risk}</p>${detail}${status}
     <div class="menu-pair">
       ${action(back,'Cancel')}
       ${replace?action('save:'+slot,'Replace slot '+slot,'menu-confirm-action'):action('start','Start campaign','menu-confirm-action')}
     </div>
   </div>
 </div>`
}

function outcome(sim,read){
 const g=sim.g
 const heading=g.won?'Elderfall restored':'The Nexus has fallen'
 const story=g.won?'The World Seed has taken root. All eight regions are free of corruption.':
   'Your heroes keep their training and equipment for the next campaign.'
 const load=[1,2,3].some(i=>read('slot'+i))
 const next=g.won?'close':load?'settings':'new'
 const links=[['close','View final map'],['settings',load?'Load a save':'Saved kingdoms'],['new','New campaign']]
 const link=([id,label])=>action(id,label,id===next?'menu-gold':'',id==='new'?'data-resource="end"':'')
 const stats=[['Waves',g.waves],['Foes slain',g.kills],['Sealed',sim.count+'/'+g.rifts.length],['Time',elapsed(g.time)]]
 return `<div class="menu menu-result ${g.won?'won':'lost'}">
   <div class="menu-scene" aria-hidden="true">${g.won?'':portrait('u8')}</div>
   <div class="menu-copy">
     <div class="menu-ending">${g.won?'Victory':'Defeat'}</div>
     <h2 id="menuTitle">${heading}</h2><p>${story}</p>
     <dl class="menu-tally">${stats.map(([label,n])=>`<div><dt>${label}</dt><dd>${n}</dd></div>`).join('')}</dl>
     ${link(links.find(([id])=>id===next))}
     <div class="menu-pair">${links.filter(([id])=>id!==next).map(link).join('')}</div>
   </div>
 </div>`
}

export function menu(page,sim,{muted,grid,storageOK,read,resource}){
 const g=sim.g
 if(page==='end')return outcome(sim,read)
 if(page==='new')return confirmMenu(g,null,null,resource)
 const slot=/^overwrite:([123])$/.exec(resource)?.[1]
 const previous=slot&&read('slot'+slot)
 if(previous)return confirmMenu(g,slot,previous,resource)
 const ended=g.won||g.lost
 return `<div class="menu menu-settings">
   <div class="menu-session">${scene}
     <div class="menu-copy">
       <h2 id="menuTitle">${ended?'Game menu':'Game paused'}</h2>
       <p class="menu-meta">World ${number(g.seed)} · ${elapsed(g.time)} elapsed</p>
       ${action('close',ended?'View final map':'Resume game','menu-gold')}
       <div class="menu-pair">${toggle('mute','Sound',!muted)}${toggle('grid','Mana grid',grid)}</div>
     </div>
   </div>
   <div class="menu-saves">
     <div class="menu-storage">
       <h3>Saved kingdoms</h3>${status}
       ${storageOK?'':'<span class="menu-warning">Browser storage unavailable</span>'}
     </div>
     <div class="menu-slots">${[1,2,3].map(i=>slotRow(i,read('slot'+i))).join('')}</div>
     ${action('new','New campaign','menu-new')}
   </div>
 </div>`
}
