export const materials = [
 ['Wood','Stone','Iron Ore','Mana Shards','Herbs','Grain','Food'],
 ['Iron Ingots','Refined Lumber','Crystal Dust','Arcane Ink','Enchanted Stone'],
 ['Steel','Mana Batteries','Spell Components','Runic Plates','Alchemical Reagents'],
 ['Dragonsteel','Soul Crystals','Void Essence','Living Wood','Ancient Relics','Runic Steel','Artifact Components'],
 ['Celestial Core','World Seed','Divine Sparks','Primordial Essence']
]
export const names=Object.fromEntries(materials.flat().map(n=>[n.replaceAll(' ','').toLowerCase(),n]))
export const biomes=[
 // name, tint, export, local strain, hazard, field research, discovery perk
 ['Grasslands','#8aaf43','grain','Thornwolf','Thorn packs run 15% faster','Crop rotation','Double grain yields'],
 ['Ancient Forest','#206d4b','livingwood','Briar stalker','Beasts regenerate in the shade','Green pact','Double wood yields'],
 ['Crystal Plains','#64c6bf','soulcrystals','Glasswing','Flying swarms','Resonance','Wells produce 50% more mana'],
 ['Ash Wastes','#bc643c','dragonsteel','Ash brute','Searing air doubles siege damage','Kiln mastery','Double smelter yields'],
 ['Corrupted Marsh','#636c3a','voidessence','Bog conjurer','Miasma slows freight','Antidotes','Prevent marsh freight penalties'],
 ['Frozen Highlands','#c4dce9','manashards','Rime hunter','Deep snow slows freight','Winter gear','Prevent snow and blizzard penalties'],
 ['Obsidian Fields','#60475c','primordialessence','Basalt burrower','Burrowers breach your perimeter','Hardened stone','Cut structural damage by 25%'],
 ['Arcane Ruins','#9789b6','ancientrelics','Hollow magus','Wild magic weakens generators','Restoration','Restore full output in ruins']
]
export const weather=[
 ['Clear','sun','Calm skies. All systems normal.'],['Rain','cloud-rain','Farms grow 50% faster.'],['Blizzard','snowflake','Ground freight moves at 60% speed.'],['Sandstorm','wind','Defense range falls by 20%.'],['Mana Storm','lightning','Mana sources lose 45% output unless stabilized.'],['Eclipse','moon','Enemies deal 40% extra damage.']
]
export const branches=['Economy','Military','Arcane','Engineering','Kingdom','Field studies']
export const tech={}
function addTech(id,branch,name,desc,time,cost,needs){
 tech[id]={id,name,branch,desc,cost,time,needs}
}
addTech('mining',0,'Deep mining','Mines and quarries produce twice as much. Unlock orchards and fisheries.',18,{wood:30,stone:20})
addTech('trade',0,'Merchant guilds','Double all storage. Porters carry twice as much. Unlock bakeries.',32,{ironingots:8,food:24},'mining')
addTech('wilds',0,'Expeditions','Extract the unique resource of each region with a field camp.',42,{refinedlumber:10,arcaneink:4},'trade')
addTech('war',1,'Siegecraft','Build cannon towers, gates, spikes and mage towers.',20,{stone:35,ironore:12})
addTech('runes',1,'Runic warfare','Build elemental towers, runes and fields. Arrow towers gain piercing ammunition (+60% damage).',35,{ironingots:12,crystaldust:6},'war')
addTech('death',1,'Forbidden arts','Unlock necromantic and beam towers, gravity wells and void mines.',45,{steel:8,spellcomponents:5},'runes')
addTech('legend',1,'Legendary guardians','Summon the four legendary towers.',64,{runicsteel:3,artifactcomponents:1},'death')
addTech('grid',2,'Ley weaving','Unlock leylines, crystals, batteries, transformers, and crystal mills.',20,{manashards:12,stone:18})
addTech('ritual',2,'High magic','Enable rituals, stabilizers, alchemy and enchanting. Halve spell cooldowns.',35,{crystaldust:8,herbs:8},'grid')
addTech('rift',2,'Rift walking','Open dimensional gates, launch titan hunts and seal corrupted portals. Unlock reactors.',55,{spellcomponents:4,runicplates:4},'ritual')
addTech('world',2,'World shaping','Craft celestial cores and the World Seed. Restore the continent at the Nexus.',70,{ancientrelics:2,divinesparks:2,artifactcomponents:1},'rift')
addTech('work',3,'Water power','Build lumber mills, ink presses, forges and cart depots.',18,{wood:35,ironore:8})
addTech('automation',3,'Artificers','Control conveyors, golems and runeforges. All workshops operate 25% faster.',38,{steel:6,arcaneink:3},'work')
addTech('flight',3,'Aether engines','Deploy skyships and build the artifact foundry.',55,{manabatteries:3,runicplates:3},'automation')
addTech('settle',4,'Frontier charter','Unlock watch towers, outposts, hunting lodges and scholars.',16,{food:20,wood:25})
addTech('court',4,'Royal council','Build citadels. Unlock skilled citizens and increase happiness.',40,{refinedlumber:8,enchantedstone:5},'settle')
biomes.forEach((b,i)=>addTech('bio'+i,5,b[5],b[6]+' · Requires a claim in '+b[0]+'.',25,{[b[2]]:2,food:10}))

