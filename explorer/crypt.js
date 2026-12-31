// The player's view: a hall with a door for every operation, drawn pixel by pixel as games did in 1997.
// It knows nothing of the API. page.js says which doors there are, which guns are up and what came of a call.
const crypt = (() => {

const still = matchMedia("(prefers-reduced-motion: reduce)")
/** Always the same for the same number, so a brick stays the brick it was. */
const chance = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }
const near = (from, to, part) => Math.abs(to - from) < .002 ? to : from + (to - from) * part

// Pictures, as plain lists of pixels. Nothing is read back from a canvas, because some browsers refuse that.

const rgb = (r, g, b) => (255 << 24 | Math.min(255, b) << 16 | Math.min(255, g) << 8 | Math.min(255, r)) >>> 0
const picture = (wide, tall) => ({ wide, tall, px: new Uint32Array(wide * tall) })
const copyOf = ({ wide, tall, px }) => ({ wide, tall, px: px.slice() })
const times = (color, by) => color.map((each) => each * by)
const dab = (to, color, x, y, wide = 1, tall = 1) => {
  const ink = rgb(...color)
  for (let j = Math.max(0, y | 0); j < Math.min(to.tall, (y | 0) + tall); j++) for (let i = Math.max(0, x | 0); i < Math.min(to.wide, (x | 0) + wide); i++) to.px[j * to.wide + i] = ink
}
// Capitals and digits, three pixels by five, each row three bits.
const LETTERS = Object.fromEntries("A25755 B65656 C34443 D65556 E74647 F74644 G34553 H55755 I72227 J11152 K55655 L44447 M57755 N65555 O25552 P65644 Q25563 R65655 S34216 T72222 U55557 V55552 W55775 X55255 Y55222 Z71247 075557 126227 261247 361216 455711 574616 634752 771122 875757 975716".split(" ").map((each) => [each[0], each.slice(1)]))
const write = (to, color, text, x, y, size) => {
  for (const letter of text) {
    [...LETTERS[letter] ?? ""].forEach((row, j) => { for (let i = 0; i < 3; i++) if (row >> (2 - i) & 1) dab(to, color, x + i * size, y + j * size, size, size) })
    x += 3 * size + 1
  }
}
const wideAs = (text, size) => text.length * (3 * size + 1) - 1

const bricks = (color, { wide = 120, tall = 80, long = 20, high = 8, seed = 1, joint = .28 } = {}) => {
  const it = picture(wide, tall)
  dab(it, times(color, joint), 0, 0, wide, tall)
  for (let row = 0; row < tall / high; row++) for (let i = -1; i < wide / long; i++) {
    const x = i * long + (row % 2) * long / 2, one = ((i + wide / long) % (wide / long)) + row * 31 + seed * 7, by = .72 + chance(one) * .42
    for (let b = 0; b < high - 1; b++) for (let a = 0; a < long - 1; a++) dab(it, times(color, by * (b === 0 ? 1.22 : b === high - 2 ? .74 : 1) * (.9 + chance(one * 53 + a * 7 + b * 131) * .2)), x + a, row * high + b)
    if (chance(one + 400) > .86) for (let a = 0; a < 6; a++) dab(it, times(color, .34), x + 5 + a, row * high + 1 + (a + chance(one + a) * 2 | 0) % (high - 2))
  }
  return it
}
const flags = () => {
  const it = picture(80, 80)
  for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) {
    const row = y / 20 | 0, a = (x + (row % 2) * 20) % 80, one = (a / 40 | 0) + row * 5
    dab(it, times([92, 74, 62], a % 40 === 0 || y % 20 === 0 ? .3 : (.62 + chance(one) * .3) * (.86 + chance(x * 31 + y * 77) * .24)), x, y)
  }
  return it
}
const beams = () => {
  const it = picture(80, 80)
  for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) dab(it, times([74, 48, 30], (y % 40 < 9 ? 1 : .34) * (.8 + chance((x / 9 | 0) * 3 + y * 17) * .3)), x, y)
  return it
}

// Three kinds of door, so you see what one does before you try it

