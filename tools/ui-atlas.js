// Reproducible screenshots for visual review. Only the isolated Playwright page
// receives the scenario hooks. Assets come from the checkout without a server.
import { chromium } from 'playwright'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve,sep } from 'node:path'
import assert from 'node:assert/strict'

const root=resolve(fileURLToPath(new URL('../',import.meta.url)))
const url='http://ui.test/elderfall/'
const round=process.argv[2]||'preview'
assert.match(round,/^[a-z0-9_-]+$/i)
const dest=resolve(root,'tmp',round)
await mkdir(dest,{recursive:true})
const profiles={phone:[390,650],small:[320,568],wide:[844,390],desktop:[1440,900]}
const groups=[
 ['loading','retry','home','battle','paused','grid','claim-error','smelter'],
 ['gather','kingdom','defense','mana-build','industry','logistics','placing','road-error','fireball','frost','regrowth','move'],
 ['wood','stone','ironore','food','mana','citizens','outage','construction','upgrade','repair','paused-site','max-level'],
 ['farm','tower','warehouse','nexus','deposit','unclaimed','portal','hero','road','terrain','unexplored','restoration'],
 ['production-details','defense-details','warehouse-details','nexus-details','deposit-details','portal-details','hero-details','terrain-details','salvage','delivery','claim-preview','shortage'],
 ['economy','military','arcane','engineering','government','field-studies','studying','heroes','talents','equipment','knight','ranger'],
 ['milestones','portals','chronicle','storage','recipe','population','power','hauling'],
 ['settings','saved','overwrite','new-world','victory','defeat']
]
const names=groups.flat()
const filter=process.env.ELDERFALL_VIEWS?.split(',')
const requested=filter||names
assert(requested.every(id=>names.includes(id)||id==='industry-early'))
await writeFile(resolve(dest,'views.txt'),requested.join('\n')+'\n')
const fixture=`
window.drawScenario=name=>{
 if(page)hidePanel()
 ui.selected=null;ui.cursor=null;ui.hover=null;ui.tool='';ui.grid=false;ui.notice=null;ui.issue=null
 tab=-1;speed=1;view.focus(0,0);view.z=1;view.refresh()
 const g=sim.g
 const site=id=>g.builds.find(b=>b.id===id)
 const choose=(kind,payload)=>{const pos=payload.x==null?Object.values(payload)[0]:payload;view.focus(pos.x,pos.y);ui.selected={kind,...payload};hud()}
 const building=id=>choose('building',{b:site(id)})
 const wood=[...sim.nodes.values()].find(n=>n.k==='wood'&&sim.claim[index(n.x,n.y)])
 const hero=g.heroes[0]
 const old={wave:g.wave,waves:g.waves,weather:g.weather,active:g.active,wait:g.wait,monsters:g.monsters,won:g.won,lost:g.lost}
 const farm=site('farm'),temp={level:farm.level,hp:farm.hp,off:farm.off,plan:farm.plan,upgrading:farm.upgrading}
 const smelter=site('smelt'),techState=g.tech
 const stock=g.stock.wood
 const selectSite={
  farm:'farm',smelter:'smelt',tower:'arrow',warehouse:'store',nexus:'nexus',construction:'farm',upgrade:'farm',repair:'farm','paused-site':'farm','max-level':'farm',
  'production-details':'smelt','defense-details':'arrow','warehouse-details':'store','nexus-details':'nexus',salvage:'farm',delivery:'farm',restoration:'nexus'
 }
 if(name==='battle'){
   Object.assign(g,{wave:10,waves:9,active:true,weather:1,monsters:[]})
   for(let i=0;i<4;i++)sim.spawn({kind:i,b:0,entry:{x:2.7+i*.58,y:.45-i*.35}})
   view.focus(2,0);sim.fx=[]
 }
 if(name==='paused')speed=0
 if(name==='grid')act('grid')
 if(name==='construction')farm.plan=true
 if(name==='upgrade'||name==='delivery')farm.upgrading=true
 if(name==='repair')farm.hp=117
 if(name==='paused-site')farm.off=true
 if(name==='max-level'){farm.level=3;farm.hp=960}
 if(name==='restoration'){g.tech={...g.tech,world:true};g.rifts.forEach(p=>p.sealed=true);g.stock.worldseed=1}
 const dock=['gather','kingdom','defense','mana-build','industry','logistics'].indexOf(name)
 if(name==='industry-early')act('tab:4')
 if(dock>=0){g.tech=Object.fromEntries(Object.keys(tech).map(k=>[k,1]));act('tab:'+dock)}
 if(name==='placing'||name==='shortage'){
   if(name==='shortage')g.stock.wood=4
   act('pick:lumber')
 }
 if(name.startsWith('claim-')){
   view.focus(7,0);act('pick:claim')
   if(name==='claim-error')ui.issue={id:'claim',text:sim.issue('claim',8,0),until:performance.now()+2300}
   else{const [x,y]=view.ground(6,0);ui.cursor={x,y}}
 }
 if(name==='road-error'){act('pick:arrow');ui.issue={id:'arrow',text:sim.issue('arrow',1,2),until:performance.now()+2300}}
 const spell=['fireball','frost','regrowth'].indexOf(name)
 if(spell>=0)act('spell:'+spell)
 if(name==='move')ctx.orderHero(0)
 if(selectSite[name])building(selectSite[name])
 if(name.startsWith('deposit'))choose('node',{n:wood})
 if(name==='unclaimed')choose('node',{n:[...sim.nodes.values()].filter(n=>n.k==='wood'&&sim.seen[index(n.x,n.y)]&&!sim.claim[index(n.x,n.y)]).sort((a,b)=>Math.hypot(a.x,a.y)-Math.hypot(b.x,b.y))[0]})
 if(name==='portal'||name==='portal-details'){view.focus(4,0);choose('rift',{p:g.rifts[0]})}
 if(name==='hero'||name==='hero-details')choose('hero',{h:hero})
 if(name==='road')choose('tile',{x:1,y:2})
 if(name.startsWith('terrain'))choose('tile',{x:-2,y:-2})
 if(name==='unexplored')choose('tile',{x:0,y:Array.from({length:35},(_,i)=>i).find(y=>!sim.seen[index(0,y)])})
 if(name.endsWith('-details')||name==='salvage'||name==='delivery')act('i:details')
 if(name==='salvage')act('i:salvage')
 if(['wood','stone','ironore','food'].includes(name))act('inventory',name)
 if(name==='citizens')act('population','people')
 if(name==='mana'||name==='outage'){
   if(name==='mana'){smelter.ok=true;sim.outage=0}
   act('mana','mana')
 }
 const branch=['economy','military','arcane','engineering','government','field-studies','studying'].indexOf(name)
 if(name==='studying')g.study={id:'mining',left:9}
 if(branch>=0)act('p:branch:'+branch%6)
 if(['heroes','talents','equipment','knight','ranger'].includes(name))act('p:hero:'+(name==='knight'?1:name==='ranger'?2:0))
 const screen={milestones:'quests',portals:'rifts',chronicle:'history',storage:'inventory',population:'population',power:'mana',hauling:'freight',settings:'settings',saved:'settings','new-world':'new',victory:'end',defeat:'end'}[name]
 if(name==='saved')save('slot1')
 if(name==='victory'){g.won=true;g.rifts.forEach(p=>p.sealed=true)}
 if(name==='defeat')g.lost=true
 if(screen)open(screen)
 if(name==='overwrite')open('settings','overwrite:1')
 if(name==='recipe')act('p:material:steel')
 const point=({'claim-error':[8,0],'road-error':[1,2]})[name]
 if(point){const [x,y]=view.ground(...point);ui.cursor={x,y}}
 hud();view.draw(g.time,ui)
 const pane=$('dialog')
 if(name==='equipment')act('p:equipment')
 if(name==='salvage'){
   const area=$('inspect')
   area.scrollTop=area.scrollHeight
 }
 if(name==='talents')pane.querySelector('.pd-talents')?.scrollIntoView({block:'start'})
 Object.assign(g,old);Object.assign(farm,temp);g.tech=techState;g.stock.wood=stock;g.study=null;g.stock.worldseed=0
 g.rifts.forEach(p=>p.sealed=false);if(smelter){smelter.ok=false;sim.outage=1}
}
window.prepareAudit=()=>{
 const model=new Game(null,565782)
 const g=model.g
 if(window.advanced){
   const b=model.create('smelt',5,1);b.plan=false;b.store.ironore=8;b.progress=3
   const tower=model.create('arrow',4,-1);tower.plan=false
   Object.assign(g.heroes[0],{level:4,path:[1,1],xp:74})
   Object.assign(g.stock,{ironingots:15,wood:195,stone:97,ironore:52,food:399})
   Object.assign(g,{wave:4,waves:4,wait:11,time:568,people:18,done:[0,1,2,3,9],log:[
     {t:562,text:'Aldren reached level 4'},{t:551,text:'Wave 4 repelled'},{t:540,text:'A new citizen arrived'},{t:521,text:'Research complete · Deep mining'}
   ]})
   model.rebuild()
   const farm=g.builds.find(b=>b.id==='farm')
   farm.out.food=6;g.orders.push({num:farm.num,type:'upgrade',cargo:{wood:18,stone:22}})
   model.tick(.05)
 }
 localStorage.clear()
 changeSim(model)
}
`
const browser=await chromium.launch({channel:'chromium'})
const errors=[],clipping=[]
const sheet=await browser.newPage()
async function contact(profile,list,cols,h,tag){
 const [w,height]=profiles[profile]
 const cells=await Promise.all(list.map(async id=>{
   const data=await readFile(resolve(dest,profile+'-'+id+'.png'))
   return '<div><b>'+id+'</b><img src="data:image/png;base64,'+data.toString('base64')+'"></div>'
 }))
 await sheet.setViewportSize({width:(w+6)*cols,height:(h+28)*Math.ceil(cells.length/cols)})
 await sheet.setContent(`<style>body{margin:0;background:#39393c;display:grid;grid-template-columns:repeat(${cols},1fr);color:white;font:15px/24px Arial}div{margin:0 3px 4px}img{display:block;width:${w}px;height:${h}px;object-fit:none;object-position:bottom}b{padding-left:7px}</style>${cells.join('')}`)
 await sheet.screenshot({path:resolve(dest,'sheet-'+profile+'-'+tag+'.png')})
}
try{
 for(const profile of process.argv.slice(3).length?process.argv.slice(3):Object.keys(profiles)){
  const [width,height]=profiles[profile]
  const p=await browser.newPage({viewport:{width,height},hasTouch:profile!=='desktop'})
  p.on('pageerror',e=>errors.push(e.message))
  let release
  const hold=new Promise(done=>release=done)
  await p.route(url+'**',async route=>{
   const file=decodeURIComponent(new URL(route.request().url()).pathname.slice('/elderfall/'.length))
   const path=resolve(root,file||'index.html')
   if(!path.startsWith(root+sep))return route.fulfill({status:403})
   if(file!=='src/main.js')return route.fulfill({path})
   await hold
   const text=await readFile(path,'utf8')
   await route.fulfill({contentType:'text/javascript',body:text.replaceAll('requestAnimationFrame(frame)','void 0')+fixture})
  })
  await p.goto(url,{waitUntil:'commit'})
  await p.locator('#loading img').evaluate(el=>el.decode())
  await p.evaluate(()=>document.fonts.ready)
  const take=async id=>{
    const bad=await p.evaluate(()=>{
      const list=[]
      for(const el of document.querySelectorAll('button,.pd-row,.pd-header,.ix-main,#dialog,#inspect,#hint,.option span:last-child,#hint small')){
        const r=el.getBoundingClientRect()
        if(!r.width||!r.height||getComputedStyle(el).visibility==='hidden')continue
        if(el.clientWidth&&el.scrollWidth>el.clientWidth+2)list.push(el.dataset.cmd||el.className||el.id)
      }
      return list
    })
    if(bad.length)clipping.push([profile,id,bad])
    await p.screenshot({path:resolve(dest,profile+'-'+id+'.png'),animations:'disabled'})
  }
  await take('loading')
  await p.evaluate(()=>{document.querySelector('#failure').hidden=false;document.querySelector('#failure span').textContent='Check your connection.';document.querySelector('#loading footer').hidden=true})
  await take('retry')
  release()
  await p.waitForSelector('#world[data-ready]',{timeout:35000})
  for(const id of [...names.slice(2),...(requested.includes('industry-early')?['industry-early']:[])]){
   if(['home','battle','smelter','placing','wood','heroes','settings','industry-early'].includes(id))await p.evaluate(advanced=>{window.advanced=advanced;window.prepareAudit()},!['home','placing','industry-early'].includes(id))
   await p.evaluate(name=>window.drawScenario(name),id)
   if(!filter||filter.includes(id))await take(id)
  }
  await p.close()
  console.log(profile,requested.length,'views',errors.slice(0,3))
  if(filter){
    const cols=profile==='desktop'?1:profile==='wide'?2:3
    for(let i=0;i<requested.length;i+=cols*3)await contact(profile,requested.slice(i,i+cols*3),cols,height,Math.floor(i/(cols*3))+1)
  }else if(profile==='phone'||profile==='small'){
   for(const [i,group] of groups.entries())await contact(profile,group,4,[0,7].includes(i)?height:[1,2,3].includes(i)?182:Math.ceil(height*.55),i+1)
  }else if(profile==='wide'){
   await contact(profile,['home','claim-error','production-details','economy','portals','heroes','settings','outage'],2,height,1)
  }
  await writeFile(resolve(dest,'geometry.json'),JSON.stringify(clipping,null,1))
 }
 assert.deepEqual(errors,[])
 assert.deepEqual(clipping,[])
}finally{await browser.close()}