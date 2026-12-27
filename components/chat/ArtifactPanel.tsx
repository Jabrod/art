"use client"

/** The space beside a chat where what the assistant built runs, and can be read, edited and saved. */
import { useEffect, useMemo, useRef, useState } from "react"
import { Check, Copy, Download, Loader2, Maximize2, Minimize2, RotateCw, Undo2, Wrench, X } from "lucide-react"
import { fileName, previewOf, type Artifact } from "@/lib/artifacts"
import { Select } from "@/components/ui/Select"
import { Markdown } from "./Markdown"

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
}

export function ArtifactPanel({ artifacts, openId, onOpen, onClose, edits, onEdit, onFix, overlay }: Props) {
  const a = artifacts.find((x) => x.id === openId) ?? artifacts[artifacts.length - 1]
  const [tab, setTab] = useState<"preview" | "code">("preview")
  const [full, setFull] = useState(false)
  const [run, setRun] = useState(0)
  const [copied, setCopied] = useState(false)
  const code = (a && edits[a.id]) ?? a?.code ?? ""
  // the code streams in; the preview opens when it is whole
  const showing = a?.view && a.complete ? tab : "code"

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (e.target as HTMLElement).tagName === "TEXTAREA") return
      if (full) setFull(false)
      else onClose()
    }
    document.addEventListener("keydown", esc)
    return () => document.removeEventListener("keydown", esc)
  }, [full, onClose])

  if (!a) return null

  const download = () => {
    const href = URL.createObjectURL(new Blob([code], { type: "text/plain" }))
    const link = document.createElement("a")
    link.href = href
    link.download = fileName(a)
    link.click()
    setTimeout(() => URL.revokeObjectURL(href), 5000)
  }

  return (
    <section
      aria-label={a.title}
      className={`flex min-w-0 flex-col bg-paper-2 ${full || overlay ? "fixed inset-0 z-[80]" : "rise max-lg:fixed max-lg:inset-0 max-lg:z-[80] lg:w-[54%] lg:shrink-0 lg:border-l lg:border-[var(--line)]"}`}
    >
      <div className="flex h-14 shrink-0 items-center gap-1 border-b border-[var(--line)] px-3">
        {artifacts.length > 1 ? (
          <Select label="Artifact" value={a.id} onChange={onOpen} options={artifacts.map((x, i) => ({ value: x.id, label: `${i + 1}. ${x.title}` }))} className="mr-auto min-w-0" />
        ) : (
          <h2 className="mr-auto min-w-0 truncate pl-1 text-[15px] font-medium text-ink">{a.title}</h2>
        )}
        {a.view && a.complete && (
          <div className="mx-1 flex rounded-full bg-ink/10 p-0.5" role="group" aria-label="View">
            {(["preview", "code"] as const).map((t) => (
              <button key={t} aria-pressed={showing === t} onClick={() => setTab(t)} className={`h-8 rounded-full px-3 text-[13px] font-medium ${showing === t ? "bg-(--kind) text-on" : "text-ink/85 hover:text-ink"}`}>
                {t === "preview" ? "Preview" : "Code"}
              </button>
            ))}
          </div>
        )}
        {showing === "preview" && a.view !== "markdown" && (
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
        <button className="icon-btn" onClick={download} aria-label="Download" title="Download">
          <Download className="size-4" />
        </button>
        {!overlay && (
          <button className="icon-btn max-lg:hidden" onClick={() => setFull((f) => !f)} aria-label={full ? "Exit full screen" : "Full screen"} title={full ? "Exit full screen" : "Full screen"}>
            {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
        )}
        <button className="icon-btn" onClick={onClose} aria-label="Close" title="Close">
          <X className="size-4" />
        </button>
      </div>
      {showing === "preview" ? (
        <Preview key={`${a.id}-${run}`} artifact={a} code={code} siblings={artifacts.filter((x) => x.messageId === a.messageId && x.id !== a.id).map((x) => ({ lang: x.lang, code: edits[x.id] ?? x.code }))} onFix={onFix} />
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
          className="min-h-0 flex-1 resize-none bg-paper p-4 font-mono text-[13px] leading-[1.65] text-ink/95 scroll-thin focus-visible:shadow-[inset_0_0_0_2px_var(--kind)]"
        />
      )}
    </section>
  )
}

function Preview({ artifact, code, siblings, onFix }: { artifact: Artifact; code: string; siblings: { lang: string; code: string }[]; onFix?: Props["onFix"] }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [doc, setDoc] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const files = useMemo(() => JSON.stringify(siblings), [siblings])

  useEffect(() => {
    if (artifact.view === "markdown") return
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

  if (artifact.view === "markdown")
    return (
      <div className="min-h-0 flex-1 overflow-y-auto p-6 scroll-thin sm:p-10">
        <div className="mx-auto max-w-2xl">
          <Markdown text={code} />
        </div>
      </div>
    )

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {doc === null && !error && (
        <div className="grid flex-1 place-items-center" aria-label="Loading">
          <Loader2 className="size-5 animate-spin text-(--kind)" />
        </div>
      )}
      {doc !== null && <iframe ref={frame} title={artifact.title} srcDoc={doc} sandbox="allow-scripts allow-forms allow-modals" referrerPolicy="no-referrer" className="min-h-0 w-full flex-1 border-0 bg-white" />}
      {error && (
        <div role="alert" data-kind="image" className="on-kind flex shrink-0 items-center gap-3 bg-(--kind) px-4 py-2.5 text-[13px] leading-5 text-on">
          <p className="min-w-0 flex-1 break-words font-mono text-[12px]">{error}</p>
          {onFix && (
            <button className="chip-on shrink-0" onClick={() => onFix(artifact, error)}>
              <Wrench className="size-3.5" /> Fix this
            </button>
          )}
        </div>
      )}
    </div>
  )
}
