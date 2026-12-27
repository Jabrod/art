/**
 * The falling snow for the winter look (components/studio/StageSnow.tsx draws it, lib/snow-bank.ts is the settled part).
 * The same file as in the jabrod.com repo, but for this comment: change both together.
 *
 * Every flake has a depth. Far ones are small, dim and slow; those near the middle are sharp; the few right by the
 * viewer are large, faint and out of focus. The far and middle ones are drawn on a canvas behind the page's words,
 * so they never make text harder to read, and only the large faint ones pass in front.
 *
 * They share one wind, which rises and dies away and crosses the window as it goes. Each flake leans into it at its
 * own pace and sways on its way down. All movement is per second, not per frame, so it looks the same on any screen.
 */

type Kind = { r: number; alpha: number; fall: number; sway: number; wind: number; lag: number; scroll: number; near: boolean; lands: boolean; art: HTMLCanvasElement[]; at: number[]; row: number; size: number }
export type Flake = { kind: Kind; art: number; x: number; y: number; vx: number; px: number; py: number; phase: number; turn: number; spin: number; roll: number; pace: number; sway: number; glow: number }
type Layer = { el: HTMLCanvasElement; g: CanvasRenderingContext2D; k: number }

const TAU = Math.PI * 2
const between = (a: number, b: number) => a + Math.random() * (b - a)

/** Depths behind the words, with how common each is, then the depths in front of them. */
const BACK = [[0, 9], [0.12, 9], [0.24, 8], [0.36, 7], [0.5, 6], [0.64, 4.5], [0.8, 3], [0.95, 1.5]]
const FRONT = [[1, 4], [1.4, 3], [2, 1.6]]

/** One flake, drawn once: a small clump of soft blobs. `soft` runs from 0, sharp, to 1, fully out of focus. */
function drawFlake(r: number, soft: number, k: number) {
  const half = Math.ceil((r * 1.35 + 1) * k), art = document.createElement("canvas")
  art.width = art.height = half * 2
  const g = art.getContext("2d")
  if (!g) return art
  g.translate(half, half)
  g.scale(k, k)
  // out of focus, or too small to show a shape, it is a plain round blur
  const lobes = soft > 0.75 || r < 1.4 ? 1 : 6, lean = Math.random() * TAU
  for (let i = 0; i < lobes; i++) {
    const a = lean + (i / lobes) * TAU + between(-0.3, 0.3), off = lobes === 1 ? 0 : r * between(0.22, 0.42), size = lobes === 1 ? r * 1.35 : r * between(0.78, 0.98)
    const x = Math.cos(a) * off, y = Math.sin(a) * off, fill = g.createRadialGradient(x, y, 0, x, y, size)
    // full in the middle, then a smooth fall to nothing that starts sooner the softer it is
    const core = 0.55 * (1 - soft)
    for (let s = 0; s <= 8; s++) { const t = s / 8; fill.addColorStop(core + (1 - core) * t, `rgba(255,255,255,${(0.5 + 0.5 * Math.cos(t * Math.PI)).toFixed(3)})`) }
    g.fillStyle = fill
    g.beginPath()
    g.arc(x, y, size, 0, TAU)
    g.fill()
  }
  return art
}

/** The wind at a place and moment, in pixels a second: a light breeze, and gusts that travel across. */
export const windAt = (x: number, y: number, t: number) =>
  7 + 10 * Math.sin(t * 0.13 + 1) + 24 * Math.max(0, Math.sin(t * 0.21)) * Math.sin(t * 0.5 - x * 0.0024 + y * 0.0011) + 6 * Math.sin(t * 0.83 - x * 0.005 + 2)

