import {Game,spawnInfo,contains} from './game.js'
import {clamp,inside} from './world.js'
import {B,tabs,spells,heroes,names,weather,biomes,tech} from './catalog.js'
import {View} from './view.js'
import {buildCell} from './land.js'
import {symbol} from './symbols.js'
import {resourceArt} from './art/header.js'
import {campaignStep,panel,action as panelAction} from './panels.js'
import {inspect,action as inspectAction} from './inspect.js'
import {unlock,mute,play} from './audio.js'
import glyph from './glyphs.js'

const $=id=>document.getElementById(id)
const button=(cmd,content,tip='',cls='')=>`<button data-cmd="${cmd}" class="${cls}"${tip?' data-tip="'+tip+'" aria-label="'+tip.split(' · ')[0]+'"':''}>${content}</button>`
function html(id,str){
 const el=$(id)
 if(el.lastHTML!==str){let scroll=el.scrollTop;el.innerHTML=str;el.lastHTML=str;el.scrollTop=scroll}
}
const timer=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')
const cost=o=>Object.entries(o||{}).map(([k,n])=>n+' '+names[k]).join(' · ')
const label={wood:'Wood',stone:'Stone',ironore:'Iron Ore',food:'Food',mana:'Mana',people:'Citizens'}
const modals=['realm','mana','inventory','population','freight','research','heroes','rifts','history','quests','settings','new','end']
const prefix='elderfall:v1:'
let storageOK=true
function read(key){
 try{return JSON.parse(localStorage.getItem(prefix+key))}catch{return null}
}
function write(key,value){
 try{localStorage.setItem(prefix+key,JSON.stringify(value));return true}
 catch{if(storageOK)toast('Unable to save. Check available browser storage.','attack');storageOK=false;return false}
}
const legacy=read('legacy')||{}
let muted=!!read('muted')
mute(muted)
function load(slot){
 let state=read(slot)
 if(!state||state.version!==1)return null
 try{return new Game(state,undefined,legacy)}catch{return null}
}
let sim=load('auto')||new Game(null,undefined,legacy)
let view
let speed=1,lastSpeed=1,page='',tab=-1,started=false,pressed=false
const ui={tool:'',hover:null,selected:null,grid:false,cursor:null}
let lastFrame=performance.now(),lastHud=0,lastSave=0,carry=0,menuScroll=0
let pointer=null,touches=new Map(),pinch=0
const ctx={
 build(id){ui.selected=null;select(id);hud()},get sim(){return sim},get selected(){return ui.selected},legacy,open,close,save,toast,
 center(x,y,selected=null){ui.selected=selected;ui.hover=null;view.focus(x,y)},
 orderHero(id){ui.selected=null;ui.tool='hero'+id;hud()}
}
function save(slot='auto'){
 for(let {id,level,xp,path,gear} of sim.g.heroes){
    const old=legacy[id]
    if(!old||level>old.level||level===old.level&&xp>=old.xp)legacy[id]={level,xp,path,gear:Math.max(gear,old?.gear||0)}
 }
 write('legacy',legacy)
 return write(slot,sim.g)
}
function toast(text,kind='notice'){
 let node=document.createElement('div');node.className=kind;node.textContent=text
 $('notifications').append(node)
 while($('notifications').childElementCount>3)$('notifications').firstChild.remove()
 setTimeout(()=>node.remove(),3100)
}
function menu(){
 if(page==='new')return `<div class="menu"><h2>Found a new kingdom</h2><p>A new continent will replace your autosave. Manual saves and hero experience, skills and equipment carry over.</p>${button('start','Generate continent','','primary')}${button('settings','Go back')}</div>`
 if(page==='end'){
   let g=sim.g
   return `<div class="menu"><h2>${g.won?'The continent blooms':'The Nexus has fallen'}</h2><p>${g.won?'The World Seed took root. All eight regions are free of corruption.':'Your heroes remember their training. Load an earlier save or take them to a new world.'}</p><p>${g.waves} waves survived · ${g.kills} foes slain · ${sim.count} portals sealed · ${timer(g.time)}</p>${button('settings','Saved kingdoms')}${button('new','New campaign','','primary')}${button('close','View final map')}</div>`
 }
 return `<div class="menu"><h2>Game menu</h2><p>World ${sim.g.seed} · ${timer(sim.g.time)} elapsed · ${storageOK?'Autosaves every 12 seconds':'Browser storage unavailable'}</p>
 ${button('close','Return to the realm','','primary')}
 <div class="line">${button('mute',glyph[muted?'speaker-slash':'speaker-high']+(muted?' Sound off':' Sound on'))}${button('grid',glyph.lightning+(ui.grid?' Hide grid':' Mana grid'))}</div>
 <hr><h3>Saved kingdoms</h3>
 ${[1,2,3].map(i=>{
  const s=read('slot'+i)
  return `<div class="line"><span>Slot ${i}<small>${s?'Wave '+s.wave+' · '+timer(s.time):'Empty'}</small></span>${button('save:'+i,s?'Overwrite':'Save')}${s?button('load:'+i,'Load'):''}</div>`
 }).join('')}
 <hr>${button('new','New campaign')}</div>`
}
function changeSim(newSim){
 sim=newSim;view.sim=sim;view.focus(0,0);view.z=1;view.refresh()
 ui.grid=false;tab=-1;speed=lastSpeed=1;ui.selected=null;ui.hover=null;ui.tool='';ui.cursor=null;carry=0
 view.draw(sim.g.time,ui)
 lastFrame=performance.now()
 save();close()

}
function open(next){
 const same=page===next
 menuScroll=same?$('dialog').scrollTop:0
 tab=-1;page=next;ui.tool='';$('tooltip').hidden=true;$('veil').hidden=false
 $('dialog').classList.toggle('narrow',['settings','new','end'].includes(next))
 html('content',panel(next,ctx)||menu())
 $('dialog').scrollTop=menuScroll
 if(!same)$('dismiss').focus({preventScroll:true})
 hud()
}
function close(){
 if(page){page='';$('veil').hidden=true;$('dismiss').blur()}
 else{ui.selected=null;ui.tool='';tab=-1}
 $('tooltip').hidden=true;hud()
}
function select(id){
 const d=B[id]
 if(!d)return
 if(d.need&&!sim.g.tech[d.need]){panelAction('p:open:tech:'+d.need,ctx);return}
 tab=-1;ui.tool=ui.tool===id?'':id;ui.selected=null;play('select')
}
function list(){return Object.values(B).filter(d=>d.tab===tab&&(!d.need||sim.g.tech[d.need]))}
function chooseSpell(id){
 if(sim.g.spell[id]>0||sim.g.mana<spells[id][2]){toast('Spell on cooldown or insufficient mana.');return}
 tab=-1;ui.tool=ui.tool==='spell'+id?'':'spell'+id;ui.selected=null
}
function act(cmd){
 ui.hover=null
 if(cmd==='objective')cmd=campaignStep(sim).cmd
 const [key,arg]=cmd.split(':'),i=+arg
 $('tooltip').hidden=true
 unlock();play('click')
 if(key==='p'){panelAction(cmd,ctx);hud();return}
 if(key==='i'){inspectAction(cmd,ctx);hud();return}
 if(modals.includes(cmd)){open(cmd);return}
 switch(key){
   case 'close':close();return
   case 'cancel':ui.tool='';ui.selected=null;break
   case 'mute':muted=!muted;mute(muted);if(!muted)unlock();write('muted',muted);open(page);break
   case 'grid':ui.grid=!ui.grid;close();break
   case 'save':if(save('slot'+i)){open(page);toast('Saved to slot '+i)}break
   case 'load':{const other=load('slot'+i);if(other)changeSim(other);else toast('Save could not be loaded.','attack');break}
   case 'start':save();changeSim(new Game(null,undefined,legacy));break
   case 'speed':speed=i;if(i)lastSpeed=i;break
   case 'pause':speed=speed?0:lastSpeed;break
   case 'site':{
     const b=sim.byId.get(i)
     if(b){tab=-1;ui.tool='';ctx.center(b.x,b.y,{kind:'building',b})}
     break
   }
   case 'home':view.focus(0,0);ui.selected=null;view.zoom(1);break
   case 'zoom':view.zoom(view.z*(i>0?1.2:1/1.2));break
   case 'locate':{
     const p=sim.g.monsters[0]||sim.g.rifts[sim.g.spawn[0]?.b]||sim.wavePortal
     if(p)ctx.center(p.x,p.y);else open('rifts')
     break
   }
   case 'tab':tab=tab===i?-1:i;ui.tool='';ui.selected=null;break
   case 'pick':select(arg);break
   case 'spell':chooseSpell(i);break
 }
 hud()
}

