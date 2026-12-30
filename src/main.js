import {Game,contains} from './game.js'
import {clamp,inside,index} from './world.js'
import {B,tabs,spells,heroes,names,tech} from './catalog.js'
import {View} from './view.js'
import {buildCell} from './land.js'
import {miniature,structureIcon} from './miniatures.js'
import {drawHeader} from './header.js'
import {drawMap} from './minimap.js'
import {spellArt} from './art/spells.js'
import {warmMotion} from './art/motion.js'
import {campaignStep,panel,action as panelAction,talentPoints} from './panels.js'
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

const modal=id=>['settings','new','end'].includes(id)
const panels=['mana','inventory','population','freight','research','heroes','rifts','history','quests']
const prefix='elderfall:v1:'
let storageOK=true
function read(key){
 try{return JSON.parse(localStorage.getItem(prefix+key))}catch{return null}
}
function write(key,value){
 try{localStorage.setItem(prefix+key,JSON.stringify(value));return true}
 catch{if(storageOK)notify('Unable to save. Check available browser storage.');storageOK=false;return false}
}
const legacy=read('legacy')||{}
let muted=!!read('muted')
mute(muted)
function load(slot){
 let state=read(slot)
 if(!state||state.version!==1)return null
 try{return new Game(state,undefined,legacy)}catch{return null}
}
let sim
let view
let speed=1,lastSpeed=1,page='',resource='',tab=-1,started=false,pressed=false
const ui={tool:'',hover:null,selected:null,grid:false,cursor:null}
let lastFrame=performance.now(),lastHud=0,lastSave=0,carry=0,lastPanel=0
let pointer=null,touches=new Map(),pinch=0
const ctx={
 build(id){ui.selected=null;select(id);hud()},get sim(){return sim},get selected(){return ui.selected},legacy,open,close,save,notify,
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
function notify(text){
 if(page==='settings')$('slotStatus').textContent=text
 else ui.notice={text,selected:ui.selected,until:performance.now()+2600}
}
function menu(){
 if(page==='new')return `<div class="menu"><h2>Found a new kingdom</h2><p>A new continent will replace your autosave. Manual saves and hero experience, skills and equipment carry over.</p>${button('start','Generate continent','','primary')}${button('settings','Go back')}</div>`
 if(page==='end'){
   let g=sim.g
   return `<div class="menu"><h2>${g.won?'The continent blooms':'The Nexus has fallen'}</h2><p>${g.won?'The World Seed took root. All eight regions are free of corruption.':'Your heroes remember their training. Load an earlier save or take them to a new world.'}</p><p>${g.waves} waves survived · ${g.kills} foes slain · ${sim.count} portals sealed · ${timer(g.time)}</p>${button('settings','Saved kingdoms')}${button('new','New campaign','','primary')}${button('close','View final map')}</div>`
 }
 return `<div class="menu"><h2>Game menu</h2><p>World ${sim.g.seed} · ${timer(sim.g.time)} elapsed · ${storageOK?'Autosaves every 12 seconds':'Browser storage unavailable'}</p>
 ${button('close','Back to game','','primary')}
 <div class="line">${button('mute',glyph[muted?'speaker-slash':'speaker-high']+(muted?' Sound off':' Sound on'))}${button('grid',glyph.lightning+(ui.grid?' Hide grid':' Mana grid'))}</div>
 <hr><h3>Saved kingdoms <small id="slotStatus" role="status"></small></h3>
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
function updatePanel(){
 lastPanel=performance.now()
 html('content',panel(page,ctx,resource))
 if(page==='rifts')drawMap(view,$('mini'),(x,y)=>{ctx.center(x,y);close()})
}
function open(next,item=''){
 const same=page===next&&resource===item,blocking=modal(next)
 resource=item
 tab=-1;page=next;ui.tool='';ui.notice=null;$('tooltip').hidden=true;$('veil').hidden=false
 $('veil').classList.toggle('docked',!blocking)
 $('hud').classList.toggle('reading',!blocking)
 const dialog=$('dialog')
 dialog.classList.toggle('narrow',blocking)
 dialog.classList.toggle('brief',!!item)
 if(blocking)dialog.setAttribute('aria-modal','true')
 else dialog.removeAttribute('aria-modal')
 dialog.setAttribute('role',blocking?'dialog':'region')
 if(blocking)html('content',menu())
 else updatePanel()
 if(!same){
   dialog.scrollTop=0
   if(blocking)$('dismiss').focus({preventScroll:true})
 }
 hud()
}
function hidePanel(){
 page=resource='';$('veil').hidden=true;$('dismiss').blur()
 $('hud').classList.remove('reading')
}
function close(){
 if(page)hidePanel()
 else{ui.selected=null;ui.tool='';tab=-1}
 $('tooltip').hidden=true;hud()
}
function select(id){
 const d=B[id]
 if(!d)return
 if(d.need&&!sim.g.tech[d.need]){panelAction('p:open:tech:'+d.need,ctx);return}
 tab=d.tab;ui.tool=ui.tool===id?'':id;ui.selected=null;play('select')
}
function list(){return Object.values(B).filter(d=>d.tab===tab&&(!d.need||sim.g.tech[d.need]))}
function chooseSpell(id){
 if(sim.g.spell[id]>0||sim.g.mana<spells[id][2]){
   const [name,,mana]=spells[id]
   notify(sim.g.spell[id]>0?name+' ready in '+Math.ceil(sim.g.spell[id])+'s':name+' needs '+mana+' mana')
   return
 }
 tab=-1;ui.tool=ui.tool==='spell'+id?'':'spell'+id;ui.selected=null
}
function act(cmd,item=''){
 ui.hover=ui.notice=null
 if(cmd==='objective')cmd=campaignStep(sim).cmd
 const [key,arg]=cmd.split(':'),i=+arg
 $('tooltip').hidden=true
 unlock();play('click')
 if(key==='p'){panelAction(cmd,ctx);hud();return}
 if(key==='i'){inspectAction(cmd,ctx);hud();return}
 if(page&&!modal(page)&&cmd!=='close'&&key!=='speed'&&cmd!=='pause'){
   const same=cmd===page&&item===resource
   hidePanel();ui.selected=null
   if(same){hud();return}
 }
 if(cmd==='heroes'){
   const ready=sim.g.heroes.find(talentPoints)
   if(ready){panelAction('p:hero:'+ready.id,ctx);return}
 }
 if(modal(cmd)||panels.includes(cmd)){open(cmd,item);return}
 switch(key){
   case 'close':close();return
   case 'cancel':tab=-1;ui.tool='';ui.selected=null;break
   case 'mute':muted=!muted;mute(muted);if(!muted)unlock();write('muted',muted);open(page);break
   case 'grid':ui.grid=!ui.grid;close();break
   case 'save':if(save('slot'+i)){open(page);$('slotStatus').textContent='Saved to slot '+i}break
   case 'load':{const other=load('slot'+i);if(other)changeSim(other);else notify('Save could not be loaded.');break}
   case 'start':save();changeSim(new Game(null,undefined,legacy));break
   case 'speed':speed=i;if(i)lastSpeed=i;break
   case 'pause':speed=speed?0:lastSpeed;break
   case 'site':{
     const b=sim.byId.get(i)
     if(b){tab=-1;ui.tool='';ctx.center(b.x,b.y,{kind:'building',b})}
     break
   }
   case 'home':view.focus(0,0);ui.selected=null;view.zoom(1);break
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


const categories=['lumber','house','arrow','well','forge','cart']
function price(items){
 return Object.entries(items).map(([k,n])=>`<span class="price${sim.g.stock[k]<n?' error':''}" aria-label="${n} ${names[k]}">${miniature(k)}${n}<span>${names[k]}</span></span>`).join('')
}
const shortDescription={
 store:'+500 per resource · 2 crews',cart:'Double cargo · Faster roads',
 portal:'Transport crews to the Nexus',sky:'3 flying crews',battery:'120 reserve power',
 well:'+14 power · Recharges mana',academy:'+50% research speed',gate:'Slows nearby enemies'
}
function selection(d){
 const detail=d.claim?'Place inside the border · +'+Math.floor(d.claim)+' tiles':
   d.damage?[d.damage+' damage',d.range&&d.range+' range',d.delay&&d.delay+'s reload'].filter(Boolean).join(' · '):
   d.line?'Drag to build':d.out?[d.node?'Near '+names[d.node]:d.river?'Riverbank':'','+'+d.qty+' '+(names[d.out]||'goods')+' / '+d.sec+'s'].filter(Boolean).join(' · '):shortDescription[d.id]||d.desc
 const issue=ui.issue?.id===d.id&&performance.now()<ui.issue.until?ui.issue.text:''
 return `<div><b>${d.name}</b><small${issue?' class="error"':''}>${issue||detail}</small><div class="prices">${price(d.cost)}</div></div>`
}
function drawToolbar(build){
 const open=tab>=0,choices=$('choices')
 const changed=choices.dataset.tab!==String(tab)
 choices.dataset.tab=tab
 choices.hidden=!open
 html('tabs',tabs.map((n,i)=>button('tab:'+i,(open?'':structureIcon(categories[i]))+'<span>'+n+'</span>','',tab===i?'on':B[build]?.tab===i?'next':'')).join(''))
 if(!open)return
 html('choices',list().map(d=>button('pick:'+d.id,structureIcon(d.id)+'<span>'+d.name+'</span>','',
   'option'+(ui.tool===d.id?' on':d.id===build?' next':'')+(contains(sim.g.stock,d.cost)?'':' short'))).join(''))
 if(changed)choices.scrollLeft=0
 if(ui.tool&&changed)choices.querySelector('.on')?.scrollIntoView({block:'nearest',inline:'nearest'})
}
$('choices').addEventListener('wheel',e=>{
 if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){
   e.preventDefault()
   $('choices').scrollLeft+=e.deltaY
 }
},{passive:false})
// Only an explicitly expanded inspector can displace the selected object.
let inspected=null,large=false,shift=null
function frameSelection(){
 const selected=ui.selected,panel=$('inspect'),expanded=!!selected&&!!panel.querySelector('.ix-expanded')
 if(selected===inspected&&large===expanded)return
 inspected=selected;large=expanded
 if(shift&&view.x===shift.x&&view.y===shift.y&&view.z===shift.z&&view.sim===shift.sim){
   view.pan(shift.fromX,shift.fromY)
 }
 shift=null
 if(!selected)return
 panel.scrollTop=0
 if(!expanded||panel.offsetWidth<view.w-1)return
 const o=selected.b||selected.n||selected.h||selected.p||selected
 const top=$('top').offsetHeight,bottom=panel.getBoundingClientRect().top
 const [px,py]=view.ground(o.x,o.y)
 if(py<bottom-22&&py>top+52&&px>32&&px<view.w-32)return
 const fromX=view.x,fromY=view.y
 const base=(top+bottom)*.5+Math.min((bottom-top)*.16,view.size*.54)
 view.pan(o.x,view.y+(py-base)/view.dy)
 shift={x:view.x,y:view.y,z:view.z,sim:view.sim,fromX,fromY}
 ui.hover=null
}
function hud(){
 if(pressed||!view)return
 const g=sim.g
 if(ui.selected?.b&&!sim.byId.has(ui.selected.b.num))ui.selected=null
 if(ui.notice&&(ui.notice.selected!==ui.selected||performance.now()>=ui.notice.until))ui.notice=null
 $('inspect').hidden=!ui.selected||!!page
 if(ui.issue?.id!==ui.tool)ui.issue=null
 if(!page){
   if(ui.selected)html('inspect',inspect(ctx,ui.notice?.text))
   frameSelection()
 }
 const step=drawHeader(sim,ui,speed,button,html,glyph)
 const points=g.heroes.reduce((n,h)=>n+talentPoints(h),0)
 const heroLabel=points?'Heroes · '+points+' talent point'+(points===1?'':'s')+' available':'Heroes'
 html('rail',button('research','Research','Research · R',g.study?'studying':'')+
   button('heroes','Heroes',heroLabel,points?'trainable':''))
 const rail=$('rail')
 if(points)rail.querySelector('.trainable').setAttribute('aria-label',heroLabel)
 if(g.study){
   const t=tech[g.study.id],research=rail.querySelector('.studying')
   research.style.setProperty('--progress',Math.min(100,100*(1-g.study.left/t.time))+'%')
   research.dataset.tip=t.name+' · '+Math.ceil(g.study.left/sim.science)+'s remaining'
 }
 html('spells',spells.map(([n,k,m,,desc],i)=>button('spell:'+i,spellArt[i]+'<small>'+'QEF'[i]+'</small><strong>'+(g.spell[i]?Math.ceil(g.spell[i]):'')+'</strong>',n+' · '+m+' mana · '+desc,(ui.tool==='spell'+i?'chosen ':'')+(g.spell[i]||g.mana<m?'cool':''))).join(''))
 drawToolbar(ui.tool?null:step.build)
 let msg='',tool=ui.tool,d=B[tool]
 if(d)msg=selection(d)
 else if(tool.startsWith('spell'))msg=spells[+tool.at(-1)][0]+' · Aim'
 else if(tool.startsWith('hero'))msg='Move '+heroes[+tool.at(-1)].name
 else if(ui.grid)msg='Mana grid · '+sim.demand+'/'+Math.floor(sim.supply)+button('grid','×','Hide grid')
 if(ui.notice&&!d)msg=ui.notice.text
 $('hint').classList.toggle('placing',!!d)
 $('hint').hidden=!msg||!!page||!!ui.selected||tab!==-1&&!d
 if(msg)html('hint',msg+(tool?button('cancel','×','Cancel'):''))
 $('world').style.cursor=ui.tool?'crosshair':ui.hover&&ui.hover.kind!=='tile'?'pointer':'grab'
}
function tooltip(e){
 const target=e.target.closest('button,[data-tip]')
 if(!target||page||ui.tool||e.pointerType==='touch'){$('tooltip').hidden=true;return}
 let text=target.dataset.tip||'',k=target.dataset.cmd||''
 if(k.startsWith('pick:')){
   const d=B[k.slice(5)]
   text=`<b>${d.name}</b><br>${d.desc}${d.node?'<br>Near '+names[d.node]:''}${d.out?'<br>'+(d.input?cost(d.input)+' → ':'')+d.qty+' '+(names[d.out]||'regional resources')+' / '+d.sec+'s':''}${d.damage?'<br>'+d.damage+' damage · '+d.range+' range':''}${d.power?'<br>'+d.power+' mana draw':''}${d.source?'<br>+'+d.source+' mana supply':''}<br><strong class="${contains(sim.g.stock,d.cost)?'':'error'}">${price(d.cost)}</strong>${d.need&&!sim.g.tech[d.need]?'<br>Research '+tech[d.need].name+' to unlock.':''}`
 }
 const el=$('tooltip')
 el.hidden=!text
 if(!text)return
 html('tooltip',text)
 const b=target.getBoundingClientRect()
 el.style.left=clamp(b.left+b.width/2-el.offsetWidth/2,6,innerWidth-el.offsetWidth-6)+'px'
 el.style.top=(b.top>el.offsetHeight+18?b.top-el.offsetHeight-9:b.bottom+9)+'px'
}
function place(x,y,drag=false,repeat=false,inspectLand=false){
 if(page){hidePanel();ui.selected=null;hud();return}
 const point=view.point(x,y),{x:a,y:b}=point
 const {x:i,y:j}=B[ui.tool]?buildCell(sim,point):{x:Math.round(a),y:Math.round(b)}
 if(!inside(i,j))return
 if(sim.g.lost||sim.g.won){open('end');return}
 if(B[ui.tool]){
   let err=sim.place(ui.tool,i,j)
   if(err){
     if(!drag){
       ui.issue={id:ui.tool,text:err,until:performance.now()+2400}
       play('error')
       hud()
     }
     return
   }
   ui.issue=null
   play('place')
   if(!B[ui.tool].line&&!repeat){ui.tool='';tab=-1}
 }else if(ui.tool.startsWith('spell')){
   const id=+ui.tool.at(-1)
   if(sim.cast(id,a,b)){play(['fire','ice','heal'][id]);ui.tool='';ui.notice=null}else notify('Aim on explored land.')
 }else if(ui.tool.startsWith('hero')){
   let h=sim.g.heroes.find(h=>h.id===+ui.tool.at(-1));h.tx=i;h.ty=j;ui.tool='';play('select')
 }else {
   if(tab>=0){tab=-1;hud();return}
   const at=view.pick(x,y)
   const empty=at?.kind==='tile'&&!sim.g.roads[index(at.x,at.y)]
   ui.selected=at?.m||empty&&!inspectLand?null:at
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
 pointer={x,y,at:performance.now(),sx:view.x,sy:view.y,drag:false,line:B[ui.tool]?.line&&e.button!==1}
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
 if(pointer&&!pointer.drag)place(e.clientX,e.clientY,false,e.shiftKey,performance.now()-pointer.at>430)
 pointer=null
}
world.onpointercancel=e=>{touches.delete(e.pointerId);pointer=null}
world.onpointerleave=()=>{ui.cursor=null;ui.hover=null}
world.onwheel=e=>{e.preventDefault();ui.hover=null;view.zoom(view.z*Math.exp(-e.deltaY*.0014),e.clientX,e.clientY)}
document.oncontextmenu=e=>e.preventDefault()
// A touch can synthesize a click after the map opens an inspector under the finger.
let mapPress=false
document.addEventListener('pointerdown',e=>{if(!started)return;mapPress=e.target===world;pressed=true;unlock()},true)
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
 const target=e.target.closest('button')
 if(target?.dataset.cmd)act(target.dataset.cmd,target.dataset.resource)
 else if(e.target===$('veil'))close()
})
document.onkeydown=e=>{
 if(!started)return
 if(e.ctrlKey||e.metaKey||e.altKey)return
 unlock()
 if(e.key==='Escape'){if(page||tab>=0||ui.tool||ui.selected)close();else open('settings');return}
 if(modal(page))return
 const k=e.key.toLowerCase()
 if(k===' ')e.preventDefault()
 view.keys.add(k)
 if(e.repeat)return
 if(k===' ')act('pause')
 if(k==='h')act('home')
 if(k==='r')act('research')
 if(k==='m')act('rifts')
 if(k==='g')act('grid')
 if('qef'.includes(k))act('spell:'+'qef'.indexOf(k))
 if(/^[1-6]$/.test(k)){
   if(tab<0)act('tab:'+(Number(k)-1))
   else select(list()[Number(k)-1]?.id)
 }
 hud()
}
document.onkeyup=e=>view?.keys.delete(e.key.toLowerCase())
window.onresize=()=>{view?.resize();inspected=null;hud()}
window.onblur=()=>{view?.keys.clear();pointer=null;touches.clear();pressed=false}
window.addEventListener('pagehide',()=>{if(started)save()})
document.addEventListener('visibilitychange',()=>{lastFrame=performance.now();if(started&&document.hidden)save()})
function frame(now){
 const dt=Math.max(0,Math.min(.28,(now-lastFrame)/1000))
 lastFrame=now
 if(!modal(page)&&!document.hidden){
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
        $('resources').querySelector('.res-'+f.id)?.animate([{backgroundColor:'#fed7914a'},{backgroundColor:'transparent'}],850)
      }else if(f.k==='upgrade'||f.k==='build')play(f.k)
      else if(f.k==='hit'||f.k==='burst'||f.k==='hurt')play('hit')
    }
  }
  view.draw(sim.g.time+carry,ui,carry/.05)
  if(page&&!pressed&&now-lastPanel>750)updatePanel()
 }
 for(const e of sim.events.splice(0)){
   if(e.kind==='victory'||e.kind==='defeat'){save();open('end')}
   else $('events').textContent=e.text
   play(e.kind)
 }
 if(now-lastHud>220){hud();lastHud=now}
 if(now-lastSave>12000){save();lastSave=now}
 requestAnimationFrame(frame)
}
const played=new WeakSet()
export async function start(progress){
 await progress('Preparing the valley',.38)
 sim=load('auto')||new Game(null,undefined,legacy)
 await progress('Raising the keep',.59)
 view=new View($('world'),sim)
 html('dismiss','×')
 hud()
 await progress('Painting the landscape',.8)
 view.draw(sim.g.time,ui)
 await progress('Entering Elderfall',1)
 started=true
 world.dataset.ready='true'
 warmMotion()
 lastFrame=performance.now()
 requestAnimationFrame(frame)
}