export const B={},tabs=['Gather','Kingdom','Defense','Mana','Industry','Logistics']
export const startingBuildings={nexus:[0,0],house:[-3,-1],well:[-2,3],store:[3,-2],farm:[3,3]}
// The founding estate has larger lots than the outlying single-tile plots.
// Allow eaves and plants to overhang without resizing neighbouring yards.
const lotScale={farm:.6,store:.72,lumber:.72,quarry:.72,mine:.72,
 arrow:.8,watch:.8,citadel:.76,tree:.8,well:.83}
export function buildingScale(id,x,y){
 const lot=startingBuildings[id],d=B[id]
 if(lot&&lot[0]===x&&lot[1]===y)return id==='farm'?1.12:1
 if(id==='nexus'||id==='gate'||d.line||d.trap||id==='claim')return 1
 return lotScale[id]??(d.damage||d.source ? .89 : .78)
}
export const tabIcons=['axe','castle-turret','shield-chevron','lightning','gear-six','package']
function add(id,tab,name,art,cost,desc,props={}) {
 B[id]={id,tab,name,art,cost,desc,hp:320,size:1.38,...props}
}
add('nexus',-1,'Ancient Nexus','b0',{},'The heart of your kingdom. Houses twelve citizens, powers the grid and stores supplies.',{hp:3500,range:4,damage:18,delay:1.2,source:12,link:5,claim:6.6,size:3.18,beds:12,storage:400})
function prod(id,tab,name,art,cost,out,qty,sec,props={}){
 add(id,tab,name,art,cost,props.desc||'Stock travels to the Nexus by porter.',{out,qty,sec,job:0,...props})
}
prod('lumber',0,'Lumber Camp','b1',{wood:20},'wood',6,6,{node:'wood'})
prod('quarry',0,'Quarry','b4',{wood:30},'stone',5,7,{node:'stone',job:1})
prod('mine',0,'Iron Mine','b5',{wood:25,stone:15},'ironore',5,8,{node:'ironore',job:1})
prod('farm',0,'Farm','b7',{wood:24,stone:8},'food',6,7,{extra:'grain',desc:'Produces food and 3 grain per harvest. Grain feeds bakeries.'})
prod('herb',0,'Herbalist','m5',{wood:18},'herbs',4,7,{node:'herbs'})
prod('shard',0,'Shard Mine','b6',{wood:20,stone:20},'manashards',4,8,{node:'manashards',job:1})
prod('hunt',0,'Hunting Lodge','m6',{wood:30,stone:12},'food',9,7,{node:'wood',need:'settle'})
prod('orchard',0,'Orchard','e11',{wood:30,herbs:4},'food',12,9,{need:'mining'})
prod('fish',0,'Fishery','m7',{wood:28},'food',8,5,{river:true,need:'mining',desc:'Build beside the river.'})
prod('camp',0,'Field Camp','m6',{wood:45,ironingots:8},'region',2,13,{job:1,need:'wilds',desc:'Extract the native export of this biome from any open tile.'})
add('house',1,'Cottage','b3',{wood:30,stone:8},'Room for six more citizens.',{beds:6})
add('claim',1,'Claim Stone','m0',{wood:12,stone:20},'Extend your border by five tiles. Build inside existing territory.',{claim:5.5,size:1.15})
add('store',1,'Warehouse','b9',{wood:32,stone:20},'Adds 500 capacity per material and two porter crews.',{storage:500,crews:2})
add('academy',1,'Academy','m4',{wood:42,stone:30},'Speeds research by 50%. Employs a scholar.',{power:3,job:3})
add('watch',1,'Watch Tower','b2',{wood:40,stone:24},'Claim six tiles and shoot intruders.',{need:'settle',claim:6,range:5,damage:14,delay:1,hp:550})
add('outpost',1,'Outpost','m1',{wood:50,ironingots:10},'Claim eight tiles, house four and add two porter crews.',{need:'settle',claim:8,beds:4,crews:2,hp:800})
add('citadel',1,'Citadel','b0',{steel:10,enchantedstone:12},'Claim eleven tiles, house twelve and defend the frontier.',{need:'court',claim:11,beds:12,range:7,damage:60,delay:1,hp:1800,size:1.9})
add('wall',2,'Wall','m2',{stone:4},'Stops ground units. Drag to build a line.',{hp:900,size:1,line:true})
add('arrow',2,'Arrow Tower','b2',{wood:30,stone:18},'Fast single-target arrows.',{range:5,damage:22,delay:.85,hp:500,size:1.67})
add('gate',2,'Gate','m1',{wood:12,stone:14},'A fortified choke point. Slows nearby foes.',{need:'war',hp:1350,aura:1.8})
add('mage',2,'Mage Tower','b6',{stone:28,manashards:8},'Strong arcane bolts.',{need:'war',power:4,range:5,damage:52,delay:1.1,size:1.65})
add('cannon',2,'Cannon Tower','m3',{stone:36,ironingots:6},'Explosive area damage.',{need:'war',range:5,damage:62,delay:2.2,blast:1.6})
add('spikes',2,'Spikes','e4',{wood:8},'Pierce ground troops.',{line:true,trap:true,range:.85,damage:28,delay:.8,need:'war',size:.85})
add('spire',2,'Lightning Spire','m9',{ironingots:15,crystaldust:6},'Lightning arcs to four targets.',{power:6,range:5,damage:54,chain:4,delay:1.3,need:'runes'})
add('frost',2,'Frost Obelisk','e0',{stone:40,crystaldust:6},'Slows groups with blasts of ice.',{power:4,range:5,damage:24,blast:2,slow:3,delay:1.5,need:'runes'})
add('fire',2,'Fire Rune','e5',{stone:6,manashards:3},'Burst of searing flames.',{trap:true,range:1.4,damage:54,blast:1.5,delay:2,need:'runes',size:.9})
add('ice',2,'Ice Field','i9',{crystaldust:4},'Freeze passing enemies.',{trap:true,range:1.7,damage:10,slow:4,blast:2,delay:1.4,need:'runes',size:.9})
add('poison',2,'Poison Cloud','e5',{herbs:12,arcaneink:2},'A persistent cloud of venom.',{trap:true,range:2,damage:11,blast:2,delay:.4,need:'runes',hue:98,size:.9})
add('beam',2,'Arcane Beam Tower','e1',{steel:14,spellcomponents:5},'Rapid beams shred single targets.',{power:9,range:6,damage:48,delay:.26,need:'death'})
add('necro',2,'Necromantic Tower','m11',{steel:12,spellcomponents:6},'Drains victims to heal the Nexus.',{power:7,range:6,damage:80,delay:1,need:'death'})
add('gravity',2,'Gravity Well','b10',{runicplates:3},'Pin down groups for three seconds.',{power:3,trap:true,range:2.5,damage:26,blast:3,slow:3,delay:1,need:'death'})
add('void',2,'Void Mine','e5',{voidessence:2,runicplates:1},'Recharges after a massive detonation.',{trap:true,range:1,damage:660,blast:2,delay:9,need:'death',hue:250})
for(const [id,name,art,props] of [
 ['storm','Storm Tower','e3',{chain:9,delay:.8}],
 ['phoenix','Phoenix Beacon','e2',{blast:3}],
 ['sentinel','Celestial Sentinel','e1',{damage:1250,range:11}],
 ['tree','World Tree Guardian','m10',{slow:5,blast:3,aura:4}]
])add(id,2,name,art,{artifactcomponents:2,divinesparks:1},'Legendary guardian. '+({storm:'Arcs to nine enemies.',phoenix:'Rains down explosive flames.',sentinel:'Pierces titan armor at long range.',tree:'Roots foes in a wide area.'})[id],{power:14,hp:1500,range:8,damage:225,delay:1.5,need:'legend',size:2,...props})
add('well',3,'Mana Well','b10',{stone:28,wood:12},'Feeds the mana grid. Surplus recharges spells.',{source:14,link:5})
add('wire',3,'Mana Conduit','m8',{stone:4},'Connect grid components up to five tiles apart.',{link:5,line:true,size:.86})
add('ley',3,'Leyline','b6',{stone:36,manashards:6},'Tap a shard deposit.',{node:'manashards',source:32,link:5,need:'grid'})
add('crystal',3,'Crystal Array','n6',{crystaldust:6},'A compact mana generator.',{source:22,link:4,need:'grid'})
add('battery',3,'Mana Battery','m8',{manabatteries:1},'Stores 120 reserve power to cover local outages.',{reserve:120,link:5,need:'grid',hue:52})
add('transform',3,'Transformer','m9',{ironingots:10,crystaldust:4},'Long range relay. Spans nine tiles.',{link:9,need:'grid'})
add('ritual',3,'Ritual Site','m4',{enchantedstone:6,arcaneink:3},'Channels mana through a mage.',{source:44,link:6,job:5,need:'ritual'})
add('stabilize',3,'Stabilizer','e1',{enchantedstone:6},'Shields its grid from mana storms.',{link:5,need:'ritual'})
add('reactor',3,'Arcane Reactor','e3',{runicplates:6,manabatteries:3},'Massive output for legendary defenses.',{source:110,link:7,need:'rift'})
// Common goods keep a modest buffer. Don't sink rare exports and titan spoils
// into a second World Seed when the first one can already restore the realm.
const batches={cells:4,plate:6,rsteel:4,artifact:2,core:1,seed:1}
function recipe(id,name,art,out,qty,input,need,power=3,job=2,sec=8,cost={wood:30,stone:22}){
 const target=qty*(batches[id]??12)
 prod(id,4,name,art,cost,out,qty,sec,{input,need,power,job,target,desc:'Porters resupply this workshop as stock runs low.'})
}
recipe('smelt','Smelter','b8','ironingots',4,{ironore:4},null,2)
recipe('mill','Lumber Mill','m7','refinedlumber',4,{wood:6},'work')
recipe('press','Ink Press','m5','arcaneink',3,{herbs:3,manashards:1},'work',2,4)
recipe('forge','Forge','b8','steel',3,{ironingots:4,wood:2},'work',4)
recipe('dust','Crystal Mill','m7','crystaldust',4,{manashards:4},'grid')
recipe('bake','Bakery','b3','food',16,{grain:4},'trade',1,0)
recipe('enchant','Enchanter','b6','enchantedstone',4,{stone:5,crystaldust:2},'ritual',4,5)
recipe('potions','Apothecary','m5','alchemicalreagents',3,{herbs:4,crystaldust:1},'ritual',3,4)
recipe('spell','Scribe','m4','spellcomponents',3,{arcaneink:2,alchemicalreagents:1},'ritual',4,3)
recipe('cells','Cell Workshop','m7','manabatteries',2,{steel:2,crystaldust:4},'automation',5)
recipe('plate','Runeforge','b8','runicplates',3,{steel:3,enchantedstone:2},'automation',5)
recipe('rsteel','Rune Crucible','m11','runicsteel',3,{steel:3,runicplates:1,dragonsteel:1},'automation',6)
recipe('artifact','Artifact Foundry','m4','artifactcomponents',2,{runicsteel:2,soulcrystals:2,spellcomponents:2},'flight',7,5,12,{steel:6,stone:45})
recipe('core','Celestial Altar','e1','celestialcore',1,{artifactcomponents:2,voidessence:3,ancientrelics:2,primordialessence:2},'world',12,5,18,{runicplates:4})
recipe('seed','World Garden','m10','worldseed',1,{celestialcore:1,livingwood:6,divinesparks:2},'world',14,5,25,{enchantedstone:10})
add('road',5,'Road','e6',{stone:1},'Porters walk 30% faster on roads. Drag to pave a route.',{road:true,line:true})
add('cart',5,'Cart Depot','u11',{wood:36,ironingots:4},'Outfit ground crews with carts. Double cargo and faster roads.',{need:'work',crews:2})
add('belt',5,'Magical Conveyor','e7',{ironingots:1,manashards:1},'Carries freight 75% faster than a road while powered. Drag to connect.',{line:true,road:true,power:1,need:'automation',size:.87})
add('golem',5,'Golem Works','e8',{steel:6,manabatteries:2},'Add five tireless heavy crews.',{crews:5,power:6,need:'automation'})
add('sky',5,'Skyship Port','e9',{refinedlumber:16,manabatteries:4},'Add three direct aerial haulers, ignoring terrain.',{crews:3,power:8,need:'flight'})
add('portal',5,'Dimensional Gate','e10',{spellcomponents:6,runicplates:3},'Paired with the Nexus. Transports porters through a short dimensional lane.',{power:9,need:'rift'})

export const jobs=['Laborers','Miners','Engineers','Scholars','Alchemists','Mages','Knights']
export const heroes=[
 {name:'Aldren',role:'Mage-Lord',art:'u2',portrait:'i12',cost:{},damage:28,range:4.5,delay:1.15,blast:1},
 {name:'Garrick',role:'Knight',art:'u1',portrait:'i13',cost:{ironingots:12,food:35},damage:65,range:2.5,delay:.92,slow:1.6},
 {name:'Sylva',role:'Ranger',art:'u3',portrait:'i14',cost:{refinedlumber:12,herbs:20},damage:28,range:6,delay:.55,chain:2}
]
export const spells=[
 ['Fireball','i8',30,14,'Blast a radius of three tiles for 160 damage.'],
 ['Frost Nova','i9',24,18,'Freeze enemies within four tiles for 8 seconds.'],
 ['Regrowth','i10',35,22,'Restore 360 health to structures within four tiles.']
]
export const foes=['Corrupted Beast','Corrupted Hunter','Corruption Shaman','Siege Brute','Flyer','Burrower','Titan']