const DOOR = [54, 58], WOOD = [140, 84, 42], STEEL = [136, 140, 156]
const rivet = (to, x, y) => { dab(to, [168, 160, 150], x, y, 2, 2); dab(to, [70, 66, 66], x + 1, y + 1) }
const band = (to, y, color = [66, 62, 64]) => { dab(to, color, 0, y, DOOR[0], 6); dab(to, times(color, 1.5), 0, y, DOOR[0]); dab(to, times(color, .5), 0, y + 5, DOOR[0]); for (const x of [3, 26, 49]) rivet(to, x, y + 2) }
const doors = {
  // Wood, with a grating to look through: a query only looks.
  query: () => {
    const it = picture(...DOOR)
    for (let y = 0; y < DOOR[1]; y++) for (let x = 0; x < DOOR[0]; x++) { const plank = x / 9 | 0; dab(it, times(WOOD, x % 9 === 8 ? .3 : (.74 + chance(plank + 3) * .36) * (.84 + chance(plank * 97 + (x % 9) * 13 + (y / 9 | 0) * 3) * .26)), x, y) }
    band(it, 5); band(it, 46)
    dab(it, [30, 20, 14], 17, 14, 20, 13); dab(it, [112, 104, 100], 17, 14, 20); dab(it, [255, 176, 84], 19, 16, 16, 9); for (let i = 0; i < 4; i++) dab(it, [48, 44, 46], 21 + i * 4, 15, 2, 11)
    dab(it, [150, 142, 134], 45, 32, 4); dab(it, [150, 142, 134], 44, 33, 1, 5); dab(it, [150, 142, 134], 49, 33, 1, 5); dab(it, [110, 102, 98], 45, 38, 4)
    return it
  },
  // Iron, with a red bar across: a command changes something.
  command: () => {
    const it = picture(...DOOR)
    for (let y = 0; y < DOOR[1]; y++) for (let x = 0; x < DOOR[0]; x++) dab(it, times(STEEL, (y % 29 === 0 ? 1.3 : y % 29 === 28 ? .45 : .62 + chance((x / 6 | 0) + (y / 5 | 0) * 9) * .16) * (.9 + chance(x * 13 + y * 7) * .16)), x, y)
    for (let i = 0; i < 25; i++) for (const x of [i + 1, DOOR[0] - 4 - i]) { dab(it, times(STEEL, .95), x, 2 + i, 3); dab(it, times(STEEL, .95), x, 31 + i, 3) }
    for (let y = 3; y < DOOR[1]; y += 10) { rivet(it, 1, y); rivet(it, DOOR[0] - 3, y) }
    dab(it, [190, 32, 28], 0, 25, DOOR[0], 7); dab(it, [246, 92, 70], 0, 25, DOOR[0]); dab(it, [92, 12, 14], 0, 31, DOOR[0]); for (const x of [4, 48]) rivet(it, x, 27)
    return it
  },
  // A hatch with a lit glass: only agents come through here.
  agent: () => {
    const it = picture(...DOOR), glass = [120, 214, 160]
    for (let y = 0; y < DOOR[1]; y++) for (let x = 0; x < DOOR[0]; x++) {
      const far = Math.hypot(x - 26.5, y - 22), lit = far < 11 ? (y % 3 ? .8 : .45) * (1 - far / 26) : 0
      dab(it, lit ? times(glass, lit) : far < 14 ? times(STEEL, y < 22 ? 1.2 : .6) : times([104, 122, 112], (x % 27 === 0 || y % 29 === 0 ? .4 : .74) * (.88 + chance(x * 5 + y * 71) * .2)), x, y)
    }
    dab(it, [216, 255, 226], 21, 16, 4, 2); for (const [x, y] of [[2, 2], [50, 2], [2, 54], [50, 54], [11, 43], [41, 43]]) rivet(it, x, y)
    for (const x of [15, 24, 33]) dab(it, [28, 34, 30], x, 46, 6, 2)
    return it
  }
}
const padlock = (to, x, y) => {
  for (let i = 0; i < to.wide / 6; i++) for (const [at, up] of [[i * 6, 0], [i * 6 + 3, 1]]) { dab(to, up ? [96, 90, 88] : [142, 134, 128], at, y + 4 + up, 4, up ? 1 : 3); if (!up) dab(to, [30, 26, 26], at + 1, y + 5, 2) }
  dab(to, [40, 22, 10], x - 1, y - 1, 16, 19); dab(to, [212, 206, 196], x + 2, y, 10, 2); dab(to, [212, 206, 196], x + 2, y, 2, 7); dab(to, [150, 144, 136], x + 10, y, 2, 7)
  dab(to, [226, 170, 62], x, y + 6, 14, 11); dab(to, [255, 220, 130], x, y + 6, 14); dab(to, [150, 100, 26], x, y + 16, 14); dab(to, [48, 26, 8], x + 6, y + 9, 2, 5); dab(to, [48, 26, 8], x + 5, y + 9, 4, 2)
}
const plate = (to, text) => {
  const long = wideAs(text, 1), x = 27 - (long >> 1)
  dab(to, [70, 44, 14], x - 4, 1, long + 8, 10); dab(to, [214, 166, 78], x - 3, 2, long + 6, 8); dab(to, [255, 222, 146], x - 3, 2, long + 6); write(to, [46, 26, 8], text, x, 4, 1)
}
/** The wall with a doorway in it, framed in dressed stone. The sign lights up once the door has opened, or when you point at it. */
const framed = (wall, name, lit) => {
  const to = copyOf(wall), size = wideAs(name, 2) <= 108 ? 2 : 1, text = name.slice(0, size === 2 ? 99 : 28), long = wideAs(text, size), x = 60 - (long >> 1), y = size === 2 ? 2 : 4
  for (let y = 14; y < 80; y += 11) for (const x of [25, 90]) { dab(to, [70, 62, 58], x, y, 5, 11); dab(to, times([150, 136, 120], .8 + chance(y + x) * .3), x, y, 5, 10); dab(to, [186, 172, 152], x, y, 5) }
  dab(to, [150, 136, 120], 25, 12, 70, 4); dab(to, [186, 172, 152], 25, 12, 70); dab(to, [70, 62, 58], 25, 15, 70)
  dab(to, lit ? [150, 92, 30] : [78, 50, 30], x - 5, y - 2, long + 10, 5 * size + 4); dab(to, lit ? [58, 28, 6] : [22, 12, 8], x - 4, y - 1, long + 8, 5 * size + 2); write(to, lit ? [255, 214, 110] : [224, 206, 172], text, x, y, size)
  return to
}
/** The wall by the entrance says where you are. */
const titled = (wall, title) => {
  const to = copyOf(wall), size = [4, 3, 2, 1].find((each) => wideAs(title, each) <= 104) ?? 1, long = Math.min(112, wideAs(title, size)), x = 60 - (long >> 1), y = 34 - (5 * size >> 1)
  dab(to, [40, 24, 16], x - 7, y - 7, long + 14, 5 * size + 14); dab(to, [120, 78, 44], x - 6, y - 6, long + 12, 5 * size + 12); dab(to, [168, 114, 66], x - 6, y - 6, long + 12); dab(to, [30, 16, 10], x - 4, y - 4, long + 8, 5 * size + 8); write(to, [255, 214, 110], title.slice(0, 27), x, y, size)
  return to
}
const pellets = (to, { x, y, seed, on }) => {
  for (let i = 0; i < 9; i++) {
    const far = 1 + chance(seed + i * 3) * 8, way = i * 2.4 + chance(seed + i), a = x + Math.cos(way) * far, b = y + Math.sin(way) * far * .9
    if (on === "command" || on === "agent") { dab(to, [176, 176, 184], a, b, 3, 2); dab(to, [26, 26, 32], a, b + 1, 2, 2) } else { dab(to, [22, 11, 6], a, b, 2, 2); if (i % 2) dab(to, [22, 11, 6], a + 1, b + 1, 2); dab(to, [196, 140, 92], a - 1, b, 1) }
  }
}
/** `few` keeps most of it at the top, and lets only some run down. */
const bleed = (to, much, seed, few = 0) => {
  for (let i = 0; i < to.wide / 3; i++) { const far = chance(seed + i * 7), long = Math.min(much, .12 + (far < few ? far * .25 : far) * .9) * to.tall; if (chance(seed + i) > .2) { dab(to, [132, 10, 16], i * 3, 0, 3, long); dab(to, [208, 34, 34], i * 3 + 1, 0, 1, long - 2); dab(to, [168, 18, 22], i * 3, long - 1, 3, 3) } }
}

