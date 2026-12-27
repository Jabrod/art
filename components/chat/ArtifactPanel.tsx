"use client"

/** The space beside a chat where what the assistant built runs, and can be read, edited and saved. */
import { useEffect, useMemo, useRef, useState } from "react"
import { Check, Copy, Loader2, Maximize2, Minimize2, RotateCw, Undo2, Wrench } from "lucide-react"
import { previewOf, type Artifact, type Part } from "@/lib/artifacts"
import { morph, usePresence } from "@/lib/motion"
import { Segmented } from "@/components/ui/Segmented"
import { Select } from "@/components/ui/Select"
import { DocView, SlidesView, TableView } from "./Papers"
import { SaveMenu } from "./SaveMenu"
import { Close } from "@/components/ui/Close"

interface Props {
  artifacts: Artifact[]
  openId: string
  onOpen: (id: string) => void
  onClose: () => void
  /** the person's own edits, by artifact */
  edits: Record<string, string>
  onEdit: (id: string, code: string | null) => void
  /** asks the assistant to fix an error */
  onFix?: (a: Artifact, error: string) => void
  /** covers the screen instead of sitting beside the chat */
  overlay?: boolean
  leaving?: true
}

/** Shown as pages, not run. */
const PAPERS: (Artifact["view"])[] = ["markdown", "table", "slides"]

const VIEWS = [
  { value: "preview" as const, label: "Preview" },
  { value: "code" as const, label: "Code" },
]

export function ArtifactPanel({ artifacts, openId, onOpen, onClose, edits, onEdit, onFix, overlay, leaving }: Props) {
  const a = artifacts.find((x) => x.id === openId) ?? artifacts[artifacts.length - 1]
  const [tab, setTab] = useState<"preview" | "code">("preview")
  const [full, setFull] = useState(false)
  const [run, setRun] = useState(0)
  const [copied, setCopied] = useState(false)
  /** goes up each time the running preview should print */
  const [prints, setPrints] = useState(0)
  const printed = useRef(0)
  const code = (a && edits[a.id]) ?? a?.code ?? ""
  // the code streams in; the preview opens when it is whole
  const showing = a?.view && a.complete ? tab : "code"

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (e.target as HTMLElement).tagName === "TEXTAREA") return
      if (full) morph(() => setFull(false))
      else onClose()
    }
    document.addEventListener("keydown", esc)
    return () => document.removeEventListener("keydown", esc)
  }, [full, onClose])

  if (!a) return null

  // a page's own files, with any edits made to them
  const parts = (a.parts ?? []).map((p) => {
    const own = artifacts.find((x) => x.messageId === a.messageId && x.lang === p.lang && x.code === p.code)
    return { lang: p.lang, code: (own && edits[own.id]) ?? p.code }
  })

  return (
    <section
      aria-label={a.title}
      data-leaving={leaving}
      className={`vt-panel flex min-w-0 flex-col bg-paper-2 ${full ? "fixed inset-0 z-[80]" : overlay ? "sheet fixed inset-0 z-[80]" : "max-lg:fixed max-lg:inset-0 max-lg:z-[80] lg:w-[54%] lg:shrink-0 lg:border-l lg:border-[var(--line)]"}`}
    >
      <div className="flex h-14 shrink-0 items-center gap-1 border-b border-[var(--line)] px-3">
        {artifacts.length > 1 ? (
          <Select label="Artifact" value={a.id} onChange={onOpen} options={artifacts.map((x, i) => ({ value: x.id, label: `${i + 1}. ${x.title}` }))} className="mr-auto min-w-0" />
        ) : (
          <h2 className="mr-auto min-w-0 truncate pl-1 text-[15px] font-medium text-ink">{a.title}</h2>
        )}
        {a.view && a.complete && (
          <Segmented small label="View" value={showing} onChange={setTab} items={VIEWS} className="mx-1 !bg-paper" />
        )}
        {showing === "preview" && !PAPERS.includes(a.view!) && (
          <button className="icon-btn" onClick={() => setRun((r) => r + 1)} aria-label="Run again" title="Run again">
            <RotateCw className="size-4" />
          </button>
        )}
        {edits[a.id] !== undefined && (
          <button className="icon-btn" onClick={() => onEdit(a.id, null)} aria-label="Undo my edits" title="Undo my edits">
            <Undo2 className="size-4" />
          </button>
        )}
        <button
          className="icon-btn"
          aria-label="Copy code"
          title="Copy code"
          onClick={() =>
            navigator.clipboard.writeText(code).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1400)
            })
          }
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </button>
        {!overlay && (
          <button className="icon-btn max-lg:hidden" onClick={() => morph(() => setFull((f) => !f))} aria-label={full ? "Exit full screen" : "Full screen"} title={full ? "Exit full screen" : "Full screen"}>
            {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
        )}
        <div className="ml-1.5">
          <SaveMenu
            artifact={a}
            code={code}
            onPrint={() => {
              setTab("preview")
              setPrints((n) => n + 1)
            }}
          />
        </div>
        <Close small className="ml-1.5" onClick={onClose} />
      </div>
      {showing === "preview" ? (
        <Preview key={`${a.id}-${run}`} artifact={a} code={code} parts={parts} onFix={onFix} prints={prints} printed={printed} />
      ) : (
        <textarea
          key={a.id}
          value={code}
          readOnly={!a.complete}
          onChange={(e) => onEdit(a.id, e.target.value === a.code ? null : e.target.value)}
          onKeyDown={(e) => {
            // Tab indents; Escape then Tab leaves the field
            if (e.key === "Escape") (e.target as HTMLTextAreaElement).blur()
            if (e.key !== "Tab" || e.shiftKey) return
            e.preventDefault()
            const t = e.currentTarget
            t.setRangeText("  ", t.selectionStart, t.selectionEnd, "end")
            onEdit(a.id, t.value)
          }}
          spellCheck={false}
          wrap="off"
          aria-label="Code"
          className="min-h-0 flex-1 resize-none bg-paper p-4 font-mono text-[13px] leading-[1.65] text-ink/95 scroll-thin focus-visible:shadow-[inset_0_0_0_2px_var(--color-blue)]"
        />
      )}
    </section>
  )
}

