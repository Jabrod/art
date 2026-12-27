"use client"

/** Documents as pages, one under another, with the page you are on and how large they are shown. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { ChevronDown, ChevronUp, Minus, Plus } from "lucide-react"
import { letter } from "@/lib/office"
import { still } from "@/lib/motion"
import { MARGIN, PAPER } from "@/lib/print"
import { Markdown } from "./Markdown"

const MM = 96 / 25.4
/** Between the columns the text is measured in: more than anything hangs out of the text. */
const GAP = 200
const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 3]

/** A page: the parts of the text that are on it, how far down the first one starts, and how many pages it started before. */
interface Sheet {
  nodes: Node[]
  top: number
  before: number
}

/**
 * What goes on which page. The browser breaks the text itself, in columns as large as a page, by the rules it prints with
 * (headings stay with their text, rows stay whole). A part that runs over a page end is on both pages, each showing its own piece.
 */
function sheetsOf(doc: HTMLElement, step: number): Sheet[] {
  const box = doc.parentElement!.getBoundingClientRect()
  const parts = [...doc.children].map((el) => {
    const at = [...el.getClientRects()].map((r) => ({ col: Math.max(0, Math.round((r.left - box.left - 20) / step)), top: r.top - box.top }))
    return { el, first: at[0] ?? { col: 0, top: 0 }, last: at.reduce((n, r) => Math.max(n, r.col), 0) }
  })
  const n = parts.reduce((m, p) => Math.max(m, p.last), 0) + 1
  return Array.from({ length: n }, (_, i) => {
    const on = parts.filter((p) => p.first.col <= i && p.last >= i)
    return { nodes: on.map((p) => p.el), top: Math.max(0, on[0]?.first.top ?? 0), before: i - (on[0]?.first.col ?? i) }
  })
}

function Page({ sheet, step, name, size, scale }: { sheet: Sheet; step: number; name: string; size: { w: number; h: number }; scale: number }) {
  const doc = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const space = document.createElement("div")
    space.style.height = `${sheet.top}px`
    const copies = sheet.nodes.map((n) => n.cloneNode(true) as HTMLElement)
    if (copies[0]) copies[0].style.marginTop = "0"
    doc.current!.replaceChildren(space, ...copies)
  }, [sheet])
  const w = size.w - 2 * MARGIN.x * MM
  const h = size.h - 2 * MARGIN.y * MM
  return (
    <section aria-label={name} data-page className="relative mx-auto shrink-0 bg-white shadow-[var(--lift-high)]" style={{ width: size.w * scale, height: size.h * scale }}>
      {/* scaled as a whole, so lines break where they were measured */}
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: size.w, height: size.h, transform: `scale(${scale})` }}>
        <div className="absolute" style={{ left: MARGIN.x * MM - 20, top: MARGIN.y * MM, width: w + 40, height: h, overflow: "clip" }}>
          <div style={{ position: "absolute", left: 20 - sheet.before * step, width: w, height: h, columnWidth: w, columnGap: GAP, columnFill: "auto" }}>
            <div ref={doc} className="doc" />
          </div>
        </div>
      </div>
    </section>
  )
}

export function PagesBar({ at, n, zoom, slides, onGo, onZoom }: { slides?: boolean; at: number; n: number; zoom?: number; onGo: (page: number) => void; /** null: as wide as fits */ onZoom?: (zoom: number | null) => void }) {
  if (!n) return null
  const btn = "icon-btn !size-7"
  const one = slides ? "slide" : "page"
  return (
    <div role="toolbar" aria-label="Pages" className="absolute bottom-3 left-1/2 z-10 flex h-9 -translate-x-1/2 items-center gap-0.5 whitespace-nowrap rounded-full border border-[var(--line-strong)] bg-paper-2 px-1 text-[13px] text-ink tabular-nums shadow-[var(--lift-high)]">
      <button type="button" className={btn} disabled={at <= 0} onClick={() => onGo(at - 1)} aria-label={`Previous ${one}`} title={`Previous ${one}`}><ChevronUp className="size-4" /></button>
      <span className="px-1" aria-live="polite">{slides ? "Slide" : "Page"} {at + 1} of {n}</span>
      <button type="button" className={btn} disabled={at >= n - 1} onClick={() => onGo(at + 1)} aria-label={`Next ${one}`} title={`Next ${one}`}><ChevronDown className="size-4" /></button>
      {zoom !== undefined && onZoom && (
        <>
          <span className="mx-1 h-4 w-px bg-[var(--line-strong)]" />
          <button type="button" className={btn} disabled={zoom <= ZOOMS[0]} onClick={() => onZoom([...ZOOMS].reverse().find((z) => z < zoom - 0.01) ?? ZOOMS[0])} aria-label="Smaller" title="Smaller"><Minus className="size-4" /></button>
          <button type="button" className="min-w-11 rounded-full px-1 text-center hover:text-blue" onClick={() => onZoom(null)} aria-label={`${Math.round(zoom * 100)}%, fit to width`} title="Fit to width">{Math.round(zoom * 100)}%</button>
          <button type="button" className={btn} disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => onZoom(ZOOMS.find((z) => z > zoom + 0.01) ?? zoom)} aria-label="Larger" title="Larger"><Plus className="size-4" /></button>
        </>
      )}
    </div>
  )
}

