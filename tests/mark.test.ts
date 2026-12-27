import { expect, test } from "vitest"
import { markPath } from "@/lib/mark"

const sides = (d: string) => d.split("M").length - 2

test("at rest it is the logo: a top and three sides", () => {
  const d = markPath(0)
  expect(sides(d)).toBe(3)
  expect(d.startsWith("M64.00 17.50L48.75 31.76L18.25 31.76L3.00 17.50")).toBe(true)
})

test("as it turns, it stays in its frame and only shows the sides in front", () => {
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    const d = markPath(a)
    expect([2, 3]).toContain(sides(d))
    for (const [x, y] of d.split(/[MLZ]/).filter(Boolean).map((p) => p.split(" ").map(Number))) {
      expect(x).toBeGreaterThanOrEqual(3)
      expect(x).toBeLessThanOrEqual(64)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(72)
    }
  }
})