function Preview({ artifact, code, parts, onFix, prints, printed }: { artifact: Artifact; code: string; parts: Part[]; prints: number; printed: React.RefObject<number>; onFix?: Props["onFix"] }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [doc, setDoc] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const cover = usePresence(!ready && !error, 220)
  const files = useMemo(() => JSON.stringify(parts), [parts])

  useEffect(() => {
    if (PAPERS.includes(artifact.view)) return
    let live = true
    setError(null)
    previewOf({ view: artifact.view, code }, JSON.parse(files))
      .then((d) => live && setDoc(d))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      live = false
    }
  }, [artifact.view, code, files])

  useEffect(() => {
    const heard = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.data?.jabrodArtifact !== "error") return
      setError(String(e.data.text))
    }
    window.addEventListener("message", heard)
    return () => window.removeEventListener("message", heard)
  }, [])

  // asked to print: at once when it is running, or as soon as it is
  useEffect(() => {
    if (!ready || printed.current === prints) return
    printed.current = prints
    const t = setTimeout(() => frame.current?.contentWindow?.postMessage("jabrodPrint", "*"), 400)
    return () => clearTimeout(t)
  }, [ready, prints, printed])

  if (artifact.view === "markdown") return <DocView code={code} />
  if (artifact.view === "table") return <TableView code={code} />
  if (artifact.view === "slides") return <SlidesView code={code} />

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {cover.shown && (
        <div data-leaving={cover.leaving} className="fade absolute inset-0 z-10 grid place-items-center bg-paper-2" role="status" aria-label="Starting">
          <Loader2 className="size-5 animate-spin text-ink/70" />
        </div>
      )}
      {doc !== null && <iframe ref={frame} title={artifact.title} srcDoc={doc} sandbox="allow-scripts allow-forms allow-modals" referrerPolicy="no-referrer" onLoad={() => setReady(true)} className="min-h-0 w-full flex-1 border-0 bg-white" />}
      {error && (
        <div role="alert" className="rise flex shrink-0 items-center gap-3 border-t border-[var(--line-strong)] bg-paper-3 px-4 py-2.5 text-[13px] leading-5 text-ink">
          <p className="min-w-0 flex-1 break-words font-mono text-[12px]">{error}</p>
          {onFix && (
            <button className="btn-primary !h-9 shrink-0 !px-4" onClick={() => onFix(artifact, error)}>
              <Wrench className="size-3.5" /> Fix this
            </button>
          )}
        </div>
      )}
    </div>
  )
}
