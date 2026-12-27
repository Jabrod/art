import { describe, expect, it } from "vitest"
import { artifactsIn, htmlPreview, importsOf } from "@/lib/artifacts"
import { DEFAULTS, costOf, isPaid, pickChat, pickImage, pickVideo, videoLocked, videoModelChange } from "@/lib/maker"
import { revive, type Making } from "@/lib/making"
import { letters } from "@/lib/motion"
import type { Models } from "@/lib/store"
import { findModels, modelRows } from "@/components/ui/ModelPicker"

const models = {
  chat: [
    { id: "a/one", label: "One", vendor: "Alpha", tier: "smart", default: true, efforts: ["low", "high"], effort: "high", thinking: "always" },
    { id: "b/two", label: "Two", vendor: "Beta", tier: "fast" },
    { id: "c/three", label: "Three", vendor: "Beta", tier: "fast", efforts: ["low", "max"], thinking: "on" },
  ],
  image: [{ id: "img", label: "Img", vendor: "Beta", credits: 2, aspects: ["16:9", "1:1"] }],
  video: [{ id: "vid", label: "Vid", vendor: "Alpha", durations: [4, 8], aspects: ["16:9"], resolutions: ["720p", "1080p"], audio: true, creditsPerSecond: { "720p": 1, "1080p": 2 }, audioCreditsPerSecond: { "1080p": 3 } }],
  voice: [],
} as unknown as Models

describe("what the composer sends", () => {
  it("gives effort and thinking only to models that have them", () => {
    expect(pickChat(models.chat[0], DEFAULTS)).toEqual({ effort: "high" })
    expect(pickChat(models.chat[0], { ...DEFAULTS, chat: { "a/one": { effort: "low", thinking: false } } })).toEqual({ effort: "low" })
    expect(pickChat(models.chat[1], { ...DEFAULTS, chat: { "b/two": { effort: "low", thinking: true } } })).toEqual({})
    expect(pickChat(models.chat[0], { ...DEFAULTS, chat: { "a/one": { effort: "gone" } } }).effort).toBe("high")
  })

  it("sends no effort while thinking is off, and none it wasn't told", () => {
    const three = models.chat[2]
    expect(pickChat(three, DEFAULTS)).toEqual({ thinking: true, effort: undefined })
    expect(pickChat(three, { ...DEFAULTS, chat: { "c/three": { effort: "max" } } })).toEqual({ thinking: true, effort: "max" })
    expect(pickChat(three, { ...DEFAULTS, chat: { "c/three": { effort: "max", thinking: false } } })).toEqual({ thinking: false })
  })

  it("fits the usual clip length to the credits left, and keeps a chosen one", () => {
    // like Kling 3.0: 16.8 credits a second, so 5 s is over a Free month
    const kling = { ...models, video: [{ ...models.video[0], id: "k", durations: [3, 4, 5, 10], creditsPerSecond: { "720p": 16.8 }, resolutions: ["720p"], audio: false }, models.video[0]] } as Models
    expect(pickVideo(kling, DEFAULTS, 500)).toMatchObject({ seconds: 5 })
    expect(pickVideo(kling, DEFAULTS, 80)).toMatchObject({ seconds: 4 })
    expect(pickVideo(kling, DEFAULTS, 10)).toMatchObject({ seconds: 3 })
    expect(pickVideo(kling, { ...DEFAULTS, seconds: 10 }, 80)).toMatchObject({ seconds: 10 })
    expect(videoModelChange(kling, { ...DEFAULTS, seconds: 10 }, "k", 80)).toEqual({ videoModel: "k", seconds: 0 })
    expect(videoModelChange(kling, { ...DEFAULTS, seconds: 8 }, "vid", 80)).toEqual({ videoModel: "vid" })
  })

  it("falls back to options the model really has", () => {
    expect(pickImage(models, { ...DEFAULTS, imageModel: "gone", imageAspect: "9:16" })).toMatchObject({ model: { id: "img" }, aspect: "16:9" })
    expect(pickVideo(models, { ...DEFAULTS, sound: true })).toMatchObject({ seconds: 4, resolution: "1080p", sound: true })
    expect(pickImage(null, DEFAULTS)).toBeUndefined()
  })

  it("prices what it will make", () => {
    expect(costOf("image", models, { ...DEFAULTS, count: 3 }, "x")).toBe(6)
    expect(costOf("video", models, { ...DEFAULTS, seconds: 8 }, "x")).toBe(8)
    expect(costOf("chat", models, DEFAULTS, "x")).toBeUndefined()
  })
})