// The hall. One unit is as high as a wall. The doors are in the north wall, at 0, and the player stands south of it.

const EYE = .5, STAND = 1.44, SCALE = 80, GAP = 1.5, HALF = .375, TOP = .8, DEEP = .16, SOUTH = 3.4
/** Standing at a door, one pixel of a picture is one on the screen, so its letters stay sharp. */
const LENS = STAND * SCALE
const SPECKLE = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((each) => (each + .5) / 16)
/** Just inside, looking along the doors. */
const ENTRANCE = { x: -2, z: 2.35, yaw: .74, far: 1 }
const STONE = [[134, 78, 56], [108, 104, 116], [98, 108, 76], [124, 96, 62]]

/**
 * `title` is written by the entrance. `rooms` are the doors, each with a `name`, a `method`, a `kind` and a `group`. `over` hears what the player points at, and `shoot` where they clicked:
 * a "door", its "lock", the "next" door, a "gun" or the "wall".
 */
const hall = ({ title, rooms, gun, sound, over, shoot }) => {
  const canvas = document.createElement("canvas"), pen = canvas.getContext("2d")
  canvas.setAttribute("aria-hidden", "true")
  let wide, tall, frame, ink
  const size = (w, h) => { wide = canvas.width = w; tall = canvas.height = h; frame = pen.createImageData(w, h); ink = new Uint32Array(frame.data.buffer) }
  size(232, 112)

  const walls = STONE.map((color, i) => i === 1 ? bricks(color, { long: 30, high: 16, seed: 9 }) : bricks(color, { seed: i + 1 }))
  const floor = flags(), ceiling = beams(), vault = bricks([255, 214, 140], { long: 20, high: 10, seed: 3, joint: .7 }), dead = bricks([96, 90, 88], { long: 15, high: 8, seed: 5 })
  const plain = Object.fromEntries(Object.entries(doors).map(([kind, make]) => [kind, make()])), kept = new Map()
  const keep = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key) }
  const plated = ({ kind, method }) => keep(kind + method, () => { const it = copyOf(plain[kind]); plate(it, method); return it })
  /** What each door has been through. It stays that way until somebody asks again, so the hall shows how far you've come. */
  const state = rooms.map(() => ({ open: 0, wants: 0, drip: 0, bleeds: 0, holes: [], locked: false, rattle: 0, shake: 0, what: "", says: "", skin: null, wall: null }))
  const cam = { ...ENTRANCE, bob: 0 }, aim = { x: 0, y: 0, on: false, away: false }, turn = { x: 0, y: 0 }
  const guns = { http: { up: 0, kick: 0, wants: 1, can: true }, agent: { up: 0, kick: 0, wants: 0, can: true } }
  const lights = { flash: 0, dark: 0, wantsDark: 0, red: 0 }, bits = []
  let at = -1, lit = -1, walk = null, waiting = 0, tick = 0, off = false, asleep = false, seen = true, awake = false, then = []

  // What a door and the wall around it look like now
  const skinOf = (k) => {
    const it = state[k], bare = plated(rooms[k])
    if (it.skin) return it.skin
    if (!it.holes.length && !it.locked && !it.drip) return bare
    const to = copyOf(bare)
    for (const each of it.holes) if (each.on !== "wall") pellets(to, each)
    if (it.locked) padlock(to, 20 + (it.rattle ? it.rattle % 2 ? 1 : -1 : 0), 27)
    if (it.drip) bleed(to, it.drip, k)
    return it.skin = to
  }
  const wallOf = (k) => {
    if (!rooms[k]) return k === -1 ? keep("title", () => titled(walls[rooms[0].group % walls.length], title)) : walls[rooms.at(k < 0 ? 0 : -1).group % walls.length]
    const it = state[k], { name, group } = rooms[k], bright = it.what === "open" || lit === k
    if (it.wall) return it.wall
    const bare = keep([name, group, bright].join(), () => framed(walls[group % walls.length], name, bright)), holes = it.holes.filter((each) => each.on === "wall")
    if (!holes.length) return bare
    const to = copyOf(bare)
    for (const each of holes) pellets(to, each)
    return it.wall = to
  }
  const changed = (k) => { if (state[k]) state[k].skin = state[k].wall = null; wake() }

  // Light: a torch between every two doors, whatever comes out of an open one, and the guns.
  // Most of it is worked out once for a stretch of wall. Only the height changes from pixel to pixel.
  const torches = new Float64Array(rooms.length + 6)
  const flicker = () => { for (let i = 0; i < torches.length; i++) torches[i] = .17 * (1 - lights.dark) * (still.matches ? 1 : .88 + chance(tick * 3 + (i - 3) * 17) * .18) }
  let left = 0, right = 0, toLeft = 1, toRight = 1, gold = 0, mist = 1, flash = 0, grey = .4
  /** Stands at a spot on the floor plan, and sees which two torches light it. */
  const stand = (x, z) => {
    const i = Math.floor(x / GAP), a = x - (i + .5) * GAP, b = GAP - Math.abs(a), deep = .08 + z * z * .6, near = torches[i + 3] || 0
    if (a < 0) { left = torches[i + 2] || 0; right = near; toLeft = deep + b * b; toRight = deep + a * a } else { left = near; right = torches[i + 4] || 0; toLeft = deep + a * a; toRight = deep + b * b }
    const k = Math.round(x / GAP), door = state[k]
    gold = door && z > 0 && door.what === "open" ? .9 * door.open * Math.max(0, 1 - z * .55) * Math.max(0, 1 - Math.max(0, Math.abs(x - k * GAP) - HALF - z * .3) * 5) : 0
  }
  const from = (far) => { mist = 1 / (1 + far * far * .05); flash = lights.flash * Math.max(0, 1.25 - far * .24); grey = .4 + mist * .6 }
  const put = (i, y, color, up, glow = 0) => {
    // A few steps of light, speckled where they meet, is what makes it look its age.
    const high = up * up * .7, warm = left / (toLeft + high) + right / (toRight + high), l = ((warm * mist > 1.5 ? 1.5 : warm * mist) * 9 + SPECKLE[(y & 3) << 2 | i & 3] | 0) / 9, w = glow + gold + flash
    const r = (color & 255) * (.34 * grey + l * .98 + w) + lights.red * 60, g = (color >> 8 & 255) * (.29 * grey + l * .7 + w * .84), b = (color >> 16 & 255) * (.3 * grey + l * .45 + w * .5)
    ink[y * wide + i] = 255 << 24 | (b > 255 ? 255 : b) << 16 | (g > 255 ? 255 : g) << 8 | (r > 255 ? 255 : r)
  }

  /** Where the eye is, and how it sees. At the entrance it looks down the hall through a longer lens. */
  const eyes = () => { const yaw = cam.yaw + turn.x * .13; return { sin: Math.sin(yaw), cos: Math.cos(yaw), lens: LENS + cam.far * (Math.max(tall * 1.15, wide * .42) - LENS), horizon: tall * .52 - turn.y * 9, eye: EYE + Math.sin(cam.bob) * .018 } }
  const draw = () => {
    const { sin, cos, lens, horizon: level, eye } = eyes(), horizon = level + Math.max(guns.http.kick, guns.agent.kick) * 4, { x: cx, z: cz } = cam, west = -GAP * 1.7, east = (rooms.length - 1) * GAP + GAP * .72
    flicker()
    for (let i = 0; i < wide; i++) {
      const side = (i - wide / 2 + .5) / lens, dx = sin + cos * side, dz = -cos + sin * side
      const upright = (far, low, high, x, z, pick, glow = 0) => {
        const top = Math.max(0, Math.ceil(horizon + lens * (eye - high) / far - .5)), end = Math.min(tall - 1, Math.ceil(horizon + lens * (eye - low) / far - .5) - 1)
        stand(x, z); from(far)
        for (let y = top; y <= end; y++) { const h = eye - (y + .5 - horizon) * far / lens; put(i, y, pick(h), h - .64, glow) }
      }
      const tiled = ({ wide, tall, px }, along) => { const a = ((along * SCALE | 0) % wide + wide) % wide; return (h) => px[Math.min(tall - 1, Math.max(0, (1 - h) * SCALE | 0)) * wide + a] }
      const north = dz < 0 ? cz / -dz : Infinity, south = dz > 0 ? (SOUTH - cz) / dz : Infinity, end = dx > 0 ? (east - cx) / dx : dx < 0 ? (west - cx) / dx : Infinity, nearest = Math.min(north, south, end)
      // The floor and the ceiling first, as far as the wall, then whatever stands on them, the farthest first
      const deep = nearest === north ? north + STAND / -dz : nearest
      for (let y = 0; y < tall; y++) {
        const down = y + .5 - horizon, far = down > 0 ? lens * eye / down : lens * (1 - eye) / -down
        if (far > deep) continue
        const x = cx + far * dx, z = cz + far * dz, stone = down > 0 ? floor : ceiling
        stand(x, Math.max(0, z)); from(far)
        put(i, y, stone.px[((z * SCALE | 0) % 80 + 80) % 80 * 80 + ((x * SCALE | 0) % 80 + 80) % 80], down > 0 ? -.64 : .36)
      }
      if (nearest === end) { const z = cz + end * dz; upright(end, 0, 1, dx > 0 ? east : west, z, tiled(walls[1], z)); continue }
      if (nearest === south) { const x = cx + south * dx; upright(south, 0, 1, x, SOUTH, tiled(walls[0], x)); continue }
      const x = cx + north * dx, k = Math.round(x / GAP), mid = k * GAP, door = state[k], wall = tiled(wallOf(k), x - mid + GAP / 2)
      if (!door || Math.abs(x - mid) >= HALF) { upright(north, 0, 1, x, 0, wall); continue }
      const inner = (cz + DEEP) / -dz, u = cx + inner * dx - mid
      if (Math.abs(u) < HALF) {
        if (door.open > 0) {
          // Behind it: a bright room if it let you in, or a wall if there was nothing there
          const none = door.what === "nothing", way = (cz + DEEP + (none ? 0 : STAND - DEEP)) / -dz, across = cx + way * dx - mid, edge = dx > 0 ? (mid + .62 - cx) / dx : (mid - .62 - cx) / dx
          const far = none ? way : Math.min(way, edge), says = door.says, stone = none ? dead : vault, size = none ? 3 : 4, step = 3 * size + size, left = 60 - (says.length * step - size >> 1), top = none ? 34 : 30
          upright(far, 0, TOP, mid + u, 0, (h) => {
            const a = Math.floor((across + .75) * SCALE), b = Math.floor((1 - h) * SCALE), col = a - left, row = (b - top) / size | 0, letter = LETTERS[says[Math.floor(col / step)]]
            if (far === way && col >= 0 && b >= top && row < 5 && letter && col % step < 3 * size && letter[row] >> (2 - (col % step / size | 0)) & 1) return none ? 0xffb0bcc4 : 0xff02081a
            return stone.px[(b % 80 + 80) % 80 * 120 + (a % 120 + 120) % 120]
          }, none ? .1 : .8 * door.open)
        }
        const skin = skinOf(k), a = Math.max(0, Math.min(DOOR[0] - 1, ((u + (door.shake % 2 ? .012 : 0)) / HALF / 2 + .5) * DOOR[0] | 0)), lift = door.open * (TOP - .035)
        upright(inner, lift, TOP, mid + u, 0, (h) => skin.px[Math.min(DOOR[1] - 1, Math.max(0, (1 - (h - lift) / TOP) * DOOR[1] | 0)) * DOOR[0] + a])
      } else { const jamb = dx > 0 ? mid + HALF : mid - HALF; upright((jamb - cx) / dx, 0, TOP, jamb, 0, () => 0xff5a6068) }
      upright(north, TOP, 1, x, 0, wall)
    }
    pen.putImageData(frame, 0, 0)
    for (let i = rooms.length - 1; i >= -2; i--) flame((i + .5) * GAP, i, { sin, cos, lens, horizon, eye })
    for (const each of bits) if (each.kind !== "case") box(each.color, each.x, each.y, each.size, each.size)
    if (at >= 0) for (const name of ["http", "agent"]) hold(name)
    for (const each of bits) if (each.kind === "case") { const [w, h] = each.spin ? [3, 6] : [6, 3]; box("#8c2f1f", each.x, each.y, w, h); box("#e9b44c", each.x, each.y, Math.min(w, 3), Math.min(h, 3)) }
    if (aim.on && !aim.away) sight()
  }
  const box = (color, x, y, w, h) => { pen.fillStyle = color; pen.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))) }
  const flame = (x, i, { sin, cos, lens, horizon, eye }) => {
    const dx = x - cam.x, dz = .07 - cam.z, far = dx * sin - dz * cos
    if (far < .3 || far > 11) return
    const s = lens / far / SCALE, a = wide / 2 + (dx * cos + dz * sin) / far * lens, b = horizon + (eye - .6) / far * lens, sway = still.matches ? 0 : chance(tick + i * 7) * 3 | 0
    box("#2a1a12", a - 3 * s, b - 1 * s, 6 * s, 3 * s); box("#8a6038", a - 2 * s, b, 4 * s, 13 * s); box("#b98a54", a - 2 * s, b, 1 * s, 13 * s); box("#4c4442", a - 3 * s, b + 8 * s, 6 * s, 2 * s)
    if (lights.dark > .6) return box("#57504c", a, b - (5 + sway) * s, 1, 3 * s)
    box("#b9281a", a - 4 * s, b - (9 - sway) * s, 8 * s, (8 - sway) * s); box("#e8571f", a - 3 * s, b - (12 - sway) * s, 6 * s, (11 - sway) * s); box("#f7a531", a - 2 * s, b - (10 - sway) * s, 4 * s, (9 - sway) * s); box("#ffeeb0", a - 1 * s, b - 6 * s, 2 * s, 5 * s); box("#e8571f", a + (sway - 1) * s, b - (15 - sway) * s, 2 * s, 3 * s)
  }

  // One gun, drawn on the left. The other is its mirror image. In the dark one, a hand that's down.
  const dim = document.createElement("canvas")
  const load = () => { Object.assign(dim, { width: 65, height: 119 }); const to = dim.getContext("2d"); to.drawImage(gun, 0, 0, 65, 119); to.globalCompositeOperation = "source-atop"; to.fillStyle = "rgb(18 11 9 / .55)"; to.fillRect(0, 0, 65, 119); wake() }
  const hold = (name) => {
    const { up, kick, can } = guns[name], flip = name === "agent" ? -1 : 1
    if (!dim.width || !can && up < .02) return
    const x = Math.round(wide / 2 - 88 + turn.x * 11 * flip - kick * 6), y = Math.round(tall - 46 - up * 30 + turn.y * 5 + kick * 11 + Math.sin(cam.bob + (flip > 0 ? 0 : 1)) * 2 + (still.matches ? 0 : Math.sin(tick * .3) * .7 + (waiting && up > .1 && up < .9 ? tick % 4 * 1.5 : 0)))
    pen.save()
    if (name === "agent") { pen.translate(wide, 0); pen.scale(-1, 1) }
    pen.drawImage(up < .5 ? dim : gun, x, y, 65, 119)
    if (kick > .45) for (const [color, big] of [["#c8321c", 30], ["#f08a2a", 22], ["#ffd873", 13], ["#fffbe6", 6]]) { const r = big * kick, a = x + 60, b = y + 2; box(color, a - r / 2, b - r / 2, r, r); box(color, a - r, b - r / 8, r * 2, r / 4); box(color, a - r / 8, b - r, r / 4, r * 2); box(color, a - r * .7, b - r * .7, r * .4, r * .4); box(color, a + r * .3, b - r * .7, r * .4, r * .4) }
    pen.restore()
  }
  const sight = () => {
    const x = Math.round(wide / 2 + aim.x * wide / 2), y = Math.round(tall / 2 + aim.y * tall / 2), { kind, door } = what(), dark = "#120b09"
    if (kind === "next") { const way = door > at ? 1 : -1; for (const [grow, color] of [[1, dark], [0, "#ffd873"]]) for (let i = -grow; i < 6; i++) box(color, x + way * (3 - i) - grow, y - Math.max(0, i) - grow, 1 + grow * 2, Math.max(0, i) * 2 + 1 + grow * 2); return }
    const color = kind === "door" || kind === "lock" ? "#ff6a5e" : kind === "gun" ? "#ffd873" : "#c4ab8d", marks = [[-7, 0, 4, 1], [4, 0, 4, 1], [0, -7, 1, 4], [0, 4, 1, 4], [0, 0, 1, 1]]
    for (const [a, b, w, h] of marks) box(dark, x + a - 1, y + b - 1, w + 2, h + 2)
    for (const [a, b, w, h] of marks) box(color, x + a, y + b, w, h)
  }

  /** What the sight is on: how high, and how far from the middle of the nearest door. */
  const what = () => {
    const { sin, cos, lens, horizon } = eyes(), across = aim.x * wide / 2, y = tall / 2 + aim.y * tall / 2, side = across / lens, dx = sin + cos * side, dz = -cos + sin * side
    if (at >= 0 && guns.http.can && guns.agent.can) for (const name of ["http", "agent"]) {
      const out = name === "http" ? -across : across, { wants } = guns[name]
      if (y > tall - (wants ? 26 : 38) && out > (wants ? 46 : 20) && out < 90) return { kind: "gun", name }
    }
    if (dz >= 0) return { kind: "wall" }
    const far = cam.z / -dz, x = cam.x + far * dx, k = Math.round(x / GAP), u = x - k * GAP, h = EYE - (y - horizon) * far / lens
    if (!rooms[k] || h < 0 || h > 1) return { kind: "wall" }
    if (k !== at) return Math.abs(u) < .56 ? { kind: "next", door: k } : { kind: "wall", door: k, h, u }
    if (Math.abs(u) > HALF || h > TOP) return { kind: "wall", door: k, h, u }
    return { kind: state[k].locked && Math.abs(u) < .13 && h > .16 && h < .48 ? "lock" : "door", door: k, h, u }
  }

  // Time passes. Every number runs after what it wants to be, so nothing has to wait for anything.
  const move = (passed) => {
    // Whatever flies does so in small steps. Everything else is over in time, however slow the computer is.
    const dt = Math.min(.05, passed), quick = still.matches ? 1 : 1 - Math.exp(-passed * 14), slow = still.matches ? 1 : 1 - Math.exp(-passed * 9)
    let busy = false
    const run = (of, name, to, part) => { const was = of[name]; of[name] = near(was, to, part); if (of[name] !== was) busy = true }
    if (walk) {
      walk.part = Math.min(1, walk.part + passed / walk.long)
      const { from, to, part } = walk, ease = part < .5 ? 2 * part * part : 1 - (2 - 2 * part) ** 2 / 2, away = to.x - from.x, hill = Math.sin(Math.PI * part), steps = Math.floor(cam.bob / Math.PI)
      for (const name of ["x", "z", "yaw", "far"]) cam[name] = from[name] + (to[name] - from[name]) * ease
      cam.z += hill * Math.min(.35, Math.abs(away) * .08); cam.yaw += Math.sign(away) * hill * Math.min(1, Math.abs(away) * .3); cam.bob += dt * 15
      if (Math.floor(cam.bob / Math.PI) > steps) sound("step")
      if (part === 1) arrive(to)
      busy = true
    }
    run(turn, "x", still.matches || !aim.on ? 0 : aim.x, quick); run(turn, "y", still.matches || !aim.on ? 0 : aim.y, quick)
    // A slow answer leaves time to reload.
    const busyHands = waiting && performance.now() - waiting > 350 ? .62 : 1
    for (const each of Object.values(guns)) { run(each, "up", each.can ? each.wants * busyHands : 0, slow); run(each, "kick", 0, slow) }
    run(lights, "flash", 0, quick); run(lights, "red", 0, slow); run(lights, "dark", lights.wantsDark, slow)
    for (const it of state) {
      run(it, "open", it.wants, it.wants ? slow : Math.min(1, quick * 1.4))
      if (it.drip !== it.bleeds) { it.drip = still.matches ? it.bleeds : Math.min(it.bleeds, it.drip + passed * 1.1); it.skin = null; busy = true }
      if (it.shake) { it.shake--; busy = true }
      if (it.rattle) { it.rattle--; it.skin = null; busy = true }
    }
    for (const it of bits) {
      it.life -= dt; it.x += it.vx * dt; it.y += it.vy * dt; it.vy += (it.kind === "smoke" ? -8 : 210) * dt
      if (it.kind === "case") { it.spin = Math.floor(it.life * 12) % 2; if (it.y > tall - 5 && it.vy > 0) { it.vy *= -.45; if (it.vy < -14) sound("clink") } }
    }
    if (bits.length) { bits.splice(0, bits.length, ...bits.filter((it) => it.life > 0)); busy = true }
    return busy
  }
  const scatter = (count, make) => { if (!still.matches && !off) for (let i = 0; i < count; i++) bits.push({ size: Math.random() > .6 ? 2 : 1, ...make(Math.random, i) }) }
  /** Splinters or sparks, from a point on the screen. */
  const chips = (count, x, y, colors, fast = 1) => scatter(count, (any) => ({ color: colors[any() * colors.length | 0], x, y, vx: (any() - .5) * 120 * fast, vy: -any() * 90 * fast, life: .25 + any() * .5 }))

  let before = 0
  const step = (now) => {
    if (off || !seen) return void (awake = false)
    const passed = Math.max(0, now - before) / 1000; before = now
    const due = then.filter((each) => each.when <= now); then = then.filter((each) => each.when > now); for (const each of due) each.run()
    const busy = move(passed)
    draw()
    if (busy || then.length || waiting) requestAnimationFrame(step); else awake = false
  }
  const wake = () => { if (!awake && !off && seen) { awake = true; before = performance.now(); requestAnimationFrame(step) } }
  setInterval(() => { if (!off && !asleep && seen && !still.matches && !document.hidden) { tick++; if (!awake) draw() } }, 150)
  new IntersectionObserver(([it]) => { seen = it.isIntersecting; wake() }).observe(canvas)
  new ResizeObserver(([{ contentRect: it }]) => { const w = Math.round(it.width / 2), h = Math.round(it.height / 2); if (w && h && (w !== wide || h !== tall)) { size(w, h); draw() } }).observe(canvas)

  // Aiming and shooting. A finger can't point without touching, so there the page says what a tap will do.
  let finger = false
  const arrive = (to) => { walk = null; Object.assign(cam, to, { bob: 0 }) }
  const point = (event) => {
    const { x, y, width, height } = canvas.getBoundingClientRect(), edge = canvas.clientLeft
    Object.assign(aim, { x: (event.clientX - x - edge) / (width - edge * 2) * 2 - 1, y: (event.clientY - y - edge) / (height - edge * 2) * 2 - 1, on: true, away: false })
    const target = what(), next = target.kind === "next" ? target.door : -1
    if (next !== lit) { const was = lit; lit = next; changed(was); changed(next) }
    wake()
    return target
  }
  const rest = () => { aim.on = false; const was = lit; lit = -1; changed(was); over() }
  canvas.onpointermove = (event) => { if (event.pointerType !== "touch") over(point(event)) }
  canvas.onpointerleave = (event) => { if (event.pointerType !== "touch") rest() }
  canvas.onpointerdown = (event) => { finger = event.pointerType === "touch" }
  // Halfway through a walk you'd hit a door you're only passing, so a click gets you there first.
  canvas.onclick = (event) => { if (walk) arrive(walk.to); const target = point(event); shoot(target, { finger }); if (finger) setTimeout(rest, 900) }

  // Last, because a picture the browser still has is there at once, and drawing it takes all of the above.
  if (gun.complete && gun.naturalWidth) load(); else gun.addEventListener("load", load)
  return {
    canvas,
    /** Walks to a door, or back to the entrance with -1. */
    go: (k, { atOnce = false } = {}) => {
      waiting = 0
      const to = k < 0 ? ENTRANCE : { x: k * GAP, z: STAND, yaw: 0, far: 0 }, was = lit
      at = k; lit = -1; lights.wantsDark = 0
      if (atOnce || still.matches || off || document.hidden) arrive(to); else walk = { from: { ...cam }, to, part: 0, long: Math.min(.95, .34 + Math.abs(to.x - cam.x) * .12) }
      changed(was); wake()
    },
    hands: (up, can) => { for (const name of ["http", "agent"]) Object.assign(guns[name], { wants: up.includes(name) ? 1 : 0, can: can(name) }); wake() },
    lock: (k, to) => { if (state[k].locked !== to) { state[k].locked = to; changed(k) } },
    fire: (names) => {
      for (const name of names) {
        const way = name === "http" ? -1 : 1, x = wide / 2 + way * 28, y = tall - 76
        guns[name].kick = 1
        scatter(2, (any, i) => ({ kind: "case", x: x + way * 24, y: y + 38 + i * 4, vx: way * (30 + any() * 40), vy: -70 - any() * 50, life: 1.1 }))
        scatter(7, (any) => ({ kind: "smoke", color: any() > .5 ? "#6b625c" : "#4a423e", size: 2, x: x + any() * 6 - 3, y: y + any() * 6, vx: any() * 10 - 5, vy: -9 - any() * 16, life: .5 + any() * .9 }))
      }
      lights.flash = still.matches ? 0 : 1; lights.wantsDark = 0; waiting = performance.now()
      sound("shot"); wake()
    },
    /** The door shuts, and what it went through last time no longer shows. */
    shut: () => { if (at >= 0) { Object.assign(state[at], { wants: 0, bleeds: 0, drip: 0, what: "" }); changed(at) } },
    /** A shot at nothing in particular. */
    miss: ({ door, h, u }) => {
      waiting = 0
      if (door !== undefined && state[door]) { const { holes } = state[door]; holes.push({ x: (u + GAP / 2) * SCALE, y: (1 - h) * SCALE, seed: Math.random() * 999 | 0, on: "wall" }); if (holes.length > 24) holes.shift(); changed(door) }
      chips(14, wide / 2 + aim.x * wide / 2, tall / 2 + aim.y * tall / 2, ["#8a7c6c", "#5b4038"]); sound("ricochet")
    },
    /** What came of it: "open", "nothing", "held", "locked", "wide", "broken" or "dark". `says` is written behind the door. */
    land: (outcome, { says = "", where = {}, atOnce = false } = {}) => {
      const k = at, it = state[k]
      waiting = 0
      if (!it) return
      const run = () => {
        const seed = Math.random() * 999 | 0, u = Math.abs(where.u ?? 1) < HALF ? where.u : 0, h = where.u === undefined ? .42 : where.h, mid = wide / 2 + u * SCALE, high = tall * .52 + (EYE - h) * SCALE
        const hole = (some) => { it.holes.push({ seed, on: rooms[k].kind, ...some }); if (it.holes.length > 24) it.holes.shift() }
        Object.assign(it, { what: outcome, says, wants: outcome === "open" || outcome === "nothing" ? 1 : 0, bleeds: outcome === "broken" ? 1 : 0 })
        if (outcome === "dark") lights.wantsDark = 1
        // There's a number to read now, so the sight is out of the way until you move.
        aim.away = !!it.wants
        if (!atOnce) {
          if (outcome === "held") { hole({ x: (u / HALF / 2 + .5) * DOOR[0], y: (1 - h / TOP) * DOOR[1] }); it.shake = still.matches ? 0 : 9; chips(16, mid, high, ["#7d4a25", "#c89a62"]) }
          // A question that can't be understood never gets as far as the door.
          if (outcome === "wide") { const x = ((where.u ?? 1) < 0 ? -1 : 1) * (46 + chance(seed) * 5), y = 30 + chance(seed + 1) * 22; hole({ x: 60 + x, y, on: "wall" }); chips(16, wide / 2 + x, tall * .52 - 40 + y, ["#8a7c6c", "#5b4038"]) }
          if (outcome === "locked") { it.rattle = still.matches ? 0 : 14; chips(22, wide / 2, tall * .52 + 10, ["#ffe9a3", "#f39a2d"], 1.4) }
          if (outcome === "broken") lights.red = still.matches ? 0 : 1
          sound({ open: "door", nothing: "thud", held: "thud", wide: "ricochet", locked: "ricochet", broken: "broken", dark: "out" }[outcome])
        }
        changed(k)
      }
      // Never before the shot that caused it
      if (atOnce || still.matches || off || document.hidden) run(); else then.push({ when: performance.now() + Math.max(0, Math.max(guns.http.kick, guns.agent.kick) - .3) * 160, run })
      wake()
    },
    calm: (to) => { off = to; wake() },
    sleep: (to) => { asleep = to }
  }
}

