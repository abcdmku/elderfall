import { B, names, tech, branches, biomes, heroes } from './catalog.js'
import { contains, transfer } from './game.js'
import { miniature, structureIcon, portrait } from './miniatures.js'
import { heading, fixed, btn, link, find, tab, navigation, title, section, row, stats, bar } from './panel-kit.js'
import { inventory, population, mana, freight, counter } from './supplies-panel.js'
import { campaign, campaignStep } from './campaign-panel.js'
export { campaignStep }

const gearCosts = [{ ironingots:8, wood:16 }, { steel:8, crystaldust:6 }, { artifactcomponents:1, divinesparks:1 }]
const gearNames = [
  ['Oak Staff','Starwood Staff','Runic Scepter','Staff of the First Dawn'],
  ['Shortsword','Iron Falchion','Frostbrand','Crown of Blades'],
  ['Yew Bow','Ironwood Bow','Wyrmbow','The Last Horizon']
]
const skills = [['Emberheart','Far Sight'],['Shield Breaker','Long Arm'],['Deadeye','Eagle Eye']]
const pageState = new WeakMap()
function state(sim) {
  if (!pageState.has(sim)) pageState.set(sim,{ branch:0, hero:0, material:null })
  return pageState.get(sim)
}

const studyArt = {
  mining:'mine',trade:'store',wilds:'camp',war:'cannon',runes:'spire',death:'necro',legend:'phoenix',
  grid:'ley',ritual:'ritual',rift:'portal',world:'seed',work:'mill',automation:'golem',flight:'sky',
  settle:'watch',court:'citadel'
}

const schools=['Wealth','War','Arcane','Works','Crown','Lands']
const schoolsArt=['store','cannon','well','mill','citadel','camp']
const effects={
  mining:'Double mine and quarry output. Unlock orchards and fisheries.',
  trade:'Double storage and porter loads. Unlock bakeries.',
  wilds:'Gather regional materials at field camps.',
  war:'Unlock gates, spikes, cannons and mage towers.',
  runes:'Elemental towers, runes and fields. Arrows deal 60% more damage.',
  death:'Unlock necromantic and beam towers, gravity wells and void mines.',
  legend:'Summon the four legendary towers.',
  grid:'Unlock leylines, batteries, crystals, transformers and crystal mills.',
  ritual:'Halve spell cooldowns. Unlock rituals, stabilizers, alchemy and enchanting.',
  rift:'Seal portals, hunt titans, build gates and reactors.',
  world:'Craft celestial cores and a World Seed to restore the continent.',
  work:'Unlock lumber mills, ink presses, forges and cart depots.',
  automation:'Workshops run 25% faster. Unlock conveyors, golems and runeforges.',
  flight:'Unlock skyships and the artifact foundry.',
  settle:'Unlock watch towers, outposts, hunting lodges and scholars.',
  court:'Unlock citadels and skilled citizens. Raise happiness.'
}
function terms(items,stock,control) {
  const due=Object.entries(items).map(([k,n])=>{
    const short=stock[k]<n, number=short?stock[k]+'/'+n:n
    const label=short?stock[k]+' of '+n+' '+names[k]:n+' '+names[k]
    return `<button class="pd-price ${short?'pd-low':''}" data-cmd="p:material:${k}" aria-label="${label} · View sources" title="${label}">${miniature(k)}${number}</button>`
  })
  return `<div class="pd-terms"><div class="pd-due">${due.join('')}</div>${control}</div>`
}
function research(sim,st) {
  const {g}=sim, studies=Object.values(tech), current=tech[g.study?.id]
  const menu=navigation(branches.map((label,i)=>tab('branch:'+i,structureIcon(schoolsArt[i])+schools[i],st.branch===i,label)))
  const remaining=current&&Math.ceil(g.study.left/sim.science)+'s'
  const status=current?`${heading(current.name)} · ${remaining}`:`${Object.keys(g.tech).length} / ${studies.length} learned`
  const list=studies.filter(t=>t.branch===st.branch).map(t=>{
    const done=g.tech[t.id], underway=current===t, region=t.branch===5?Number(t.id.slice(3)):null
    const needs=t.needs&&!g.tech[t.needs]?tech[t.needs]:null
    const time=Math.ceil(t.time/sim.science)+'s'
    const lack=Object.keys(t.cost).find(k=>g.stock[k]<t.cost[k])
    const ready=!needs&&!(region!==null&&!sim.regions.has(region))
    let control
    if(done)control='<span class="pd-good">Complete</span>'
    else if(underway)control=`<div class="pd-terms">${bar(t.time-g.study.left,t.time)}<span class="pd-good">In progress · ${remaining}</span></div>`
    else if(needs)control=link('tech:'+needs.id,'Requires '+heading(needs.name)+' ›')
    else if(!ready)control=find(g.rifts[region],'Find '+biomes[region][0]+' to claim ›')
    else if(lack)control=terms(t.cost,g.stock,btn('material:'+lack,'Find '+names[lack]+' ›','pd-source'))
    else control=terms(t.cost,g.stock,btn('study:'+t.id,current?'Busy · '+remaining:'Research · '+time,'pd-main',!!current))
    const description=region===null?effects[t.id]:biomes[region][0]+' · '+biomes[region][6]
    const illustration=region===null?structureIcon(studyArt[t.id]):miniature(biomes[region][2])
    return `<article id="study-${t.id}" class="pd-study ${st.focus===t.id?'pd-focus':''}">
      ${illustration}<div><h3>${heading(t.name)}</h3><p>${description}</p></div>${control}</article>`
  })
  return title('Research',status,menu)+list.join('')+`<small class="pd-rate">Research speed · ${Math.round(sim.science*100)}%</small>`
}