describe("access follows the server", () => {
  it("locks video only when the server says so", () => {
    expect(videoLocked({ video: false })).toBe(true)
    expect(videoLocked({ video: true })).toBe(false)
    expect(videoLocked(undefined)).toBe(false)
  })
  it("a Free account with video is still Free", () => {
    expect(isPaid({ plan: "Free", pro: true })).toBe(false)
    expect(isPaid({ plan: "Plus", pro: true })).toBe(true)
  })
})

describe("finding a model", () => {
  const rows = modelRows(models, "chat")
  it("looks at the name and the maker", () => {
    expect(findModels(rows, "alpha").map((r) => r.id)).toEqual(["a/one"])
    expect(findModels(rows, " TWO beta ").map((r) => r.id)).toEqual(["b/two"])
    expect(findModels(rows, "")).toHaveLength(rows.length)
    expect(findModels(rows, "zzz")).toEqual([])
  })
})

describe("artifacts", () => {
  const page = '```html\n<!doctype html>\n<title>Bakery</title>\n<link rel="stylesheet" href="style.css">\n<h1>Hi</h1>\n<script src="app.js"></script>\n```\n'
  const parts = "```css\nh1 { color: red }\n```\n```js\n" + Array.from({ length: 7 }, (_, i) => `const a${i} = ${i}`).join("\n") + "\n```\n"

  it("puts a page together with its own files, however short", () => {
    const [a, script] = artifactsIn("m", page + parts)
    expect(a.title).toBe("Bakery")
    expect(script.view).toBeUndefined()
    const doc = htmlPreview(a.code, a.parts)
    expect(doc).toContain("h1 { color: red }")
    expect(doc).toContain("const a6 = 6")
    expect(doc).not.toContain('href="style.css"')
  })
  it("knows when a block is still being written", () => {
    expect(artifactsIn("m", page.replace(/```\n$/, ""))[0].complete).toBe(false)
    expect(artifactsIn("m", page)[0].complete).toBe(true)
  })
  it("leaves short snippets and prompts in the reply", () => {
    expect(artifactsIn("m", "```bash\nnpm i\n```\n```prompt\na cat\n```")).toEqual([])
  })
  it("says what a preview can't load", () => {
    expect(importsOf('import x from "./other"').missing).toEqual(["./other"])
  })
})

describe("media asked for in a chat", () => {
  const m = (change: Partial<Making>) => ({ id: "1", status: "working", createdAt: new Date(0).toISOString(), ...change }) as Making
  it("keeps running clips and closes work that died with its page", () => {
    expect(revive([m({ job: "j" })], new Set(), 60_000)[0].status).toBe("working")
    expect(revive([m({})], new Set(), 60_000)[0].status).toBe("error")
    expect(revive([m({})], new Set(["1"]), 60_000)[0].status).toBe("working")
    expect(revive([m({ job: "j" })], new Set(), 3 * 3600_000)[0].status).toBe("error")
  })
})

it("writes a reply out evenly and never past its end", () => {
  let left = 500
  let frames = 0
  while (left > 0) {
    const n = letters(left)
    expect(n).toBeGreaterThan(0)
    left -= n
    frames++
  }
  expect(left).toBe(0)
  expect(frames).toBeLessThan(90)
})
