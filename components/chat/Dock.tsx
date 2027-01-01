"use client"

/**
 * The chat and the panes beside it. A tab is dragged out of its row onto a half of any pane, or of the chat, and a pane opens
 * there; in the middle of one, or on its row, it joins the tabs. What a tab shows stays in one layer and is only ever moved and
 * sized, so a page or an app in it goes on running. On small screens, and inside a board, it is one pane over everything.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Maximize2, MessageCircle, Minimize2, X } from "lucide-react"
import { areas, BAR, CHAT, chatTo, corner, edge, fits, join, panes, resize, same, shown, split, step, zone, type Bar, type Dock as Layout, type Node, type Rect, type Side, type Size } from "@/lib/panes"
import { morph } from "@/lib/motion"
import { Close } from "@/components/ui/Close"
import { iconOf, Tabs, TOP, type PanelTab } from "./PanelBar"
import { useTabDrag, type Out } from "./useTabDrag"

const wide = "(width >= 64rem)"
const watch = (on: () => void) => {
  const m = window.matchMedia(wide)
  m.addEventListener("change", on)
  return () => m.removeEventListener("change", on)
}
/** Whether there is room for panes beside the chat. */
export const useWide = () => useSyncExternalStore(watch, () => window.matchMedia(wide).matches, () => true)

interface Props {
  layout: Layout
  tabs: PanelTab[]
  /** the tab on show, in the pane last used; none = the chat has all the room */
  at?: string
  /** what each tab in front shows */
  contents: Record<string, React.ReactNode>
  /** one pane, over everything */
  one: boolean
  /** slides up, inside a board */
  sheet?: boolean
  leaving?: true
  /** the chat has a top row of its own for the buttons */
  header?: boolean
  toggles?: React.ReactNode
  onOpen: (tab: string) => void
  onCloseTab: (tab: string) => void
  onClose: () => void
  onNew?: (pane?: string) => void
  onOrder: (tabs: string[]) => void
  /** a new layout, and the tab that was moved */
  onMove: (root: Node, tab: string) => void
  onResize: (split: string, ratio: number) => void
  /** the chat */
  children: React.ReactNode
}

interface Target {
  to: Node
  box: Rect
  /** between the tabs of a pane */
  line?: boolean
}
const SIDES: { side: Side; label: string; icon: typeof ArrowLeft }[] = [
  { side: "left", label: "Move left", icon: ArrowLeft },
  { side: "right", label: "Move right", icon: ArrowRight },
  { side: "top", label: "Move up", icon: ArrowUp },
  { side: "bottom", label: "Move down", icon: ArrowDown },
]
const half = (r: Rect, side: Side): Rect => ({
  x: side === "right" ? r.x + r.w / 2 : r.x,
  y: side === "bottom" ? r.y + r.h / 2 : r.y,
  w: side === "left" || side === "right" ? r.w / 2 : r.w,
  h: side === "top" || side === "bottom" ? r.h / 2 : r.h,
})
/** this close to the side of everything, a tab takes that whole side */
const RIM = 22

const Grip = createContext<{ out?: Out; onMenu?: (x: number, y: number) => void }>({})