export const talentPoints=h=>h?Math.max(0,h.level-1-h.path[0]-h.path[1]):0

function company(sim,st) {
  const {g}=sim, id=st.hero, def=heroes[id], h=g.heroes.find(v=>v.id===id)
  const menu=navigation(heroes.map((v,i)=>{
    const points=talentPoints(g.heroes.find(hero=>hero.id===i))
    return tab('hero:'+i,v.name+(points?' <sup class="pd-good">+'+points+'</sup>':''),i===id)
  }))
  const damage=def.damage*(h?1+(h.level-1)*.14+h.path[0]*.22+h.gear*.38:1)
  const range=def.range*(g.weather===3?.8:1)+(h?h.path[1]*.6:0)
  const attack=['Arcane Burst','Slowing Strike','Twin Arrows'][id]
  const attributes=stats([['Damage',fixed(damage)],['Range',fixed(range)],['Interval',def.delay+'s'],['Targets',(def.chain||1)+(h?.path[0]>=3?1:0)]])
  const points=talentPoints(h)
  const summary=h?btn('equipment','<span>Equipment ↓</span><span>Skills ↑</span>','pd-jump'):'Recruit '+def.name
  const intro=title('Heroes',summary,menu)+
    `<div class="pd-hero">${portrait(def.art)}<div><h3>${def.role}</h3><small>${attack}</small>
     ${h?bar(h.xp,h.level*40)+`<small>Lv. ${h.level} · ${h.xp}/${h.level*40} XP</small>${points?'<small class="pd-good">'+points+' point'+(points===1?'':'s')+' available</small>':''}`:''}</div>${h?btn('locateHero:'+id,'Locate','pd-locate'):''}</div>`
  if(!h) {
    const missing=Object.keys(def.cost).filter(k=>g.stock[k]<def.cost[k]),lack=missing[0]
    if(missing.length>1){
      const sources=missing.map(k=>btn('material:'+k,'<b>'+miniature(k)+' '+g.stock[k]+'/'+def.cost[k]+'</b>Find '+names[k]+' ›','pd-source')).join('')
      return intro+'<div class="pd-sources">'+sources+'</div>'+attributes
    }
    return intro+terms(def.cost,g.stock,lack?btn('material:'+lack,'Find '+names[lack]+' ›','pd-source'):btn('recruit:'+id,'Recruit '+def.name,'pd-main'))+
      attributes
  }
  const talents=h.path.map((rank,i)=>{
    const bonus=i?'2s slow':'Extra target'
    return `<button type="button" data-cmd="p:skill:${id}:${i}" class="pd-rank" ${points?'':'disabled'}>
      <b>${skills[id][i]} · ${rank}</b>
      <small>${i?'+0.6 range':'+22% base damage'}</small>
      <small class="${rank>=3?'pd-good':''}">${bonus}${rank<3?' at 3':''}</small>
      <span>${points?'Train':'Rank '+rank}</span>
    </button>`
  })
  const gear=gearCosts[h.gear],lack=gear&&Object.keys(gear).find(k=>g.stock[k]<gear[k])
  const equipment=gear
    ? `<div class="pd-craft"><img class="arm" alt="" src="assets/equipment/${['staff','sword','bow'][id]}-${h.gear}.webp" width="55" height="55"><div><b>${gearNames[id][h.gear+1]}</b><small>Damage ${fixed(damage)} → ${fixed(damage+.38*def.damage)} · +38% base</small></div></div>`+
      terms(gear,g.stock,lack?btn('material:'+lack,'Find '+names[lack]+' ›','pd-source'):btn('gear:'+id,'Craft & equip','pd-main'))
    : ''
  return intro+'<div class="pd-talents">'+talents.join('')+'</div>'+section('Equipment',gear?'':'Fully upgraded')+
    row('<b>'+gearNames[id][h.gear]+'</b>',h.gear?'Equipped · +'+h.gear*38+'%':'Equipped')+equipment+attributes
}

