import { describe, expect, test } from "vitest"
import { areas, CHAT, chatTo, close, corner, edge, fits, join, load, order, pack, panes, paneOf, reset, resize, settle, shown, split, start, step, zone, type Node, type Pane, type Side } from "@/lib/panes"

const room = { w: 1400, h: 900 }
/** the layout in short: | side by side, / one over the other, the tab in front with a star */
const say = (n: Node): string => ("dir" in n ? `(${say(n.a)} ${n.dir === "row" ? "|" : "/"} ${say(n.b)})` : n.id === CHAT ? "chat" : n.tabs.map((t) => (t === n.at ? `${t}*` : t)).join(",") || "-")
const web = (...ids: string[]) => ids.map((id) => ({ id, kind: "web" }))
const begin = (...ids: string[]) => settle({ root: start(), focus: "" }, web(...ids), ids[0]).root
const of = (n: Node, tab: string) => paneOf(n, tab)!.id

describe("tabs come and go", () => {
  test("new ones go to the pane last used, and the one on show comes to the front", () => {
    const d = settle({ root: start(), focus: "" }, web("a", "b"), "b")
    expect(say(d.root)).toBe("(chat | a,b*)")
    expect(d.focus).toBe(of(d.root, "b"))
    expect(settle(d, web("a", "b"), "b")).toBe(d)
    const two = split(d.root, "b", of(d.root, "a"), "right")
    expect(say(settle({ root: two, focus: of(two, "a") }, web("a", "b", "c"), "c").root)).toBe("(chat | (a,c* | b*))")
  })
  test("a pane that loses its last tab gives its room away, and the last pane keeps its place", () => {
    const d = split(begin("a", "b"), "b", CHAT, "left")
    expect(say(d)).toBe("((b* | chat) | a*)")
    expect(say(close(d, "a"))).toBe("(b* | chat)")
    expect(say(close(close(d, "a"), "b"))).toBe("(- | chat)")
  })
  test("the one next to a closed tab comes to the front", () => {
    const d = settle({ root: begin("a", "b", "c"), focus: "" }, web("a", "b", "c"), "b").root
    expect(say(close(d, "b"))).toBe("(chat | a,c*)")
    expect(say(close(d, "c"))).toBe("(chat | a,b*)")
  })
  test("only what is open is drawn", () => {
    const d = split(begin("a", "b"), "b", CHAT, "bottom")
    expect(say(shown(d, (t) => t === "a"))).toBe("(chat | a*)")
    expect(say(shown(d, () => false))).toBe("chat")
  })
})

describe("moving", () => {
  test("a pane is split on each side", () => {
    const d = begin("a", "b")
    const p = of(d, "a")
    expect((["left", "right", "top", "bottom"] as Side[]).map((s) => say(split(d, "b", p, s)))).toEqual(["(chat | (b* | a*))", "(chat | (a* | b*))", "(chat | (b* / a*))", "(chat | (a* / b*))"])
  })
  test("a pane's only tab can't split it", () => {
    const d = begin("a")
    expect(split(d, "a", of(d, "a"), "left")).toBe(d)
  })
  test("a tab joins another pane, at a place or last", () => {
    const d = split(begin("a", "b", "c"), "c", CHAT, "left")
    expect(say(join(d, "c", of(d, "a")))).toBe("(chat | a,b,c*)")
    expect(say(join(d, "c", of(d, "a"), 1))).toBe("(chat | a,c*,b)")
    expect(say(join(d, "a", of(d, "c"), 0))).toBe("((a*,c | chat) | b*)")
    expect(say(join(begin("a", "b"), "a", of(begin("a", "b"), "a")))).toBe("(chat | a*,b)")
  })
  test("it may take an edge of everything", () => {
    const d = split(begin("a", "b"), "b", of(begin("a", "b"), "a"), "bottom")
    expect(say(edge(d, "b", "bottom"))).toBe("((chat | a*) / b*)")
  })
  test("the chat goes to any side, next to one pane or to all of them", () => {
    const d = split(begin("a", "b"), "b", of(begin("a", "b"), "a"), "bottom")
    expect(say(chatTo(d, "right"))).toBe("((a* / b*) | chat)")
    expect(say(chatTo(d, "top"))).toBe("(chat / (a* / b*))")
    expect(say(chatTo(d, "left", of(d, "b")))).toBe("(a* / (chat | b*))")
    expect(say(chatTo(d, "left"))).toBe(say(d))
  })
  test("tabs are put in order in their own pane", () => {
    expect(say(order(begin("a", "b", "c"), ["c", "a", "b"]))).toBe("(chat | c,a*,b)")
  })
  test("and all of it goes back to one pane", () => {
    const d = chatTo(split(begin("a", "b"), "b", CHAT, "top"), "right")
    expect(say(settle({ root: reset(d), focus: "" }, web("a", "b"), "b").root)).toBe("(chat | b*,a)")
  })
  test("by the keyboard: to the pane there, else a new one there, else past the chat", () => {
    const d = begin("a", "b")
    const right = step(d, "b", "right", room)!
    expect(say(right)).toBe("(chat | (a* | b*))")
    expect(step(right, "b", "right", room)).toBeNull()
    expect(say(step(right, "b", "left", room)!)).toBe("(chat | a,b*)")
    expect(say(step(right, "a", "left", room)!)).toBe("((a* | chat) | b*)")
    expect(say(step(begin("a"), "a", "bottom", room)!)).toBe("(chat / a*)")
    expect(say(step(begin("a"), "a", "left", room)!)).toBe("(a* | chat)")
    expect(step(begin("a"), "a", "right", room)).toBeNull()
  })
})