export function Dock({ layout, tabs, at, contents, one, sheet, leaving, header, toggles, onOpen, onCloseTab, onClose, onNew, onOrder, onMove, onResize, children }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<Size>({ w: 0, h: 0 })
  const [sizing, setSizing] = useState<{ id: string; ratio: number } | null>(null)
  const [full, setFull] = useState<string | null>(null)
  const open = at !== undefined
  const ids = new Set(tabs.map((t) => t.id))
  const root = open && !one ? shown(sizing ? resize(layout.root, sizing.id, sizing.ratio) : layout.root, (t) => ids.has(t)) : null
  const { at: places, bars } = root && room.w ? areas(root, room) : { at: {} as Record<string, Rect>, bars: [] }
  const list = root ? panes(root) : open ? [{ id: "all", tabs: panes(layout.root).flatMap((p) => p.tabs.filter((t) => ids.has(t))), at }] : []
  const big = list.some((p) => p.id === full) ? full : null
  const whole = one || !open || !room.w

  // measured with every change of what is open: the overview beside it comes and goes too
  useLayoutEffect(() => {
    const el = box.current!
    const look = () => setRoom((r) => (r.w === el.clientWidth && r.h === el.clientHeight ? r : { w: el.clientWidth, h: el.clientHeight }))
    look()
    const watch = new ResizeObserver(look)
    watch.observe(el)
    return () => watch.disconnect()
  }, [open, one])
  useEffect(() => {
    if (!open) setFull(null)
  }, [open])

  // where the panes come in from
  const side = places[CHAT] && (places[CHAT].x > 0 ? "translateX(-100%)" : places[CHAT].y > 0 ? "translateY(-100%)" : places[CHAT].h < room.h && places[CHAT].w === room.w ? "translateY(100%)" : "translateX(100%)")
  useLayoutEffect(() => {
    if (side) document.documentElement.style.setProperty("--panel-from", side)
  }, [side])

  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (e.target as HTMLElement).tagName === "TEXTAREA") return
      if (big) morph(() => setFull(null))
      else onClose()
    }
    document.addEventListener("keydown", esc)
    return () => document.removeEventListener("keydown", esc)
  }, [open, big, onClose])

  // a press inside a page only takes the focus away
  const used = useRef(onOpen)
  used.current = (tab) => tab !== at && onOpen(tab)
  useEffect(() => {
    const gone = () =>
      setTimeout(() => {
        const tab = document.activeElement?.tagName === "IFRAME" && document.activeElement.closest<HTMLElement>("[data-tab]")?.dataset.tab
        if (tab) used.current(tab)
      })
    window.addEventListener("blur", gone)
    return () => window.removeEventListener("blur", gone)
  }, [])

  // a tab, or the chat, on its way to another place
  const [held, setHeld] = useState<string | null>(null)
  const [target, setTarget] = useState<Target | null>(null)
  const pill = useRef<HTMLDivElement>(null)
  const hand = useRef({ x: 0, y: 0 })
  const put = (el: HTMLDivElement | null) => {
    pill.current = el
    if (el) el.style.transform = `translate(${Math.min(hand.current.x, window.innerWidth - el.offsetWidth - 8)}px, ${Math.min(hand.current.y, window.innerHeight - el.offsetHeight - 8)}px)`
  }
  const aim = (id: string, clientX: number, clientY: number): Target | null => {
    if (!root) return null
    const all = box.current!.getBoundingClientRect()
    const x = clientX - all.left
    const y = clientY - all.top
    if (x < 0 || y < 0 || x > room.w || y > room.h) return null
    const good = (to: Node, box: Rect, line?: boolean) => (!same(to, root) && fits(to, room) ? { to, box, line } : null)
    const rim: Side | null = list.length < 2 ? null : x < RIM ? "left" : x > room.w - RIM ? "right" : y > room.h - RIM ? "bottom" : null
    const along = rim && good(id === CHAT ? chatTo(root, rim) : edge(root, id, rim), half({ x: 0, y: 0, ...room }, rim))
    if (along) return along
    const over = Object.entries(places).find(([, r]) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)
    if (!over) return null
    const [pane, r] = over
    if (id === CHAT) {
      if (pane === CHAT) return null
      const side = zone(r, x, y, false) as Side
      return good(chatTo(root, side, pane), half(r, side))
    }
    if (pane !== CHAT && y < r.y + BAR) {
      const others = [...box.current!.querySelectorAll<HTMLElement>(`[data-pane="${pane}"] .tab`)].filter((t) => t.dataset.id !== id).map((t) => t.getBoundingClientRect())
      const n = others.filter((t) => t.left + t.width / 2 < clientX).length
      const edgeAt = n < others.length ? others[n].left - 3 : (others.at(-1)?.right ?? all.left + r.x + 8) + 1
      return good(join(root, id, pane, n), { x: edgeAt - all.left, y: r.y + 8, w: 2, h: BAR - 16 }, true)
    }
    const part = zone(r, x, y, pane !== CHAT)
    const halved = part === "middle" ? null : good(split(root, id, pane, part), half(r, part))
    if (halved || pane === CHAT) return halved
    return list.find((p) => p.id === pane)!.tabs.includes(id) ? null : good(join(root, id, pane), r)
  }
  const now = useRef({ aim, onMove, target })
  now.current.aim = aim
  now.current.onMove = onMove
  const out = useMemo((): Out => {
    const end = () => {
      now.current.target = null
      setHeld(null)
      setTarget(null)
    }
    return {
      over(id, x, y) {
        hand.current = { x, y }
        if (pill.current) put(pill.current)
        setHeld(id)
        const next = now.current.aim(id, x, y)
        now.current.target = next
        setTarget((t) => (t && next && JSON.stringify(t.box) === JSON.stringify(next.box) ? t : next))
      },
      drop(id) {
        const t = now.current.target
        end()
        if (t) now.current.onMove(t.to, id)
      },
      end,
    }
  }, [])

  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const ask = useCallback((id: string, x: number, y: number) => document.documentElement.dataset.dragging === undefined && setMenu({ id, x, y }), [])
  const way = (id: string, side: Side) => {
    if (!root) return null
    if (id !== CHAT) return step(root, id, side, room)
    const to = chatTo(root, side)
    return !same(to, root) && fits(to, room) ? to : null
  }
  const movable = Boolean(root) && !big
  const grip = useMemo(() => (movable ? { out, onMenu: (x: number, y: number) => ask(CHAT, x, y) } : {}), [movable, out, ask])

  const tools = root && (corner(root) !== CHAT ? corner(root) : header ? null : list[0]?.id)
  const stand = (r: Rect | undefined, part: "top" | "rest"): React.CSSProperties => {
    const t = part === "top"
    return r ? { left: r.x, width: r.w, top: t ? r.y : r.y + BAR, height: t ? BAR : Math.max(0, r.h - BAR) } : { left: 0, right: 0, top: t ? 0 : BAR, ...(t ? { height: BAR } : { bottom: 0 }) }
  }
  const tabOf = (id: string) => tabs.find((t) => t.id === id)
  const carried = held === CHAT ? { title: "Chat", Icon: MessageCircle } : held && tabOf(held) ? { title: tabOf(held)!.title, Icon: iconOf(tabOf(held)!) } : null

  return (
    <div ref={box} className="relative min-w-0 flex-1">
      <div className="absolute flex min-h-0 min-w-0" style={whole || !places[CHAT] ? { inset: 0 } : { left: places[CHAT].x, top: places[CHAT].y, width: places[CHAT].w, height: places[CHAT].h }}>
        <Grip.Provider value={grip}>{children}</Grip.Provider>
      </div>
      {open && (one || room.w > 0) && (
        <div data-leaving={leaving} className={one ? `${sheet ? "sheet" : "vt-panel"} fixed inset-0 z-[80] bg-paper-2` : "vt-panel pointer-events-none absolute inset-0 [&>*]:pointer-events-auto"}>
          {/* always in the same order: a page that is moved in the document starts over */}
          {list
            .flatMap((p) => (p.at ? [{ tab: p.at, pane: p.id }] : []))
            .sort((a, b) => (a.tab < b.tab ? -1 : 1))
            .map(({ tab, pane }) => {
              const r = big === pane ? undefined : places[pane]
              return (
                <section key={tab} data-tab={tab} data-low={(r && r.y > 300 && r.h < 400) || undefined} aria-label={tabOf(tab)?.title} onPointerDownCapture={() => used.current(tab)} onFocusCapture={() => used.current(tab)} className={`pane flex min-h-0 min-w-0 flex-col bg-paper-2 ${big === pane ? "fixed z-[80]" : "absolute"}`} style={stand(r, "rest")}>
                  {contents[tab]}
                </section>
              )
            })}
          {list.map((p) => (
            <div key={p.id} data-pane={p.id} className={`bg-paper-2 ${big === p.id ? "fixed z-[81]" : "absolute"}`} style={stand(big === p.id ? undefined : places[p.id], "top")}>
              <div className={TOP}>
                <Tabs
                  tabs={p.tabs.flatMap((t) => tabOf(t) ?? [])}
                  at={p.at ?? ""}
                  used={p.at === at}
                  onOpen={onOpen}
                  onCloseTab={onCloseTab}
                  onOrder={onOrder}
                  onNew={onNew && (() => onNew(root ? p.id : undefined))}
                  out={movable ? out : undefined}
                  onMenu={movable ? ask : undefined}
                />
                {!one && (
                  <button type="button" className="icon-btn shrink-0" onClick={() => morph(() => setFull(big ? null : p.id))} aria-label={big ? "Exit full screen" : "Full screen"} title={big ? "Exit full screen" : "Full screen"}>
                    {big ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                  </button>
                )}
                {!big && tools === p.id && toggles}
                {(big || one) && <Close small className="ml-1" label="Close panel" onClick={onClose} />}
              </div>
            </div>
          ))}
          {!big && bars.map((b) => <Divider key={b.id} bar={b} onSize={setSizing} onDone={onResize} onShut={b.panes && onClose} />)}
        </div>
      )}
      {target && (
        <div aria-hidden className={`landing ${target.line ? "rounded-full bg-blue" : "grid place-items-center rounded-xl border-2 border-blue bg-blue/15"}`} style={target.line ? { left: target.box.x, top: target.box.y, width: target.box.w, height: target.box.h } : { left: target.box.x + 5, top: target.box.y + 5, width: target.box.w - 10, height: target.box.h - 10 }}>
          {!target.line && <span className="rounded-full bg-blue px-3.5 py-1.5 text-[13px] font-semibold text-black">Move here</span>}
        </div>
      )}
      {carried && (
        <div ref={put} aria-hidden className="pointer-events-none fixed left-0 top-0 z-[90]">
          <div className="ml-2.5 mt-3 flex h-8 max-w-52 items-center gap-2 rounded-full border border-[var(--line-strong)] bg-paper-3 pl-3 pr-3.5 text-[13px] text-ink shadow-[0_8px_24px_rgb(0_0_0/0.55)]">
            <carried.Icon className="size-3.5 shrink-0" />
            <span className="truncate">{carried.title}</span>
          </div>
        </div>
      )}
      {menu && root && (menu.id === CHAT || ids.has(menu.id)) && (
        <Moves x={menu.x} y={menu.y} onDone={() => setMenu(null)} ways={SIDES.map((s) => ({ ...s, to: way(menu.id, s.side) }))} onMove={(to) => onMove(to, menu.id)} onCloseTab={menu.id === CHAT ? undefined : () => onCloseTab(menu.id)} />
      )}
    </div>
  )
}

