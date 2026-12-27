"use client"

/** Word, Excel and PowerPoint files beside the chat. The readers load when a file needs them. */
import { useEffect, useMemo, useRef, useState } from "react"
import { PagesBar, usePageAt, useWidth } from "./Pages"
import { TableView } from "./Papers"
import { sheetsIn, splitPages } from "@/lib/word-pages"

interface Props {
  bytes: ArrayBuffer
  name: string
  onFail: () => void
}
const LIST = "flex min-h-0 flex-1 flex-col overflow-auto bg-paper [overflow-anchor:none] scroll-thin"
const pads = (width: number) => (width < 560 ? { pad: 10, gap: 10 } : { pad: 24, gap: 20 })

export function WordView({ bytes, name, onFail }: Props) {
  const [list, width] = useWidth<HTMLDivElement>()
  const host = useRef<HTMLDivElement>(null)
  const root = useRef<ShadowRoot | null>(null)
  const [size, setSize] = useState({ n: 0, w: 794, h: 0 })
  const [zoom, setZoom] = useState<number | null>(null)
  const fail = useRef(onFail)
  fail.current = onFail

  useEffect(() => {
    let live = true
    // apart from the studio's own styles, which would change the document's
    const shadow = (root.current ??= host.current!.shadowRoot ?? host.current!.attachShadow({ mode: "open" }))
    const styles = document.createElement("div")
    const body = document.createElement("div")
    body.className = "pages"
    ;(async () => {
      const { renderAsync } = await import("docx-preview")
      await renderAsync(new Blob([bytes]), body, styles, { inWrapper: false, useBase64URL: true, renderAltChunks: false, className: "docx" })
      if (!live) return
      for (const a of body.querySelectorAll("a")) {
        if (/^(https?:|mailto:)/i.test(a.getAttribute("href") ?? "")) {
          Object.assign(a, { target: "_blank", rel: "noopener noreferrer" })
          a.dataset.web = ""
        }
        else a.removeAttribute("href")
      }
      const own = document.createElement("style")
      own.textContent = ":host{all:initial;display:block}.pages{display:flex;flex-direction:column;gap:20px;color:#000;font:11pt/1.2 Calibri,Carlito,Arial,sans-serif}section.docx{box-sizing:border-box;flex:none;margin:0 auto;background:#fff;box-shadow:0 8px 28px rgb(0 0 0/.35);overflow:hidden}"
      shadow.replaceChildren(styles, own, body)
      await Promise.all([...body.querySelectorAll("img")].map((i) => i.decode().catch(() => undefined)))
      if (!live) return
      const pages = splitPages(body)
      setSize({ n: pages.length, w: Math.max(200, ...pages.map((p) => p.offsetWidth)), h: body.offsetHeight })
    })().catch(() => live && fail.current())
    return () => {
      live = false
    }
  }, [bytes])

  const { pad } = pads(width)
  const scale = zoom ?? (width ? Math.min(1.25, (width - 2 * pad) / size.w) : 1)
  const { at, go } = usePageAt(list, size.n, root)
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={list} tabIndex={0} role="region" aria-label={name} className={LIST} style={{ padding: pad, paddingBottom: 64 }}>
        {/* scaled as a whole, so lines break where they were measured */}
        <div className={`relative mx-auto shrink-0 ${size.n ? "" : "invisible"}`} style={{ width: size.w * scale, height: size.h * scale }}>
          <div ref={host} className="absolute left-0 top-0 origin-top-left" style={{ width: size.w, transform: size.n ? `scale(${scale})` : undefined }} />
        </div>
      </div>
      <PagesBar at={at} n={size.n} zoom={scale} onGo={go} onZoom={setZoom} />
    </div>
  )
}

const SLIDE = { w: 960, h: 540 }
/** Nothing in a slide can run or load from elsewhere. */
const slidePage = (html: string) =>
  `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:"><style>html,body{margin:0;overflow:hidden;background:#fff;font-family:Calibri,Carlito,Arial,sans-serif}</style>${html}`

export function PowerPointView({ bytes, name, onFail }: Props) {
  const [list, width] = useWidth<HTMLDivElement>()
  const [slides, setSlides] = useState<string[]>([])
  const [zoom, setZoom] = useState<number | null>(null)
  const fail = useRef(onFail)
  fail.current = onFail
  useEffect(() => {
    let live = true
    import("@jvmr/pptx-to-html")
      .then(({ pptxToHtml }) => pptxToHtml(bytes, { width: SLIDE.w, height: SLIDE.h, scaleToFit: true, letterbox: true }))
      .then((all) => {
        if (!live) return
        if (all.length) setSlides(all.map(slidePage))
        else fail.current()
      })
      .catch(() => live && fail.current())
    return () => {
      live = false
    }
  }, [bytes])
  const { pad, gap } = pads(width)
  const scale = zoom ?? (width ? Math.min(1.25, (width - 2 * pad) / SLIDE.w) : 1)
  const { at, go } = usePageAt(list, slides.length)
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={list} tabIndex={0} role="region" aria-label={name} className={LIST} style={{ padding: pad, paddingBottom: 64, gap }}>
        {slides.map((html, i) => (
          <section key={i} data-page aria-label={`Slide ${i + 1} of ${slides.length}`} className="relative mx-auto shrink-0 overflow-hidden shadow-[var(--lift-high)]" style={{ width: SLIDE.w * scale, height: SLIDE.h * scale }}>
            <iframe title={`Slide ${i + 1}`} sandbox="" srcDoc={html} tabIndex={-1} loading="lazy" className="pointer-events-none absolute left-0 top-0 origin-top-left border-0" style={{ width: SLIDE.w, height: SLIDE.h, transform: `scale(${scale})` }} />
          </section>
        ))}
      </div>
      <PagesBar slides at={at} n={slides.length} zoom={scale} onGo={go} onZoom={setZoom} />
    </div>
  )
}

export function ExcelView({ bytes, name, onFail }: Props) {
  const [text, setText] = useState<string | null>(null)
  const [at, setAt] = useState(0)
  const fail = useRef(onFail)
  fail.current = onFail
  useEffect(() => {
    let live = true
    import("@/lib/attach")
      .then((a) => a.fileWords(new Uint8Array(bytes), name))
      .then((t) => live && (t?.trim() ? setText(t) : fail.current()))
      .catch(() => live && fail.current())
    return () => {
      live = false
    }
  }, [bytes, name])
  const sheets = useMemo(() => sheetsIn(text ?? ""), [text])
  if (!sheets.length) return <div className="min-h-0 flex-1" />
  const sheet = sheets[Math.min(at, sheets.length - 1)]
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TableView key={sheet.name} code={sheet.csv} />
      {sheets.length > 1 && (
        <div role="tablist" aria-label="Sheets" className="flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-t border-[var(--line)] px-2.5 [scrollbar-width:none]">
          {sheets.map((s, i) => (
            <button key={i} type="button" role="tab" aria-selected={s === sheet} onClick={() => setAt(i)} className={`h-8 shrink-0 whitespace-nowrap rounded-lg px-3 text-[13px] transition-colors ${s === sheet ? "bg-ink/[0.13] text-ink" : "text-ink/70 hover:bg-ink/[0.07] hover:text-ink"}`}>{s.name}</button>
          ))}
        </div>
      )}
    </div>
  )
}