export function createSky(back: HTMLCanvasElement, front: HTMLCanvasElement) {
  const bg = back.getContext("2d"), fg = front.getContext("2d")
  if (!bg || !fg) return null
  const far: Layer = { el: back, g: bg, k: 1 }, near: Layer = { el: front, g: fg, k: 1 }
  let w = 0, h = 0, flakes: Flake[] = [], eased = 0, spread = Math.random(), shown = 0, farArt: CanvasImageSource | null = null, nearArt: CanvasImageSource | null = null

  const kindAt = (depth: number, isNear: boolean, k: number): Kind => {
    const r = isNear ? 1 + depth * 7.5 : 1 + depth ** 1.3 * (w < 768 ? 3.6 : 4.4)
    const soft = isNear ? 1 : Math.min(1, 0.4 + Math.abs(depth - 0.65) * 0.8)
    const art = Array.from({ length: isNear || r < 1.4 ? 1 : 6 }, () => drawFlake(r, soft, k))
    return {
      r, art, at: [], row: 0, size: art[0].width / k, near: isNear, lands: !isNear && depth > 0.15,
      alpha: isNear ? 0.36 - depth * 0.1 : 0.5 + depth * 0.5,
      fall: isNear ? 62 + depth * 34 : 17 + depth * 48,
      sway: isNear ? 20 : 4 + depth * 15,
      wind: isNear ? 1.3 + depth * 0.4 : 0.35 + depth,
      lag: isNear ? 0.8 : 2.4 - depth * 1.3,
      scroll: isNear ? 0.62 + depth * 0.1 : 0.06 + depth * 0.4,
    }
  }
  /** All of a layer's flakes on one sheet: the browser draws hundreds from one picture far faster than from many. */
  const sheet = (kinds: Kind[]) => {
    const page = document.createElement("canvas"), g = page.getContext("2d")
    page.width = Math.max(...kinds.map((kind) => kind.art.reduce((sum, a) => sum + a.width + 2, 0)))
    page.height = kinds.reduce((sum, kind) => sum + kind.art[0].height + 2, 0)
    let y = 1
    for (const kind of kinds) {
      let x = 1
      kind.row = y
      for (const a of kind.art) { g?.drawImage(a, x, y); kind.at.push(x); x += a.width + 2 }
      y += kind.art[0].height + 2
    }
    return page
  }
  /** Even across the width, so there are no bald patches, without looking like a pattern. */
  const across = () => { spread = (spread + 0.618034) % 1; return ((spread + between(-0.04, 0.04) + 1) % 1) * w }
  const flake = (kind: Kind): Flake => ({
    kind, art: Math.floor(Math.random() * kind.art.length), x: across(), y: Math.random() * h, vx: 0, px: 0, py: 0,
    phase: Math.random() * TAU, turn: between(0.55, 1.25), spin: Math.random() * TAU, roll: between(0.8, 2.2),
    pace: between(0.82, 1.2), sway: kind.sway * between(0.5, 1.2), glow: between(0.82, 1),
  })
  const pick = (depths: number[][], kinds: Kind[]) => {
    let at = Math.random() * depths.reduce((sum, d) => sum + d[1], 0), i = 0
    while (i < depths.length - 1 && (at -= depths[i][1]) > 0) i++
    return kinds[i]
  }
  const again = (f: Flake) => { f.x = across(); f.y = -f.kind.size; f.px = f.py = 0 }

  return {
    resize(width: number, height: number, ratio: number, scroll: number) {
      eased = scroll
      // the large flakes are all blur, so their canvas needs no extra pixels
      const sharp = Math.min(ratio, width < 768 ? 2 : 1.5)
      if (width === w && height === h && far.k === sharp) return
      w = width
      h = height
      for (const [layer, k] of [[far, sharp], [near, 1]] as const) {
        layer.k = k
        layer.el.width = Math.round(w * k)
        layer.el.height = Math.round(h * k)
      }
      const behind = BACK.map(([d]) => kindAt(d, false, sharp)), before = FRONT.map(([d]) => kindAt(d, true, 1))
      const [a, b] = [sheet(behind), sheet(before)]
      farArt = a
      nearArt = b
      // a finished bitmap is quicker to draw from than a canvas, which might still change
      createImageBitmap(a).then((done) => { if (farArt === a) farArt = done }, () => {})
      createImageBitmap(b).then((done) => { if (nearArt === b) nearArt = done }, () => {})
      const many = Math.round(Math.max(40, Math.min(130, (w * h) / 11000)))
      flakes = [...Array.from({ length: many }, () => flake(pick(BACK, behind))), ...Array.from({ length: Math.round(many * 0.03) }, () => flake(pick(FRONT, before)))]
    },
    /** Moves everything on by `dt` seconds. `lands` says whether a flake has come to rest, given where it just was. */
    step(dt: number, t: number, scroll: number, lands: (x: number, was: number, now: number, r: number) => boolean) {
      // the flakes follow the page a moment late, as things that hang in the air would
      const moved = (scroll - eased) * (1 - Math.exp(-dt * 11))
      eased += moved
      shown = Math.min(1, shown + dt / 1.8)
      const settle = Math.exp(-dt * 1.7)
      for (const f of flakes) {
        const { kind } = f, was = f.y
        f.phase += f.turn * dt
        f.spin += f.roll * dt
        f.vx += (windAt(f.x, f.y, t) * kind.wind - f.vx) * (1 - Math.exp(-dt * kind.lag))
        f.px *= settle
        f.py *= settle
        f.x += (f.vx + f.px + Math.cos(f.phase) * f.sway * f.turn) * dt
        // it slips a little faster through the middle of each sway and hangs at the ends
        const drop = (kind.fall * f.pace * (1 + 0.2 * Math.cos(f.phase * 2)) + f.py) * dt
        f.y += drop - moved * kind.scroll
        if (kind.lands && drop > 0 && lands(f.x, was, was + drop, kind.r)) { again(f); continue }
        const edge = kind.size, tall = h + edge * 2, wide = w + edge * 2
        // what leaves at one side returns at the other by as much as it overshot, so a long jump down the page
        // leaves the snow as evenly spread as before
        if (f.y > h + edge || f.y < -edge) { f.y = ((((f.y + edge) % tall) + tall) % tall) - edge; f.x = across() }
        if (f.x > w + edge || f.x < -edge) f.x = ((((f.x + edge) % wide) + wide) % wide) - edge
      }
    },
    /** The air a moving cursor pushes along; nearer flakes feel it more. */
    stir(x: number, y: number, dx: number, dy: number) {
      const reach = 130
      for (const f of flakes) {
        const d = Math.hypot(f.x - x, f.y - y)
        if (d > reach) continue
        const push = (1 - d / reach) ** 2 * (0.5 + f.kind.wind * 0.8)
        f.px = Math.max(-150, Math.min(150, f.px + dx * push))
        f.py = Math.max(-90, Math.min(90, f.py + dy * push * 0.6))
      }
    },
    draw() {
      if (!farArt || !nearArt) return
      for (const { g, k } of [far, near]) { g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h) }
      // past the first screen the words are small and grey, so the snow behind them quietens down
      const calm = shown * (1 - 0.5 * Math.min(1, eased / (h * 0.7)))
      for (const f of flakes) {
        const { kind } = f, g = kind.near ? fg : bg
        // turning over as it falls: a little narrower and dimmer edge on
        const face = Math.cos(f.spin), wide = kind.size * (kind.near ? 1 : 0.93 + 0.07 * face)
        g.globalAlpha = kind.alpha * f.glow * (0.94 + 0.06 * face) * calm
        const cut = kind.art[0].width
        g.drawImage(kind.near ? nearArt : farArt, kind.at[f.art], kind.row, cut, cut, f.x - wide / 2, f.y - kind.size / 2, wide, kind.size)
      }
      bg.globalAlpha = fg.globalAlpha = 1
    },
  }
}
