import {B,names} from './catalog.js'

// Both atlases are baked from game art. Keep cell order in sync with the generators.
function atlas(keys,columns,kind){
 const rows=Math.ceil(keys.length/columns)
 const images=new Map(keys.map((key,i)=>{
   const x=i%columns/(columns-1)*100,y=Math.floor(i/columns)/(rows-1)*100
   return [key,`<span class="miniature ${kind}" aria-hidden="true" style="background-position:${x}% ${y}%"></span>`]
 }))
 return key=>images.get(key)||''
}
export const miniature=atlas([...Object.keys(names),'mana','people'],6,'goods')
export const structureIcon=atlas(Object.keys(B),9,'structure')

export const portrait=atlas([...Array.from({length:11},(_,i)=>'u'+i),'villager','sack','ore','builder','golem'],4,'portrait')