/** The name of the chat at its top: it takes the chat to another side. */
export function ChatName({ title }: { title: string }) {
  const { out, onMenu } = useContext(Grip)
  const row = useRef<HTMLHeadingElement>(null)
  const { onPointerDown } = useTabDrag(row, [CHAT], () => {}, out)
  return (
    <h1 ref={row} className="mr-auto flex min-w-0 text-[14px] font-medium text-ink">
      {onMenu ? (
        <button
          type="button"
          aria-haspopup="menu"
          title={title}
          className="tab min-w-0 truncate rounded-lg px-1.5 py-1 transition-colors hover:bg-ink/[0.07]"
          onPointerDown={onPointerDown}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            onMenu(r.left, r.bottom + 6)
          }}
          onContextMenu={(e) => {
            e.preventDefault()
            onMenu(e.clientX, e.clientY)
          }}
        >
          {title}
        </button>
      ) : (
        <span className="min-w-0 truncate px-1.5 py-1">{title}</span>
      )}
    </h1>
  )
}

/** Where a tab can go, for the keyboard and the right button. */
function Moves({ x, y, ways, onMove, onCloseTab, onDone }: { x: number; y: number; ways: { side: Side; label: string; icon: typeof ArrowLeft; to: Node | null }[]; onMove: (to: Node) => void; onCloseTab?: () => void; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const done = useRef(onDone)
  done.current = onDone
  useLayoutEffect(() => {
    const el = box.current!
    el.style.left = `${Math.max(8, Math.min(x, window.innerWidth - el.offsetWidth - 8))}px`
    el.style.top = `${Math.max(8, Math.min(y, window.innerHeight - el.offsetHeight - 8))}px`
  }, [x, y])
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current!.querySelector<HTMLElement>("[role=menuitem]:not(:disabled)")?.focus()
    const shut = () => done.current()
    const away = (e: PointerEvent) => !box.current?.contains(e.target as globalThis.Node) && shut()
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" && e.key !== "Tab") return
      e.stopPropagation()
      e.preventDefault()
      shut()
      before?.focus()
    }
    document.addEventListener("pointerdown", away)
    document.addEventListener("keydown", esc, true)
    window.addEventListener("blur", shut)
    return () => {
      document.removeEventListener("pointerdown", away)
      document.removeEventListener("keydown", esc, true)
      window.removeEventListener("blur", shut)
    }
  }, [])
  const pick = (f: () => void) => () => {
    onDone()
    f()
  }
  return (
    <div
      ref={box}
      role="menu"
      aria-label="Move"
      className="menu pop fixed z-[90] w-44"
      onKeyDown={(e) => {
        const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
        if (!by) return
        e.preventDefault()
        const all = [...box.current!.querySelectorAll<HTMLElement>("[role=menuitem]:not(:disabled)")]
        all[(all.indexOf(document.activeElement as HTMLElement) + by + all.length) % all.length]?.focus()
      }}
    >
      {ways.map((w) => (
        <button key={w.side} type="button" role="menuitem" className="menu-item disabled:pointer-events-none disabled:opacity-35" disabled={!w.to} onClick={pick(() => onMove(w.to!))}>
          <w.icon className="size-4 shrink-0" /> {w.label}
        </button>
      ))}
      {onCloseTab && (
        <div role="none" className="mt-1.5 border-t border-[var(--line)] pt-1.5">
          <button type="button" role="menuitem" className="menu-item" onClick={pick(onCloseTab)}>
            <X className="size-4 shrink-0" /> Close
          </button>
        </div>
      )}
    </div>
  )
}

