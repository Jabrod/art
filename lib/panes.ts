/**
 * How the chat and the panes beside it share the page: a tree of splits whose ends are the chat and the panes, each with tabs
 * of its own. Nothing here knows what a tab shows. A place kept from an earlier visit is a tab that isn't open yet ("~web").
 */

export const CHAT = "chat"
export const MOST = 4
/** the height of a pane's row of tabs */
export const BAR = 52

export type Side = "left" | "right" | "top" | "bottom"
export interface Pane {
  id: string
  tabs: string[]
  /** the one in front */
  at?: string
}
export interface Split {
  id: string
  dir: "row" | "col"
  /** how much of it the first has */
  ratio: number
  a: Node
  b: Node
}
export type Node = Pane | Split
export interface Dock {
  root: Node
  /** the pane last used: what opens, opens there */
  focus: string
}
export interface Size {
  w: number
  h: number
}
export interface Rect extends Size {
  x: number
  y: number
}

const isSplit = (n: Node): n is Split => "dir" in n
const chat: Pane = { id: CHAT, tabs: [] }
const LEAST = { chat: { row: 340, col: 260 }, pane: { row: 300, col: 200 } }

export const start = (ratio = 0.46): Node => ({ id: "s1", dir: "row", ratio, a: chat, b: { id: "p1", tabs: [] } })

/** Every tab in one pane again, at the right of the chat. */
export const reset = (root: Node): Node => ({ ...(start() as Split), b: { id: "p1", tabs: panes(root).flatMap((p) => p.tabs) } })

const ends = (n: Node): Pane[] => (isSplit(n) ? [...ends(n.a), ...ends(n.b)] : [n])
/** The panes, without the chat. */
export const panes = (n: Node) => ends(n).filter((p) => p.id !== CHAT)
export const paneOf = (n: Node, tab: string) => panes(n).find((p) => p.tabs.includes(tab))

const splits = (n: Node): Split[] => (isSplit(n) ? [n, ...splits(n.a), ...splits(n.b)] : [])
const free = (used: string[], letter: string) => {
  let i = 1
  while (used.includes(letter + i)) i++
  return letter + i
}

/** The tree with every end changed; one that is gone leaves its room to what was beside it. */
function each(n: Node, f: (p: Pane) => Node | null): Node | null {
  if (!isSplit(n)) return f(n)
  const a = each(n.a, f)
  const b = each(n.b, f)
  if (!a || !b) return a ?? b
  return a === n.a && b === n.b ? n : { ...n, a, b }
}
const change = (n: Node, id: string, f: (p: Pane) => Node | null) => each(n, (p) => (p.id === id ? f(p) : p))!

const beside = (root: Node, n: Node, put: Node, side: Side): Split => {
  const first = side === "left" || side === "top"
  return { id: free(splits(root).map((s) => s.id), "s"), dir: side === "left" || side === "right" ? "row" : "col", ratio: 0.5, a: first ? put : n, b: first ? n : put }
}

/** A pane without one of its tabs: the next comes to the front, or the one before. */
const without = (p: Pane, tab: string): Pane => {
  const i = p.tabs.indexOf(tab)
  const tabs = p.tabs.filter((t) => t !== tab)
  return { ...p, tabs, at: p.at === tab ? (tabs[i] ?? tabs[i - 1]) : p.at }
}
const take = (root: Node, tab: string) => each(root, (p) => (!p.tabs.includes(tab) ? p : p.tabs.length > 1 ? without(p, tab) : null))!

/** Takes a tab out. The last pane stays, empty, so the next tab opens where it was. */
export function close(root: Node, tab: string): Node {
  const p = paneOf(root, tab)
  if (!p) return root
  return p.tabs.length === 1 && panes(root).length === 1 ? change(root, p.id, (x) => without(x, tab)) : take(root, tab)
}

/** What is drawn: the tabs that are open, and the panes that have any. */
export const shown = (root: Node, open: (tab: string) => boolean): Node =>
  each(root, (p) => {
    if (p.id === CHAT) return p
    const tabs = p.tabs.filter(open)
    if (!tabs.length) return null
    return tabs.length === p.tabs.length && p.at ? p : { ...p, tabs, at: p.at && tabs.includes(p.at) ? p.at : tabs[0] }
  })!

