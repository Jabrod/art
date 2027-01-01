import { afterEach, expect, test, vi } from "vitest"
import { EARLY, early } from "@/lib/early"
import { soft, sources } from "@/lib/picture-sources"

afterEach(() => vi.unstubAllGlobals())
const pic = { id: "1", kind: "image" as const, url: "full.png", width: 3000, height: 1500 }

test("a frame gets the smallest copy that is sharp in it", () => {
  expect(sources({ ...pic, thumb: "t", view: "v" }, "400px")).toEqual({ src: "v", srcSet: "t 720w, v 1920w, full.png 3000w", sizes: "400px" })
  // a light picture needs no middle copy, and one as small as its copy is shown itself
  expect(sources({ ...pic, thumb: "t" }, "1px").srcSet).toBe("t 720w, full.png 3000w")
  expect(sources({ ...pic, width: 600, height: 300, thumb: "t" }, "1px").srcSet).toBe("full.png 600w")
  // heavy, but not large: the light copy of the same size is enough
  expect(sources({ ...pic, width: 1600, height: 900, thumb: "t", view: "v" }, "1px").srcSet).toBe("t 720w, v 1600w")
  expect(sources({ ...pic, thumb: undefined }, "1px")).toEqual({ src: "full.png" })
  expect(sources({ ...pic, width: undefined, thumb: "t" }, "1px")).toEqual({ src: "full.png" })
  expect(soft({})).toBeUndefined()
  expect(soft({ thumb: "t", blur: "b" })?.backgroundImage).toBe('url("b")')
  expect(soft({ thumb: "t", blur: "b" }, true)?.backgroundImage).toBe('url("t")')
})

const run = (hostname: string, pathname: string) => {
  const asked: string[] = []
  const seen: string[] = []
  const kept = new Map<string, string>()
  const body = { assets: [{ url: "https://files.example.com/a.png", thumb: "a.webp" }, { url: "https://files.example.com/b.mp4" }] }
  const fetch = (p: string) => (asked.push(p), Promise.resolve(new Response(JSON.stringify(p.includes("/assets?") ? body : {}))))
  const window: Record<string, unknown> = {}
  const localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
  class Image { set src(u: string) { seen.push(u) } }
  new Function("window", "location", "document", "localStorage", "fetch", "Image", EARLY)(window, { hostname, pathname }, {}, localStorage, fetch, Image)
  return { asked, seen, kept, window }
}

test("the library's list is asked for before the page's code is there, and each answer is used once", async () => {
  const r = run("art.jabrod.com", "/studio/library")
  expect(r.asked).toEqual(["/api/art/me", "/api/art/models", "/api/art/assets?", "/api/art/assets/folders"])
  await new Promise((ok) => setTimeout(ok, 10))
  expect(r.seen).toEqual(["a.webp"])
  expect(r.kept.get("art-files")).toBe("files.example.com")
  vi.stubGlobal("window", r.window)
  expect(((await (await early("/assets?"))!.json()) as { assets: unknown[] }).assets).toHaveLength(2)
  expect(early("/assets?")).toBeUndefined()
  expect(run("art.jabrod.com", "/studio/voice").asked.at(-1)).toBe("/api/art/assets?kind=audio")
  expect(run("art.jabrod.com", "/studio/c/123").asked).toHaveLength(2)
  expect(run("localhost", "/studio/library").asked).toEqual([])
})
