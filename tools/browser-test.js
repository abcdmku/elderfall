// node tools/browser-test.js [https://owner.github.io/elderfall/]
// Isolated browser storage. No server or writes to a deployed game.
import assert from 'node:assert/strict'
import { resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { View } from '../src/view.js'
import { Game } from '../src/game.js'
import { tech } from '../src/catalog.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const fixture = 'http://local.test/elderfall/'
const url = process.argv[2] || fixture
const viewport = { width: 1440, height: 900 }
const browser = await chromium.launch({channel:'chromium'})
const page = await browser.newPage({ viewport })
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', e => errors.push(e.stack || e.message))
page.on('console', m => {
  if (m.type() === 'error' || /WebGL.*(?:INVALID_|CONTEXT_LOST|context lost|out of memory|shader error)/i.test(m.text())) {
    errors.push(m.text())
  }
})
page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()) })
page.on('requestfailed', r => errors.push(r.url() + ' ' + r.failure().errorText))

const click = (id, parent = page) => parent.locator('[data-cmd="' + id + '"]:visible').click()
const visible = selector => page.locator(selector).waitFor({ state: 'visible' })
const hidden = selector => page.locator(selector).waitFor({ state: 'hidden' })
const close = async () => { await page.locator('#dismiss').click(); await hidden('#dialog') }
const slot = id => page.evaluate(i => JSON.parse(localStorage.getItem('elderfall:v1:slot' + i)), id)

// Use the same world-to-screen transform as the renderer, then click real map pixels.
const camera = Object.assign(Object.create(View.prototype), {
  x: 0, y: 0, z: 1, w: viewport.width, h: viewport.height
})
camera.refresh()
const tile = (x, y) => page.mouse.click(...camera.screen(x, y))

// Reproduce a level-up during an outage in the rain on the narrow HUD.
async function checkBattleHud() {
  const sim=new Game(null,565782), {g}=sim
  Object.assign(g,{time:568,weather:1,weatherAt:620,wave:5,waves:4,active:true})
  Object.assign(g.heroes[0],{level:3,xp:115,path:[1,1]})
  const smelter=sim.create('smelt',5,1)
  smelter.plan=false
  sim.spawn({kind:0,b:0,entry:{x:3,y:0}})
  g.monsters[0].hp=0
  g.spawn.push({kind:0,b:0,at:g.time+60})
  await page.setViewportSize({width:390,height:650})
  await page.evaluate(data=>localStorage.setItem('elderfall:v1:slot2',data),sim.save())
  await click('settings')
  await click('load:2')
  await visible('#rail .trainable')
  await visible('.res-mana.shortage .vial svg')
  assert.equal(await page.locator('#notifications:visible, #hint:visible').count(),0,'Passive battle popup')
  await click('heroes')
  await visible('#dialog:has-text("1 point available")')
  await click('p:skill:0:0')
  await close()
  await hidden('#rail .trainable')
  await click('quests')
  await click('p:open:history')
  await visible('.pd-log:has-text("Aldren reached level 4")')
  await close()
  await click('mana')
  await click('p:site:'+smelter.num)
  await visible('#inspect:has-text("No grid connection")')
  await visible('#inspect .ix-main[data-cmd="i:wire"]')
  await click('i:details')
  await visible('#inspect:has-text("No grid connection")')
  await click('i:toggle')
  await hidden('.res-mana .vial svg')
  console.log('Quiet battle HUD, talents, chronicle and power troubleshooting passed')
}