function drawToolbar(build){
  html('tabs',tabs.map((n,i)=>button('tab:'+i,symbol(['gather','kingdom','defense','mana','industry','logistics'][i])+'<span>'+n+'</span>','',tab===i?'on':B[build]?.tab===i?'next':'')).join(''))
  $('choices').hidden=tab===-1
  if(tab<0)return
  html('choices',list().map(d=>button('pick:'+d.id,
    symbol(d.id)+'<span>'+d.name+'</span><small>'+Object.entries(d.cost).map(([key,n])=>'<span class="'+(sim.g.stock[key]<n?'error':'')+'">'+symbol(key)+n+'</span>').join('')+'</small>','',d.id===build?'option next':'option')).join(''))
}
const counters=new Map()
function updateResources(g){
 if(!counters.size){
   html('resources',Object.entries(label).map(([k,n])=>button(
     k==='people'?'population':k==='mana'?'mana':'inventory',
     resourceArt(k)+'<span><small>'+n+'</small><output></output></span>',n,'res-'+k)).join(''))
   for(const k of Object.keys(label))counters.set(k,$('resources').querySelector('.res-'+k+' output'))
 }
 for(const [k,output] of counters){
   const value=k==='people'?g.people+'/'+sim.beds:k==='mana'?Math.floor(g.mana):g.stock[k]
   const sub=k==='people'?g.happy+'% happiness':k==='mana'?Math.round(sim.supply)+' supply / '+sim.demand+' draw':sim.storage+' capacity'
   if(output.textContent!==String(value))output.textContent=value
   const button=output.closest('button')
   button.dataset.tip=label[k]+' · '+sub
   button.setAttribute('aria-label',label[k]+' '+value)
 }
}
function hud(){
 const g=sim.g
 if(pressed||!view)return
 if(ui.selected?.b&&!sim.byId.has(ui.selected.b.num))ui.selected=null
 $('inspect').hidden=!ui.selected
 if(ui.selected)html('inspect',inspect(ctx))
 const step=campaignStep(sim)
 $('objective').hidden=!!ui.selected||!!ui.tool
 if(!$('objective').hidden)html('objective',
   button('quests','Reclaim Elderfall <span>'+sim.count+' / 8 portals</span>','Campaign','campaign')+
   button('objective',step.text+'<span aria-hidden="true">›</span>','','step'))
 updateResources(g)
 html('clock',button('pause',glyph.pause,'Pause · Space',!speed?'on':'')+
  [1,2,4].map(i=>button('speed:'+i,i+'×',i+'× speed',speed===i?'on':'')).join('')+button('settings',glyph.gear,'Game menu'))
 html('rail',button('research','Research','Research · R',g.study?'studying':'')+button('heroes','Heroes')+button('realm','Realm','Kingdom overview'))
 const active=g.active,wave=g.wave+(active?0:1),waveName=active||sim.wavePortal?'Wave '+wave:'At peace'
 const subtitle=active?(g.monsters.length+g.spawn.length)+' foes':sim.wavePortal?timer(Math.ceil(g.wait)):''
 const p=sim.wavePortal
 const regionName=biomes[sim.region(view.x,view.y)][0]
 const weatherName=weather[g.weather]
 const source=active?g.rifts[g.spawn[0]?.b]:p
 const approach=source?biomes[source.b][0]:active?'Under attack':''
 html('waves',button('locate',glyph.sword+'<b>'+waveName+'<small>'+approach+'</small></b><span>'+subtitle+'</span>',active?'Locate attackers':p?spawnInfo(wave)+' · '+biomes[p.b][0]:'Portals',active||p&&g.wait<25?'threat urgent':'threat')+
   (g.weather?'<span class="weather" data-tip="'+weatherName[2]+'">'+glyph[weatherName[1]]+weatherName[0]+'</span>':''))
 $('mini').title=regionName
 html('spells',spells.map(([n,k,m,,desc],i)=>button('spell:'+i,symbol(['fire','ice','heal'][i])+'<small>'+'QEF'[i]+'</small><strong>'+(g.spell[i]?Math.ceil(g.spell[i]):'')+'</strong>',n+' · '+m+' mana · '+desc,(ui.tool==='spell'+i?'chosen ':'')+(g.spell[i]||g.mana<m?'cool':''))).join(''))
 drawToolbar(ui.tool?null:step.build)
 let msg='',tool=ui.tool,d=B[tool]
 if(d)msg='<b>'+d.name+'</b> &nbsp; '+(d.node?'Near '+names[d.node].toLowerCase():d.line?'Drag to build':cost(d.cost))
 else if(tool.startsWith('spell'))msg=spells[+tool.at(-1)][0]+' · Choose a target'
 else if(tool.startsWith('hero'))msg=heroes[+tool.at(-1)].name+' · Choose a destination'
 else if(!speed)msg='Paused '+button('pause','Resume')
 else if(ui.grid)msg='Mana grid · '+Math.floor(sim.supply)+' supply / '+sim.demand+' draw'+button('grid',glyph.x)
 else if(sim.outage)msg=button('mana',glyph.lightning+' '+sim.outage+' without power')
 else if(g.stock.food<=0)msg=button('population','Food shortage')
 else if(g.study)msg=button('research',tech[g.study.id].name+' · '+Math.ceil(g.study.left/sim.science)+'s')
 $('hint').hidden=!msg||tab!==-1
 if(msg)html('hint',msg+(tool?button('cancel',glyph.x,'Cancel'):''))
 $('world').style.cursor=ui.tool?'crosshair':ui.hover&&ui.hover.kind!=='tile'?'pointer':'grab'
}
function tooltip(e){
 const target=e.target.closest('button,[data-tip]')
 if(!target||page||e.pointerType==='touch'){$('tooltip').hidden=true;return}
 let text=target.dataset.tip||'',k=target.dataset.cmd||''
 if(k.startsWith('pick:')){
   const d=B[k.slice(5)]
   text=`<b>${d.name}</b><br>${d.desc}${d.node?'<br>Near '+names[d.node]:''}${d.out?'<br>'+(d.input?cost(d.input)+' → ':'')+d.qty+' '+(names[d.out]||'regional resources')+' / '+d.sec+'s':''}${d.damage?'<br>'+d.damage+' damage · '+d.range+' range':''}${d.power?'<br>'+d.power+' mana draw':''}${d.source?'<br>+'+d.source+' mana supply':''}<br><strong class="${contains(sim.g.stock,d.cost)?'':'error'}">${cost(d.cost)}</strong>${d.need&&!sim.g.tech[d.need]?'<br>Research '+tech[d.need].name+' to unlock.':''}`
 }
 const el=$('tooltip')
 el.hidden=!text
 if(!text)return
 html('tooltip',text)
 const b=target.getBoundingClientRect()
 el.style.left=clamp(b.left+b.width/2-el.offsetWidth/2,6,innerWidth-el.offsetWidth-6)+'px'
 el.style.top=(b.top>el.offsetHeight+18?b.top-el.offsetHeight-9:b.bottom+9)+'px'
}
function place(x,y,drag=false,repeat=false,touch=false){
 const point=view.point(x,y),{x:a,y:b}=point
 const {x:i,y:j}=B[ui.tool]?buildCell(sim,point):{x:Math.round(a),y:Math.round(b)}
 if(!inside(i,j))return
 if(sim.g.lost||sim.g.won){open('end');return}
 if(B[ui.tool]){
   let err=sim.place(ui.tool,i,j)
   if(err){if(!drag){if(touch||!ui.cursor)toast(err,'attack');play('error')}return}
   play('place')
   if(!B[ui.tool].line&&!repeat)ui.tool=''
 }else if(ui.tool.startsWith('spell')){
   const id=+ui.tool.at(-1)
   if(sim.cast(id,a,b)){play(['fire','ice','heal'][id]);ui.tool=''}else toast('Target explored land with enough mana.')
 }else if(ui.tool.startsWith('hero')){
   let h=sim.g.heroes.find(h=>h.id===+ui.tool.at(-1));h.tx=i;h.ty=j;ui.tool='';play('select')
 }else {
   if(tab>=0){tab=-1;hud();return}
   const at=view.pick(x,y)
   ui.selected=at?.m?null:at
   play('select')
 }
 hud()
}
const world=$('world')
function spread(){
 let [a,b]=touches.values()
 return Math.hypot(a.x-b.x,a.y-b.y)
}
world.onpointerdown=e=>{
 if(e.button===2){close();return}
 ui.hover=null;ui.cursor={x:e.clientX,y:e.clientY}
 let x=e.clientX,y=e.clientY
 world.setPointerCapture(e.pointerId)
 touches.set(e.pointerId,{x,y})
 if(touches.size>1){pinch=spread();pointer=null;return}
 pointer={x,y,sx:view.x,sy:view.y,drag:false,line:B[ui.tool]?.line&&e.button!==1}
}
world.onpointermove=e=>{
 let x=e.clientX,y=e.clientY
 ui.cursor={x,y}
 if(touches.has(e.pointerId))touches.set(e.pointerId,{x,y})
 if(touches.size>1){view.zoom(view.z*spread()/Math.max(1,pinch));pinch=spread();return}
 if(pointer){
  const a=pointer,dx=x-a.x,dy=y-a.y
  if(Math.hypot(dx,dy)>5)a.drag=true
  if(!a.drag)return
  if(a.line){
    let n=Math.ceil(Math.hypot(dx,dy)/(view.dy*.44))
    for(let j=0;j<=n;j++)place(a.x+dx*j/n,a.y+dy*j/n,true)
    a.x=x;a.y=y
  }else view.pan(a.sx-dx/view.size,a.sy-dy/view.dy)
 }else if(started&&!ui.tool&&e.pointerType!=='touch'&&(e.movementX||e.movementY)){
   ui.hover=view.pick(x,y);ui.hoverAt=performance.now()
   world.style.cursor=ui.hover&&ui.hover.kind!=='tile'?'pointer':'grab'
 }
}
world.onpointerup=e=>{
 touches.delete(e.pointerId)
 if(pointer&&!pointer.drag)place(e.clientX,e.clientY,false,e.shiftKey,e.pointerType==='touch')
 pointer=null
}
world.onpointercancel=e=>{touches.delete(e.pointerId);pointer=null}
world.onpointerleave=()=>{ui.cursor=null;ui.hover=null}
world.onwheel=e=>{e.preventDefault();ui.hover=null;view.zoom(view.z*Math.exp(-e.deltaY*.0014),e.clientX,e.clientY)}
$('mini').onpointerdown=e=>{$('mini').setPointerCapture(e.pointerId);view.miniPoint(e.clientX,e.clientY)}
$('mini').onpointermove=e=>{if(e.buttons)view.miniPoint(e.clientX,e.clientY)}
document.oncontextmenu=e=>e.preventDefault()
// A touch can synthesize a click after the map opens an inspector under the finger.
let mapPress=false
document.addEventListener('pointerdown',e=>{mapPress=e.target===world;pressed=true;unlock()},true)
document.addEventListener('pointerup',()=>{pressed=false},true)
document.addEventListener('pointercancel',()=>{pressed=false},true)
let tipTimer,tipTarget
document.addEventListener('pointermove',e=>{
 const target=e.target.closest('button,[data-tip]')
 if(target===tipTarget)return
 clearTimeout(tipTimer);tipTarget=target;$('tooltip').hidden=true
 if(target)tipTimer=setTimeout(()=>{if(!pressed&&target.matches(':hover'))tooltip(e)},460)
})
$('waves').onpointerenter=()=>{ui.threat=true}
$('waves').onpointerleave=()=>{ui.threat=false}
document.addEventListener('click',e=>{
 if(mapPress&&e.detail>0)return
 const cmd=e.target.closest('button')?.dataset.cmd
 if(cmd)act(cmd)
 else if(e.target===$('veil'))close()
})
document.onkeydown=e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return
 unlock()
 if(e.key==='Escape'){if(page||tab>=0||ui.tool||ui.selected)close();else open('settings');return}
 if(page)return
 const k=e.key.toLowerCase()
 if(k===' ')e.preventDefault()
 view.keys.add(k)
 if(e.repeat)return
 if(k===' ')act('pause')
 if(k==='h')act('home')
 if(k==='r')open('research')
 if(k==='g')act('grid')
 if('qef'.includes(k))act('spell:'+'qef'.indexOf(k))
 if(/^[1-6]$/.test(k))select(list()[Number(k)-1]?.id)
 hud()
}
document.onkeyup=e=>view.keys.delete(e.key.toLowerCase())
window.onresize=()=>{view.resize();hud()}
window.onblur=()=>{view.keys.clear();pointer=null;touches.clear();pressed=false}
window.addEventListener('pagehide',()=>save())
document.addEventListener('visibilitychange',()=>{lastFrame=performance.now();if(document.hidden)save()})
function frame(now){
 const dt=Math.max(0,Math.min(.28,(now-lastFrame)/1000))
 lastFrame=now
 if(!page&&!document.hidden){
  let k=view.keys,axis=(p,n)=>+k.has(p)-k.has(n)
  if(k.size)ui.hover=null
  view.pan(view.x+dt*10*axis('d','a')/view.z,view.y+dt*10*axis('s','w')/view.z)
  carry+=dt*speed
  while(carry>=.05){
    const previous=sim.fx.at(-1),shots=sim.g.shots.length
    if(carry<.1)view.beforeStep()
    sim.tick(.05);carry-=.05
    if(sim.g.shots.length>shots)play(sim.g.shots.at(-1)?.magic?'magic':'arrow')
    for(let j=sim.fx.length-1;j>=0&&sim.fx[j]!==previous;j--){
      const f=sim.fx[j]
      if(f.ttl<=0||played.has(f))break
      played.add(f)
      if(f.k==='delivery'){
        counters.get(f.id)?.closest('button').animate([{backgroundColor:'#fed7914a'},{backgroundColor:'transparent'}],850)
      }else if(f.k==='upgrade'||f.k==='build')play(f.k)
      else if(f.k==='hit'||f.k==='burst'||f.k==='hurt')play('hit')
    }
  }
  view.draw(sim.g.time+carry,ui,carry/.05)
 }
 for(const e of sim.events.splice(0)){
   if(e.kind==='victory'||e.kind==='defeat'){save();open('end')}
   else if(!e.text.includes('+15 wood'))toast(e.text,e.kind)
   play(e.kind)
 }
 if(now-lastHud>220){hud();lastHud=now}
 if(now-lastSave>12000){save();lastSave=now}
 requestAnimationFrame(frame)
}
const played=new WeakSet()
async function start(){
 view=new View($('world'),$('mini'),sim)
 html('dismiss',glyph.x)
 html('zoom',button('zoom:1',glyph.plus,'Zoom in')+button('zoom:-1',glyph.minus,'Zoom out'))
 hud();view.draw(sim.g.time,ui);started=true
 world.dataset.ready='true'
 lastFrame=performance.now()
 requestAnimationFrame(frame)
}
start().catch(err=>{console.error(err);$('failure').hidden=false})
