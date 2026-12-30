import * as T from 'three'
import { river, hash, R, clamp } from '../world.js'

// The crest and plunge pool share their profile with the riverbed.
export function waterLevel(z) {
  const f = clamp((z - 4.95) / .6, 0, 1)
  return -.23 - .95 * f * f * (3 - 2 * f)
}

// One repeating field stores both the caustic edges and the position
// within each lens. Only their texture offsets change between frames.
function lenses() {
  const n = 192, cells = 9, data = new Uint8Array(n * n * 4)
  const sites = Array.from({ length: cells ** 2 }, (_, i) =>
    [.14 + hash(i, 97) * .72, .14 + hash(i, 19) * .72, hash(i, 54)])
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * cells / n, y = j * cells / n, a = Math.floor(x), b = Math.floor(y)
    let near = 2, next = 2, level, high
    for (let v = b - 1; v <= b + 1; v++) for (let u = a - 1; u <= a + 1; u++) {
      const [dx, dy, val] = sites[((v + cells) % cells) * cells + (u + cells) % cells]
      const d = (x - u - dx) ** 2 + (y - v - dy) ** 2
      if (d < near) {
        next = near
        near = d
        level = val
        high = clamp((dx + u - x) * .8 + (dy + v - y) * .6, 0, 1)
      } else if (d < next) next = d
    }
    const k = (j * n + i) * 4
    data[k] = Math.round(255 * (1 - clamp((Math.sqrt(next) - Math.sqrt(near)) * 6.5, 0, 1)))
    data[k + 1] = Math.round(level * 255)
    data[k + 2] = Math.round(high * 255)
    data[k + 3] = 255
  }
  const t = new T.DataTexture(data, n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = t.minFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

const waterPaint = /* glsl */ `
  uniform float flowTime;
  uniform sampler2D lenses;
  varying vec3 stream;
  vec3 paintWater(){
    float t = flowTime;
    float x = stream.x, z = stream.y;
    float edge = abs(x);
    float fall = smoothstep(4.79, 5.03, z) * (1.0 - smoothstep(5.51, 5.73, z));
    float pool = smoothstep(5.27, 5.52, z) * (1.0 - smoothstep(5.53, 6.18, z));
    vec2 channel = vec2(x,z);
    vec2 curl = vec2(sin(z * 4.7 + sin(9.*x) - t*1.7),cos(z*11. + x*5. - t*2.)) * .025;
    vec2 path = channel + curl;
    vec3 a = texture2D(lenses, path * vec2(.29,.35) + vec2(.023*t, -.088*t)).rgb;
    vec3 b = texture2D(lenses, (path + .05 * a.b) * vec2(.42,.51) - vec2(.016*t,.063*t)).rgb;
    // Shadowed stream centre, lighter shallows, broken ribbons of reflected sky.
    float light = smoothstep(.08,.87,edge + .12 * sin(z*3.7) + .19*a.g);
    float shore = smoothstep(.69,1.12,edge + .11*(b.g - .5));
    vec3 base = mix(vec3(.012,.152,.185), vec3(.026,.34,.31),light);
    base *= (.91 + .21 * a.g + .14 * b.b + .085 * sin(z * 5. + x));
    base += vec3(.10,.28,.22) * (a.r*.45 + b.r*.27 + a.r*b.r*.44) * (.25 + light*.8);
    base = mix(base, vec3(.023,.13,.118),shore);
    vec3 glint = texture2D(lenses, vec2(stream.z*.28 + .06*sin(z*4.),path.y*1.9 - t*.24)).rgb;
    float shine = smoothstep(.65,.95,glint.g) * smoothstep(.52,.82,b.g + .19*glint.r)
                 * smoothstep(.31,.70,glint.b + .32*glint.r);
    base += mix(vec3(.72,.89,1.),vec3(1.,.65,.24),a.g) * shine * .81;
    // Foam amongst the shoreline stones, with a broken wet edge.
    float white = smoothstep(.78,.99,edge+.16*a.b) * smoothstep(.64,1.04,b.r+.24*a.g)
      * smoothstep(.10,.8, a.g + glint.b);
    vec3 froth = vec3(.84,.985,.96);
    base = mix(base,froth,white*.54);
    // Long, slightly unequal ribbons accelerate over the lip.
    vec3 falls = texture2D(lenses,vec2((x+curl.x*.23)*1.03, z*.23-t*.34)).rgb;
    vec3 mist = texture2D(lenses,path * vec2(.48,.98) - vec2(.0,t*.43)).rgb;
    vec3 wisps = texture2D(lenses,vec2((x+curl.x*.18)*3.0,z*.40-t*.71)).rgb;
    float veil = clamp(.035 + .64*falls.g + .27*falls.r - .25*falls.b
                       + .29*wisps.g + .26*wisps.r + .12*mist.b,0.,1.);
    vec3 rush = mix(vec3(.07,.45,.54),froth,veil);
    base = mix(base,rush,smoothstep(.0,.97,fall * (.55 + .43*falls.g + .22*mist.g)));
    base = mix(base,froth, smoothstep(.22,.88,pool * (.32+.71*mist.g+.5*b.r+.2*mist.r)));
    return base;
  }
`

function surface(seed, time) {
  const mat = new T.MeshLambertMaterial()
  const field = lenses()
  mat.addEventListener('dispose', () => field.dispose())
  mat.onBeforeCompile = shader => {
    shader.uniforms.flowTime = time
    shader.uniforms.lenses = { value: field }
    shader.vertexShader = 'varying vec3 stream;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nstream = vec3(uv,position.x);')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', waterPaint + '\nvoid main() {')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = paintWater(); totalEmissiveRadiance += diffuseColor.rgb * 0.12;')
  }
  const pos = [], uv = [], ix = [], width = 10
  function row(z) {
    const x = river(z, seed)
    for (let i = 0; i <= width; i++) {
      const d = (i / width - .5) * 2.74
      const y = waterLevel(z + .03 * Math.sin(8 * d) + .014 * Math.sin(21 * d))
      pos.push(x + d, y + .009 * Math.sin(8 * d + 12 * z), z)
      uv.push(d,z)
      const j = pos.length / 3 - 1, k = j - width - 1
      if (i && k > 0) ix.push(k - 1, j - 1, k, k, j - 1, j)
    }
  }
  for (let z = -R; z < R; z += .25) {
    row(z)
    if (z >= 4.5 && z < 6) for (let j = 1; j < 6; j++) row(z + .25*j/6)
  }
  row(R)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ix)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, mat)
  mesh.receiveShadow = true
  return mesh
}

