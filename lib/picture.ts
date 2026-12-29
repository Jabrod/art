"use client"

/** The arithmetic of a picture's edits, and the ones done here in the browser. */

export interface Sides { top: number; right: number; bottom: number; left: number }
export interface Rect { x: number; y: number; w: number; h: number }

/** "16:9" as a number. */
export const ratioOf = (aspect: string) => {
  const [w, h] = aspect.split(":").map(Number)
  return w > 0 && h > 0 ? w / h : 1
}

/** What to add around a picture so its frame has this shape, the picture `zoom` times smaller in it. */
export function sidesTo(width: number, height: number, ratio: number, zoom = 1): Sides {
  const now = width / height
  const w = (ratio > now ? ratio / now : 1) * zoom
  const h = (ratio > now ? 1 : now / ratio) * zoom
  const x = Math.min(2, (w - 1) / 2)
  const y = Math.min(2, (h - 1) / 2)
  const r = (n: number) => Math.round(n * 1000) / 1000
  return { left: r(x), right: r(x), top: r(y), bottom: r(y) }
}

export interface Look { light: number; contrast: number; colour: number; warmth: number }
export const NO_LOOK: Look = { light: 0, contrast: 0, colour: 0, warmth: 0 }

/** The look as one colour matrix, rows of r g b + offset (0 to 1): the preview and the saved file use the same one. Each setting is -100 to 100. */
export function matrixOf({ light, contrast, colour, warmth }: Look): number[][] {
  const c = contrast > 0 ? 1 + contrast / 100 : 1 + contrast / 200
  const s = 1 + colour / 100
  const l = 1 + light / 200
  const w = warmth / 500
  const luma = [0.2126, 0.7152, 0.0722]
  return [1 + w, 1, 1 - w].map((tint, row) => [...luma.map((k, col) => (k * (1 - s) + (row === col ? s : 0)) * c * l * tint), 0.5 * (1 - c)])
}

export function paintMatrix(data: Uint8ClampedArray, m: number[][]) {
  const [r, g, b] = m
  for (let i = 0; i < data.length; i += 4) {
    const x = data[i], y = data[i + 1], z = data[i + 2]
    data[i] = r[0] * x + r[1] * y + r[2] * z + r[3] * 255
    data[i + 1] = g[0] * x + g[1] * y + g[2] * z + g[3] * 255
    data[i + 2] = b[0] * x + b[1] * y + b[2] * z + b[3] * 255
  }
}

/** The biggest crop of this shape in the middle of a picture. No ratio: the whole of it. */
export function cropTo(width: number, height: number, ratio?: number): Rect {
  if (!ratio) return { x: 0, y: 0, w: 1, h: 1 }
  const now = width / height
  const w = Math.min(1, ratio / now)
  const h = Math.min(1, now / ratio)
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h }
}

const LEAST = 0.05
/**
 * A crop after one of its corners ("nw" "ne" "sw" "se") or the whole of it ("all") was dragged by dx, dy.
 * `ratio` is the shape to keep, in parts of this picture (its own ratio already divided out).
 */
export function dragCrop(from: Rect, corner: string, dx: number, dy: number, ratio?: number): Rect {
  const hold = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
  if (corner === "all") return { ...from, x: hold(from.x + dx, 0, 1 - from.w), y: hold(from.y + dy, 0, 1 - from.h) }
  const west = corner.includes("w")
  const north = corner.includes("n")
  // the corner across from the one in the hand stays where it is
  const x0 = west ? from.x + from.w : from.x
  const y0 = north ? from.y + from.h : from.y
  const roomX = west ? x0 : 1 - x0
  const roomY = north ? y0 : 1 - y0
  let w = hold(from.w + (west ? -dx : dx), LEAST, roomX)
  let h = hold(from.h + (north ? -dy : dy), LEAST, roomY)
  if (ratio) {
    w = Math.min(Math.max(w, h * ratio), roomX, roomY * ratio)
    h = w / ratio
  }
  return { x: west ? x0 - w : x0, y: north ? y0 - h : y0, w, h }
}

export async function bitmapOf(url: string) {
  const answer = await fetch(url)
  if (!answer.ok) throw new Error("That image couldn't be opened. Try again.")
  return createImageBitmap(await answer.blob())
}