// Load a progressed settlement and operate the narrowest build strip with
// real taps. Scroll targets must be visible, not just present in markup.
async function checkNarrowActions(){
  const model=new Game(null,565782)
  Object.assign(model.g.stock,{ironingots:48,wood:100})
  Object.assign(model.g.heroes[0],{level:4,path:[1,1],xp:40})
  for(const id of Object.keys(tech))model.g.tech[id]=true
  const touch=await browser.newContext({hasTouch:true,viewport:{width:320,height:568},reducedMotion:'reduce'})
  const p=await touch.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  if(url===fixture)await p.route(fixture+'**',route=>{
    const file=decodeURIComponent(new URL(route.request().url()).pathname.slice('/elderfall/'.length))
    const path=resolve(root,file||'index.html')
    if(!path.startsWith(resolve(root)+sep))return route.fulfill({status:403})
    return route.fulfill({path})
  })
  await p.addInitScript(save=>localStorage.setItem('elderfall:v1:auto',save),model.save())
  const cmd=id=>p.locator('[data-cmd="'+id+'"]:visible')
  const tap=async id=>{
    await cmd(id).waitFor()
    const hit=await cmd(id).evaluate(el=>{
      const r=el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
    })
    assert.ok(hit,'Blocked tap target '+id)
    await cmd(id).tap()
  }
  try {
    await p.goto(url)
    await p.waitForSelector('#world[data-ready]')
    await tap('pause')
    await tap('tab:2')
    await tap('section:3')
    await tap('pick:storm')
    await tap('cancel')
    await tap('tab:4')
    await tap('section:2')
    await tap('pick:plate')
    await tap('cancel')
    await tap('heroes')
    await tap('p:skill:0:1')
    await tap('p:equipment')
    await tap('p:gear:0')
    await p.locator('.pd-heroes:has-text("Starwood Staff")').waitFor()
    await tap('close')
    await p.locator('.res-wood').tap()
    await tap('p:build:lumber')
    await p.locator('#choices .option.on[data-cmd="pick:lumber"]').waitFor()
    await tap('cancel')
    await p.setViewportSize({width:844,height:390})
    await tap('tab:4')
    const completePrices=await p.locator('#choices').evaluate(el=>{
      const dock=el.getBoundingClientRect()
      const prices=[...el.firstElementChild.querySelectorAll('.bid')]
      return prices.length===5&&prices.every(price=>{
        const rect=price.getBoundingClientRect()
        return rect.left>=dock.left-1&&rect.right<=dock.right+1&&rect.bottom<=dock.bottom+1
      })
    })
    assert.ok(completePrices,'A landscape industry price was cut off')
    await tap('pick:bake')
    await tap('cancel')
    console.log('320px touch navigation, late-game construction, training, equipment and landscape costs passed')
  }finally{await touch.close()}
}

// Compare both composited canvases while time is paused. The arrow range
// covers the keep and the meadow to its right. Only exposed land should change.
async function checkDepth() {
  const capture = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => {
    const land = document.querySelector('#landscape')
    const ctx = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight }).getContext('2d')
    ctx.drawImage(land, 0, 0, innerWidth, innerHeight)
    ctx.drawImage(document.querySelector('#world'), 0, 0, innerWidth, innerHeight)
    const pixels = (x, y, w, h) => Array.from(ctx.getImageData(x, y, w, h).data)
    resolve([pixels(666, 356, 106, 106), pixels(770, 547, 82, 91)])
  })))
  const before = await capture()
  await click('tab:2')
  await click('pick:arrow')
  await page.mouse.move(...camera.screen(4, -1))
  const after = await capture()
  const changed = (region) => before[region].reduce((n, v, i) => n + (Math.abs(v - after[region][i]) > 3), 0)
  assert.ok(changed(1) > 500, 'Range and placement preview should mark open ground')
  assert.ok(changed(0) < 20, 'Ground markings crossed the keep roof')
  await page.keyboard.press('Escape')
}

async function graphics() {
  const status = await page.locator('#landscape').evaluate(canvas => {
    const gl = canvas.getContext('webgl2')
    if (!gl || gl.isContextLost()) return null
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      renderer: gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL || gl.RENDERER),
      error: gl.getError(),
      pixels: gl.drawingBufferWidth * gl.drawingBufferHeight
    }
  })
  assert.ok(status?.pixels, 'WebGL 2 context lost or empty')
  assert.equal(status.error, 0, 'WebGL rendering error')
  return status.renderer
}

async function ready() {
  await page.waitForSelector('#world[data-ready], #failure:not([hidden])', { timeout: 45000 })
  assert.equal(await page.locator('#world[data-ready]').count(), 1, 'Game startup failed')
  assert.equal(await page.locator('#veil:visible, #tooltip:visible, #notifications:visible').count(), 0, 'Unexpected startup popup')
  await visible('#world')
  await visible('#landscape')
  await visible('#clock')
  await page.evaluate(async () => { await document.fonts.ready })
  return Math.round(await page.evaluate(() => performance.now()))
}

