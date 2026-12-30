import {names} from './catalog.js'
import {miniature} from './miniatures.js'

export const heading = s => s.replace(/\b[a-z]/g, c=>c.toUpperCase())
export const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const clock = n => Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')
export const fixed = n => Number(n.toFixed(1))
export const item = (image,label) => `<span class="pd-item">${image}<span>${label}</span></span>`
export const goods = (k,label=names[k]) => item(miniature(k),label)
export const btn = (cmd,label,cls='',disabled=false) => `<button type="button" class="pd-button ${cls}" data-cmd="p:${cmd}" ${disabled?'disabled':''}>${label}</button>`
export const link = (page,label) => btn('open:'+page,label,'pd-link')
export const find = (o,label='Locate') => btn('find:'+o.x+':'+o.y,label,'pd-link')
export const material = (k,label,cls='pd-link') => btn('material:'+k,goods(k,label),cls)
export const tab = (cmd,label,active,tip='') => `<button type="button" class="pd-tab" ${tip?'title="'+tip+'" aria-label="'+tip+'"':''} data-cmd="p:${cmd}" aria-pressed="${active}">${label}</button>`
export const navigation = tabs => `<nav class="pd-tabs">${tabs.join('')}</nav>`
export const tabs = (items,page) => navigation(Object.entries(items).map(([id,label])=>tab('open:'+id,label,id===page)))
export const title = (name,summary='',nav='') => `<header class="pd-head"><div class="pd-header"><h2>${name}</h2>${summary&&`<span>${summary}</span>`}</div>${nav}</header>`
export const section = (label,meta='') => `<div class="pd-section"><h3>${label}</h3><span>${meta}</span></div>`
export const row = (label,value,cls='') => `<div class="pd-row ${cls}"><span>${label}</span><span>${value}</span></div>`
export const stats = entries => `<dl class="pd-stats">${entries.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`
export const bar = (n,d) => `<div class="pd-bar"><i style="width:${Math.max(0,Math.min(100,n/Math.max(1,d)*100))}%"></i></div>`
export const manifest = cargo => Object.entries(cargo).filter(([,n])=>n>0).map(([k,n])=>goods(k,n+' '+names[k])).join(' · ')
export function cost(items,stock) {
  return `<span class="pd-cost">${Object.entries(items).map(([k,n])=>stock[k]<n
    ? material(k,stock[k]+'/'+n+' '+names[k],'pd-link pd-low')
    : goods(k,n+' '+names[k])).join('')}</span>`
}