// The beam over an answer: a stretch of its door, or of the wall, after what `land` did to it

/** `came` is the same as for `land`, and `sign` is what the plate says. There's room below for light, a padlock and blood. It's longer than any screen, and the page cuts it off. */
const beam = (kind, came, sign) => {
  const to = picture(800, 28), wall = { nothing: () => bricks([96, 90, 88], { tall: 14, long: 15, high: 7, seed: 5 }), wide: () => bricks(STONE[0], { tall: 14, high: 7 }) }[came]
  const from = (wall ?? doors[kind])(), top = wall ? 0 : { query: 0, command: 33, agent: 42 }[kind]
  for (let y = 0; y < 14; y++) for (let x = 0; x < to.wide; x++) to.px[y * to.wide + x] = from.px[(top + y) * from.wide + x % from.wide]
  if (came === "open") for (let y = 13; y < 22; y++) for (let x = 0; x < to.wide; x++) if (y === 13 || .8 - (y - 13) * .1 > SPECKLE[(y & 3) * 4 + (x & 3)]) dab(to, times([255, 190, 92], y === 13 ? 1 : .62 - (y - 13) * .045), x, y)
  if (came === "held" || came === "wide") for (let i = 0; i < 18; i++) pellets(to, { x: 62 + i * 41 + chance(i) * 20, y: 6, seed: i * 13, on: wall ? "wall" : kind })
  if (came === "locked") padlock(to, 62, 0)
  if (came === "broken") bleed(to, 1, 5, .7)
  if (!wall) plate(to, sign)
  const canvas = Object.assign(document.createElement("canvas"), { className: "beam", width: to.wide, height: to.tall }), pen = canvas.getContext("2d"), frame = pen.createImageData(to.wide, to.tall)
  new Uint32Array(frame.data.buffer).set(to.px); pen.putImageData(frame, 0, 0)
  canvas.dataset.came = came; canvas.setAttribute("aria-hidden", "true")
  return canvas
}

