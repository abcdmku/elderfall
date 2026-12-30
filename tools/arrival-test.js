// node tools/arrival-test.js [https://owner.github.io/elderfall/]
// Delay and fail the entry module in an isolated browser, without a server.
import assert from 'node:assert/strict'
import { resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../', import.meta.url))
const fixture = 'http://local.test/elderfall/'
const url = process.argv[2] || fixture
const browser = await chromium.launch({channel:'chromium'})
const page = await browser.newPage({viewport:{width:1440,height:900},isMobile:true,hasTouch:true,deviceScaleFactor:2})
const errors = []
page.on('pageerror', e => errors.push(e.stack || e.message))
page.setDefaultTimeout(30000)

async function screen(width, height) {
  await page.setViewportSize({width,height})
  const loading = page.locator('#loading')
  await loading.waitFor({state:'visible'})
  await loading.locator('img').evaluate(image=>image.decode())
  assert.match(await loading.innerText(), /Elderfall/i)
  assert.ok(await loading.getByRole('status').isVisible(), 'No loading status')
  assert.ok(await page.locator('#hud').isHidden(), 'Incomplete HUD during startup')
  const covered = await loading.evaluate(el => {
    const r = el.getBoundingClientRect()
    const points = [[3,3],[innerWidth/2,innerHeight/2],[innerWidth-3,innerHeight-3]]
    return r.x<=0 && r.y<=0 && r.right>=innerWidth && r.bottom>=innerHeight &&
      points.every(([x,y])=>el.contains(document.elementFromPoint(x,y)))
  })
  assert.ok(covered, width+'px loader left game controls exposed')
  assert.equal(await page.locator('#world[data-ready]').count(),0)
}

async function firstContact() {
  await page.locator('#world[data-ready]').waitFor()
  await page.locator('#loading').waitFor({state:'detached'})
  await page.locator('#clock').waitFor()
  // Observe the first rendered enemy, then pause so slow test hosts can save it.
  return page.evaluate(async () => {
    const {View} = await import('./src/view.js')
    const draw = View.prototype.draw
    return new Promise((resolve,reject) => {
      const timeout = setTimeout(()=>reject(Error('No monster rendered during startup')),15000)
      View.prototype.draw = function(...args) {
        draw.apply(this,args)
        const {monsters,time,seed} = this.sim.g
        const m = monsters[0]
        if (!m) return
        View.prototype.draw = draw
        clearTimeout(timeout)
        const [x,y] = this.ground(m.x,m.y,.3)
        const rendered = [...this.valley.moving.list].some(([source,mesh]) =>
          source.parent?.name==='u'+(m.kind+4) && mesh.visible && mesh.count>0)
        const visible = rendered && document.elementFromPoint(x,y)===this.el && this.pick(x,y)?.m===m
        document.querySelector('[data-cmd="pause"]').click()
        resolve({time,seed,num:m.num,visible})
      }
    })
  })
}

try {
  if (url===fixture) await page.route(fixture+'**', async route => {
    const name = decodeURIComponent(new URL(route.request().url()).pathname.slice('/elderfall/'.length))
    const path = resolve(root,name||'index.html')
    if (!path.startsWith(resolve(root)+sep)) return route.fulfill({status:403})
    await route.fulfill({path})
  })
  const entry = /\/src\/main\.js(?:\?.*)?$/
  const gate = Promise.withResolvers()
  await page.route(entry, async route => { await gate.promise; await route.fallback() }, {times:1})
  await page.emulateMedia({reducedMotion:'reduce'})
  await Promise.all([page.waitForRequest(entry),page.goto(url,{waitUntil:'commit'})])
  for (const [w,h] of [[1440,900],[320,568],[736,380],[390,844]]) await screen(w,h)
  const animations = await page.locator('#loading').evaluate(el=>el.getAnimations({subtree:true}).length)
  assert.equal(animations,0,'Loader should respect reduced motion')
  await page.emulateMedia({reducedMotion:'no-preference'})
  // A phone can resize between module evaluation and world construction.
  await page.locator('#stage').evaluate(el => {
    const observer = new MutationObserver(() => {
      observer.disconnect()
      window.dispatchEvent(new Event('resize'))
    })
    observer.observe(el,{childList:true})
  })
  gate.resolve()
  const first = await firstContact()
  assert.ok(first.visible,'First monster should be on the playable area of the phone screen')
  assert.ok(first.time>=4 && first.time<=5.5,'Unexpected first contact at '+first.time+'s')
  await page.locator('[data-cmd="settings"]').tap()
  await page.locator('[data-cmd="save:1"]').tap()
  const slot = await page.evaluate(()=>JSON.parse(localStorage.getItem('elderfall:v1:slot1')))
  assert.equal(slot.monsters[0].num,first.num)

  // The game autosaves on pagehide. Retry must recover that same kingdom.
  await page.route(entry,route=>route.abort('failed'),{times:1})
  await page.reload({waitUntil:'commit'})
  await page.locator('#failure').waitFor()
  assert.match(await page.locator('#failure [role=alert]').innerText(),/connection/i)
  assert.ok(await page.locator('#retry').evaluate(el=>el===document.activeElement && el.clientHeight>=44),
    'Retry should receive focus and provide a touch-sized target')
  await page.locator('#retry').tap()
  const resumed = await firstContact()
  assert.equal(resumed.seed,slot.seed)
  assert.equal(resumed.num,first.num)
  assert.ok(resumed.time>=slot.time && resumed.time<slot.time+1)
  assert.deepEqual(errors,[])
  console.log('Loader, first contact at '+first.time.toFixed(2)+'s, failed download and retry passed for',url)
} finally {
  await browser.close()
}
