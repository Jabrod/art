import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { windAt } from "@/lib/snow-sky"
import { isWinter } from "@/lib/winter"

describe("the winter look", () => {
  it("comes on 15 December and goes after 10 January, every year", () => {
    const on = (y: number, m: number, d: number, h = 12) => isWinter(new Date(y, m - 1, d, h))
    for (const y of [2026, 2027, 2031]) {
      expect([on(y, 12, 14, 23), on(y, 12, 15, 0), on(y, 12, 31), on(y, 1, 1), on(y, 1, 10, 23), on(y, 1, 11, 0)]).toEqual([false, true, true, true, true, false])
      for (let m = 2; m <= 11; m++) expect(on(y, m, 20)).toBe(false)
    }
  })

  it("has a light wind", () => {
    for (let t = 0; t < 600; t += 7) expect(Math.abs(windAt(t, 300, t))).toBeLessThan(60)
  })

  it("keeps every snow canvas under prompts, controls and pictures", () => {
    const read = (f: string) => fs.readFileSync(path.resolve(__dirname, "..", f), "utf8")
    const canvases = read("components/studio/StageSnow.tsx").match(/<canvas[^>]*>/g)!
    expect(canvases).toHaveLength(4)
    for (const c of canvases) expect(c).not.toMatch(/z-\[(?!1\])/)
    expect(read("components/chat/Composer.tsx")).toContain("vt-composer relative z-[3]")
  })
})