/** Gives every open tab a place, and brings the one on show to the front of its pane. */
export function settle(d: Dock, open: { id: string; kind: string }[], current?: string): Dock {
  let { root, focus } = d
  if (!panes(root).some((p) => p.id === focus)) focus = panes(root)[0].id
  for (const { id, kind } of open) {
    if (paneOf(root, id)) continue
    const kept = paneOf(root, `~${kind}`)
    root = change(root, kept?.id ?? focus, (p) => ({ ...p, tabs: [...p.tabs.filter((t) => t !== `~${kind}`), id] }))
  }
  const here = current === undefined ? undefined : paneOf(root, current)
  if (here) focus = here.id
  const is = new Set(open.map((t) => t.id))
  root = each(root, (p) => {
    const at = p === here ? current : p.at && is.has(p.at) ? p.at : p.tabs.find((t) => is.has(t))
    return at === p.at ? p : { ...p, at }
  })!
  return root === d.root && focus === d.focus ? d : { root, focus }
}

/** Puts a tab in a pane of its own, in the half of another (or of the chat) on that side. */
export function split(root: Node, tab: string, to: string, side: Side): Node {
  const from = paneOf(root, tab)
  if (!from || (from.id === to && from.tabs.length === 1)) return root
  const id = from.tabs.length === 1 ? from.id : free(ends(root).map((p) => p.id), "p")
  const left = take(root, tab)
  return change(left, to, (p) => beside(left, p, { id, tabs: [tab], at: tab }, side))
}

/** Puts a tab along a whole side of the page. */
export function edge(root: Node, tab: string, side: Side): Node {
  const from = paneOf(root, tab)
  if (!from) return root
  const left = take(root, tab)
  return beside(left, left, { id: from.tabs.length === 1 ? from.id : free(ends(root).map((p) => p.id), "p"), tabs: [tab], at: tab }, side)
}

/** Puts a tab among those of a pane. */
export function join(root: Node, tab: string, to: string, place?: number): Node {
  const from = paneOf(root, tab)
  if (!from || (from.id === to && place === undefined)) return root
  const put = (p: Pane) => {
    const tabs = p.tabs.filter((t) => t !== tab)
    tabs.splice(place ?? tabs.length, 0, tab)
    return { ...p, tabs, at: tab }
  }
  return change(from.id === to ? root : take(root, tab), to, put)
}

/** Moves the chat to one side of a pane, or of all of them. */
export function chatTo(root: Node, side: Side, pane?: string): Node {
  const rest = each(root, (p) => (p.id === CHAT ? null : p))
  if (!rest) return root
  const next = pane ? change(rest, pane, (p) => beside(rest, p, chat, side)) : beside(rest, rest, chat, side)
  // the same place: it keeps its size
  return same(next, root) ? root : next
}

export function order(root: Node, ids: string[]): Node {
  const at = new Map(ids.map((id, i) => [id, i]))
  const place = (p: Pane, t: string) => at.get(t) ?? ids.length + p.tabs.indexOf(t)
  return each(root, (p) => (p.tabs.some((t) => at.has(t)) ? { ...p, tabs: [...p.tabs].sort((a, b) => place(p, a) - place(p, b)) } : p))!
}

export function resize(root: Node, id: string, ratio: number): Node {
  if (!isSplit(root)) return root
  if (root.id === id) return { ...root, ratio: Math.min(1, Math.max(0, ratio)) }
  const a = resize(root.a, id, ratio)
  const b = resize(root.b, id, ratio)
  return a === root.a && b === root.b ? root : { ...root, a, b }
}

const least = (n: Node, dir: Split["dir"]): number => {
  if (!isSplit(n)) return LEAST[n.id === CHAT ? "chat" : "pane"][dir]
  const a = least(n.a, dir)
  const b = least(n.b, dir)
  return n.dir === dir ? a + b : Math.max(a, b)
}
/** Whether all of it can be used in this much room. */
export const fits = (root: Node, { w, h }: Size) => panes(root).length <= MOST && least(root, "row") <= w && least(root, "col") <= h

export interface Bar {
  id: string
  dir: Split["dir"]
  x: number
  y: number
  length: number
  /** where its split begins, and how long that is, across the bar */
  from: number
  total: number
  /** how far it goes */
  min: number
  max: number
  /** the side all panes are on, when it stands between them and the chat */
  panes?: "a" | "b"
}

/** Where everything stands, and the dividers between. */
export function areas(root: Node, { w, h }: Size): { at: Record<string, Rect>; bars: Bar[] } {
  const at: Record<string, Rect> = {}
  const bars: Bar[] = []
  const lay = (n: Node, r: Rect) => {
    if (!isSplit(n)) return void (at[n.id] = r)
    const row = n.dir === "row"
    const total = row ? r.w : r.h
    const a = least(n.a, n.dir)
    const b = least(n.b, n.dir)
    const tight = a + b > total
    const min = tight ? Math.round((total * a) / (a + b)) : a
    const max = tight ? min : total - b
    const first = Math.round(Math.min(max, Math.max(min, n.ratio * total)))
    const all = n === root ? (!isSplit(n.a) && n.a.id === CHAT ? "b" : !isSplit(n.b) && n.b.id === CHAT ? "a" : undefined) : undefined
    bars.push({ id: n.id, dir: n.dir, x: row ? r.x + first : r.x, y: row ? r.y : r.y + first, length: row ? r.h : r.w, from: row ? r.x : r.y, total, min, max, panes: all })
    lay(n.a, row ? { ...r, w: first } : { ...r, h: first })
    lay(n.b, row ? { ...r, x: r.x + first, w: r.w - first } : { ...r, y: r.y + first, h: r.h - first })
  }
  lay(root, { x: 0, y: 0, w, h })
  return { at, bars }
}

