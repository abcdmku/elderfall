import glyphs, { aliases } from './glyphs.js'
import {miniature,structureIcon,portrait} from './miniatures.js'

// Biomes, units, and deposits still use atlas IDs as their visual keys.
const sheets = {
  b: ['nexus','lumber','arrow','house','quarry','mine','mage','farm','smelt','store','well','rift'],
  m: ['claim','gate','wall','cannon','academy','herb','hunt','mill','wire','spire','tree','necro'],
  e: ['frost','beam','phoenix','storm','spikes','fire','road','belt','golem','sky','portal','orchard'],
  n: ['orchard','wood','leaf','orchard','stone','ironore','manashards','voidessence','herbs','ancientrelics','stone','herbs'],
  u: ['backpack','sword','book-bookmark','target','dog','boot','bone','hand-fist','bird','bug-beetle','flame','cart'],
  i: ['wood','stone','ironingots','food','mana','heroes','research','realm','fire','ice','heal','defense','book-bookmark','sword','target','wave']
}
const art = Object.fromEntries(Object.entries(sheets).flatMap(([prefix,ids])=>
  ids.map((id,i)=>[prefix+i,id])
))

// The containing control supplies size and color.
export function symbol(id) {
  const key = art[id] ?? id
  const painted=portrait(id)||miniature(key)||structureIcon(key)
  if(painted)return painted
  const name = aliases[key] ?? key
  return Object.hasOwn(glyphs,name) ? glyphs[name] : glyphs.package
}