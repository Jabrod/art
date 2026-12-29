"use client"

/** Finished files the assistant hands over: a card in the reply, and the file itself beside the chat. */
import { useEffect, useMemo, useRef, useState } from "react"
import { AudioLines, Clapperboard, Download, File, FileArchive, FileCode2, FileText, Image as ImageIcon, Loader2, Presentation, Table2 } from "lucide-react"
import type { MadeFile } from "@/lib/store"
import { ExcelView, PowerPointView, WordView } from "./Office"
import { DocView, PagesBar, usePageAt, useWidth } from "./Pages"
import { TableView } from "./Papers"
import { Player } from "@/components/ui/Player"

type Look = "pdf" | "image" | "video" | "audio" | "markdown" | "table" | "text" | "word" | "excel" | "powerpoint" | null
const LOOKS: [RegExp, Look][] = [
  [/\.pdf$/i, "pdf"],
  [/\.(png|jpe?g|webp|gif|svg|avif)$/i, "image"],
  [/\.(mp4|webm)$/i, "video"],
  [/\.(mp3|wav|ogg)$/i, "audio"],
  [/\.(md|markdown)$/i, "markdown"],
  [/\.csv$/i, "table"],
  [/\.docx$/i, "word"],
  [/\.(xlsx|xlsm|xls)$/i, "excel"],
  [/\.pptx$/i, "powerpoint"],
  [/\.(txt|tex|bib|json|xml|ya?ml|toml|ini|log|sql|sh|py|js|mjs|jsx|ts|tsx|css|html?|java|kt|c|h|cpp|cs|go|rs|rb|php|r|ipynb|srt|vtt)$/i, "text"],
]
/** How a file shows beside the chat; null = it is only saved, such as a zip. */
export const lookOf = (name: string): Look => LOOKS.find(([ends]) => ends.test(name))?.[1] ?? null

export function fileIcon(name: string) {
  if (/\.(xlsx?|csv|ods)$/i.test(name)) return Table2
  if (/\.(pptx?|odp)$/i.test(name)) return Presentation
  if (/\.(zip|gz|tar|epub)$/i.test(name)) return FileArchive
  const look = lookOf(name)
  return look === "image" ? ImageIcon : look === "video" ? Clapperboard : look === "audio" ? AudioLines : look === "text" ? FileCode2 : look || /\.(docx?|odt|rtf)$/i.test(name) ? FileText : File
}

const size = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`)
const kind = (name: string) => ({ docx: "Word", xlsx: "Excel", pptx: "PowerPoint", tex: "LaTeX", md: "Markdown" })[/\.(\w+)$/.exec(name)?.[1].toLowerCase() ?? ""] ?? /\.(\w+)$/.exec(name)?.[1].toUpperCase() ?? "File"
/** The address that saves it instead of showing it. */
const saving = (f: MadeFile) => `${f.url}${f.url.includes("?") ? "&" : "?"}download=1`

export function FileCards({ files, onOpen }: { files: MadeFile[]; onOpen: (f: MadeFile) => void }) {
  return (
    <ul className="my-4 grid max-w-xl gap-2">
      {files.map((f) => {
        const Icon = fileIcon(f.name)
        const about = (
          <>
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue/15 text-blue"><Icon className="size-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-ink">{f.name}</span>
              <span className="block text-[13px] text-[var(--muted)]">{kind(f.name)}, {size(f.size)}</span>
            </span>
          </>
        )
        const look = "flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1.5 text-left"
        return (
          <li key={f.id} className="flex items-center gap-1 rounded-2xl bg-paper-2 p-1.5 pr-2.5 shadow-[inset_0_0_0_1px_var(--line-strong)]">
            {lookOf(f.name) ? (
              <button type="button" className={`${look} transition-colors hover:bg-ink/[0.06]`} onClick={() => onOpen(f)} aria-label={`Open ${f.name}`}>{about}</button>
            ) : (
              <span className={look}>{about}</span>
            )}
            <a href={saving(f)} download={f.name} className="icon-btn shrink-0" aria-label={`Save ${f.name}`} title="Save"><Download className="size-4" /></a>
          </li>
        )
      })}
    </ul>
  )
}

export function SaveFile({ file }: { file: MadeFile }) {
  return <a href={saving(file)} download={file.name} className="btn-primary !h-8 shrink-0 !px-3.5 !text-[13px]"><Download className="size-3.5" /> Save</a>
}

export function FileView({ file }: { file: MadeFile }) {
  const look = lookOf(file.name)
  if (look === "pdf") return <PdfView file={file} />
  if (look === "word" || look === "excel" || look === "powerpoint") return <OfficeView file={file} look={look} />
  if (look === "markdown" || look === "table" || look === "text" || /\.svg$/i.test(file.name)) return <Words file={file} look={look} />
  if (look === "image")
    return (
      <div className="grid min-h-0 flex-1 place-items-center overflow-auto bg-paper p-4 scroll-thin">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={file.url} alt={file.name} className="max-h-full max-w-full object-contain" />
      </div>
    )
  if (look === "video") return <Player src={file.url} label={file.name} className="min-h-0 w-full flex-1" />
  if (look === "audio") return <div className="grid min-h-0 flex-1 place-items-center p-6"><audio src={file.url} controls className="w-full max-w-md" /></div>
  return null
}

const Wait = () => <div className="grid min-h-0 flex-1 place-items-center" role="status" aria-label="Opening the file"><Loader2 className="size-5 animate-spin text-ink/70" /></div>
const Failed = ({ onAgain }: { onAgain: () => void }) => (
  <div role="alert" className="grid min-h-0 flex-1 place-content-center justify-items-center gap-3 p-6 text-[15px]">
    This file couldn&apos;t be opened here.
    <button type="button" className="btn-ghost" onClick={onAgain}>Try again</button>
  </div>
)

const OFFICE = { word: WordView, excel: ExcelView, powerpoint: PowerPointView }

function OfficeView({ file, look }: { file: MadeFile; look: keyof typeof OFFICE }) {
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    const stop = new AbortController()
    setFailed(false)
    setBytes(null)
    fetch(file.url, { signal: stop.signal })
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then(setBytes)
      .catch(() => !stop.signal.aborted && setFailed(true))
    return () => stop.abort()
  }, [file.url, tries])
  if (failed) return <Failed onAgain={() => setTries((n) => n + 1)} />
  if (!bytes) return <Wait />
  const View = OFFICE[look]
  return <View bytes={bytes} name={file.name} onFail={() => setFailed(true)} />
}

function Words({ file, look }: { file: MadeFile; look: Look }) {
  const [text, setText] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    const stop = new AbortController()
    setFailed(false)
    fetch(file.url, { signal: stop.signal })
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then(setText)
      .catch(() => !stop.signal.aborted && setFailed(true))
    return () => stop.abort()
  }, [file.url, tries])
  // a drawing is shown as a picture, where nothing in it can run
  const drawing = useMemo(() => (text !== null && look === "image" ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}` : null), [text, look])
  if (failed) return <Failed onAgain={() => setTries((n) => n + 1)} />
  if (text === null) return <Wait />
  if (look === "markdown") return <DocView code={text} />
  if (look === "table") return <TableView code={text} />
  if (drawing)
    return (
      <div className="grid min-h-0 flex-1 place-items-center overflow-auto bg-white p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={drawing} alt={file.name} className="max-h-full max-w-full object-contain" />
      </div>
    )
  return <pre tabIndex={0} aria-label={file.name} className="min-h-0 flex-1 overflow-auto bg-paper p-4 font-mono text-[13px] leading-[1.65] text-ink/95 scroll-thin">{text.length > 400_000 ? `${text.slice(0, 400_000)}\n…` : text}</pre>
}

