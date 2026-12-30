import * as T from 'three'

const up = new T.Vector3(0, 1, 0)
const tau = 2 * Math.PI
const vec = (x, y, z) => new T.Vector3(x, y, z)
const rise = (p, y) => p.clone().addScaledVector(up, y)
const polar = (a, r, y = 0) => vec(r * Math.cos(a), y, r * Math.sin(a))
const offset = (p, a, r, y) => polar(a, r, y).add(p)
const mix = (p, q, t) => p.clone().lerp(q, t)
const tint = (color, gain) => new T.Color(color).multiplyScalar(gain)

// Each asset is one triangle list. Lighting on a facet is flat, but the pigment
// can change along it, for example from cool shade to a sunlit leaf tip.
function sketch(seed, far) {
  let state = (seed + 112391) >>> 0
  function rand(min = 0, max = 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return min + (max - min) * state / 4294967296
  }
  const sample = colors => colors[Math.floor(rand(0, colors.length))]
  const points = [], colors = []
  function put(p, col) {
    points.push(p.x, p.y, p.z)
    const c = col.isColor ? col : new T.Color(col)
    colors.push(c.r, c.g, c.b)
  }
  function tri(a, b, c, normal, ca, cb = ca, cc = ca) {
    const face = new T.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a))
    put(a, ca)
    if (face.dot(normal) > 0) {
      put(b, cb)
      put(c, cc)
    } else {
      put(c, cc)
      put(b, cb)
    }
  }
  function finish(name) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    const group = new T.Group()
    group.name = name
    group.add(new T.Mesh(geometry, new T.MeshLambertMaterial({vertexColors: true, flatShading: true})))
    return group
  }
  return {rand, sample, tri, finish, far}
}

const bark = [0x573b2a, 0x68482f, 0x715134, 0x55382c, 0x48332a]
const dead = [0x453e43, 0x584b45, 0x736056, 0x362c39, 0x55383a]

// A continuous tapered stem with long bark facets across each bend.
function limb({tri, sample, rand, far}, path, sizes, sides, palette = bark) {
  const start = rand(0, tau)
  const bands = Array.from({length: sides}, () => sample(palette))
  // Draw the same random samples at both levels. Changing a distant branch
  // must not move the next limb, or make the canopy jump when zooming.
  if (far) {
    if (sizes[0] < .033 && (palette !== dead || sizes[0] < .016)) return
    sides = sizes[0] > .1 ? 5 : 3
    bands.length = sides
    if (sizes[0] < .1) {
      const bend = Math.floor(path.length / 2)
      path = path.length > 3 ? [path[0], path[bend], path.at(-1)] : [path[0], path.at(-1)]
      sizes = path.length > 2 ? [sizes[0], sizes[bend], 0] : [sizes[0], 0]
    }
  }
  const rings = path.map((p, j) => {
    const tangent = path[Math.min(j + 1, path.length - 1)].clone()
      .sub(path[Math.max(0, j - 1)]).normalize()
    const u = vec(0, 0, 1).cross(tangent).normalize()
    const v = tangent.clone().cross(u)
    return bands.map((_, i) => {
      const a = start + tau * i / sides
      return p.clone().addScaledVector(u, sizes[j] * Math.cos(a)).addScaledVector(v, sizes[j] * Math.sin(a))
    })
  })
  for (let j = 1; j < rings.length; j++) {
    const base = rings[j - 1], top = rings[j]
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides
      const n = base[i].clone().sub(path[j - 1])
      const lo = tint(bands[i], j === 1 ? .7 : .9)
      const hi = tint(bands[i], j === 1 ? 1.15 : 1.04)
      tri(base[i], base[next], top[i], n, lo, lo, hi)
      if (sizes[j] > 0) tri(top[i], base[next], top[next], n, hi, lo, hi)
    }
  }
}

function roots(s, r, palette) {
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6 + s.rand(-.32, .32)
    limb(s, [polar(a, r * .48, r * 1.45), polar(a, r * 1.25, .035), polar(a, r * s.rand(2, 3.2), -.038)],
      [r * .5, r * .36, 0], 4, palette)
  }
}