/** A picture turned by quarter turns and flipped, at most `side` long. */
export function turned(pic: ImageBitmap, turn: number, flip: boolean, side = Infinity) {
  const k = Math.min(1, side / Math.max(pic.width, pic.height))
  const w = Math.round(pic.width * k)
  const h = Math.round(pic.height * k)
  const canvas = document.createElement("canvas")
  canvas.width = turn % 2 ? h : w
  canvas.height = turn % 2 ? w : h
  const c = canvas.getContext("2d")!
  c.translate(canvas.width / 2, canvas.height / 2)
  if (flip) c.scale(-1, 1)
  c.rotate((turn * Math.PI) / 2)
  c.drawImage(pic, -w / 2, -h / 2, w, h)
  return canvas
}

export const blobOf = (canvas: HTMLCanvasElement, type = "image/png", quality?: number) =>
  new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("That image couldn't be saved. Try again."))), type, quality))

/** The finished picture: turned, cropped, and with its look. */
export async function finish(pic: ImageBitmap, { turn, flip, crop, look }: { turn: number; flip: boolean; crop: Rect; look: Look }, mime: string) {
  const whole = turned(pic, turn, flip)
  const out = document.createElement("canvas")
  out.width = Math.max(1, Math.round(crop.w * whole.width))
  out.height = Math.max(1, Math.round(crop.h * whole.height))
  const c = out.getContext("2d", { willReadFrequently: true })!
  c.drawImage(whole, -Math.round(crop.x * whole.width), -Math.round(crop.y * whole.height))
  if (Object.values(look).some(Boolean)) {
    const d = c.getImageData(0, 0, out.width, out.height)
    paintMatrix(d.data, matrixOf(look))
    c.putImageData(d, 0, 0)
  }
  const type = mime === "image/jpeg" ? "image/jpeg" : "image/png"
  return { blob: await blobOf(out, type, 0.95), type, width: out.width, height: out.height }
}

/** Exactly this size, from the middle of the picture: what doesn't fit is cut off. */
export async function resized(pic: ImageBitmap, width: number, height: number, mime: string) {
  const by = Math.max(width / pic.width, height / pic.height)
  const out = document.createElement("canvas")
  out.width = width
  out.height = height
  const c = out.getContext("2d")!
  c.imageSmoothingQuality = "high"
  // halved until it is close, or thin lines break up
  let from: CanvasImageSource & { width: number; height: number } = pic
  for (let left = by; left < 0.5; left *= 2) {
    const half = document.createElement("canvas")
    half.width = Math.ceil(from.width / 2)
    half.height = Math.ceil(from.height / 2)
    const h = half.getContext("2d")!
    h.imageSmoothingQuality = "high"
    h.drawImage(from, 0, 0, half.width, half.height)
    from = half
  }
  c.drawImage(from, (width - pic.width * by) / 2, (height - pic.height * by) / 2, pic.width * by, pic.height * by)
  const type = mime === "image/jpeg" ? "image/jpeg" : "image/png"
  return { blob: await blobOf(out, type, 0.95), type }
}

/** A frame of a clip as a file: where it is now, or its last. */
export async function frameOf(url: string, at: number | "last"): Promise<File> {
  const v = document.createElement("video")
  v.crossOrigin = "anonymous"
  v.muted = true
  v.playsInline = true
  v.preload = "auto"
  v.src = url
  const wait = (event: string) =>
    new Promise<void>((ok, no) => {
      v.addEventListener(event, () => ok(), { once: true })
      v.addEventListener("error", () => no(new Error("That clip couldn't be opened. Try again.")), { once: true })
      setTimeout(() => no(new Error("That clip took too long to open. Try again.")), 30_000)
    })
  await wait("loadeddata")
  const to = at === "last" ? Math.max(0, v.duration - 0.04) : at
  if (Math.abs(v.currentTime - to) > 0.001) {
    const there = wait("seeked")
    v.currentTime = to
    await there
  }
  const canvas = document.createElement("canvas")
  canvas.width = v.videoWidth
  canvas.height = v.videoHeight
  canvas.getContext("2d")!.drawImage(v, 0, 0)
  const file = new File([await blobOf(canvas, "image/jpeg", 0.95)], "frame.jpg", { type: "image/jpeg" })
  v.removeAttribute("src")
  v.load()
  return file
}

/** Copies a picture as PNG, the one kind every app can paste. Call it straight from a click. */
export async function copyPicture(url: string) {
  const png = bitmapOf(url).then((pic) => blobOf(turned(pic, 0, false, 4096)))
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png })])
}