type Pdf = Awaited<ReturnType<(typeof import("pdfjs-dist"))["getDocument"]>["promise"]>

/** A PDF as its pages, drawn as they come into view. */
function PdfView({ file }: { file: MadeFile }) {
  const [list, width] = useWidth<HTMLDivElement>()
  const [doc, setDoc] = useState<{ pdf: Pdf; pages: { w: number; h: number }[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const [zoom, setZoom] = useState<number | null>(null)
  useEffect(() => {
    let live = true
    let stop = () => {}
    setFailed(false)
    setDoc(null)
    ;(async () => {
      const pdfjs = await import("pdfjs-dist")
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()
      const task = pdfjs.getDocument({ url: file.url })
      stop = () => void task.destroy()
      if (!live) return stop()
      const pdf = await task.promise
      const pages = await Promise.all(
        Array.from({ length: pdf.numPages }, async (_, i) => {
          const { width: w, height: h } = (await pdf.getPage(i + 1)).getViewport({ scale: 96 / 72 })
          return { w, h }
        }),
      )
      if (live) setDoc({ pdf, pages })
    })().catch(() => live && setFailed(true))
    return () => {
      live = false
      stop()
    }
  }, [file.url, tries])
  const pages = doc?.pages ?? []
  const pad = width < 560 ? 10 : 24
  const widest = Math.max(1, ...pages.map((p) => p.w))
  const scale = zoom ?? (width ? Math.min(1.25, (width - 2 * pad) / widest) : 1)
  const { at, go } = usePageAt(list, pages.length)
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={list} tabIndex={0} role="region" aria-label={file.name} className="flex min-h-0 flex-1 flex-col overflow-auto bg-paper [overflow-anchor:none] scroll-thin" style={{ padding: pad, paddingBottom: 64, gap: pad < 24 ? 10 : 20 }}>
        {failed ? <Failed onAgain={() => setTries((n) => n + 1)} /> : !doc ? <Wait /> : pages.map((p, i) => <PdfPage key={i} pdf={doc.pdf} n={i + 1} of={pages.length} w={p.w * scale} h={p.h * scale} />)}
      </div>
      <PagesBar at={at} n={pages.length} zoom={scale} onGo={go} onZoom={setZoom} />
    </div>
  )
}

function PdfPage({ pdf, n, of, w, h }: { pdf: Pdf; n: number; of: number; w: number; h: number }) {
  const box = useRef<HTMLElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "800px 0px" })
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])
  useEffect(() => {
    if (!near) return
    let live = true
    let stop = () => {}
    // a width that is being dragged settles first
    const wait = setTimeout(async () => {
      const page = await pdf.getPage(n)
      if (!live) return
      const viewport = page.getViewport({ scale: (w / page.getViewport({ scale: 1 }).width) * Math.min(3, devicePixelRatio || 1) })
      const canvas = document.createElement("canvas")
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      canvas.className = "block size-full"
      const task = page.render({ canvas, viewport })
      stop = () => task.cancel()
      await task.promise
      if (live) box.current?.replaceChildren(canvas)
    }, box.current?.childElementCount ? 150 : 0)
    return () => {
      live = false
      clearTimeout(wait)
      stop()
    }
  }, [near, pdf, n, w])
  return <section ref={box} data-page aria-label={`Page ${n} of ${of}`} className="mx-auto shrink-0 bg-white shadow-[var(--lift-high)]" style={{ width: w, height: h }} />
}
