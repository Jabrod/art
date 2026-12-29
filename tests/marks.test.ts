import { describe, expect, it } from "vitest"
import { commentsOf, drawMarks, headOf, over, type Mark } from "@/lib/marks"

const page = (width: number, height: number) => {
  const calls: string[] = []
  const c = new Proxy({ canvas: { width, height }, measureText: (t: string) => ({ width: t.length * 10 }) } as Record<string, unknown>, {
    get: (o, k: string) => o[k] ?? ((...a: unknown[]) => calls.push(`${k} ${a.map((n) => (typeof n === "number" ? Math.round(n) : n)).join(" ")}`)),
    set: (o, k: string, v) => ((o[k] = v), true),
  })
  return { c: c as unknown as CanvasRenderingContext2D, calls }
}

describe("marks on a picture", () => {
  it("numbers the comments as the dots are numbered, whatever else was drawn", () => {
    const marks: Mark[] = [
      { kind: "pin", at: [0.1, 0.1], text: " A red door " },
      { kind: "box", color: "#ffffff", size: 0.01, points: [[0, 0], [1, 1]] },
      { kind: "pin", at: [0.5, 0.5], text: "No car" },
    ]
    expect(commentsOf(marks)).toBe("1. A red door\n2. No car")
    const { c, calls } = page(1000, 500)
    drawMarks(c, marks, "sans")
    expect(calls.filter((x) => x.startsWith("fillText"))).toEqual(["fillText 1 100 51", "fillText 2 500 251"])
  })
  it("draws a box the same whichever corner it was drawn from", () => {
    const a = page(200, 100)
    const b = page(200, 100)
    drawMarks(a.c, [{ kind: "box", color: "#000000", size: 0.01, points: [[0.1, 0.2], [0.6, 0.7]] }], "sans")
    drawMarks(b.c, [{ kind: "box", color: "#000000", size: 0.01, points: [[0.6, 0.7], [0.1, 0.2]] }], "sans")
    expect(a.calls).toEqual(b.calls)
    expect(a.calls).toContain("rect 20 20 100 50")
  })
  it("points an arrow at its end", () => {
    const [left, tip, right] = headOf([0, 0], [100, 0], 20)
    expect(tip).toEqual([100, 0])
    expect(left[0]).toBeLessThan(100)
    expect(left[1]).toBeCloseTo(-right[1])
  })
  it("writes on a colour in one that reads", () => {
    expect(over("#ffffff")).toBe("#000000")
    expect(over("#000000")).toBe("#ffffff")
  })
})
