import { existsSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { after } from "@/lib/library"
import { costOf, DEFAULTS, modelFor, pickImage, SAME } from "@/lib/maker"
import { cropTo, dragCrop, matrixOf, NO_LOOK, paintMatrix, ratioOf, sidesTo } from "@/lib/picture"
import type { LibraryAsset, Models } from "@/lib/store"
import { DESIGNS, filmOf, inTab, pictureOf, promptOf, TABS } from "@/lib/designs"
import { nearestShape, placed, PLACES, plain } from "@/lib/places"
import { family } from "@/lib/viewer"

const models = {
  image: [
    { id: "plain", label: "Plain", vendor: "A", credits: 2, aspects: ["1:1", "16:9"] },
    { id: "able", label: "Able", vendor: "A", default: true, credits: 6, aspects: ["1:1", "16:9"], refs: 2, refCredits: 1, quality: "2K", qualities: [{ id: "1K", credits: 4 }, { id: "2K", credits: 6 }, { id: "4K", credits: 12 }] },
  ],
} as unknown as Models
const file = (id: string, more: Partial<LibraryAsset> = {}) => ({ id, kind: "image", url: id, name: id, prompt: "", source: "generated", createdAt: `2026-12-29T00:00:0${id}Z`, ...more }) as LibraryAsset

describe("what an image is made with", () => {
  it("costs what its quality and references cost, for each one made", () => {
    expect(pickImage(models, DEFAULTS)?.quality).toBe("2K")
    expect(costOf("image", models, { ...DEFAULTS, quality: "4K", count: 2 }, "a")).toBe(24)
    expect(costOf("image", models, { ...DEFAULTS, quality: "gone" }, "a", undefined, 5)).toBe(8)
  })

  it("sends only what the model takes", () => {
    const p = pickImage(models, { ...DEFAULTS, imageModel: "plain", quality: "4K", imageAspect: SAME }, 3)!
    expect([p.from, p.quality, p.aspect]).toEqual([0, undefined, "1:1"])
    expect(pickImage(models, { ...DEFAULTS, imageAspect: SAME }, 1)?.aspect).toBe(SAME)
  })

  it("moves to a model that can work from an image", () => {
    expect(modelFor(models.image, "plain", (m) => Boolean(m.refs))).toBe("able")
    expect(modelFor(models.image, "able", (m) => Boolean(m.refs))).toBe("able")
  })

  it("takes its shape from where it is going, the closest the model has", () => {
    expect(pickImage(models, { ...DEFAULTS, place: "thumbnail", imageAspect: SAME }, 1)?.aspect).toBe("16:9")
    expect(pickImage(models, { ...DEFAULTS, place: "reel" })?.aspect).toBe("1:1")
    expect(nearestShape(["1:1", "3:4", "9:16"], "4:5")).toBe("3:4")
  })

  it("keeps what the model is told out of the words shown", () => {
    for (const p of Object.values(PLACES)) expect(plain(placed("a red car", p))).toBe("a red car")
    expect(placed("a red car")).toBe("a red car")
  })

  it("has a full prompt for every card, and cards under every tab", () => {
    for (const t of TABS) expect(inTab(t).length).toBeGreaterThan(2)
    expect(new Set(DESIGNS.map((d) => d.id)).size).toBe(DESIGNS.length)
    for (const d of DESIGNS) if (d.place) expect(PLACES[d.place]).toBeDefined()
    for (const d of DESIGNS) for (const f of [pictureOf(d), filmOf(d)]) if (f) expect(existsSync(`public${f}`), f).toBe(true)
    const clay = DESIGNS.find((d) => d.id === "clay")!
    expect(promptOf(clay)).toMatch(/^A corgi/)
    expect(promptOf(clay, 1)).toMatch(/^The same image, as a handmade clay/)
  })
})

describe("edits in the browser", () => {
  it("adds only what a new shape needs", () => {
    expect(sidesTo(1000, 1000, 16 / 9)).toEqual({ left: 0.389, right: 0.389, top: 0, bottom: 0 })
    const s = sidesTo(1920, 1080, ratioOf("9:16"))
    expect(((1 + s.left + s.right) * 1920) / ((1 + s.top + s.bottom) * 1080)).toBeCloseTo(9 / 16, 2)
  })

  it("leaves a picture alone when nothing is adjusted", () => {
    const px = new Uint8ClampedArray([10, 120, 240, 255])
    paintMatrix(px, matrixOf(NO_LOOK))
    expect([...px]).toEqual([10, 120, 240, 255])
  })

  it("takes the colour out, and keeps see-through parts", () => {
    const px = new Uint8ClampedArray([200, 40, 90, 60])
    paintMatrix(px, matrixOf({ ...NO_LOOK, colour: -100 }))
    expect(px[0]).toBe(px[1])
    expect(px[1]).toBe(px[2])
    expect(px[3]).toBe(60)
  })

  it("keeps a crop inside the picture and in its shape", () => {
    expect(cropTo(1600, 900, 1).w).toBeCloseTo(0.5625)
    const half = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }
    expect(dragCrop(half, "all", 5, -5)).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 })
    const c = dragCrop(half, "se", 3, 0, 1)
    expect(c.w / c.h).toBeCloseTo(1)
    expect(c.x + c.w).toBeLessThanOrEqual(1)
    const n = dragCrop(half, "nw", 0.1, 0.1)
    expect([n.x + n.w, n.y + n.h]).toEqual([0.75, 0.75])
    expect(dragCrop(half, "se", -9, -9).w).toBeGreaterThan(0)
  })
})

describe("the Library", () => {
  const list = [file("3"), file("2"), file("1")]
  it("takes in what was added, changed and deleted", () => {
    const next = after(list, { added: [file("4"), file("3")], changed: [file("2", { name: "new" })], gone: ["1"] })
    expect(next.map((a) => a.name)).toEqual(["4", "3", "new"])
  })
  it("drops a file that no longer belongs", () => {
    expect(after(list, { changed: [file("2", { folder: "x" })] }, (a) => !a.folder).map((a) => a.id)).toEqual(["3", "1"])
  })
  it("finds every version of an image, the first one first", () => {
    const all = [file("4", { from: "2" }), file("3"), file("2", { from: "1" }), file("1")]
    for (const id of ["1", "2", "4"]) expect(family(all.find((a) => a.id === id)!, all).map((a) => a.id)).toEqual(["1", "2", "4"])
    expect(family(file("5", { from: "5" }), []).map((a) => a.id)).toEqual(["5"])
  })
})
