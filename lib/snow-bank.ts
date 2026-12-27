/**
 * The snow that settles on a title and on what stands below it (components/studio/StageSnow.tsx draws it, lib/snow-sky.ts is
 * the falling part). The same file as in the jabrod.com repo, but for this comment: change both together.
 *
 * It starts from an upper edge: a button's outline, or the letters, which are drawn once off screen to find theirs.
 * Snow lies only where the edge is flat enough to hold it. It builds up slowly and unevenly, each flake that lands there adds a little, and it slumps into soft shapes.
 * Now and then a ledge has all it can hold and part of it slips off as powder. The cursor brushes it away.
 */
import { windAt } from "@/lib/snow-sky"

/** Two samples per pixel across the tagline. */
const PER = 2
/** Less snow than this, in pixels, isn't drawn. */
const TRACE = 0.12

/** An upper edge for snow to lie on: its height at each sample from `left`, or -1 for none, and how large to draw things.
 * `face` is the height, from and to, of a label that loose snow should not cover. */
export type Edge = { top: Float32Array; left: number; em: number; face?: [number, number] }
/** Ledges never share a sample, so each can be moved on and redrawn on its own. `due` is time not yet counted. */
type Ledge = { from: number; to: number; ready: number; due: number; stale: boolean }
type Slip = { ledge: Ledge; from: number; to: number; way: number; time: number; owed: number }
type Bit = { x: number; y: number; r: number; vx: number; vy: number; age: number; life: number }

const between = (a: number, b: number) => a + Math.random() * (b - a)
const ease = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c) }

/** A slow, uneven wave from 0 to 1, so the snow lies in clumps. */
const clump = (x: number, em: number) => {
  const t = (x / em) * 6.283
  return 0.5 + 0.5 * (0.5 * Math.sin(t * 1.7 + 0.6) + 0.3 * Math.sin(t * 4.1 + 2) + 0.2 * Math.sin(t * 8.3 + 4))
}

/** Rounds off a stretch of values, treating what lies outside it as `rim`, or as its end values. */
function smooth(list: Float32Array, from: number, to: number, reach: number, rim?: number) {
  const copy = list.slice(from, to), n = copy.length, at = (i: number) => (i < 0 ? rim ?? copy[0] : i >= n ? rim ?? copy[n - 1] : copy[i])
  let sum = 0
  for (let i = -reach; i <= reach; i++) sum += at(i)
  for (let i = 0; i < n; i++) {
    list[from + i] = sum / (reach * 2 + 1)
    sum += at(i + reach + 1) - at(i - reach)
  }
}

/** The top of a button, in a canvas that starts `side` to its left and `above` over it. Any amount of rounding will do. */
export function buttonEdge(width: number, height: number, radius: number, side: number, above: number): Edge {
  const r = Math.min(radius, width / 2, height / 2), top = new Float32Array(Math.floor(width * PER))
  for (let i = 0; i < top.length; i++) {
    const x = (i + 0.5) / PER, into = Math.max(0, r - x, r - (width - x))
    top[i] = above + r - Math.sqrt(Math.max(0, r * r - into * into))
  }
  return { top, left: side, em: 62, face: [above + 10, above + height] }
}

/** The upper edge of the headline's letters. `origin` is the canvas the snow is drawn on. */
export function letterEdge(h1: HTMLElement, origin: DOMRect): Edge | null {
  const style = getComputedStyle(h1), em = parseFloat(style.fontSize), box = h1.getBoundingClientRect(), pad = Math.ceil(em * 0.3)
  const w = Math.ceil(box.width) * PER, h = Math.ceil(box.height + pad * 2) * PER, dy = box.top - origin.top - pad
  const page = document.createElement("canvas")
  page.width = w
  page.height = h
  const g = page.getContext("2d", { willReadFrequently: true })
  if (!g || !w) return null
  g.scale(PER, PER)
  g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  const ascent = g.measureText("L").fontBoundingBoxAscent, range = document.createRange()
  const words = document.createTreeWalker(h1.querySelector("[aria-hidden]") ?? h1, NodeFilter.SHOW_TEXT)
  while (words.nextNode()) {
    const node = words.currentNode as Text
    for (let i = 0; i < node.data.length; i++) {
      if (!node.data[i].trim()) continue
      range.setStart(node, i)
      range.setEnd(node, i + 1)
      const r = range.getBoundingClientRect()
      g.fillText(node.data[i], r.left - box.left, r.top - box.top + pad + ascent)
    }
  }
  const ink = g.getImageData(0, 0, w, h).data, top = new Float32Array(w).fill(-1), seen = (x: number, y: number) => ink[(y * w + x) * 4 + 3]
  // the pixel above the edge is partly covered; counting that share keeps curves from turning into steps
  for (let x = 0; x < w; x++) for (let y = 1; y < h; y++) if (seen(x, y) > 200) { top[x] = (y - seen(x, y - 1) / 255) / PER + dy; break }
  return { top, left: box.left - origin.left, em }
}