/** The part of a pane under the pointer: a side, or the middle. */
export function zone(r: Rect, x: number, y: number, middle: boolean): Side | "middle" {
  const across = (x - r.x) / r.w
  const down = (y - r.y) / r.h
  if (middle && Math.abs(across - 0.5) < 0.2 && Math.abs(down - 0.5) < 0.2) return "middle"
  const far: [Side, number][] = [["left", across], ["right", 1 - across], ["top", down], ["bottom", 1 - down]]
  return far.reduce((near, s) => (s[1] < near[1] ? s : near))[0]
}

/** The end in the top right corner. */
export const corner = (n: Node): string => (isSplit(n) ? corner(n.dir === "row" ? n.b : n.a) : n.id)

const shape = (n: Node): string => (isSplit(n) ? `(${shape(n.a)}${n.dir}${shape(n.b)})` : `${n.id === CHAT}${n.tabs.join()}`)

/** Whether two layouts have everything in the same place, whatever its size. */
export const same = (a: Node, b: Node) => shape(a) === shape(b)

/** Moves a tab one step without a pointer: to the pane on that side, else into a new one there, else past the chat. Null when there is no way. */
export function step(root: Node, tab: string, side: Side, room: Size): Node | null {
  const from = paneOf(root, tab)
  if (!from) return null
  const { at } = areas(root, room)
  const me = at[from.id]
  const row = side === "left" || side === "right"
  const next = ends(root)
    .filter((p) => {
      const r = at[p.id]
      return side === "left" ? r.x + r.w === me.x : side === "right" ? r.x === me.x + me.w : side === "top" ? r.y + r.h === me.y : r.y === me.y + me.h
    })
    .map((p) => ({ p, over: row ? Math.min(at[p.id].y + at[p.id].h, me.y + me.h) - Math.max(at[p.id].y, me.y) : Math.min(at[p.id].x + at[p.id].w, me.x + me.w) - Math.max(at[p.id].x, me.x) }))
    .filter((x) => x.over > 0)
    .sort((a, b) => b.over - a.over)[0]?.p
  const alone = from.tabs.length === 1
  // it has that whole side already
  if (!next && alone && (row ? me.h === room.h : me.w === room.w)) return null
  const to = next && next.id !== CHAT ? join(root, tab, next.id) : !alone ? split(root, tab, from.id, side) : next ? split(root, tab, CHAT, side) : edge(root, tab, side)
  return !same(to, root) && fits(to, room) ? to : null
}

/** The layout as it is kept: its tabs by their kind, since those of another visit are others. */
export function pack(root: Node, kind: (tab: string) => string): string {
  const put = (n: Node): unknown => (isSplit(n) ? { dir: n.dir, ratio: n.ratio, a: put(n.a), b: put(n.b) } : n.id === CHAT ? CHAT : { tabs: [...new Set(n.tabs.map((t) => (t.startsWith("~") ? t : `~${kind(t)}`)))] })
  return JSON.stringify(put(root))
}

/** What was kept, or null when it can't be used. */
export function load(text: string | null): Node | null {
  let chats = 0
  let p = 0
  let s = 0
  const read = (x: unknown, depth: number): Node | null => {
    if (x === CHAT) return chats++, chat
    if (!x || typeof x !== "object" || depth > 6) return null
    const o = x as Record<string, unknown>
    if (Array.isArray(o.tabs)) return { id: `p${++p}`, tabs: [...new Set(o.tabs.filter((t): t is string => typeof t === "string" && /^~\w{1,20}$/.test(t)))] }
    if (o.dir !== "row" && o.dir !== "col") return null
    const id = `s${++s}`
    const a = read(o.a, depth + 1)
    const b = read(o.b, depth + 1)
    const ratio = typeof o.ratio === "number" && Number.isFinite(o.ratio) ? Math.min(0.95, Math.max(0.05, o.ratio)) : 0.5
    return a && b && { id, dir: o.dir, ratio, a, b }
  }
  try {
    const root = text ? read(JSON.parse(text), 0) : null
    return root && chats === 1 && p > 0 && p <= MOST ? root : null
  } catch {
    return null
  }
}