// A skull that looks where you do, and looks away from a token

const skull = () => {
  const canvas = Object.assign(document.createElement("canvas"), { width: 19, height: 19 }), pen = canvas.getContext("2d"), now = { mood: "calm", x: 0, y: 0, shut: false, blink: false, asleep: false }
  canvas.setAttribute("aria-hidden", "true")
  const box = (color, x, y, w, h) => { pen.fillStyle = color; pen.fillRect(x, y, w, h) }
  const draw = () => {
    const { mood } = now, bone = "#eadcc0", dark = "#17100d", mid = "#b5a284", shut = now.shut || now.blink || now.asleep
    pen.clearRect(0, 0, 19, 19)
    box(bone, 5, 1, 9, 1); box(bone, 3, 2, 13, 2); box(bone, 2, 4, 15, 6); box(bone, 3, 10, 13, 2); box(mid, 15, 4, 2, 6); box(mid, 13, 2, 3, 2); box("#fff6e0", 5, 2, 4, 1)
    const jaw = mood === "broken" ? 3 : mood === "glad" ? 1 : 0
    box(bone, 5, 12, 9, 2); box(dark, 5, 14, 9, jaw); box(mid, 5, 14 + jaw, 9, 2)
    for (const x of [6, 8, 10, 12]) { box(dark, x, 12, 1, 2); box(dark, x, 14 + jaw, 1, 1) }
    if (shut || mood === "hurt") { for (const x of [4, 11]) box(dark, x, 7, 4, 1); if (mood === "hurt" && !shut) { box(dark, 4, 6, 1, 1); box(dark, 14, 6, 1, 1) } } else for (const x of [4, 11]) box(dark, x, 5, 4, 4)
    if (!shut && mood !== "hurt" && mood !== "broken") for (const x of [4, 11]) box(mood === "glad" ? "#e9b44c" : "#d42a2a", x + 1 + Math.round(now.x), 6 + Math.round(now.y), 2, 2)
    box(dark, 9, 9, 1, 2)
    if (mood === "broken") { box("#b3151d", 4, 9, 2, 5); box("#b3151d", 13, 9, 1, 7) }
    if (now.asleep) { box("#c4ab8d", 15, 0, 3, 1); box("#c4ab8d", 16, 1, 1, 1); box("#c4ab8d", 15, 2, 3, 1) }
  }
  draw()
  return { canvas, set: (some) => { if (Object.entries(some).some(([name, value]) => now[name] !== value)) { Object.assign(now, some); draw() } } }
}