export function panel(page,ctx,resource){
  const {sim}=ctx, st=state(sim)
  const selection=ctx.selected
  if(selection!==st.selection){
    if(selection?.kind==='hero') st.hero=selection.h.id
    if(selection?.kind==='rift') st.branch=tech.rift.branch
    st.selection=selection
  }
  st.page=page
  let content=''
  if(resource)content=counter(sim,resource)
  else if(page==='inventory') content=title('Storage',st.material?btn('stock','‹ All stock','pd-jump'):sim.storage+' per material')+inventory(sim,st)
  else if(page==='population') content=title('Citizens')+population(sim)
  else if(page==='mana') content=title('Mana Grid')+mana(sim)
  else if(page==='freight') content=title('Deliveries')+freight(sim)
  else if(['quests','rifts','history'].includes(page))content=campaign(page,sim)
  else if(page==='research') content=research(sim,st)
  else if(page==='heroes') content=company(sim,st)
  else return ''
  return '<div class="pd pd-'+page+'">'+content+'</div>'
}

function reveal(selector){
  if(typeof document!=='undefined')queueMicrotask(()=>document.querySelector(selector)?.scrollIntoView({block:'start'}))
}

function switchTab(ctx,page){
  ctx.open(page)
  // A tab shares its dialog with the previous page, but the player should
  // always see the first item when switching research branches or heroes.
  if(typeof document!=='undefined')document.getElementById('dialog')?.scrollTo(0,0)
}

export function action(cmd,ctx){
  const {sim}=ctx, {g}=sim, st=state(sim)
  const [,verb,arg,opt] = cmd.split(':')
  const id=Number(arg), h=g.heroes.find(v=>v.id===id)
  if((g.lost||g.won)&&['study','recruit','skill','gear'].includes(verb))return
  switch(verb){
    case 'more':
      ctx.open(st.page)
      return
    case 'locateHero':
      if(h){
        ctx.close()
        ctx.center(h.x,h.y,{kind:'hero',h})
      }
      return
    case 'open':
      if(arg==='tech'&&Object.hasOwn(tech,opt)){
        st.branch=tech[opt].branch
        st.focus=opt
        st.selection=ctx.selected
        ctx.open('research')
        reveal('#study-'+opt)
      }else ctx.open(arg)
      return
    case 'find':
      ctx.close()
      ctx.center(id,Number(opt))
      return
    case 'site':{
      const b=sim.byId.get(id)
      if(b){
        ctx.close()
        ctx.center(b.x,b.y,{kind:'building',b})
      }
      return
    }
    case 'build':
      if(Object.hasOwn(B,arg)&&(arg===campaignStep(sim).build||['house','wire','well'].includes(arg)||B[arg].out)){
        ctx.close()
        ctx.build(arg)
      }
      return
    case 'stock':{
      const key=st.material
      st.material=null
      ctx.open('inventory')
      reveal('.sp-store [data-cmd="p:material:'+key+'"]')
      return
    }
    case 'material':
      if(!Object.hasOwn(names,arg))return
      st.material=st.material===arg&&st.page==='inventory'?null:arg
      ctx.open('inventory')
      if(st.material)reveal('.pd-detail')
      return
    case 'branch':
      if(!branches[id])return
      st.branch=id
      st.focus=null
      switchTab(ctx,'research')
      return
    case 'study':
      st.focus=null
      sim.study(arg)
      if(g.study?.id===arg)ctx.save()
      ctx.open('research')
      return
    case 'equipment':
      reveal(document.getElementById('dialog').classList.contains('geared')?'.pd-hero':'.pd-heroes .pd-section')
      return
    case 'hero':
      if(!heroes[id])return
      st.hero=id
      st.selection=ctx.selected
      switchTab(ctx,'heroes')
      return
    case 'recruit':
      if(!h&&heroes[id]&&contains(g.stock,heroes[id].cost)){
        sim.recruit(id)
        ctx.save()
      }
      break
    case 'skill':
      if(talentPoints(h)&&[0,1].includes(+opt)){
        h.path[+opt]++
        ctx.save()
      }
      break
    case 'gear':
      if(h&&gearCosts[h.gear]&&contains(g.stock,gearCosts[h.gear])){
        transfer(g.stock,gearCosts[h.gear],-1)
        h.gear++
        ctx.save()
      }
      break
    default:return
  }
  ctx.open('heroes')
}