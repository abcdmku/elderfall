import {sculpt} from './sculpt.js'
import {champion, CHAMPION_STRIDE} from './champions.js'
import {townsfolk} from './townsfolk.js'
import {giant, GIANT_STRIDE} from './giants.js'
import {raider, RAIDER_STRIDE} from './raiders.js'
import {fauna, FAUNA_STRIDE} from './fauna.js'

const {sin,cos}=Math, sides=[-1,1]
const boot='#402f2c', leather='#784632', oak='#98552c', end='#dc9b55', steel='#9aabb4'
const blue='#23446c', red='#943835', flax='#e4c68e'
export const WALK_STRIDE=.58
export const stride={u1:CHAMPION_STRIDE,u2:CHAMPION_STRIDE,u3:CHAMPION_STRIDE,
  ...GIANT_STRIDE,...RAIDER_STRIDE,...FAUNA_STRIDE,u11:.94}

function cart({rod,block},t){
  block(boot,0,.355,-.113,.75,.093,1.09)
  for(const side of sides){
    block(oak,side*.355,.498,-.113,.061,.196,1.108)
    block(end,side*.355,.601,-.113,.061,.036,1.108)
    rod(boot,[side*.316,.33,.124],[side*.249,.449,1.064],.05)
    const x=side*.428
    rod(boot,[x-.047,.283,-.099],[x+.047,.283,-.099],.288,.288,10)
    rod(oak,[x,.283,-.099],[x+side*.053,.283,-.099],.242,.242,10)
    for(let i=0;i<3;i++){
      const a=t+i*Math.PI/3
      const point=s=>[x+side*.055,.283+s*.236*cos(a),-.099+s*.236*sin(a)]
      rod(end,point(-1),point(1),.021)
    }
    rod(steel,[x,.283,-.099],[x+side*.099,.283,-.099],.081,.081,6)
  }
  for(let i=-1;i<=1;i++)rod(oak,[i*.21,.544,-.741],[i*.21,.544,.481],.113,.114,6,end)
  for(let side of sides)rod(leather,[side*.113,.703,-.66],[side*.113,.703,.381],.119,.1,6,end)
  return .53
}

function airship({rod,block,shape},t){
  // A suspended freight barge with a gas bag of sewn canvas panels.
  const sections=[[-.811,.058],[-.541,.313],[-.213,.376],[.254,.369],[.57,.301],[.733,.139],[.771,.019]]
  for(let i=1;i<sections.length;i++){
    const [z0,r0]=sections[i-1], [z1,r1]=sections[i]
    rod([blue,red,flax,'#e9d8a8',flax,red,oak][i],[0,.821,z0],[0,.821,z1],r0,r1,10)
  }
  shape(oak,[[0,.097,.199],[.112,.187,.416],[.242,.201,.432]],8)
  shape(boot,[[.186,.204,.433],[.235,.208,.44]],8)
  block(end,0,.285,.02,.222,.131,.469)
  for(let i of [2,3]){
    const [z,r]=sections[i]
    rod(leather,[0,.821,z-.018],[0,.821,z+.018],r+.01,r+.01,10)
    for(const side of sides)
      rod(boot,[side*.161,.217,z],[side*r,.832,z],.014,.014,3)
  }
  block(blue,0,.882,-.705,.034,.393,.231)
  block(blue,0,.768,-.684,.742,.038,.147)
  rod(boot,[0,.142,-.309],[0,.142,-.489],.036)
  rod(oak,[-.173*cos(t),.142-.173*sin(t),-.469],[.173*cos(t),.142+.173*sin(t),-.469],.032)
  return .906
}


export function company(id,phase=0,action='walk') {
  const model=sculpt()
  let scale
  switch(id){
    case 'u1':case 'u2':case 'u3':scale=champion(model,id,phase,action);break
    case 'u4':case 'u8':case 'u9':scale=fauna(model,id,phase,action);break
    case 'u5':case 'u6':scale=raider(model,id,phase,action);break
    case 'u7':case 'u10':case 'golem':scale=giant(model,id,phase,action);break
    case 'u11':scale=cart(model,phase);break
    case 'sky':scale=airship(model,phase);break
    default:scale=townsfolk(model,id,phase)
  }
  return model.finish(id,scale)
}