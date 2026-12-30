import {clamp,hash,index,river} from '../world.js'

const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
const resolution=192
let shade

// A single seamless field of broken sunlight, sampled in world space.
function cloudPattern(c){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=resolution
  const ctx=canvas.getContext('2d'), image=ctx.createImageData(resolution,resolution)
  const data=image.data, field=new Float32Array(resolution*resolution)
  const smooth=t=>t*t*(3-2*t)
  for(const [n,weight] of [[4,1],[9,.55],[19,.29],[43,.14]]){
    const at=(x,y)=>hash(x%n,y%n,n)-.5
    for(let j=0;j<resolution;j++){
      const y=j*n/resolution, b=Math.floor(y), v=smooth(y-b)
      for(let i=0;i<resolution;i++){
        const x=i*n/resolution, a=Math.floor(x), u=smooth(x-a)
        const lo=at(a,b)*(1-u)+at(a+1,b)*u
        const hi=at(a,b+1)*(1-u)+at(a+1,b+1)*u
        field[j*resolution+i]+=(lo*(1-v)+hi*v)*weight
      }
    }
  }
  for(let i=0;i<field.length;i++){
    const f=field[i], dark=f>0
    data[i*4]=dark?17:255
    data[i*4+1]=dark?37:223
    data[i*4+2]=dark?52:149
    data[i*4+3]=smooth(clamp((Math.abs(f)-.08)*1.8,0,1))*(dark?31:10)
  }
  ctx.putImageData(image,0,0)
  return c.createPattern(canvas,'repeat')
}

// Follow the water, banking over the bridge into a long glide across the meadow.
function course(t,seed,offset){
  const bend=Math.log1p(Math.exp(2.8*(t-4.4)))/2.8
  const y=-10+3.35*(t-bend)+.72*Math.sin(1.44*t+offset)+offset*.45
  const x=river(y,seed)+3.45*bend+.37*Math.sin(2.1*t+offset)+offset*.46
  return [x,y]
}

function swallow(c,view,t,offset){
  if(t<=0||t>=10)return
  const seed=view.sim.g.seed, [x,y]=course(t,seed,offset)
  if(!view.sim.seen[index(Math.round(x),Math.round(y))])return
  const h=1.85+.46*Math.cos(t*1.8+offset)
  const [px,py]=view.screen(x,y,h), s=view.size*.18
  if(px< -s||px>view.w+s||py< -s||py>view.h+s)return
  const [nx,ny]=course(t+.04,seed,offset)
  const yaw=Math.atan2((ny-y)*view.pitch,nx-x)
  const beat=Math.sin(t*31+offset)*Math.max(0,Math.sin(t*3.2+offset))
  const bank=.27*Math.sin(2.1*t+offset)-.48*Math.exp(-((t-4.4)**2))
  const fade=clamp(Math.min(t,10-t)*1.7,0,1)
  const [sx,sy]=view.ground(x+h*.67,y-h*.41)
  for(const shadow of [true,false]){
    c.save()
    c.translate(shadow?sx:px,shadow?sy:py)
    c.rotate(yaw)
    c.scale(s,s)
    c.globalAlpha=fade*(shadow?.17:.94)
    c.fillStyle=shadow?'#132129':'#1b2731'
    c.beginPath()
    c.moveTo(.45,0)
    c.quadraticCurveTo(.23,-.19,-.22,-.065)
    c.lineTo(-.71,-.21)
    c.lineTo(-.39,0)
    c.lineTo(-.71,.21)
    c.lineTo(-.22,.065)
    c.quadraticCurveTo(.23,.19,.45,0)
    c.fill()
    for(const side of [-1,1]){
      const span=side*(1-.39*beat*beat+side*bank*(shadow?.15:.54))
      const sweep=-.33+.17*beat
      c.beginPath()
      c.moveTo(.18,0)
      c.bezierCurveTo(.26,span*.44,.21,span*.63,sweep,span)
      c.quadraticCurveTo(-.02,span*.52,-.16,0)
      c.fill()
    }
    c.restore()
  }
}

export function breeze(c,view,time){
  if(reduced?.matches||view.sim.g.weather)return
  shade??=cloudPattern(c)
  const [x,y]=view.screen((time*.32)%27,(time*.13)%27)
  const sx=27*view.size/resolution, sy=27*view.dy/resolution
  c.save()
  c.translate(x,y)
  c.scale(sx,sy)
  c.fillStyle=shade
  c.fillRect(-x/sx,-y/sy,view.w/sx,view.h/sy)
  c.restore()
  if(view.sim.g.active||view.size<32)return
  const cycle=Math.floor(time/37), t=time%37-3
  const drift=hash(cycle,12,view.sim.g.seed)*2-1
  swallow(c,view,t,drift)
  if(cycle%3!==1)swallow(c,view,t-.54,drift+1)
}