/** The width of an element, as it changes. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const look = () => setWidth(el.clientWidth)
    look()
    const watch = new ResizeObserver(look)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return [ref, width] as const
}

/** The page in view in a list that scrolls, and a way to another. */
export function usePageAt(list: React.RefObject<HTMLElement | null>, n: number, /** where the pages are, when not in the list itself */ root?: React.RefObject<ParentNode | null>) {
  const [at, setAt] = useState(0)
  /** where it is scrolling to: that is the page until it is there */
  const to = useRef(-1)
  const pages = useCallback(() => [...((root ?? list).current?.querySelectorAll<HTMLElement>("[data-page]") ?? [])], [list, root])
  useEffect(() => {
    const el = list.current
    if (!el) return
    const look = () => {
      if (to.current >= 0) return
      const box = el.getBoundingClientRect()
      const line = box.top + box.height * 0.4
      if (el.scrollTop < 2) return setAt(0)
      const end = el.scrollTop + el.clientHeight >= el.scrollHeight - 2
      setAt(end ? Math.max(0, n - 1) : Math.max(0, pages().findLastIndex((p) => p.getBoundingClientRect().top <= line)))
    }
    const there = () => {
      to.current = -1
      look()
    }
    look()
    el.addEventListener("scroll", look, { passive: true })
    el.addEventListener("scrollend", there)
    el.addEventListener("wheel", there, { passive: true })
    el.addEventListener("pointerdown", there)
    return () => {
      el.removeEventListener("scroll", look)
      el.removeEventListener("scrollend", there)
      el.removeEventListener("wheel", there)
      el.removeEventListener("pointerdown", there)
    }
  }, [list, pages, n])
  const go = (page: number) => {
    const el = list.current
    const next = pages()[page]
    if (!el || !next) return
    const top = Math.min(el.scrollTop + next.getBoundingClientRect().top - el.getBoundingClientRect().top - 12, el.scrollHeight - el.clientHeight)
    setAt(page)
    if (Math.abs(top - el.scrollTop) < 1) return
    to.current = page
    el.scrollTo({ top, behavior: still() ? "auto" : "smooth" })
  }
  return { at, go }
}

export function DocView({ code }: { code: string }) {
  const [size] = useState(() => (letter() ? { w: 816, h: 1056 } : { w: 210 * MM, h: 297 * MM }))
  const [list, width] = useWidth<HTMLDivElement>()
  const source = useRef<HTMLDivElement>(null)
  const [sheets, setSheets] = useState<Sheet[]>([])
  const [zoom, setZoom] = useState<number | null>(null)
  const w = size.w - 2 * MARGIN.x * MM
  const h = size.h - 2 * MARGIN.y * MM
  const step = w + GAP

  useLayoutEffect(() => {
    const box = source.current!
    const look = () => {
      const doc = box.querySelector<HTMLElement>(".doc")
      if (doc) setSheets(sheetsOf(doc, step))
    }
    look()
    // pictures and fonts that arrive later move the text
    let live = true
    document.fonts?.ready.then(() => live && look())
    const changed = new MutationObserver(look)
    changed.observe(box, { childList: true, subtree: true, characterData: true })
    box.addEventListener("load", look, true)
    return () => {
      live = false
      changed.disconnect()
      box.removeEventListener("load", look, true)
    }
  }, [step])

  const pad = width < 560 ? 10 : 24
  const fit = width ? Math.min(1.25, (width - 2 * pad) / size.w) : 1
  const scale = zoom ?? fit
  const { at, go } = usePageAt(list, sheets.length)

  // the pages are copies: a button does what it does in the text they were made from, and a link inside the text goes there
  const click = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("button,a[href^='#']")
    if (!el || !list.current) return
    if (el.tagName === "A") {
      e.preventDefault()
      const id = decodeURIComponent(el.getAttribute("href")!.slice(1))
      return void (id && list.current.querySelector(`[data-page] #${CSS.escape(id)}`)?.scrollIntoView({ block: "center" }))
    }
    const twin = [...source.current!.querySelectorAll("button")].find((b) => b.title === el.title)
    twin?.click()
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <style>{PAPER}</style>
      <div ref={list} tabIndex={0} role="region" aria-label="Document" onClick={click} className="flex min-h-0 flex-1 flex-col overflow-auto bg-paper [overflow-anchor:none] scroll-thin" style={{ padding: pad, paddingBottom: 64, gap: pad < 24 ? 10 : 20 }}>
        {sheets.map((s, i) => <Page key={i} sheet={s} step={step} size={size} scale={scale} name={`Page ${i + 1} of ${sheets.length}`} />)}
      </div>
      <div aria-hidden className="pointer-events-none invisible absolute left-0 top-0 h-0 w-0 overflow-hidden">
        <div ref={source} style={{ position: "relative", paddingLeft: 20, width: w + 20, height: h, boxSizing: "border-box" }}>
          <div style={{ width: w, height: h, columnWidth: w, columnGap: GAP, columnFill: "auto" }}>
            <Markdown text={code} paper />
          </div>
        </div>
      </div>
      <PagesBar at={at} n={sheets.length} zoom={scale} onGo={go} onZoom={setZoom} />
    </div>
  )
}