// Each fir bough has a bent spine carrying a series of folded, overlapping
// sprays. A dark, continuous underside keeps the trunk in deep shade.
function fir(s, variant) {
  const {rand, tri} = s
  const height = [2.27, 2.43, 2.14, 2.26][variant]
  const width = [.52, .45, .58, .51][variant]
  const lean = polar(rand(0, tau), rand(.06, .17))
  const axis = t => lean.clone().multiplyScalar(t * t).addScaledVector(up, height * t)
  limb(s, [rise(axis(0), -.1), axis(.21), axis(.65), axis(.97)], [.12, .074, .038, .018], 6)
  roots(s, .093, bark)
  const base = new T.Color([0x112e30, 0x163434, 0x223e32, 0x193730][variant])
  const sun = new T.Color([0x64804f, 0x59795c, 0x778c46, 0x6e8653][variant])
  const green = t => base.clone().lerp(sun, Math.pow(T.MathUtils.clamp(t, 0, 1), 2.1))
  let rotation = rand(0, tau)
  for (let tier = 0; tier < 8; tier++) {
    const t = tier / 7
    const count = [6, 8, 7, 7, 6, 5, 5, 4][tier]
    const reach = width * (1.03 - .89 * t)
    rotation += rand(.42, 1.21)
    for (let i = 0; i < count; i++) {
      const a = rotation + (i + rand(-.19, .19)) * tau / count
      const root = axis(.355 + .648 * t + rand(-.029, .029))
      const length = reach * rand(.78, 1.2)
      const drop = rand(.305, .415) * (1 - .48 * t)
      const spread = Math.PI * length / count
      const skew = rand(-.48, .48)
      const tipLift = rand(.09, .23) * (1 - t)
      function at(u, v = 0, d = 0) {
        const arc = .63 * u + .52 * u * u - tipLift * Math.pow(u, 5) + d
        const p = offset(root, a, length * u, -drop * arc)
        return offset(p, a + Math.PI / 2, spread * (v + skew * u * u), 0)
      }
      const light = .20 + .36 * t + rand(-.12, .14)
      const dark = green(light * .36)
      const mid = at(.54)
      const end = at(1.01, 0, .01)
      const belly = at(.19, 0, .63)
      for (const sign of [-1, 1]) {
        const shade = green(light + rand(-.1, .1))
        if (s.far) {
          // One folded sweep follows the outermost needles on this side.
          const edge = at(.48, sign * 1.34, .19)
          const tip = at(.91, sign * .93, .17)
          const brush = green(light + .15)
          tri(root, edge, mid, up, dark, brush, shade)
          tri(mid, edge, tip, up, brush, brush, shade)
          tri(mid, tip, end, up, brush, shade, green(light + .36))
          tri(edge, tip, belly, polar(a + sign * 1.13, 1), dark)
          if (tier < 5) tri(mid, tip, at(.71, sign * 1.49, .24), up, brush, green(light + .37), shade)
          // Three omitted sprays, each with an extra split on lower tiers.
          for (let j = 0; j < (tier < 5 ? 18 : 15); j++) rand()
          continue
        }
        const edge = at(.35, sign * .59, .34)
        const shoulder = at(.74, sign * .71, .19)
        tri(root, edge, mid, up, dark, shade, shade)
        tri(edge, mid, shoulder, up, dark, shade, shade)
        tri(mid, shoulder, end, up, shade, shade, green(light + .35))
        const outward = polar(a + sign * 1.13, 1, -.4)
        tri(edge, shoulder, belly, outward, dark)
        tri(shoulder, end, belly, outward, shade, shade, dark)
        // Adjacent branchlets share a stem and are wider at mid-span.
        // Their open, bent ends make gaps of sky along a tree silhouette.
        for (let j = 0; j < 3; j++) {
          const u = .05 + j * .245 + rand(-.045, .05)
          const e = u + rand(.33, .485)
          const side = sign * rand(.84, 1.28) * (1.23 - j * .27)
          const start = at(u, 0, -.005)
          const spine = at(u * .5 + e * .5, side * .6, .035)
          const front = at(e + .1, side * .68, .015)
          const back = at(e - .12, side * 1.09, .32)
          const tip = at(e + .05, side * 1.1, rand(.19, .33))
          const hue = light + rand(.067, .3)
          const color = green(hue), highlight = green(hue + .12)
          tri(start, back, spine, up, dark, shade, color)
          tri(start, spine, front, up, shade, color, highlight)
          tri(spine, back, tip, up, color, shade, color)
          tri(spine, front, tip, up, color, highlight, color)
          if (tier < 5) {
            const split = at(e - .041, side * 1.32, rand(.23, .48))
            tri(spine, split, back, up, color, shade, dark)
            tri(spine, split, tip, up, color, shade, highlight)
          }
        }
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    const a = i * tau / 7
    tri(axis(1.03), offset(axis(.905), a, .05, 0), offset(axis(.905), a + tau / 7, .05, 0),
      polar(a, 1), green(1), green(.42), green(.41))
  }
}

const autumn = [
  [0x642f24, 0x8d4824, 0xb66119, 0xd58a21, 0xefa730, 0xffc555, 0xffdd87],
  [0x753822, 0x965324, 0xb67120, 0xd69325, 0xe5b33a, 0xffcf65, 0xffe298],
  [0x6f3224, 0x8a4022, 0xb36329, 0xd07922, 0xe3922c, 0xfeba4d, 0xffd978],
  [0x623822, 0x8b4f22, 0xae641e, 0xce8426, 0xe5a235, 0xf4bc4e, 0xffda7b],
]
const summer = [
  [0x172d27, 0x294636, 0x415637, 0x58733d, 0x6a8345, 0x8c9f50, 0xa8b864],
  [0x162f2b, 0x244232, 0x344d35, 0x465e36, 0x5e793d, 0x81974c, 0x9faf61],
  [0x172b27, 0x263d31, 0x345334, 0x526837, 0x738544, 0x8e9950, 0xabb468],
  [0x15312a, 0x1f4130, 0x30573b, 0x456c45, 0x64834b, 0x8b9f56, 0xb0b56b],
]
const scrub = [0x1d372e, 0x30472b, 0x45652f, 0x5c8035, 0x799240, 0x9ba94b, 0xb7c369]

// A short, broad, folded fan of leaves. The two clipped outer edges and
// curved stem are visible even at a distance, like strokes of a flat brush.
function fan({tri, far}, base, a, length, width, lift, bend, dark, paint, light) {
  if (far) return
  const bendAt = t => offset(base, a, length * t, lift * t + bend * Math.sin(Math.PI * t))
  const across = (p, k) => offset(p, a + Math.PI / 2, width * k, -width * Math.abs(k) * .26)
  const spine = bendAt(.47)
  const left = across(spine, -.93), right = across(spine, 1.14)
  const tip = bendAt(1)
  const l = across(tip, -.62), r = across(tip, .41)
  const normal = polar(a, -lift, length)
  tri(base, spine, left, normal, dark, paint, paint)
  tri(base, spine, right, normal, dark, paint, paint)
  tri(left, spine, l, normal, paint, paint, light)
  tri(l, spine, r, normal, light, paint, light)
  tri(r, spine, right, normal, light, paint, paint)
}

// A crown is an irregular collection of leaf pads. Each pad has a shaded
// interior, hanging foliage around the rim and short strokes on top.
function cluster(s, center, radius, hue, exposure, leafCount, n = 7) {
  const {rand, tri} = s
  if (s.far) {
    // Expand the leaf pads to the volume formerly occupied by their sprays.
    // Average sunlit tips into the upper shoulder, leaving the base in shade.
    radius *= 1.16
    center = rise(center, -radius * .046)
  }
  const start = rand(0, tau)
  const bottom = rise(center, -radius * .45)
  const top = offset(center, start, .13 * radius, radius * .62)
  const shoulder = [], edge = []
  const swatch = l => hue[T.MathUtils.clamp(l + exposure, 0, 6)]
  for (let i = 0; i < n; i++) {
    const a = start + i * tau / n
    shoulder.push(offset(center, a, rand(.45, .67) * radius, rand(.28, .49) * radius))
    edge.push(offset(center, a + .15, rand(.68, .9) * radius, -rand(.02, .26) * radius))
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const normal = polar(start + i * tau / n, 1)
    const crown = swatch(s.far ? 5 : 4), rim = swatch(s.far ? 4 : 3)
    tri(top, shoulder[i], shoulder[j], up, crown, rim, rim)
    tri(shoulder[i], shoulder[j], edge[i], normal, rim, rim, swatch(1))
    tri(shoulder[j], edge[i], edge[j], normal, rim, swatch(1), swatch(1))
    tri(edge[i], edge[j], bottom, up.clone().negate(), swatch(1), swatch(1), swatch(0))
    if (s.far) {
      const a = start + i * tau / n
      const b = mix(top, shoulder[i], .72)
      const tip = offset(b, a - .21, radius * .57, radius * -.24)
      const side = offset(b, a + 1.04, radius * .39, 0)
      tri(b, tip, side, up, swatch(5), rim, swatch(i % 2 ? 6 : 4))
      if (i % 2) tri(shoulder[i], edge[i], offset(edge[i], a + .67, radius * .32, 0),
        normal, swatch(3), swatch(2), swatch(3))
    }
  }
  for (let i = 0; i < leafCount; i++) {
    const j = i % n, k = (j + 1) % n
    const a = start + (j + rand(-.21, .21)) * tau / n
    const inner = i >= n * 2
    const outer = i < n
    const stem = outer ? mix(shoulder[j], edge[j], .46)
      : inner ? top : mix(shoulder[j], shoulder[k], .26)
    const len = radius * rand(.36, .56)
    const fall = outer ? rand(-.47, -.17) : inner ? rand(-.18, -.07) : rand(-.35, -.18)
    const main = (outer ? 2 : inner ? 5 : 4) + (rand() < .34 ? -1 : 0)
    fan(s, stem, a + (outer ? -.22 : .26), len, len * rand(.35, .63), fall * radius, radius * rand(.06, .16),
      swatch(main - 1), swatch(main), swatch(main + (rand() < .67 ? 1 : 0)))
  }
}

function oak(s, gold, variant) {
  const {rand} = s
  const hue = gold ? autumn[variant] : summer[variant]
  const height = (gold ? 2.13 : 1.92) * [1, 1.08, .94, 1.02][variant]
  const lean = rand(0, tau)
  const knee = polar(lean, .126, height * .245)
  const fork = polar(lean + 2.38, .081, height * .473)
  const crown = polar(lean + .7, .107, height * .81)
  limb(s, [vec(0, -.06, 0), polar(lean, .036, .19), knee, fork, crown], [.183, .139, .112, .092, .049], 9)
  roots(s, .155, bark)
  for (let i = 0; i < 6; i++) {
    const angle = lean + i * 2.4 + rand(-.23, .23)
    const base = i < 3 ? knee : fork
    const bend = offset(base, angle, rand(.255, .365), rand(.13, .28))
    const tip = polar(angle + rand(-.31, .31), rand(.42, .59), height * (.542 + i * .04 + rand(-.052, .048)))
    const twig = offset(tip, angle - 1, .15, .134)
    limb(s, [base, mix(base, bend, .46).addScaledVector(up, -.04), bend, tip, twig],
      [.085 - i * .007, .075 - i * .006, .057, .036, 0], 5)
    const second = offset(bend, angle + .84, .264, .19)
    if (i < 3) limb(s, [bend, second, rise(second, .15)], [.045, .031, 0], 4)
    cluster(s, rise(tip, .121), rand(.33, .436), hue, i < 3 ? -1 : 0, 21, 7)
    if (i < 3) cluster(s, rise(second, .16), rand(.24, .31), hue, -1, 14, 5)
  }
  for (let i = 0; i < 4; i++) {
    const p = offset(crown, lean + 1.59 * i, .34, rand(-.103, .043))
    cluster(s, p, rand(.355, .47), hue, 0, 22, 8)
  }
  cluster(s, rise(crown, .137), .381, hue, 1, 23, 8)
}

function snag(s) {
  const {rand} = s
  const lean = rand(0, tau)
  const knot = polar(lean - 1, rand(.06, .154), .54)
  const fork = polar(lean, rand(.18, .31), rand(.72, 1.06))
  const tip = offset(fork, lean + 2.6, .22, .32)
  roots(s, .144, dead)
  limb(s, [vec(0, -.046, 0), polar(lean, .04, .21), knot, fork, tip, rise(tip, .3)],
    [.178, .121, .095, .073, .035, 0], 8, dead)
  for (let i = 0; i < 6; i++) {
    const a = i * 2.38 + lean + rand(-.5, .5)
    const base = i < 3 ? knot : fork
    const p = offset(base, a, rand(.21, .49), rand(.11, .29))
    const q = offset(p, a - 1.3, rand(.07, .19), rand(.08, .32))
    const end = offset(q, a + .66, rand(.12, .26), rand(.06, .2))
    limb(s, [base, rise(mix(base, p, .47), -.055), p, offset(mix(p, q, .46), a, .034, .016), q, end],
      [.074 - i * .005, .055, .036, .028, .017, 0], 6, dead)
    const twig = offset(p, a, .17, -.065)
    limb(s, [p, twig, offset(twig, a - .76, .08, .16)], [.023, .014, 0], 4, dead)
    limb(s, [q, offset(q, a - 2, .089, .1), offset(q, a - 2.36, .113, .21)], [.013, .009, 0], 3, dead)
    limb(s, [mix(q, end, .53), offset(end, a + 1.9, .071, .02), offset(end, a + 2.3, .08, .121)], [.011, .007, 0], 3, dead)
    if (i % 2) {
      const tip = offset(twig, a, .095, -.067)
      limb(s, [twig, tip, offset(tip, a + 1.2, .12, .098)], [.018, .011, 0], 3, dead)
      for (let k = 0; k < 5; k++) fan(s, tip, a + rand(-.8, .8), rand(.066, .14), .035,
        rand(-.115, .08), .045, dead[1], 0x603c32, 0x8f5737)
    }
  }
}

function bush(s, fruits, variant) {
  const {rand, tri} = s
  const height = fruits ? .51 : .29
  const angle = rand(0, tau)
  const flowers = fruits ? [0xc23e29, 0xd74627, 0xe74d35] :
    [[0xffeda9, 0xfff5d9], [0xc79ad8, 0xc2a0eb], [0xffcd60, 0xfff2cf], [0xff9881, 0xf69664]][variant]
  for (let i = 0; i < 3; i++) {
    const a = angle + i * 2.2
    const ctr = polar(a, height * .33, height * rand(.22, .33))
    limb(s, [rise(ctr, -height * .4), ctr], [.025, .021], 4)
    cluster(s, ctr, height * .62, scrub, 0, fruits ? 17 : 12, 5)
    for (let j = 0; j < 4; j++) {
      const turn = a + rand(-1.86, 1.86)
      const pos = offset(ctr, turn, height * rand(.21, .39), height * rand(.25, .38))
      limb(s, [ctr, pos], [height * .024, height * .013], 3, scrub.slice(1, 3))
      const tip = rise(pos, height * .07)
      const col = s.sample(flowers)
      if (s.far) {
        const r = height * .113
        tri(offset(tip, turn, r, 0), offset(tip, turn + tau / 3, r, -.4 * r),
          offset(tip, turn - tau / 3, r, 0), up, col)
        continue
      }
      for (let k = 0; k < 5; k++) {
        const dir = turn + k * tau / 5
        const left = offset(pos, dir, height * .077, 0)
        const right = offset(pos, dir + tau / 5, height * .077, 0)
        if (fruits) {
          tri(left, right, tip, up, col, col, 0xff9671)
          tri(left, right, rise(pos, -height * .085), polar(dir, .5, -1), 0x8b2930)
        } else {
          const p = offset(pos, dir + Math.PI / 5, height * .128, height * .058)
          tri(left, right, p, up, col)
          tri(left, right, rise(pos, -height * .026), up, col, col, 0xe1a542)
        }
      }
    }
  }
}

const stone = [0x565457, 0x716e6a, 0x94918a, 0xb6aca0, 0xcbc0ab]
const iron = [0x433a3d, 0x594d4d, 0x755a50, 0x91685a, 0xaa8a70]
const slate = [0x2d393d, 0x3c4c4f, 0x4b6366, 0x617c80, 0x869a9a]
const copper = [0x743629, 0xbe5f32, 0xea9554, 0xffbc73]
const turquoise = [0x1f656d, 0x29989e, 0x4fc9c5, 0x8fe9da]

// Broken moss shelves run along the damp edge, wrapping around corners
// and hanging a little over the vertical face of the rock.
function weather({rand, tri, far}, ledge, cap, sides) {
  const start = Math.floor(rand(0, sides))
  const span = Math.ceil(sides * rand(.22, .53))
  const pale = 0xa8ab62, moss = 0x858842, dark = 0x666d37
  let edge = rise(ledge[start], .003), inner = mix(edge, cap, .083)
  for (let i = 0; i < span; i++) {
    const next = rise(ledge[(start + i + 1) % sides], .004)
    const patch = mix(edge, next, rand(.28, .71))
    const point = rise(mix(patch, cap, rand(.23, .58)), .003)
    const end = mix(next, rise(cap, .004), i === span - 1 ? .008 : rand(.14, .53))
    if (far) continue
    const fold = rise(mix(cap, patch, 1.095), -.037)
    const normal = patch.clone().sub(cap)
    tri(edge, inner, point, up, moss, pale, moss)
    tri(edge, point, next, up, moss, moss, dark)
    tri(next, point, end, up, dark, moss, pale)
    tri(edge, next, fold, normal, moss, dark, dark)
    edge = next
    inner = end
  }
}

// The coloured seam splits the stone into two materials along its grain.
// Both ends taper under the bevel, with a shorter vein branching off.
function boulder(s, center, a, r, height, palette, ore, sides = 6) {
  const {rand, tri} = s
  const tilt = rand(-.44, .48)
  const cap = offset(center, a - Math.PI / 2, r * tilt, height)
  const base = [], bevel = [], ledge = []
  const slope = polar(a + 1.4, rand(.03, .16))
  for (let i = 0; i < sides; i++) {
    const angle = a + (i + rand(-.22, .22)) * tau / sides
    const w = rand(.83, 1.11) * r
    const grade = slope.dot(polar(angle, 1))
    base.push(offset(center, angle, w, -.074))
    bevel.push(offset(center, angle, w * rand(.76, 1.08), (rand(.27, .62) + grade) * height))
    ledge.push(offset(cap, angle + .138, rand(.44, .78) * w, (grade - rand(.07, .22)) * height))
  }
  function slab(bot, top, j, outer, color, seam, low) {
    const k = (j + 1) % sides
    const topLeft = top[j], topRight = top[k]
    const left = bot[j], right = bot[k]
    const shade = low ? tint(color, .46).lerp(new T.Color(0x53603c), .38) : tint(color, .86)
    if (s.far && seam) {
      // Keep a readable stripe in the upper face without its narrow forks.
      tri(left, right, topRight, outer, shade, shade, color)
      if (low) tri(left, topLeft, topRight, outer, shade, color, color)
      else {
        const v = mix(topLeft, topRight, .3), u = mix(topLeft, topRight, .66)
        tri(left, topLeft, v, outer, shade, color, color)
        tri(left, v, u, outer, ore[1], ore[3], ore[2])
        tri(left, u, topRight, outer, shade, color, color)
      }
      return
    }
    if (!seam) {
      tri(left, right, topRight, outer, shade, shade, color)
      tri(left, topLeft, topRight, outer, shade, tint(color, rand(.84, 1.1)), color)
      return
    }
    const [lo, hi, foot, rim] = seam
    const lower = mix(left, right, lo), upper = mix(topLeft, topRight, hi)
    const lowerEdge = mix(left, right, lo + foot), upperEdge = mix(topLeft, topRight, hi + rim)
    tri(left, topLeft, lower, outer, shade, color, shade)
    tri(lower, upper, topLeft, outer, shade, color, color)
    tri(lower, lowerEdge, upperEdge, outer, low ? ore[0] : ore[2], ore[0], ore[1])
    tri(upper, lower, upperEdge, outer, low ? ore[3] : ore[2], ore[1], ore[2])
    tri(lowerEdge, upperEdge, right, outer, shade, color, shade)
    tri(upperEdge, right, topRight, outer, color, shade, color)
    if (!low) {
      const v = outer.clone().multiplyScalar(.002)
      tri(mix(lowerEdge, upperEdge, .53).add(v), mix(lowerEdge, upperEdge, .74).add(v),
        mix(right, upperEdge, .14).add(v), outer, ore[1], ore[2], ore[0])
    }
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides
    const normal = polar(a + (i + .5) * tau / sides, 1)
    const vein = ore && i % 2 === 0
    const mid = rand(.085, .61), rim = mid > .34 ? rand(.09, .37) : rand(.39, .81)
    const width = rand(.11, .255)
    slab(base, bevel, i, normal, palette[rand() < .55 ? 1 : 2], vein && [rand(.2, .89), mid, .055, width], true)
    slab(bevel, ledge, i, normal, palette[rand() < .5 ? 2 : 3], vein && [mid, rim, width, .063], false)
    const topColor = palette[rand() < .6 ? 3 : 4]
    if (vein && !s.far) {
      const left = mix(ledge[i], ledge[j], rim)
      const right = mix(ledge[i], ledge[j], rim + .063)
      tri(ledge[i], left, cap, up, topColor)
      tri(left, right, cap, up, ore[2], ore[3], topColor)
      tri(right, ledge[j], cap, up, topColor)
    } else {
      tri(ledge[i], ledge[j], cap, up, topColor)
    }
  }
  if (r > .2 && rand() < (ore ? .36 : .89)) weather(s, ledge, cap, sides)
}

// Stray grass tufts and broad sorrel leaves tether the outcrop to the meadow.
function fringe(s, center, scale) {
  const {rand, tri} = s
  for (let i = 0; i < 6; i++) {
    const angle = i * 2.4
    const p = offset(center, angle, scale * rand(.08, .22), -.03)
    const width = scale * rand(.05, .125)
    const q = offset(p, angle, scale * rand(.19, .4), scale * rand(.22, .51))
    const end = offset(q, angle, scale * .3, scale * rand(.02, .2))
    const left = offset(q, angle - 1.5, width, 0)
    const right = offset(q, angle + 1.5, width, 0)
    tri(left, right, p, up, scrub[2], scrub[4], scrub[0])
    tri(left, right, end, up, scrub[2], scrub[4], scrub[5])
  }
  for (let j = 0; j < 5; j++) {
    const angle = rand(0, tau)
    const p = offset(center, angle, scale * .04, .013)
    fan(s, p, angle, scale * rand(.25, .53), scale * rand(.11, .19),
      scale * rand(.21, .44), scale * .07, scrub[0], scrub[2], scrub[3 + j % 3])
  }
}

function outcrop(s, kind, variant) {
  const {rand} = s
  const palette = kind === 'iron' ? iron : kind === 'shard' ? slate : stone
  const ore = kind === 'iron' ? copper : kind === 'shard' ? turquoise : null
  const a = rand(0, tau)
  if (kind === 'rock') {
    boulder(s, vec(0, 0, 0), a, .43, rand(.21, .48), stone, null, s.far ? 5 : 8)
    if (!s.far && variant % 2 === 0) fringe(s, polar(a, .37), .32)
    return
  }
  const h = rand(.57, .8)
  boulder(s, polar(a, .136), a, .36, h, palette, ore, 8)
  for (let i = 0; i < 4; i++) {
    const p = polar(a + .66 + i * tau / 4, rand(.28, .405))
    boulder(s, p, a - i, rand(.218, .316), h * rand(.33, .79), palette, ore, 6)
  }
  if (s.far) return
  for (let i = 0; i < 5; i++) {
    const theta = a + (i + .5) * tau / 5
    const p = polar(theta, rand(.436, .59))
    boulder(s, p, a + i, rand(.087, .168), rand(.076, .21), palette, null, 5)
    boulder(s, offset(p, theta + 1.47, .16, 0), i, .068, .052, stone, null, 4)
    fringe(s, polar(theta - .23, rand(.47, .63)), rand(.18, .39))
  }
  for (let i = 0; i < 3; i++) {
    cluster(s, polar(a + i * 2.42, .46, .067), rand(.138, .191), scrub, -1, 9, 5)
  }
}

function ruins(s) {
  const {rand, tri} = s
  const a = rand(-.48, .48)
  const wall = (x, y, z) => offset(polar(a, x, y), a + Math.PI / 2, z, 0)
  const stoneBlock = (x, y, z, w, h, d, tilt) => {
    const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
    const low = corners.map(([u, v]) => wall(x + u * w / 2, y, z + v * d / 2))
    const high = corners.map(([u, v]) => wall(x + u * w * .47, y + h + u * tilt, z + v * d * .47))
    const col = s.sample([0xa79a80, 0xb1a08b, 0x918778, 0xbca88a])
    for (let j = 0; j < 4; j++) {
      const n = (j + 1) % 4
      const normal = polar(a + (j + 1) * Math.PI / 2, 1)
      tri(low[j], high[j], low[n], normal, tint(col, .58), col, tint(col, .58))
      tri(low[n], high[n], high[j], normal, tint(col, .58), col, col)
    }
    tri(high[0], high[1], high[2], up, col)
    tri(high[2], high[3], high[0], up, col)
  }
  stoneBlock(0, -.05, 0, 1.05, .19, .63, 0)
  stoneBlock(-.21, .14, -.05, .41, .15, .45, 0)
  stoneBlock(-.21, .29, -.05, .32, .31, .34, 0)
  stoneBlock(-.21, .60, -.05, .32, .17, .34, .11)
  stoneBlock(.26, .14, -.06, .29, .23, .31, -.05)
  stoneBlock(.42, -.08, .29, .46, .24, .25, -.06)
  for (let i = 0; i < (s.far ? 3 : 6); i++) boulder(s, polar(i + a, .51), i, .155, rand(.087, .21), stone, null, 5)
  for (let i = 0; i < 4; i++) cluster(s, wall(rand(-.48, .38), .17, .24), .18, scrub, -1, 5, 5)
}

/** One origin-anchored, reproducible model for an instanced woodland tile. */
export function woodland(kind, variant = 0, far = false) {
  variant &= 3
  const s = sketch(variant * 22597 + kind.length * 127, far)
  switch (kind) {
    case 'fir': fir(s, variant); break
    case 'oak': case 'gold': oak(s, kind === 'gold', variant); break
    case 'snag': snag(s); break
    case 'brush': case 'berries': bush(s, kind === 'berries', variant); break
    case 'relic': ruins(s); break
    case 'rock': case 'iron': case 'stone': case 'shard': outcrop(s, kind, variant); break
    default: throw new Error('Unknown woodland model: ' + kind)
  }
  return s.finish(kind + '-' + variant + (far ? '-far' : ''))
}
