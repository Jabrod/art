/** What is drawn on a picture: strokes, arrows, boxes, words and numbered comments. Places are parts of its width and height; sizes, parts of its longer side. */
export type Spot = [x: number, y: number]
export type Mark =
  | { kind: "pen" | "arrow" | "box"; color: string; size: number; points: Spot[] }
  | { kind: "text"; color: string; size: number; at: Spot; text: string }
  | { kind: "pin"; at: Spot; text: string }

export const INKS = ["#ff6a3d", "#ffffff", "#000000", "#5aa9ff", "#ffd23f", "#2fbf71"]
/** Black or white, whichever reads on it. */
export const over = (ink: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16))
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#000000" : "#ffffff"
}

/** The three points of an arrow's head. */
export function headOf([ax, ay]: Spot, [bx, by]: Spot, long: number): Spot[] {
  const turn = Math.atan2(by - ay, bx - ax)
  return [-0.5, 0.5].map((off) => [bx - long * Math.cos(turn + off), by - long * Math.sin(turn + off)] as Spot).toSpliced(1, 0, [bx, by])
}

const LINE = 1.25
/** The box around words, in pixels. */
export function textBox(c: CanvasRenderingContext2D, m: Extract<Mark, { kind: "text" }>, font: string) {
  const { width: w, height: h } = c.canvas
  const px = m.size * Math.max(w, h)
  c.font = `600 ${px}px ${font}`
  const lines = m.text.split("\n")
  return { x: m.at[0] * w, y: m.at[1] * h, w: Math.max(...lines.map((l) => c.measureText(l).width)), h: lines.length * px * LINE, px, lines }
}

export function drawMarks(c: CanvasRenderingContext2D, marks: Mark[], font: string) {
  const { width: w, height: h } = c.canvas
  const long = Math.max(w, h)
  let pins = 0
  for (const m of marks) {
    c.save()
    c.lineCap = c.lineJoin = "round"
    if (m.kind === "pin") {
      const r = long * 0.018
      const [x, y] = [m.at[0] * w, m.at[1] * h]
      c.beginPath()
      c.arc(x, y, r, 0, 7)
      c.fillStyle = INKS[0]
      c.strokeStyle = "#ffffff"
      c.lineWidth = r * 0.18
      c.fill()
      c.stroke()
      c.fillStyle = "#000000"
      c.font = `700 ${r * 1.15}px ${font}`
      c.textAlign = "center"
      c.textBaseline = "middle"
      c.fillText(String(++pins), x, y + r * 0.06)
    } else if (m.kind === "text") {
      const b = textBox(c, m, font)
      c.fillStyle = m.color
      c.textBaseline = "middle"
      b.lines.forEach((l, i) => c.fillText(l, b.x, b.y + b.px * LINE * (i + 0.5)))
    } else {
      const at = m.points.map(([x, y]) => [x * w, y * h] as Spot)
      const [a, z] = [at[0], at[at.length - 1]]
      c.strokeStyle = c.fillStyle = m.color
      c.lineWidth = m.size * long
      c.beginPath()
      if (m.kind === "box") c.rect(Math.min(a[0], z[0]), Math.min(a[1], z[1]), Math.abs(z[0] - a[0]), Math.abs(z[1] - a[1]))
      else if (at.length === 1) {
        c.arc(a[0], a[1], c.lineWidth / 2, 0, 7)
        c.fill()
      } else if (m.kind === "arrow") {
        c.moveTo(...a)
        c.lineTo(...z)
        const [l, tip, r] = headOf(a, z, c.lineWidth * 4.5)
        c.moveTo(...l)
        c.lineTo(...tip)
        c.lineTo(...r)
      } else {
        c.moveTo(...a)
        for (const p of at.slice(1)) c.lineTo(...p)
      }
      if (at.length > 1 || m.kind === "box") c.stroke()
    }
    c.restore()
  }
}

/** The comments as one numbered instruction, as the dots are numbered. */
export const commentsOf = (marks: Mark[]) =>
  marks.flatMap((m) => (m.kind === "pin" ? [m.text.trim()] : [])).map((t, i) => `${i + 1}. ${t}`).join("\n")