/** `rest` is about how many seconds pass between one slip and the next. */
export function createBank({ top, left, em, face }: Edge, rest: number) {
  const n = top.length
  const most = new Float32Array(n), lip = new Float32Array(n), snow = new Float32Array(n), bare = new Float32Array(n), rate = new Float32Array(n), ledges: Ledge[] = []

  // how much each spot can hold: nothing on steep edges, and a soft, rounded cap on everything else
  const reach = Math.max(2, Math.round(em * 0.02 * PER)), holds = new Float32Array(n)
  for (let x = 0; x < n; x++) {
    if (top[x] < 0) continue
    const a = top[Math.max(0, x - reach)], b = top[Math.min(n - 1, x + reach)]
    const slope = Math.max(a < 0 ? 0 : Math.abs(a - top[x]), b < 0 ? 0 : Math.abs(b - top[x])) / (reach / PER)
    holds[x] = Math.max(0, 1 - (slope / 1.25) ** 2)
  }
  const deep = em * 0.07 + 1.6
  for (let x = 0; x < n; ) {
    if (!holds[x]) { x++; continue }
    let to = x + 1
    while (to < n && holds[to] && Math.abs(top[to] - top[to - 1]) < 1.5) to++
    const wide = (to - x) / PER
    if (wide > 2.5) {
      const tall = Math.min(deep, wide * 0.42), round = Math.min(wide / 2, tall * 1.3)
      smooth(top, x, to, 2)
      for (let i = x; i < to; i++) {
        const t = Math.min(1, (Math.min(i - x, to - 1 - i) / PER + 0.4) / round), cap = Math.sqrt(1 - (1 - t) ** 2)
        most[i] = tall * cap * holds[i] ** 0.85 * (0.6 + 0.62 * clump(i / PER, em * 1.3))
        lip[i] = tall * cap * holds[i] * (0.12 + 0.42 * clump(i / PER + em * 3, em * 0.7))
        rate[i] = 0.55 + 0.9 * clump(i / PER + em * 7, em * 0.9)
      }
      const soft = Math.max(1, Math.round(Math.min(em * 0.022, wide * 0.08) * PER))
      for (const list of [most, lip]) { smooth(list, x, to, soft, 0); smooth(list, x, to, soft, 0) }
      ledges.push({ from: x, to, ready: between(0, 6), due: 0, stale: true })
    }
    x = to
  }

  let bits: Bit[] = [], slips: Slip[] = [], age = 0, untilSlip = rest * between(1, 1.5), stale = true, tick = Math.floor(Math.random() * 10)
  // the settled snow is kept as a picture, so loose powder can move over it without drawing it all again
  const page = document.createElement("canvas"), pg = page.getContext("2d")
  if (!pg) return null
  const bitArt = document.createElement("canvas")
  bitArt.width = bitArt.height = 32
  const ba = bitArt.getContext("2d")
  if (ba) {
    const fill = ba.createRadialGradient(16, 16, 0, 16, 16, 16)
    fill.addColorStop(0, "#fff")
    fill.addColorStop(0.4, "rgba(255,255,255,0.85)")
    fill.addColorStop(1, "rgba(255,255,255,0)")
    ba.fillStyle = fill
    ba.fillRect(0, 0, 32, 32)
  }
  /** Loose snow: mostly fine powder that hangs in the air, with a few heavier crumbs. */
  const loose = (x: number, y: number, vx: number, vy: number) => {
    if (bits.length > 260) return
    const crumb = Math.random() < 0.2, size = 0.6 + em / 170
    bits.push({ x, y, r: (crumb ? between(1.3, 2.5) : between(0.5, 1.2)) * size, vx, vy, age: 0, life: crumb ? between(0.9, 1.5) : between(1.2, 2.4) })
  }

  /** Part of a full ledge gives way, from somewhere along it out to one end. */
  const letGo = () => {
    const full = ledges.filter((l) => { const mid = (l.from + l.to) >> 1; return l.ready <= 0 && l.to - l.from > em * 0.12 * PER && snow[mid] > most[mid] * 0.8 })
    const l = full[Math.floor(Math.random() * full.length)]
    if (!l) return
    const size = l.to - l.from, part = size < em * 0.3 * PER ? size : Math.round(size * between(0.45, 0.8)), way = Math.random() < 0.5 ? -1 : 1
    slips.push({ ledge: l, from: way < 0 ? l.from : l.to - part, to: way < 0 ? l.from + part : l.to, way, time: 0, owed: 0 })
    l.ready = between(20, 40)
  }

  /** Draws the snow from one sample to another: a soft shadow on what it lies on, then three tones up to a white crest. */
  const ledge = (a: number, b: number, every: number) => {
    const shape = (color: string, part: number, drop: number) => {
      pg.fillStyle = color
      pg.beginPath()
      for (let i = a; i < b; i += every) pg.lineTo(left + i / PER, top[i] - snow[i] + drop)
      pg.lineTo(left + (b - 1) / PER, top[b - 1] + drop)
      // `part` is how far down from the crest to the lip this tone reaches
      for (let i = b - 1; i >= a; i -= every) pg.lineTo(left + i / PER, top[i] - snow[i] + (snow[i] + lip[i] * Math.min(1, snow[i] / (most[i] || 1))) * part + drop)
      pg.closePath()
      pg.fill()
    }
    shape("rgba(8,8,8,0.12)", 1, deep * 0.24)
    shape("rgba(8,8,8,0.22)", 1, deep * 0.11)
    shape("#E6E3DD", 1, 0)
    shape("#F3F1EE", 0.8, 0)
    shape("#fff", 0.56, 0)
  }

  return {
    /** Sets how full it is, from 0 to 1, without waiting for it to snow. */
    fill(part: number) { for (let i = 0; i < n; i++) snow[i] = most[i] * part; if (part) age = 30; for (const l of ledges) l.stale = true },
    /** A flake moving from `was` to `now` stays if it meets a ledge, and adds to it. */
    lands(x: number, was: number, now: number, r: number) {
      const at = Math.round((x - left) * PER)
      if (!(most[at] > 0.8)) return false
      const line = top[at] - snow[at]
      if (was > line || now < line) return false
      const wide = Math.round((r * 2.5 + 3) * PER)
      for (let i = Math.max(0, at - wide); i <= Math.min(n - 1, at + wide); i++) if (most[i]) snow[i] = Math.min(most[i] * 1.12, snow[i] + r * 0.4 * ease(1 - Math.abs(i - at) / wide))
      return true
    },
    /** Clears the snow along a stroke from one point to the next, and throws up powder. */
    brush(x0: number, y0: number, x1: number, y1: number, still: boolean) {
      const size = Math.max(17, em * 0.17), push = Math.max(-190, Math.min(190, (x1 - x0) * 7)), lift = Math.max(-90, Math.min(40, (y1 - y0) * 4))
      const from = Math.floor((Math.min(x0, x1) - size - left) * PER), to = Math.ceil((Math.max(x0, x1) + size - left) * PER)
      let gone = false
      for (let i = Math.max(0, from); i <= Math.min(n - 1, to); i++) {
        if (snow[i] < TRACE) continue
        const x = left + i / PER, along = x1 === x0 ? 1 : Math.max(0, Math.min(1, (x - x0) / (x1 - x0))), y = y0 + (y1 - y0) * along
        const near = Math.hypot(x - (x0 + (x1 - x0) * along), (y - (top[i] - snow[i] / 2)) * 0.75) / size
        if (near >= 1) continue
        const rest = snow[i] * ease((near - 0.6) / 0.4)
        if (!still && Math.random() < (snow[i] - rest) * 0.035) loose(x, top[i] - snow[i] * Math.random(), push * between(0.2, 1) + between(-28, 28), lift - between(10, 70))
        snow[i] = rest
        bare[i] = 3.5
        gone = true
      }
      if (gone) for (const l of ledges) if (l.to >= from && l.from <= to) l.stale = true
      return gone
    },
    step(dt: number, t: number) {
      age += dt
      tick++
      for (const l of ledges) {
        l.due += dt
        // it builds up too slowly to see, so a few times a second is plenty
        if (tick % 10) continue
        // quick at first, so there is something to see, then at the pace of a real snowfall
        const grow = l.due / (age < 12 ? 6 : 17), slump = Math.min(0.45, l.due * 4)
        l.ready -= l.due
        for (let i = l.from; i < l.to; i++) {
          if (bare[i] > 0) bare[i] -= l.due
          else if (snow[i] < most[i]) snow[i] += (most[i] * 1.02 - snow[i]) * grow * rate[i]
        }
        // cut edges and fresh lumps slump into their neighbours
        let before = snow[l.from]
        for (let i = l.from + 1; i < l.to - 1; i++) {
          const here = snow[i], next = Math.min(most[i] * 1.12, here + (before + snow[i + 1] - here * 2) * slump)
          before = here
          snow[i] = next
        }
        l.due = 0
        l.stale = true
      }
      if ((untilSlip -= dt * (1 + Math.min(1.5, Math.abs(windAt(left + n / PER / 2, 0, t)) / 24))) < 0) { letGo(); untilSlip = rest * between(0.7, 1.3) }
      slips = slips.filter((s) => {
        s.time += dt
        s.ledge.stale = true
        const wide = s.to - s.from
        for (let i = s.from; i < s.to; i++) {
          // it goes from the open end inwards, not all at once
          const end = (s.way < 0 ? i - s.from : s.to - i) / wide, part = ease((s.time - end * 0.45) / 0.35) * (s.to - s.from < em * 0.3 * PER ? 1 : ease((1 - end) * 4))
          const lost = snow[i] * Math.min(1, part * dt * 9)
          snow[i] -= lost
          if (part > 0) bare[i] = 2.5
          s.owed += lost / PER
          if (s.owed > 1.6) { s.owed -= between(1.5, 4); loose(left + i / PER, top[i] + between(-1, lip[i]), s.way * between(-6, 40), between(-10, 50)) }
        }
        return s.time < 1.3
      })
      bits = bits.filter((b) => {
        // the finer it is, the sooner the air stops it and the wind takes it
        const drag = 1 - Math.exp(-dt * (6.5 - Math.min(4.5, b.r * 1.5)))
        b.vx += (windAt(b.x, b.y, t) * 0.9 - b.vx) * drag
        b.vy += (26 + b.r * 62 - b.vy) * drag
        b.x += b.vx * dt
        b.y += b.vy * dt
        return (b.age += dt) < b.life
      })
      if (bits.length) stale = true
    },
    /** Draws the ledges that changed, then the powder, and nothing at all when neither did. */
    draw(g: CanvasRenderingContext2D, width: number, height: number) {
      if (page.width !== g.canvas.width || page.height !== g.canvas.height) {
        page.width = g.canvas.width
        page.height = g.canvas.height
        pg.setTransform(page.width / width, 0, 0, page.height / height, 0, 0)
        for (const l of ledges) l.stale = true
      }
      const every = em > 60 ? 2 : 1
      for (const l of ledges) if (l.stale) {
        l.stale = false
        stale = true
        pg.clearRect(left + l.from / PER - 0.5, 0, (l.to - l.from) / PER + 1, height)
        for (let a = l.from; a < l.to; ) {
          if (snow[a] < TRACE) { a++; continue }
          let b = a + 1
          while (b < l.to && snow[b] >= TRACE) b++
          ledge(a, b, every)
          a = b
        }
      }
      if (!stale) return
      stale = bits.length > 0
      g.clearRect(0, 0, width, height)
      g.drawImage(page, 0, 0, width, height)
      for (const b of bits) {
        const over = face && b.x > left && b.x < left + n / PER ? ease((b.y - face[0] + 6) / 6) * ease((face[1] - b.y) / 6) : 0
        g.globalAlpha = Math.min(1, b.age * 9) * ease((b.life - b.age) / (b.life * 0.6)) * 0.95 * (1 - over * 0.85)
        const size = b.r * 1.5
        g.drawImage(bitArt, b.x - size, b.y - size, size * 2, size * 2)
      }
      g.globalAlpha = 1
    },
  }
}
