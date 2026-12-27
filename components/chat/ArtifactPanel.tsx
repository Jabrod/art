"use client"

/** The space beside a chat where what the assistant built runs, and can be read, edited and saved. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Check, Copy, FileCode2, Globe, Loader2, Maximize2, Minimize2, RotateCw, SquareDashedMousePointer, Undo2, Wrench } from "lucide-react"
import { previewOf, type Artifact, type Part, type ProjectFile } from "@/lib/artifacts"
import type { Browser } from "@/lib/browse"
import { morph, usePresence } from "@/lib/motion"
import { partFrom, PICK, pickIn, type Part as Picked } from "@/lib/pick"
import { Segmented } from "@/components/ui/Segmented"
import { Select } from "@/components/ui/Select"
import { BrowserPane } from "./BrowserPane"
import { DocView, SlidesView, TableView } from "./Papers"
import { SaveMenu } from "./SaveMenu"
import { Close } from "@/components/ui/Close"

export type RunState = "run" | "ok" | "failed"

interface Props {
  artifacts: Artifact[]
  /** an artifact, `<project>/<path>` for one of a project's files, or "browser" */
  openId: string
  onOpen: (id: string) => void
  onClose: () => void
  /** the person's own edits, by artifact, or by file (`ProjectFile.key`) */
  edits: Record<string, string>
  onEdit: (id: string, code: string | null) => void
  /** asks the assistant to fix an error */
  onFix?: (a: Artifact, error: string) => void
  /** a page or app started, came up with something in it, or failed */
  onRun?: (id: string, state: RunState, error?: string) => void
  /** a part of what is on show was picked for the message; `of` says what it is a part of */
  onPart?: (part: Picked, of: string) => void
  browser?: Browser
  /** a link to the web inside a page */
  onWeb?: (url: string) => void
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

