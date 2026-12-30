// node tools/inspect-test.js
// Serve the working tree directly to an isolated Chromium context. Only the
// intercepted entry module exposes the live HUD and simulation to the test.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../', import.meta.url))
const url = 'http://local.test/elderfall/'
const browser = await chromium.launch({channel:'chromium'})
const page = await browser.newPage({hasTouch:true})
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.setDefaultTimeout(15000)
const tap = cmd => page.locator('#inspect [data-cmd="i:'+cmd+'"]').tap()

function checkBuildings(){
  const {sim,ui,hud,B,names} = window.capture
  const pane = document.querySelector('#inspect'), issues = []
  for(const d of Object.values(B)){
    const b = d.id==='nexus' ? sim.hub : sim.create(d.id,2,-1)
    b.plan = d.id==='road' // Finished roads are terrain.
    if(d.input)b.store = {...d.input}
    sim.rebuild()
    ui.selected = {kind:'building',b}
    hud()
    const check = (condition,issue) => { if(!condition)issues.push(d.name+' '+issue) }
    const dockTop=innerHeight-parseFloat(getComputedStyle(document.querySelector('#hud'),'::before').height)
    check(pane.getBoundingClientRect().top>=dockTop-1,'over the battlefield')
    for(const control of ['.ix-main','.ix-details','.ix-close']){
      const el=pane.querySelector(control), box=el?.getBoundingClientRect()
      check(box&&box.width>0&&box.top>=dockTop-1&&box.bottom<=innerHeight+1&&
        el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)),'missing quick control '+control)
    }
    pane.querySelector('.ix-details').click()
    check(pane.innerText.includes(d.name),'missing name')
    const labels = Array.from(pane.querySelectorAll('[aria-label],[title]'),el=>el.ariaLabel+' '+el.title)
    check(!/<\/?\w+|(?:title|aria-label|class|style)=["']/.test([pane.innerText,...labels].join(' ')),'markup in copy')
    check(pane.scrollWidth<=pane.clientWidth+1,'horizontal overflow')
    if(!b.plan && b!==sim.hub){
      const upgrade=pane.querySelector('[data-cmd="i:upgrade"]')
      const cost=Object.entries(sim.upgradeCost(b))
      check(upgrade?.offsetWidth && cost.every(([k,n])=>upgrade.ariaLabel?.includes(n+' '+names[k])),'missing upgrade costs')
    }
    for(const el of pane.querySelectorAll('button')){
      if(!el.getClientRects().length)continue
      // A long recipe may scroll vertically, but each control must be reachable.
      el.scrollIntoView({block:'nearest',inline:'nearest'})
      const r=el.getBoundingClientRect(), p=pane.getBoundingClientRect()
      check(el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1 &&
        r.left>=Math.max(0,p.left)-1 && r.right<=Math.min(innerWidth,p.right)+1 &&
        r.top>=Math.max(0,p.top)-1 && r.bottom<=Math.min(innerHeight,p.bottom)+1 &&
        el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
        'clipped '+el.dataset.cmd)
    }
    if(b!==sim.hub)sim.g.builds.pop()
  }
  ui.selected=null
  sim.rebuild()
  hud()
  return {count:Object.keys(B).length,issues}
}

try {
  await page.route(url+'**',async route=>{
    const name=decodeURIComponent(new URL(route.request().url()).pathname.slice('/elderfall/'.length))
    const path=resolve(root,name||'index.html')
    if(!path.startsWith(resolve(root)+sep))return route.fulfill({status:403})
    if(name!=='src/main.js')return route.fulfill({path})
    const body=await readFile(path,'utf8')+'\nwindow.capture={get sim(){return sim},get view(){return view},ui,hud,B,names}'
    await route.fulfill({contentType:'text/javascript',body})
  })
  await page.goto(url)
  await page.waitForSelector('#world[data-ready]')
  await page.locator('#clock [data-cmd="pause"]').tap()
  await page.evaluate(()=>document.fonts.ready)
  for(const [width,height] of [[1440,900],[320,568],[390,660],[736,380]]){
    await page.setViewportSize({width,height})
    const {count,issues}=await page.evaluate(checkBuildings)
    assert.deepEqual(issues,[],width+'px inspector')
    console.log(count+' building inspectors passed at '+width+'×'+height)
  }

  await page.evaluate(()=>{
    const {sim,ui,hud}=window.capture, b=sim.create('smelt',2,-1)
    b.plan=false
    b.store.ironore=8
    sim.rebuild()
    ui.selected={kind:'building',b}
    hud()
  })
  for(const [width,height] of [[320,568],[390,660]]){
    await page.setViewportSize({width,height})
    await page.waitForFunction(w=>window.capture.view.w===w,width)
    const {clipped,visible}=await page.evaluate(()=>{
      const {ui,view}=window.capture, b=ui.selected.b
      const pane=document.querySelector('#inspect')
      const [x,y]=view.ground(b.x,b.y)
      return {clipped:pane.scrollHeight>pane.clientHeight+1,visible:document.elementFromPoint(x,y)===view.el}
    })
    assert.ok(!clipped && visible,width+'px Smelter should fit above the fold and leave the building visible')
  }
  const state=()=>page.evaluate(()=>{
    const {sim,ui}=window.capture, b=ui.selected.b
    return [sim.target(b),b.off,!!b.upgrading]
  })
  await tap('details')
  await tap('more')
  assert.deepEqual(await state(),[96,false,false])
  await tap('less')
  await tap('toggle')
  assert.deepEqual(await state(),[48,true,false])
  await tap('toggle')
  await tap('upgrade')
  assert.deepEqual(await state(),[48,false,true])
  await tap('close')
  assert.ok(await page.locator('#inspect').isHidden())
  assert.deepEqual(await page.evaluate(()=>[capture.view.x,capture.view.y]),[0,0])
  assert.deepEqual(errors,[])
  console.log('Smelter touch controls passed')
} finally {
  await browser.close()
}