describe("room", () => {
  test("four panes at most, and none too small", () => {
    const d = begin("a", "b", "c", "d", "e")
    const p = of(d, "a")
    let n = split(d, "b", p, "bottom")
    n = split(n, "c", CHAT, "bottom")
    n = split(n, "d", p, "right")
    expect(panes(n)).toHaveLength(4)
    expect(fits(n, { w: 2000, h: 1200 })).toBe(true)
    expect(fits(split(n, "e", CHAT, "left"), { w: 4000, h: 4000 })).toBe(false)
    expect(fits(n, { w: 800, h: 1200 })).toBe(false)
    expect(step(d, "b", "right", { w: 760, h: 900 })).toBeNull()
  })
  test("the panes fill it, and the dividers stand between them", () => {
    const d = split(begin("a", "b"), "b", of(begin("a", "b"), "a"), "bottom")
    const { at, bars } = areas(resize(d, (d as { id: string }).id, 0.5), room)
    expect(at[CHAT]).toEqual({ x: 0, y: 0, w: 700, h: 900 })
    expect(at[of(d, "a")]).toEqual({ x: 700, y: 0, w: 700, h: 450 })
    expect(at[of(d, "b")]).toEqual({ x: 700, y: 450, w: 700, h: 450 })
    expect(bars.map((b) => [b.dir, b.x, b.y, b.length])).toEqual([["row", 700, 0, 900], ["col", 700, 450, 700]])
  })
  test("a divider stops where a side would get too small", () => {
    const d = begin("a")
    const id = (d as { id: string }).id
    expect(areas(resize(d, id, 0), room).at[CHAT].w).toBe(340)
    expect(areas(resize(d, id, 1), room).at[of(d, "a")].w).toBe(300)
    // not enough for both: each gets its share
    const small = areas(d, { w: 320, h: 400 }).at
    expect(small[CHAT].w + small[of(d, "a")].w).toBe(320)
    expect(small[of(d, "a")].w).toBeGreaterThan(100)
  })
  test("where a tab would land", () => {
    const r = { x: 100, y: 100, w: 400, h: 400 }
    expect(zone(r, 120, 300, true)).toBe("left")
    expect(zone(r, 480, 300, true)).toBe("right")
    expect(zone(r, 300, 110, true)).toBe("top")
    expect(zone(r, 300, 490, true)).toBe("bottom")
    expect(zone(r, 300, 300, true)).toBe("middle")
    expect(zone(r, 290, 300, false)).toBe("left")
  })
  test("the buttons are in the top right corner", () => {
    const d = begin("a")
    expect(corner(d)).toBe(of(d, "a"))
    expect(corner(chatTo(d, "right"))).toBe(CHAT)
    expect(corner(chatTo(d, "top"))).toBe(CHAT)
  })
})

describe("remembered", () => {
  const kind = (id: string) => ({ t: "terminal" })[id] ?? "web"
  test("the next tab of its kind takes the place one had", () => {
    const d = resize(split(begin("a", "b", "t"), "t", CHAT, "bottom"), "s1", 0.3)
    const back = load(pack(d, kind))!
    expect(say(shown(back, () => false))).toBe("chat")
    const now = settle({ root: back, focus: "" }, [{ id: "new", kind: "web" }, { id: "t", kind: "terminal" }], "t").root
    expect(say(shown(now, (x) => x === "new" || x === "t"))).toBe("((chat / t*) | new*)")
    const stands = (n: Node, ...tabs: string[]) => tabs.map((t) => areas(n, room).at[of(n, t)])
    expect(stands(now, "new", "t")).toEqual(stands(d, "a", "t"))
  })
  test("the side is kept with nothing open", () => {
    expect(say(load(pack(chatTo(start(), "right"), kind))!)).toBe("(- | chat)")
  })
  test("what can't be read is left", () => {
    const pane = { tabs: ["~web"] }
    const good = { dir: "row", ratio: 0.5, a: "chat", b: pane }
    const as = (x: unknown) => load(JSON.stringify(x))
    expect(load(null)).toBeNull()
    expect(load("{")).toBeNull()
    for (const bad of [null, 1, [], "chat", {}, pane, { ...good, dir: "up" }, { ...good, a: pane }, { ...good, b: "chat" }, { ...good, b: null }, { ...good, b: { tabs: "x" } }]) expect(as(bad)).toBeNull()
    expect(as(good)).not.toBeNull()
    expect(panes(as({ ...good, b: { tabs: [3, "~web", "~web", "x"] } })!)[0].tabs).toEqual(["~web"])
    expect((as({ ...good, ratio: "wide" }) as { ratio: number }).ratio).toBe(0.5)
    expect((as({ ...good, ratio: 7 }) as { ratio: number }).ratio).toBeLessThan(1)
    let deep: unknown = good
    for (let i = 0; i < 9; i++) deep = { dir: "row", ratio: 0.5, a: pane, b: deep }
    expect(as(deep)).toBeNull()
    expect(new Set(panes(as({ ...good, b: { dir: "col", ratio: 0.5, a: pane, b: pane } })!).map((p: Pane) => p.id)).size).toBe(2)
  })
})