export function ArtifactPanel({ artifacts, openId, onOpen, onClose, edits, onEdit, onFix, onRun, onPart, browser, onWeb, overlay, leaving }: Props) {
  const a = artifacts.find((x) => x.id === openId || (x.files && openId.startsWith(`${x.id}/`))) ?? artifacts[artifacts.length - 1]
  const [tab, setTab] = useState<"preview" | "code">("preview")
  const [full, setFull] = useState(false)
  const [run, setRun] = useState(0)
  const [copied, setCopied] = useState(false)
  /** goes up each time the running preview should print */
  const [prints, setPrints] = useState(0)
  const printed = useRef(0)
  const [picking, setPicking] = useState(false)
  // a project: the file that is open, or the one being written
  const asked = a?.files && openId.startsWith(`${a.id}/`) ? openId.slice(a.id.length + 1) : undefined
  const looked = useRef<Record<string, string>>({})
  if (a && asked) looked.current[a.id] = asked
  const file = a?.files && (a.files.find((f) => f.path === asked) ?? (a.complete ? (a.files.find((f) => f.path === looked.current[a.id]) ?? a.files.find((f) => /(^|\/)App\.\w+$/.test(f.path))) : undefined) ?? a.files.find((f) => f.path === a.last) ?? a.files[0])
  const key = file ? file.key : (a?.id ?? "")
  const written = file ? file.code : (a?.code ?? "")
  const code = edits[key] ?? written
  const files = useMemo(() => (a?.files ? Object.fromEntries(a.files.map((f) => [f.path, edits[f.key] ?? f.code])) : undefined), [a?.files, edits])
  const shows = Boolean(a?.view && a.complete && (!a.files || a.runs))
  const pick = (t: "preview" | "code") => {
    if (!a?.files) return setTab(t)
    onOpen(t === "preview" || !file ? a.id : `${a.id}/${file.path}`)
  }
  // the code streams in; the preview opens when it is whole
  const showing = shows ? (a!.files ? (asked ? "code" : "preview") : tab) : "code"

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (e.target as HTMLElement).tagName === "TEXTAREA") return
      if (full) morph(() => setFull(false))
      else onClose()
    }
    document.addEventListener("keydown", esc)
    return () => document.removeEventListener("keydown", esc)
  }, [full, onClose])

  useEffect(() => setPicking(false), [openId, tab])

  const look = `vt-panel flex min-w-0 flex-col bg-paper-2 ${full ? "fixed inset-0 z-[80]" : overlay ? "sheet fixed inset-0 z-[80]" : "max-lg:fixed max-lg:inset-0 max-lg:z-[80] lg:w-[54%] lg:shrink-0 lg:border-l lg:border-[var(--line)]"}`
  const fullScreen = !overlay && (
    <button className="icon-btn max-lg:hidden" onClick={() => morph(() => setFull((f) => !f))} aria-label={full ? "Exit full screen" : "Full screen"} title={full ? "Exit full screen" : "Full screen"}>
      {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
    </button>
  )

  if (openId === "browser" && browser)
    return (
      <section aria-label="Browser" data-leaving={leaving} className={look}>
        <div className="flex h-14 shrink-0 items-center gap-1 border-b border-[var(--line)] px-3">
          <h2 className="mr-auto min-w-0 truncate pl-1 text-[15px] font-medium text-ink">{browser.page?.title || "Browser"}</h2>
          {a && (
            <button type="button" className="btn-ghost !h-9 min-w-0 max-w-56" onClick={() => onOpen(a.id)}>
              <FileCode2 className="size-4 shrink-0" /> <span className="truncate">{a.title}</span>
            </button>
          )}
          {fullScreen}
          <Close small className="ml-1.5" onClick={onClose} />
        </div>
        <BrowserPane browser={browser} onPart={onPart} />
      </section>
    )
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
      className={look}
    >
      <div className="flex h-14 shrink-0 items-center gap-1 border-b border-[var(--line)] px-3">
        {artifacts.length > 1 ? (
          <Select label="Artifact" value={a.id} onChange={onOpen} options={artifacts.map((x, i) => ({ value: x.id, label: `${i + 1}. ${x.title}` }))} className="mr-auto min-w-0" />
        ) : (
          <h2 className="mr-auto min-w-0 truncate pl-1 text-[15px] font-medium text-ink">{a.title}</h2>
        )}
        {shows && (
          <Segmented small label="View" value={showing} onChange={pick} items={VIEWS} className="mx-1 shrink-0 !bg-paper" />
        )}
        {showing === "preview" && onPart && (
          <button className={`icon-btn ${picking ? "!bg-blue !text-black" : ""}`} aria-pressed={picking} onClick={() => setPicking((p) => !p)} aria-label="Select a part for your message" title="Select a part for your message">
            <SquareDashedMousePointer className="size-4" />
          </button>
        )}
        {showing === "preview" && !PAPERS.includes(a.view!) && (
          <button className="icon-btn" onClick={() => setRun((r) => r + 1)} aria-label="Run again" title="Run again">
            <RotateCw className="size-4" />
          </button>
        )}
        {edits[key] !== undefined && (!file || showing === "code") && (
          <button className="icon-btn" onClick={() => onEdit(key, null)} aria-label="Undo my edits" title="Undo my edits">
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
        {browser && (
          <button className="icon-btn max-sm:hidden" onClick={() => onOpen("browser")} aria-label="Browser" title="Browser">
            <Globe className="size-4" />
          </button>
        )}
        {fullScreen}
        <div className="ml-1.5">
          <SaveMenu
            artifact={a}
            code={code}
            open={file && { files: files!, path: file.path }}
            onPrint={() => {
              pick("preview")
              setPrints((n) => n + 1)
            }}
          />
        </div>
        <Close small className="ml-1.5" onClick={onClose} />
      </div>
      {showing === "preview" ? (
        <Preview key={`${a.id}-${run}`} artifact={a} code={file ? "" : code} files={files} parts={parts} onFix={onFix} onRun={onRun} onWeb={onWeb} picking={picking} onPicked={(p) => { setPicking(false); if (p) onPart?.(p, `“${a.title}”, which you made in this chat`) }} prints={prints} printed={printed} />
      ) : (
        <div className="@container flex min-h-0 flex-1">
        {file && a.files!.length > 1 && <FileList files={a.files!} at={file.path} edits={edits} writing={a.complete ? undefined : a.last} onOpen={(p) => onOpen(`${a.id}/${p}`)} />}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {file && a.files!.length > 1 && (
          <div className="shrink-0 border-b border-[var(--line)] px-3 py-2 @lg:hidden">
            <Select label="File" value={file.path} onChange={(p) => onOpen(`${a.id}/${p}`)} options={a.files!.map((f) => ({ value: f.path, label: f.path }))} />
          </div>
        )}
        <textarea
          key={key}
          ref={(t) => {
            // the newest line of a file being written stays in view
            if (t && file && !a.complete && !asked) t.scrollTop = t.scrollHeight
          }}
          value={code}
          readOnly={!a.complete}
          onChange={(e) => onEdit(key, e.target.value === written ? null : e.target.value)}
          onKeyDown={(e) => {
            // Tab indents; Escape then Tab leaves the field
            if (e.key === "Escape") (e.target as HTMLTextAreaElement).blur()
            if (e.key !== "Tab" || e.shiftKey) return
            e.preventDefault()
            const t = e.currentTarget
            t.setRangeText("  ", t.selectionStart, t.selectionEnd, "end")
            onEdit(key, t.value)
          }}
          spellCheck={false}
          wrap="off"
          aria-label="Code"
          className="min-h-0 flex-1 resize-none bg-paper p-4 font-mono text-[13px] leading-[1.65] text-ink/95 scroll-thin focus-visible:shadow-[inset_0_0_0_2px_var(--color-blue)]"
        />
        </div>
        </div>
      )}
    </section>
  )
}

/** A project's files beside its code, each folder's under its name. */
function FileList({ files, at, edits, writing, onOpen }: { files: ProjectFile[]; at: string; edits: Record<string, string>; writing?: string; onOpen: (path: string) => void }) {
  const folderOf = (p: string) => p.split("/").slice(0, -1).join("/")
  return (
    <nav aria-label="Files" className="hidden w-48 shrink-0 overflow-y-auto border-r border-[var(--line)] p-2 scroll-thin @lg:block">
      {files.map((f, i) => {
        const folder = folderOf(f.path)
        return (
          <div key={f.path}>
            {folder && folder !== folderOf(files[i - 1]?.path ?? "") && <p className="truncate px-2 pb-1 pt-3 text-[12px] text-[var(--faint)]" title={folder}>{folder}</p>}
            <button type="button" aria-current={f.path === at} onClick={() => onOpen(f.path)} title={f.path} className={`flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] transition-colors ${f.path === at ? "bg-ink/[0.12] text-ink" : "text-ink/75 hover:bg-ink/[0.07] hover:text-ink"}`}>
              {f.path === writing ? <Loader2 className="size-3.5 shrink-0 animate-spin text-blue" /> : <FileCode2 className="size-3.5 shrink-0" />}
              <span className="truncate">{f.path.split("/").pop()}</span>
              {edits[f.key] !== undefined && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-act" role="img" aria-label="Changed by you" />}
            </button>
          </div>
        )
      })}
    </nav>
  )
}

function Preview({ artifact, code, files: whole, parts, onFix, onRun, onWeb, picking, onPicked, prints, printed }: { artifact: Artifact; picking: boolean; onPicked: (p: Picked | null) => void; onWeb?: Props["onWeb"]; code: string; files?: Record<string, string>; onRun?: Props["onRun"]; parts: Part[]; prints: number; printed: React.RefObject<number>; onFix?: Props["onFix"] }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [doc, setDoc] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [loaded, setLoaded] = useState(false)
  // an app fetches its parts after its page has loaded: it says itself when it has drawn something
  useEffect(() => {
    if (!loaded) return
    const t = setTimeout(() => setReady(true), artifact.view === "project" || artifact.view === "react" ? 15_000 : 0)
    return () => clearTimeout(t)
  }, [loaded, artifact.view])
  const cover = usePresence(!ready && !error, 220)
  const files = useMemo(() => JSON.stringify(whole ?? parts), [whole, parts])
  /** another page of a project, asked for by a link */
  const [page, setPage] = useState<string>()

  const paper = useRef<HTMLDivElement>(null)
  const now = useRef({ picking, onPicked, onWeb })
  now.current = { picking, onPicked, onWeb }
  useEffect(() => {
    if (paper.current) return picking ? pickIn(paper.current, (p) => now.current.onPicked(p)) : undefined
    frame.current?.contentWindow?.postMessage(picking ? "jabrodPick" : "jabrodPickOff", "*")
    if (!picking) return
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.stopPropagation()
      now.current.onPicked(null)
    }
    window.addEventListener("keydown", esc, true)
    return () => window.removeEventListener("keydown", esc, true)
  }, [picking])

  // one word on each run: it came up, or what went wrong first
  const tell = useRef(onRun)
  tell.current = onRun
  const told = useRef(true)
  const say = useCallback((state: RunState, text?: string) => {
    if (state !== "run" && told.current) return
    told.current = state !== "run"
    tell.current?.(artifact.id, state, text)
  }, [artifact.id])

  useEffect(() => {
    if (PAPERS.includes(artifact.view)) return
    let live = true
    // a strict double start in development counts once
    const wait = setTimeout(() => {
      setError(null)
      say("run")
      const made = artifact.view === "project" ? import("@/lib/project").then((m) => m.projectPreview(JSON.parse(files), page)) : previewOf({ view: artifact.view, code }, JSON.parse(files))
      made
        .then((d) => live && setDoc(`${d}<script>${PICK()}</script>`))
        .catch((e) => {
          if (!live) return
          const text = e instanceof Error ? e.message : String(e)
          setError(text)
          say("failed", text)
        })
    }, 0)
    return () => {
      live = false
      clearTimeout(wait)
    }
  }, [artifact.view, code, files, page, say])

  useEffect(() => {
    const heard = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return
      const { jabrodArtifact: what, text, path, part, href } = e.data ?? {}
      if (what === "error") {
        setError(String(text))
        say("failed", String(text))
      } else if (what === "drawn") setReady(true)
      else if (what === "up") say("ok")
      else if (what === "pick" && now.current.picking) now.current.onPicked(partFrom(part))
      else if (what === "web" && /^https?:/.test(String(href))) now.current.onWeb?.(String(href))
      else if (what === "page" && artifact.view === "project") setPage(String(path))
    }
    window.addEventListener("message", heard)
    return () => window.removeEventListener("message", heard)
  }, [artifact.view, say])

  // asked to print: at once when it is running, or as soon as it is
  useEffect(() => {
    if (!ready || printed.current === prints) return
    printed.current = prints
    const t = setTimeout(() => frame.current?.contentWindow?.postMessage("jabrodPrint", "*"), 400)
    return () => clearTimeout(t)
  }, [ready, prints, printed])

  if (PAPERS.includes(artifact.view))
    return (
      <div ref={paper} className="flex min-h-0 flex-1 flex-col">
        {artifact.view === "markdown" ? <DocView code={code} /> : artifact.view === "table" ? <TableView code={code} /> : <SlidesView code={code} />}
      </div>
    )

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {cover.shown && (
        <div data-leaving={cover.leaving} className="fade absolute inset-0 z-10 grid place-items-center bg-paper-2" role="status" aria-label="Starting">
          <Loader2 className="size-5 animate-spin text-ink/70" />
        </div>
      )}
      {doc !== null && <iframe ref={frame} title={artifact.title} srcDoc={doc} sandbox="allow-scripts allow-forms allow-modals" referrerPolicy="no-referrer" onLoad={() => setLoaded(true)} className="min-h-0 w-full flex-1 border-0 bg-white" />}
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