/** The edge between two panes: drag it to share the room, double-click it for halves. Pulled well past the last pane, the panes close. */
function Divider({ bar, onSize, onDone, onShut }: { bar: Bar; onSize: (s: { id: string; ratio: number } | null) => void; onDone: (id: string, ratio: number) => void; onShut?: () => void }) {
  const row = bar.dir === "row"
  const here = (row ? bar.x : bar.y) - bar.from
  const drag = useRef<{ start: number; from: number; to: number } | null>(null)
  const clamp = (n: number) => Math.max(bar.min, Math.min(bar.max, n))
  const set = (at: number) => onDone(bar.id, clamp(at) / bar.total)
  const end = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    delete document.documentElement.dataset.resizing
    onSize(null)
    if (d.to === d.from) return
    if (onShut && (bar.panes === "b" ? d.to > bar.max + 60 : d.to < bar.min - 60)) return onShut()
    set(d.to)
  }
  useEffect(() => () => void delete document.documentElement.dataset.resizing, [])
  return (
    <div
      role="separator"
      aria-orientation={row ? "vertical" : "horizontal"}
      aria-label={row ? "Width" : "Height"}
      aria-valuenow={Math.round((here / bar.total) * 100)}
      tabIndex={0}
      title="Drag to resize"
      className="divider"
      data-dir={bar.dir}
      style={row ? { left: bar.x - 4, top: bar.y, height: bar.length } : { top: bar.y - 4, left: bar.x, width: bar.length }}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { start: row ? e.clientX : e.clientY, from: here, to: here }
        document.documentElement.dataset.resizing = bar.dir
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        d.to = d.from + (row ? e.clientX : e.clientY) - d.start
        onSize({ id: bar.id, ratio: clamp(d.to) / bar.total })
      }}
      onPointerUp={end}
      onLostPointerCapture={end}
      onDoubleClick={() => onDone(bar.id, 0.5)}
      onKeyDown={(e) => {
        const by = e.key === (row ? "ArrowRight" : "ArrowDown") ? 24 : e.key === (row ? "ArrowLeft" : "ArrowUp") ? -24 : 0
        if (!by) return
        e.preventDefault()
        set(here + by)
      }}
    />
  )
}