async function run() {
  if (url === fixture) {
    await page.route('http://local.test/**', async route => {
      const requested = route.request().url()
      if (!requested.startsWith(fixture)) return route.fulfill({ status: 404 })
      const name = decodeURIComponent(requested.slice(fixture.length).split('?')[0])
      const file = resolve(root, name || 'index.html')
      if (!file.startsWith(resolve(root) + sep)) return route.fulfill({ status: 403 })
      try {
        await route.fulfill({ path: file })
      } catch {
        await route.fulfill({ status: 404 })
      }
    })
  }
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
  const initialMs = await ready()
  const renderer = await graphics()
  console.log('WebGL 2 renderer:', renderer)
  const countdown = '#waves .threat span'
  const initial = await page.locator(countdown).textContent()
  await page.waitForFunction(([s, text]) => document.querySelector(s).textContent !== text, [countdown, initial])
  assert.equal(await page.locator('#resources .miniature.goods').count(), 6)
  assert.equal(await page.locator('#tabs .miniature.structure').count(), 6)
  await visible('#objective:has-text("Build a Lumber Camp")')
  await click('objective')
  await visible('#hint:has-text("Lumber Camp")')
  await visible('#hint .price .goods')
  await visible('#choices .on .structure')
  await page.keyboard.press('Escape')
  await tile(3, 3)
  await visible('#inspect h3:has-text("Farm")')
  await click('i:upgrade')
  await visible('#inspect:has-text("Upgrading to 2")')
  await visible('#inspect:has-text("Building level 2")')
  await visible('#inspect:has-text("Upgrade complete")')
  await visible('#inspect .ix-level:has-text("Level 2")')
  await click('i:close')
  await click('pause')
  await visible('#clock [data-cmd="pause"].on')
  await hidden('#hint')
  await checkDepth()
  await tile(0, 0)
  await visible('#inspect [data-cmd="i:rifts"]')
  assert.equal(await page.locator('[data-cmd="i:realm"]').count(), 0)
  await click('i:rifts')
  await visible('#mini')
  await close()
  await click('i:close')
  await tile(3, -2)
  await click('i:freight')
  assert.equal(await page.locator('#dialog h2').textContent(), 'Deliveries')
  await close()
  await click('i:close')
  await page.keyboard.press('m')
  await visible('#mini')
  await close()
  await tile(-5, -3)
  await visible('#inspect h3:has-text("Wood")')
  await click('i:build')
  await visible('#hint:has-text("Lumber Camp")')
  await page.keyboard.press('Escape')
  await click('tab:0')
  await click('pick:lumber')
  await tile(-4, -2)
  await tile(-4, -2)
  await visible('#inspect:has-text("Under construction")')
  await page.keyboard.press('Space')
  await visible('#clock [data-cmd="speed:1"].on')
  await click('speed:4')
  await visible('#inspect:has-text("Gathering Wood")')
  await click('i:details')
  await click('i:toggle')
  await visible('#inspect:has-text("Paused")')
  await click('i:toggle')
  await click('i:close')
  await click('tab:2')
  await click('pick:arrow')
  await tile(1, 2)
  await visible('#hint:has-text("Arrow Tower")')
  await visible('#hint .error:has-text("Road")')
  await hidden('#notifications')
  await tile(4, -1)
  await page.keyboard.press('g')
  await visible('#hint:has-text("Mana grid")')
  await page.keyboard.press('g')

  for (const [id, heading] of [
    ['heroes', 'Heroes'], ['quests', 'Campaign']
  ]) {
    await click(id, page.locator(id === 'quests' ? '#objective' : '#rail'))
    assert.equal(await page.locator('#dialog h2').textContent(), heading)
    await close()
  }
  await click('research')
  await click('p:study:mining')
  await visible('#study-mining:has-text("In progress")')
  await close()
  await visible('#rail .studying')
  await hidden('#hint')
  await hidden('#rail .studying')
  await page.keyboard.press('r')
  await visible('#study-mining:has-text("Complete")')
  await close()
  await click('settings')
  await click('save:1')
  await visible('#slotStatus:has-text("Saved to slot 1")')
  const before = await slot(1)
  assert.ok(before.tech.mining && before.made.wood > 0)
  assert.equal(before.builds.find(b => b.id === 'farm').level, 2)
  assert.ok(before.builds.some(b => b.id === 'arrow' && !b.plan))
  assert.ok(!before.builds.some(b => b.x === 1 && b.y === 2), 'Tower landed on an existing road')
  assert.equal(before.wave, 0)
  console.log('Production, building controls, research and manual save passed')
  await close()

  // The game saves on pagehide. Install a one-use autosave after that handler,
  // before the module reads it on reload. Keep the actual manual slot intact.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('battle-loaded')) return
    const state = JSON.parse(localStorage.getItem('elderfall:v1:slot1'))
    localStorage.setItem('elderfall:v1:auto', JSON.stringify({ ...state, wait: 3 }))
    sessionStorage.setItem('battle-loaded', '1')
  })
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 })
  await ready()
  await visible('#waves:has-text("foes")')
  await graphics()
  const frames = page.evaluate(() => new Promise(resolve => {
    const times = []
    function collect(t) {
      times.push(t)
      if (t - times[0] >= 1500 && times.length >= 6) resolve(times)
      else requestAnimationFrame(collect)
    }
    requestAnimationFrame(collect)
  }))
  const times = await frames
  await click('speed:4')
  await visible('#waves:has-text("Wave 2")')
  await graphics()
  await click('settings')
  await click('save:3')
  const victory = await slot(3)
  assert.ok(victory.waves === 1 && victory.kills > 0 && !victory.active)
  await close()
  assert.ok(times.length > 2)
  const intervals = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b)
  console.log('Timed wave passed with', victory.kills, 'enemies defeated')
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 })
  const reloadMs = await ready()
  await visible('#waves:has-text("Wave 2")')
  await click('settings')
  await click('load:1')
  await hidden('#dialog')
  await visible('#waves:has-text("Wave 1")')
  await tile(-4, -2)
  await visible('#inspect h3:has-text("Lumber Camp")')
  await visible('#inspect:has-text("Gathering Wood")')
  await click('settings')
  await click('save:2')
  const after = await slot(2)
  assert.equal(before.seed, after.seed)
  assert.equal(after.wave, 0)
  assert.deepEqual(after.tech, before.tech)
  await close()
  await click('i:close')
  for (const [width,height] of [[320,568],[390,844],[736,380]]) {
    await page.setViewportSize({width,height})
    const issues=await page.evaluate(()=>{
      const errors=[]
      const bar=getComputedStyle(document.querySelector('#hud'),'::before')
      const top=getComputedStyle(document.querySelector('#top'))
      for (const part of [bar,top]) {
        if (part.backgroundImage!=='none'||!part.backgroundColor.startsWith('rgb(')) errors.push('expected opaque mobile bars')
      }
      if(document.querySelector('#hud canvas'))errors.push('map covers the playfield')
      const boxes=['resources','clock','waves','objective','crest','tabs','spells','rail'].map(id=>
        [id,document.getElementById(id).getBoundingClientRect()])
      for (const [i,[id,a]] of boxes.entries()) {
        if (!a.width||a.left<-.1||a.right>innerWidth+.1||a.bottom>innerHeight+.1) errors.push(id+' outside viewport')
        for (const [name,b] of boxes.slice(i+1)) {
          if (Math.min(a.right,b.right)>Math.max(a.left,b.left)+.1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+.1)
            errors.push(id+' overlaps '+name)
        }
      }
      return errors
    })
    assert.deepEqual(issues,[],width+'px mobile HUD')
    const trayTop=()=>page.evaluate(()=>innerHeight-parseFloat(getComputedStyle(document.querySelector('#hud'),'::before').height))
    const top=await trayTop()
    assert.deepEqual(await page.locator('#rail button').allTextContents(), ['Research','Heroes'])
    for (const [key,heading] of [['wood','Wood'],['mana','Mana Grid'],['people','Citizens']]) {
      await page.locator('#resources .res-'+key).click()
      assert.equal(await page.locator('#dialog h2').textContent(),heading)
      await visible('#veil.docked #dialog.brief')
      assert.ok((await page.locator('#dialog').boundingBox()).y>=top-1,'Counter covered the game')
      assert.equal(await page.locator('#dialog .pd-tabs').count(),0)
      if(key==='wood'){
        await click('p:more')
        await visible('#dialog h2:has-text("Storage")')
      }
      await close()
    }
    await click('tab:1')
    await click('pick:claim')
    await page.mouse.move(width-30,height*.48)
    await page.mouse.down()
    await page.mouse.move(30,height*.48,{steps:4})
    await page.mouse.up()
    for(let n=0;n<3;n++)await page.mouse.click(width-35,height*.48)
    await visible('#hint .error:has-text("inside your border")')
    assert.equal(await page.locator('#notifications,#hint small.error').count(),1)
    const bar=await trayTop()
    assert.ok((await page.locator('#hint').boundingBox()).y>=bar-1,'Placement covered the game')
    if(width<650)assert.equal(bar,top,'Selection changed the size of the battlefield')
    await click('cancel')
    await hidden('#hint')
    await click('home')
    await click('quests',page.locator('#objective'))
    await click('p:open:rifts',page.locator('#dialog .pd-tabs'))
    await visible('#mini')
    await page.locator('#mini').click()
    await hidden('#dialog')
  }
  await checkBattleHud()
  await checkNarrowActions()
  await graphics()
  assert.deepEqual(errors, [])
  console.log('Browser smoke passed for', url)
  console.table({
    'Ready (ms)': initialMs,
    'Reload (ms)': reloadMs,
    'Battle frame samples': intervals.length,
    'Median interval (ms)': intervals[Math.floor(intervals.length / 2)].toFixed(1),
    '95th percentile (ms)': intervals[Math.ceil(intervals.length * .95) - 1].toFixed(1)
  })
}

try {
  await run()
} catch (e) {
  console.error('Browser errors', errors)
  console.error('Last visible UI', await page.locator('body').innerText())
  throw e
} finally {
  await browser.close()
}