// Unshared faces keep the hue and normal of each stone independent.
function masonry() {
  const pos = [], rgb = []
  function face(color, a, b, c, d) {
    for (const p of d ? [a,b,c,a,c,d] : [a,b,c]) {
      pos.push(...p)
      rgb.push(color.r, color.g, color.b)
    }
  }
  function stone(color, polygon, back, front) {
    const p = polygon.map(([x,y])=>[x,y,front])
    const q = polygon.map(([x,y])=>[x,y,back])
    face(color, ...p)
    face(color, ...q.slice().reverse())
    p.forEach((v,i)=>{
      const j = (i + 1) % p.length
      face(color, v, q[i], q[j], p[j])
    })
  }
  function mesh() {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.computeVertexNormals()
    const m = new T.Mesh(g, new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
    m.castShadow = m.receiveShadow = true
    return m
  }
  return {face,stone,mesh}
}

function rocks(seed) {
  const { face, mesh } = masonry()
  const colors = ['#7d776a','#7d786c','#827b70','#657070','#726e65','#92806c'].map(v=>new T.Color(v))
  let id = 0
  function boulder(x,z,r) {
    const i = id++, y = waterLevel(z) - r*.15
    const base = colors[i%colors.length]
    const ridge = base.clone().multiplyScalar(1.45)
    const shadow = base.clone().multiplyScalar(.72)
    const cap = [x + .27*r,y + r*(.58 + .43*hash(i,12)),z - .19*r]
    const ring = []
    for(let j = 0; j < 5; j++) {
      const a = (j+.3*hash(i,j,seed))*Math.PI*.4 + i
      const h = r*(.19+.33*hash(i,44+j))
      const dx = Math.cos(a)*r, dz = Math.sin(a)*r*.9
      ring.push([[x+dx,y-r*.4,z+dz],[x+dx*.81,y+h,z+dz*.78]])
    }
    ring.forEach(([a,b],j)=>{
      const [c,d] = ring[(j+1)%ring.length]
      face(shadow,a,b,d,c)
      face(b[1] > y + .29*r ? ridge : base,d,b,cap)
    })
  }
  for (let j = 0; j < 172; j++) {
    const z = (j+.85*hash(j,1,seed))*2*R/172 - R
    const side = j%2===0 ? -1 : 1
    const r = .08 + .19*hash(j,44,seed)
    const offset = .84 + .19*hash(j,75,seed)
    boulder(river(z,seed)+side*offset,z,r)
    boulder(river(z,seed)+side*(offset-r*.65),z+r*.68,r*.48)
  }
  for (const side of [-1,1]){
    for (let j = 0; j < 8; j++) {
      const z = 4.74+j*.14
      boulder(river(z,seed)+side*(.87+.10*Math.sin(j)),z,.26+.15*hash(j,12,seed))
    }
  }
  return mesh()
}

// Tiny irregular droplets tracing ballistic arcs in the plunge pool.
function spray(seed, time) {
  const pos = [], phase = []
  for (let j = 0; j < 86; j++) {
    const z = 5.50 + hash(j,98)*.12, x = river(z,seed) + (hash(j,33)-.5)*1.82
    const speed = .67 + .76*hash(j,19), height = .05 + .21*hash(j,22)
    const size = .006+.024*hash(j,44)
    for(let i = 0; i < 3; i++) {
      const a = (i/3+j)*Math.PI*2 + j
      pos.push(x+Math.cos(a)*size, -1.174+Math.sin(a)*size, z)
      phase.push(hash(j,7), speed, height, Math.sin(j*44)*.16)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('phase',new T.Float32BufferAttribute(phase,4))
  const mat = new T.MeshBasicMaterial({color:0xe7fbff, side:T.DoubleSide})
  mat.onBeforeCompile = shader => {
    shader.uniforms.flowTime = time
    shader.vertexShader = 'attribute vec4 phase; uniform float flowTime;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        float p = fract(flowTime * phase.y + phase.x);
        vec3 transformed = position + vec3(phase.w*p,4.*phase.z*p*(1.-p),.37*p);
      `)
  }
  return new T.Mesh(g, mat)
}

export function riverScene(seed) {
  const group = new T.Group(), time = {value:0}
  group.add(surface(seed,time),rocks(seed),spray(seed,time))
  group.userData.update = seconds => {time.value = seconds}
  return group
}

// Deck is at terrain level at either abutment, rising a quarter tile
// in the middle. The radial blocks follow the thrust line of the arch.
export function bridge() {
  const group = new T.Group(), { stone, mesh, face } = masonry()
  const stones = ['#a6937e','#c6b39b','#b7a996','#c5af95','#d2bca1','#beac93'].map(c=>new T.Color(c))
  const mortar = new T.Color('#796859')
  const pale = new T.Color('#e5d1b0')
  const top = x => .27 - .255 * (x/1.45)**2
  let k = 0
  function pick(){return stones[Math.floor(hash(k++,22)*stones.length)]}
  function arch(t,r){return [Math.sin(t)*r,-.51+.643*Math.cos(t)*(r/.96)]}
  function slab(c,x0,x1,y0,y1,z0,z1){
    stone(c,[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],z0,z1)
  }
  function crown(x,x1,y0,y1,z0,z1,c){
    stone(c,[[x,top(x)+y0],[x1,top(x1)+y0],[x1,top(x1)+y1],[x,top(x)+y1]],z0,z1)
  }
  const count = 15
  for (let i = 0; i < count; i++){
    const t = Math.PI*(i/count - .5), t1 = t + Math.PI/count
    const a = arch(t,.96), b = arch(t1,.96)
    stone(mortar,[a,b,[b[0],top(b[0])],[a[0],top(a[0])]],-.405,.405)
    const key = i === (count - 1) / 2, extent = key ? .47 : .447
    stone(key ? pale : pick(),[a,b,arch(t1-.009,1.14),arch(t+.009,1.14)],-extent,extent)
  }
  for (const side of [-1,1]) {
    const x = side*1.20
    slab(mortar,x-.24,x+.24,-.82,.009,-.40,.40)
    slab(stones[0],x-.28,x+.28,-.7,-.19,-.46,.46)
    for (let i = 0; i < 2; i++) {
      const xx = x-.24+i*.24
      crown(xx,xx+.235,-.29,.005,-.431,.431,pick())
    }
  }
  for(let i = 0; i < 15; i++) {
    const x = 2.9*i/15-1.45, xx = x + 2.9/15
    crown(x,xx,-.045,.001,-.42,.42,mortar)
    for(let j = 0; j < 5; j++){
      const z = -.33 + j*.132
      const start = Math.max(-1.45,x-.087*(j%2)), end = i===14?xx:xx-.087*(j%2)
      const paver = pick().clone().multiplyScalar(.89 + .12*hash(i,j))
      crown(start,end-.006,.001,.012,z,z+.128,paver)
      if (j === 0 || j === 4) {
        const at = j === 0 ? z : z+.12
        crown(start,end-.007,.012,.013,at,at+.012,mortar)
      }
    }
    for (const side of [-1,1]){
      const z = side*.39
      crown(x,xx,-.026,.13,z-.055,z+.055,mortar)
      crown(x,xx-.008,-.014,.13,z-.062,z+.062,pick())
      crown(x,xx-.007,.13,.161,z-.071,z+.071,stones[4])
      crown(x+.008,xx-.016,.161,.172,z-.06,z+.06,pale)
      if (i === 1 || i === 13) {
        const mid = (x+xx)*.5, h = top(mid)
        slab(stones[0],mid-.113,mid+.113,h-.39,h-.011,z-.105,z+.105)
        slab(pick(),mid-.096,mid+.096,h-.011,h+.204,z-.092,z+.092)
        slab(mortar,mid-.101,mid+.101,h+.204,h+.219,z-.101,z+.101)
        slab(stones[4],mid-.115,mid+.115,h+.219,h+.254,z-.11,z+.11)
        stone(pale,[[mid-.115,h+.254],[mid+.115,h+.254],[mid+.08,h+.29],[mid-.08,h+.29]],z-.085,z+.085)
      }
    }
  }
  // Patches of ivy pick out the damp corners near the abutments.
  const leaves = ['#506036','#6f7535','#a5a64a','#667636'].map(c=>new T.Color(c))
  for(const s of [1,-1]) for(let j = 0; j < 40; j++){
    const x = s*(1.29-hash(j,66+s)*.34), y = top(x)-.055-.15*hash(j,51+s), z = .496 + j*.0007
    const r = .015+.046*hash(j,81)
    face(leaves[j%4],[x-r,y,z],[x+r*.42,y-r,z+.021],[x+r,y,z],[x-r*.19,y+r*.7,z-.018])
  }
  group.add(mesh())
  return group
}