// Sounds, made on the spot. Nothing is heard until somebody asks for it.

const noises = () => {
  let on = false, air, hiss
  const start = () => { air = new AudioContext(); hiss = air.createBuffer(1, air.sampleRate, air.sampleRate); const data = hiss.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1 }
  const fade = (loud, long, late = 0) => { const it = air.createGain(), now = air.currentTime + late; it.gain.setValueAtTime(loud, now); it.gain.exponentialRampToValueAtTime(.0001, now + long); it.connect(air.destination); return it }
  const rush = (loud, long, from, to, { kind = "lowpass", late = 0 } = {}) => { const it = air.createBufferSource(), sieve = air.createBiquadFilter(), now = air.currentTime + late; it.buffer = hiss; it.loop = true; sieve.type = kind; sieve.frequency.setValueAtTime(from, now); sieve.frequency.exponentialRampToValueAtTime(to, now + long); it.connect(sieve).connect(fade(loud, long, late)); it.start(now); it.stop(now + long) }
  const tone = (loud, long, from, to, { shape = "sine", late = 0 } = {}) => { const it = air.createOscillator(), now = air.currentTime + late; it.type = shape; it.frequency.setValueAtTime(from, now); it.frequency.exponentialRampToValueAtTime(to, now + long); it.connect(fade(loud, long, late)); it.start(now); it.stop(now + long) }
  const all = {
    shot: () => { rush(.32, .4, 3200, 160); tone(.28, .22, 130, 38) },
    door: () => { rush(.3, .5, 260, 520, { kind: "bandpass" }); tone(.16, .5, 62, 88, { shape: "sawtooth" }); tone(.1, .5, 523, 784, { late: .28 }) },
    thud: () => { tone(.34, .16, 95, 42); rush(.16, .1, 700, 200) },
    ricochet: () => { tone(.12, .38, 2300, 620); rush(.16, .06, 5000, 2600, { kind: "highpass" }) },
    broken: () => { tone(.3, .8, 82, 31, { shape: "sawtooth" }); rush(.2, .8, 420, 90) },
    out: () => rush(.25, .5, 1400, 120),
    clink: () => tone(.035, .09, 3400, 2900, { shape: "triangle" }),
    step: () => rush(.16, .07, 420, 120),
    // Nothing in the barrel
    click: () => { tone(.09, .03, 1500, 700, { shape: "square" }); tone(.05, .04, 500, 300, { shape: "square", late: .05 }) }
  }
  return { play: (name) => { if (on) { if (!air) start(); if (air.state === "suspended") air.resume(); all[name]?.() } }, set: (to) => { on = to } }
}

return { hall, beam, skull, noises, still }
})()
