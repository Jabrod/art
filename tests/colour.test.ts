import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { KIND_COLOR } from "@/lib/nodes"

const css = fs.readFileSync(path.resolve(__dirname, "../app/globals.css"), "utf8")
const token = (name: string) => {
  const v = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`).exec(css)?.[1]
  if (!v) throw new Error(`no --color-${name}`)
  return v
}
const alpha = (name: string) => Number(new RegExp(`--${name}: rgb\\(255 255 255 / ([\\d.]+)\\)`).exec(css)?.[1])

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const over = (top: number[], a: number, under: number[]) => top.map((v, i) => v * a + under[i] * (1 - a))
const light = (c: number[]) => {
  const [r, g, b] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const surfaces = ["paper", "paper-2", "paper-3"]

describe("colour pairings meet WCAG AA", () => {
  it.each(surfaces)("type and accents on %s", (s) => {
    const under = rgb(token(s))
    for (const c of ["ink", "act", "blue", "sky"]) expect(contrast(rgb(token(c)), under), c).toBeGreaterThanOrEqual(4.5)
    for (const c of ["muted", "faint"]) expect(contrast(over([255, 255, 255], alpha(c), under), under), c).toBeGreaterThanOrEqual(4.5)
  })

  it("dark type on every accent", () => {
    for (const c of ["ink", "act", "act-hi", "blue", "sky"]) expect(contrast(rgb(token("on")), rgb(token(c))), c).toBeGreaterThanOrEqual(4.5)
  })

  it("blue type on its own tint", () => {
    for (const s of surfaces) expect(contrast(rgb(token("blue")), over(rgb(token("blue")), 0.15, rgb(token(s)))), s).toBeGreaterThanOrEqual(4.5)
  })
})

it("boards use the same colours as the page", () => {
  expect(KIND_COLOR.image).toBe(token("act"))
  expect(KIND_COLOR.video).toBe(token("blue"))
  expect(KIND_COLOR.audio).toBe(token("sky"))
})
